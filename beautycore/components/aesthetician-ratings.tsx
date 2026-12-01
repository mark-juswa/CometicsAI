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
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(row => {
          const satisfaction = row.rating === null ? 0 : Math.round(row.rating * 200) / 10;
          return <details key={row.id} className="group rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-5 text-[#4B1D52]">
            <summary className="cursor-pointer list-none">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-serif text-xl text-[#4B1D52]">{row.name}</h3>
                <span className="text-xs text-[#846B38]">View feedback</span>
              </div>
              <div className="mt-3"><RatingScore rating={row.rating} reviews={row.reviews} /></div>
              <p className="mt-2 text-sm text-[#594C5D]">{row.reviews} reviews · {row.completed} completed sessions</p>
              <p className="mt-3 text-sm font-medium">{row.reviews ? `${satisfaction}% Satisfaction` : 'Awaiting client ratings'}</p>
              <div role="progressbar" aria-label={`${row.name} satisfaction`} aria-valuenow={satisfaction} aria-valuemin={0} aria-valuemax={100}
                className="mt-2 h-2 overflow-hidden rounded-full bg-[#E5D8EC]">
                <div className="h-full rounded-full bg-[#9E7B3C]" style={{ width: `${satisfaction}%` }} />
              </div>
            </summary>
            <div className="mt-5 border-t border-[#B89B5E] pt-4">
              <h4 className="mb-2 font-medium">Recent client feedback</h4>
              {row.feedback.length === 0 ? <p className="text-sm text-[#594C5D]">No reviews yet.</p> :
                <ul className="space-y-3">{row.feedback.map((item, index) =>
                  <li key={`${item.createdAt}-${index}`} className="rounded-lg bg-[#F3EBF6] p-3 text-sm">
                    <p className="font-medium">{item.rating} ★ / 5 · {item.serviceName}</p>
                    <p className="text-xs text-[#594C5D]">{formatDate(item.createdAt)}</p>
                    {item.comment && <p className="mt-2 text-[#4B1D52]">{item.comment}</p>}
                  </li>)}</ul>}
            </div>
          </details>;
        })}
      </div>}
  </section>;
}
