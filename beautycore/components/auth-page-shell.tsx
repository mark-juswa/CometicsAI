import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export function AuthPageShell({
  mode,
  continueToConsultation = false,
  children,
}: {
  mode: 'login' | 'register';
  continueToConsultation?: boolean;
  children: ReactNode;
}) {
  const continuation = continueToConsultation ? '?continue=consultation' : '';
  return (
    <div className={`salon-auth-page salon-auth-page--${mode}`}>
      <div className="salon-auth-card">
        <aside className="salon-auth-showcase" aria-label="Andrea's salon">
          <img src="/auth-reception.jpg" alt="The welcoming reception at Andrea's Aesthetic & Wellness" />
          <div className="salon-auth-showcase-shade" />
          <div className="salon-auth-showcase-content">
            <Link href="/" className="salon-auth-brand" aria-label="Andrea's home">
              <img src="/brand/andreas-wordmark-transparent.png" alt="Andrea's Aesthetic & Wellness Clinic" />
            </Link>
            <div className="salon-auth-welcome">
              <p className="salon-auth-eyebrow">A LITTLE TIME FOR YOU</p>
              <h2>Your feel-good place, whenever you need it.</h2>
              <p>Come in, settle down, and let us take care of the details.</p>
            </div>
            <nav className="salon-auth-switch" aria-label="Account access">
              <Link href={'/register' + continuation} aria-current={mode === 'register' ? 'page' : undefined}>Sign up</Link>
              <Link href={'/login' + continuation} aria-current={mode === 'login' ? 'page' : undefined}>Log in</Link>
            </nav>
          </div>
        </aside>
        <section className="salon-auth-panel" aria-label={mode === 'login' ? 'Sign in' : 'Create an account'}>
          <Link href="/" className="salon-auth-exit">
            <span className="salon-auth-exit-icon">
              <ArrowLeft size={15} aria-hidden="true" />
            </span>
            <span>Back to website</span>
          </Link>
          <div className="salon-auth-form-content">{children}</div>
        </section>
      </div>
    </div>
  );
}
