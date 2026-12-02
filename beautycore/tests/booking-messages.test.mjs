import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { processBookingMessages } from '../scripts/booking-message-worker.mjs';

test('booking and reminder emails follow appointment status and rescheduling', async () => {
  const db = new PGlite();
  const booking = '10000000-0000-4000-8000-000000000001';
  const client = '10000000-0000-4000-8000-000000000002';
  const now = new Date();
  const at = minutes => new Date(now.getTime() + minutes * 60_000);
  const query = async (stmt, values) => (await db.query(stmt, values)).rows;
  const env = {
    BOOKING_MESSAGES_ENABLED: 'true',
    EMAILJS_SERVICE_ID: 'fake-service', EMAILJS_PUBLIC_KEY: 'fake-public',
    EMAILJS_PRIVATE_KEY: 'fake-private', EMAILJS_BOOKING_TEMPLATE_ID: 'booking',
    EMAILJS_REMINDER_TEMPLATE_ID: 'reminder', CLICKSEND_USERNAME: 'fake-user', CLICKSEND_API_KEY: 'fake-key',
  };
  const calls = [];
  const fetcher = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, body });
    if (body.template_id === 'booking' && calls.length === 1) return new Response(null, { status: 429 });
    return body.messages
      ? Response.json({ response_code: 'SUCCESS', data: { queued_count: 1, blocked_count: 0 } })
      : new Response('OK');
  };
  try {
    await db.exec(`
      CREATE TABLE users (id uuid PRIMARY KEY, name text, email text, phone text, role text, is_active boolean);
      CREATE TABLE client_profiles (user_id uuid PRIMARY KEY, sms_promo_consent boolean);
      CREATE TABLE appointments (id uuid PRIMARY KEY, client_id uuid, service_name text,
        appointment_date timestamp, created_at timestamp DEFAULT (now() AT TIME ZONE 'UTC'), status text);
    `);
    const migration = readFileSync(new URL('../db/migrations/0017_booking_messages.sql', import.meta.url), 'utf8');
    await db.exec(migration);
    await db.exec(migration);
    await query("INSERT INTO users VALUES ($1,'Maria Cruz','client@example.test','09171234567','client',true)", [client]);
    await query('INSERT INTO client_profiles VALUES ($1,false)', [client]);
    await query("INSERT INTO appointments (id,client_id,service_name,appointment_date,status) VALUES ($1,$2,'Manicure',$3,'pending')", [booking, client, at(120).toISOString()]);
    assert.equal((await query('SELECT count(*)::int AS n FROM booking_message_jobs'))[0].n, 4);

    await processBookingMessages(query, { env: {}, fetcher, now: at(1) });
    assert.equal(calls.length, 0);
    await processBookingMessages(query, { env, fetcher, now: at(1) });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.template_params.booking_status, 'Pending salon assignment');
    assert.equal(calls[0].body.template_params.to_email, 'client@example.test');
    assert.match(calls[0].body.template_params.appointment_time, / PHT$/);
    await processBookingMessages(query, { env, fetcher, now: at(2) });
    await processBookingMessages(query, { env, fetcher, now: at(3) });
    assert.deepEqual(calls.map(call => call.body.template_id), ['booking', 'booking']);

    await query("UPDATE appointments SET appointment_date=$2, status='pending' WHERE id=$1", [booking, at(150).toISOString()]);
    await query('UPDATE client_profiles SET sms_promo_consent=true WHERE user_id=$1', [client]);
    await processBookingMessages(query, { env, fetcher, now: at(89) });
    await processBookingMessages(query, { env, fetcher, now: at(90) });
    assert.equal(calls.length, 2); // Old slot and unconfirmed new slot both stay silent.
    await query("UPDATE appointments SET status='confirmed' WHERE id=$1", [booking]);
    await Promise.all([
      processBookingMessages(query, { env, fetcher, now: at(91) }),
      processBookingMessages(query, { env, fetcher, now: at(91) }),
    ]);
    assert.equal(calls.length, 3); // No SMS is sent even with consent and credentials.
    assert.equal(calls.find(call => call.body.template_id === 'reminder').body.template_params.booking_status, 'Confirmed');
    assert.ok(calls.every(call => call.url === 'https://api.emailjs.com/api/v1.0/email/send'));
    await query("UPDATE appointments SET appointment_date=$2 WHERE id=$1", [booking, at(240).toISOString()]);
    await query("UPDATE appointments SET status='cancelled' WHERE id=$1", [booking]);
    await processBookingMessages(query, { env, fetcher, now: at(181) });
    assert.equal(calls.length, 3);
  } finally {
    await db.close();
  }
});

test('SMS credentials alone never trigger a text', async () => {
  let claimed = false;
  await processBookingMessages(() => { claimed = true; throw new Error('Unexpected job claim'); }, {
    env: { BOOKING_MESSAGES_ENABLED: 'true', UNISMS_SECRET_KEY: 'test', UNISMS_SENDER_ID: 'test',
      PHILSMS_API_TOKEN: 'test', PHILSMS_SENDER_ID: 'test', CLICKSEND_USERNAME: 'test', CLICKSEND_API_KEY: 'test' },
  });
  assert.equal(claimed, false);
});
