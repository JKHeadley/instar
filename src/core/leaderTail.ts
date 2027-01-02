/**
 * leaderTail: the rows of the live tail, and the one question a new leader asks of them.
 *
 * The leader sends every machine the newest rows of each conversation (LiveTailSource). When it dies after
 * fetching a person's message and before the answer, that copy is the only place the message still is:
 * Telegram has handed it out, and the leader's own ledger went down with it.
 */
import { isExactStopMessage } from './MessageSentinel.js';
import { ownerChangedSince, type ForwardedHistoryMessage } from './ForwardedTopicContext.js';
import { formatLocalTimestamp } from '../utils/localTime.js';
import type { MessageProcessingLedger } from '../messaging/MessageProcessingLedger.js';

export interface TailEntry {
  messageId: number;
  text: string;
  fromUser: boolean;
  timestamp: string;
  albumId?: string;
  senderName?: string;
  senderUsername?: string;
  telegramUserId?: number;
  provenance?: string;
  via?: string;
  rowOrigin?: string;
  authorship?: string;
}

/** Starts a row. A text keeps its own line breaks, and a cut or redacted row never spoils the next one. */
const ROW = '\u001e';
/** Older than this, a new leader leaves the message to its sender. */
export const MAX_TAIL_AGE_MS = 60 * 60_000;

export function formatTailRow({ text, ...e }: TailEntry): string {
  const head = {
    messageId: e.messageId, fromUser: e.fromUser, timestamp: e.timestamp, provenance: e.provenance,
    albumId: e.albumId, senderName: e.senderName, senderUsername: e.senderUsername, telegramUserId: e.telegramUserId,
    via: e.via, rowOrigin: e.rowOrigin, authorship: e.authorship,
  };
  return `${ROW}${JSON.stringify(head)}\n${String(text ?? '').replaceAll(ROW, ' ')}\n`;
}

/** Rows of a tail, as sent. What stands before the first row start (a cut row, an older sender's lines) is left out. */
export function readTailRows(content: string): TailEntry[] {
  return content.split(ROW).slice(1).flatMap(part => {
    const end = part.indexOf('\n');
    try {
      const head = JSON.parse(part.slice(0, end)) as TailEntry;
      return Number.isNaN(Date.parse(head.timestamp)) ? [] : [{ ...head, text: part.slice(end + 1).replace(/\n$/, '') }];
    } catch { return []; /* @silent-fallback-ok: a cut or redacted head is no row; the rows after it still count */ }
  });
}

const carriedOutByServer = (text: string) => text.trimStart().startsWith('/') || isExactStopMessage(text);

/** A person's row, wherever they typed it: never an agent's or a job's. */
export const fromPerson = (r: TailEntry) =>
  r.fromUser && !r.rowOrigin && r.provenance !== 'automation' && !/^(agent|rejected)/.test(r.authorship ?? '');

/** When something last answered this conversation. A stop ends what came before it, like an answer: the work the person stopped must not start again. */
const answeredAt = (rows: TailEntry[]) => Math.max(-Infinity, ...rows
  .filter(r => (r.fromUser ? isExactStopMessage(r.text) : r.provenance !== 'automation')).map(r => Date.parse(r.timestamp)));

/**
 * What a person wrote since the last answer, as one text, if nothing answered it: the newest message, and those of
 * the same person before it. Never an agent's or a job's row, and never a command or a stop word: the server carries
 * those out itself, and its receipt is no answer here. A message typed in the app is left out: a repeat cannot carry
 * its sender's device and role.
 */
export function unansweredFromPerson(rows: TailEntry[], nowMs: number): { newest: TailEntry; text: string } | null {
  const at = (r: TailEntry) => Date.parse(r.timestamp);
  const answered = answeredAt(rows);
  const open = [...new Map(rows.map(r => [`${r.messageId} ${r.timestamp}`, r])).values()] // a leader that was restarted sent its rows again
    .filter(r => fromPerson(r) && r.text && !carriedOutByServer(r.text) && !r.via && at(r) > answered)
    .sort((a, b) => at(a) - at(b));
  const newest = open.at(-1);
  if (!newest || nowMs - at(newest) > MAX_TAIL_AGE_MS) return null;
  const same = open.filter(r => r.telegramUserId === newest.telegramUserId);
  const recent = same.filter(r => nowMs - at(r) <= MAX_TAIL_AGE_MS);
  const lines = recent.length > 1 ? recent.map(r => `[${formatLocalTimestamp(r.timestamp)}] ${r.text}`) : [newest.text];
  if (recent.length < same.length) lines.push('(Earlier messages may be missing.)');
  return { newest, text: lines.join('\n') };
}

/** A person's message in one conversation, and whether it still has no answer. */
export interface PersonMessage {
  sessionKey: string;
  at: number;
  waiting: boolean;
  /** The last answer (or stop) this reading knows of: what was written before it waits no longer, whoever still lists it. */
  answeredAt?: number;
}

/** The newest message of a person in the copy the last leader sent. None: nothing to say about that conversation. */
export function personMessageInTail(sessionKey: string, rows: TailEntry[], nowMs: number): PersonMessage[] {
  const times = rows.filter(fromPerson).map(r => Date.parse(r.timestamp));
  // Typed in the app: it cannot be given in again from here, but that person waits like any other.
  const anyWay = rows.map(r => ({ ...r, via: undefined }));
  const at = Math.max(-Infinity, ...times), answered = answeredAt(rows);
  // The person's own message may have left the copy already: the answer still says that an older one waits no longer.
  if (!times.length && !Number.isFinite(answered)) return [];
  // Too old to be given in again is not too old to be waiting: whoever waits longest must not fall back.
  const waiting = nowMs - at <= 24 * 60 * 60_000 && unansweredFromPerson(anyWay, Math.min(...times)) !== null;
  return [{ sessionKey, at, waiting, ...(Number.isFinite(answered) ? { answeredAt: answered } : {}) }];
}

export const tailAsHistory = (rows: TailEntry[]): ForwardedHistoryMessage[] =>
  rows.map(r => ({ text: r.text, fromUser: r.fromUser, timestamp: r.timestamp, provenance: r.provenance }) as ForwardedHistoryMessage);

/**
 * Before each recovery pass of a leader: what the last leader fetched and left unanswered, in conversations that
 * went to another machine since, goes into this leader's ledger, once. The recovery pass does the rest: it looks
 * for an answer, gives the message in marked as a repeat, and does so one time.
 */
export function takeOverUnanswered(d: {
  ledger: Pick<MessageProcessingLedger, 'adoptUnanswered'>;
  topics: string[];
  rowsOf: (topic: string) => TailEntry[];
  placements: (topic: string) => { truncated?: boolean; entries: Parameters<typeof ownerChangedSince>[0] };
  log: (topic: string, what: string) => void;
  nowMs?: number;
}): void {
  for (const topic of d.topics) try {
    const left = unansweredFromPerson(d.rowsOf(topic), d.nowMs ?? Date.now());
    if (!left) continue;
    const moves = d.placements(topic);
    const { newest, text } = left;
    if (moves.truncated || !ownerChangedSince(moves.entries, newest.timestamp)) continue;
    const sender = { userId: newest.telegramUserId, firstName: newest.senderName, username: newest.senderUsername };
    if (d.ledger.adoptUnanswered({ messageId: newest.messageId, topic, input: text, newestText: newest.text, receivedAt: newest.timestamp, sender })) d.log(topic, `the last leader left message ${newest.messageId} unanswered; taken over`);
  } catch (err) {
    // One conversation that cannot be read must not end the pass: the recovery of all others stands behind it.
    d.log(topic, `could not look for a message the last leader left (${err instanceof Error ? err.message : String(err)})`);
  }
}
