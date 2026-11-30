import "server-only";

import { clickSendAcceptedOneMessage } from "./sms-response";

export type WelcomeSmsStatus = "queued" | "unavailable" | "failed";

/** A transactional account notice, separate from optional promotional SMS. */
export async function sendWelcomeSms(phone: string, fullName: string): Promise<WelcomeSmsStatus> {
  const username = process.env.CLICKSEND_USERNAME;
  const apiKey = process.env.CLICKSEND_API_KEY;
  if (!username || !apiKey) return "unavailable";

  const firstName = fullName.trim().split(/\s+/)[0].slice(0, 50);
  const authorization = Buffer.from(`${username}:${apiKey}`, "utf8").toString("base64");

  try {
    const response = await fetch("https://rest.clicksend.com/v3/sms/send", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authorization}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{
          source: "beautycore",
          to: phone,
          body: `Welcome to Andrea's Aesthetic & Wellness, ${firstName}! Your client account has been created.`,
        }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return "failed";
    const result: unknown = await response.json();
    return clickSendAcceptedOneMessage(result) ? "queued" : "failed";
  } catch {
    return "failed";
  }
}
