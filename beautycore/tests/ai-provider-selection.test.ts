import test from 'node:test';
import assert from 'node:assert/strict';
import { consultationProvider, signConsultationHandle, verifyConsultationHandle } from '../lib/ai/consultation-handle';
import { AiClientError, createBrowserClient } from '../lib/ai/browser-client';
import { selectAiProvider } from '../lib/ai/provider-selection';

const SECRET = 'test-only-consultation-secret-longer-than-thirty-two-characters';
const ID = '09b53a8b-e8a6-4a88-946e-355dbfab2c6d';

function installMemoryStorage() {
  function memoryStorage() {
    const values = new Map<string, string>();
    return { getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value) };
  }
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: memoryStorage() });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: memoryStorage() });
}

test('existing and provider-bound consultation handles preserve ownership and affinity', async () => {
  const expires = new Date(Date.now() + 600_000).toISOString();
  const legacy = await signConsultationHandle('client-a', ID, expires, SECRET);
  const zero = await signConsultationHandle('client-a', ID, expires, SECRET, Date.now(), undefined, 'zerogpu');
  assert.equal(await consultationProvider(legacy, 'client-a', SECRET), 'legacy');
  assert.equal(await consultationProvider(zero, 'client-a', SECRET), 'zerogpu');
  assert.equal(await consultationProvider(zero, 'client-b', SECRET), null);
  assert.equal(await verifyConsultationHandle(zero, 'client-a', SECRET), ID);
});

test('accepted jobs stay with the original provider after the browser selection changes', async () => {
  installMemoryStorage();
  const originalFetch = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = async (_url, options) => {
    seen.push(new Headers(options?.headers).get('x-ai-provider') ?? '');
    if (seen.length === 1) {
      selectAiProvider('runpod');
      return Response.json({ job_id: ID, status: 'completed' }, { status: 202, headers: { 'x-ai-provider': 'zerogpu' } });
    }
    return Response.json({ status: 'completed',
      image: { data_url: 'data:image/png;base64,AA==' }, style: { id: 'bob_hair' } });
  };
  try {
    selectAiProvider('zerogpu');
    await createBrowserClient().generateCustom('hairstyle', new File(['x'], 'portrait.png', { type: 'image/png' }), 'bob_hair');
    assert.deepEqual(seen, ['zerogpu', 'zerogpu']);
  } finally { globalThis.fetch = originalFetch; }
});

test('a confirmed ZeroGPU quota result clears the outstanding preview', async () => {
  installMemoryStorage();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1
      ? Response.json({ job_id: ID, status: 'failed' }, { status: 202, headers: { 'x-ai-provider': 'zerogpu' } })
      : Response.json({ error: 'Free GPU quota is exhausted.', code: 'ZEROGPU_QUOTA' },
        { status: 429, headers: { 'x-ai-provider': 'zerogpu' } });
  };
  try {
    selectAiProvider('zerogpu');
    await assert.rejects(createBrowserClient().generateCustom('hairstyle', new File(['x'], 'portrait.png', { type: 'image/png' }), 'bob_hair'),
      error => error instanceof AiClientError && error.status === 429 && error.terminal && !error.ambiguous);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = originalFetch; }
});
