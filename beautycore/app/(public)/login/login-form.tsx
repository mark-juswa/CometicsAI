'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { LogIn, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth, roleHome } from '@/context/AuthContext';
import { AuthPageShell } from '@/components/auth-page-shell';

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const requestedRole = searchParams.get('role');
  const portalRole = requestedRole === 'admin' || requestedRole === 'stylist' ? requestedRole : 'client';
  const continueToConsultation = portalRole === 'client' && searchParams.get('continue') === 'consultation';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await login(email.trim(), password, portalRole);
      const redirect = user.role === 'client' && continueToConsultation
        ? '/client/ai-consultation' : searchParams.get('redirect') || roleHome[user.role];
      router.push(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

return (
    <AuthPageShell mode="login" continueToConsultation={continueToConsultation}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="salon-auth-form"
      >
          <div className="mb-8 text-center">
            <div className="salon-auth-form-icon">
              <LogIn size={20} aria-hidden="true" />
            </div>
            <p className="salon-auth-eyebrow salon-auth-form-eyebrow">ANDREA&apos;S AESTHETIC &amp; WELLNESS HUB</p>
            <h1>Welcome back</h1>
            <p className="salon-auth-form-intro">
              {continueToConsultation ? 'Sign in to continue to your personalized AI Consultation' : portalRole === 'client' ? 'Sign in to continue' : `Sign in to the ${portalRole === 'admin' ? 'admin' : 'aesthetician'} portal`}
            </p>
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
                className="salon-auth-error"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="salon-auth-input"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="salon-auth-input"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="salon-auth-submit"
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Signing in…
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          {portalRole === 'client' ? (
            <>
              <p className="salon-auth-form-footnote">
                Don&apos;t have an account?{' '}
                <Link href={continueToConsultation ? "/register?continue=consultation" : "/register"}>Create an account</Link>
              </p>
              <div className="salon-auth-staff-access">
                <span>Team sign in</span>
                <Link href="/login?role=stylist">Aesthetician</Link>
                <i aria-hidden="true" />
                <Link href="/login?role=admin">Admin</Link>
              </div>
            </>
          ) : (
            <div className="salon-auth-staff-access salon-auth-staff-access--selected">
              <Link href="/login">Client sign in</Link>
              <i aria-hidden="true" />
              <Link href={`/login?role=${portalRole === 'admin' ? 'stylist' : 'admin'}`}>
                {portalRole === 'admin' ? 'Aesthetician sign in' : 'Admin sign in'}
              </Link>
            </div>
          )}
      </motion.div>
    </AuthPageShell>
  );
}
