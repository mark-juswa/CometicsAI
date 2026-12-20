import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAiRequest, type AiDependencies } from '../lib/ai/adapter-core';
import { signConsultationHandle } from '../lib/ai/consultation-handle';

const SECRET = 'phase-one-test-handle-secret-longer-than-thirty-two-bytes';
const ID = '4d321734-0990-4511-a119-0a45796a267b';
const USER = 'client-1';
const ORIGIN = 'http://localhost:3000';
const FUTURE = '2030-01-01T00:00:00.000Z';
const NOW = Date.parse('2026-10-02T10:00:00.000Z');
type Seen = { url: string; method: string; headers: Headers; body: BodyInit | null | undefined };
const seen: Seen[] = [];

function fakeResponse(path: string): Response {
  if (path === '/consultations') return Response.json({
    id: ID, primary_service: 'hairstyle', expires_at: FUTURE, photo: null, recommendations: null,
  }, { status: 201 });
  if (path === '/consultations/' + ID + '/turn')
    return Response.json({ state: { id: ID, primary_service: 'hairstyle' }, status: 'more_information' });
  if (path === '/consultations/' + ID || path.endsWith('/select') || path.endsWith('/photo'))
    return Response.json({ id: ID, primary_service: 'hairstyle', ok: true });
  if (path.endsWith('/recommendations')) return Response.json({
    recommendations: [1, 2, 3].map((n) => ({ id: 'look-' + n, primary: { feature: 'hairstyle', style_id: 'crew_cut' } })),
  });
  if (path.endsWith('/generation')) return Response.json({
    generation: { recommendation_id: 'look-1', status: 'completed' }, result: { image: 'private-result' },
  });
  return Response.json({ ok: true, path });
}

function deps(user: { id: string; role: string } | null = { id: USER, role: 'client' },
              respond: (path: string) => Response = fakeResponse): AiDependencies {
  return {
    baseUrl: 'http://127.0.0.1:8000/',
    handleSecret: SECRET,
    now: () => NOW,
    currentUser: async () => user,
    upstreamFetch: async (input, init) => {
      const url = String(input);
      seen.push({ url, method: init?.method ?? 'GET', headers: new Headers(init?.headers), body: init?.body });
      return respond(new URL(url).pathname);
    },
  };
}

function request(method: string, path: string, body?: BodyInit, handle?: string, origin = ORIGIN): Request {
  const headers = new Headers();
  if (method !== 'GET') headers.set('origin', origin);
  if (handle) headers.set('x-ai-consultation-handle', handle);
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  return new Request(ORIGIN + '/api/ai/' + path, { method, headers, body });
}

async function handle(user = USER, expiry = FUTURE): Promise<string> {
  return signConsultationHandle(user, ID, expiry, SECRET, NOW);
}

function image(type: string, size = 4): FormData {
  const form = new FormData();
  form.append('image', new File([new Uint8Array(size)], 'private-image', { type }));
  return form;
}

test.beforeEach(() => { seen.length = 0; });

test('current database client reaches consultation create and gets a short-lived signed handle', async () => {
  const response = await handleAiRequest(request('POST', 'consultations', JSON.stringify({ primary_service: 'hairstyle' })),
    ['consultations'], deps());
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.id, undefined);
  assert.equal(typeof data.handle, 'string');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(seen[0].url, 'http://127.0.0.1:8000/consultations');
  assert.equal(seen[0].method, 'POST');
  assert.equal(seen[0].headers.get('cookie'), null);
  assert.equal(seen[0].headers.get('authorization'), null);
  assert.equal(seen[0].headers.get('x-ai-consultation-handle'), null);
  assert.equal(data.handle.includes(ID), false);
});

test('anonymous, deleted, role-changed, admin and stylist identities fail closed', async () => {
  for (const user of [null, { id: USER, role: 'admin' }, { id: USER, role: 'stylist' }, { id: USER, role: 'staff' }]) {
    const response = await handleAiRequest(request('GET', 'features'), ['features'], deps(user));
    assert.equal(response.status, user ? 403 : 401);
  }
  assert.equal(seen.length, 0);
});

test('database/auth lookup errors fail closed', async () => {
  const config = deps();
  config.currentUser = async () => { throw new Error('database unavailable'); };
  assert.equal((await handleAiRequest(request('GET', 'features'), ['features'], config)).status, 503);
  assert.equal(seen.length, 0);
});

test('tampered, expired and cross-user consultation handles cannot reach upstream', async () => {
  const valid = await handle();
  const expired = await handle(USER, '2026-10-02T09:59:59.000Z').catch(() => null);
  assert.equal(expired, null);
  const old = await handle(USER, '2026-10-02T10:00:10.000Z');
  for (const [token, user] of [[valid.slice(0, -2) + 'xx', USER], [valid, 'client-2'], [old, USER]] as const) {
    const config = deps({ id: user, role: 'client' });
    if (token === old) config.now = () => NOW + 11_000;
    const response = await handleAiRequest(request('GET', 'consultations/state', undefined, token),
      ['consultations', 'state'], config);
    assert.equal(response.status, 403);
  }
  assert.equal(seen.length, 0);
});

test('missing handle and raw upstream IDs or arbitrary proxy routes cannot be supplied', async () => {
  assert.equal((await handleAiRequest(request('GET', 'consultations/state'), ['consultations', 'state'], deps())).status, 403);
  for (const parts of [
    ['consultations', ID], ['consultations', ID, 'photo'], ['proxy', 'http://evil'],
    ['features', 'hairstyle', 'delete'], ['features', 'unknown', 'generate'],
  ]) {
    const response = await handleAiRequest(request('GET', parts.join('/')), parts, deps());
    assert.equal(response.status, 404);
  }
  assert.equal(seen.length, 0);
});

test('only allowlisted methods and routes forward and mutations require same origin', async () => {
  assert.equal((await handleAiRequest(request('POST', 'mode'), ['mode'], deps())).status, 404);
  assert.equal((await handleAiRequest(request('DELETE', 'features'), ['features'], deps())).status, 404);
  assert.equal((await handleAiRequest(request('POST', 'consultations', '{}', undefined, 'https://evil.example'),
    ['consultations'], deps())).status, 403);
  assert.equal(seen.length, 0);
});

test('consultation state, photo, preferences, turn and recommendations preserve fixed paths', async () => {
  const token = await handle();
  const calls: [string, string[], BodyInit | undefined, string][] = [
    ['GET', ['consultations', 'state'], undefined, '/consultations/' + ID],
    ['PATCH', ['consultations', 'state'], JSON.stringify({ preferences: { occasion: 'graduation' } }), '/consultations/' + ID],
    ['PUT', ['consultations', 'photo'], image('image/jpeg'), '/consultations/' + ID + '/photo'],
    ['POST', ['consultations', 'turn'], JSON.stringify({ message: 'I want a clean look' }), '/consultations/' + ID + '/turn'],
    ['POST', ['consultations', 'recommendations'], undefined, '/consultations/' + ID + '/recommendations'],
  ];
  for (const [method, parts, body, expected] of calls) {
    const response = await handleAiRequest(request(method, parts.join('/'), body, token), parts, deps());
    assert.equal(response.status, 200);
    assert.equal(new URL(seen.at(-1)!.url).pathname, expected);
    const payload = await response.json();
    assert.equal(payload.id, undefined);
    if (parts.at(-1) === 'turn') assert.equal(payload.state.id, undefined);
  }
  const recommendations = await (await handleAiRequest(request('POST', 'consultations/recommendations', undefined, token),
    ['consultations', 'recommendations'], deps())).json();
  assert.equal(recommendations.recommendations.length, 3);
});

test('generation, status and Select relay individually; no automatic generation retry', async () => {
  const token = await handle();
  const base = ['consultations', 'recommendations', 'look-1'];
  for (const [method, leaf] of [['POST', 'generation'], ['GET', 'generation'], ['POST', 'select']] as const) {
    const parts = [...base, leaf];
    const response = await handleAiRequest(request(method, parts.join('/'), undefined, token), parts, deps());
    assert.equal(response.status, 200);
    assert.equal(new URL(seen.at(-1)!.url).pathname, '/consultations/' + ID + '/recommendations/look-1/' + leaf);
  }
  assert.equal(seen.length, 3);
});

test('manual feature list/styles/generation use same client authorization', async () => {
  assert.equal((await handleAiRequest(request('GET', 'features'), ['features'], deps())).status, 200);
  for (const feature of ['hairstyle', 'makeup', 'nails']) {
    assert.equal((await handleAiRequest(request('GET', 'features/' + feature + '/styles'),
      ['features', feature, 'styles'], deps())).status, 200);
    const form = image('image/png');
    form.append('style_id', 'supported_style');
    assert.equal((await handleAiRequest(request('POST', 'features/' + feature + '/generate', form),
      ['features', feature, 'generate'], deps())).status, 200);
  }
  assert.equal(seen.length, 7);
  const response = await handleAiRequest(request('GET', 'features'), ['features'], deps({ id: 'admin', role: 'admin' }));
  assert.equal(response.status, 403);
  assert.equal(seen.length, 7);
});

test('JPEG and PNG uploads forward raw File multipart without database persistence or data URLs', async () => {
  const token = await handle();
  for (const mime of ['image/jpeg', 'image/png']) {
    const form = image(mime);
    const response = await handleAiRequest(request('PUT', 'consultations/photo', form, token),
      ['consultations', 'photo'], deps());
    assert.equal(response.status, 200);
    assert.ok(seen.at(-1)!.body instanceof FormData);
    const forwarded = (seen.at(-1)!.body as FormData).get('image');
    assert.ok(forwarded instanceof File);
    assert.equal(forwarded.type, mime);
    assert.equal(forwarded.size, 4);
  }
});

test('WebP, empty and oversized uploads are rejected before FastAPI', async () => {
  const token = await handle();
  for (const [form, status] of [
    [image('image/webp'), 415], [image('image/jpeg', 0), 400], [image('image/png', 8 * 1024 * 1024 + 1), 413],
  ] as const) {
    assert.equal((await handleAiRequest(request('PUT', 'consultations/photo', form, token),
      ['consultations', 'photo'], deps())).status, status);
  }
  assert.equal(seen.length, 0);
});

test('upstream status and invalid responses are controlled without exposing upstream body', async () => {
  for (const [upstream, expected] of [
    [new Response('private model path', { status: 422 }), 422],
    [new Response('private stack trace', { status: 500 }), 502],
    [new Response('<html>bad gateway</html>', { status: 200, headers: { 'content-type': 'text/html' } }), 502],
  ] as const) {
    const response = await handleAiRequest(request('GET', 'features'), ['features'], deps(undefined, () => upstream));
    assert.equal(response.status, expected);
    assert.equal((await response.text()).includes('private'), false);
  }
});

test('ambiguous transport disconnect and timeout do not retry', async () => {
  for (const [error, status] of [[new TypeError('secret transport URL'), 502], [Object.assign(new Error('timeout'), { name: 'AbortError' }), 504]] as const) {
    let attempts = 0;
    const config = deps();
    config.upstreamFetch = async () => { attempts++; throw error; };
    const response = await handleAiRequest(request('GET', 'features'), ['features'], config);
    assert.equal(response.status, status);
    assert.equal(attempts, 1);
    assert.equal((await response.text()).includes('secret'), false);
  }
});

test('invalid local configuration cannot reach arbitrary host or disclose secrets', async () => {
  for (const url of ['https://evil.example/', 'http://user:pass@127.0.0.1:8000/', 'http://127.0.0.1:8000/private']) {
    const config = deps();
    config.baseUrl = url;
    assert.equal((await handleAiRequest(request('GET', 'features'), ['features'], config)).status, 503);
  }
  assert.equal(seen.length, 0);
});


test('Kaggle mode requires a strong key and exact HTTPS tunnel root; browser headers never select owner', async () => {
  const config = deps();
  config.remoteBackend = true;
  config.baseUrl = 'https://owned-demo.trycloudflare.com/';
  config.backendKey = SECRET;
  const incoming = request('GET', 'features');
  incoming.headers.set('x-ai-user-id', 'attacker');
  incoming.headers.set('x-ai-backend-key', 'attacker');
  assert.equal((await handleAiRequest(incoming, ['features'], config)).status, 200);
  assert.equal(seen[0].headers.get('x-ai-user-id'), USER);
  assert.equal(seen[0].headers.get('x-ai-backend-key'), SECRET);
  assert.equal(seen[0].headers.get('cookie'), null);
  for (const base of ['http://owned-demo.trycloudflare.com/', 'https://evil.example/',
    'https://owned-demo.trycloudflare.com/path', 'https://owned-demo.trycloudflare.com:9999/']) {
    config.baseUrl = base;
    assert.equal((await handleAiRequest(request('GET', 'features'), ['features'], config)).status, 503);
  }
  config.baseUrl = 'https://owned-demo.trycloudflare.com/';
  config.backendKey = 'short';
  assert.equal((await handleAiRequest(request('GET', 'features'), ['features'], config)).status, 503);
});

test('jobs and result reads retain client authentication and accept asynchronous tickets', async () => {
  const config = deps(undefined, () => Response.json({ job_id: ID, status: 'generating', result_available: false }, { status: 202 }));
  const form = image('image/png'); form.append('style_id', 'crew_cut');
  assert.equal((await handleAiRequest(request('POST', 'features/hairstyle/generate', form),
    ['features', 'hairstyle', 'generate'], config)).status, 202);
  for (const path of [['jobs', ID], ['jobs', ID, 'result']]) {
    assert.equal((await handleAiRequest(request('GET', path.join('/')), path, config)).status, 202);
    assert.equal(seen.at(-1)!.url, 'http://127.0.0.1:8000/' + path.join('/'));
    assert.equal((await handleAiRequest(request('GET', path.join('/')), path, deps(null))).status, 401);
  }
  assert.equal((await handleAiRequest(request('GET', 'jobs/other'), ['jobs', 'other'], config)).status, 404);
});

const RENDER_ORIGIN = 'https://beautycore-demo.onrender.com';
const INTERNAL_ORIGIN = 'http://localhost:10000';

function proxiedRequest(method: string, path: string, origin: string | null,
                        body?: BodyInit, token?: string, internalOrigin = INTERNAL_ORIGIN): Request {
  const headers = new Headers();
  if (origin !== null) headers.set('origin', origin);
  if (token) headers.set('x-ai-consultation-handle', token);
  if (typeof body === 'string') headers.set('content-type', 'application/json');
  return new Request(internalOrigin + '/api/ai/' + path, { method, headers, body });
}

test('Render public HTTPS origin authorizes POST, PATCH, PUT and all three feature mutations over internal HTTP', async () => {
  const config = deps();
  config.publicOrigin = RENDER_ORIGIN;
  const token = await handle();
  const operations: [string, string[], BodyInit, string | undefined, number][] = [
    ['POST', ['consultations'], '{"primary_service":"hairstyle"}', undefined, 201],
    ['PATCH', ['consultations', 'state'], '{"preferences":{}}', token, 200],
    ['PUT', ['consultations', 'photo'], image('image/png'), token, 200],
  ];
  for (const feature of ['hairstyle', 'makeup', 'nails']) {
    const form = image('image/png');
    form.append('style_id', 'supported_style');
    operations.push(['POST', ['features', feature, 'generate'], form, undefined, 200]);
  }
  // Next can retain HTTPS from forwarding headers while using its bound host/port.
  for (const internalOrigin of [INTERNAL_ORIGIN, 'https://0.0.0.0:10000']) {
    for (const [method, parts, body, handleToken, status] of operations) {
      const response = await handleAiRequest(proxiedRequest(method, parts.join('/'), RENDER_ORIGIN, body, handleToken, internalOrigin), parts, config);
      assert.equal(response.status, status);
    }
  }
  assert.equal(seen.length, operations.length * 2);
});

test('configured public origin rejects foreign, missing, opaque, HTTP and wrong-port origins before upstream', async () => {
  const config = deps();
  config.publicOrigin = RENDER_ORIGIN;
  for (const origin of [null, 'null', 'https://evil.example', INTERNAL_ORIGIN,
                        'http://beautycore-demo.onrender.com', RENDER_ORIGIN + ':444', RENDER_ORIGIN + '/']) {
    const response = await handleAiRequest(proxiedRequest('POST', 'consultations', origin, '{}'), ['consultations'], config);
    assert.equal(response.status, 403);
  }
  assert.equal(seen.length, 0);
});

test('spoofed Host and forwarding headers do not select the allowed origin behind Render', async () => {
  const config = deps();
  config.publicOrigin = RENDER_ORIGIN;
  const request = proxiedRequest('POST', 'consultations', 'https://evil.example', '{}');
  request.headers.set('host', 'evil.example');
  request.headers.set('x-forwarded-host', 'evil.example');
  request.headers.set('x-forwarded-proto', 'https');
  assert.equal((await handleAiRequest(request, ['consultations'], config)).status, 403);
  assert.equal(seen.length, 0);
});

test('malformed public origin configuration fails closed instead of falling back to internal URL', async () => {
  for (const origin of ['', 'null', 'http://beautycore-demo.onrender.com',
                        RENDER_ORIGIN + '/path', RENDER_ORIGIN + '?allow=all',
                        RENDER_ORIGIN + '#fragment', 'https://user:pass@beautycore-demo.onrender.com']) {
    const config = deps();
    config.publicOrigin = origin;
    assert.equal((await handleAiRequest(proxiedRequest('POST', 'consultations', INTERNAL_ORIGIN, '{}'), ['consultations'], config)).status, 503);
  }
  assert.equal(seen.length, 0);
});

test('public origin does not bypass anonymous or non-client access and GET still needs authentication', async () => {
  for (const user of [null, { id: USER, role: 'admin' }]) {
    const config = deps(user);
    config.publicOrigin = RENDER_ORIGIN;
    for (const [method, parts, body] of [['POST', ['consultations'], '{}'], ['GET', ['features'], undefined]] as const) {
      assert.equal((await handleAiRequest(proxiedRequest(method, parts.join('/'), RENDER_ORIGIN, body), [...parts], config)).status, user ? 403 : 401);
    }
  }
  assert.equal(seen.length, 0);
});


test('hosted Nails admission reports known busy rejection without exposing raw errors or retrying', async () => {
  for (const detail of ['The demo is busy. No new generation was started.',
                        'The demo is busy or result capacity is full. No new generation was started.']) {
    const config = deps(undefined, () => Response.json({ detail }, { status: 429 }));
    config.remoteBackend = true;
    config.baseUrl = 'https://demo.trycloudflare.com';
    config.backendKey = SECRET;
    const form = image('image/png'); form.append('style_id', 'classic_red');
    const response = await handleAiRequest(request('POST', 'features/nails/generate', form),
      ['features', 'nails', 'generate'], config);
    assert.equal(response.status, 429);
    const error = await response.json();
    assert.equal(error.code, 'AI_BUSY');
    assert.match(error.error, /share one generation slot/);
    assert.match(error.error, /No new generation was started/);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(seen.length, 2);
});

test('unknown, oversized or non-generation 429 stays generic and never leaks upstream detail', async () => {
  for (const [parts, payload] of [
    [['features', 'nails', 'generate'], { detail: 'provider quota with private diagnostic' }],
    [['features', 'nails', 'generate'], { detail: 'The demo is busy. No new generation was started.', padding: 'x'.repeat(4096) }],
    [['consultations', 'turn'], { detail: 'The demo is busy. No new generation was started.' }],
  ] as const) {
    const config = deps(undefined, () => Response.json(payload, { status: 429 }));
    config.remoteBackend = true; config.baseUrl = 'https://demo.trycloudflare.com'; config.backendKey = SECRET;
    const form = image('image/png'); form.append('style_id', 'classic_red');
    const response = await handleAiRequest(request('POST', parts.join('/'),
      parts[0] === 'features' ? form : '{}', parts[0] === 'consultations' ? await handle() : undefined), [...parts], config);
    assert.equal(response.status, 429);
    assert.match((await response.json()).error, /^AI request could not be completed\. Reference: [0-9a-f-]{36}$/);
  }
  assert.equal(seen.length, 3);
});

test('known photo rejection is actionable and diagnostics never contain private request data', async (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'warn', (value: string) => logs.push(value));
  const token = await handle();
  const config = deps(undefined, () => Response.json({ detail: 'Image width and height must each be between 64 and 4096 pixels.' }, { status: 422 }));
  const response = await handleAiRequest(request('PUT', 'consultations/photo', image('image/jpeg'), token), ['consultations', 'photo'], config);
  const value = await response.json();
  assert.equal(response.status, 422);
  assert.match(value.error, /photo dimensions.*64 and 4096/);
  const logged = JSON.parse(logs[0]);
  assert.deepEqual(Object.keys(logged).sort(), ['category', 'event', 'operation', 'reference', 'status', 'upstream_status']);
  assert.equal(logged.operation, 'PUT /consultations/{id}/photo');
  assert.equal(logged.category, 'photo_validation');
  assert.ok(value.error.endsWith(logged.reference));
  for (const secret of [SECRET, token, USER, ID]) assert.equal(logs[0].includes(secret), false);
});

test('expired consultation and consultant limit are distinguished without retrying', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const [status, detail, expected] of [
    [404, 'Consultation not found or expired.', /consultation expired or the AI server restarted/],
    [429, 'The AI consultant is unavailable. Please try again shortly.', /consultant has reached its request limit/],
  ] as const) {
    let attempts = 0;
    const config = deps(undefined, () => { attempts++; return Response.json({ detail }, { status }); });
    const response = await handleAiRequest(request('POST', 'consultations/turn', '{}', await handle()), ['consultations', 'turn'], config);
    assert.equal(response.status, status);
    assert.match((await response.json()).error, expected);
    assert.equal(attempts, 1);
  }
});

test('unrecognized error detail, wrong status and oversized detail never reach client or logs', async (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'warn', (value: string) => logs.push(value));
  for (const [status, detail] of [[422, 'private upstream portrait or credential'],
    [400, 'Image width and height must each be between 64 and 4096 pixels.'],
    [422, 'private upstream portrait or credential'.repeat(200)]] as const) {
    const config = deps(undefined, () => Response.json({ detail }, { status }));
    const response = await handleAiRequest(request('PUT', 'consultations/photo', image('image/png'), await handle()), ['consultations', 'photo'], config);
    assert.match((await response.json()).error, /^AI request could not be completed\. Reference:/);
  }
  assert.equal(logs.length, 3);
  assert.equal(logs.join('').includes('private upstream'), false);
});

test('job and recommendation identifiers are removed from diagnostic route templates', async (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'warn', (value: string) => logs.push(value));
  const config = deps(undefined, () => Response.json({ detail: 'private' }, { status: 500 }));
  await handleAiRequest(request('GET', 'jobs/' + ID), ['jobs', ID], config);
  await handleAiRequest(request('GET', 'consultations/recommendations/private-look/generation', undefined, await handle()),
    ['consultations', 'recommendations', 'private-look', 'generation'], config);
  assert.equal(logs.length, 2);
  assert.equal(JSON.parse(logs[0]).operation, 'GET /jobs/{id}');
  assert.equal(JSON.parse(logs[1]).operation, 'GET /consultations/{id}/recommendations/{id}/generation');
  assert.equal(JSON.parse(logs[0]).upstream_status, 500);
  assert.equal(logs.join('').includes(ID), false);
  assert.equal(logs.join('').includes('private-look'), false);
});

test('wrong subject messages survive manual and consultation forwarding without exposing arbitrary detail', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const message = 'Makeup requires one clear face. Upload a well-lit portrait, not a hand or another object.';
  for (const parts of [['consultations', 'photo'], ['consultations', 'turn']] as const) {
    const config = deps(undefined, () => Response.json({detail:message}, {status:422}));
    const response = await handleAiRequest(request(parts[1] === 'photo' ? 'PUT' : 'POST', parts.join('/'),
      parts[1] === 'photo' ? image('image/png') : '{}', await handle()), [...parts], config);
    assert.equal(response.status, 422);
    assert.ok((await response.json()).error.startsWith(message));
  }
});

test('only a confirmed ZeroGPU job quota response carries the terminal quota code', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const message = 'Free GPU quota is exhausted. Please try again when it resets.';
  const config = deps(undefined, () => Response.json({ detail: message }, { status: 429 }));
  const path = ['jobs', ID, 'result'];
  const zero = await handleAiRequest(request('GET', path.join('/')), path, { ...config, provider: 'zerogpu' });
  assert.equal(zero.status, 429);
  assert.equal((await zero.json()).code, 'ZEROGPU_QUOTA');
  const legacy = await handleAiRequest(request('GET', path.join('/')), path, config);
  assert.equal(legacy.status, 429);
  assert.equal((await legacy.json()).code, undefined);
});

test('ZeroGPU metadata automatically wakes the same free facade after a startup response', async () => {
  const origin = 'https://beautycore-zerogpu-facade.onrender.com';
  const backendKey = 'test-only-zero-gpu-backend-key-123456789';
  for (const initial of [() => new Response('starting', { status: 502 }),
    () => new Response('<html>starting</html>', { headers: { 'Content-Type': 'text/html' } })]) {
    const calls: { path: string; headers: Headers }[] = [];
    const config: AiDependencies = {
      ...deps(), baseUrl: origin, trustedProviderOrigin: origin, provider: 'zerogpu',
      remoteBackend: true, backendKey,
      upstreamFetch: async (url, init) => {
        const target = new URL(String(url));
        assert.equal(target.origin, origin);
        calls.push({ path: target.pathname, headers: new Headers(init?.headers) });
        if (calls.length === 1) return initial();
        if (target.pathname === '/healthz') return Response.json({ status: 'ok', provider: 'zerogpu', configured: true });
        return Response.json([{ id: 'french_tip', name: 'French Tip', status: 'available' }]);
      },
    };
    const path = ['features', 'nails', 'styles'];
    const response = await handleAiRequest(request('GET', path.join('/')), path, config);
    assert.equal(response.status, 200);
    assert.equal((await response.json())[0].id, 'french_tip');
    assert.deepEqual(calls.map(call => call.path), ['/features/nails/styles', '/healthz', '/features/nails/styles']);
    assert.equal(calls[1].headers.has('x-ai-backend-key'), false);
    assert.equal(calls[1].headers.has('x-ai-user-id'), false);
    assert.equal(calls[2].headers.get('x-ai-backend-key'), backendKey);
  }
});

test('startup recovery never retries legacy, other providers, or ZeroGPU generation', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const origin = 'https://beautycore-zerogpu-facade.onrender.com';
  const key = 'test-only-zero-gpu-backend-key-123456789';
  for (const provider of ['legacy', 'kaggle', 'runpod', 'zerogpu'] as const) {
    let calls = 0;
    const config: AiDependencies = {
      ...deps(), baseUrl: origin, trustedProviderOrigin: origin, provider,
      remoteBackend: true, backendKey: key,
      upstreamFetch: async () => { calls++; return new Response('starting', { status: 502 }); },
    };
    const generation = provider === 'zerogpu';
    const parts = ['features', 'nails', generation ? 'generate' : 'styles'];
    const body = generation ? image('image/png') : undefined;
    body?.append('style_id', 'french_tip');
    const response = await handleAiRequest(request(generation ? 'POST' : 'GET', parts.join('/'), body), parts, config);
    assert.equal(response.status, 502);
    assert.equal(calls, 1);
  }
});
