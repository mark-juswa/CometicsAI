import "server-only";

export type WelcomeSmsStatus = "queued" | "unavailable" | "failed";

/** A transactional account notice, separate from optional promotional SMS. */
export async function sendWelcomeSms(phone: string, fullName: string): Promise<WelcomeSmsStatus> {
  const apiKey = process.env.SEMAPHORE_API_KEY;
  if (!apiKey) return "unavailable";

  const firstName = fullName.trim().split(/\s+/)[0].slice(0, 50);
  const body = new URLSearchParams({
    apikey: apiKey,
    number: phone.slice(1),
    message: `Welcome to Andrea's Aesthetic & Wellness, ${firstName}! Your client account has been created.`,
  });
  if (process.env.SEMAPHORE_SENDER_NAME) body.set("sendername", process.env.SEMAPHORE_SENDER_NAME);

  try {
    const response = await fetch("https://api.semaphore.co/api/v4/messages", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return "failed";
    const result: unknown = await response.json();
    if (!Array.isArray(result) || result.length !== 1) return "failed";
    const message = result[0] as Record<string, unknown>;
    return typeof message.message_id === "number" && typeof message.status === "string" &&
      !["failed", "rejected"].includes(message.status.toLowerCase()) ? "queued" : "failed";
  } catch {
    return "failed";
  }
}
