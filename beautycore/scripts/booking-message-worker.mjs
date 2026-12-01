import { neon } from '@neondatabase/serverless';
import { createRequire } from 'node:module';
import { normalizePhilippineMobile } from '../lib/client-registration.ts';
import { clickSendAcceptedOneMessage } from '../lib/sms-response.ts';

const require = createRequire(import.meta.url);
const dateFormat = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
});

export const claimMessage = `
  WITH candidate AS (
    SELECT j.appointment_id, j.appointment_at, j.kind, j.channel,
           a.status, a.service_name, a.appointment_date AS starts_at,
           u.name, u.email, u.phone
    FROM booking_message_jobs j
    JOIN appointments a ON a.id = j.appointment_id
    JOIN users u ON u.id = a.client_id AND u.is_active AND u.role = 'client'
    LEFT JOIN client_profiles p ON p.user_id = u.id
    WHERE j.channel = $1
      AND j.state = 'pending'
      AND j.available_at BETWEEN $2::timestamptz - interval '1 hour' AND $2::timestamptz
      AND (a.appointment_date AT TIME ZONE 'UTC') > $2::timestamptz
      AND (j.kind = 'booking_received' OR a.appointment_date = j.appointment_at)
      AND (j.channel <> 'sms' OR (p.sms_promo_consent AND u.phone IS NOT NULL))
      AND (
        (j.kind = 'reminder' AND a.status = 'confirmed')
        OR (j.kind = 'booking_received' AND a.status IN ('pending', 'confirmed')
            AND (a.created_at AT TIME ZONE 'UTC') >= $2::timestamptz - interval '30 minutes')
      )
      AND j.kind = ANY($3::text[])
    ORDER BY j.available_at, j.appointment_id
    LIMIT 1
    FOR UPDATE OF j SKIP LOCKED
  )
  UPDATE booking_message_jobs j SET state = 'sending', attempts = j.attempts + 1
  FROM candidate c
  WHERE (j.appointment_id, j.appointment_at, j.kind, j.channel) =
        (c.appointment_id, c.appointment_at, c.kind, c.channel)
  RETURNING j.appointment_id, j.appointment_at::text, j.kind, j.attempts,
    c.status, c.service_name, c.name, c.email, c.phone,
    extract(epoch FROM c.starts_at AT TIME ZONE 'UTC')::double precision AS starts_epoch
`;

const finishMessage = `
  UPDATE booking_message_jobs SET state = $5,
    available_at = CASE WHEN $5 = 'pending' THEN $6::timestamptz ELSE available_at END
  WHERE appointment_id = $1 AND appointment_at = $2::timestamp
    AND kind = $3 AND channel = $4 AND state = 'sending'
`;

function configuredChannels(env) {
  const emailKinds = [];
  if (env.EMAILJS_SERVICE_ID && env.EMAILJS_PUBLIC_KEY && env.EMAILJS_PRIVATE_KEY) {
    if (env.EMAILJS_BOOKING_TEMPLATE_ID) emailKinds.push('booking_received');
    if (env.EMAILJS_REMINDER_TEMPLATE_ID) emailKinds.push('reminder');
  }
  const channels = [];
  if (emailKinds.length) channels.push(['email', emailKinds]);
  if (env.CLICKSEND_USERNAME && env.CLICKSEND_API_KEY)
    channels.push(['sms', ['booking_received', 'reminder']]);
  return channels;
}

async function deliver(channel, job, env, fetcher) {
  const appointmentTime = dateFormat.format(new Date(job.starts_epoch * 1000)) + ' PHT';
  const reminder = job.kind === 'reminder';
  const confirmed = job.status === 'confirmed';
  const signal = AbortSignal.timeout(8_000);
  let response;
  try {
    if (channel === 'email') {
      response = await fetcher('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: env.EMAILJS_SERVICE_ID,
          template_id: reminder ? env.EMAILJS_REMINDER_TEMPLATE_ID : env.EMAILJS_BOOKING_TEMPLATE_ID,
          user_id: env.EMAILJS_PUBLIC_KEY,
          accessToken: env.EMAILJS_PRIVATE_KEY,
          template_params: {
            to_email: job.email,
            client_name: job.name,
            service_name: job.service_name,
            appointment_time: appointmentTime,
            booking_status: confirmed ? 'Confirmed' : 'Pending salon assignment',
          },
        }),
      });
      return response.ok ? 'accepted' : response.status === 429 ? 'rate_limited' : response.status >= 500 ? 'uncertain' : 'failed';
    }

    const to = normalizePhilippineMobile(job.phone ?? '');
    if (!to) return 'failed';
    const status = reminder ? 'Appointment reminder' : confirmed ? 'Booking confirmed' : 'Booking received (pending)';
    const body = "Andrea's Aesthetic & Wellness: " + status + '. ' + appointmentTime + '.';
    const credentials = Buffer.from(env.CLICKSEND_USERNAME + ':' + env.CLICKSEND_API_KEY).toString('base64');
    response = await fetcher('https://rest.clicksend.com/v3/sms/send', {
      method: 'POST', signal,
      headers: { Authorization: 'Basic ' + credentials, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ source: 'beautycore', to, body }] }),
    });
    if (response.status === 429) return 'rate_limited';
    if (response.status >= 500) return 'uncertain';
    if (!response.ok) return 'failed';
    return clickSendAcceptedOneMessage(await response.json()) ? 'accepted' : 'failed';
  } catch {
    // A timeout or lost response can follow acceptance. Avoid duplicate messages.
    return 'uncertain';
  }
}

export async function processBookingMessages(query, { env = process.env, fetcher = fetch, now = new Date() } = {}) {
  if (env.BOOKING_MESSAGES_ENABLED !== 'true') return;
  const results = await Promise.allSettled(configuredChannels(env).map(async ([channel, kinds]) => {
    const [job] = await query(claimMessage, [channel, now.toISOString(), kinds]);
    if (!job) return;

    const outcome = await deliver(channel, job, env, fetcher);
    const retry = outcome === 'rate_limited' && job.attempts < 3;
    const state = retry ? 'pending' : outcome === 'rate_limited' ? 'failed' : outcome;
    const retryAt = new Date(now.getTime() + job.attempts * 30_000).toISOString();
    await query(finishMessage, [job.appointment_id, job.appointment_at, job.kind, channel, state, retryAt]);
    if (state === 'failed' || state === 'uncertain')
      console.warn('Booking message %s for %s via %s is %s.', job.kind, job.appointment_id, channel, state);
  }));
  if (results.some(result => result.status === 'rejected'))
    throw new Error('Booking message queue could not be processed.');
}

export function startBookingMessageWorker() {
  require('@next/env').loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
  if (process.env.BOOKING_MESSAGES_ENABLED !== 'true' || !configuredChannels(process.env).length) return () => {};

  let busy = false;
  let warned = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      if (!process.env.DATABASE_URL) throw new Error('Missing database configuration.');
      const sql = neon(process.env.DATABASE_URL);
      await processBookingMessages((statement, values) => sql.query(statement, values));
      warned = false;
    } catch {
      if (!warned) console.error('Booking message worker could not process the queue; it will retry.');
      warned = true;
    } finally {
      busy = false;
    }
  }

  void tick();
  const timer = setInterval(tick, 10_000);
  return () => clearInterval(timer);
}

if (process.argv[1]?.endsWith('booking-message-worker.mjs')) {
  const stop = startBookingMessageWorker();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
