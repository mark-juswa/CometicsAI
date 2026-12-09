'use client';
import { useAppliedFilters, FilterActions } from "@/components/applied-filters";

import { useEffect, useRef, useState } from 'react';
import { X, Star } from 'lucide-react';
import { businessRequest } from '@/lib/business/client';
import { formatDate } from './ui';

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  serviceName: string;
  clientName: string;
  createdAt: string;
};

export function AestheticianRatingHistory({ aesthetician, onClose }: {
  aesthetician: { id: string; name: string };
  onClose: () => void;
}) {
  const searchFilters = useAppliedFilters({from: '', to: '', stars: ''}, () => setPage(1));

  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = searchFilters.field("from");
  const [to, setTo] = searchFilters.field("to");
  const [stars, setStars] = searchFilters.field("stars");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page) });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (stars) params.set('stars', stars);
    businessRequest(`/api/admin/aesthetician-ratings/${encodeURIComponent(aesthetician.id)}?${params}`, {
      signal: controller.signal,
    }).then(data => {
      if (!controller.signal.aborted) {
        setReviews(data.reviews ?? []);
        setTotal(Number(data.total) || 0);
      }
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load reviews.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [aesthetician.id, page, from, to, stars]);

  return <dialog ref={dialog} aria-labelledby="aesthetician-rating-history-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[min(680px,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-[#B89B5E] bg-[#FAF8F5] p-0 text-[#4B1D52] shadow-2xl backdrop:bg-[#2E1036]/60">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#B89B5E]/50 bg-[#FAF8F5] p-5 sm:p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[2px] text-[#8A682C]">Client reviews</p>
        <h2 id="aesthetician-rating-history-title" className="mt-1 font-serif text-2xl text-[#4B1D52]">{aesthetician.name}</h2>
        <p className="mt-1 text-sm font-medium text-[#3B2342]">{total} {total === 1 ? 'rating' : 'ratings'} · Most recent first</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Close rating history"
        className="rounded-full border border-[#B89B5E]/60 bg-[#F3EBF6] p-2 text-[#4B1D52]"><X size={18} /></button>
    </div>
    <div className="p-5 sm:p-6">
      <div className="mb-5 grid gap-3 rounded-xl border border-[#B89B5E] bg-[#F3EBF6] p-4 sm:grid-cols-2" onKeyDown={searchFilters.onKeyDown}>
        <label className="text-sm font-medium text-[#3B2342]">Reviewed from<input type="date" value={searchFilters.draft.from} onChange={event => { setFrom(event.target.value);  }} className="mt-1 block w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] p-2 text-[#4B1D52]" /></label>
        <label className="text-sm font-medium text-[#3B2342]">Reviewed through<input type="date" value={searchFilters.draft.to} min={searchFilters.draft.from} onChange={event => { setTo(event.target.value);  }} className="mt-1 block w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] p-2 text-[#4B1D52]" /></label>
        <label className="text-sm font-medium text-[#3B2342]">Star rating<select value={searchFilters.draft.stars} onChange={event => { setStars(event.target.value);  }} className="mt-1 block w-full rounded-lg border border-[#B89B5E] bg-[#FAF8F5] p-2 text-[#4B1D52]"><option value="">All ratings</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} stars</option>)}</select></label>

      <FilterActions filters={searchFilters} />
</div>
      {error && <p role="alert" className="rounded-lg bg-[#F8E9EB] p-3 text-[#9A4555]">{error}</p>}
      {loading ? <p role="status" className="text-[#3B2342]">Loading rating history…</p> :
        reviews.length === 0 && !error ? <p className="rounded-xl bg-[#F3EBF6] p-5 text-[#3B2342]">No ratings match these filters yet.</p> :
        <ol className="space-y-3">{reviews.map(review => <li key={review.id} className="rounded-xl border border-[#B89B5E]/50 bg-[#F3EBF6] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium text-[#4B1D52]">{review.serviceName}</p>
              <p className="text-sm font-medium text-[#3B2342]">{review.clientName}</p>
              <p className="text-xs font-medium text-[#3B2342]">Reviewed {formatDate(review.createdAt)}</p>
            </div>
            <span className="inline-flex items-center gap-1 font-semibold text-[#4B1D52]">
              <Star size={15} fill="#9E7B3C" color="#9E7B3C" aria-hidden="true" />{review.rating} / 5
            </span>
          </div>
          <p className="mt-3 text-sm text-[#4B1D52]">{review.comment?.trim() || 'No written feedback.'}</p>
        </li>)}</ol>}
      {total > 10 && <nav aria-label="Rating history pages" className="mt-5 flex items-center justify-between gap-3 border-t border-[#B89B5E]/50 pt-4">
        <button type="button" disabled={page === 1 || loading} onClick={() => setPage(value => value - 1)}
          className="rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-4 py-2 text-sm font-medium text-[#4B1D52] disabled:cursor-not-allowed">Previous</button>
        <span className="text-sm font-medium text-[#3B2342]">Page {page} of {Math.ceil(total / 10)}</span>
        <button type="button" disabled={page >= Math.ceil(total / 10) || loading} onClick={() => setPage(value => value + 1)}
          className="rounded-lg border border-[#B89B5E] bg-[#FAF8F5] px-4 py-2 text-sm font-medium text-[#4B1D52] disabled:cursor-not-allowed">Next</button>
      </nav>}
    </div>
  </dialog>;
}
