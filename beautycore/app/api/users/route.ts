import { NextResponse } from 'next/server';
import { eq, sql, desc } from 'drizzle-orm';
import { databaseSql, db } from '@/db';
import { clientProfiles, users, userRoleEnum, type UserRole } from '@/db/schema';
import { requireRole } from '@/lib/auth';
import { BusinessError, UUID, mutationOrigin, object } from '@/lib/business/core';

/**
 * GET /api/users — directory for admin screens.
 *
 * Query: ?role=client to filter. Never returns password hashes.
 */
export async function GET(req: Request) {
  try {
    const session = await requireRole(['admin']);
    if (!session) {
      return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
    }

    const role = new URL(req.url).searchParams.get('role') as UserRole | null;
    const valid = role && userRoleEnum.enumValues.includes(role);

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        avatar: users.avatar,
        phone: users.phone,
        isActive: users.isActive,
        createdAt: users.createdAt,
        smsPromoConsent: clientProfiles.smsPromoConsent,
        appointmentCount: sql<number>`(
          select count(*)::int from appointments a where a.client_id = ${users.id}
        )`,
        totalSpent: sql<number>`(
          select coalesce(sum(a.total_price), 0)::int from appointments a
          where a.client_id = ${users.id} and a.status = 'completed'
        )`,
      })
      .from(users)
      .leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
      .where(valid ? eq(users.role, role) : undefined)
      .orderBy(desc(users.createdAt));

    return NextResponse.json({ users: rows });
  } catch (error) {
    console.error('[api/users GET]', error);
    return NextResponse.json({ error: 'Could not load users.' }, { status: 500 });
  }
}

/** PATCH /api/users — change a user's role. Admin only. */
export async function PATCH(req: Request) {
  try {
    const session = await requireRole(['admin']);
    if (!session) {
      return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
    }

    const { id, role } = await req.json();

    if (!id || !role) {
      return NextResponse.json({ error: 'User id and role are required.' }, { status: 400 });
    }
    if (!userRoleEnum.enumValues.includes(role)) {
      return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
    }

    // Guard against an admin removing their own access and locking everyone out.
    if (id === session.userId && role !== 'admin') {
      return NextResponse.json(
        { error: 'You cannot change your own role.' },
        { status: 400 }
      );
    }

    const target = await db.query.users.findFirst({
      where: eq(users.id, id),
      columns: { id: true, role: true },
    });
    if (target?.role === 'stylist' || role === 'stylist') {
      return NextResponse.json(
        { error: 'Manage stylist roles, specialties, and status in Stylist Management.' },
        { status: 400 },
      );
    }

    const [updated] = await db
      .update(users)
      .set({ role })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      });

    if (!updated) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error('[api/users PATCH]', error);
    return NextResponse.json({ error: 'Could not update user.' }, { status: 500 });
  }
}

/** DELETE /api/users?id=... — remove an unbooked account and its private look history. */
export async function DELETE(req: Request) {
  const linkedRecords = 'This account has booking or business records and cannot be deleted.';
  try {
    const session = await requireRole(['admin']);
    if (!session) return NextResponse.json({ error: 'Admins only.' }, { status: 403 });
    mutationOrigin(req, process.env.RENDER_EXTERNAL_URL);

    const id = new URL(req.url).searchParams.get('id');
    if (!id || !UUID.test(id))
      return NextResponse.json({ error: 'Invalid account ID.' }, { status: 400 });
    if (id.toLowerCase() === session.userId.toLowerCase())
      return NextResponse.json({ error: 'You cannot delete your own account.' }, { status: 403 });

    // Keep appointments and business audit records intact. The user lock also
    // prevents new account-owned rows from appearing during this transaction.
    const eligible = `SELECT id FROM users WHERE id = $1 AND role IN ('client', 'stylist')
      AND NOT EXISTS (SELECT 1 FROM appointments WHERE client_id = $1 OR stylist_id = $1)`;
    const statements = [
      databaseSql.query('SELECT role FROM users WHERE id = $1 FOR UPDATE', [id]),
      databaseSql.query(`DELETE FROM client_consultation_jobs WHERE client_id IN (${eligible})`, [id]),
      databaseSql.query(`DELETE FROM client_consultation_results WHERE client_id IN (${eligible})`, [id]),
      databaseSql.query(`DELETE FROM client_reference_images WHERE client_id IN (${eligible})`, [id]),
      databaseSql.query(`DELETE FROM client_consultations WHERE client_id IN (${eligible})`, [id]),
      databaseSql.query(`DELETE FROM ai_generations WHERE client_id IN (${eligible})`, [id]),
      databaseSql.query(`DELETE FROM stylist_work_settings WHERE stylist_id IN (${eligible})`, [id]),
      databaseSql.query(`
        DELETE FROM users
        WHERE id = $1 AND role IN ('client', 'stylist')
          AND NOT EXISTS (
            SELECT 1 FROM appointments WHERE client_id = $1 OR stylist_id = $1
          )
        RETURNING id
      `, [id]),
    ];
    const results = await databaseSql.transaction(statements, { isolationLevel: 'ReadCommitted' });
    const targets = results[0];
    const deleted = results[results.length - 1];

    if (deleted.length) return NextResponse.json({ deleted: true });
    if (!targets.length) return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    if (targets[0].role === 'admin')
      return NextResponse.json({ error: 'Administrator accounts cannot be deleted here.' }, { status: 403 });
    return NextResponse.json({ error: linkedRecords }, { status: 409 });
  } catch (error) {
    if (error instanceof BusinessError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    if (object(error) && error.code === '23503')
      return NextResponse.json({ error: linkedRecords }, { status: 409 });
    console.error('[api/users DELETE]', error);
    return NextResponse.json({ error: 'Could not delete the account.' }, { status: 500 });
  }
}
