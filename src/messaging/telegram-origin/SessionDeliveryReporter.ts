import type { TelegramAdapter } from '../TelegramAdapter.js';
import type { TelegramOriginRuntimeOptions } from './TelegramOriginRuntime.js';
import { sessionDeliveryNotice } from './SessionDeliveryNotice.js';
import { topicRef } from '../shared/topicRef.js';

type DeliveryEvent = Parameters<NonNullable<TelegramOriginRuntimeOptions['onSessionDeliveryHeld']>>[0];
type Attention = Pick<TelegramAdapter, 'getAttentionItem' | 'upsertAttentionItem' | 'clearAttentionCondition'>;

/** Does the step. When it fails, the same error goes on and carries the step for the log (deliveryNoticeFailure).
 * Kept in this file: a running server may load it newer than the modules it already holds. */
async function failedWhile<T>(step: string, work: () => Promise<T>): Promise<T> {
  try { return await work(); }
  catch (error) { if (error instanceof Error) Reflect.defineProperty(error, Symbol.for('instar.delivery-notice-step'), { value: step }); throw error; }
}

/** Reconcile durable reply-delivery evidence; live failures retain the notice path. */
export async function reportSessionDelivery(entry: DeliveryEvent, topicId: number | null, deps: {
  telegram: Attention; sendNotice: (topicId: number, text: string, logicalSendId: string) => Promise<Response>;
}): Promise<void> {
  const { telegram } = deps;
  const attentionId = `telegram-origin-held-reply:${entry.operationId}`;
  if (entry.state === 'accepted') {
    await failedWhile('clearing the attention item', async () => {
      if (telegram.getAttentionItem(attentionId)) telegram.clearAttentionCondition({ id: attentionId }, 'Telegram accepted the original reply.', { reconcile: true });
    });
    return;
  }
  // A legacy or unknown callback cannot grant conversational notice rights.
  const liveNotice = entry.source === 'live';
  const copy = sessionDeliveryNotice(entry.state ?? 'held', entry.uncertain);
  const stateText = `delivery state ${entry.state ?? 'held'}.`;
  // The scan reads every unresolved reply again for as long as its record is kept. The same finding is not news: recording
  // it again would rewrite the whole attention list, start the item's ageing anew and reopen one that was closed.
  const known = liveNotice ? undefined : telegram.getAttentionItem(attentionId);
  if (known?.summary === copy.summary && known.description?.endsWith(stateText)) return;
  await failedWhile('saving the attention item', () => telegram.upsertAttentionItem({ id: attentionId,
    category: 'telegram-origin', priority: 'HIGH', title: 'A reply needs delivery attention',
    sourceContext: 'telegram-origin-session-hold', summary: copy.summary,
    description: `Original reply to ${topicRef(topicId)}; ${stateText}`,
    contextTopicIds: topicId === null ? undefined : [topicId],
  }, liveNotice ? undefined : { recordOnly: true }));
  // A historical exception is evidence for the dashboard, not a fresh
  // conversational turn. Never turn a scan/restart into one send per reply.
  if (!liveNotice || topicId === null) return;
  const noticeState = entry.uncertain || entry.state === 'outcome-unknown' ? 'uncertain'
      : entry.state === 'expired' || entry.state === 'known-failed' ? 'failed' : 'delayed';
  const response = await failedWhile('sending the notice', () => deps.sendNotice(topicId, copy.topicText, `reply-delivery-notice:${entry.operationId}:${noticeState}`));
  if (response.status !== 200) await failedWhile(`confirming the notice, HTTP ${response.status}`, async () => { throw new Error(`origin notice not confirmed: HTTP ${response.status}`); });
}

/** A receipt confirms the original reply, independently of notice delivery. */
export function recordRecoveredSessionDelivery(
  entry: Parameters<NonNullable<TelegramOriginRuntimeOptions['onRecoveredMessage']>>[0],
  telegram: Pick<TelegramAdapter, 'logRecoveredOriginMessage' | 'clearAttentionCondition'>,
): void {
  telegram.logRecoveredOriginMessage(entry);
  telegram.clearAttentionCondition({ id: `telegram-origin-held-reply:${entry.operationId}` },
    `Telegram accepted recovered message ${entry.messageId}.`, { reconcile: true });
}
