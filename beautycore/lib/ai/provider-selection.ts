export const AI_PROVIDERS = ['legacy', 'kaggle', 'runpod', 'zerogpu'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
export const PROVIDER_LABELS: Record<AiProvider, string> = {
  legacy: 'Existing connection', kaggle: 'Kaggle', runpod: 'RunPod', zerogpu: 'Hugging Face ZeroGPU',
};

const SELECTION = 'beautycore:ai-provider';
const JOB_ROUTES = 'beautycore:ai-job-providers';
const MAX_ROUTES = 64;

export function aiProvider(value: unknown): AiProvider | null {
  return typeof value === 'string' && AI_PROVIDERS.includes(value as AiProvider) ? value as AiProvider : null;
}

export function selectedAiProvider(): AiProvider {
  try { return aiProvider(sessionStorage.getItem(SELECTION)) ?? 'legacy'; }
  catch { return 'legacy'; }
}

export function selectAiProvider(provider: AiProvider): void {
  sessionStorage.setItem(SELECTION, provider);
}

type JobRoute = { provider: AiProvider; expires: number };

function jobRoutes(): Record<string, JobRoute> {
  try {
    const value = JSON.parse(localStorage.getItem(JOB_ROUTES) || '{}');
    return Object.fromEntries(Object.entries(value).filter(([, route]) => {
      const item = route as JobRoute;
      return !!item && aiProvider(item.provider) && typeof item.expires === 'number' && item.expires > Date.now();
    })) as Record<string, JobRoute>;
  } catch { return {}; }
}

export function rememberJobProvider(id: string, provider: AiProvider) {
  try {
    const routes = jobRoutes();
    routes[id] = { provider, expires: Date.now() + 60 * 60 * 1000 };
    const entries = Object.entries(routes).sort((a, b) => b[1].expires - a[1].expires).slice(0, MAX_ROUTES);
    localStorage.setItem(JOB_ROUTES, JSON.stringify(Object.fromEntries(entries)));
  } catch { /* Existing recovery remains available when storage is disabled. */ }
}

export function jobProvider(path: string): AiProvider | null {
  const match = /^jobs\/([a-f0-9-]{36})(?:\/result)?$/i.exec(path);
  return match ? jobRoutes()[match[1]]?.provider ?? 'legacy' : null;
}
