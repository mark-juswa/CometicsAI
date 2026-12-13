"use client";
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { businessRequest } from "@/lib/business/client";
import { WorkspaceDetailDialog } from "./workspace-detail-dialog";
import { PaymentHistory } from "./payment-history";
import { PortalPagination } from "./portal-workspace";
import {
  EmptyState,
  Skeleton,
  StatusBadge,
  formatDate,
  formatPeso,
} from "./ui";
import type { AppointmentStatus } from "@/db/schema";

type Balance = {
  id: string;
  clientId: string;
  clientName: string;
  stylistName: string | null;
  serviceName: string;
  status: AppointmentStatus;
  appointmentDate: string;
  totalPrice: number;
  paidAmount: number;
  balance: number;
};
export function PaymentsBalances() {
  const searchFilters = useAppliedFilters({q: "", status: "all"}, () => setPage(1));

  const [view, setView] = useState("awaiting");
  const [rows, setRows] = useState<Balance[]>([]),
    [q, setQuery] = searchFilters.field("q"),
    [status, setStatus] = searchFilters.field("status");
  const [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [outstanding, setOutstanding] = useState(0);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Balance | null>(null),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState("cash"),
    [reference, setReference] = useState(""),
    [busy, setBusy] = useState(false),
    [saveError, setSaveError] = useState("");
  const requestId = useRef(""),
    lock = useRef(false);
  useEffect(() => {
    if (view !== "awaiting") return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    businessRequest(
      "/api/admin/payment-balances?" +
        new URLSearchParams({ q, status, page: String(page) }),
      { signal: controller.signal },
    )
      .then((d) => {
        if (!controller.signal.aborted) {
          setRows(d.appointments);
          setTotal(d.total);
          setOutstanding(d.outstandingTotal);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [q, status, page, revision, view]);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || lock.current) return;
    lock.current = true;
    setBusy(true);
    setSaveError("");
    try {
      await businessRequest(
        `/api/admin/clients/${selected.clientId}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: selected.id,
            requestId: requestId.current,
            amount: Number(amount),
            method,
            reference,
          }),
        },
      );
      setSelected(null);
      setMessage("Payment receipt recorded. Finance totals have been updated.");
      setPage(1);
      setRevision((n) => n + 1);
      window.dispatchEvent(new Event("business-updated"));
    } catch (e) {
      setSaveError(
        e instanceof Error ? e.message : "Payment could not be recorded.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <nav className="portal-tabs" aria-label="Payment views">
        <button
          type="button"
          aria-pressed={view === "awaiting"}
          onClick={() => setView("awaiting")}
        >
          Awaiting Payment
        </button>
        <button
          type="button"
          aria-pressed={view === "received"}
          onClick={() => setView("received")}
        >
          Payments Received
        </button>
      </nav>
      {message && (
        <p role="status" className="portal-help mb-4">
          {message}
        </p>
      )}
      {view === "received" ? (
        <PaymentHistory />
      ) : (
        <section className="portal-panel finance-balances-panel p-4 sm:p-6">
          <div className="finance-payment-heading mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="font-serif text-xl">Services awaiting payment</h3>
              <p className="portal-help mt-2">
                Completed services with unpaid or partial balances, across all dates. Verify the
                money was received before recording it.
              </p>
              {!loading && <span className="finance-result-count">{total} matching services</span>}
            </div>
            <div className="finance-balance-total text-right">
              <p className="portal-help">
                Outstanding balance · matching services
              </p>
              <strong className="font-serif text-2xl">
                {loading ? "—" : formatPeso(outstanding)}
              </strong>
              <button
                type="button"
                className="portal-button"
                onClick={() => setRevision((n) => n + 1)}
              >
                Refresh balances
              </button>
            </div>
          </div>
          <div className="finance-payment-filters mb-5 flex flex-wrap items-end gap-3 admin-ui-filters" role="group" aria-label="Balance filters" onKeyDown={searchFilters.onKeyDown}>
            <label className="finance-payment-search">
              Search payments and balances
              <input
                type="search"
                value={searchFilters.draft.q}
                maxLength={160}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder="Client, service, aesthetician or booking ID"
              />
            </label>
            <label>
              Payment balance
              <select
                value={searchFilters.draft.status}
                onChange={(e) => {
                  setStatus(e.target.value);
                }}
              >
                <option value="all">All outstanding</option>
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partially paid</option>
              </select>
            </label>

            <FilterActions filters={searchFilters} />
          </div>
          {error ? (
            <p role="alert" className="portal-alert">
              {error}
            </p>
          ) : loading ? (
            <Skeleton className="h-48 w-full" />
          ) : !rows.length ? (
            <EmptyState
              title="No services awaiting payment"
              body="No completed, priced services have an outstanding balance for these filters."
            />
          ) : (
            <div className="overflow-x-auto finance-table-scroll">
              <table className="w-full finance-balances-table">
                <thead>
                  <tr>
                    <th>Client / service</th>
                    <th>Appointment</th>
                    <th data-numeric="true">Service price</th>
                    <th data-numeric="true">Received</th>
                    <th data-numeric="true">Balance</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.clientName}</strong>
                        <p>{row.serviceName}</p>
                        <p className="text-xs text-muted">
                          {row.stylistName ?? "Unassigned"}
                        </p>
                      </td>
                      <td>
                        {formatDate(row.appointmentDate)}
                        <div className="mt-2">
                          <StatusBadge status={row.status} />
                        </div>
                      </td>
                      <td data-numeric="true">{formatPeso(Number(row.totalPrice))}</td>
                      <td data-numeric="true">{formatPeso(Number(row.paidAmount))}</td>
                      <td data-numeric="true">
                        <strong>{formatPeso(Number(row.balance))}</strong>
                        <p className="text-xs">
                          {Number(row.paidAmount) > 0
                            ? "Partially paid"
                            : "Unpaid"}
                        </p>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="studio-primary-button"
                          aria-label={`Record payment for ${row.clientName}, ${row.serviceName}`}
                          onClick={() => {
                            requestId.current = crypto.randomUUID();
                            setSelected(row);
                            setAmount(String(row.balance));
                            setMethod("cash");
                            setReference("");
                            setSaveError("");
                          }}
                        >
                          Record payment
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!error && !loading && (
            <PortalPagination
              page={page}
              pages={Math.max(1, Math.ceil(total / 12))}
              total={total}
              onChange={setPage}
            />
          )}
          <p className="portal-help mt-5">
            Only completed services with a confirmed price are shown. Other services are
            excluded. Set missing prices in{" "}
            <Link href="/admin/appointments" className="portal-button ">
              Appointments
            </Link>
            . Recording payment does not mark a service completed.
          </p>
        </section>
      )}
      {selected && (
        <WorkspaceDetailDialog
          title={`Record payment · ${selected.clientName}`}
          eyebrow={selected.serviceName}
          busy={busy}
          onClose={() => setSelected(null)}
        >
          <p className="portal-help mb-4">
            Price: {formatPeso(Number(selected.totalPrice))} · Already received:{" "}
            {formatPeso(Number(selected.paidAmount))} · Outstanding:{" "}
            {formatPeso(Number(selected.balance))}
          </p>
          <p className="mb-4 text-sm">
            Record only a payment you have received and verified. This creates
            the actual payment receipt in Finance.
          </p>
          {saveError && (
            <p role="alert" className="portal-alert mb-4">
              {saveError}
            </p>
          )}
          <form onSubmit={save}>
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <label>
                Amount received (whole pesos)
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  max={selected.balance}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <label>
                Payment method
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {["cash", "card", "bank", "other"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                Receipt/reference (optional)
                <input
                  maxLength={160}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </label>
              <label className="sm:col-span-2 flex items-center gap-2">
                <input type="checkbox" required />I have verified that this
                payment was received.
              </label>
              <button type="submit" className="studio-primary-button">
                {busy ? "Recording…" : "Save payment receipt"}
              </button>
              <button
                type="button"
                className="studio-secondary-button"
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
            </fieldset>
          </form>
        </WorkspaceDetailDialog>
      )}
    </>
  );
}
