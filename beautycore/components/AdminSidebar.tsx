'use client';

import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Package,
  Wallet,
  ShieldCheck,
  Scissors,
  BadgePercent,
} from 'lucide-react';
import Sidebar, { type SidebarLink } from './Sidebar';

const links: SidebarLink[] = [
  { href: '/admin/dashboard', label: 'Dashboard', group: 'Workspace', icon: LayoutDashboard },
  { href: '/admin/appointments', label: 'Appointments', group: 'Workspace', icon: CalendarDays },
  { href: '/admin/clients', label: 'Clients', group: 'Workspace', icon: Users },
  { href: '/admin/stylists', label: 'Aestheticians', group: 'Salon', icon: Scissors },
  { href: '/admin/inventory', label: 'Inventory', group: 'Salon', icon: Package },
  { href: '/admin/finance', label: 'Finance', group: 'Business', icon: Wallet },
  { href: '/admin/pricing-promotions', label: 'Pricing & Promos', group: 'Business', icon: BadgePercent },
  { href: '/admin/security', label: 'Security', group: 'Settings', icon: ShieldCheck },
];

export default function AdminSidebar() {
  return <Sidebar links={links} portalLabel="Admin Portal" />;
}
