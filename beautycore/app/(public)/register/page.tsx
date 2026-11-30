'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { UserPlus, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth, roleHome } from '@/context/AuthContext';
import { AuthPageShell } from '@/components/auth-page-shell';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const user = await register(name.trim(), email.trim(), password);
      const continuation = new URLSearchParams(window.location.search).get('continue');
      router.push(user.role === 'client' && continuation === 'consultation'
        ? '/client/ai-consultation' : roleHome[user.role]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell mode="register">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="salon-auth-form"
      >
          <div className="mb-8 text-center">
            <div className="salon-auth-form-icon">
              <UserPlus size={20} aria-hidden="true" />
            </div>
            <p className="salon-auth-eyebrow salon-auth-form-eyebrow">ANDREA&apos;S AESTHETIC &amp; WELLNESS HUB</p>
            <h1>Create an account</h1>
            <p className="salon-auth-form-intro">Make a little space for you</p>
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
              <label htmlFor="name">
                Full Name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="salon-auth-input"
                placeholder="Maria Cruz"
              />
            </div>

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

            <div>
              <label htmlFor="confirmPassword">
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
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
                  Creating account…
                </>
              ) : (
                'Register'
              )}
            </button>
          </form>

          <p className="salon-auth-form-footnote">
            Already have an account?{' '}
            <Link href="/login">
              Sign in
            </Link>
          </p>
      </motion.div>
    </AuthPageShell>
  );
}
