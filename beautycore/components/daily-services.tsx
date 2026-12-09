'use client';
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";
import { useEffect, useState } from 'react';
import { businessRequest } from '../lib/business/client';
import { salonDay } from '../lib/business/dates';
import { formatPeso, formatTime } from './ui';
type Summary = {
  serviceDay: string;
  stylistId: string | null;
  stylistName: string;
  completed: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  unpriced: number;
  amount: number;
};
type Detail = {
  id: string;
  serviceDay: string;
  stylistName: string;
  clientName: string;
  serviceName: string;
  appointmentDate: string;
  status: string;
  totalPrice: number | null;
};
type Report = {
  summaries: Summary[];
  rows: Detail[];
  amount: number;
  unpriced: number;
  total: number;
};
export function DailyServices() {
  const searchFilters = useAppliedFilters({from: salonDay(), to: salonDay(), stylist: '', status: 'all'}, () => setPage(1));

  const [from, setFrom] = searchFilters.field("from");
  const [to, setTo] = searchFilters.field("to");
  const [stylist, setStylist] = searchFilters.field("stylist");
  const [status, setStatus] = searchFilters.field("status");
  const [page, setPage] = useState(1);
  const [stylists, setStylists] = useState<{ id: string; name: string }[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    businessRequest('/api/stylists')
      .then((data) => {
        if (active) setStylists(data.stylists);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ from, to, status, page: String(page) });
    if (stylist) params.set('stylist', stylist);
    businessRequest('/api/admin/daily-services?' + params, { signal: c.signal })
      .then((data) => {
        if (!c.signal.aborted) setReport(data);
      })
      .catch((cause) => {
        if (!c.signal.aborted) {
          setError(cause.message);
          setReport(null);
        }
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [from, to, stylist, status, page]);
  return (
    <section className="business-panel" aria-labelledby="daily-services-title">
      <h2 id="daily-services-title">Daily Services by Aesthetician</h2>
      <p className="mb-4 text-sm text-secondary">
        Scheduled service dates follow the salon's local calendar. Amounts are
        recorded completed-service values, not payments received.
      </p>
      <div className="business-filters" onKeyDown={searchFilters.onKeyDown}>
        <label>
          From date
          <input
            type="date"
            value={searchFilters.draft.from}
            onChange={(e) => {
              setFrom(e.target.value);

            }}
          />
        </label>
        <label>
          Through date
          <input
            type="date"
            value={searchFilters.draft.to}
            min={searchFilters.draft.from}
            onChange={(e) => {
              setTo(e.target.value);

            }}
          />
        </label>
        <label>
          Aesthetician
          <select
            value={searchFilters.draft.stylist}
            onChange={(e) => {
              setStylist(e.target.value);

            }}
          >
            <option value="">All aestheticians</option>
            <option value="unassigned">Unassigned</option>
            {stylists.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={searchFilters.draft.status}
            onChange={(e) => {
              setStatus(e.target.value);

            }}
          >
            {['all', 'pending', 'confirmed', 'in_progress', 'completed', 'no_show', 'cancelled'].map((s) => (
              <option key={s} value={s}>
                {s === 'all' ? 'All statuses' : s}
              </option>
            ))}
          </select>
        </label>
      <FilterActions filters={searchFilters} />
</div>
      {error && (
        <p role="alert" className="studio-alert">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading daily services…</p>
      ) : (
        report && (
          <>
            <p className="mb-4">
              <strong>{formatPeso(Number(report.amount))}</strong> recorded completed-service amount
              · {report.unpriced} completed service(s) awaiting a recorded price.
            </p>
            {!report.summaries.length ? (
              <p>No services match these filters.</p>
            ) : (
              <div className="business-table-wrap">
                <table className="business-table">
                  <caption className="sr-only">Daily service totals by aesthetician</caption>
                  <thead>
                    <tr>
                      {[
                        'Service date',
                        'Aesthetician',
                        'Completed',
                        'Pending',
                        'Confirmed',
                        'Cancelled',
                        'Unpriced completed',
                        'Recorded amount',
                      ].map((h) => (
                        <th key={h} scope="col" data-numeric={![/date/i, /Aesthetician/, /Time/, /Client/, /Service/, /Status/].some(pattern => pattern.test(h))}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.summaries.map((s) => (
                      <tr key={s.serviceDay + (s.stylistId ?? 'unassigned')}>
                        <td>{s.serviceDay}</td>
                        <td>{s.stylistName}</td>
                        <td data-numeric="true">{s.completed}</td>
                        <td data-numeric="true">{s.pending}</td>
                        <td data-numeric="true">{s.confirmed}</td>
                        <td data-numeric="true">{s.cancelled}</td>
                        <td data-numeric="true">{s.unpriced}</td>
                        <td data-numeric="true">{formatPeso(Number(s.amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details className="mt-5" open>
              <summary className="cursor-pointer text-gold">
                Service details ({report.total})
              </summary>
              <div className="business-table-wrap">
                <table className="business-table">
                  <thead>
                    <tr>
                      {[
                        'Service date',
                        'Time',
                        'Aesthetician',
                        'Client',
                        'Service',
                        'Status',
                        'Recorded amount',
                      ].map((h) => (
                        <th key={h} scope="col" data-numeric={![/date/i, /Aesthetician/, /Time/, /Client/, /Service/, /Status/].some(pattern => pattern.test(h))}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr key={row.id}>
                        <td>{row.serviceDay}</td>
                        <td>{formatTime(row.appointmentDate)}</td>
                        <td>{row.stylistName}</td>
                        <td>{row.clientName}</td>
                        <td>{row.serviceName}</td>
                        <td>{row.status}</td>
                        <td>
                          {row.totalPrice === null
                            ? 'Price to be confirmed'
                            : formatPeso(row.totalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="business-pagination">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous services
              </button>
              <span>
                Page {page} · {report.total} services
              </span>
              <button disabled={page * 12 >= report.total} onClick={() => setPage(page + 1)}>
                Next services
              </button>
            </div>
          </>
        )
      )}
    </section>
  );
}
