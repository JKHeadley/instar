/**
 * SocketDisconnectSentinel — detects Claude Code's "socket connection closed
 * unexpectedly" message in tracked sessions and runs a bounded recovery loop.
 *
 * Closes the gap surfaced by the joint diagnosis on 2026-05-22: the instar
 * repo had detectors for rate limits, quota, hundreds of patterns, but zero
 * detectors for Claude Code's own connection-drop string. When it fires, the
 * session freezes; nothing classifies it; no recovery runs; no user-visible
 * alert reaches the user.
 *
 * Pattern mirrors `RateLimitSentinel.report` → backoff → `resumeFn` →
 * verification → escalate, but the failure shape is simpler (no Claude
 * Code internal retries to wait out — disconnect is immediate) so the
 * lifecycle is shorter.
 *
 * Spec: docs/specs/silently-stopped-trio.md
 *
 * Signal-vs-authority: the regex + state machine are detectors. The
 * notifyFn path is the existing MessagingToneGate authority (called through
 * /attention). No new blocking authority introduced.
 */

import { EventEmitter } from 'node:events';
import { mergeDefaults } from '../core/mergeDefaults.js';

export type SocketDisconnectStatus =
  | 'detected'
  | 'recovering'
  | 'recovered'
  | 'escalated';

export interface SocketDisconnectState {
  sessionName: string;
  detectedAt: number;
  attempts: number;
  lastInjectAt: number;
  status: SocketDisconnectStatus;
}

/** `topic`: the conversation that has the line; null: claimed, delivery not proven. */
interface LostConnection { topic: number | null }

/** What the record of an earlier start holds, by session. */
export interface LostConnectionsBefore {
  /** Given up and not over: neither told nor tried a second time. */
  lost: Map<string, number | null>;
  /** Over, and the conversation that has the line does not know it yet. A new loss is a new case. */
  back: Map<string, number>;
}

export interface SocketDisconnectSentinelDeps {
  /**
   * Inject a recovery nudge into the session. Returns whether the injection was accepted.
   */
  resumeFn: (sessionName: string) => Promise<boolean>;
  /** Write into the session's own conversation, or into `topic`. The conversation that has the message, or null. */
  notifyFn: (sessionName: string, text: string, topic?: number) => Promise<number | null>;
  /** False at night: the person is told in the morning, if it is still true then. */
  mayTell?: (now: number) => boolean;
  /** Puts on record that a case, or its end, is being told, before it is. False: not recorded, so nothing is said. */
  claim?: (sessionName: string, what: 'telling' | 'telling-end') => boolean;
  /** Peek at the session's most recent tmux output. Returns a string that
   * may be empty if the session has no recent output. */
  getRecentOutput: (sessionName: string) => string;
  /** The same read without blocking the server, for the tick over every session. `null`: not readable now. */
  getRecentOutputAsync?: (sessionName: string) => Promise<string | null>;
  /**
   * Optional: list the session names to scan on each tick. Required for the
   * self-driving `start()` loop; without it the sentinel is event-driven only
   * (caller invokes `scanSession`/`report`). The server wiring supplies this.
   */
  observePass?: (names: string[]) => Promise<(name: string) => string | undefined>;
  listSessionNames?: () => string[];
  /** Told or claimed cases from before this start, each with the conversation that has the line, or null. */
  openBefore?: LostConnectionsBefore;
  /** Override Date.now (tests). */
  now?: () => number;
  /** Override timer setters (tests). */
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface SocketDisconnectSentinelConfig {
  enabled?: boolean;
  /** Backoff staircase in ms between recovery attempts. Last value repeats. */
  backoffScheduleMs?: number[];
  /** Max recovery attempts before escalating. Default 4. */
  maxAttempts?: number;
  /** How long to wait after a nudge before declaring recovery (ms). Default 60s. */
  verifyWindowMs?: number;
  /** How often the self-driving loop scans every session (ms). Default 15s. */
  tickIntervalMs?: number;
}

const DEFAULT_CONFIG: Required<SocketDisconnectSentinelConfig> = {
  enabled: true,
  backoffScheduleMs: [60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000],
  maxAttempts: 4,
  verifyWindowMs: 60_000,
  tickIntervalMs: 15_000,
};

/**
 * Patterns Claude Code uses when its connection to Anthropic drops. Broad
 * intentionally — false-positive cost is one harmless nudge; false-negative
 * cost is the silently-stopped failure class this sentinel exists to close.
 */
export const SOCKET_DISCONNECT_PATTERNS: readonly RegExp[] = [
  /socket connection closed unexpectedly/i,
  /websocket.*reset by peer/i,
  /ECONNRESET.*claude/i,
  /connection.*closed.*unexpectedly/i,
];

/**
 * Detector — true if `text` contains any known disconnect pattern.
 */
export function detectSocketDisconnect(text: string): boolean {
  if (!text) return false;
  for (const pat of SOCKET_DISCONNECT_PATTERNS) {
    if (pat.test(text)) return true;
  }
  return false;
}

export class SocketDisconnectSentinel extends EventEmitter {
  private readonly cfg: Required<SocketDisconnectSentinelConfig>;
  private readonly states = new Map<string, SocketDisconnectState>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Claimed cases; one case until the error is gone from the screen. */
  private readonly cases = new Map<string, LostConnection>();
  /** Told cases that are over, until the person has heard that too. */
  private readonly back = new Map<string, LostConnection>();
  private tickHandle: ReturnType<typeof setInterval> | null = null;
  /** Liveness of the tick loop (GUARD-POSTURE-ENDPOINT-SPEC §2.2): 0 = never ticked. */
  private lastTickAt = 0;

  constructor(private readonly deps: SocketDisconnectSentinelDeps, cfg: SocketDisconnectSentinelConfig = {}) {
    super();
    this.cfg = mergeDefaults(DEFAULT_CONFIG, cfg);
    for (const [name, topic] of deps.openBefore?.lost ?? []) this.cases.set(name, { topic });
    for (const [name, topic] of deps.openBefore?.back ?? []) this.back.set(name, { topic });
  }

  /**
   * Begin the self-driving scan loop. No-op unless `listSessionNames` was
   * provided (otherwise the sentinel is purely event-driven). The interval is
   * unref'd so it never holds the process open at shutdown.
   */
  start(): void {
    if (!this.cfg.enabled || this.tickHandle) return;
    if (!this.deps.listSessionNames) return;
    this.tickHandle = setInterval(() => this.tick(), this.cfg.tickIntervalMs);
    if (typeof this.tickHandle.unref === 'function') this.tickHandle.unref();
  }

  /** Stop the scan loop and cancel all in-flight recovery. */
  stop(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
    this.shutdown();
  }

  /** One scan pass over every session the registry currently knows about. */
  tick(): void {
    this.lastTickAt = Date.now();
    if (!this.cfg.enabled) return;
    const read = this.deps.getRecentOutputAsync;
    if (read && this.pass) return; // the last pass still reads
    const names = this.deps.listSessionNames?.() ?? [];
    if (!read) {
      for (const name of names) this.scanSession(name);
      return;
    }
    const pass = {};
    this.pass = pass;
    void (async () => {
      const sample = this.deps.observePass
        ? await this.deps.observePass(names.filter(name => !this.isRecoveryActive(name)))
        : undefined;
      for (const name of names) {
        if (this.pass !== pass) return;
        if (this.isRecoveryActive(name)) continue; // already handling
        const output = sample?.(name) ?? await read(name).catch(() => null); // @silent-fallback-ok: an unreadable pane is read again at the next tick
        if (this.pass !== pass) return; // stopped while reading
        if (output !== null) this.judge(name, output);
      }
    })().catch(() => { // @silent-fallback-ok: warn below and retry the screen read on the next tick
      console.warn('[SocketDisconnectSentinel] Could not read the session screens this round.');
    }).finally(() => { if (this.pass === pass) this.pass = null; });
  }

  /** The pass that is reading panes now; `shutdown` drops it, so a late answer starts nothing. */
  private pass: object | null = null;

  /** Called by the tick loop (or by an event trigger) for each tracked session. */
  scanSession(sessionName: string): void {
    if (!this.cfg.enabled) return;
    if (this.isRecoveryActive(sessionName)) return; // already handling
    this.judge(sessionName, this.deps.getRecentOutput(sessionName));
  }

  /** The error on the screen starts a recovery, or is told once that was given up; its absence ends the case. */
  private judge(sessionName: string, output: string): void {
    const state = this.states.get(sessionName);
    if (detectSocketDisconnect(output)) {
      if (state?.status === 'escalated') void this.tell(sessionName, state.detectedAt);
      else this.report(sessionName);
    } else if (output) { // an empty reading proves nothing
      if (state || this.cases.has(sessionName)) this.reconnected(sessionName);
      const lost = this.back.get(sessionName);
      if (lost && this.byDay()) void this.tellBack(sessionName, lost);
    }
  }

  private reconnected(sessionName: string): void {
    this.emit('notice-log', sessionName, `${friendlyName(sessionName)} is reconnected and back to work.`);
    this.emit('recovered', sessionName);
    this.clear(sessionName);
    const lost = this.cases.get(sessionName);
    this.cases.delete(sessionName);
    if (lost && lost.topic !== null) this.back.set(sessionName, lost);
  }

  /**
   * Public entry: report a detected disconnect. Idempotent — second call
   * for the same session within an active recovery is a no-op.
   */
  report(sessionName: string): void {
    if (!this.cfg.enabled) return;
    if (this.states.has(sessionName)) return;
    const now = (this.deps.now ?? Date.now)();
    const state: SocketDisconnectState = {
      sessionName,
      detectedAt: now,
      attempts: 0,
      lastInjectAt: 0,
      status: 'detected',
    };
    this.states.set(sessionName, state);
    if (this.cases.has(sessionName)) { state.status = 'escalated'; return; } // given up before this start

    // Routine connection status belongs in the log. Escalation remains the user-facing path.
    this.emit('notice-log', sessionName, `${friendlyName(sessionName)} lost its connection to Claude Code. Trying to recover; will let you know if it can't.`);

    this.scheduleNextAttempt(sessionName);
  }

  isRecoveryActive(sessionName: string): boolean {
    const s = this.states.get(sessionName);
    return !!s && s.status !== 'recovered' && s.status !== 'escalated';
  }

  listActive(): SocketDisconnectState[] {
    return Array.from(this.states.values());
  }

  /** Cancel any in-flight recovery for this session (test + shutdown helper). */
  clear(sessionName: string): void {
    const t = this.timers.get(sessionName);
    if (t) this.clearTimer(t);
    this.timers.delete(sessionName);
    this.states.delete(sessionName);
  }

  /** Cancel all in-flight recovery (server shutdown). */
  shutdown(): void {
    this.pass = null;
    for (const t of this.timers.values()) this.clearTimer(t);
    this.timers.clear();
    this.states.clear();
  }

  // ── Recovery loop ──────────────────────────────────────────────────

  private scheduleNextAttempt(sessionName: string): void {
    const state = this.states.get(sessionName);
    if (!state) return;
    if (state.attempts >= this.cfg.maxAttempts) {
      this.escalate(sessionName);
      return;
    }
    const idx = Math.min(state.attempts, this.cfg.backoffScheduleMs.length - 1);
    const wait = this.cfg.backoffScheduleMs[idx];
    state.status = 'recovering';
    const handle = this.setTimer(() => this.runAttempt(sessionName), wait);
    this.timers.set(sessionName, handle);
  }

  private async runAttempt(sessionName: string): Promise<void> {
    const state = this.states.get(sessionName);
    if (!state) return;
    const output = this.deps.getRecentOutput(sessionName);
    if (output && !detectSocketDisconnect(output)) { this.reconnected(sessionName); return; } // back during the wait
    const now = (this.deps.now ?? Date.now)();
    state.attempts += 1;
    state.lastInjectAt = now;

    let injected = false;
    try {
      injected = await this.deps.resumeFn(sessionName);
    } catch (err) {
      this.emit('recovery-error', { sessionName, err });
      injected = false;
    }

    if (!injected) {
      // Nudge couldn't be delivered — escalate immediately, this isn't
      // something a backoff staircase can fix.
      this.escalate(sessionName);
      return;
    }

    // Schedule a verify check.
    const handle = this.setTimer(() => this.verifyAttempt(sessionName), this.cfg.verifyWindowMs);
    this.timers.set(sessionName, handle);
  }

  private verifyAttempt(sessionName: string): void {
    const state = this.states.get(sessionName);
    if (!state) return;
    const output = this.deps.getRecentOutput(sessionName);
    // Heuristic: if the disconnect pattern no longer appears in the recent
    // output, the session has progressed past the freeze.
    if (output && !detectSocketDisconnect(output)) {
      this.reconnected(sessionName);
      return;
    }
    // Still stuck → next attempt.
    this.scheduleNextAttempt(sessionName);
  }

  /** Given up. The state stays until the error is gone from the screen; the look at the screens tells the person (`judge`). */
  private escalate(sessionName: string): void {
    const state = this.states.get(sessionName);
    if (!state) return;
    state.status = 'escalated';
    this.emit('escalated', sessionName);
  }

  private byDay(): boolean {
    return this.deps.mayTell?.((this.deps.now ?? Date.now)()) ?? true;
  }

  /** Once per case: the claim is on record before the line goes out, so a restart in between repeats nothing. */
  private async tell(sessionName: string, detectedAt: number): Promise<void> {
    if (this.cases.has(sessionName) || !this.byDay()) return;
    const lost: LostConnection = { topic: null };
    this.cases.set(sessionName, lost);
    const minutes = Math.max(1, Math.round(((this.deps.now ?? Date.now)() - detectedAt) / 60_000));
    lost.topic = (this.deps.claim?.(sessionName, 'telling') ?? true) ? await this.notify(
      sessionName,
      `I lost my connection about ${minutes === 1 ? 'a minute' : `${minutes} minutes`} ago and couldn't get it back. Until that's repaired, answers here may be late or missing.`,
    ) : null;
    if (lost.topic === null) { this.emit('not-told', sessionName); return; }
    this.emit('told', sessionName, lost.topic);
    if (this.cases.get(sessionName) !== lost) this.back.set(sessionName, lost); // it came back while the line was on its way
  }

  private async tellBack(sessionName: string, lost: LostConnection): Promise<void> {
    this.back.delete(sessionName);
    const topic = (this.deps.claim?.(sessionName, 'telling-end') ?? true) ? await this.notify(sessionName, "I'm back.", lost.topic ?? undefined) : null;
    if (topic === null) this.emit('not-told', sessionName);
  }

  private async notify(sessionName: string, text: string, topic?: number): Promise<number | null> {
    // @silent-fallback-ok: null leads to 'not-told', which the server records.
    return this.deps.notifyFn(sessionName, text, topic).catch(() => null);
  }

  private setTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    return (this.deps.setTimer ?? setTimeout)(fn, ms);
  }

  private clearTimer(handle: ReturnType<typeof setTimeout>): void {
    (this.deps.clearTimer ?? clearTimeout)(handle);
  }

  /** Sync in-memory runtime read for the GuardRegistry (GET /guards).
   *  MUST stay a cheap property read — no I/O, no session listing. */
  guardStatus(): { enabled: boolean; lastTickAt: number } {
    return { enabled: this.cfg.enabled, lastTickAt: this.lastTickAt };
  }
}

/** Strip prefix conventions for user-facing copy. Keeps B12 simple. */
function friendlyName(sessionName: string): string {
  return sessionName.replace(/^ai\.instar\./, '').replace(/-server$/, '').replace(/-lifeline$/, '');
}
