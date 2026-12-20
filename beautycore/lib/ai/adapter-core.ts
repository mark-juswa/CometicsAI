import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { isConsultationId, signConsultationHandle, verifyConsultationHandle } from './consultation-handle';
import type { AiProvider } from './provider-selection';

export type AiUser = { id: string; role: string } | null;
export type AiDependencies = {
  currentUser: () => Promise<AiUser>;
  upstreamFetch: typeof fetch;
  baseUrl: string;
  resolveBaseUrl?: () => Promise<string | null>;
  handleSecret: string;
  remoteBackend?: boolean;
  backendKey?: string;
  publicOrigin?: string;
  now?: () => number;
  provider?: AiProvider;
  offlineMessage?: string;
  trustedProviderOrigin?: string;
};

type Operation = {
  path: string;
  body: 'none' | 'json' | 'image' | 'manual';
  consultation: boolean;
  create?: boolean;
};

const FEATURES = new Set(['hairstyle', 'makeup', 'nails']);
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_IMAGE_BYTES + 64 * 1024;
const MAX_JSON_BYTES = 32 * 1024;
const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };

function zeroGpuStartupResponse(response: Response): boolean {
  return [502, 503, 504].includes(response.status) ||
    response.ok && !response.headers.get('content-type')?.toLowerCase().includes('application/json');
}

async function wakeZeroGpuFacade(fetcher: typeof fetch, base: URL, signal: AbortSignal): Promise<void> {
  // Only a client-requested metadata load can wake the free facade. Health
  // checks carry neither the gateway credential nor the client's identity.
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await delay(5_000, undefined, { signal });
    try {
      const health = await fetcher(new URL('/healthz', base), {
        method: 'GET', cache: 'no-store', redirect: 'error', signal,
        headers: { Accept: 'application/json' },
      });
      if (health.ok && health.headers.get('content-type')?.toLowerCase().includes('application/json')) {
        const status = await health.json();
        if (status?.status === 'ok' && status?.provider === 'zerogpu') return;
      } else await health.body?.cancel();
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
}

function json(status: number, message: string, code?: 'AI_BUSY' | 'ZEROGPU_QUOTA'): Response {
  return new Response(JSON.stringify({ error: message, ...(code ? { code } : {}) }), { status, headers: PRIVATE_HEADERS });
}

// Diagnostics contain only a random reference, a fixed route template and status.
// Never log portraits, bodies, handles, user IDs, credentials or tunnel addresses.
function diagnosticFailure(status: number, message: string, method: string, op: Operation, category: string, upstreamStatus?: number,
  code?: 'ZEROGPU_QUOTA'): Response {
  const reference = randomUUID();
  const template = op.path.replace(/\/jobs\/[^/]+/, '/jobs/{id}')
    .replace(/\/recommendations\/[^/]+(?=\/)/, '/recommendations/{id}');
  console.warn(JSON.stringify({ event: 'ai_request_failure', reference,
    operation: method + ' ' + template, status, category,
    ...(upstreamStatus === undefined ? {} : { upstream_status: upstreamStatus }) }));
  return json(status, message + ' Reference: ' + reference, code);
}

async function knownUpstreamFailure(upstream: Response, op: Operation): Promise<{ message: string; category: string } | null> {
  if (!upstream.headers.get('content-type')?.toLowerCase().includes('application/json') || !upstream.body) return null;
  const reader = upstream.body.getReader();
  let bytes = new Uint8Array(0);
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (bytes.length + chunk.value.length > 4096) return null;
      const next = new Uint8Array(bytes.length + chunk.value.length);
      next.set(bytes); next.set(chunk.value, bytes.length); bytes = next;
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const detail = (value as Record<string, unknown>).detail;
    if (upstream.status === 429 && detail === 'Free GPU quota is exhausted. Please try again when it resets.')
      return { message: detail, category: 'zerogpu_quota' };
    // Match only inspected public validation messages, never relay arbitrary text.
    if (op.body === 'image' || op.body === 'manual') {
      const imageErrors: Record<string, [number, string]> = {
        'Makeup requires one clear face. Upload a well-lit portrait, not a hand or another object.': [422, 'Makeup requires one clear face. Upload a well-lit portrait, not a hand or another object.'],
        'Hair preview requires one clear face with the head and hair in frame. Upload a portrait, not a hand or another object.': [422, 'Hair preview requires one clear face with the head and hair in frame. Upload a portrait, not a hand or another object.'],
        'Nails requires one clear hand with visible nails. Upload a hand photo, not a portrait or another object.': [422, 'Nails requires one clear hand with visible nails. Upload a hand photo, not a portrait or another object.'],
        'Image width and height must each be between 64 and 4096 pixels.': [422, 'Your photo dimensions are unsupported. Choose a JPG or PNG between 64 and 4096 pixels on each side.'],
        'Image dimensions are too large.': [422, 'Your photo resolution is too large. Resize it or take a photo using Use camera.'],
        'The uploaded file is not a readable image.': [400, 'This photo could not be read. Export it as JPG or PNG, or use your camera.'],
        'The image type does not match the file.': [415, 'The photo format does not match its file type. Export it as JPG or PNG.'],
        'Please upload a JPG or PNG image.': [415, 'Choose a JPG or PNG photo.'],
      };
      const match = typeof detail === 'string' && Object.hasOwn(imageErrors, detail) ? imageErrors[detail] : undefined;
      if (match && upstream.status === match[0]) return { message: match[1], category: 'photo_validation' };
    }
    if (upstream.status === 422 && typeof detail === 'string' &&
        ['Makeup requires one clear face. Upload a well-lit portrait, not a hand or another object.',
         'Hair preview requires one clear face with the head and hair in frame. Upload a portrait, not a hand or another object.',
         'Nails requires one clear hand with visible nails. Upload a hand photo, not a portrait or another object.'].includes(detail))
      return { message: detail, category: 'photo_validation' };
    if (upstream.status === 503 && detail === 'Photo checking is temporarily unavailable. Please try again later.')
      return { message: 'Photo checking is temporarily unavailable. Please try again later.', category: 'photo_check_unavailable' };
    if (upstream.status === 422 && detail === 'Fewer than three supported styles match these preferences.')
      return { message: 'Fewer than three supported looks match your preferences. Adjust the intensity, finish or things to avoid.', category: 'preferences_too_restrictive' };
    if (op.consultation && upstream.status === 404 && detail === 'Consultation not found or expired.')
      return { message: 'This consultation expired or the AI server restarted. Start a new consultation. If an image is still generating, check its status first.', category: 'consultation_expired' };
    if (op.path.endsWith('/turn') && upstream.status === 429 && detail === 'The AI consultant is unavailable. Please try again shortly.')
      return { message: 'The AI consultant has reached its request limit. Wait a moment before sending another message.', category: 'consultant_rate_limit' };
    return null;
  } catch { return null; }
  finally { await reader.cancel().catch(() => {}); }
}

// Only recognize the facade's known pre-admission rejection. Never expose raw
// upstream errors or treat an arbitrary provider 429 as proof of non-admission.
export async function isDemoBusy(upstream: Response): Promise<boolean> {
  if (!upstream.headers.get('content-type')?.toLowerCase().includes('application/json') || !upstream.body) return false;
  const reader = upstream.body.getReader();
  let bytes = new Uint8Array(0);
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (bytes.length + chunk.value.length > 4096) return false;
      const next = new Uint8Array(bytes.length + chunk.value.length);
      next.set(bytes); next.set(chunk.value, bytes.length); bytes = next;
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const detail = (value as Record<string, unknown>).detail;
    return detail === 'The demo is busy. No new generation was started.' ||
      detail === 'The demo is busy or result capacity is full. No new generation was started.';
  } catch { return false; }
  finally { await reader.cancel().catch(() => {}); }
}

function operation(method: string, parts: string[]): Operation | null {
  const at = (...segments: string[]) => parts.length === segments.length && parts.every((part, i) => part === segments[i]);
  if (method === 'GET' && at('mode')) return { path: '/consultations/mode', body: 'none', consultation: false };
  if (method === 'GET' && at('catalog')) return { path: '/consultations/catalog', body: 'none', consultation: false };
  if (method === 'POST' && at('consultations')) return { path: '/consultations', body: 'json', consultation: false, create: true };
  if (method === 'GET' && at('features')) return { path: '/features', body: 'none', consultation: false };
  if (parts[0] === 'features' && parts.length >= 2 && FEATURES.has(parts[1])) {
    const feature = parts[1];
    if (method === 'GET' && parts.length === 3 && parts[2] === 'styles')
      return { path: '/features/' + feature + '/styles', body: 'none', consultation: false };
    if (method === 'POST' && parts.length === 3 && parts[2] === 'generate')
      return { path: '/features/' + feature + '/generate', body: 'manual', consultation: false };
  }
  if (method === 'GET' && parts[0] === 'jobs' && isConsultationId(parts[1]) &&
      (parts.length === 2 || parts.length === 3 && parts[2] === 'result'))
    return { path: '/' + parts.join('/'), body: 'none', consultation: false };
  if (parts[0] !== 'consultations') return null;
  if (parts.length === 2 && parts[1] === 'state' && method === 'GET')
    return { path: '/consultations/{id}', body: 'none', consultation: true };
  if (parts.length === 2 && parts[1] === 'state' && method === 'PATCH')
    return { path: '/consultations/{id}', body: 'json', consultation: true };
  if (parts.length === 2 && parts[1] === 'photo' && method === 'PUT')
    return { path: '/consultations/{id}/photo', body: 'image', consultation: true };
  if (parts.length === 2 && parts[1] === 'turn' && method === 'POST')
    return { path: '/consultations/{id}/turn', body: 'json', consultation: true };
  if (parts.length === 2 && parts[1] === 'recommendations' && method === 'POST')
    return { path: '/consultations/{id}/recommendations', body: 'none', consultation: true };
  if (parts.length === 4 && parts[1] === 'recommendations' && SAFE_ID.test(parts[2])) {
    const path = '/consultations/{id}/recommendations/' + encodeURIComponent(parts[2]);
    if (parts[3] === 'generation' && (method === 'GET' || method === 'POST'))
      return { path: path + '/generation', body: 'none', consultation: true };
    if (parts[3] === 'select' && method === 'POST')
      return { path: path + '/select', body: 'none', consultation: true };
  }
  return null;
}

export function validBaseUrl(value: string, remote = false): URL | null {
  try {
    const url = new URL(value);
    const destination = remote
      ? /^https:\/\/(?:[a-z0-9-]+\.trycloudflare\.com|[a-z0-9]{5,64}-8800\.proxy\.runpod\.net)\/?$/.test(value)
      : url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (!destination || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    return url;
  } catch {
    return null;
  }
}

// Use a server-configured public origin behind TLS-terminating proxies.
// Request-controlled Host/forwarding headers must never choose the CSRF origin.
export function applicationOrigin(request: Request, configured?: string): string | null {
  if (configured === undefined) return new URL(request.url).origin;
  try {
    const url = new URL(configured);
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function contentLengthTooLarge(request: Request, max: number): boolean {
  const raw = request.headers.get('content-length');
  if (!raw) return false;
  const size = Number(raw);
  return !Number.isSafeInteger(size) || size < 0 || size > max;
}

async function requestBody(request: Request, kind: Operation['body']): Promise<BodyInit | Response | undefined> {
  if (kind === 'none') return undefined;
  if (kind === 'json') {
    if (contentLengthTooLarge(request, MAX_JSON_BYTES)) return json(413, 'Request is too large.');
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_JSON_BYTES) return json(413, 'Request is too large.');
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return json(400, 'Invalid JSON request.'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return json(400, 'Invalid JSON request.');
    return JSON.stringify(parsed);
  }
  if (contentLengthTooLarge(request, MAX_MULTIPART_BYTES)) return json(413, 'Image is too large.');
  let incoming: FormData;
  try { incoming = await request.formData(); } catch { return json(400, 'Invalid image upload.'); }
  const image = incoming.getAll('image');
  const allowed = kind === 'manual' ? ['image', 'style_id'] : ['image'];
  if ([...incoming.keys()].some((field) => !allowed.includes(field)) || image.length !== 1 ||
      !(image[0] instanceof File)) return json(400, 'Invalid image upload.');
  const file = image[0];
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return json(file.size > MAX_IMAGE_BYTES ? 413 : 400, 'Invalid image size.');
  if (!['image/jpeg', 'image/png'].includes(file.type)) return json(415, 'Only JPEG and PNG images are supported.');
  const outgoing = new FormData();
  outgoing.append('image', file, file.type === 'image/png' ? 'upload.png' : 'upload.jpg');
  if (kind === 'manual') {
    const styles = incoming.getAll('style_id');
    if (styles.length !== 1 || typeof styles[0] !== 'string' || !SAFE_ID.test(styles[0]))
      return json(400, 'Invalid style ID.');
    outgoing.append('style_id', styles[0]);
  }
  return outgoing;
}

export async function handleAiRequest(request: Request, parts: string[], deps: AiDependencies): Promise<Response> {
  const op = operation(request.method, parts);
  if (!op || new URL(request.url).search) return json(404, 'AI operation not found.');
  let user: AiUser;
  try { user = await deps.currentUser(); }
  catch { return json(503, 'Authentication is temporarily unavailable.'); }
  if (!user) return json(401, 'Sign in to continue.');
  if (user.role !== 'client') return json(403, 'Client access is required.');
  return forwardAiRequest(request, parts, deps, user.id);
}

/** Server forwarding primitive; caller must establish its own principal and policy. */
export async function forwardAiRequest(request: Request, parts: string[], deps: Omit<AiDependencies, 'currentUser'>,
  ownerId: string, audience = 'beautycore-client-consultation'): Promise<Response> {
  const op = operation(request.method, parts);
  if (!op || new URL(request.url).search) return json(404, 'AI operation not found.');
  if (request.method !== 'GET') {
    const expectedOrigin = applicationOrigin(request, deps.publicOrigin);
    if (!expectedOrigin) return json(503, 'Application origin is not configured correctly.');
    if (request.headers.get('origin') !== expectedOrigin)
      return json(403, 'Same-origin request required.');
  }

  let baseUrl = deps.baseUrl;
  if (deps.resolveBaseUrl) {
    try { baseUrl = await deps.resolveBaseUrl() ?? ''; }
    catch { return json(503, 'AI connection is temporarily unavailable.'); }
    if (!baseUrl) return json(503, deps.offlineMessage ?? 'AI is offline. Start the Kaggle demo notebook and wait for connection.');
  }
  const base = deps.trustedProviderOrigin && baseUrl === deps.trustedProviderOrigin &&
    /^https:\/\/beautycore-zerogpu-facade\.onrender\.com\/?$/.test(baseUrl)
    ? new URL(baseUrl) : validBaseUrl(baseUrl, deps.remoteBackend);
  if (!base || deps.handleSecret.length < 32 || deps.remoteBackend && (deps.backendKey?.length ?? 0) < 32) return json(503, 'AI service is not configured.');

  let upstreamPath = op.path;
  if (op.consultation) {
    const token = request.headers.get('x-ai-consultation-handle');
    if (!token) return json(403, 'Consultation access is invalid or expired.');
    const id = await verifyConsultationHandle(token, ownerId, deps.handleSecret, deps.now?.(), audience);
    if (!id) return json(403, 'Consultation access is invalid or expired.');
    upstreamPath = upstreamPath.replace('{id}', id);
  }
  let body: BodyInit | Response | undefined;
  try { body = await requestBody(request, op.body); }
  catch { return json(400, 'Invalid request body.'); }
  if (body instanceof Response) return body;

  const headers = new Headers({ Accept: 'application/json' });
  if (deps.remoteBackend) {
    headers.set('x-ai-backend-key', deps.backendKey!);
    headers.set('x-ai-user-id', ownerId);
  }
  if (op.body === 'json') headers.set('Content-Type', 'application/json');
  const signal = deps.remoteBackend ? AbortSignal.timeout(90_000) : undefined;
  const canWakeZeroGpu = deps.provider === 'zerogpu' && base.origin === deps.trustedProviderOrigin &&
    request.method === 'GET' && (op.path === '/consultations/mode' || /^\/features\/(hairstyle|makeup|nails)\/styles$/.test(op.path));
  const fetchUpstream = () => deps.upstreamFetch(new URL(upstreamPath, base), {
    method: request.method,
    headers,
    body,
    cache: 'no-store',
    redirect: 'error',
    ...(signal ? { signal } : {}),
  });
  let upstream: Response;
  try {
    upstream = await fetchUpstream();
    if (canWakeZeroGpu && signal && zeroGpuStartupResponse(upstream)) {
      await upstream.body?.cancel();
      await wakeZeroGpuFacade(deps.upstreamFetch, base, signal);
      upstream = await fetchUpstream();
    }
  } catch (error) {
    if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))
      return diagnosticFailure(504, 'AI service timed out. Check generation status before retrying.', request.method, op, 'transport_timeout');
    return diagnosticFailure(502, 'AI service is unavailable. Check generation status before retrying.', request.method, op, 'transport_unavailable');
  }
  if (!upstream.ok) {
    const generationSubmission = request.method === 'POST' &&
      (op.body === 'manual' || op.path.endsWith('/generation'));
    if (deps.remoteBackend && upstream.status === 429 && generationSubmission && await isDemoBusy(upstream))
      return json(429, 'Another AI generation is still running. Hair, Makeup, Nails and Consultation share one generation slot. Wait for it to finish, then try again. No new generation was started.', 'AI_BUSY');
    const allowed = new Set([400, 401, 403, 404, 409, 413, 415, 422, 429, 502, 503, 504]);
    const status = allowed.has(upstream.status) ? upstream.status : 502;
    // Busy recognition consumes its response; other statuses remain available
    // for bounded, exact public-message matching.
    const known = upstream.status === 429 && generationSubmission && deps.remoteBackend
      ? null : await knownUpstreamFailure(upstream, op);
    return diagnosticFailure(status, known?.message ?? (status < 500 ? 'AI request could not be completed.' : 'AI service could not complete the request.'),
      request.method, op, known?.category ?? 'upstream_rejection', upstream.status,
      deps.provider === 'zerogpu' && known?.category === 'zerogpu_quota' && op.path.endsWith('/result')
        ? 'ZEROGPU_QUOTA' : undefined);
  }
  if (!upstream.headers.get('content-type')?.toLowerCase().includes('application/json'))
    return json(502, 'AI service returned an invalid response.');
  if (op.create) {
    let state: unknown;
    try { state = await upstream.json(); }
    catch { return json(502, 'AI service returned an invalid response.'); }
    if (!state || typeof state !== 'object' || Array.isArray(state)) return json(502, 'AI service returned an invalid response.');
    const data = state as Record<string, unknown>;
    if (!isConsultationId(data.id) || typeof data.expires_at !== 'string')
      return json(502, 'AI service returned an invalid response.');
    try {
      const handle = await signConsultationHandle(ownerId, data.id, data.expires_at, deps.handleSecret, deps.now?.(), audience, deps.provider);
      const { id: _upstreamId, ...browserState } = data;
      return new Response(JSON.stringify({ ...browserState, handle }), { status: upstream.status, headers: PRIVATE_HEADERS });
    } catch { return json(502, 'AI service returned an invalid consultation state.'); }
  }
  // The signed handle is the browser's sole consultation identifier. Preserve
  // recommendation IDs, but remove the upstream consultation UUID from state.
  if (op.consultation && !op.path.endsWith('/recommendations') &&
      !op.path.endsWith('/generation')) {
    try {
      const value: unknown = await upstream.json();
      if (!value || typeof value !== 'object' || Array.isArray(value))
        return json(502, 'AI service returned an invalid response.');
      const payload = value as Record<string, unknown>;
      if (op.path.endsWith('/turn')) {
        if (!payload.state || typeof payload.state !== 'object' || Array.isArray(payload.state))
          return json(502, 'AI service returned an invalid response.');
        const { id: _upstreamId, ...browserState } = payload.state as Record<string, unknown>;
        return new Response(JSON.stringify({ ...payload, state: browserState }),
          { status: upstream.status, headers: PRIVATE_HEADERS });
      }
      const { id: _upstreamId, ...browserState } = payload;
      return new Response(JSON.stringify(browserState), { status: upstream.status, headers: PRIVATE_HEADERS });
    } catch { return json(502, 'AI service returned an invalid response.'); }
  }
  // Preserve the existing FastAPI JSON contract, including large generated result payloads.
  return new Response(upstream.body, { status: upstream.status, headers: PRIVATE_HEADERS });
}
