/**
 * Which message does a Telegram message answer, and what did that one say?
 *
 * The row of every incoming message already names the message it answers. So both rows are read from the
 * history at the moment the session text is built: a waiting queue or a restart carries nothing extra and
 * cannot lose the quote. Only a machine that does not hold the conversation gets the quote with the forward,
 * read when it is sent.
 */
import type { TopicMessage } from '../memory/TopicMemory.js';
import { transcriptForDelivery } from './AppConversationService.js';
import { QUOTED_MESSAGE_MAX_CHARS, type QuotedMessage } from './quotedReply.js';

export interface AnsweredHistory { getMessageByNumber(topicId: number, messageId: number): TopicMessage | null }

/** What the live receiving path knows about the answer beyond the history. */
export interface AnsweredNow {
  replyToMessageId?: unknown;
  /** Telegram's own copy of the agent's message, used only when the history does not hold that number. */
  replyToText?: unknown;
  /** The inbound id as routed; a message given in again after a restart has no other. */
  inboundId?: unknown;
  /** What the forwarding machine read, for a machine whose own history does not hold it. */
  carried?: unknown;
}

const positive = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);

/** Telegram's number of a routed message: `77`, `tg-77`, or the restart form `replay-telegram:<topic>:77`. */
export function telegramMessageNumber(topicId: number, id: unknown): number | null {
  if (typeof id === 'number') return positive(id);
  if (typeof id !== 'string') return null;
  const restart = `replay-telegram:${topicId}:`;
  const digits = id.startsWith(restart) ? id.slice(restart.length) : id.replace(/^tg-/, '');
  return /^[1-9]\d*$/.test(digits) ? positive(Number(digits)) : null;
}

/** The quote as another machine of the agent sends it, or null for anything that does not have its shape. */
export function parseCarriedQuote(raw: unknown): QuotedMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const { messageId, author, text } = raw as Record<string, unknown>;
  const name = author && typeof author === 'object' ? (author as { name?: unknown }).name : null;
  if (typeof messageId !== 'string' || !/^[1-9]\d{0,15}$/.test(messageId) || (text !== null && typeof text !== 'string')) return null;
  if (author !== 'agent' && author !== 'person' && typeof name !== 'string') return null;
  return { messageId, author: typeof name === 'string' ? { name } : author as 'agent' | 'person', text: text === null ? null : transcriptForDelivery(text.slice(0, 4 * QUOTED_MESSAGE_MAX_CHARS)) };
}

/** The part of a quote a forward needs: one line, and one character over the limit so the reader still marks it as cut. */
export function quoteForForward(q: QuotedMessage | null): QuotedMessage | null {
  return q?.text ? { ...q, text: Array.from(q.text.replace(/\s+/g, ' ').trim()).slice(0, QUOTED_MESSAGE_MAX_CHARS + 1).join('') } : q;
}

/** Null = an ordinary message. A message that answers one we do not hold says so and guesses nothing. */
export function quotedTelegramMessage(
  history: AnsweredHistory | null | undefined,
  topicId: number,
  messageId: number | string | null | undefined,
  now: AnsweredNow = {},
): QuotedMessage | null {
  const read = (n: number | null): TopicMessage | null => {
    try { return n === null ? null : history?.getMessageByNumber(topicId, n) ?? null; } catch { return null; } // @silent-fallback-ok — an unreadable history reads "not available"; the person's own words still arrive
  };
  const own = read(telegramMessageNumber(topicId, messageId) ?? telegramMessageNumber(topicId, now.inboundId));
  // Telegram marks a plain message in a topic as a reply to the message that made the topic: that one is no answer.
  const live = positive(now.replyToMessageId);
  const answered = (live === topicId ? null : live) ?? (own?.fromUser ? positive(own.replyToMessageId) : null);
  const carried = parseCarriedQuote(now.carried);
  if (answered === null) return carried;
  const row = read(answered);
  if (row) {
    const same = row.telegramUserId !== undefined && row.telegramUserId === own?.telegramUserId;
    return {
      messageId: String(answered),
      author: !row.fromUser ? 'agent' : same ? 'person' : { name: row.senderName ?? '' },
      text: transcriptForDelivery(row.text),
    };
  }
  if (carried?.text) return carried;
  // One answer sent in several parts keeps only one number here; Telegram names the part that was answered.
  const copy = typeof now.replyToText === 'string' && now.replyToText ? now.replyToText : null;
  return { messageId: String(answered), author: 'agent', text: copy };
}
