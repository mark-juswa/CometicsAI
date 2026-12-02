import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, databaseSql } from '@/db';
import { users, userRoleEnum, type UserRole } from '@/db/schema';
import { hashPassword, createSession } from '@/lib/auth';
import { normalizePhilippineMobile, validBirthday } from '@/lib/client-registration';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.toLowerCase().trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';
    const birthday = typeof body?.birthday === 'string' ? body.birthday.trim() : '';
    const address = typeof body?.address === 'string' ? body.address.trim() : '';
    const phone = typeof body?.phone === 'string' ? normalizePhilippineMobile(body.phone) : null;
    const smsPromoConsent = false;
    const requestedRole = body?.role as UserRole | undefined;

    // ─── Validation ─────────────────────────────────────────────────────────
    if (!name || !email || !password || !birthday || !address || !phone) {
      return NextResponse.json(
        { error: 'Full name, birthday, address, Philippine mobile number, email, and password are required.' },
        { status: 400 }
      );
    }

    if (name.length > 255 || address.length > 500 || !validBirthday(birthday))
      return NextResponse.json({ error: 'Check your name, birthday, and address.' }, { status: 400 });
    if (body.smsPromoConsent != null && typeof body.smsPromoConsent !== 'boolean')
      return NextResponse.json({ error: 'Invalid SMS preference.' }, { status: 400 });

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }
    if (password !== confirmPassword)
      return NextResponse.json({ error: 'Passwords do not match.' }, { status: 400 });

    // Self-registration is client-only. Admin and stylist accounts are created
    // by an admin, so an attacker can't POST their way to a privileged role.
    let role: UserRole = 'client';
    if (requestedRole && requestedRole !== 'client') {
      if (!userRoleEnum.enumValues.includes(requestedRole)) {
        return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
      }
      role = 'client';
    }

    const existing = await db.query.users.findFirst({
      where: eq(users.email, email),
    });
    if (existing) {
      return NextResponse.json(
        { error: 'An account with that email already exists.' },
        { status: 409 }
      );
    }

    const verifyEmail = process.env.EMAIL_VERIFY_REGISTRATION === 'true';
    if (verifyEmail) {
      const emailMatch = await databaseSql.query(`SELECT 1 FROM registration_email_verifications
        WHERE email=$1 AND verified_at IS NOT NULL AND expires_at>now()`, [email]);
      if (!emailMatch.length)
        return NextResponse.json({ error: 'Verify your email address before creating your account.' }, { status: 400 });
    }

    // ─── Create ─────────────────────────────────────────────────────────────
    const passwordHash = await hashPassword(password);

    const userId = randomUUID();
    // Both records commit together, so a missing migration cannot leave an
    // account without its required client profile.
    await databaseSql.transaction([
      databaseSql.query(
        verifyEmail
          ? `INSERT INTO users (id, name, email, password_hash, role, phone)
             SELECT $1,$2,$3,$4,'client',$5 WHERE EXISTS
               (SELECT 1 FROM registration_email_verifications
                WHERE email=$3 AND verified_at IS NOT NULL AND expires_at>now())`
          : "INSERT INTO users (id, name, email, password_hash, role, phone) VALUES ($1, $2, $3, $4, 'client', $5)",
        [userId, name, email, passwordHash, phone],
      ),
      databaseSql.query(
        'INSERT INTO client_profiles (user_id, birthday, address, sms_promo_consent, sms_promo_consent_at) VALUES ($1, $2::date, $3, $4, $5::timestamptz)',
        [userId, birthday, address, smsPromoConsent, smsPromoConsent ? new Date().toISOString() : null],
      ),
      ...(verifyEmail ? [databaseSql.query('DELETE FROM registration_email_verifications WHERE email=$1', [email])] : []),
    ]);

    await createSession({
      userId,
      email,
      name,
      role,
    });

    return NextResponse.json(
      {
        user: {
          id: userId,
          name,
          email,
          role,
          avatar: null,
        },
        smsStatus: 'unavailable',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[auth/register]', { code: (error as { code?: string })?.code ?? 'unexpected' });
    if ((error as { code?: string })?.code === '23505')
      return NextResponse.json({ error: 'An account with that email already exists.' }, { status: 409 });
    return NextResponse.json(
      { error: 'Something went wrong creating your account.' },
      { status: 500 }
    );
  }
}
