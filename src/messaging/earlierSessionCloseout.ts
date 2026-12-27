/**
 * Report a queued Codex message that was closed, not typed, because it was
 * queued for an earlier session under the same name (CMT-2795).
 *
 * The prepared drain writes two lines to the close log for every row it
 * closes: an `intent` line before the ledger transition and a `closed` line
 * after it. Only a confirmed close (both lines, and the row really
 * `dispatch-failed`) is reported to its sender, so a row that failed for
 * another reason (a gone pane) is never described as closed for an earlier
 * session.
 *
 * The sender is told one of two ways:
 * - an agent message whose envelope is verifiably the one queued for that
 *   session ("queued for session <incarnation>" in its transitions) is marked
 *   failed with the reason; `failed` is terminal for every retry lane, so
 *   nothing is retyped;
 * - any other row goes to the inbound-loss notice router, grouped per
 *   conversation (the caller sends; this module records what was sent).
 *
 * Both are repeated at boot from the log, idempotently.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { MessageEnvelope } from './types.js';
import type { InboundDeliveryStore } from '../core/InboundDeliveryStore.js';

export interface EarlierSessionCloseout {
  conversationId: string;
  deliveryId: string;
  incarnation: string;
  /** The agent message id carried in the typed text, when the row was an agent message. */
  messageId: string | null;
  /** An agent message closed at switch-off: when it cannot be attributed, no person is told about it. */
  agentOnly?: boolean;
}

/** The agent message id in text formatted by MessageFormatter ("Message ID: <uuid>"). */
export function agentMessageIdIn(text: string | null | undefined): string | null {
  const match = /^Message ID: ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*$/im.exec(text ?? '');
  return match ? match[1] : null;
}

export interface CloseoutStore {
  get(messageId: string): Promise<MessageEnvelope | null>;
  updateEnvelope(envelope: MessageEnvelope): Promise<void>;
  /** Tells the sender of a letter that was just marked failed here. */
  tellSender?(envelope: MessageEnvelope, reason: string): void;
}

const closeReason = (incarnation: string): string =>
  `closed, never typed: it was queued for an earlier session of ${incarnation}, which has been replaced; resend it if it is still needed`;

/**
 * True when a transition reason records that the message was queued (not typed) for exactly this
 * session. Both writers count: MessageRouter ("queued for session X: ...") and the retry lane
 * ("Retry attempt N: queued for session X, not typed yet"). The name must end at a delimiter, so
 * session "echo-a" never matches a reason for "echo-ab".
 */
export function queuedForSession(reason: unknown, incarnation: string): boolean {
  if (typeof reason !== 'string' || !incarnation) return false;
  const name = incarnation.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|: )queued for session ${name}(?=[ ,:]|$)`).test(reason);
}

/**
 * What a close means for the agent message it names:
 * - `recorded`: the envelope was the one queued for that session, and is now failed with the reason;
 * - `already`: it was recorded before (idempotent repeat);
 * - `not-ours`: no envelope, or one that was not queued-not-typed for that session (a quoted id in
 *   someone's text, a message already read or typed): the caller tells the conversation instead.
 */
export async function attributeEarlierSessionCloseout(
  store: CloseoutStore, closed: EarlierSessionCloseout, now = new Date(),
): Promise<'recorded' | 'already' | 'not-ours'> {
  if (!closed.messageId) return 'not-ours';
  const envelope = await store.get(closed.messageId);
  if (!envelope) return 'not-ours';
  const reason = closeReason(closed.incarnation);
  if (envelope.delivery.phase === 'failed' && envelope.delivery.failureReason === reason) return 'already';
  const queuedHere = envelope.delivery.transitions.some((t) => queuedForSession(t.reason, closed.incarnation));
  if (envelope.delivery.phase !== 'delivered' || !queuedHere) return 'not-ours';
  envelope.delivery = {
    ...envelope.delivery,
    phase: 'failed',
    failureReason: reason,
    noticePending: true, // in the same write, so a server that stops here still tells the sender at its next start
    transitions: [...envelope.delivery.transitions, { from: 'delivered', to: 'failed', at: now.toISOString(), reason }],
  };
  await store.updateEnvelope(envelope);
  store.tellSender?.(envelope, reason);
  return 'recorded';
}

/** Back-compatible boolean form: true when this call changed the envelope. */
export async function recordEarlierSessionCloseout(store: CloseoutStore, closed: EarlierSessionCloseout, now = new Date()): Promise<boolean> {
  return (await attributeEarlierSessionCloseout(store, closed, now)) === 'recorded';
}

/** The audit log the prepared drain appends to per closed row (under `<stateDir>/logs`). */
export const EARLIER_SESSION_CLOSEOUT_LOG = 'stale-prepared-closeout.jsonl';
/** Rows whose conversation notice was sent (one deliveryId per line), so a restart resumes only the rest. */
export const EARLIER_SESSION_NOTIFIED_LOG = 'stale-prepared-closeout-notified.jsonl';

/** A message queued in the last minutes before a (re)start is current and still typed; an older one is closed. */
export const EARLIER_SESSION_ROW_GRACE_MS = 15 * 60 * 1000;

type RowState = (conversationId: string, deliveryId: string) => string | null;

export interface CloseLogScan {
  /** Closes with an intent line, a closed line and a row that is really dispatch-failed. */
  confirmed: EarlierSessionCloseout[];
  /** Intent written, row dispatch-failed, but no closed line: the cause cannot be attributed. */
  unattributed: EarlierSessionCloseout[];
}

/** Read the close log: confirmed closes, and closes whose cause cannot be proved (reported, never guessed). */
export function scanCloseLog(stateDir: string, rowState: RowState): CloseLogScan {
  let text = '';
  try { text = fs.readFileSync(path.join(stateDir, 'logs', EARLIER_SESSION_CLOSEOUT_LOG), 'utf8'); }
  catch { return { confirmed: [], unattributed: [] }; /* @silent-fallback-ok: no log means nothing was ever closed */ }
  const intents = new Map<string, EarlierSessionCloseout>();
  const closedIds = new Set<string>();
  const typedIds = new Set<string>();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let row: Partial<EarlierSessionCloseout> & { source?: string; phase?: string };
    try { row = JSON.parse(line); } catch { continue; }
    if (row.source !== 'prepared-drain' || typeof row.deliveryId !== 'string' || typeof row.conversationId !== 'string') continue;
    if (row.phase === 'closed') { closedIds.add(row.deliveryId); continue; }
    if (row.phase === 'typed') { typedIds.add(row.deliveryId); continue; }
    if (!intents.has(row.deliveryId)) {
      intents.set(row.deliveryId, { conversationId: row.conversationId, deliveryId: row.deliveryId,
        incarnation: String(row.incarnation ?? ''), messageId: typeof row.messageId === 'string' ? row.messageId : null,
        ...(row.agentOnly === true ? { agentOnly: true } : {}) });
    }
  }
  const scan: CloseLogScan = { confirmed: [], unattributed: [] };
  for (const row of intents.values()) {
    if (typedIds.has(row.deliveryId)) continue;
    if (rowState(row.conversationId, row.deliveryId) !== 'dispatch-failed') continue;
    (closedIds.has(row.deliveryId) ? scan.confirmed : scan.unattributed).push(row);
  }
  return scan;
}

function sentNotices(stateDir: string): Set<string> {
  try {
    return new Set(fs.readFileSync(path.join(stateDir, 'logs', EARLIER_SESSION_NOTIFIED_LOG), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean));
  } catch { return new Set(); /* @silent-fallback-ok: no sent log means none were sent */ }
}

/**
 * Boot repair. For every confirmed close: attribute it to its agent message, or, when it has no
 * message of ours, return it as a conversation notice still owed (unless already sent). Returns
 * the notices to send and the closes whose cause could not be proved.
 */
export async function replayEarlierSessionCloseouts(
  stateDir: string, store: CloseoutStore, rowState: RowState,
): Promise<{ recorded: number; notices: Array<{ sessionKey: string; deliveryId: string }>; unattributed: EarlierSessionCloseout[] }> {
  const scan = scanCloseLog(stateDir, rowState);
  const sent = sentNotices(stateDir);
  let recorded = 0;
  const notices: Array<{ sessionKey: string; deliveryId: string }> = [];
  for (const row of scan.confirmed) {
    const outcome = await attributeEarlierSessionCloseout(store, row);
    if (outcome === 'recorded') recorded += 1;
    if (outcome === 'not-ours' && !row.agentOnly && !sent.has(row.deliveryId)) notices.push({ sessionKey: row.conversationId, deliveryId: row.deliveryId });
  }
  return { recorded, notices, unattributed: scan.unattributed };
}

/** Record that these closed rows' conversation notices were handed to the notifier. */
export function recordCloseoutNoticesSent(stateDir: string, deliveryIds: readonly string[]): void {
  if (deliveryIds.length === 0) return;
  const dir = path.join(stateDir, 'logs');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, EARLIER_SESSION_NOTIFIED_LOG), deliveryIds.join('\n') + '\n');
}

type SwitchOffLedger = Pick<InboundDeliveryStore, 'compatibilityTombstones' | 'get' | 'openReplayEnvelope' | 'transition'>;

/** A message still waiting in the queue of the switched-off reader, young enough to be typed. */
export interface WaitingAtSwitchOff { conversationId: string; deliveryId: string; incarnation: string }

const appendCloseLog = (stateDir: string, row: object): void => {
  const log = path.join(stateDir, 'logs', EARLIER_SESSION_CLOSEOUT_LOG);
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.appendFileSync(log, JSON.stringify({ ts: new Date().toISOString(), source: 'prepared-drain', ...row }) + '\n');
};

/**
 * End one waiting row, its log line first. Returns its text and the agent message it carries, or null
 * when the row had already left the queue.
 */
function endQueuedRow(
  stateDir: string, ledger: SwitchOffLedger, hmacKey: string, conversationId: string, deliveryId: string,
): { text: string | null; messageId: string | null } | null {
  const row = ledger.get(conversationId, deliveryId);
  if (row?.transportState !== 'prepared') return null;
  let text: string | null = null;
  try { text = ledger.openReplayEnvelope(conversationId, deliveryId, hmacKey); }
  catch { /* @silent-fallback-ok: an unreadable text counts as a person's, so someone is told */ }
  const messageId = agentMessageIdIn(text);
  appendCloseLog(stateDir, { conversationId, deliveryId, incarnation: row.incarnation, createdAt: new Date(row.createdAt).toISOString(),
    from: 'prepared', to: 'dispatch-failed', reason: 'reader-switched-off', messageId, agentOnly: messageId !== null, phase: 'intent' });
  return ledger.transition(conversationId, deliveryId, 'prepared', 'dispatch-failed') ? { text, messageId } : null;
}

/**
 * The Codex delivery reader is off, so nothing serves its queue any more. A message that waited only
 * minutes is still current: it stays in the queue and is returned in `waiting`, for typeQueuedAtSwitchOff.
 * (27 Dec 2026: messages that had waited three minutes at most were closed by a switch-off.) An older one
 * is closed: left alone it would count as delivered for good, and typing it days later could do harm. The
 * boot replay above then tells each sender, from the same two log lines per message. `ended` holds the
 * messages of this ledger that ended untyped, which the replay needs as row states.
 */
export function closeQueuedAtSwitchOff(
  stateDir: string, ledger: SwitchOffLedger, hmacKey: string, now = Date.now(),
): { ended: Set<string>; waiting: WaitingAtSwitchOff[] } {
  const ended = new Set<string>();
  const waiting: WaitingAtSwitchOff[] = [];
  for (const { conversationId, deliveryId, createdAt } of ledger.compatibilityTombstones().sort((a, b) => a.createdAt - b.createdAt)) {
    const row = ledger.get(conversationId, deliveryId);
    if (row?.transportState === 'prepared' && row.transferState !== 'exported') {
      if (createdAt >= now - EARLIER_SESSION_ROW_GRACE_MS) {
        waiting.push({ conversationId, deliveryId, incarnation: row.incarnation });
        continue;
      }
      if (!endQueuedRow(stateDir, ledger, hmacKey, conversationId, deliveryId)) continue;
      appendCloseLog(stateDir, { conversationId, deliveryId, phase: 'closed' });
    } else if (row?.transportState !== 'dispatch-failed') continue;
    ended.add(`${conversationId}\0${deliveryId}`);
  }
  return { ended, waiting };
}

/**
 * Type the messages closeQueuedAtSwitchOff left waiting, oldest first, the ordinary way. Each leaves the
 * queue before it is typed, so a stop in between never types it twice: the next start then reports it as
 * unattributed. One that cannot be typed is closed, and `onClosed` tells its sender.
 */
export function typeQueuedAtSwitchOff(
  stateDir: string, ledger: SwitchOffLedger, hmacKey: string, waiting: readonly WaitingAtSwitchOff[],
  type: (row: WaitingAtSwitchOff, text: string) => boolean, onClosed: (closed: EarlierSessionCloseout) => void,
): number {
  let typed = 0;
  for (const row of waiting) {
    const { conversationId, deliveryId, incarnation } = row;
    const ended = endQueuedRow(stateDir, ledger, hmacKey, conversationId, deliveryId);
    if (!ended) continue;
    const done = ended.text !== null && type(row, ended.text);
    appendCloseLog(stateDir, { conversationId, deliveryId, phase: done ? 'typed' : 'closed' });
    if (done) typed += 1;
    else onClosed({ conversationId, deliveryId, incarnation, messageId: ended.messageId, agentOnly: ended.messageId !== null });
  }
  return typed;
}

/** The one notice a conversation gets for the messages closed in one pass. */
export function earlierSessionCloseoutNotice(count: number): string {
  return count === 1
    ? 'A message sent before this conversation restarted was never passed on to it, so I did not act on it. If it is still needed, please send it again.'
    : `${count} messages sent before this conversation restarted were never passed on to it, so I did not act on them. If any are still needed, please send them again.`;
}
