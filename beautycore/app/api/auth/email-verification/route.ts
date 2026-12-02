import { NextResponse } from 'next/server';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { databaseSql } from '@/db';
import { BusinessError, mutationOrigin } from '@/lib/business/core';
import { emailVerificationConfigured, sendRegistrationCode } from '@/lib/registration-email';

export const dynamic = 'force-dynamic';

const enabled = () => process.env.EMAIL_VERIFY_REGISTRATION === 'true';
const digest = (value: string) => createHmac('sha256', process.env.SESSION_SECRET!).update(value).digest('hex');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validEmail = (value: unknown) => typeof value === 'string' && value.trim().length <= 255 &&
  emailPattern.test(value.trim().toLowerCase()) ? value.trim().toLowerCase() : null;

export async function GET() {
  return NextResponse.json({ enabled: enabled(), available: emailVerificationConfigured() },
    { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!enabled() || !emailVerificationConfigured())
    return NextResponse.json({ error: 'Email verification is not available yet.' }, { status: 503 });
  try { mutationOrigin(request, process.env.RENDER_EXTERNAL_URL); }
  catch (error) { return NextResponse.json({ error: 'Same-origin request required.' }, { status: error instanceof BusinessError ? error.status : 403 }); }
  try {
    const body = await request.json();
    const email = validEmail(body?.email);
    if (!email) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });

    const source = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim();
    const senderHash = digest(`email-source:${source || email}`);
    if (source) {
      const [limit] = await databaseSql.query(
        `SELECT count(*)::int AS count FROM registration_email_verifications
         WHERE sender_hash=$1 AND sent_at>now()-interval '1 hour'`, [senderHash]);
      if (Number(limit?.count) >= 8)
        return NextResponse.json({ error: 'Too many code requests. Try again later.' }, { status: 429 });
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = digest(`${email}|${code}`);
    const reserved = await databaseSql.query(`
      INSERT INTO registration_email_verifications
        (email,code_hash,expires_at,next_send_at,sent_at,sender_hash,window_started_at)
      VALUES ($1,$2,now()+interval '10 minutes',now()+interval '1 minute',now(),$3,now())
      ON CONFLICT (email) DO UPDATE SET
        code_hash=EXCLUDED.code_hash, expires_at=EXCLUDED.expires_at,
        next_send_at=EXCLUDED.next_send_at, sent_at=EXCLUDED.sent_at,
        sender_hash=EXCLUDED.sender_hash,
        window_started_at=CASE WHEN registration_email_verifications.window_started_at < now()-interval '1 hour'
          THEN now() ELSE registration_email_verifications.window_started_at END,
        sent_count=CASE WHEN registration_email_verifications.window_started_at < now()-interval '1 hour'
          THEN 1 ELSE registration_email_verifications.sent_count+1 END,
        attempts=0, verified_at=NULL
      WHERE registration_email_verifications.next_send_at<=now()
        AND (registration_email_verifications.window_started_at < now()-interval '1 hour'
          OR registration_email_verifications.sent_count<5)
      RETURNING email`, [email, codeHash, senderHash]);
    if (!reserved.length)
      return NextResponse.json({ error: 'Please wait before requesting another code.' }, { status: 429 });

    if (!await sendRegistrationCode(email, code)) {
      await databaseSql.query(`DELETE FROM registration_email_verifications WHERE email=$1 AND code_hash=$2 AND verified_at IS NULL`, [email, codeHash]);
      return NextResponse.json({ error: 'Could not send the email. Please try again shortly.' }, { status: 503 });
    }
    return NextResponse.json({ sent: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[email verification send]', (error as { code?: string }).code ?? 'unexpected');
    return NextResponse.json({ error: 'Could not send a verification code.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!enabled() || !emailVerificationConfigured())
    return NextResponse.json({ error: 'Email verification is not available yet.' }, { status: 503 });
  try { mutationOrigin(request, process.env.RENDER_EXTERNAL_URL); }
  catch (error) { return NextResponse.json({ error: 'Same-origin request required.' }, { status: error instanceof BusinessError ? error.status : 403 }); }
  try {
    const body = await request.json();
    const email = validEmail(body?.email);
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!email || !/^\d{6}$/.test(code))
      return NextResponse.json({ error: 'Enter the six-digit code sent to your email.' }, { status: 400 });
    const [row] = await databaseSql.query(`
      UPDATE registration_email_verifications SET attempts=attempts+1
      WHERE email=$1 AND expires_at>now() AND attempts<5 AND verified_at IS NULL
      RETURNING code_hash`, [email]);
    if (!row || !timingSafeEqual(Buffer.from(row.code_hash, 'hex'), Buffer.from(digest(`${email}|${code}`), 'hex')))
      return NextResponse.json({ error: 'The code is incorrect or expired. Request a new code if needed.' }, { status: 400 });
    await databaseSql.query(`UPDATE registration_email_verifications SET verified_at=now()
      WHERE email=$1 AND code_hash=$2 AND expires_at>now()`, [email, row.code_hash]);
    return NextResponse.json({ verified: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[email verification check]', (error as { code?: string }).code ?? 'unexpected');
    return NextResponse.json({ error: 'Could not verify the code.' }, { status: 500 });
  }
}
