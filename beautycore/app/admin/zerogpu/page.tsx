import { notFound } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import ZeroGpuDemo from './zero-gpu-demo';

export const dynamic = 'force-dynamic';

export default async function ZeroGpuDemoPage() {
  if (process.env.ZEROGPU_DEMO_ENABLED !== '1' || !await requireRole(['admin'])) notFound();

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">ZeroGPU Hair Demo</h1>
        <p>Try the Bob Hair style on a synthetic portrait. GPU availability and queue times vary.</p>
      </header>
      <ZeroGpuDemo />
    </section>
  );
}
