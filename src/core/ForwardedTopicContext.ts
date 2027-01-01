/**
 * ForwardedTopicContext — build the prior-conversation context block for a session
 * that has just been MOVED to this machine by the multi-machine session pool (§L4).
 *
 * Why this exists (bug #2): when a topic is moved to a standby, the standby spawns the
 * session locally but its OWN message ledger for that topic is EMPTY (it never polled
 * the topic) and its TopicMemory has no rows — so `spawnSessionForTopic` builds an
 * empty context and the moved conversation starts with amnesia. The router (which DID
 * hold the conversation) is the source of truth; the receiver fetches the recent
 * history from it and formats it here into the same "Thread History" block the
 * single-machine JSONL path produces, so the moved session continues the conversation
 * instead of starting blank.
 *
 * Pure + caller-agnostic so it is unit-testable without a live two-machine setup.
 */

import { formatLocalTimestamp } from '../utils/localTime.js';
import { topicMessagePrecedes } from './topicMessageOrder.js';
import { rowIsFromMachine } from './rebalanceProof.js';
import { historySenderLabel } from '../messaging/shared/signedInbound.js';

/** A longer message is cut here. */
export const FORWARDED_HISTORY_MESSAGE_CHARS = 2000;

/** One historical message, matching TelegramAdapter.getTopicHistory()'s shape. */
export interface ForwardedHistoryMessage {
  fromUser: boolean;
  text?: string;
  senderName?: string;
  timestamp?: string | number;
  /** Read-time ASP authorship from the previous machine's history read. */
  authorship?: string;
  authorshipAgentId?: string | null;
  messageId?: number;
  /** Who wrote an outbound row: 'automation' is a notice, not an answer. */
  provenance?: string;
}

/**
 * Format fetched router-side history into a Thread History context block, or '' when
 * there is nothing to inject. Mirrors the single-machine JSONL formatting in
 * spawnSessionForTopic so a moved session reads identically to a local one.
 */
export function formatForwardedTopicContext(
  messages: ForwardedHistoryMessage[] | null | undefined,
  topicName?: string,
): string {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  const lines: string[] = [];
  lines.push(`--- Thread History (last ${messages.length} messages, relayed from the previous machine) ---`);
  lines.push(`IMPORTANT: Read this history carefully before taking any action.`);
  lines.push(`Your task is to continue THIS conversation, not start something new.`);
  lines.push('This is a recent pool history excerpt. Earlier replies or messages on an unavailable machine may be missing. Check before saying an earlier message went unanswered.');
  if (topicName) lines.push(`Topic: ${topicName}`);
  lines.push('');
  for (const m of messages) {
    const sender = historySenderLabel(m);
    // Local time + tz label — unlabeled UTC here caused the 2026-06-05
    // "9:23pm" incoherency (see src/utils/localTime.ts).
    const ts = formatLocalTimestamp(m.timestamp);
    const text = (m.text || '').slice(0, FORWARDED_HISTORY_MESSAGE_CHARS);
    lines.push(`[${ts}] ${sender}: ${text}`);
  }
  lines.push('');
  lines.push('--- End Thread History ---');
  return lines.join('\n');
}

/** Evidence about an inbound from a merged pool history read, by the time the ledger received it.
 * Its key cannot be looked up: it holds Telegram's update number, a history row the message number. */
export function replyEvidenceForInbound(
  messages: ForwardedHistoryMessage[],
  receivedAt: string,
  failedPeerRead: boolean,
): 'answered' | 'unanswered' | 'unknown' {
  const received = Date.parse(receivedAt);
  const at = (m: ForwardedHistoryMessage) => Date.parse(String(m.timestamp));
  if (messages.some(m => !m.fromUser && m.provenance !== 'automation' && at(m) >= received)) return 'answered';
  // "Unanswered" needs a read that reaches back to the message.
  return !failedPeerRead && messages.some(m => at(m) <= received) ? 'unanswered' : 'unknown';
}

/**
 * Did a session on `owner` answer after the person's last message? An answer must follow every question,
 * including app messages whose numbers have no time order. Only an answer whose recorded author is a session on that machine counts; a mere receipt or a notice does not. Whatever
 * is not known is no answer.
 */
export function ownerAnsweredLastMessage(
  messages: Array<ForwardedHistoryMessage & { machine?: string; origin?: { recorded?: unknown; kind?: string; machine?: { value?: string | null; status?: string } } }>,
  owner: { machineId: string; name: string | null },
  isReceipt: (text: string | undefined) => boolean,
): boolean {
  if (!owner.name || !messages.some(m => m.fromUser)) return false;
  const at = (m: ForwardedHistoryMessage) => typeof m.timestamp === 'number' ? m.timestamp : Date.parse(m.timestamp ?? '');
  return messages.some((m, i) => !m.fromUser && m.provenance === 'agent' && !isReceipt(m.text)
    && messages.every((q, j) => !q.fromUser || (Number.isFinite(q.messageId) && Number.isFinite(m.messageId)
      && topicMessagePrecedes(q.messageId!, m.messageId!, at(q), at(m), () => j < i)))
    && m.origin?.recorded === true && m.origin.kind === 'session' && m.origin.machine?.status === 'observed'
    && rowIsFromMachine(m, owner.machineId, owner.name));
}

export const INCOMPLETE_TOPIC_HISTORY_WARNING =
  'WARNING: This topic previously lived on another machine. Its conversation history may be incomplete. Check the pool topic history before claiming a message was unanswered or repeating work.';

/** Positive owner-read proof for replay. A reply is only a hold signal. */
export function crossMachineReplyEvidence(
  messages: ForwardedHistoryMessage[],
  receivedAt: string,
  priorOwners: string[],
  queriedOwners: string[],
  failedOwners: string[],
  completeResponse: boolean,
  ownerChanged = false,
): 'answered' | 'unanswered' | 'unknown' {
  // After a change of owner nobody else gives the message in again, so an earlier owner that cannot be asked does not hold it.
  const complete = completeResponse && (ownerChanged
    || priorOwners.every(owner => queriedOwners.includes(owner) && !failedOwners.includes(owner)));
  return replyEvidenceForInbound(messages, receivedAt, !complete);
}

/** Did the conversation go to another machine after `since`? Placement rows in any order; an announced move is not one yet. */
export function ownerChangedSince(placements: Array<{ ts: string; data: { owner?: unknown; status?: unknown } }>, since: string): boolean {
  const rows = placements.filter(p => typeof p.data.owner === 'string' && p.data.status !== 'transferring')
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const later = rows.filter(p => Date.parse(p.ts) > Date.parse(since));
  const before = rows.length > later.length ? rows[rows.length - later.length - 1] : later[0];
  return later.some(p => p.data.owner !== before!.data.owner);
}
