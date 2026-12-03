/**
 * Scope Coherence Tracker
 *
 * Tracks implementation depth and determines when agents need to
 * zoom out and check the big picture. Born from Dawn's 232nd Lesson:
 * "Implementation depth narrows scope."
 *
 * The pattern: When agents are deep in code (Edit/Write/Bash), their
 * perception narrows to what's in front of them. They stop seeing
 * the system the code lives in. A spec exists — but is never read.
 *
 * This tracker counts implementation-focused tool calls and decrements
 * when scope-checking actions occur (reading specs, docs, proposals).
 * When depth exceeds a threshold, it signals that a checkpoint should fire.
 *
 * Per session (docs/specs/scope-coherence-per-session.md): every method takes a
 * session id, and each session's count lives in its own small files under
 * <instarDir>/state/scope-coherence/<machine>/. The rule lists and the pure
 * state step come from scopeCoherenceRules.ts, shared with the generated hooks.
 * Credit: outside pull request #133 (brianjones) found the shared counter.
 */

import type { StateManager } from './StateManager.js';
import { mergeDefaults } from './mergeDefaults.js';
import {
  SCOPE_COHERENCE_LIMITS,
  applyToolEvent,
  isScopeDocument as rulesIsScopeDocument,
  isValidSessionId,
  type MachineDirResolution,
} from './scopeCoherenceRules.js';
import {
  ScopeCoherenceStore,
  effectiveCheckpoint,
  type ScopeSessionDetail,
  type ScopeSummary,
} from './ScopeCoherenceStore.js';

// ── Types ────────────────────────────────────────────────────────────

/** Per-session detail, as returned by GET /scope-coherence?sessionId=… */
export type ScopeCoherenceState = ScopeSessionDetail;

export interface CheckpointResult {
  /** Whether to trigger the checkpoint */
  trigger: boolean;
  /** Depth at time of check */
  depth: number;
  /** Number of previous dismissals */
  dismissals: number;
  /** Why it didn't trigger (if trigger=false) */
  skipReason?: string;
}

export interface ScopeCoherenceConfig {
  /** Implementation depth threshold before triggering (default: 20) */
  depthThreshold?: number;
  /** Cooldown between checkpoint prompts in minutes (default: 30) */
  cooldownMinutes?: number;
  /** Minimum session age before first trigger in minutes (default: 5) */
  minSessionAgeMinutes?: number;
}

export type RecordOutcome =
  | { ok: true; state: ScopeSessionDetail }
  | { ok: false; reason: 'invalid-session-id' | 'identity-unavailable' | 'session-cap' };

const DEFAULT_CONFIG: Required<ScopeCoherenceConfig> = {
  depthThreshold: SCOPE_COHERENCE_LIMITS.depthThreshold,
  cooldownMinutes: SCOPE_COHERENCE_LIMITS.cooldownMinutes,
  minSessionAgeMinutes: SCOPE_COHERENCE_LIMITS.minSessionAgeMinutes,
};

// ── Tracker ──────────────────────────────────────────────────────────

export class ScopeCoherenceTracker {
  private config: Required<ScopeCoherenceConfig>;
  readonly store: ScopeCoherenceStore;
  private readonly now: () => number;

  constructor(
    state: StateManager | { baseDir: string },
    config?: ScopeCoherenceConfig,
    opts?: { store?: ScopeCoherenceStore; now?: () => number },
  ) {
    this.config = mergeDefaults(DEFAULT_CONFIG, config);
    this.now = opts?.now ?? (() => Date.now());
    this.store = opts?.store ?? new ScopeCoherenceStore({ instarDir: state.baseDir, now: this.now });
  }

  /** The machine directory this machine writes under, or the reason writes are skipped. */
  resolve(): MachineDirResolution {
    return this.store.resolve();
  }

  /** Record a tool action for one session (POST /scope-coherence/record). */
  recordAction(sessionId: string, toolName: string, toolInput: Record<string, unknown> = {}): RecordOutcome {
    if (!isValidSessionId(sessionId)) return { ok: false, reason: 'invalid-session-id' };
    const res = this.resolve();
    if (!res.machine) return { ok: false, reason: 'identity-unavailable' };
    const prev = this.store.readCollector(res.machine, sessionId);
    const nowIso = new Date(this.now()).toISOString();
    const step = applyToolEvent(prev, toolName, toolInput, nowIso);
    if (step.changed && step.state) {
      const written = this.store.writeCollector(res.machine, sessionId, step.state, prev === null);
      if (!written) return { ok: false, reason: 'session-cap' };
    }
    return { ok: true, state: this.store.detail(res.machine, sessionId) };
  }

  /** Read-only: whether the checkpoint would fire for this session now. */
  shouldTriggerCheckpoint(sessionId: string): CheckpointResult {
    const res = this.resolve();
    const c = res.machine ? this.store.readCollector(res.machine, sessionId) : null;
    const k = res.machine ? this.store.readCheckpoint(res.machine, sessionId) : null;
    const cooldown = effectiveCheckpoint(k, c?.resetAt ?? null);
    const depth = c?.implementationDepth ?? 0;
    const dismissals = cooldown.checkpointsDismissed;
    const now = this.now();
    if (depth < this.config.depthThreshold) {
      return { trigger: false, depth, dismissals, skipReason: 'below_threshold' };
    }
    if (cooldown.lastCheckpointPrompt
      && now - Date.parse(cooldown.lastCheckpointPrompt) < this.config.cooldownMinutes * 60_000) {
      return { trigger: false, depth, dismissals, skipReason: 'cooldown' };
    }
    if (c?.sessionStart && now - Date.parse(c.sessionStart) < this.config.minSessionAgeMinutes * 60_000) {
      return { trigger: false, depth, dismissals, skipReason: 'session_too_young' };
    }
    return { trigger: true, depth, dismissals };
  }

  /** Reset one session's existing files (never creates one). */
  reset(sessionId: string): { ok: true; reset: { collector: boolean; checkpoint: boolean } } | { ok: false; reason: 'invalid-session-id' | 'identity-unavailable' } {
    if (!isValidSessionId(sessionId)) return { ok: false, reason: 'invalid-session-id' };
    const res = this.resolve();
    if (!res.machine) return { ok: false, reason: 'identity-unavailable' };
    return { ok: true, reset: this.store.reset(res.machine, sessionId) };
  }

  /** Per-session detail (GET /scope-coherence?sessionId=…). */
  getState(sessionId: string): ScopeSessionDetail {
    return this.store.detail(this.resolve().machine, sessionId);
  }

  /** This machine's summary (GET /scope-coherence). */
  summary(): Promise<ScopeSummary> {
    return this.store.summary();
  }

  /** Check if a file path looks like a design/scope document. */
  isScopeDocument(filePath: string): boolean {
    return rulesIsScopeDocument(filePath);
  }
}
