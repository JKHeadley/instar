/**
 * Per-peer deadline scale (docs/specs/local-verify-per-peer-lane-limit.md, D1).
 *
 * A peer entry may carry `deadlineScale` in [1, 2]. A scaled attempt is held to the hang limits
 * below, which are the constants multiplied by the scale; nothing clamps over the allowed range.
 * The constants themselves (`LOCAL_VERIFY_DEADLINES`) and so the policy hash are unchanged: a
 * deadline hit yields `error`, never pass or fail, so the scale is not a verdict input.
 *
 * Scaled: lanes, buildLint, npmCi, totalActiveMs, the peer run bound (`maxRunMs`).
 * Not scaled: fetch, git steps, preflight, in-place waits, the restart-through backstop. A scaled
 * attempt is never restart-through eligible, so its scaled run bound is its single deadline.
 */
import { LOCAL_VERIFY_DEADLINES, type LocalVerifyDeadlines } from './policy.js';
import type { LaneName } from './inventory.js';

export const DEADLINE_SCALE_MIN = 1;
export const DEADLINE_SCALE_MAX = 2;

/** One poll interval of the coordinator, folded into the per-attempt restart hold. */
export const PEER_HOLD_POLL_MS = 60_000;
/** Time allowed after a run's end to import its signed result (receipt grace). */
export const PEER_IMPORT_GRACE_MS = 5 * 60_000;

/** The unscaled peer run bound; mirrors `PEER_LIMITS.maxRunMs` (pinned equal by a test). */
export const BASE_PEER_MAX_RUN_MS = 60 * 60_000;

/** True for a finite number in [1, 2]. Absence (undefined) is handled by callers as 1. */
export function isValidDeadlineScale(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= DEADLINE_SCALE_MIN && v <= DEADLINE_SCALE_MAX;
}

export interface ScaledPeerLimits {
  scale: number;
  deadlines: LocalVerifyDeadlines;
  maxRunMs: number;
}

/**
 * The effective limits for an attempt held to `scale`. Throws on an out-of-range scale: every
 * carrier validates before calling, so reaching here with a bad value is a programming error.
 */
export function scaledPeerLimits(scale: number = DEADLINE_SCALE_MIN): ScaledPeerLimits {
  if (!isValidDeadlineScale(scale)) throw new RangeError(`deadlineScale out of range: ${String(scale)}`);
  const d = LOCAL_VERIFY_DEADLINES;
  const lanes = {} as Record<LaneName, number>;
  for (const [lane, ms] of Object.entries(d.lanes) as Array<[LaneName, number]>) lanes[lane] = Math.round(ms * scale);
  return {
    scale,
    deadlines: Object.freeze({
      fetchMs: d.fetchMs,
      npmCiMs: Math.round(d.npmCiMs * scale),
      buildLintMs: Math.round(d.buildLintMs * scale),
      lanes: Object.freeze(lanes),
      totalActiveMs: Math.round(d.totalActiveMs * scale),
      gitStepMs: d.gitStepMs,
    }),
    maxRunMs: Math.round(BASE_PEER_MAX_RUN_MS * scale),
  };
}

/** A carrier's scale: a valid value in [1, 2], else 1 (absent or malformed never scales). */
export function carrierScale(v: { deadlineScale?: unknown } | null | undefined): number {
  const s = v?.deadlineScale;
  return isValidDeadlineScale(s) ? s : DEADLINE_SCALE_MIN;
}

/** The per-attempt coordinator restart hold: run bound + import grace + one poll. */
export function peerAttemptHoldUntil(sentAt: number, scale: number = DEADLINE_SCALE_MIN): number {
  return sentAt + scaledPeerLimits(scale).maxRunMs + PEER_IMPORT_GRACE_MS + PEER_HOLD_POLL_MS;
}

/** Field-by-field equality of two effective deadline sets (the import check). */
export function sameEffectiveLimits(a: LocalVerifyDeadlines, b: LocalVerifyDeadlines): boolean {
  if (a.fetchMs !== b.fetchMs || a.npmCiMs !== b.npmCiMs || a.buildLintMs !== b.buildLintMs) return false;
  if (a.totalActiveMs !== b.totalActiveMs || a.gitStepMs !== b.gitStepMs) return false;
  const la = Object.keys(a.lanes).sort();
  const lb = Object.keys(b.lanes).sort();
  if (la.join(',') !== lb.join(',')) return false;
  return la.every((k) => a.lanes[k as LaneName] === b.lanes[k as LaneName]);
}
