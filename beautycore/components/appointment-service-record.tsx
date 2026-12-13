'use client';
import { useRef, useState } from 'react';
import { businessRequest } from '../lib/business/client';
import type { AppointmentReview, ServiceRecord } from '../lib/business/workflow-types';
import { formatDate, formatTime } from './ui';
import { Star } from 'lucide-react';
export function AppointmentServiceRecord({ record }: { record: ServiceRecord }) {
  return (
    <div className="mt-3 text-sm text-secondary">
      {record.tracking&&<div aria-label="Service timing">{(['arrived_at','started_at','ended_at','no_show_at'] as const).map(key=>record.tracking?.[key]?<p key={key}>{({arrived_at:'Arrived',started_at:'Service started',ended_at:'Service ended',no_show_at:'Marked No-Show'})[key]}: {formatDate(record.tracking[key]!)} {formatTime(record.tracking[key]!)}</p>:null)}</div>}
      {!!record.activity?.length&&<details><summary>Appointment activity ({record.activity.length})</summary><ol>{record.activity.map(event=><li key={event.id}>{event.action.replaceAll('_',' ')} · {formatDate(event.happened_at)} {formatTime(event.happened_at)} · {event.source==='system'?'System':event.actor_id?'Staff/account '+event.actor_id:'Recorded in database'}{event.explanation?' · '+event.explanation:''}</li>)}</ol></details>}
      {record.completedAt && (
        <p>
          Completed {formatDate(record.completedAt)} at {formatTime(record.completedAt)}
        </p>
      )}
      {!!record.inventoryConsumption?.length&&<details className="my-3"><summary>Stock usage and corrections</summary><ul>{record.inventoryConsumption.map((r,i)=><li key={i}>{r.productName} · {r.equipment?'Reusable tool; not deducted':Number(r.netQuantity)+' '+r.unit+' deducted (net)'}{Number(r.shortage)>0?' · '+Number(r.shortage)+' '+r.unit+' short; admin review needed':''}</li>)}</ul></details>}
      {!!record.products?.length && (
        <div>
          <p className="font-semibold">Products used</p>
          <ul>
            {record.products.map((product, index) => (
              <li key={index}>
                {product.productName}
                {product.brand ? ` — ${product.brand}` : ''}
                {product.quantity !== null ? ` · ${product.quantity} ${product.unit}` : ''}
                {product.unitCost !== null ? ` · PHP ${product.unitCost} per ${product.unit}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      {record.review && <ReviewSummary review={record.review} />}
    </div>
  );
}
export function ReviewSummary({ review }: { review: AppointmentReview }) {
  return (
    <div aria-label="Submitted review" className="my-3 rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-3 text-[#4B1D52]">
      <p className="font-medium">Client rating: {review.rating}/5</p>
      <span aria-hidden="true" className="mt-1 flex gap-1">
        {[1, 2, 3, 4, 5].map(n => <Star key={n} size={15} color="#9E7B3C" fill={n <= review.rating ? '#9E7B3C' : 'none'} />)}
      </span>
      {review.comment && <p className="mt-2">{review.comment}</p>}
    </div>
  );
}
export function AppointmentReviewForm({
  id,
  review,
  onSubmitted,
}: {
  id: string;
  review?: AppointmentReview | null;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const lock = useRef(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await businessRequest(`/api/appointments/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: Number(rating), comment: comment.trim() || null }),
      });
      setSubmitted(true);
      onSubmitted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit your review.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (review) return null;
  if (submitted) return <p role="status">Your review has been submitted.</p>;
  return (
    <form
      onSubmit={submit}
      className="business-panel service-workflow-form"
      aria-label="Review completed appointment"
    >
      <h3>Rate your aesthetician</h3>
      <p className="text-sm text-secondary">
        One review per completed appointment. Check your review before submitting.
      </p>
      <label>
        Rating
        <select required value={rating} disabled={busy} onChange={(e) => setRating(e.target.value)}>
          <option value="">Choose 1–5</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} / 5
            </option>
          ))}
        </select>
      </label>
      <label>
        Review (optional)
        <textarea
          maxLength={1000}
          disabled={busy}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy} className="studio-secondary-button">
        {busy ? 'Submitting…' : 'Submit review'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
