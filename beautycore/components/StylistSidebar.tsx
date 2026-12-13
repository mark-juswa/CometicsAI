'use client';

import {
  LayoutDashboard,
  CalendarDays,
  Users, Package,
  Scissors,
  Wallet,
  UserCircle,
} from 'lucide-react';
import Sidebar, { type SidebarLink } from './Sidebar';

const links: SidebarLink[] = [
  { href: '/stylist/dashboard', label: 'Dashboard', group: 'Workspace', icon: LayoutDashboard },
  { href: '/stylist/appointments', label: 'Appointments', group: 'Workspace', icon: CalendarDays },
  { href: '/stylist/earnings', label: 'My Earnings', group: 'Workspace', icon: Wallet },
  { href: '/stylist/clients', label: 'Clients', group: 'Workspace', icon: Users },
  { href: '/stylist/inventory', label: 'Salon Supplies', group: 'Salon', icon: Package },
  { href: '/stylist/services', label: 'Services', group: 'Salon', icon: Scissors },
  { href: '/stylist/profile', label: 'Profile', group: 'Settings', icon: UserCircle },
];

export default function StylistSidebar() {
  return <Sidebar links={links} portalLabel="Aesthetician Portal" />;
}
