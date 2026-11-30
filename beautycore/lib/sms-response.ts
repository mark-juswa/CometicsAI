/** HTTP 200 alone does not mean ClickSend queued the individual text. */
export function clickSendAcceptedOneMessage(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  const payload = result as Record<string, unknown>;
  if (payload.response_code !== "SUCCESS") return false;
  const data = payload.data;
  if (!data || typeof data !== "object") return false;
  const details = data as Record<string, unknown>;
  return details.queued_count === 1 && details.blocked_count === 0;
}
