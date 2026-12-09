"use client";
import { useEffect, useRef, useState } from "react";
import { businessRequest } from "../lib/business/client";
import { PRODUCT_UNITS } from "../lib/business/workflow-types";
import { wholeStockUnit, stockQuantityStep } from "../lib/business/stock-quantity";
import type { AppointmentStatus } from "../db/schema";
type CatalogProduct = {
  id: string;
  productCode?: string;
  productName: string;
  brand?: string | null;
  unit?: string;
  itemType?: string;
  category?: string;
};
type InventoryBatch = {
  id: string;
  inventoryId: string;
  batchCode: string | null;
  remainingQuantity: number;
  availableQuantity?: number;
  unit: string;
  expirationDate: string | null;
  status: string;
  legacyUnassigned: boolean;
};
type Line = {
  configured?: boolean;
  consumeStock?: boolean;
  adjustmentReason?: string;
  inventoryId: string;
  batchId: string;
  productCode: string;
  batchCodeInput?: string;
  productName: string;
  brand: string;
  quantity: string;
  unit: string;
  unitCost: string;
};
const blank = (): Line => ({
  inventoryId: "",
  batchId: "",
  productCode: "",
  productName: "",
  brand: "",
  quantity: "",
  unit: "",
  unitCost: "",
});
export function ServiceCompletion({
  id,
  onCompleted,
  disabled = false,
  initiallyOpen = false,
  onBusyChange,
  status,
}: {
  id: string;
  status: AppointmentStatus;
  onCompleted: () => void | Promise<void>;
  disabled?: boolean;
  initiallyOpen?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [reportedOnly, setReportedOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [incidentReason, setIncidentReason] = useState("");
  const [requirementsLoading, setRequirementsLoading] = useState(false);
  const [requirementsError, setRequirementsError] = useState("");
  const [requirementsRevision, setRequirementsRevision] = useState(0);
  const [catalogError, setCatalogError] = useState("");
  const lock = useRef(false);
  const initializedFor = useRef("");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setRequirementsLoading(true);
    setRequirementsError("");
    setCatalogError("");
    businessRequest(
      "/api/inventory/requirements?appointmentId=" + encodeURIComponent(id),
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          const onlyReported = data.consumptionMode !== "configured";
          setReportedOnly(onlyReported);
          if (initializedFor.current !== id) setLines(
            onlyReported
              ? []
              : data.requirements.map((r: any) => ({
                  inventoryId: r.id,
                  productCode: r.productCode ?? "",
                  batchId: "",
                  productName: r.productName,
                  brand: r.brand ?? "",
                  quantity: String(r.estimatedQuantity),
                  unit: r.unit,
                  unitCost: "",
                  configured: true,
                  consumeStock: true,
                  adjustmentReason: "",
                })),
          );
          initializedFor.current = id;
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setRequirementsError(
            "Service requirements could not be loaded. Retry before completing this service.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setRequirementsLoading(false);
      });
    Promise.all([
      businessRequest("/api/inventory?limit=250&active=true", {
        signal: controller.signal,
      }),
      businessRequest("/api/inventory/batches", { signal: controller.signal }),
    ])
      .then(([products, stockBatches]) => {
        if (!controller.signal.aborted) {
          setCatalog(products.inventory ?? []);
          setBatches(stockBatches.batches ?? []);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setCatalogError(
            "Inventory could not be loaded. Retry before recording batch consumption.",
          );
      });
    return () => controller.abort();
  }, [open, id, requirementsRevision]);
  function update(index: number, patch: Partial<Line>) {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
  }
  async function reportIncident(line: Line) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await businessRequest("/api/inventory/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: id,
          batchId: line.batchId,
          quantity: Number(line.quantity),
          unit: line.unit,
          reason: incidentReason,
          requestId: crypto.randomUUID(),
        }),
      });
      setNotice(
        "Incident recorded for administrator review. The appointment remains open and no stock was deducted.",
      );
      window.dispatchEvent(new Event("inventory-updated"));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not report the incident.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || disabled || status !== "in_progress") return;
    lock.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      for (const line of lines) {
        if (wholeStockUnit(line.unit) && !Number.isInteger(Number(line.quantity)))
          throw Error(`Enter a whole number of ${line.unit}. For example, enter 1 to deduct one stock unit.`);
        if (
          reportedOnly &&
          line.productName.trim() &&
          (!line.inventoryId || !line.batchId)
        )
          throw Error(
            "Choose a saved inventory product and one of its exact stock batches.",
          );
        if (!line.consumeStock && !line.configured) continue;
        if (Number(line.quantity) === 0 && line.configured) continue;
        const selected = batches.find((b) => b.id === line.batchId);
        if (!selected || selected.inventoryId !== line.inventoryId)
          throw Error("Choose a valid product code and the exact batch used.");
        if (!["Available", "Near Expiration"].includes(selected.status))
          throw Error("The selected batch is expired or out of stock.");
        const used = lines
          .filter((l) => l.batchId === selected.id)
          .reduce(
            (sum, l) =>
              sum + convertedQuantity(l.quantity, l.unit, selected.unit),
            0,
          );
        if (
          !Number.isFinite(used) ||
          used <= 0 ||
          used > selected.remainingQuantity + 0.0000001
        )
          throw Error(
            "Enter a positive quantity within the selected batch’s available stock.",
          );
      }
      await businessRequest(`/api/appointments/${id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          products: lines.map((line) => ({
            inventoryId: line.inventoryId || null,
            batchId: line.batchId || null,
            consumeStock: line.consumeStock === true,
            adjustmentReason: line.adjustmentReason || null,
            productName: line.productName,
            brand: line.brand || null,
            quantity: line.quantity === "" ? null : Number(line.quantity),
            unit: line.unit || null,
            unitCost: line.unitCost === "" ? null : Number(line.unitCost),
          })),
        }),
      });
      window.dispatchEvent(new Event("inventory-updated"));
      window.dispatchEvent(new Event("appointments-updated"));
      setNotice("Service completed successfully.");
      try {
        await onCompleted();
        setOpen(false);
      } catch {
        setNotice("Service completed successfully, but the list could not refresh. Refresh the page to see the saved result.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not complete this service.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  if (!open)
    return (
      <div>
      <button
        type="button"
        className="studio-secondary-button"
        disabled={disabled || busy || status !== "in_progress"}
        onClick={() => setOpen(true)}
      >
        Mark as Completed
      </button>
      {status !== "in_progress" && <p className="text-xs text-muted">Start Service first. Completion becomes available when this appointment is In Progress.</p>}
      </div>
    );
  return (
    <form
      onSubmit={submit}
      className="business-panel service-workflow-form"
      aria-label="Complete service"
    >
      <h3>Complete service</h3>
      <p className="text-sm text-secondary">
        {reportedOnly
          ? "Only add products that were used up during this service and their quantities. You do not need to list every product used. Only the reported quantities are deducted when completion is confirmed. Leave this empty if nothing was used up. Reusable tools are not deducted."
          : "Record the products actually used. Configured consumables are deducted when you confirm completion. Tools are never consumed. Explain actual quantity changes."}
      </p>
      {requirementsLoading && (
        <p role="status">Loading configured service supplies…</p>
      )}
      {requirementsError && (
        <p role="alert">
          {requirementsError}{" "}
          <button
            type="button"
            onClick={() => setRequirementsRevision((r) => r + 1)}
          >
            Retry service supplies
          </button>
        </p>
      )}
      {catalogError && <p role="alert">{catalogError} <button type="button" onClick={() => setRequirementsRevision(r => r + 1)}>Retry inventory</button></p>}
      {lines.map((line, index) => (
        <fieldset
          key={index}
          disabled={busy || disabled}
          className="service-product-fields my-3 grid min-w-0 gap-3 rounded-lg border border-purple-light/20 p-4"
        >
          <legend>Product {index + 1}</legend>
          {reportedOnly ? <>
            <label>
              Product name
              <input
                aria-label={`Product name for product ${index + 1}`}
                list={`inventory-products-${id}-${index}`}
                value={line.inventoryId ? `${line.productName}${line.brand ? ` · ${line.brand}` : ""}${line.productCode ? ` (${line.productCode})` : ""}` : line.productName}
                placeholder="Search products"
                autoComplete="off"
                required
                onChange={(e) => {
                  const value = e.target.value;
                  const item = catalog.find((product) => `${product.productName}${product.brand ? ` · ${product.brand}` : ""}${product.productCode ? ` (${product.productCode})` : ""}`.toLowerCase() === value.trim().toLowerCase());
                  update(index, item ? {
                    inventoryId: item.id, productCode: item.productCode ?? "", productName: item.productName,
                    brand: item.brand ?? "", unit: item.unit ?? "", batchId: "", batchCodeInput: "", quantity: wholeStockUnit(item.unit ?? "") ? "1" : "", consumeStock: true,
                  } : { inventoryId: "", batchId: "", batchCodeInput: "", productName: value, brand: "", unit: "" });
                }}
              />
              <datalist id={`inventory-products-${id}-${index}`}>
                {catalog.filter((item) => item.itemType !== "equipment").map((item) => <option key={item.id} value={`${item.productName}${item.brand ? ` · ${item.brand}` : ""}${item.productCode ? ` (${item.productCode})` : ""}`} />)}
              </datalist>
            </label>
            <label>
              Category
              <input aria-label={`Category for product ${index + 1}`} value={catalog.find((item) => item.id === line.inventoryId)?.category ?? "Choose a product first"} readOnly />
            </label>
          </> : <label>
            Product code
            <input
              aria-label={`Product code for product ${index + 1}`}
              list={`inventory-codes-${id}-${index}`}
              value={line.productCode}
              onChange={(e) => {
                const value = e.target.value.trim();
                const product = catalog.find(
                  (candidate) =>
                    candidate.productCode?.toLowerCase() ===
                    value.toLowerCase(),
                );
                update(
                  index,
                  product
                    ? {
                        inventoryId: product.id,
                        productCode: product.productCode ?? value,
                        batchId: "",
                        batchCodeInput: "",
                        productName: product.productName,
                        brand: product.brand ?? "",
                        unit: product.unit ?? "",
                        consumeStock: reportedOnly,
                      }
                    : { productCode: value, inventoryId: "", batchId: "" },
                );
              }}
              onBlur={async (e) => {
                const value = e.target.value.trim();
                if (
                  !value ||
                  catalog.some(
                    (p) => p.productCode?.toLowerCase() === value.toLowerCase(),
                  )
                )
                  return;
                try {
                  const found = await businessRequest(
                    "/api/inventory?q=" +
                      encodeURIComponent(value) +
                      "&active=true&limit=25",
                  );
                  const product = found.inventory?.find(
                    (p: CatalogProduct) =>
                      p.productCode?.toLowerCase() === value.toLowerCase(),
                  );
                  if (!product) {
                    setCatalogError(
                      "Product code not found. Choose a registered inventory product.",
                    );
                    return;
                  }
                  setCatalog((current) => [
                    ...current.filter((p) => p.id !== product.id),
                    product,
                  ]);
                  setLines((current) =>
                    current.map((line, i) =>
                      i === index && line.productCode === value
                        ? {
                            ...line,
                            inventoryId: product.id,
                            productCode: product.productCode,
                            batchId: "",
                            batchCodeInput: "",
                            productName: product.productName,
                            brand: product.brand ?? "",
                            unit: product.unit ?? "",
                            consumeStock: reportedOnly,
                          }
                        : line,
                    ),
                  );
                  setCatalogError("");
                } catch {
                  setCatalogError(
                    "Product code could not be checked. Retry when the connection is available.",
                  );
                }
              }}
              placeholder="Enter a product code"
              className="mt-1 w-full rounded border border-purple-light/25 bg-deep p-2 text-sm text-white"
              required={reportedOnly}
            />
            <datalist id={`inventory-codes-${id}-${index}`}>
              {catalog
                .filter(
                  (product) =>
                    !reportedOnly || product.itemType !== "equipment",
                )
                .map((product) => (
                  <option key={product.id} value={product.productCode ?? ""}>
                    {product.productName}
                  </option>
                ))}
            </datalist>
            <span>Inventory product</span>
            <select
              aria-label="Inventory product"
              value={line.inventoryId}
              required={reportedOnly}
              disabled={line.configured}
              onChange={(e) => {
                const item = catalog.find(
                  (product) => product.id === e.target.value,
                );
                update(index, {
                  inventoryId: e.target.value,
                  ...(item
                    ? {
                        productCode: item.productCode ?? "",
                        batchId: "",
                        batchCodeInput: "",
                        productName: item.productName,
                        brand: item.brand ?? "",
                        unit: item.unit ?? "",
                        consumeStock: reportedOnly,
                      }
                    : {}),
                });
              }}
            >
              <option value="">
                {reportedOnly
                  ? "Choose a product that was used up"
                  : "Unlisted product / enter name"}
              </option>
              {catalog
                .filter(
                  (item) => !reportedOnly || item.itemType !== "equipment",
                )
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.productCode ? `${item.productCode} · ` : ""}
                    {item.productName}
                    {item.brand ? ` (${item.brand})` : ""}
                  </option>
                ))}
            </select>
          </label>}
          {(reportedOnly || (line.inventoryId && line.consumeStock !== false)) &&
            (() => {
              const selected = batches.find((b) => b.id === line.batchId);
              const choices = batches
                .filter(
                  (b) =>
                    b.inventoryId === line.inventoryId && !b.legacyUnassigned,
                )
                .sort(
                  (a, b) =>
                    (a.expirationDate ?? "9999").localeCompare(
                      b.expirationDate ?? "9999",
                    ) || String(a.batchCode).localeCompare(String(b.batchCode)),
                );
              const used = selected
                ? lines
                    .filter((l) => l.batchId === selected.id)
                    .reduce(
                      (sum, l) =>
                        sum +
                        convertedQuantity(l.quantity, l.unit, selected.unit),
                      0,
                    )
                : 0;
              return (
                <div className="service-batch-details space-y-2">
                  <label>
                    Batch number
                    <select
                      aria-label={`Batch number for product ${index + 1}`}
                      required={!!line.inventoryId}
                      disabled={!line.inventoryId}
                      value={line.batchId}
                      onChange={(e) => update(index, { batchId: e.target.value, batchCodeInput: "" })}
                    >
                      <option value="">
                        {line.inventoryId ? "Choose the batch used" : "Choose a product first"}
                      </option>
                      {choices.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batchCode ?? "Unlabeled batch"} · {b.availableQuantity ?? (["Available", "Near Expiration"].includes(b.status) ? b.remainingQuantity : 0)} {b.unit} available · expires {b.expirationDate ?? "not recorded"} · {b.status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-xs text-muted">
                    {line.inventoryId
                      ? "Select the exact batch used. Available quantity and expiration are shown in the list."
                      : "Choose a product to see its batches, available stock, and expiration dates."}
                  </p>
                  {selected ? (
                    <div role="status" className="text-sm">
                      {wholeStockUnit(selected.unit) && !Number.isInteger(selected.remainingQuantity) && (
                        <p className="text-warning">This batch has a fractional balance from earlier records. Ask an administrator to reconcile its physical count through a stock adjustment.</p>
                      )}
                      <p
                        className={
                          selected.status === "Expired"
                            ? "text-error"
                            : selected.status === "Near Expiration"
                              ? "text-warning"
                              : selected.status === "Out of Stock"
                                ? "text-muted"
                                : "text-success"
                        }
                      >
                        {selected.status} · expires{" "}
                        {selected.expirationDate ?? "No expiry recorded"}
                      </p>
                      <p>
                        Available batch quantity:{" "}
                        {["Available", "Near Expiration"].includes(
                          selected.status,
                        )
                          ? selected.remainingQuantity
                          : 0}{" "}
                        {selected.unit}
                      </p>
                      <p>
                        Remaining after all reported entries:{" "}
                        {Number.isFinite(used)
                          ? Math.round(
                              (selected.remainingQuantity - used) * 1000,
                            ) / 1000
                          : "Invalid quantity"}{" "}
                        {selected.unit}
                      </p>
                      {selected.status === "Expired" && (
                        <div>
                          <p role="alert">
                            This batch cannot be confirmed. If it was already
                            used, record the incident for administrator review.
                          </p>
                          <label>
                            Incident explanation
                            <input
                              maxLength={1000}
                              value={incidentReason}
                              onChange={(e) =>
                                setIncidentReason(e.target.value)
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="studio-secondary-button"
                            disabled={
                              busy ||
                              !incidentReason.trim() ||
                              Number(line.quantity) <= 0
                            }
                            onClick={() => reportIncident(line)}
                          >
                            Report expired batch use
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-warning">
                      Enter an existing batch code belonging to this product.
                    </p>
                  )}
                </div>
              );
            })()}
          {!reportedOnly && (
            <>
              <label>
                Product name
                <input
                  required
                  maxLength={255}
                  value={line.productName}
                  onChange={(e) =>
                    update(index, { productName: e.target.value })
                  }
                />
              </label>
              <label>
                Brand
                <input
                  maxLength={120}
                  value={line.brand}
                  onChange={(e) => update(index, { brand: e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            {reportedOnly ? "Quantity consumed" : "Quantity used"}
            <div className={reportedOnly && line.unit ? "flex items-center gap-2" : undefined}>
              <input
                className={reportedOnly && line.unit ? "min-w-0 flex-1" : undefined}
                aria-label={reportedOnly ? "Quantity consumed" : undefined}
                type="number"
                required={reportedOnly}
                min={line.configured ? "0" : stockQuantityStep(line.unit)}
                max={reportedOnly && line.batchId ? batchCapacity(lines, index, batches) : 1000000}
                step={stockQuantityStep(line.unit)}
                value={line.quantity}
                onChange={(e) => update(index, { quantity: e.target.value })}
              />
              {reportedOnly && (
                <span className="shrink-0 text-xs text-secondary">{line.unit || "stock unit"}</span>
              )}
            </div>
            {wholeStockUnit(line.unit) && <span className="text-xs text-secondary">Use whole quantities. 1 means one {line.unit} deducted from stock.</span>}
            {reportedOnly && line.batchId && Number(line.quantity) > batchCapacity(lines, index, batches) && (
              <span role="alert" className="text-xs text-error">
                Quantity exceeds the selected batch’s available stock.
              </span>
            )}
          </label>
          {!reportedOnly && <label>
            Unit
            <select
              disabled={reportedOnly}
              required={line.quantity !== "" || line.unitCost !== ""}
              value={line.unit}
              onChange={(e) => update(index, { unit: e.target.value })}
            >
              <option value="">Choose unit</option>
              {PRODUCT_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>}
          {!reportedOnly && (
            <>
              <label>
                Material cost per selected unit (PHP)
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={line.unitCost}
                  onChange={(e) => update(index, { unitCost: e.target.value })}
                />
              </label>
              <label className="sm:col-span-2">
                Reason for actual quantity change (required when different from
                the estimate)
                <input
                  maxLength={1000}
                  value={line.adjustmentReason ?? ""}
                  onChange={(e) =>
                    update(index, { adjustmentReason: e.target.value })
                  }
                />
              </label>
            </>
          )}
          {!reportedOnly && !line.configured && line.inventoryId && (
            <label>
              <input
                type="checkbox"
                checked={line.consumeStock ?? false}
                onChange={(e) =>
                  update(index, { consumeStock: e.target.checked })
                }
              />{" "}
              Deduct this additional product from stock (quantity and reason
              required)
            </label>
          )}
          {line.configured && (
            <p className="text-xs text-muted">
              Configured requirement. Set quantity to zero and explain if it was
              not used.
            </p>
          )}
          <button
            type="button"
            disabled={line.configured}
            className={reportedOnly ? "studio-secondary-button" : "studio-text-button"}
            onClick={() =>
              setLines((current) => current.filter((_, i) => i !== index))
            }
          >
            Remove product {index + 1}
          </button>
        </fieldset>
      ))}
      <div className="my-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="studio-secondary-button"
          disabled={
            busy ||
            disabled ||
            requirementsLoading ||
            !!requirementsError ||
            lines.length >= 50
          }
          onClick={() => setLines((current) => [...current, blank()])}
        >
          {reportedOnly ? "Add another product" : "Add product used"}
        </button>
        <button
          type="submit"
          className="studio-primary-button"
          disabled={
            busy || disabled || status !== "in_progress" || requirementsLoading || !!requirementsError
          }
        >
          {busy ? "Completing…" : "Confirm completion"}
        </button>
        <button
          type="button"
          className="studio-secondary-button"
          disabled={busy || disabled}
          onClick={() => setOpen(false)}
        >
          Keep appointment open
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function convertedQuantity(value: string, from: string, to: string) {
  const factors: Record<string, number> = { ml: 1, l: 1000, g: 1, kg: 1000 };
  const family = (u: string) =>
    ["ml", "l"].includes(u) ? "volume" : ["g", "kg"].includes(u) ? "mass" : u;
  if (family(from) !== family(to)) return NaN;
  return (Number(value) * (factors[from] ?? 1)) / (factors[to] ?? 1);
}

function batchCapacity(lines: Line[], index: number, batches: InventoryBatch[]) {
  const line = lines[index];
  const batch = batches.find((candidate) => candidate.id === line?.batchId);
  if (!batch || !["Available", "Near Expiration"].includes(batch.status))
    return 0;
  const reserved = lines
    .filter((candidate, candidateIndex) => candidateIndex !== index && candidate.batchId === batch.id)
    .reduce((sum, candidate) => sum + convertedQuantity(candidate.quantity, candidate.unit, batch.unit), 0);
  return Math.max(0, batch.remainingQuantity - (Number.isFinite(reserved) ? reserved : 0));
}
