import type { TelegramAdapter } from '../TelegramAdapter.js';
import type { TelegramOriginRuntimeOptions } from './TelegramOriginRuntime.js';
import { conversationWords, sessionDeliveryNotice } from './SessionDeliveryNotice.js';
import { topicNameFor } from '../shared/topicRef.js';

type DeliveryEvent = Parameters<NonNullable<TelegramOriginRuntimeOptions['onSessionDeliveryHeld']>>[0];
type Attention = Pick<TelegramAdapter, 'getAttentionItem' | 'upsertAttentionItem' | 'clearAttentionCondition'>;

/** Does the step. When it fails, the same error goes on and carries the step for the log (deliveryNoticeFailure).
 * Kept in this file: a running server may load it newer than the modules it already holds. */
async function failedWhile<T>(step: string, work: () => Promise<T>): Promise<T> {
  try { return await work(); }
  catch (error) { if (error instanceof Error) Reflect.defineProperty(error, Symbol.for('instar.delivery-notice-step'), { value: step }); throw error; }
}

/** What the entry tells the person. The words stand here and not beside the lines for the conversation, for the reason above. */
type Trouble = 'lost' | 'uncertain' | 'late';
function entryFor(entry: DeliveryEvent, topicId: number | null, timeZone?: string): { trouble: Trouble; title: string; summary: string } {
  const { where, when } = conversationWords(topicNameFor(topicId), entry.firstPreparedAt ?? entry.preparedAt, timeZone);
  if (entry.uncertain || entry.state === 'outcome-unknown') return { trouble: 'uncertain', title: `An answer in ${where} may be missing${when}`,
    summary: "We can't tell whether it arrived, so we didn't send it twice. If something is missing there, just write." };
  if (entry.state === 'known-failed' || entry.state === 'expired' || entry.state === 'suppressed') return { trouble: 'lost', title: `An answer in ${where} was lost${when}`,
    summary: entry.told ? "It didn't arrive. The session that wrote it knows and sends it again if it's still needed."
      : "It didn't arrive. If you still need it, write there again." };
  return { trouble: 'late', title: `An answer in ${where} is late${when}`, summary: "It hasn't arrived yet. We're still trying." };
}
/** Which of the three an entry told of, also in the words used before. */
function troubleOf(summary: string): Trouble {
  return /^(It didn't arrive|A reply did not reach)/.test(summary) ? 'lost' : /^(We can't tell|A reply may have been lost)/.test(summary) ? 'uncertain' : 'late';
}
/** A reply still under way is no news for the person before this. */
const LATE_ENTRY_AFTER_MS = 30 * 60_000;

/** Tell the person of a reply that did not arrive, unless a newer one did: the live line goes to the conversation, the entry to the list. */
export async function reportSessionDelivery(entry: DeliveryEvent, topicId: number | null, deps: {
  telegram: Attention; sendNotice: (topicId: number, text: string, logicalSendId: string) => Promise<Response>;
  newerReplyArrived?: (operationId: string) => Promise<boolean>;
  timeZone?: string;
}): Promise<void> {
  const { telegram } = deps;
  const attentionId = `telegram-origin-held-reply:${entry.operationId}`;
  const known = telegram.getAttentionItem(attentionId);
  const open = !!known && known.status !== 'DONE' && known.status !== 'WONT_DO';
  const close = (why: string) => telegram.clearAttentionCondition({ id: attentionId }, why, { reconcile: true });
  if (entry.state === 'accepted') {
    await failedWhile('clearing the attention item', async () => { if (known) close('Telegram accepted the original reply.'); });
    return;
  }
  // A legacy or unknown callback cannot grant conversational notice rights.
  const liveNotice = entry.source === 'live';
  const { trouble, ...words } = entryFor(entry, topicId, deps.timeZone);
  const young = trouble === 'late' && (liveNotice || Date.now() - (entry.firstPreparedAt ?? entry.preparedAt ?? 0) < LATE_ENTRY_AFTER_MS);
  if (!young) {
    // The scan reads every unresolved reply again for as long as its record is kept. The same finding is not news: recording
    // it again would rewrite the whole attention list, start the item's ageing anew and reopen one that was closed.
    const same = !!known && troubleOf(known.summary) === trouble;
    if (!liveNotice) {
      if (same && !open) return;
      if (deps.newerReplyArrived && await failedWhile('looking for a newer reply', () => deps.newerReplyArrived!(entry.operationId))) {
        if (open) await failedWhile('clearing the attention item', async () => { close('A newer reply arrived in the same conversation.'); });
        return;
      }
      if (same) return;
    }
    await failedWhile('saving the attention item', () => telegram.upsertAttentionItem({ id: attentionId,
      category: 'telegram-origin', priority: 'HIGH', ...words, sourceContext: 'telegram-origin-session-hold',
      contextTopicIds: topicId === null ? undefined : [topicId],
    }, { recordOnly: true }));
  }
  // A historical exception is evidence for the dashboard, not a fresh
  // conversational turn. Never turn a scan/restart into one send per reply.
  if (!liveNotice || topicId === null) return;
  const noticeState = trouble === 'lost' ? 'failed' : trouble === 'late' ? 'delayed' : trouble;
  const { topicText } = sessionDeliveryNotice(entry.state ?? 'held', entry.uncertain);
  const response = await failedWhile('sending the notice', () => deps.sendNotice(topicId, topicText, `reply-delivery-notice:${entry.operationId}:${noticeState}`));
  if (response.status !== 200) await failedWhile(`confirming the notice, HTTP ${response.status}`, async () => { throw new Error(`origin notice not confirmed: HTTP ${response.status}`); });
  if (!young) await failedWhile('clearing the attention item', async () => { close('The conversation itself says that this reply may be missing.'); });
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
