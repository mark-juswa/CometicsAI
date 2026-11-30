import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { normalizePhilippineMobile, validBirthday } from '../lib/client-registration.ts';
import { clickSendAcceptedOneMessage } from '../lib/sms-response.ts';

test('SMS response counts only an accepted, unblocked message as queued', () => {
  assert.equal(clickSendAcceptedOneMessage({ response_code: 'SUCCESS', data: { queued_count: 1, blocked_count: 0 } }), true);
  assert.equal(clickSendAcceptedOneMessage({ response_code: 'SUCCESS', data: { queued_count: 0, blocked_count: 1 } }), false);
  assert.equal(clickSendAcceptedOneMessage({ response_code: 'INSUFFICIENT_CREDIT', data: { queued_count: 0, blocked_count: 0 } }), false);
  assert.equal(clickSendAcceptedOneMessage({ response_code: 'SUCCESS' }), false);
});

test('Philippine mobile input is normalized for SMS delivery', () => {
  assert.equal(normalizePhilippineMobile('0917 123 4567'), '+639171234567');
  assert.equal(normalizePhilippineMobile('+63 917-123-4567'), '+639171234567');
  assert.equal(normalizePhilippineMobile('639171234567'), '+639171234567');
  for (const invalid of ['1234567', '0917123456', '+1239171234567', ''])
    assert.equal(normalizePhilippineMobile(invalid), null);
});

test('birthday must be a real past or current date', () => {
  assert.equal(validBirthday('2000-02-29'), true);
  assert.equal(validBirthday('2001-02-29'), false);
  assert.equal(validBirthday('2099-01-01'), false);
  assert.equal(validBirthday('not a date'), false);
});

test('client registration migration preserves existing profile rows and can rerun', async () => {
  const db = new PGlite();
  try {
    await db.exec("CREATE TABLE client_profiles (user_id text PRIMARY KEY, hair_preferences text); INSERT INTO client_profiles VALUES ('existing', 'short hair');");
    const migration = readFileSync(new URL('../db/migrations/0016_client_registration_sms.sql', import.meta.url), 'utf8');
    await db.exec(migration);
    await db.exec(migration);
    const { rows } = await db.query("SELECT hair_preferences, birthday, address, sms_promo_consent, sms_promo_consent_at FROM client_profiles WHERE user_id='existing'");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].hair_preferences, 'short hair');
    assert.equal(rows[0].sms_promo_consent, false);
    assert.equal(rows[0].sms_promo_consent_at, null);
  } finally {
    await db.close();
  }
});
