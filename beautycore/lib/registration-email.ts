import 'server-only';

export function emailVerificationConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.SESSION_SECRET && env.EMAILJS_SERVICE_ID && env.EMAILJS_PUBLIC_KEY &&
    env.EMAILJS_PRIVATE_KEY && env.EMAILJS_VERIFICATION_TEMPLATE_ID);
}

export async function sendRegistrationCode(email: string, code: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!emailVerificationConfigured()) return false;
  try {
    const response = await fetcher('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: process.env.EMAILJS_SERVICE_ID,
        template_id: process.env.EMAILJS_VERIFICATION_TEMPLATE_ID,
        user_id: process.env.EMAILJS_PUBLIC_KEY,
        accessToken: process.env.EMAILJS_PRIVATE_KEY,
        template_params: { to_email: email, verification_code: code, expires_in: '10 minutes' },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
