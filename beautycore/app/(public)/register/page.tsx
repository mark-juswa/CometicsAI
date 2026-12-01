'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { UserPlus, AlertCircle, Loader2, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth, roleHome } from '@/context/AuthContext';
import { AuthPageShell } from '@/components/auth-page-shell';
import { normalizePhilippineMobile, validBirthday } from '@/lib/client-registration';

export default function RegisterPage() {
  return <Suspense fallback={null}><RegisterForm /></Suspense>;
}

function RegisterForm() {
  const router = useRouter();
  const continueToConsultation = useSearchParams().get('continue') === 'consultation';
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [smsPromoConsent, setSmsPromoConsent] = useState(false);
  const [complete, setComplete] = useState<{ name: string; phone: string; smsStatus: 'queued' | 'unavailable' | 'failed'; destination: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!validBirthday(birthday)) {
      setError('Enter a valid birthday that is not in the future.');
      return;
    }
    const mobile = normalizePhilippineMobile(phone);
    if (!mobile) {
      setError('Enter a Philippine mobile number such as 0917 123 4567 or +63 917 123 4567.');
      return;
    }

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
      const result = await register({ name: name.trim(), birthday, address: address.trim(), phone: mobile, email: email.trim(), password, confirmPassword, smsPromoConsent });
      if (result.user.role === 'client' && continueToConsultation) {
        router.replace('/client/ai-consultation');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setComplete({ name: name.trim(), phone: mobile, smsStatus: result.smsStatus,
        destination: roleHome[result.user.role] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell mode="register" continueToConsultation={continueToConsultation}>
      {complete ? (
        <div className="salon-auth-form salon-register-complete" role="status">
          <div className="salon-auth-form-icon"><CheckCircle2 size={22} aria-hidden="true" /></div>
          <p className="salon-auth-eyebrow salon-auth-form-eyebrow">WELCOME TO ANDREA&apos;S</p>
          <h1>Your account is ready, {complete.name.split(/\s+/)[0]}.</h1>
          <p className="salon-auth-form-intro">Your client account is active.</p>
          <p className="salon-register-sms-note">
            {complete.smsStatus === 'queued'
              ? `A welcome text was submitted for delivery to ${complete.phone}.`
              : complete.smsStatus === 'unavailable'
                ? 'Text confirmation is not available yet. Your account is ready to use.'
                : 'We could not send the welcome text right now. Your account is ready to use.'}
          </p>
          <Link className="salon-auth-submit" href={complete.destination}>Continue to your account <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
      ) : (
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

          <form onSubmit={handleSubmit}>
            <div className="salon-register-grid">
            <div className="salon-register-wide">
              <label htmlFor="name">
                Full Name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={255}
                autoComplete="name"
                className="salon-auth-input"
                placeholder="Maria Cruz"
              />
            </div>

            <div>
              <label htmlFor="birthday">Birthday</label>
              <input id="birthday" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} required className="salon-auth-input" />
            </div>
            <div>
              <label htmlFor="phone">Philippine mobile number</label>
              <input id="phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={40} className="salon-auth-input" placeholder="0917 123 4567" />
            </div>
            <div className="salon-register-wide">
              <label htmlFor="address">Address</label>
              <input id="address" type="text" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} required maxLength={500} className="salon-auth-input" placeholder="Street, barangay, city or municipality" />
            </div>

            <div className="salon-register-wide">
              <label htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={255}
                autoComplete="email"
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
                autoComplete="new-password"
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
                autoComplete="new-password"
                className="salon-auth-input"
                placeholder="••••••••"
              />
            </div>
            </div>

            <div className="salon-register-consent">
              <label htmlFor="smsPromoConsent">
                <input id="smsPromoConsent" type="checkbox" checked={smsPromoConsent} onChange={(e) => setSmsPromoConsent(e.target.checked)} />
                <span>I consent to receive exclusive salon promos, seasonal offers, and appointment updates via SMS/text message.</span>
              </label>
              <p>Optional. You can change this anytime in your Profile.</p>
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
            <Link href={continueToConsultation ? "/login?continue=consultation" : "/login"}>
              Sign in
            </Link>
          </p>
      </motion.div>
      )}
    </AuthPageShell>
  );
}
