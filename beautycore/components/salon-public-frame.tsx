'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, LayoutDashboard, LogOut } from 'lucide-react';
import { roleHome, useAuth } from '@/context/AuthContext';

const navigation = [
  { label: 'Home', href: '/' },
  { label: 'Our services', href: '/services' },
  { label: 'Our story', href: '/story' },
  { label: 'Visit us', href: '/visit' },
];

export function FlowerMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.2">
        <ellipse cx="24" cy="13" rx="5" ry="9" />
        <ellipse cx="24" cy="13" rx="5" ry="9" transform="rotate(60 24 24)" />
        <ellipse cx="24" cy="13" rx="5" ry="9" transform="rotate(120 24 24)" />
        <ellipse cx="24" cy="13" rx="5" ry="9" transform="rotate(180 24 24)" />
        <ellipse cx="24" cy="13" rx="5" ry="9" transform="rotate(240 24 24)" />
        <ellipse cx="24" cy="13" rx="5" ry="9" transform="rotate(300 24 24)" />
        <circle cx="24" cy="24" r="3" />
      </g>
    </svg>
  );
}

function isActivePath(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export function SalonPublicFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="salon-public salon-page">
      <a className="salon-skip-link" href="#main-content">Skip to content</a>
      <div className="salon-ribbon">
        <FlowerMark className="salon-ribbon-mark" />
        <p>Your little escape. Your everyday glow.</p>
        <Link href="/services">Discover your ritual <span aria-hidden="true">→</span></Link>
      </div>

      <header className="salon-header">
        <Link className="salon-brand" href="/" aria-label="Andrea's Aesthetic and Wellness home">
          <img className="salon-brand-logo" src="/brand/andreas-wordmark-transparent.png" alt="Andrea's Aesthetic & Wellness Clinic" />
        </Link>

        <button
          className="salon-mobile-toggle"
          type="button"
          aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        <nav className={`salon-nav${mobileOpen ? ' is-open' : ''}`} aria-label="Main navigation">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="salon-header-actions">
          {loading ? (
            <span className="salon-login-trigger" aria-label="Checking your session">Loading</span>
          ) : user ? (
            <>
              <Link className="salon-login-trigger" href={roleHome[user.role]}><LayoutDashboard size={14} aria-hidden="true" /> My account</Link>
              <button className="salon-login-trigger salon-logout-trigger" type="button" onClick={() => void logout()} aria-label="Sign out"><LogOut size={14} aria-hidden="true" /></button>
            </>
          ) : (
            <Link className="salon-login-trigger" href="/login?role=client">Log In</Link>
          )}
          <Link className="salon-button salon-button-dark salon-header-book" href="/booking">Book an appointment <span aria-hidden="true">→</span></Link>
        </div>
      </header>

      <main id="main-content" className="salon-public-main">{children}</main>

      <footer className="salon-footer">
        <Link className="salon-brand salon-footer-brand" href="/" aria-label="Andrea's Aesthetic and Wellness, home">
          <img className="salon-brand-logo" src="/brand/andreas-wordmark-transparent.png" alt="Andrea's Aesthetic & Wellness Clinic" />
        </Link>
        <p>© {new Date().getFullYear()} Andrea&apos;s. Beautifully you.</p>
        <nav aria-label="Footer navigation">
          <Link href="/visit#contact">Say hello <span aria-hidden="true">→</span></Link>
          <Link href="/services">Our services</Link>
        </nav>
        <div className="salon-portal-links" aria-label="Portal access">
          <Link href="/login?role=client">Client Login</Link><span aria-hidden="true">|</span>
          <Link href="/login?role=stylist">Staff Portal</Link><span aria-hidden="true">|</span>
          <Link href="/login?role=admin">Admin Portal</Link>
        </div>
      </footer>
    </div>
  );
}
