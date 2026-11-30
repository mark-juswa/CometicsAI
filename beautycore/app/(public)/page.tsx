import type { Metadata } from 'next';
import SalonHomeExperience from '@/components/salon-home-experience';

export const metadata: Metadata = {
  title: "Andrea's Aesthetic & Wellness Hub | Feel good. Glow naturally.",
  description: 'A welcoming group of beauty experts offering signature treatments and special packages in Daet, Camarines Norte.',
};

export default function HomePage() {
  return <SalonHomeExperience />;
}
