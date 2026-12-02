import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const LEGACY = "CHECK (((endpoint)::text ~ '^https://[a-z0-9-]+[.]trycloudflare[.]com$'::text))";
const NATIVE = "CHECK (((endpoint)::text ~ '^https://([a-z0-9-]+[.]trycloudflare[.]com|[a-z0-9]{5,64}-8800[.]proxy[.]runpod[.]net)$'::text))";
let sequence = 0;
async function run(mode, definitions, expectedError, expectedWrites) {
  const savedArgs = process.argv;
  const savedDatabase = process.env.DATABASE_URL;
  const savedEnvFile = process.env.BEAUTYCORE_ENV_FILE;
  const reads = [...definitions], transactions = [], queries = [], logs = [];
  const client = Object.assign(async () => [{ definition: reads.shift() }], {
    query: (statement) => { queries.push(statement); return { statement }; },
    transaction: async (statements) => { transactions.push(statements); },
  });
  const mocked = mock.module('@neondatabase/serverless', { namedExports: { neon: () => client } });
  const logger = mock.method(console, 'log', value => logs.push(JSON.parse(value)));
  process.argv = ['node', 'apply-runpod-endpoint-policy.ts', mode];
  process.env.DATABASE_URL = 'postgresql://fixture:fixture@127.0.0.1:1/fixture';
  process.env.BEAUTYCORE_ENV_FILE = 'deliberately-absent-test-env';
  try {
    const imported = import(`../scripts/apply-runpod-endpoint-policy.ts?fixture=${++sequence}`);
    if (expectedError) await assert.rejects(imported, expectedError);
    else await imported;
    assert.equal(transactions.length, expectedWrites);
    if (expectedWrites) {
      assert.equal(queries.length, 2);
      assert.match(queries[0], /^ALTER TABLE public\.ai_runtime_endpoints\s+DROP CONSTRAINT/);
      assert.match(queries[1], /^ALTER TABLE public\.ai_runtime_endpoints\s+ADD CONSTRAINT/);
    } else assert.equal(queries.length, 0);
    if (expectedError) assert.equal(logs.length, 0);
    else assert.equal(logs[0].native_proxy_allowed, definitions.at(-1) === NATIVE);
  } finally {
    mocked.restore(); logger.mock.restore(); process.argv = savedArgs;
    if (savedDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedDatabase;
    if (savedEnvFile === undefined) delete process.env.BEAUTYCORE_ENV_FILE;
    else process.env.BEAUTYCORE_ENV_FILE = savedEnvFile;
  }
}

test('check reads the legacy rule without constructing any DDL', () => run('--check', [LEGACY, LEGACY], null, 0));
test('apply submits both statements atomically and requires the exact native rule', () => run('--apply', [LEGACY, NATIVE], null, 1));
test('already-native apply is an exact verified no-op', () => run('--apply', [NATIVE, NATIVE], null, 0));
test('unknown existing rules are refused before any DDL', () => run('--apply', ['CHECK (true)'], /Unexpected existing/, 0));
test('a readback merely containing the native hostname is refused', () => run('--apply', [LEGACY, "CHECK (endpoint LIKE '%proxy[.]runpod[.]net%')"], /read-back verification failed/, 1));
test('a rule changed concurrently during readback is refused', () => run('--apply', [NATIVE, LEGACY], /read-back verification failed/, 0));
