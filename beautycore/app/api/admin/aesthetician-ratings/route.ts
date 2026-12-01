import { NextResponse } from 'next/server';
import { databaseSql } from '@/db';
import { requireRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!await requireRole(['admin']))
      return NextResponse.json({ error: 'Admins only.' }, { status: 403 });

    const aestheticians = await databaseSql.query(`
      SELECT u.id, u.name, coalesce(c.completed, 0)::int AS completed,
        coalesce(scores.reviews, 0)::int AS reviews, scores.rating,
        coalesce(recent.feedback, '[]'::json) AS feedback
      FROM users u
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS completed FROM appointments
        WHERE stylist_id = u.id AND status = 'completed'
      ) c ON true
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS reviews,
          round(avg(rating)::numeric, 2)::float8 AS rating
        FROM appointment_reviews WHERE stylist_id = u.id
      ) scores ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'rating', item.rating, 'comment', item.comment,
          'serviceName', item.service_name, 'createdAt', item.created_at
        ) ORDER BY item.created_at DESC, item.id DESC) AS feedback
        FROM (
          SELECT r.id, r.rating, r.comment, r.created_at, a.service_name
          FROM appointment_reviews r JOIN appointments a ON a.id = r.appointment_id
          WHERE r.stylist_id = u.id
          ORDER BY r.created_at DESC, r.id DESC LIMIT 5
        ) item
      ) recent ON true
      WHERE u.role = 'stylist'
      ORDER BY u.name, u.id
    `);
    return NextResponse.json({ aestheticians }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[aesthetician ratings]', error);
    return NextResponse.json({ error: 'Could not load aesthetician ratings.' }, { status: 500 });
  }
}
