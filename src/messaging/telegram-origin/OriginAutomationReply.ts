import { isQuietReceipt } from '../NotificationSelectivityGate.js';
import type { TelegramOriginService } from './TelegramOriginService.js';
import type { OriginAutomationAuthor } from './OriginAutomationAuthor.js';

/** Internal automation uses the ordinary reply pipeline, with an origin grant
 * bound to this exact request. Metadata supplied over HTTP grants no identity. */
export async function postOriginAutomationReply(input: {
  service?: TelegramOriginService; port: number; authToken: string;
  producerId: string; topicId: number; body: Record<string, unknown>; author?: OriginAutomationAuthor; logicalSendId?: string;
  /** Extra request headers (e.g. `X-Instar-System` for a reviewed system template) and an abort signal. */
  headers?: Record<string, string>; signal?: AbortSignal;
}): Promise<Response> {
  const headers: Record<string, string> = { ...(input.headers ?? {}), 'Content-Type': 'application/json', Authorization: `Bearer ${input.authToken}` };
  if (input.service) {
    input.service.registerAutomationProducer(input.producerId);
    headers['X-Instar-Origin-Automation'] = input.service.issueAutomationReply(input.producerId, input.topicId, input.body, input.author, input.logicalSendId);
  }
  return fetch(`http://localhost:${input.port}/telegram/reply/${input.topicId}`, {
    method: 'POST', headers, body: JSON.stringify(input.body), redirect: 'error', ...(input.signal ? { signal: input.signal } : {}),
  });
}

/** Successful legacy responses can lack a receipt. Keep their previous pacing
 * and distinguish them from a confirmed delivery in the receipt log. */
export async function automationReplyOutcome(response: Response, sender: string, held?: () => boolean) {
  if (!response.ok) return { outcome: 'failed' } as const;
  // A missing response body cannot justify repeating a possibly delivered send.
  const body = await response.json().catch(() => null) as { messageId?: unknown } | null;
  if (isQuietReceipt(body)) {
    // The stopped-run sender already distinguishes these two cases. No other
    // sender can infer the reason from a quiet id alone.
    const reason = !held ? 'other' : held() ? 'owner' : 'budget';
    console.info('[' + sender + '] recorded without delivery (' + reason + ')');
    return { outcome: 'recorded', reason } as const;
  }
  if (typeof body?.messageId === 'number' && Number.isSafeInteger(body.messageId) && body.messageId > 0) {
    return { outcome: 'delivered' } as const;
  }
  console.warn('[' + sender + '] accepted without a delivery receipt');
  return { outcome: 'accepted' } as const;
}
