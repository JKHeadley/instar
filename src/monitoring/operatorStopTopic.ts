/**
 * operatorStopTopic — shared pieces of a one-conversation emergency stop
 * (spec: reaper-open-work-revival-cmt2813.md, D1.2 / D1.4 / D1.5).
 *
 * - `normalizeStopTopicId` is the ONE topic validator both sentinel stop paths
 *   use (the lifeline forward in routes.ts and the server-polling hooks in
 *   server.ts). A topic that does not normalize skips every per-topic cleanup
 *   step AND the stop recorder, so a bad value can never reach a file path or
 *   be recorded as a global (`null`) stop. CMT-2930 reuses it for the
 *   `/autonomous/sessions/:topic/stop` route.
 * - `yieldSafetyCommitmentKey` builds the resume queue's own follow-up
 *   commitment key from `topicStableKey`, so the producer (the drainer's
 *   `onWorktreeRevival`) and the stop-time withdrawal can never drift apart.
 * - `withdrawYieldSafetyCommitments` withdraws exactly that commitment for the
 *   stopped topic and nothing else.
 */

import { topicStableKey } from './ResumeQueue.js';

/** Digits only, no leading zero, at most 16 digits (safe-integer check follows). */
const TOPIC_DIGITS = /^[1-9]\d{0,15}$/;

/**
 * Normalize a sentinel stop's topic id. Accepts a positive safe-integer number,
 * or a string of digits matching `^[1-9]\d{0,15}$` whose numeric value is a
 * safe integer. Everything else (`true`, `"0x10"`, `"9007199254740993"`, `0`,
 * negatives, fractions, `NaN`, `null`) returns `null`.
 */
export function normalizeStopTopicId(topicId: unknown): number | null {
  if (typeof topicId === 'number') {
    return Number.isSafeInteger(topicId) && topicId > 0 ? topicId : null;
  }
  if (typeof topicId === 'string') {
    if (!TOPIC_DIGITS.test(topicId)) return null;
    const n = Number(topicId);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

/** The resume queue's own follow-up commitment key for a topic. */
export function yieldSafetyCommitmentKey(topicId: number): string {
  return `yield-safety:${topicStableKey(topicId)}`;
}

/** The minimal CommitmentTracker surface the withdrawal needs. */
export interface YieldSafetyCommitmentSource {
  getActive(): ReadonlyArray<{ id: string; externalKey?: string; topicId?: number }>;
  withdraw(id: string, reason: string): boolean;
}

export const OPERATOR_STOP_WITHDRAW_REASON = 'operator emergency stop';

/**
 * Withdraw every ACTIVE commitment whose `externalKey` equals the topic's
 * yield-safety key exactly AND whose `topicId` is that topic. A commitment on
 * another topic that happens to carry this key survives, as does a longer id
 * (`yield-safety:topic:41` never matches topic 4). Returns how many were
 * withdrawn. Throws only if the tracker throws (callers run it in their own
 * `try` and treat a throw as custody unknown).
 */
export function withdrawYieldSafetyCommitments(tracker: YieldSafetyCommitmentSource, topicId: number): number {
  const key = yieldSafetyCommitmentKey(topicId);
  let withdrawn = 0;
  for (const c of tracker.getActive()) {
    if (c.externalKey !== key || c.topicId !== topicId) continue;
    if (tracker.withdraw(c.id, OPERATOR_STOP_WITHDRAW_REASON)) withdrawn++;
  }
  return withdrawn;
}
