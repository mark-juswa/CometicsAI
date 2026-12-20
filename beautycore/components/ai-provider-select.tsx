'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AI_PROVIDERS, PROVIDER_LABELS, aiProvider, selectAiProvider, selectedAiProvider, type AiProvider } from '@/lib/ai/provider-selection';

const AI_PAGES = new Set(['/client/hair-studio', '/client/makeup-studio', '/client/nail-studio', '/client/ai-consultation']);

export default function AiProviderSelect() {
  const pathname = usePathname();
  const [selected, setSelected] = useState<AiProvider>('legacy');
  const [availability, setAvailability] = useState<Partial<Record<AiProvider, boolean>>>({});
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    if (!AI_PAGES.has(pathname)) return;
    setSelected(selectedAiProvider());
    const controller = new AbortController();
    fetch('/api/ai/providers', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : {})
      .then(data => setAvailability(data))
      .catch(() => {});
    return () => controller.abort();
  }, [pathname]);
  if (!AI_PAGES.has(pathname)) return null;
  return <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
    <label htmlFor="ai-provider" className="font-medium">AI provider</label>
    <select id="ai-provider" value={selected}
      className="rounded-lg border border-current/15 bg-white px-3 py-2 text-sm text-[#4B1D52]"
      onChange={event => {
        const value = aiProvider(event.target.value);
        if (!value || value === selected) return;
        try { selectAiProvider(value); window.location.reload(); }
        catch { setStorageError(true); }
      }}>
      {AI_PROVIDERS.map(provider => <option key={provider} value={provider}>
        {PROVIDER_LABELS[provider]}{availability[provider] === false ? ' (offline)' : ''}
      </option>)}
    </select>
    {selected === 'zerogpu' && <span className="text-xs">Free GPU quota is shared. The first request after inactivity may take about a minute. Photos are processed by the private Hugging Face Space.</span>}
    {pathname === '/client/ai-consultation' && <span className="text-xs">Start a new consultation to use a different provider.</span>}
    {storageError && <span role="alert">Provider selection requires browser session storage.</span>}
  </div>;
}
