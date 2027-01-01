/**
 * S2251 — an update nobody asked for rests before it goes out, so the session that wrote it can
 * still replace or withdraw it. Whether an update was asked for is read from facts, never from a
 * mark of the sender, and in doubt a message goes at once.
 */
import { TelegramOriginHoldError } from './types.js';
import type { HeldForwardDetail } from './OriginForwardToHolder.js';
import type { TelegramOriginRecord } from './types.js';

export const DEFAULT_REST_MINUTES = 10;
/** Well below the six-hour deadline of a held message, which a rest must never reach. */
export const MAX_REST_MINUTES = 60;
/** A person who wrote this recently is in the conversation. */
export const PERSON_RECENT_MS = 2 * 3_600_000;
/** The first messages after a person's message belong to their answer. */
export const ANSWER_MESSAGES = 5;
/** How often one update may be replaced and rest again. */
export const MAX_REST_REPLACEMENTS = 2;
export const REST_HISTORY_ROWS = 1000;
/** Enough to see a person's message while an update waits: that look comes every five seconds. */
export const REST_WATCH_ROWS = 50;
export const AUTHOR_ENDED_REASON = 'author ended';

/** One message of the conversation. `agent`: written by a session, not by a job or the server. */
export interface RestRow { fromUser: boolean; agent: boolean; at: number }
export interface RestFacts {
  /** The newest rows, oldest first; `complete` when nothing older exists. Null: it cannot be read. */
  history: (topicId: number, limit?: number) => { rows: ReadonlyArray<RestRow>; complete: boolean } | null;
  /** A person's request from this conversation is still open. Null: it cannot be read. */
  openRequest: (topicId: number) => boolean | null;
}
export interface RestSource extends RestFacts { minutes: () => number }

export interface OriginRest { until: number; topicId: number; text: string; silent?: boolean; formatMode?: string;
  kindMetadata?: Record<string, unknown>; /** How often this update was replaced while it rested. */ replacements: number; replaces?: string }

/** `messageOrigin.restUnasked.minutes`: whole minutes, 0 = off. Anything else reads as the default. */
export function restMinutes(origin: unknown): number {
  const raw = (origin as { restUnasked?: { minutes?: unknown } } | null | undefined)?.restUnasked?.minutes;
  return Number.isSafeInteger(raw) && Number(raw) >= 0 && Number(raw) <= MAX_REST_MINUTES ? Number(raw) : DEFAULT_REST_MINUTES;
}

export type AtOnceReason = 'off' | 'person-recent' | 'answer' | 'request-open' | 'asks' | 'not-a-first-send' | 'critical' | 'unreadable' | 'replaced-twice';
/** Why this message goes at once, or null when nobody asked for it. Any one reason is enough. */
export function goesAtOnce(facts: RestSource, input: { topicId: number; now: number; asks: boolean; notAFirstSend: boolean; critical: boolean; replacements: number }): AtOnceReason | null {
  if (!(facts.minutes() > 0)) return 'off';
  if (input.critical) return 'critical';
  if (input.asks) return 'asks';
  if (input.notAFirstSend) return 'not-a-first-send';
  if (input.replacements > MAX_REST_REPLACEMENTS) return 'replaced-twice';
  try {
    const history = facts.history(input.topicId);
    if (!history) return 'unreadable';
    const rows = history.rows;
    const last = rows.map(row => row.fromUser).lastIndexOf(true);
    const agentSince = rows.slice(last + 1).filter(row => row.agent).length;
    if (last >= 0) {
      if (!Number.isFinite(rows[last].at)) return 'unreadable';
      if (input.now - rows[last].at < PERSON_RECENT_MS) return 'person-recent';
      if (agentSince < ANSWER_MESSAGES) return 'answer';
    } else if (!history.complete) {
      // No person in the part that was read: enough only when that part settles both questions.
      if (!(input.now - (rows[0]?.at ?? NaN) >= PERSON_RECENT_MS) || agentSince < ANSWER_MESSAGES) return 'unreadable';
    }
    const open = facts.openRequest(input.topicId);
    return open === null ? 'unreadable' : open ? 'request-open' : null;
  } catch { return 'unreadable'; }
}

/** What the held row keeps, in the form both sending passes already read. `resting`: no machine was asked to send it yet. */
export function restingDetail(record: TelegramOriginRecord, chatId: string, rest: OriginRest, machineId: string | null, now: number): HeldForwardDetail {
  return { kind: 'forward-to-holder', lastAttempt: 'resting', machineId, topicId: rest.topicId, chatId, text: rest.text,
    authoredProducerKind: record.producerKind, authoredPreparedAt: record.createdAt,
    ...(rest.silent === undefined ? {} : { silent: rest.silent }), ...(rest.formatMode === undefined ? {} : { formatMode: rest.formatMode }),
    ...(rest.kindMetadata === undefined ? {} : { kindMetadata: rest.kindMetadata }), reason: 'resting', at: now, noticeDelivered: false,
    ladder: { attempts: 0, nextAt: rest.until }, restUntil: rest.until, restReplacements: rest.replacements, ...(rest.replaces ? { replaces: rest.replaces } : {}) };
}

export function restUntil(detail: unknown): number | null {
  const value = (detail as { restUntil?: unknown } | null | undefined)?.restUntil;
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

/** The row waits for its planned time: neither stuck nor late. */
export function isResting(row: { holdDetail?: unknown }, now: number): boolean {
  return (restUntil(row.holdDetail) ?? 0) > now;
}

/** One line for the author when a person writes while an update waits. */
export function personWroteLine(input: { operationId: string; until: number; topicId: number; text: string }): string {
  return `A person wrote in this conversation while your update \`${input.operationId}\` waits (it goes out by itself at ${clock(input.until)}). ` +
    `Replace it (\`telegram-reply.sh --replace ${input.operationId} ${input.topicId}\`; it then goes at once), withdraw it (\`telegram-reply.sh --withdraw ${input.operationId}\`) or leave it. ` +
    `If your answer already contains this update, withdraw it. Its text: "${input.text.replace(/\s+/g, ' ').trim()}"`;
}
export function clock(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** A replacement or withdrawal came too late: the update is on its way or gone. Nothing was changed or sent. */
export class RestingClosedError extends TelegramOriginHoldError {
  constructor(operationId: string) { super('resting-closed', operationId, 'held'); this.name = 'RestingClosedError'; }
}
