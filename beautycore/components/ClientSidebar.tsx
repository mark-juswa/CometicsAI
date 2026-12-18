'use client';

import {
  LayoutDashboard,
  Sparkles,
  Hand,
  Scissors,
  WandSparkles,
  CalendarDays,
  UserCircle,
} from 'lucide-react';
import Sidebar, { type SidebarLink } from './Sidebar';

const links: SidebarLink[] = [
  { href: '/client/dashboard', label: 'Dashboard', group: 'Workspace', icon: LayoutDashboard },
  { href: '/client/appointments', label: 'Appointments', group: 'Workspace', icon: CalendarDays },
  { href: '/client/ai-consultation', label: 'AI Consultation', group: 'AI Studios', icon: Sparkles },
  { href: '/client/nail-studio', label: 'Nail Studio', group: 'AI Studios', icon: Hand },
  { href: '/client/hair-studio', label: 'Hair Studio', group: 'AI Studios', icon: Scissors },
  { href: '/client/makeup-studio', label: 'Makeup Studio', group: 'AI Studios', icon: WandSparkles },
  { href: '/client/zerogpu', label: 'ZeroGPU Studio', group: 'AI Studios', icon: Sparkles },
  { href: '/client/saved-looks', label: 'My Saved Looks', group: 'My Looks', icon: Sparkles },
  { href: '/client/consultation-history', label: 'Consultation History', group: 'My Looks', icon: Sparkles },
  { href: '/client/profile', label: 'Profile', group: 'Settings', icon: UserCircle },
];

export default function ClientSidebar() {
  return <Sidebar links={links} portalLabel="Client Portal" />;
}
