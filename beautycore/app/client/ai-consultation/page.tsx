import { redirect } from 'next/navigation';
import Consultation from '@/components/consultation';
import { getSession } from '@/lib/auth';

export default async function ConsultationPage() {
  const session = await getSession();
  if (!session) redirect('/login?continue=consultation');
  if (session.role !== 'client') redirect('/' + session.role + '/dashboard');
  return <Consultation />;
}
