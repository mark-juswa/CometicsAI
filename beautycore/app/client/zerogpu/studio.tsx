'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { STYLES, type Feature } from '@/lib/zerogpu-styles';
import { Hand, Scissors, WandSparkles } from 'lucide-react';

const GROUPS = [
  { id: 'hairstyle', name: 'Hair', icon: Scissors },
  { id: 'makeup', name: 'Makeup', icon: WandSparkles },
  { id: 'nails', name: 'Nails', icon: Hand },
] as const;
const API = '/api/client/zerogpu';

export default function ZeroGpuStudio({ available }: { available: boolean }) {
  const [feature, setFeature] = useState<Feature>('hairstyle');
  const [styleId, setStyleId] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const objectUrl = useRef('');
  const pending = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const styles = STYLES.filter(style => style.feature === feature);
  useEffect(() => () => {
    controller.current?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function choosePhoto(file?: File) {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024) {
      setMessage('Choose a JPG or PNG photo up to 8 MB.');
      return;
    }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setPhoto(file);
    setPreview(objectUrl.current);
    setResult('');
    setMessage('');
  }

  async function generate() {
    if (!photo || !styleId || !consent || !available || pending.current) return;
    pending.current = true;
    setBusy(true);
    setResult('');
    setMessage('Waiting for ZeroGPU. This may take a few minutes.');
    const abort = new AbortController();
    controller.current = abort;
    try {
      const form = new FormData();
      form.append('photo', photo);
      form.append('style', feature + '/' + styleId);
      const accepted = await fetch(API, { method: 'POST', body: form, signal: abort.signal });
      const initial = await accepted.json();
      if (!accepted.ok) throw new Error(initial.error || 'Unable to submit preview.');
      for (let attempts = 0; attempts < 160; attempts++) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        const response = await fetch(API + '?job=' + encodeURIComponent(initial.id), { cache: 'no-store', signal: abort.signal });
        const job = await response.json();
        if (!response.ok || job.state === 'error') throw new Error(job.error || 'Unable to retrieve preview.');
        if (job.state === 'done' && typeof job.image === 'string' && job.image.startsWith('data:image/png;base64,')) {
          setResult(job.image);
          setMessage('Your preview is ready.');
          return;
        }
      }
      throw new Error('The preview is taking longer than expected. Please try again later.');
    } catch (error) {
      if (!abort.signal.aborted) setMessage(error instanceof Error ? error.message : 'ZeroGPU is temporarily unavailable.');
    } finally {
      pending.current = false;
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  return <div className="mx-auto max-w-6xl space-y-6 text-slate-800">
    <header className="rounded-3xl bg-[#eee5e5] px-7 py-8 sm:px-10">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#895870]">Andrea&apos;s AI Studio</p>
      <h1 className="mt-2 text-3xl font-semibold text-[#563146] sm:text-4xl">ZeroGPU Studio</h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-700">Try 39 hair, makeup and nail styles using the alternative Hugging Face studio.</p>
      <p className="mt-4 text-sm font-medium text-[#725162]">Free GPU access has a shared daily quota and may require waiting.</p>
    </header>
    {!available && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">The ZeroGPU connection is being prepared. Please return later.</p>}
    <div role="group" aria-label="Studio type" className="grid grid-cols-3 gap-2 sm:gap-4">
      {GROUPS.map(({ id, name, icon: Icon }) => <button key={id} type="button" disabled={busy}
        aria-pressed={feature === id} onClick={() => { setFeature(id); setStyleId(''); setResult(''); setMessage(''); }}
        className={'flex items-center justify-center gap-2 rounded-xl border px-3 py-4 font-semibold ' +
          (feature === id ? 'border-[#956b81] bg-[#956b81] text-white' : 'border-[#e2d5dd] bg-white text-[#563146]')}>
        <Icon size={20} aria-hidden="true" />{name}
      </button>)}
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4 rounded-2xl border border-[#e5dce1] bg-white p-5 sm:p-6">
        <h2 className="text-xl font-semibold text-[#563146]">Your photo</h2>
        <p className="text-sm text-slate-600">{feature === 'nails' ? 'Choose a clear photo of one hand with visible fingernails.' : 'Choose a clear, well-lit portrait with one face and the full head in frame.'}</p>
        <label className="block cursor-pointer rounded-xl border-2 border-dashed border-[#d5bdcc] bg-[#faf6f8] p-4 text-center text-sm font-semibold text-[#725162]">
          Select a JPG or PNG (up to 8 MB)
          <input type="file" accept="image/jpeg,image/png" disabled={busy} className="mt-2 block w-full text-xs"
            onChange={event => choosePhoto(event.target.files?.[0])} />
        </label>
        {preview && <div className="relative h-64 w-full rounded-xl bg-[#f7f2f5]"><Image src={preview} alt="Selected photo" fill unoptimized className="object-contain" /></div>}
        <label htmlFor="zero-style" className="block font-semibold text-[#563146]">Choose a style</label>
        <select id="zero-style" className="w-full rounded-xl border border-[#d3c2cd] bg-white p-3" value={styleId}
          disabled={busy} onChange={event => { setStyleId(event.target.value); setResult(''); setMessage(''); }}>
          <option value="">Select from {styles.length} styles</option>
          {styles.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
        </select>
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input className="mt-1" type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} />
          I agree to send this photo to the private Hugging Face studio to generate my preview.
        </label>
        <button type="button" disabled={!available || busy || !photo || !styleId || !consent} onClick={generate}
          className="w-full rounded-xl bg-[#956b81] px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? 'Generating…' : 'Generate preview'}
        </button>
      </section>
      <section className="space-y-4 rounded-2xl border border-[#e5dce1] bg-white p-5 sm:p-6">
        <h2 className="text-xl font-semibold text-[#563146]">Your preview</h2>
        <div className="relative flex min-h-64 items-center justify-center rounded-xl bg-[#f7f2f5] p-5 text-center text-sm text-slate-600">
          {result ? <div className="relative h-[400px] w-full"><Image src={result} alt="Generated style preview" fill unoptimized className="object-contain" /></div>
            : busy ? 'Your preview is being processed.' : 'Your generated style will appear here.'}
        </div>
        {message && <p role="status" aria-live="polite" className="rounded-xl bg-[#faf6f8] p-3 text-sm">{message}</p>}
        {result && <a className="inline-block rounded-lg border border-[#956b81] px-4 py-2 text-sm font-medium text-[#563146]"
          href={result} download={'beautycore-' + styleId + '.png'}>Download preview</a>}
      </section>
    </div>
  </div>;
}
