import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import * as dotenv from 'dotenv';

dotenv.config({ path: process.env.BEAUTYCORE_ENV_FILE ?? '.env.local', quiet: true });
const mode = process.argv[2];
if (!['--check', '--apply'].includes(mode) || process.argv.length !== 3)
  throw new Error('Use --check or --apply for the endpoint registry policy.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const sql = neon(process.env.DATABASE_URL);
const LEGACY_RULE = "CHECK (((endpoint)::text ~ '^https://[a-z0-9-]+[.]trycloudflare[.]com$'::text))";
const NATIVE_RULE = "CHECK (((endpoint)::text ~ '^https://([a-z0-9-]+[.]trycloudflare[.]com|[a-z0-9]{5,64}-8800[.]proxy[.]runpod[.]net)$'::text))";
async function constraint() {
  const rows = await sql`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
    WHERE conrelid = 'public.ai_runtime_endpoints'::regclass
      AND conname = 'ai_runtime_endpoints_endpoint_check' AND contype = 'c'`;
  if (rows.length !== 1 || typeof rows[0].definition !== 'string')
    throw new Error('Expected exactly one endpoint constraint; no changes made.');
  return rows[0].definition as string;
}
const before = await constraint();
const legacy = before === LEGACY_RULE;
const native = before === NATIVE_RULE;
if (!legacy && !native) throw new Error('Unexpected existing endpoint rule; no changes made.');
if (mode === '--apply' && legacy) {
  const source = readFileSync('db/migrations/0021_runpod_endpoint_policy.sql', 'utf8');
  const statements = source.replace(/^--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
  if (statements.length !== 2) throw new Error('Unexpected migration statement count.');
  await sql.transaction(statements.map(statement => sql.query(statement)));
}
const after = await constraint();
if (mode === '--apply' && after !== NATIVE_RULE)
  throw new Error('Endpoint policy read-back verification failed.');
console.log(JSON.stringify({ table: 'ai_runtime_endpoints', mode, changed: before !== after,
  native_proxy_allowed: after === NATIVE_RULE, definition: after }));
