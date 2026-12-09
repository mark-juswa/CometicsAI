'use client';
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";

import { useCallback, useEffect, useState } from 'react';
import { Star, RefreshCw } from 'lucide-react';
import { businessRequest } from '@/lib/business/client';
import { AestheticianRatingHistory } from './aesthetician-rating-history';

export type AestheticianRating = {
  id: string;
  name: string;
  completed: number;
  reviews: number;
  rating: number | null;
  feedback: { rating: number; comment: string | null; serviceName: string; createdAt: string }[];
};

export function RatingScore({ rating, reviews }: { rating: number | null; reviews: number }) {
  if (!reviews || rating === null) return <span className="inline-flex rounded-full border border-[#B89B5E] bg-[#F3EBF6] px-2.5 py-1 text-xs font-semibold text-[#3B2342]">No ratings yet</span>;
  return <span className="inline-flex items-center gap-1 font-semibold text-[#4B1D52]">
    <span aria-hidden="true" className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map(n =>
      <Star key={n} size={15} fill={n <= Math.round(rating) ? '#9E7B3C' : 'none'} color="#9E7B3C" />)}</span>
    {Number(rating).toFixed(2)} / 5.0
  </span>;
}

export function AestheticianRatings({ onLoad }: { onLoad?: (rows: AestheticianRating[]) => void }) {
  const searchFilters = useAppliedFilters({search: '', order: 'highest'});

  const [rows, setRows] = useState<AestheticianRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const [search, setSearch] = searchFilters.field("search");
  const [order, setOrder] = searchFilters.field("order");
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
  const visibleRows = rows.filter(row => row.name.toLowerCase().includes(search.trim().toLowerCase()))
    .filter(row => order !== 'needs' || row.reviews === 0)
    .sort((a, b) => order === 'lowest'
      ? (a.rating ?? 6) - (b.rating ?? 6) || a.name.localeCompare(b.name)
      : order === 'needs'
        ? b.completed - a.completed || a.name.localeCompare(b.name)
        : (b.rating ?? -1) - (a.rating ?? -1) || b.reviews - a.reviews || a.name.localeCompare(b.name));

  return <section className="mb-8" aria-labelledby="aesthetician-ratings-title">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-[#8A682C]">Client feedback</p>
        <h2 id="aesthetician-ratings-title" className="font-serif text-2xl text-[#4B1D52]">Aesthetician performance</h2>
      </div>
      <button type="button" onClick={() => void load()} disabled={loading}
        className="inline-flex items-center gap-2 rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-4 py-2 text-sm font-semibold text-[#4B1D52] hover:bg-[#F3EBF6] disabled:cursor-wait">
        <RefreshCw size={15} aria-hidden="true" /> Refresh ratings
      </button>
    </div>
    {error && <p role="alert" className="mb-4 text-[#9A4555]">{error}</p>}
    {loading ? <p role="status" className="text-[#3B2342]">Loading client ratings…</p> :
      rows.length === 0 ? <p className="rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-5 text-[#3B2342]">No aestheticians yet.</p> :
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3" aria-label="Rating summary">
          {[
            { label: 'Reviewed aestheticians', value: `${rated.length} / ${rows.length}` },
            { label: 'Client reviews', value: String(reviewCount) },
            { label: 'Awaiting a first review', value: String(unrated.length) },
          ].map(item => <div key={item.label} className="rounded-xl border border-[#B89B5E]/50 bg-[#FAF8F5] px-5 py-4">
            <p className="text-xs font-medium text-[#3B2342]">{item.label}</p>
            <p className="mt-1 font-serif text-2xl text-[#4B1D52]">{item.value}</p>
          </div>)}
        </div>
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-4" onKeyDown={searchFilters.onKeyDown}>
          <label className="min-w-[180px] flex-1 text-sm font-medium text-[#3B2342]">Search aesthetician
            <input type="search" value={searchFilters.draft.search} onChange={event => setSearch(event.target.value)} placeholder="Search by name" className="mt-1 block w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] p-2 text-[#4B1D52] placeholder:text-[#593A63]" />
          </label>
          <label className="min-w-[180px] text-sm font-medium text-[#3B2342]">Sort ratings
            <select value={searchFilters.draft.order} onChange={event => setOrder(event.target.value)} className="mt-1 block w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] p-2 text-[#4B1D52]">
              <option value="highest">Highest rated</option><option value="lowest">Lowest rated</option><option value="needs">Needs reviews</option>
            </select>
          </label>

        <FilterActions filters={searchFilters} />
</div>
        <ul className="space-y-2.5 rounded-2xl border border-[#B89B5E] bg-[#FAF8F5] p-2.5 sm:p-4" aria-label="Aesthetician ratings">
          {visibleRows.map(row => {
            const satisfaction = row.rating === null ? 0 : Math.round(row.rating * 200) / 10;
            return <li key={row.id}>
              <button type="button" onClick={() => setSelected({ id: row.id, name: row.name })}
                aria-label={`View rating history for ${row.name}`}
                className="grid w-full cursor-pointer gap-3 rounded-xl border border-[#B89B5E]/60 bg-[#FAF8F5] p-4 text-left text-[#4B1D52] transition-colors hover:bg-[#F3EBF6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B1D52] md:grid-cols-[minmax(0,1fr)_minmax(180px,240px)_auto] md:items-center">
                <div className="min-w-0">
                  <h3 className="font-serif text-xl font-semibold text-[#4B1D52]">{row.name}</h3>
                  <p className="mt-1 text-sm font-medium text-[#3B2342]">{row.reviews} {row.reviews === 1 ? 'review' : 'reviews'} · {row.completed} completed {row.completed === 1 ? 'session' : 'sessions'}</p>
                </div>
                <div className="min-w-0">
                  <RatingScore rating={row.rating} reviews={row.reviews} />
                  <div className="mt-2 flex items-center gap-3">
                    <div role="progressbar" aria-label={`${row.name} satisfaction`} aria-valuenow={satisfaction} aria-valuemin={0} aria-valuemax={100}
                      className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E5D8EC]">
                      <div className="h-full rounded-full bg-[#9E7B3C]" style={{ width: `${satisfaction}%` }} />
                    </div>
                    <span className="whitespace-nowrap text-xs font-semibold text-[#3B2342]">{row.reviews ? `${satisfaction}% Satisfaction` : 'Awaiting ratings'}</span>
                  </div>
                </div>
                <span className="whitespace-nowrap text-sm font-semibold text-[#3B2342]">View ratings →</span>
              </button>
            </li>;
          })}
          {visibleRows.length === 0 && <li className="p-4 text-sm font-medium text-[#3B2342]">No aestheticians match these filters.</li>}
        </ul>
      </div>}
    {selected && <AestheticianRatingHistory aesthetician={selected} onClose={() => setSelected(null)} />}
  </section>;
}
