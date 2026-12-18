import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth';
import ZeroGpuStudio from './studio';

export const dynamic = 'force-dynamic';

export default async function ZeroGpuPage() {
  if (!await requireRole(['client'])) redirect('/login');
  return <ZeroGpuStudio available={Boolean(process.env.ZEROGPU_STUDIO_HF_TOKEN?.trim())} />;
}
