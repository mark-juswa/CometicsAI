import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';

export default async function ConsultationEntry() {
  const session = await getSession();
  if (session?.role === 'client') redirect('/client/ai-consultation');
  if (session) redirect('/' + session.role + '/dashboard');
  redirect('/login?continue=consultation');
}
