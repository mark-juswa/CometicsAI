'use client';

import { useCallback, useEffect, useState } from 'react';
import { Star, RefreshCw } from 'lucide-react';
import { businessRequest } from '@/lib/business/client';
import { formatDate } from './ui';

export type AestheticianRating = {
  id: string;
  name: string;
  completed: number;
  reviews: number;
  rating: number | null;
  feedback: { rating: number; comment: string | null; serviceName: string; createdAt: string }[];
};

export function RatingScore({ rating, reviews }: { rating: number | null; reviews: number }) {
  if (!reviews || rating === null) return <span className="text-sm text-[#594C5D]">No ratings yet</span>;
  return <span className="inline-flex items-center gap-1 font-semibold text-[#4B1D52]">
    <span aria-hidden="true" className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map(n =>
      <Star key={n} size={15} fill={n <= Math.round(rating) ? '#9E7B3C' : 'none'} color="#9E7B3C" />)}</span>
    {Number(rating).toFixed(2)} / 5.0
  </span>;
}

export function AestheticianRatings({ onLoad }: { onLoad?: (rows: AestheticianRating[]) => void }) {
  const [rows, setRows] = useState<AestheticianRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await businessRequest('/api/admin/aesthetician-ratings');
      const next = (data.aestheticians ?? []) as AestheticianRating[];
      setRows(next);
      onLoad?.(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load ratings.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [onLoad]);
  useEffect(() => {
    void load();
    const refresh = () => { if (document.visibilityState === 'visible') void load(true); };
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);

  const rated = rows.filter(row => row.reviews > 0 && row.rating !== null)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews || a.name.localeCompare(b.name));
  const unrated = rows.filter(row => !row.reviews || row.rating === null)
    .sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name));
  const reviewCount = rows.reduce((sum, row) => sum + row.reviews, 0);

  return <section className="mb-8" aria-labelledby="aesthetician-ratings-title">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-[#846B38]">Client feedback</p>
        <h2 id="aesthetician-ratings-title" className="font-serif text-2xl text-[#4B1D52]">Aesthetician performance</h2>
      </div>
      <button type="button" onClick={() => void load()} disabled={loading}
        className="inline-flex items-center gap-2 rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-4 py-2 text-sm font-medium text-[#4B1D52] disabled:opacity-60">
        <RefreshCw size={15} aria-hidden="true" /> Refresh ratings
      </button>
    </div>
    {error && <p role="alert" className="mb-4 text-[#9A4555]">{error}</p>}
    {loading ? <p role="status" className="text-[#594C5D]">Loading client ratings…</p> :
      rows.length === 0 ? <p className="rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-5 text-[#594C5D]">No aestheticians yet.</p> :
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3" aria-label="Rating summary">
          {[
            { label: 'Reviewed aestheticians', value: `${rated.length} / ${rows.length}` },
            { label: 'Client reviews', value: String(reviewCount) },
            { label: 'Awaiting a first review', value: String(unrated.length) },
          ].map(item => <div key={item.label} className="rounded-xl border border-[#B89B5E]/50 bg-[#FAF8F5] px-5 py-4">
            <p className="text-xs text-[#594C5D]">{item.label}</p>
            <p className="mt-1 font-serif text-2xl text-[#4B1D52]">{item.value}</p>
          </div>)}
        </div>
        {rated.length > 0 ? <div className="grid gap-4 lg:grid-cols-2">
          {rated.map(row => {
            const satisfaction = Math.round((row.rating ?? 0) * 200) / 10;
            return <details key={row.id} className="group rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-5 text-[#4B1D52] shadow-sm">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#846B38]">Client rated</p>
                    <h3 className="mt-1 font-serif text-xl text-[#4B1D52]">{row.name}</h3></div>
                  <span className="rounded-full border border-[#B89B5E]/60 bg-[#F3EBF6] px-3 py-1 text-xs font-medium text-[#4B1D52]">Feedback <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">›</span></span>
                </div>
                <div className="mt-4"><RatingScore rating={row.rating} reviews={row.reviews} /></div>
                <p className="mt-2 text-sm text-[#594C5D]">{row.reviews} {row.reviews === 1 ? 'review' : 'reviews'} · {row.completed} completed sessions</p>
                <div className="mt-4 flex items-center justify-between text-sm font-medium"><span>Satisfaction</span><strong>{satisfaction}%</strong></div>
                <div role="progressbar" aria-label={`${row.name} satisfaction`} aria-valuenow={satisfaction} aria-valuemin={0} aria-valuemax={100}
                  className="mt-2 h-2 overflow-hidden rounded-full bg-[#E5D8EC]">
                  <div className="h-full rounded-full bg-[#9E7B3C]" style={{ width: `${satisfaction}%` }} />
                </div>
              </summary>
              <div className="mt-5 border-t border-[#B89B5E]/50 pt-4">
                <h4 className="mb-3 font-medium">Recent client feedback</h4>
                <ul className="space-y-3">{row.feedback.map((item, index) =>
                  <li key={`${item.createdAt}-${index}`} className="rounded-lg bg-[#F3EBF6] p-3 text-sm">
                    <p className="font-medium">{item.rating} ★ / 5 · {item.serviceName}</p>
                    <p className="text-xs text-[#594C5D]">{formatDate(item.createdAt)}</p>
                    {item.comment && <p className="mt-2 text-[#4B1D52]">{item.comment}</p>}
                  </li>)}</ul>
              </div>
            </details>;
          })}
        </div> : <p className="rounded-xl border border-[#B89B5E]/50 bg-[#FAF8F5] p-5 text-sm text-[#594C5D]">Client ratings will appear here after completed appointments are reviewed.</p>}
        {unrated.length > 0 && <details className="rounded-xl border border-[#B89B5E]/50 bg-[#FAF8F5] p-4 text-[#4B1D52]">
          <summary className="cursor-pointer font-medium">Awaiting first review <span className="ml-2 text-sm font-normal text-[#594C5D]">{unrated.length} aestheticians</span></summary>
          <ul className="mt-4 grid gap-2 border-t border-[#B89B5E]/40 pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {unrated.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-[#F3EBF6] px-3 py-2 text-sm">
              <span className="font-medium">{row.name}</span><span className="text-[#594C5D]">{row.completed} completed</span>
            </li>)}
          </ul>
        </details>}
      </div>}
  </section>;
}
