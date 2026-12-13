"use client";
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import Link from "next/link";
import { useEffect, useState } from "react";
import { businessRequest } from "@/lib/business/client";
import {
  Card,
  EmptyState,
  Skeleton,
  formatDate,
  formatPeso,
} from "@/components/ui";
type Payment = {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  createdAt: string;
  serviceName: string;
  clientId: string;
  clientName: string;
  stylistName: string | null;
  totalPrice: number | null;
};
export function PaymentHistory() {
  const searchFilters = useAppliedFilters({query: "", method: "all", from: "", to: ""}, () => setPage(1));

  const [rows, setRows] = useState<Payment[]>([]),
    [query, setQuery] = searchFilters.field("query"),
    [method, setMethod] = searchFilters.field("method"),
    [from, setFrom] = searchFilters.field("from"),
    [to, setTo] = searchFilters.field("to"),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [amount, setAmount] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      q: query,
      method,
      page: String(page),
    });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    businessRequest("/api/admin/payments?" + params)
      .then((d) => {
        if (active) {
          setRows(d.payments);
          setTotal(d.total);
          setAmount(d.amount);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, method, from, to, page]);
  return (
    <Card className="mb-6 finance-receipts-panel">
      <div className="finance-payment-heading mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl">Payments received</h2>
          <p className="mt-2 text-xs text-muted">
            Actual receipts recorded against appointments. Use Awaiting Payment
            to record a verified payment.
          </p>
        </div>
        <div className="finance-balance-total">
          <span>Matching receipts</span>
          <strong>{loading ? "—" : formatPeso(amount)}</strong>
        </div>
      </div>
      <div className="finance-payment-filters finance-receipt-filters mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4 admin-ui-filters" role="group" aria-label="Receipt filters" onKeyDown={searchFilters.onKeyDown}>
        <label className="finance-payment-search text-xs text-muted">
          Search payments
          <input
            type="search"
            placeholder="Client, service, or receipt"
            value={searchFilters.draft.query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </label>
        <label className="text-xs text-muted">
          Method
          <select
            value={searchFilters.draft.method}
            onChange={(e) => {
              setMethod(e.target.value);
            }}
          >
            {["all", "cash", "card", "bank", "other"].map((m) => (
              <option key={m} value={m}>
                {m === "all" ? "All methods" : m}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          Received from
          <input
            type="date"
            value={searchFilters.draft.from}
            onChange={(e) => {
              setFrom(e.target.value);
            }}
          />
        </label>
        <label className="text-xs text-muted">
          Received through
          <input
            type="date"
            value={searchFilters.draft.to}
            onChange={(e) => {
              setTo(e.target.value);
            }}
          />
        </label>
        <FilterActions filters={searchFilters} />
      </div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-error">
          {error}
        </p>
      )}
      {loading ? (
        <Skeleton className="h-36 w-full" />
      ) : !rows.length ? (
        <EmptyState
          title="No matching payment receipts"
          body="Previous service prices remain in service reports. They are not counted as receipts unless a payment was recorded."
        />
      ) : (
        <div className="overflow-x-auto finance-table-scroll">
          <table className="w-full min-w-[720px] text-left text-sm finance-receipts-table">
            <thead>
              <tr>
                <th>Client / service</th>
                <th>Aesthetician</th>
                <th>Received</th>
                <th data-numeric="true">Service price</th>
                <th data-numeric="true">Payment received</th>
                <th>Method / reference</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link
                      href={`/admin/clients/${row.clientId}`}
                      className="portal-button text-gold"
                    >
                      {row.clientName}
                    </Link>
                    <p className="mt-1 text-xs text-secondary">
                      {row.serviceName}
                    </p>
                  </td>
                  <td>{row.stylistName || "Unassigned"}</td>
                  <td>{formatDate(row.createdAt)}</td>
                  <td data-numeric="true">
                    {formatPeso(
                      row.totalPrice === null ? null : Number(row.totalPrice),
                    )}
                  </td>
                  <td data-numeric="true" className="text-success">
                    {formatPeso(Number(row.amount))}
                  </td>
                  <td>
                    {row.method}
                    {row.reference && (
                      <p className="mt-1 text-xs text-muted">{row.reference}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-5 flex items-center justify-center gap-3">
        <button
          className="studio-secondary-button"
          disabled={loading || page === 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </button>
        <span className="text-sm">
          Page {page} · {total} receipts
        </span>
        <button
          className="studio-secondary-button"
          disabled={loading || page * 12 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </Card>
  );
}
