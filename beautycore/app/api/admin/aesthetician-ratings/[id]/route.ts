import { NextResponse } from 'next/server';
import { databaseSql } from '@/db';
import { requireRole } from '@/lib/auth';
import { UUID } from '@/lib/business/core';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!await requireRole(['admin']))
      return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
    const { id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: 'Invalid aesthetician ID.' }, { status: 400 });
    const rawPage = new URL(request.url).searchParams.get('page') ?? '1';
    if (!/^[1-9]\d{0,4}$/.test(rawPage))
      return NextResponse.json({ error: 'Invalid page.' }, { status: 400 });
    const page = Number(rawPage);
    const params = new URL(request.url).searchParams;
    const from = params.get('from') || null;
    const to = params.get('to') || null;
    const stars = params.get('stars') || null;
    if ([from, to].some(value => value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)))) ||
        (from && to && from > to) || (stars && !/^[1-5]$/.test(stars)))
      return NextResponse.json({ error: 'Invalid rating filters.' }, { status: 400 });
    const filter = `r.stylist_id = $1
      AND ($2::date IS NULL OR (r.created_at AT TIME ZONE 'Asia/Manila')::date >= $2::date)
      AND ($3::date IS NULL OR (r.created_at AT TIME ZONE 'Asia/Manila')::date <= $3::date)
      AND ($4::integer IS NULL OR r.rating = $4::integer)`;
    const [people, totals, reviews] = await Promise.all([
      databaseSql.query("SELECT id, name FROM users WHERE id = $1 AND role = 'stylist'", [id]),
      databaseSql.query(`SELECT count(*)::int AS total FROM appointment_reviews r WHERE ${filter}`, [id, from, to, stars]),
      databaseSql.query(`
        SELECT r.id, r.rating, r.comment, r.created_at AS "createdAt",
          a.service_name AS "serviceName", c.name AS "clientName"
        FROM appointment_reviews r JOIN appointments a ON a.id = r.appointment_id
          JOIN users c ON c.id = r.client_id
        WHERE ${filter}
        ORDER BY r.created_at DESC, r.id DESC LIMIT 10 OFFSET $5
      `, [id, from, to, stars, (page - 1) * 10]),
    ]);
    if (!people.length) return NextResponse.json({ error: 'Aesthetician not found.' }, { status: 404 });
    return NextResponse.json({ aesthetician: people[0], reviews, total: totals[0].total, page }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[aesthetician rating history]', error);
    return NextResponse.json({ error: 'Could not load rating history.' }, { status: 500 });
  }
}
