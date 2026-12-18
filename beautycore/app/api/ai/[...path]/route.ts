import 'server-only';

import { eq } from 'drizzle-orm';
import { db, databaseSql } from '@/db';
import { users } from '@/db/schema';
import { getSession } from '@/lib/auth';
import { handleAiRequest } from '@/lib/ai/adapter-core';
import { activeRuntimeEndpoint } from '@/lib/ai/runtime-registry';
import { runtimeStore, providerRuntimeStore } from '@/lib/ai/runtime-store';
import { consultationProvider } from '@/lib/ai/consultation-handle';
import { aiProvider, PROVIDER_LABELS, type AiProvider } from '@/lib/ai/provider-selection';
import { archiveConsultationResponse } from '@/lib/business/customer-history';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };
const PRIVATE = { 'Cache-Control': 'private, no-store' };
const ZEROGPU = 'https://beautycore-zerogpu-facade.onrender.com';

async function registeredEndpoint(provider: 'kaggle' | 'runpod') {
  return activeRuntimeEndpoint(providerRuntimeStore(provider));
}

function unavailable(message: string, status = 503) {
  return Response.json({ error: message }, { status, headers: PRIVATE });
}

async function route(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  const archiveRequest = path[0] === 'consultations' && path[1] === 'photo' && request.method === 'PUT' ? request.clone() : request;
  const principal: { id?: string } = {};
  const currentUser = async () => {
    const session = await getSession();
    if (!session) return null;
    const current = await db.query.users.findFirst({
      where: eq(users.id, session.userId), columns: { id: true, role: true },
    });
    if (current?.role === 'client') principal.id = current.id;
    return current ? { id: current.id, role: current.role } : null;
  };
  const header = request.headers.get('x-ai-provider');
  let provider: AiProvider | null = header === null ? 'legacy' : aiProvider(header);
  if (!provider) return unavailable('Unknown AI provider.', 400);
  const handle = request.headers.get('x-ai-consultation-handle');
  if (handle && path[0] === 'consultations') {
    const session = await getSession();
    if (!session || session.role !== 'client') return unavailable('Client access is required.', 403);
    provider = await consultationProvider(handle, session.userId, process.env.AI_CONSULTATION_HANDLE_SECRET ?? '');
    if (!provider) return unavailable('Consultation access is invalid or expired.', 403);
  }
  if (path.length === 1 && path[0] === 'providers' && request.method === 'GET') {
    const user = await currentUser();
    if (user?.role !== 'client') return unavailable('Client access is required.', 403);
    const [legacy, kaggle, runpod] = await Promise.allSettled([
      activeRuntimeEndpoint(runtimeStore), registeredEndpoint('kaggle'), registeredEndpoint('runpod'),
    ]);
    return Response.json({
      legacy: legacy.status === 'fulfilled' ? Boolean(legacy.value) : false,
      kaggle: kaggle.status === 'fulfilled' ? Boolean(kaggle.value) : false,
      runpod: runpod.status === 'fulfilled' ? Boolean(runpod.value) : false,
      zerogpu: Boolean(process.env.ZEROGPU_FACADE_KEY),
    }, { headers: PRIVATE });
  }
  const selected = provider;
  const zero = selected === 'zerogpu';
  const named = selected === 'kaggle' || selected === 'runpod';
  const response = await handleAiRequest(request, path, {
    baseUrl: zero ? ZEROGPU : process.env.AI_FASTAPI_URL ?? '',
    resolveBaseUrl: named ? () => registeredEndpoint(selected)
      : selected === 'legacy' && process.env.AI_BACKEND_MODE === 'kaggle' && process.env.AI_ENDPOINT_MODE === 'registered'
        ? () => activeRuntimeEndpoint(runtimeStore) : undefined,
    provider: selected,
    offlineMessage: named ? PROVIDER_LABELS[selected] + ' is offline. Start its own server and wait for connection.' : undefined,
    trustedProviderOrigin: zero ? ZEROGPU : undefined,
    handleSecret: process.env.AI_CONSULTATION_HANDLE_SECRET ?? '',
    remoteBackend: named || zero || process.env.AI_BACKEND_MODE === 'kaggle',
    backendKey: zero ? process.env.ZEROGPU_FACADE_KEY ?? '' : process.env.AI_BACKEND_API_KEY ?? '',
    publicOrigin: process.env.RENDER_EXTERNAL_URL,
    upstreamFetch: fetch,
    currentUser,
  });
  response.headers.set('x-ai-provider', selected);
  if (response.ok && principal.id && ['consultations','jobs'].includes(path[0])) {
    try {
      const configured = Number(process.env.SAVED_LOOKS_STORAGE_BYTES || 134217728);
      const budget = Number.isSafeInteger(configured) && configured >= 1048576 && configured <= 268435456 ? configured : 134217728;
      await archiveConsultationResponse(archiveRequest,response,path,principal.id,
        (sql,values) => databaseSql.query(sql,values),process.env.AI_CONSULTATION_HANDLE_SECRET || '',budget);
    } catch {
      // A storage failure must never replay, replace, or hide an admitted generation.
      if (path.at(-1) === 'generation' || path[0] === 'jobs') {
        const payload = await response.json();
        return Response.json({ ...payload, archive_warning: 'Your preview is ready, but it could not be archived. Download it now or use Save Look. Check your consultation history before leaving.' },{status:response.status,headers:{'Cache-Control':'private, no-store','x-ai-provider':selected}});
      }
      return Response.json({error:'Your consultation or uploaded photo could not be saved to your account. Check image storage capacity and database migrations before continuing.'},{status:503,headers:{'Cache-Control':'private, no-store'}});
    }
  }
  return response;
}

export const GET = route;
export const POST = route;
export const PUT = route;
export const PATCH = route;
