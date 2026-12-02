import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('the operational endpoint migration preserves rows and accepts only the two approved URL types', async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync('db/migrations/0001_ai_runtime_endpoints.sql', 'utf8'));
    const insert = (slot: string, endpoint: string) => db.query(`INSERT INTO ai_runtime_endpoints
      (slot,session_id,endpoint,started_at,last_issued_at,lease_expires_at)
      VALUES ($1,'09b53a8b-e8a6-4a88-946e-355dbfab2c6d',$2,1,2,now())`, [slot, endpoint]);
    await insert('primary', 'https://preserved.trycloudflare.com');
    await assert.rejects(db.query(`UPDATE ai_runtime_endpoints SET endpoint=$1`,
      ['https://2bc6xt8epi2vua-8800.proxy.runpod.net']), { code: '23514' });
    const before = await db.query('SELECT * FROM ai_runtime_endpoints');
    await db.exec('BEGIN;\n' + readFileSync('db/migrations/0021_runpod_endpoint_policy.sql', 'utf8') + '\nCOMMIT;');
    assert.deepEqual((await db.query('SELECT * FROM ai_runtime_endpoints')).rows, before.rows);
    for (const endpoint of ['https://preserved.trycloudflare.com', 'https://2bc6xt8epi2vua-8800.proxy.runpod.net'])
      await db.query('UPDATE ai_runtime_endpoints SET endpoint=$1', [endpoint]);
    for (const endpoint of ['https://2bc6xt8epi2vua-8888.proxy.runpod.net',
      'https://2bc6xt8epi2vua-8765.proxy.runpod.net', 'https://evil.example',
      'https://pod-with-dashes-8800.proxy.runpod.net', 'http://2bc6xt8epi2vua-8800.proxy.runpod.net',
      'https://2bc6xt8epi2vua-8800.proxy.runpod.net:443',
      'https://2bc6xt8epi2vua-8800.proxy.runpod.net/path'])
      await assert.rejects(db.query('UPDATE ai_runtime_endpoints SET endpoint=$1', [endpoint]), { code: '23514' });
    await assert.rejects(db.query(`UPDATE ai_runtime_endpoints SET last_issued_at=0`), { code: '23514' });
    await assert.rejects(insert('second', 'https://preserved.trycloudflare.com'), { code: '23514' });
  } finally { await db.close(); }
});
