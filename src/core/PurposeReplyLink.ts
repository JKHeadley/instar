/**
 * Project Momentum S11: the `purposeReplyOf` reply link (docs/specs/project-momentum-s11-purpose-review.md §5, F2b).
 *
 * `purposeReplyOf` is S11's own reply link, for conversation tracing only. It records which delivered message a reply
 * answers, and nothing more: it is never a requester on its own (the verdict call judges that, §5), and it is separate
 * from Threadline's `inReplyTo`, which this file never reads or writes (Threadline is uninstrumented by design).
 *
 * The rule, applied by the server side of each instrumented reply path:
 *  - the current turn is the set of messages delivered to the session since the parent's last turn-end capture for that
 *    session, or since the session started if no capture exists yet;
 *  - exactly one delivered in the current turn → stamp that message's id;
 *  - several → stamp nothing on its own; a caller-named candidate is stamped only after checking that it was delivered
 *    to THIS session in the current turn; a failed candidate is dropped and logged, and the send goes ahead;
 *  - a reply outside any delivered turn carries no `purposeReplyOf`.
 *
 * Never a refusal: nothing here can refuse, delay or change a send. Gated: while the flag and the capability gate are
 * closed, `delivered` records nothing and `stampFor` returns null without reading the candidate. Never throws.
 *
 * Request ids: the session-message intake mints one for every owner message that arrives in a project conversation;
 * the Chief of Staff's and Momentum's own request paths pass the id they minted. The id travels with the delivered entry,
 * so a stamped reply resolves to its request id through `requestIdFor`.
 *
 * Storage (own files, never purpose-delivery.db): `purpose-reply-turns.json` (the current turn per session, small and
 * bounded) and `purpose-reply-stamps.jsonl` (one line per stamped outgoing message, keyed by that message's stored id,
 * rotated at a size cap). Both live under `<stateDir>/state/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

/** Reply paths S11 does not instrument; the coverage report names them as gaps, never as covered (§5 scope cut). */
export const UNINSTRUMENTED_REPLY_PATHS = ['threadline'] as const;
/** The three instrumented reply paths (§5). */
export const INSTRUMENTED_REPLY_PATHS = ['telegram-reply', 'app-reply', 'messages-send'] as const;
export type InstrumentedReplyPath = typeof INSTRUMENTED_REPLY_PATHS[number];

/** Bounds: a turn never holds more than this many deliveries; at most this many sessions are tracked. */
export const MAX_TURN_DELIVERIES = 50;
export const MAX_TRACKED_SESSIONS = 500;
const STAMPS_MAX_BYTES = 4 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_.:\/-]{1,200}$/;

export interface DeliveredEntry { messageId: string; at: number; conversationKey: string | null; fromOwner: boolean; requestId: string | null }
interface SessionTurn { turnStartedAt: number; delivered: DeliveredEntry[] }
interface TurnsFile { v: 1; sessions: Record<string, SessionTurn> }

export interface StampLine {
  path: InstrumentedReplyPath;
  conversationKey: string | null;
  outgoingMessageId: string;
  sessionName: string | null;
  purposeReplyOf: string;
  requestId: string | null;
  at: number;
}

export interface PurposeReplyLinkDeps {
  stateDir: string;
  /** The flag (`projectMomentum.purposeReview.builtin.enabled`) AND the capability gate (§1). Re-read on every call. */
  gateOpen: () => boolean;
  /** Logs a dropped candidate (and other non-fatal notes). */
  log?: (msg: string) => void;
  now?: () => number;
  /** Mints a request id for an owner message (tests inject a fixed one). */
  mintRequestId?: () => string;
}

export class PurposeReplyLinkTracker {
  private turns: TurnsFile | null = null;
  constructor(private readonly d: PurposeReplyLinkDeps) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }
  private turnsPath(): string { return path.join(this.d.stateDir, 'state', 'purpose-reply-turns.json'); }
  stampsPath(): string { return path.join(this.d.stateDir, 'state', 'purpose-reply-stamps.jsonl'); }

  private gate(): boolean {
    try { return this.d.gateOpen() === true; } catch { return false; } // @silent-fallback-ok: an unreadable gate is closed, so nothing is recorded or stamped
  }

  private load(): TurnsFile {
    if (this.turns) return this.turns;
    let loaded: TurnsFile = { v: 1, sessions: {} };
    try {
      const raw = JSON.parse(fs.readFileSync(this.turnsPath(), 'utf8')) as TurnsFile;
      if (raw && raw.v === 1 && raw.sessions && typeof raw.sessions === 'object') loaded = raw;
    } catch {
      // @silent-fallback-ok: no turns file yet (or an unreadable one) means no delivered turn, so nothing is stamped until the next delivery
      loaded = { v: 1, sessions: {} };
    }
    this.turns = loaded;
    return loaded;
  }

  private save(): void {
    const t = this.load();
    const names = Object.keys(t.sessions);
    if (names.length > MAX_TRACKED_SESSIONS) {
      names.sort((a, b) => (t.sessions[a].turnStartedAt - t.sessions[b].turnStartedAt));
      for (const n of names.slice(0, names.length - MAX_TRACKED_SESSIONS)) delete t.sessions[n];
    }
    try {
      fs.mkdirSync(path.dirname(this.turnsPath()), { recursive: true });
      SafeFsExecutor.atomicWriteJsonSync(this.turnsPath(), t, { operation: 'src/core/PurposeReplyLink.ts:saveTurns', mode: 0o600, indent: 0 });
    } catch (err) {
      momentumDegradationReporter.report({
        feature: 'ProjectMomentum.purposeReplyLink.persist', primary: 'Persist the per-session current turn for the purposeReplyOf reply link',
        fallback: 'Keep the turn in memory only', reason: `turn file write failed: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'After a restart, a reply may carry no purposeReplyOf; requester coverage reads that reply as unlinked, never as linked.',
      });
    }
  }

  /** A message was delivered to a session: it joins the session's current turn. Owner messages get a request id here. */
  delivered(input: { sessionName: string; messageId: string; conversationKey: string | null; fromOwner: boolean; requestId?: string | null; at?: number }): void {
    if (!this.gate()) return;
    try {
      if (typeof input.sessionName !== 'string' || !input.sessionName || typeof input.messageId !== 'string' || !ID_RE.test(input.messageId)) return;
      const t = this.load();
      const at = input.at ?? this.now();
      const turn = t.sessions[input.sessionName] ?? { turnStartedAt: at, delivered: [] };
      if (turn.delivered.some((e) => e.messageId === input.messageId)) return; // a re-delivery of the same message is one delivery
      // Request ids: a path that minted one passes it; an owner message in a project conversation gets one minted here.
      const passed = typeof input.requestId === 'string' && ID_RE.test(input.requestId) ? input.requestId : null;
      const requestId = passed ?? (input.fromOwner && input.conversationKey ? (this.d.mintRequestId ? this.d.mintRequestId() : `req-${crypto.randomUUID()}`) : null);
      turn.delivered.push({ messageId: input.messageId, at, conversationKey: input.conversationKey ?? null, fromOwner: input.fromOwner === true, requestId });
      if (turn.delivered.length > MAX_TURN_DELIVERIES) turn.delivered = turn.delivered.slice(-MAX_TURN_DELIVERIES);
      t.sessions[input.sessionName] = turn;
      this.save();
    } catch (err) {
      momentumDegradationReporter.report({
        feature: 'ProjectMomentum.purposeReplyLink.delivered', primary: 'Add a delivered message to the session turn',
        fallback: 'Leave the turn unchanged', reason: err instanceof Error ? err.message : String(err),
        impact: 'A reply to this message may carry no purposeReplyOf; it is read as unlinked, never guessed.',
      }, input?.sessionName ?? '');
    }
  }

  /** The parent's turn-end capture for a session: the next delivered message starts a new turn. */
  turnEnded(sessionName: string, at?: number): void {
    if (!this.gate()) return;
    try {
      if (typeof sessionName !== 'string' || !sessionName) return;
      const t = this.load();
      t.sessions[sessionName] = { turnStartedAt: at ?? this.now(), delivered: [] };
      this.save();
    } catch (err) {
      momentumDegradationReporter.report({
        feature: 'ProjectMomentum.purposeReplyLink.turnEnded', primary: 'Start a new turn at the turn-end capture',
        fallback: 'Keep the old turn', reason: err instanceof Error ? err.message : String(err),
        impact: 'A later reply could see the previous turn\'s deliveries as several, so it is stamped only on a verified caller candidate.',
      }, sessionName);
    }
  }

  /** The current turn's deliveries for a session (empty outside any delivered turn). */
  currentTurn(sessionName: string): DeliveredEntry[] {
    try { return [...(this.load().sessions[sessionName]?.delivered ?? [])]; } catch { return []; } // @silent-fallback-ok: an unreadable turn is no turn, so nothing is stamped
  }

  /** The id to stamp as `purposeReplyOf`, or null. Never throws, never refuses. */
  stampFor(input: { sessionName: string | null; candidate?: unknown; path: InstrumentedReplyPath }): string | null {
    if (!this.gate()) return null; // gated: the candidate is not even read
    try {
      if (!input.sessionName) return null;
      const delivered = this.currentTurn(input.sessionName);
      if (delivered.length === 0) {
        if (input.candidate !== undefined && input.candidate !== null) this.log(`[purpose-reply-link] ${input.path}: candidate dropped for ${input.sessionName} (no delivered turn)`);
        return null;
      }
      if (input.candidate !== undefined && input.candidate !== null) {
        const c = typeof input.candidate === 'string' ? input.candidate : String(input.candidate);
        if (delivered.some((e) => e.messageId === c)) return c;
        this.log(`[purpose-reply-link] ${input.path}: candidate ${c.slice(0, 80)} was not delivered to ${input.sessionName} in the current turn; dropped, reply sent with no link`);
        // A failed candidate is dropped and the reply carries no link (case 95): a caller naming the wrong message is
        // never silently re-pointed at another one.
        return null;
      }
      return delivered.length === 1 ? delivered[0].messageId : null;
    } catch (err) {
      momentumDegradationReporter.report({
        feature: 'ProjectMomentum.purposeReplyLink.stamp', primary: 'Work out purposeReplyOf for an outgoing reply',
        fallback: 'Send the reply with no link', reason: err instanceof Error ? err.message : String(err),
        impact: 'This reply carries no purposeReplyOf; it is read as unlinked, never guessed.',
      }, input?.path ?? '');
      return null;
    }
  }

  /** The request id recorded with a delivered message in a session's current turn, if any. */
  requestIdFor(sessionName: string, messageId: string): string | null {
    return this.currentTurn(sessionName).find((e) => e.messageId === messageId)?.requestId ?? null;
  }

  /** Record a stamp keyed by the outgoing message's stored id (the sidecar to the stored record). Never throws. */
  attach(input: { path: InstrumentedReplyPath; conversationKey: string | null; outgoingMessageId: string; sessionName: string | null; purposeReplyOf: string; at?: number }): void {
    if (!this.gate()) return;
    try {
      if (!input.outgoingMessageId || !ID_RE.test(String(input.outgoingMessageId)) || !ID_RE.test(input.purposeReplyOf)) return;
      const line: StampLine = {
        path: input.path, conversationKey: input.conversationKey ?? null, outgoingMessageId: String(input.outgoingMessageId),
        sessionName: input.sessionName ?? null, purposeReplyOf: input.purposeReplyOf,
        requestId: input.sessionName ? this.requestIdFor(input.sessionName, input.purposeReplyOf) : null, at: input.at ?? this.now(),
      };
      const file = this.stampsPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      let size = 0;
      try { size = fs.statSync(file).size; } catch { size = 0; } // @silent-fallback-ok: no stamps file yet, so nothing to rotate
      if (size > STAMPS_MAX_BYTES) fs.renameSync(file, `${file}.1`);
      fs.appendFileSync(file, `${JSON.stringify(line)}\n`, { mode: 0o600 });
    } catch (err) {
      momentumDegradationReporter.report({
        feature: 'ProjectMomentum.purposeReplyLink.attach', primary: 'Store purposeReplyOf on the outgoing message record',
        fallback: 'The reply stays sent with no stored link', reason: err instanceof Error ? err.message : String(err),
        impact: 'The verdict reads this reply as unlinked ("no requester recorded"), never as linked.',
      }, input?.path ?? '');
    }
  }

  /** Stored stamps (newest file and its one rotation), optionally for one conversation and since a time. */
  stamps(filter: { conversationKey?: string; sinceMs?: number } = {}): StampLine[] {
    const out: StampLine[] = [];
    for (const f of [`${this.stampsPath()}.1`, this.stampsPath()]) {
      let text = '';
      try { text = fs.readFileSync(f, 'utf8'); } catch { continue; } // @silent-fallback-ok: an absent file holds no stamps
      for (const l of text.split('\n')) {
        if (!l) continue;
        let s: StampLine;
        try { s = JSON.parse(l) as StampLine; } catch { continue; } // @silent-fallback-ok: a torn last line is skipped; the reply reads as unlinked
        if (filter.conversationKey && s.conversationKey !== filter.conversationKey) continue;
        if (filter.sinceMs !== undefined && s.at < filter.sinceMs) continue;
        out.push(s);
      }
    }
    return out;
  }

  private log(m: string): void { try { this.d.log?.(m); } catch { /* @silent-fallback-ok: a failing logger never changes a send */ } }

  /** Test seam: forget the in-memory copy so the next call reads the file (restart simulation). */
  reloadForTests(): void { this.turns = null; }
}

/**
 * Wire the tracker to the session manager's delivery events and the Stop hook (the parent's turn-end capture). Owner
 * detection and conversation keys are injected. Returns an unsubscribe. Every listener is metadata-only.
 */
export function wirePurposeReplyLink(d: {
  tracker: Pick<PurposeReplyLinkTracker, 'delivered' | 'turnEnded'>;
  sessionEvents: { on(event: 'telegramMessageDelivered', cb: (e: { tmuxSession: string; topicId: number; messageId: number; telegramUserId: number | null }) => void): unknown; off?(event: string, cb: (...a: never[]) => void): unknown };
  isOwnerTelegramUser: (telegramUserId: number | null) => boolean;
  /** The parent's turn-end capture (a Stop hook subscription), giving the tmux session name. */
  subscribeTurnEnd?: (cb: (tmuxSession: string) => void) => void;
}): () => void {
  const onDelivered = (e: { tmuxSession: string; topicId: number; messageId: number; telegramUserId: number | null }) => {
    let owner = false;
    try { owner = d.isOwnerTelegramUser(e.telegramUserId) === true; } catch { owner = false; } // @silent-fallback-ok: an unknown sender is not the owner, so no owner request id is minted
    d.tracker.delivered({ sessionName: e.tmuxSession, messageId: String(e.messageId), conversationKey: `telegram:${e.topicId}`, fromOwner: owner });
  };
  d.sessionEvents.on('telegramMessageDelivered', onDelivered);
  d.subscribeTurnEnd?.((tmux) => d.tracker.turnEnded(tmux));
  return () => { d.sessionEvents.off?.('telegramMessageDelivered', onDelivered as never); };
}
