import { SalonPublicFrame } from '@/components/salon-public-frame';
import './salon-public.css';
import './salon-brand.css';

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SalonPublicFrame>{children}</SalonPublicFrame>;
}
