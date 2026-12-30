/**
 * StuckInputSentinel — persistent, periodic recovery for stuck tmux prompts.
 *
 * Why this exists, separate from SessionManager.verifyInjection:
 *
 * verifyInjection (PR #159, v0.28.92) runs as four in-process setTimeout
 * callbacks at 0.5s / 1.5s / 3.5s / 6.5s after an injection. If the server
 * process exits anywhere in that 6.5s window — crash, restart, OOM — all
 * pending timers die. Any message injected just before the crash sits at the
 * `❯` prompt forever. This was exactly the failure mode reproduced on echo
 * 2026-05-11: a 30+ minute server crash loop (better-sqlite3 ABI rebuild
 * loop) left three of echo's sessions with messages from the user that
 * never submitted.
 *
 * This sentinel is the durable backstop. It runs as a long-lived setInterval
 * on the server, scans every running session every TICK_MS, and fires the
 * same escalating recovery actions verifyInjection uses — but it doesn't
 * depend on having armed a timer at injection time. A server restart re-
 * starts the sentinel and it picks up any session that's still stuck.
 *
 * Detection (per session per tick):
 *   1. Capture the bottom of the pane.
 *   2. Find the `❯` prompt line and read whatever's after it.
 *   3. Skip if the pane shows Claude Code is actively working (spinner row,
 *      "esc to interrupt", churn indicator). The sentinel must never fire
 *      Enter while a tool/turn is in flight — that would interrupt work.
 *   4. Skip if the prompt text just appeared (give verifyInjection its 6.5s
 *      window to handle the common race first).
 *   5. If the same prompt text persists across MIN_TICKS_BEFORE_FIRE ticks
 *      without changing AND no activity indicator, verify the text is REAL
 *      input (see the ghost-text exclusion below), then fire one recovery
 *      action, then escalate next tick if still stuck.
 *
 * Ghost-text exclusion (F2, live finding 2026-07-02): Claude Code renders a
 * model-generated prompt SUGGESTION ("ghost text") in the composer — dim-styled
 * (SGR 2, e.g. `ESC[0;2m`), never typed by anyone. In a plain capture-pane
 * frame the dim attribute is stripped, so ghost text is byte-identical to real
 * stuck input, and the sentinel fired 4 Enter presses at a fabricated
 * instruction during the 2026-07-02 live run (harmless today only because
 * Enter does not accept ghost text — one harness UX change away from a
 * watchdog auto-submitting a model-fabricated instruction). The invariant this
 * gate encodes: THE SENTINEL NEVER AUTO-SUBMITS TEXT THE USER (OR AN
 * AUTHORIZED INJECTOR) DID NOT ACTUALLY TYPE. Before any keypress on the
 * generic `❯`-prompt path, the sentinel re-captures the pane WITH ANSI escapes
 * (`capture-pane -e`) and classifies the prompt text's presentation:
 *   - 'real'         — rendered at normal intensity → proceed with recovery.
 *   - 'ghost'        — rendered entirely dim → NEVER press keys at it; the
 *                      record is exhausted until the prompt text changes.
 *   - 'inconclusive' — ANSI capture failed, frames raced, or mixed styling →
 *                      fail toward NOT pressing keys this tick (log-only);
 *                      re-assessed next tick.
 * The codex marker path is NOT gated: it only ever fires when the exact marker
 * text we ourselves injected is stuck at the prompt, so the invariant holds
 * there by construction (and codex's dim placeholder-hint is already excluded
 * by marker matching).
 *
 * Bounded escalation matches SessionManager.fireStuckInputRecovery:
 *   attempt 0,1 → Enter        attempt 2 → C-m        attempt 3 → Enter+sleep+Enter
 * After MAX_ATTEMPTS the per-session record is marked exhausted; it will not
 * fire again until the prompt text changes (i.e., new content arrives).
 *
 * Persistence: every fire writes one line to
 * `<stateDir>/stuck-input-events.jsonl` for observability. The sentinel does
 * NOT rely on the file to function — in-memory state is fine. The file is
 * for operators auditing what fired and when, and feeds the
 * DegradationReporter.
 *
 * Signal vs authority: this is a recovery detector with the smallest possible
 * action surface — a single Enter keypress per attempt. It does not gate
 * messages, does not block any flow. A false positive (Enter fired against a
 * session that wasn't actually stuck) is a no-op against an empty prompt and
 * therefore safe. The cost is bounded; the benefit is "messages don't
 * silently disappear after a server crash."
 */

import { isPersonsMessage } from './preparedDeliveryOrder.js';
import fs from 'node:fs';
import { timedSync } from '../monitoring/timedSync.js';
import path from 'node:path';
import type { SessionManager } from './SessionManager.js';
import { CLAUDE_WORKING_INDICATORS } from './claudeActivityIndicators.js';
import { isPassingKeyRefusal, menuForbidsEnter } from './openMenu.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { SessionRecoveryChannel, type RecoveryTier } from './SessionRecoveryChannel.js';
import {
  RecoveryActuationAuthority,
  type RecoveryAuthoritySnapshot,
} from './RecoveryActuationAuthority.js';
import type { DeliveryRecoverySnapshot } from './InboundDeliveryStore.js';

export interface StuckInputSentinelOptions {
  /** Poll interval. Default 10s. */
  tickMs?: number;
  /** Minimum ticks the same prompt text must persist before firing. Default 2
   *  (i.e. ≥20s with the default tickMs, which sits comfortably past
   *  verifyInjection's 6.5s window). */
  minTicksBeforeFire?: number;
  /** Max recovery attempts per stuck event. After this, the per-session
   *  record is exhausted until the prompt text changes. Default 4. */
  maxAttempts?: number;
  /** State directory for the events log. */
  stateDir: string;
  /** Disable persistence to disk (used by unit tests). */
  noPersist?: boolean;
  /** Cross-process recovery channel. When provided AND escalationEnabled, the
   *  sentinel escalates PAST the keypress ladder (tier C: it requests a server
   *  restart + replay from the lifeline, which owns ServerSupervisor). When
   *  absent the sentinel keeps its legacy behavior (exhaust → stop). */
  recoveryChannel?: SessionRecoveryChannel;
  /** Master gate for the deeper-tier escalation. Default false (dark): the
   *  sentinel marks the record exhausted after the keypress ladder, exactly as
   *  before. Set true (via config) to enable tier-C recovery requests. */
  escalationEnabled?: boolean;
  /** How many ticks to wait for the lifeline to ack a tier-C request before
   *  giving up (bounded — no restart loop). Default 6. */
  escalationTimeoutTicks?: number;
  /** Durable, single-use authority. Required whenever deeper recovery is live. */
  recoveryAuthority?: RecoveryActuationAuthority;
  /** Monotonic operator-stop signal (typically the durable stop flag mtime). */
  operatorStopEpoch?: () => number;
  /** Called ONCE per wedge when recovery has genuinely given up and the text at
   *  the prompt is therefore undelivered. Every terminal path used to end in
   *  `exhausted = true` plus one row in a JSONL file nobody reads, so an
   *  operator's message could sit unsubmitted indefinitely with nothing raised
   *  anywhere (indra, 2026-10-20: 28 minutes). The sentinel stays signal-only —
   *  the consumer owns the attention item and any user-facing notice. */
  onUndeliverable?: (info: {
    tmuxSession: string;
    promptText: string;
    reason: string;
    attempts: number;
    stuckSinceMs: number;
    conversationId?: string;
    deliveryId?: string;
  }) => void;
}

/** In-memory record of what the sentinel has seen for a given session. */
interface SessionStuckRecord {
  /** The prompt text observed most recently (the bit after `❯`). */
  lastPromptText: string;
  /** When we first saw this exact text at the prompt. */
  firstSeenAt: number;
  /** How many consecutive ticks have observed this same text. */
  consecutiveTicks: number;
  /** How many recovery actions have been fired so far for this text. */
  attempts: number;
  /** Whether this record is exhausted (max attempts reached — or the text was
   *  classified as ghost text — won't fire again until the prompt text
   *  changes). */
  exhausted: boolean;
  /** Whether a ghost-text-skip / ghost-check-inconclusive event has already
   *  been logged for this record's text (one observability row per stuck
   *  text, not one per tick). */
  ghostSkipLogged?: boolean;
  /** How many consecutive ticks the recovery primitive has REFUSED to send a
   *  key for this text. A refusal consumes no rung (nothing was sent), so
   *  without its own budget the ladder never advances and the sentinel retries
   *  the same impossible keypress forever: one agent accumulated 75,001
   *  consecutive `refused/missing-durable-delivery-evidence` rows, every one at
   *  attempt 0, never escalating and never alarming. */
  consecutiveRefusals?: number;
  /** Whether the one-per-wedge refusal row has already been written (the
   *  refusal repeats every tick; its observability value does not). */
  refusalLogged?: boolean;
  /** Whether the operator has already been told about this wedge. One alarm
   *  per stuck text — never one per tick. */
  undeliverableRaised?: boolean;
  /** Deeper-tier escalation phase (after the keypress ladder exhausts).
   *   - 'none': not escalating (keypress ladder still running or escalation off).
   *   - 'requested': a tier-C recovery request is in flight to the lifeline;
   *     subsequent ticks read the ack.
   *   - 'recovered'/'gave-up': terminal. */
  recoveryPhase: 'none' | 'requested' | 'recovered' | 'gave-up';
  /** attemptId of the in-flight recovery request (matches the channel ack). */
  recoveryAttemptId?: string;
  /** tickCounter value when the request was emitted (for the bounded wait). */
  recoveryRequestedTick?: number;
  observedRecovery?: DeliveryRecoverySnapshot;
  observedOperatorStopEpoch?: number;
}

/** Event row written to stuck-input-events.jsonl on each fire. */
export interface StuckInputEvent {
  ts: string;
  session: string;
  promptText: string;
  attempt: number;
  action: 'Enter' | 'C-m' | 'Enter-sleep-Enter'
    | 'escalate-request' | 'escalate-recovered' | 'escalate-failed' | 'escalate-timeout'
    | 'ghost-text-skip' | 'ghost-check-inconclusive'
    | 'undeliverable';
  outcome: 'fired' | 'effect-unknown' | 'refused' | 'fire-error' | 'escalated' | 'recovered' | 'gave-up' | 'skipped';
  /** Recovery tier for escalation events (absent for keypress events). */
  tier?: RecoveryTier;
  error?: string;
}

const DEFAULT_TICK_MS = 10_000;
const DEFAULT_MIN_TICKS_BEFORE_FIRE = 2;
const DEFAULT_MAX_ATTEMPTS = 4;

/** Strings that indicate Claude Code is actively working — the sentinel
 *  refuses to fire Enter against any of these states. Each entry is checked
 *  with `pane.includes(...)` against the captured bottom of the pane.
 *
 *  Sourced from the shared CLAUDE_WORKING_INDICATORS so this sentinel,
 *  SessionManager.verifyInjection, and CompactionSentinel all agree on the
 *  single canonical "mid-turn footer" tell. */
const ACTIVITY_INDICATORS: readonly string[] = CLAUDE_WORKING_INDICATORS;

/**
 * How the stuck prompt text is RENDERED in the live pane (F2 ghost-text
 * exclusion). Classified from an ANSI capture (`tmux capture-pane -e`):
 *   - 'real'         — normal intensity: genuinely typed/injected input.
 *   - 'ghost'        — entirely dim (SGR 2): the harness's model-generated
 *                      composer suggestion; never actually typed by anyone.
 *   - 'inconclusive' — cannot prove either way (capture failed, frames raced,
 *                      mixed styling). The sentinel fails toward NOT pressing.
 */
export type PromptTextPresentation = 'real' | 'ghost' | 'inconclusive';

/** One physical pane line decoded from an ANSI capture: the visible text and
 *  a parallel per-character dim(SGR 2)-active mask. */
interface AnsiDimLine { text: string; dim: boolean[] }

/**
 * Decode a `capture-pane -e` frame into visible lines plus a per-character
 * dim-attribute mask. Tracks SGR state across the whole frame (tmux may or may
 * not re-emit attributes at line starts). Handles the extended-color forms
 * (`38;5;n`, `38;2;r;g;b` and their colon-subparam variants) so a truecolor
 * component value of `2` is never misread as the dim attribute.
 */
function parseAnsiDimLines(ansi: string): AnsiDimLine[] {
  const lines: AnsiDimLine[] = [{ text: '', dim: [] }];
  let dimActive = false;
  let i = 0;
  while (i < ansi.length) {
    const ch = ansi[i];
    if (ch === '\x1b') {
      const csi = /^\x1b\[([0-9;:]*)([@-~])/.exec(ansi.slice(i, i + 64));
      if (csi) {
        if (csi[2] === 'm') {
          const params = csi[1] === '' ? ['0'] : csi[1].split(';');
          let j = 0;
          while (j < params.length) {
            const head = params[j].split(':')[0];
            if (head === '38' || head === '48' || head === '58') {
              // Extended color. Colon-subparam form (38:2:r:g:b) is fully
              // contained in this token; semicolon form consumes the mode +
              // component params (5;n or 2;r;g;b) without interpreting them.
              if (!params[j].includes(':')) {
                const mode = params[j + 1];
                if (mode === '5') j += 2;
                else if (mode === '2') j += 4;
              }
              j += 1;
              continue;
            }
            if (head === '' || head === '0') dimActive = false;      // full reset
            else if (head === '2') dimActive = true;                  // dim/faint on
            else if (head === '22') dimActive = false;                // normal intensity
            j += 1;
          }
        }
        i += csi[0].length;
        continue;
      }
      // Non-CSI escape — skip ESC + the next byte conservatively.
      i += 2;
      continue;
    }
    if (ch === '\n') {
      lines.push({ text: '', dim: [] });
      i += 1;
      continue;
    }
    if (ch === '\r') { i += 1; continue; }
    const line = lines[lines.length - 1];
    line.text += ch;
    line.dim.push(dimActive);
    i += 1;
  }
  return lines;
}

/**
 * Classify how the stuck prompt text is rendered, from an ANSI (`-e`) capture
 * of the SAME pane. `expectedText` is the stuck text extracted from the plain
 * capture; when the ANSI frame's own prompt extraction does not reproduce it
 * exactly (the two captures raced, or the frame has no readable prompt), the
 * verdict is 'inconclusive' — never a guess.
 *
 * Grounded in the 2026-07-02 live F2 evidence: Claude Code's ghost suggestion
 * rendered with `ESC[0;2m` (dim). Real typed/injected input renders at normal
 * intensity. Only the dim attribute (SGR 2) is used as the ghost tell —
 * color-based heuristics were deliberately NOT added (a gray-but-normal-
 * intensity theme must not disable genuine recovery).
 *
 * Exported for unit tests; the live path goes through evaluateSession.
 */
export function classifyPromptTextPresentation(ansiPane: string, expectedText: string): PromptTextPresentation {
  try {
    const parsed = parseAnsiDimLines(ansiPane);
    const located = StuckInputSentinel.locatePromptText(parsed.map(l => l.text));
    if (!located || located.text !== expectedText) return 'inconclusive';
    const dimMask = parsed[located.lineIdx].dim;
    let sawDim = false;
    let sawNormal = false;
    for (let k = 0; k < located.text.length; k++) {
      const ch = located.text[k];
      if (ch === ' ' || ch === '\t') continue; // whitespace carries no styling signal
      if (dimMask[located.start + k]) sawDim = true;
      else sawNormal = true;
    }
    if (sawDim && !sawNormal) return 'ghost';
    if (sawNormal && !sawDim) return 'real';
    return 'inconclusive'; // mixed styling (or no styleable chars) — do not guess
  } catch {
    return 'inconclusive'; // any parse failure fails toward NOT pressing keys
  }
}

export class StuckInputSentinel {
  private readonly sessionManager: SessionManager;
  private readonly tickMs: number;
  private readonly minTicksBeforeFire: number;
  private readonly maxAttempts: number;
  private readonly stateDir: string;
  private readonly noPersist: boolean;
  private readonly eventsLogPath: string;
  private readonly recoveryChannel: SessionRecoveryChannel | null;
  private readonly escalationEnabled: boolean;
  private readonly escalationTimeoutTicks: number;
  private readonly recoveryAuthority: RecoveryActuationAuthority | null;
  private readonly operatorStopEpoch: () => number;
  private readonly onUndeliverable: StuckInputSentinelOptions['onUndeliverable'];

  /** Per-session sticky state. Keyed by tmuxSession. */
  private readonly records: Map<string, SessionStuckRecord> = new Map();

  private intervalHandle: NodeJS.Timeout | null = null;
  /** The pass that is reading panes now; `stop` drops it, so a late answer fires nothing. */
  private pass: object | null = null;
  private degradationReportedOnce = false;
  /** Monotonic tick counter — drives the bounded escalation wait. */
  private tickCounter = 0;

  constructor(sessionManager: SessionManager, opts: StuckInputSentinelOptions) {
    this.sessionManager = sessionManager;
    this.tickMs = opts.tickMs ?? DEFAULT_TICK_MS;
    this.minTicksBeforeFire = opts.minTicksBeforeFire ?? DEFAULT_MIN_TICKS_BEFORE_FIRE;
    this.maxAttempts = opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    this.stateDir = opts.stateDir;
    this.noPersist = opts.noPersist ?? false;
    this.eventsLogPath = path.join(this.stateDir, 'stuck-input-events.jsonl');
    this.recoveryChannel = opts.recoveryChannel ?? null;
    this.escalationEnabled = opts.escalationEnabled ?? false;
    this.escalationTimeoutTicks = opts.escalationTimeoutTicks ?? 6;
    this.recoveryAuthority = opts.recoveryAuthority ?? null;
    this.operatorStopEpoch = opts.operatorStopEpoch ?? (() => 0);
    this.onUndeliverable = opts.onUndeliverable;
  }

  /**
   * Announce, exactly once per wedge, that the text at this prompt is not going
   * to be delivered. Signal-only: it writes the terminal row and hands the fact
   * to the consumer, which owns the attention item and any user-facing notice.
   * A throwing consumer must never take the sentinel's tick loop down with it.
   */
  private raiseUndeliverable(
    record: SessionStuckRecord, tmuxSession: string, stuckText: string, now: number, reason: string,
  ): void {
    if (record.undeliverableRaised) return;
    record.undeliverableRaised = true;
    const marker = this.sessionManager.getStrandedDraftMarker?.(tmuxSession);
    this.recordEvent({
      ts: new Date(now).toISOString(),
      session: tmuxSession,
      promptText: stuckText.slice(0, 200),
      attempt: record.attempts,
      action: 'undeliverable',
      outcome: 'gave-up',
      error: reason,
    });
    console.warn(`[StuckInputSentinel] UNDELIVERED input in "${tmuxSession}" — ${reason}. Text has been at the prompt for ${Math.round((now - record.firstSeenAt) / 1000)}s.`);
    if (marker?.text !== undefined && !isPersonsMessage(marker.text)) {
      // A letter or a note of our own: no person waits for it, so no person is told to send it again.
      DegradationReporter.getInstance().report({
        feature: 'StuckInputSentinel.undelivered',
        primary: 'A typed text is read by its session',
        fallback: 'Nothing is typed on top of it; later messages wait',
        reason,
        impact: `A text that is not from a person stands unsent in ${tmuxSession}`,
      });
      return;
    }
    try {
      this.onUndeliverable?.({
        tmuxSession,
        promptText: stuckText.slice(0, 200),
        reason,
        attempts: record.attempts,
        stuckSinceMs: now - record.firstSeenAt,
        conversationId: marker?.conversationId,
        deliveryId: marker?.deliveryId,
      });
    } catch (err) {
      console.error(`[StuckInputSentinel] onUndeliverable consumer threw for "${tmuxSession}": ${err instanceof Error ? err.message : err}`);
    }
  }

  start(): void {
    if (this.intervalHandle) return;
    this.intervalHandle = setInterval(() => {
      void this.runPass();
    }, this.tickMs);
    // Don't keep the event loop alive just for this sentinel.
    this.intervalHandle.unref?.();
  }

  /** The timer's tick: as `tick()`, but the server goes on working while tmux answers. */
  private async runPass(): Promise<void> {
    if (this.pass) return; // the last pass still reads
    const pass = {};
    this.pass = pass;
    try {
      this.tickCounter += 1;
      const running = this.sessionManager.listRunningSessions();
      // Before the reads: a session that starts while they run is not in this list and must keep its marker.
      this.dropGoneSessions(new Set(running.map((s) => s.tmuxSession)));
      // Only the first sighting can use a sample. A repeated prompt can lead
      // to a keypress, so it always gets its own current pane.
      const candidates = running.filter(s => !this.readOnlyForDraft(s.framework) && !this.records.has(s.tmuxSession));
      const observe = await this.sessionManager.observeScreens?.(candidates.map(s => s.tmuxSession));
      for (const { tmuxSession, framework } of running) {
        if (this.pass !== pass) return;
        const sample = !this.records.has(tmuxSession) && !this.sessionManager.getStrandedDraftMarker(tmuxSession)
          ? observe?.(tmuxSession, 30) : undefined;
        const pane = this.readOnlyForDraft(framework) ? undefined : sample ?? await this.sessionManager.captureOutputAsync(tmuxSession, 30);
        if (this.pass !== pass) return; // stopped while reading
        this.evaluateSession(tmuxSession, framework, pane);
      }
    } catch (err) {
      console.error(`[StuckInputSentinel] tick error: ${err instanceof Error ? err.message : err}`);
    } finally {
      if (this.pass === pass) this.pass = null;
    }
  }

  stop(): void {
    this.pass = null;
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  /**
   * One tick, reading each pane with a blocking call. For unit tests; production code uses start()/stop().
   *
   * Iterates running sessions, captures each pane, and decides whether the
   * session looks stuck. Fires one recovery action per stuck session per
   * tick (escalating across ticks).
   */
  tick(): void {
    this.tickCounter += 1;
    const running = this.sessionManager.listRunningSessions();
    const seenSessions = new Set<string>();

    for (const session of running) {
      const name = session.tmuxSession;
      seenSessions.add(name);
      this.evaluateSession(name, session.framework);
    }
    this.dropGoneSessions(seenSessions);
  }

  private dropGoneSessions(seenSessions: Set<string>): void {
    // GC: drop records for sessions that are no longer running.
    for (const key of this.records.keys()) {
      if (!seenSessions.has(key)) {
        this.records.delete(key);
      }
    }

    // GC: release stranded-draft markers for sessions that have gone away, so a
    // dead codex session's stranded marker can't linger in memory.
    for (const key of this.sessionManager.strandedDraftMarkerSessions()) {
      if (!seenSessions.has(key)) {
        this.sessionManager.clearStrandedDraftMarker(key);
      }
    }
  }

  /** A Codex composer is read only while a tracked draft waits; evaluateSession says why. */
  private readOnlyForDraft(framework?: string): boolean {
    return framework === 'codex-cli';
  }

  /** Evaluate a single tmux session for stuck-input recovery. `read`: its pane, when the caller has just read it. */
  private evaluateSession(tmuxSession: string, framework?: string, read?: string | null): void {
    const priorRecord = this.records.get(tmuxSession);
    // Codex's empty composer contains model-generated placeholder text that is
    // byte-indistinguishable from typed input once styling is stripped.  A
    // durable stranded-draft marker is therefore the ONLY authority to inspect
    // a Codex composer.  Besides preventing false Enter presses, this avoids a
    // pair of synchronous tmux probes for every idle Codex session on every
    // 10-second tick.  On hosts with thousands of global tmux sessions, each
    // such command can take hundreds of milliseconds and starve `/health`.
    const pendingBeforeCapture = this.sessionManager.getStrandedDraftMarker(tmuxSession);
    if (this.readOnlyForDraft(framework) && !pendingBeforeCapture) {
      this.finalizePendingRecovery(tmuxSession, priorRecord, 'no-tracked-draft');
      this.records.delete(tmuxSession);
      return;
    }
    let pane: string | null;
    try {
      pane = read !== undefined ? read
        : timedSync('StuckInputSentinel.captureOutput', () => this.sessionManager.captureOutput(tmuxSession, 30));
      // A pane that was read proves the session exists; only a missing one needs the second tmux start.
      if (!pane && !this.sessionManager.tmuxSessionExists(tmuxSession)) {
        this.finalizePendingRecovery(tmuxSession, priorRecord, 'session-gone');
        this.records.delete(tmuxSession);
        this.sessionManager.clearStrandedDraftMarker(tmuxSession);
        return;
      }
    } catch (err) {
      console.error(`[StuckInputSentinel] capture failed for "${tmuxSession}": ${err instanceof Error ? err.message : err}`);
      return;
    }
    if (!pane) return;

    // Refuse to fire Enter against a session that's actively working. Codex
    // shares Claude's "esc to interrupt" footer hint while a turn is in flight,
    // so this shared activity check is correct for both frameworks — we never
    // fire Enter mid-turn (which would interrupt work / premature-submit).
    if (this.isPaneActivelyWorking(pane)) {
      // A session that escalated and is now WORKING has recovered — clear its
      // pending tier-C request (the drain means the wedge cleared; the marker-
      // based detector won't re-enter handleEscalation once it's no longer stuck).
      this.finalizePendingRecovery(tmuxSession, priorRecord, 'recovered-working');
      this.records.delete(tmuxSession);
      return;
    }

    // Choose the detection strategy by framework. A codex session with a pending
    // injection marker uses MARKER-based detection: codex renders a dim
    // placeholder hint at an empty `›` prompt that is byte-identical to real
    // input once color is stripped, so the generic prompt-text reader would
    // false-fire on every idle codex session. The injected marker never equals
    // the placeholder. Everything else uses the generic `❯`-prompt reader.
    const pending = pendingBeforeCapture ?? this.sessionManager.getStrandedDraftMarker(tmuxSession);
    const codexMarker = pending && pending.framework === 'codex-cli' ? pending.marker : null;

    let stuckText: string | null;
    if (codexMarker) {
      const composer = this.sessionManager.trackedDraftComposerState?.(tmuxSession, pane)
        ?? (this.sessionManager.isMarkerStuckAtPrompt(pane, codexMarker) ? 'present' : 'cleared');
      if (composer === 'unknown') return;
      stuckText = composer === 'present' ? codexMarker : null;
    } else {
      // An open menu paints `❯` on its focused row. Nobody typed that row, and Enter would choose it:
      // no key, except on the two menus openMenu.ts knows.
      stuckText = menuForbidsEnter(pane) ? null : this.extractPromptText(pane);
    }

    if (!stuckText) {
      this.records.delete(tmuxSession);
      // The marker is no longer stuck at the `›` prompt → the codex message
      // submitted (or was cleared). Release the marker so we stop re-checking it.
      if (codexMarker) this.sessionManager.clearStrandedDraftMarker(tmuxSession);
      return;
    }

    const now = Date.now();
    const existing = this.records.get(tmuxSession);

    if (!existing || existing.lastPromptText !== stuckText) {
      // New content at the prompt — start tracking fresh.
      this.records.set(tmuxSession, {
        lastPromptText: stuckText,
        firstSeenAt: now,
        consecutiveTicks: 1,
        attempts: 0,
        exhausted: false,
        recoveryPhase: 'none',
        observedRecovery: this.sessionManager.strandedDraftRecoverySnapshot?.(tmuxSession) ?? undefined,
        observedOperatorStopEpoch: this.operatorStopEpoch(),
      });
      return;
    }

    // Same text as last tick.
    existing.consecutiveTicks += 1;

    if (existing.exhausted) return;
    if (existing.consecutiveTicks < this.minTicksBeforeFire) return;
    if (existing.attempts >= (pending?.presses ?? this.maxAttempts)) {
      this.sessionManager.markStrandedDraftExhausted?.(tmuxSession);
      // Every rung was sent and the text is STILL at an idle prompt, so it is
      // undelivered. Announce that before escalating: tier C is dark on most
      // installs, and its legacy branch just sets `exhausted = true`, which is
      // how a wedge used to end in silence.
      this.raiseUndeliverable(
        existing, tmuxSession, stuckText, now,
        `keypress ladder exhausted after ${existing.attempts} attempts; prompt unchanged`,
      );
      // Keypress ladder (tier A) exhausted. Either escalate to deeper-tier
      // recovery (tier C: cross-process server restart + replay request) when
      // enabled, or fall back to the legacy "mark exhausted, stop" behavior.
      this.handleEscalation(existing, tmuxSession, stuckText, now);
      return;
    }

    // F2 ghost-text exclusion: before pressing ANY key on the generic
    // `❯`-prompt path, verify the stuck text is REAL input (typed or injected)
    // and not the harness's dim-rendered, model-generated composer suggestion.
    // The codex marker path is exempt by construction — it only fires when the
    // exact text WE injected is stuck at the prompt (see the file header).
    // Escalation (the maxAttempts branch above) is unreachable for ghost text:
    // attempts only accrue through this gate, so four 'real' verdicts must
    // precede any tier-C request.
    if (!codexMarker) {
      const presentation = this.assessPromptTextPresentation(tmuxSession, stuckText);
      if (presentation !== 'real') {
        // 'ghost' is sticky: the suggestion is never pressable; a prompt-text
        // change resets the record. 'inconclusive' is transient: re-assess
        // next tick (a raced capture self-heals; a persistent failure keeps
        // failing toward NOT pressing keys).
        if (presentation === 'ghost') existing.exhausted = true;
        if (!existing.ghostSkipLogged) {
          existing.ghostSkipLogged = true;
          this.recordEvent({
            ts: new Date(now).toISOString(),
            session: tmuxSession,
            promptText: stuckText.slice(0, 200),
            attempt: existing.attempts,
            action: presentation === 'ghost' ? 'ghost-text-skip' : 'ghost-check-inconclusive',
            outcome: 'skipped',
          });
        }
        return;
      }
    }

    // Fire one recovery action and record it.
    const attempt = existing.attempts;
    const action = StuckInputSentinel.actionForAttempt(attempt);
    let outcome: StuckInputEvent['outcome'] = 'refused';
    let errMsg: string | undefined;
    try {
      const result = this.sessionManager.fireStuckInputRecovery(tmuxSession, attempt);
      if (result?.status === 'attempted') {
        outcome = 'fired';
        existing.attempts += 1;
      } else if (result?.status === 'effect-unknown') {
        // Once the effect boundary was crossed, the rung is permanently
        // consumed even though its outcome cannot be proven.
        outcome = 'effect-unknown';
        existing.attempts += 1;
        errMsg = result.reason;
      } else {
        outcome = 'refused';
        errMsg = result?.reason ?? 'recovery primitive returned no durable outcome';
      }
    } catch (err) {
      outcome = 'fire-error';
      errMsg = err instanceof Error ? err.message : String(err);
    }

    // A refusal means no key reached the pane, so it consumes no rung — but it
    // must still consume a BUDGET, or an impossible keypress is retried until
    // the session dies, silently (the 75,001-row loop). Give refusals the same
    // budget as the keypress ladder, then treat the ladder as spent so the
    // existing terminal path runs and the wedge is announced exactly once.
    // A newer message is mid-submit on this pane (CMT-2537): its own Enter is
    // about to land and will submit whatever is at the prompt. Nothing is wrong
    // and nothing was refused for a lasting reason, so it spends no budget and
    // writes no event; the next tick re-checks the pane. This cannot loop
    // forever: a pane is busy only while real messages submit, and its queue
    // is bounded (InjectionSequencer DEFAULT_PANE_QUEUE_DEPTH, ~15 s at most).
    // Likewise while the server shuts down, and when a menu opened or the screen could not be read in the
    // moment before the key: nothing is wrong with the message.
    if (outcome === 'refused' && isPassingKeyRefusal(errMsg)) return;
    if (outcome === 'refused') {
      existing.consecutiveRefusals = (existing.consecutiveRefusals ?? 0) + 1;
      const firstRefusal = !existing.refusalLogged;
      if (firstRefusal) existing.refusalLogged = true;
      if (firstRefusal) {
        this.recordEvent({
          ts: new Date(now).toISOString(),
          session: tmuxSession,
          promptText: stuckText.slice(0, 200),
          attempt,
          action,
          outcome,
          error: errMsg,
        });
      }
      if (existing.consecutiveRefusals >= this.maxAttempts) {
        this.raiseUndeliverable(existing, tmuxSession, stuckText, now, `recovery refused ${existing.consecutiveRefusals}x: ${errMsg ?? 'unknown'}`);
        this.sessionManager.markStrandedDraftExhausted?.(tmuxSession);
        this.handleEscalation(existing, tmuxSession, stuckText, now);
      }
      return;
    }
    existing.consecutiveRefusals = 0;
    existing.refusalLogged = false;

    this.recordEvent({
      ts: new Date(now).toISOString(),
      session: tmuxSession,
      promptText: stuckText.slice(0, 200),
      attempt,
      action,
      outcome,
      error: errMsg,
    });

    if ((outcome === 'fired' || outcome === 'effect-unknown') && !this.degradationReportedOnce) {
      this.degradationReportedOnce = true;
      DegradationReporter.getInstance().report({
        feature: 'StuckInputSentinel.recover',
        primary: 'Bracketed paste + Enter submits injected message',
        fallback: 'Persistent sentinel re-fires Enter after in-process verifyInjection window expired (covers server-restart cases)',
        reason: 'Prompt text persistent for ≥2 sentinel ticks with no activity indicator',
        // Reports what was DONE. The outcome is unknown at this point — the key
        // has only just been sent — and the next tick is what observes whether
        // the prompt cleared. A wedge that never clears ends in the
        // `undeliverable` row instead, which is the honest terminal state.
        impact: 'Recovery keypress sent (survives server restart); outcome observed on the following tick',
      });
    }
  }

  /** Pull the text after `❯` from the captured pane.
   *  Returns null if no ❯ line is found or the prompt is empty.
   *
   *  Public for unit tests; the live tick goes through evaluateSession. */
  extractPromptText(pane: string): string | null {
    return StuckInputSentinel.locatePromptText(pane.split('\n'))?.text ?? null;
  }

  /**
   * Locate the stuck prompt text within the pane's lines: which line holds it,
   * the column it starts at, and the trimmed text. This is extractPromptText's
   * engine, factored out so the ghost-text classifier can map the SAME
   * located characters onto an ANSI capture's per-character dim mask —
   * guaranteeing the styling verdict is about exactly the text the plain-frame
   * extraction saw, never a different region of the pane.
   */
  static locatePromptText(lines: string[]): { lineIdx: number; start: number; text: string } | null {
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (!line || !line.includes('❯')) continue;
      // Take everything after the LAST ❯ on the line, trimmed.
      const idx = line.lastIndexOf('❯');
      const after = line.slice(idx + 1);
      const text = after.trim();
      if (text.length > 0) {
        const start = idx + 1 + (after.length - after.trimStart().length);
        return { lineIdx: i, start, text };
      }
      // Empty prompt line — look at the immediately-following line for
      // wrapped multi-line input. If that's also empty, no stuck text.
      const next = lines[i + 1];
      if (next && next.trim().length > 0 && !StuckInputSentinel.isStatusLine(next)) {
        return {
          lineIdx: i + 1,
          start: next.length - next.trimStart().length,
          text: next.trim(),
        };
      }
      return null;
    }
    return null;
  }

  /**
   * F2 ghost-text gate: capture the SAME pane WITH ANSI escapes and classify
   * how the stuck text is rendered. Every failure path — no ANSI capture
   * support, capture returned null, capture threw — resolves to
   * 'inconclusive', which the caller treats as "do NOT press keys this tick".
   */
  private assessPromptTextPresentation(tmuxSession: string, expectedText: string): PromptTextPresentation {
    let ansiPane: string | null;
    try {
      ansiPane = this.sessionManager.captureOutputAnsi(tmuxSession, 30);
    } catch {
      return 'inconclusive';
    }
    if (!ansiPane) return 'inconclusive';
    return classifyPromptTextPresentation(ansiPane, expectedText);
  }

  /** True if the pane currently shows a Claude Code "working" indicator.
   *
   *  We deliberately use ONLY the footer activity hints (`esc to interrupt`,
   *  `ctrl+t to hide tasks`, `tokens · esc`). Claude Code shows these on the
   *  bottom status line ONLY when a turn is in progress, so they're a
   *  precise tell. We do NOT key on spinner glyphs at line-start (✻, ✶, etc.)
   *  because those persist as part of completed-turn markers like
   *  `✻ Brewed for 14m 11s` and `✻ Churned for 1m 16s` — past-tense renders
   *  that stay in the pane long after the turn finished and the agent went
   *  idle. Live reproduction on echo's 2026-05-11 stuck sessions
   *  (echo-qalatra, echo-exploring-slack-integration) showed both held a
   *  stale `✻ Brewed`/`Churned` line while genuinely idle. Including the
   *  glyph in the working-state check would silently exclude those sessions
   *  from recovery — the most user-visible cases of the bug we're closing.
   *
   *  A false-positive "working" (sentinel skips a session that's actually
   *  idle) leaves the user stuck. A false-negative "idle" (sentinel fires
   *  Enter while the agent is mid-turn) interrupts work. Choosing the
   *  precise tell on the right side: the footer hint is structurally only
   *  present mid-turn, so this can't double-fire against an active session.
   *
   *  Public for unit tests. */
  isPaneActivelyWorking(pane: string): boolean {
    if (ACTIVITY_INDICATORS.some(ind => pane.includes(ind))) return true;
    return false;
  }

  /** Heuristic: lines that look like Claude Code status/separator content
   *  rather than wrapped input. Used to avoid mistaking a separator for
   *  wrapped prompt text in locatePromptText. */
  private static isStatusLine(line: string): boolean {
    const t = line.trim();
    if (!t) return true;
    // Long runs of horizontal box-drawing chars are the input-box border.
    if (/^─+$/.test(t)) return true;
    // The "⏵⏵ bypass permissions" footer.
    if (t.startsWith('⏵⏵ ')) return true;
    return false;
  }

  /** Map attempt index → human-readable action name (matches
   *  SessionManager.fireStuckInputRecovery's escalation). */
  static actionForAttempt(attempt: number): StuckInputEvent['action'] {
    if (attempt === 0 || attempt === 1) return 'Enter';
    if (attempt === 2) return 'C-m';
    return 'Enter-sleep-Enter';
  }

  /**
   * Clear a session's in-flight tier-C recovery request when the session has
   * recovered out-of-band — it's now actively working (the wedge drained) or it
   * is gone. The sentinel is the sole writer of the request file, so it (not the
   * lifeline) does this cleanup. No-op unless a request is actually in flight.
   * This closes the "request lingers after a successful drain" path that the
   * stuck-detection branches would otherwise skip (they early-return before
   * handleEscalation ever reads the ack).
   */
  private finalizePendingRecovery(
    tmuxSession: string, record: SessionStuckRecord | undefined, reason: string,
  ): void {
    if (!record || record.recoveryPhase !== 'requested' || !this.recoveryChannel) return;
    this.recoveryChannel.clearRequest(tmuxSession);
    record.recoveryPhase = 'recovered';
    this.recordEvent({
      ts: new Date(Date.now()).toISOString(),
      session: tmuxSession,
      promptText: record.lastPromptText.slice(0, 200),
      attempt: record.attempts,
      action: 'escalate-recovered',
      outcome: 'recovered',
      tier: 'server-restart-replay',
      error: reason,
    });
  }

  /**
   * Deeper-tier escalation, invoked once the keypress ladder (tier A) is
   * exhausted but the prompt is still stuck. This is the codex session-wedge
   * SELF-recovery path: the sentinel (server process) cannot restart the server
   * itself — ServerSupervisor lives in the lifeline process — so it REQUESTS a
   * tier-C recovery (server restart + queue replay) through SessionRecoveryChannel
   * and the lifeline executes + acks. The sentinel here only signals, polls the
   * ack, verifies, and bounds the wait (no restart loop). Spec:
   * docs/specs/CODEX-SESSION-WEDGE-SELF-RECOVERY.md.
   *
   * Dark by default: with escalation disabled or no channel, this reproduces the
   * legacy behavior exactly (mark the record exhausted and stop).
   *
   * NOTE: a gentler server-side tier B (re-inject the full pending message before
   * requesting a restart) is a planned refinement; this first cut goes A→C.
   */
  private handleEscalation(
    record: SessionStuckRecord, tmuxSession: string, stuckText: string, now: number,
  ): void {
    const channel = this.recoveryChannel;
    if (!this.escalationEnabled || !channel || !this.recoveryAuthority) {
      record.exhausted = true; // legacy behavior
      return;
    }

    const isoNow = new Date(now).toISOString();
    const promptText = stuckText.slice(0, 200);

    if (record.recoveryPhase === 'none') {
      const observed = record.observedRecovery;
      const current = this.sessionManager.strandedDraftRecoverySnapshot?.(tmuxSession);
      if (!observed || !current) {
        record.exhausted = true;
        this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-failed', outcome: 'refused', tier: 'server-restart-replay', error: 'recovery-evidence-unavailable' });
        return;
      }
      const authoritySnapshot: RecoveryAuthoritySnapshot = {
        operatorStopEpoch: this.operatorStopEpoch(),
        observedOperatorStopEpoch: record.observedOperatorStopEpoch ?? 0,
        ownerEpoch: current.ownerEpoch,
        observedOwnerEpoch: observed.ownerEpoch,
        latestOrdinal: current.latestOrdinal,
        deliveryOrdinal: observed.deliveryOrdinal,
        sessionActive: false,
        incarnation: current.incarnation,
        observedIncarnation: observed.incarnation,
        deliveryExhausted: current.deliveryExhausted,
        breakerOpen: current.breakerOpen,
      };
      const authorized = this.recoveryAuthority.authorize({
        ...authoritySnapshot,
        conversationId: current.conversationId,
        deliveryId: current.deliveryId,
        now,
      });
      if (!authorized.ok) {
        record.exhausted = true;
        this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-failed', outcome: 'refused', tier: 'server-restart-replay', error: authorized.reason });
        return;
      }
      // First escalation — request tier C from the lifeline.
      const attemptId = `${tmuxSession}#${record.firstSeenAt}`;
      const tier: RecoveryTier = 'server-restart-replay';
      try {
        const published = this.recoveryAuthority.publish(authorized.capability.id, () => channel.requestRecovery({
          sessionId: tmuxSession,
          tier,
          reason: `keypress ladder exhausted (${this.maxAttempts} attempts); prompt still stuck`,
          observedAt: isoNow,
          attemptId,
          requestedBy: 'StuckInputSentinel',
        }), now);
        if (!published.ok || !published.requested) {
          record.exhausted = true;
          this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-failed', outcome: 'refused', tier, error: published.ok ? 'recovery-request-refused' : published.reason });
          return;
        }
        record.recoveryPhase = 'requested';
        record.recoveryAttemptId = attemptId;
        record.recoveryRequestedTick = this.tickCounter;
        this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-request', outcome: 'escalated', tier });
      } catch (err) {
        record.exhausted = true; // couldn't even emit the request — stop
        this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-request', outcome: 'fire-error', tier, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (record.recoveryPhase === 'requested') {
      // Poll the lifeline's ack for THIS attempt.
      const ack = channel.readAck(tmuxSession);
      if (ack && ack.attemptId === record.recoveryAttemptId) {
        if (ack.outcome === 'recovered') {
          record.recoveryPhase = 'recovered';
          record.exhausted = true; // terminal; a prompt-text change resets the record
          channel.clearRequest(tmuxSession);
          this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-recovered', outcome: 'recovered', tier: ack.tier });
          return;
        }
        if (ack.outcome === 'failed') {
          record.recoveryPhase = 'gave-up';
          record.exhausted = true;
          channel.clearRequest(tmuxSession);
          this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-failed', outcome: 'gave-up', tier: ack.tier });
          return;
        }
        // 'in-progress' → keep waiting (fall through to the bounded-wait check).
      }
      // Bounded wait: give up after escalationTimeoutTicks with no terminal ack,
      // so a never-acked request can't loop forever.
      const waited = this.tickCounter - (record.recoveryRequestedTick ?? this.tickCounter);
      if (waited >= this.escalationTimeoutTicks) {
        record.recoveryPhase = 'gave-up';
        record.exhausted = true;
        channel.clearRequest(tmuxSession);
        this.recordEvent({ ts: isoNow, session: tmuxSession, promptText, attempt: record.attempts, action: 'escalate-timeout', outcome: 'gave-up', tier: 'server-restart-replay' });
      }
      return;
    }

    // 'recovered' | 'gave-up' → terminal.
    record.exhausted = true;
  }

  /** Append one event row to the JSONL log. Best-effort. */
  private recordEvent(event: StuckInputEvent): void {
    if (this.noPersist) return;
    try {
      fs.mkdirSync(this.stateDir, { recursive: true });
      fs.appendFileSync(this.eventsLogPath, JSON.stringify(event) + '\n');
    } catch (err) {
      console.error(`[StuckInputSentinel] failed to persist event: ${err instanceof Error ? err.message : err}`);
    }
  }

  /**
   * Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §4.1, internal P4): has the Enter escalation
   * for this session's current stuck text run its full course? The end of the keypress ladder (tier A); where tier C is
   * enabled, finished means tier C resolved or failed. A ghost suggestion is never a finished escalation.
   */
  escalationFinished(tmuxSession: string): boolean {
    const r = this.records.get(tmuxSession);
    // A ghost suggestion is exhausted with no rung sent, so the attempts check already excludes it.
    // Tier C resolved or failed; or it could not even be requested (no channel, no evidence, a refused send): finished.
    return !!r && r.attempts >= this.maxAttempts
      && (r.recoveryPhase === 'recovered' || r.recoveryPhase === 'gave-up' || (r.exhausted && r.recoveryPhase === 'none'));
  }

  /** The Claude prompt-line reader, exported for Project Momentum S10's input reads (§4.1). */
  static readPromptLine(pane: string): string | null {
    return StuckInputSentinel.locatePromptText(pane.split('\n'))?.text ?? null;
  }

  /** Test helper: read the in-memory record for a session. */
  getRecordForTest(tmuxSession: string): SessionStuckRecord | undefined {
    return this.records.get(tmuxSession);
  }

  /** Test helper: clear all in-memory state. */
  resetForTest(): void {
    this.records.clear();
    this.degradationReportedOnce = false;
  }
}
