'use client';

import { Suspense, useEffect, useState } from 'react';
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
  const [verificationMode, setVerificationMode] = useState<'email' | 'none' | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [codeVerified, setCodeVerified] = useState(false);
  const [code, setCode] = useState('');
  const [complete, setComplete] = useState<{ name: string; destination: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/auth/email-verification', { cache: 'no-store' }).then((response) => response.json()).then((emailStatus) => {
      setVerificationMode(emailStatus.enabled ? emailStatus.available ? 'email' : null : 'none');
      if (emailStatus.enabled && !emailStatus.available)
        setError('Account verification is not configured yet. Please try again later.');
    }).catch(() => setError('Could not check account verification. Please refresh the page.'));
  }, []);

  const sendCode = async () => {
    const response = await fetch('/api/auth/email-verification', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim() }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not send the code.');
    setCodeSent(true);
    setCode('');
  };

  const verifyCode = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/email-verification', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not verify the code.');
      setCodeVerified(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify the code.');
    } finally { setLoading(false); }
  };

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
      if (verificationMode === null) throw new Error('Checking verification. Please try again.');
      if (verificationMode !== 'none' && !codeVerified) {
        if (codeSent) throw new Error('Enter the code we sent, then verify it.');
        await sendCode();
        return;
      }
      const result = await register({ name: name.trim(), birthday, address: address.trim(), phone: mobile, email: email.trim(), password, confirmPassword, smsPromoConsent: false });
      if (result.user.role === 'client' && continueToConsultation) {
        router.replace('/client/ai-consultation');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setComplete({ name: name.trim(), destination: roleHome[result.user.role] });
    } catch (err) {
      if (err instanceof Error && err.message.includes('Verify your')) {
        setCodeVerified(false);
        setCodeSent(false);
      }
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
                onChange={(e) => { setEmail(e.target.value); setCodeSent(false); setCodeVerified(false); }}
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

            {verificationMode !== null && verificationMode !== 'none' && <div className="my-5 rounded-xl border border-[#B89B5E] bg-[#FAF8F5] p-4 text-[#4B1D52]">
              <p className="text-sm font-semibold">Verify your email address</p>
              {codeVerified ? <p className="mt-2 text-sm">Verified. You can create your account now.</p> : codeSent ? <>
                <p className="mt-2 text-sm">We sent a six-digit code to {email.trim()}. It expires in 10 minutes.</p>
                <label htmlFor="verification-code" className="mt-3 block text-sm">Verification code</label>
                <input id="verification-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="salon-auth-input" placeholder="000000" />
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" disabled={loading || code.length !== 6} onClick={() => void verifyCode()} className="rounded-lg bg-[#4B1D52] px-4 py-2 text-sm font-semibold text-[#FAF8F5] disabled:opacity-60">Verify code</button>
                  <button type="button" disabled={loading} onClick={() => { setError(''); setLoading(true); void sendCode().catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not resend the code.')).finally(() => setLoading(false)); }} className="rounded-lg border border-[#B89B5E] px-4 py-2 text-sm font-semibold text-[#4B1D52]">Send code again</button>
                </div>
              </> : <p className="mt-2 text-sm">After you complete the form, we will email a one-time code before creating your account.</p>}
            </div>}

            <button
              type="submit"
              disabled={loading || verificationMode === null || Boolean(verificationMode !== 'none' && codeSent && !codeVerified)}
              className="salon-auth-submit"
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  {verificationMode !== 'none' && !codeVerified ? 'Sending code…' : 'Creating account…'}
                </>
              ) : (
                verificationMode === null ? 'Checking verification…' : verificationMode !== 'none' && !codeVerified ? codeSent ? 'Verify your code above' : 'Send verification code' : 'Create account'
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
