import type { OutboundContentDedup } from '../OutboundContentDedup.js';
import type { OriginSendPolicyAuthority } from './OriginSendPolicy.js';
import type { TelegramOriginRecord } from './types.js';

/** A pairing question: its sentence is the same for every invitation, only its buttons tell two apart. */
export const PAIRING_QUESTION_SOURCE = 'agent-pairing-question';
/** The answer to a stop that another machine carries out. */
export const STOP_ANSWER_SOURCE = 'src/server/conversationStopWiring.ts';

/** Shares the reply route's configured authority. Its configured forum keeps
 * the existing numeric topic keys; other browser destinations are namespaced. */
export function originContentDedup(dedup: OutboundContentDedup, configuredChatId: string | undefined): Pick<OriginSendPolicyAuthority, 'reserveContent' | 'completeContent' | 'releaseContent'> {
  const destinationOf = (record: TelegramOriginRecord): number | string =>
    record.destination.messageId === null ? key(record) : JSON.stringify([key(record), 'edit', record.destination.messageId]);
  const key = (record: TelegramOriginRecord): number | string => {
    const d = record.destination;
    const chatId = d.chatId?.startsWith('channel:') ? `-100${d.chatId.slice(8)}` : d.chatId?.startsWith('chat:') ? `-${d.chatId.slice(5)}` : d.chatId;
    if (configuredChatId && chatId === configuredChatId && (d.topicId === null || /^[0-9]+$/.test(d.topicId)) && Number.isSafeInteger(Number(d.topicId ?? 0))) return Number(d.topicId ?? 0);
    return JSON.stringify(['telegram-origin', d.accountId, d.chatId, d.topicId, d.messageId]);
  };
  // The record's digest covers the sealed message with its buttons.
  const compared = (record: TelegramOriginRecord, text: string): string => {
    const from = record.notification;
    if (from?.sourceContext === PAIRING_QUESTION_SOURCE) return `${text}\n${record.contentDigest}`;
    // Such an answer repeats itself only for the same message: a second stop gets its own answer.
    return from?.category === 'owner-decision' && from.sourceContext === STOP_ANSWER_SOURCE && from.inboundMessageId
      ? `${text}\n${from.inboundMessageId}` : text;
  };
  return {
    reserveContent: async (record, input, deadlineAt, ownerToken) => {
      // Editing an existing message is a distinct user action, not a duplicate
      // new message. Include the target identity for edits and other namespaces.
      const destination = destinationOf(record);
      // native-conversation-base §3a item 2 — a replacement looks back to the
      // original's first draft, so the whole life of the reply is covered.
      const since = Number.isSafeInteger(record.firstPreparedAt) && record.firstPreparedAt! > 0 && record.firstPreparedAt! <= record.createdAt
        ? record.firstPreparedAt! : record.createdAt;
      const result = dedup.reserveOrigin(destination, compared(record, input.text), record.operationId, ownerToken, deadlineAt, since);
      if (result === 'reserved') return { ok: true };
      // Another send of this text is still in flight: nothing is delivered yet,
      // so this operation stays queued for the outbox's own retry.
      if (result === 'pending') return { ok: false, status: 409, reason: 'content-reservation-pending',
        body: { error: 'telegram-origin-held', reason: 'content-reservation-pending', outcome: 'held', originId: record.originId } };
      if (result === 'duplicate') return { ok: false, status: 200, reason: 'duplicate-content',
        body: { ok: true, suppressedDuplicate: true, originId: record.originId } };
      return { ok: false, status: 409, reason: 'content-dedup-unavailable', body: { error: 'content-dedup-unavailable', retryable: false } };
    },
    completeContent: async (record, input) => {
      dedup.completeOrigin(destinationOf(record), compared(record, input.text), record.operationId);
    },
    releaseContent: async (record, input, ownerToken) => {
      dedup.releaseOrigin(destinationOf(record), compared(record, input.text), record.operationId, ownerToken);
    },
  };
}
