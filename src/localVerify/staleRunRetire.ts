/**
 * Retiring a local pull-request run whose base moved, and the operator's cancel of one exact run.
 *
 * Pure helpers only: LocalVerifyService owns every read, write and signal. Kept apart so the
 * rules can be read (and tested) without the service.
 */
import crypto from 'node:crypto';

/**
 * The non-secret name of one run attempt. The attempt token itself opens the loopback helper
 * proxy, so it is never shown; this hash names the same attempt and proves nothing.
 */
export function attemptRef(token: string): string {
  return crypto.createHash('sha256').update(`local-verify-attempt-ref:${token}`).digest('hex').slice(0, 16);
}

export const ATTEMPT_REF_RE = /^[0-9a-f]{16}$/;

/** The parts of a running entry the retirement rule reads. */
export interface RetireCandidate {
  kind?: 'main';
  baseRefName: string;
  baseSha: string;
  stack?: unknown;
  peerAttempt?: unknown;
  preflightReplay?: boolean;
  smallPeerTrial?: unknown;
}

/**
 * Why a running entry is never retired when main moves (null: it may be, once its tested base
 * tree is proven to differ from the new main's tree). Only an ordinary local PR run against
 * protected main qualifies: a `main` check, a stacked start, a peer's attempt, and a replayed
 * or trial run carry pinned semantics a fresh-base replacement cannot reproduce.
 */
export function retireExclusion(e: RetireCandidate, opts: { trial: boolean; newMain: string }): string | null {
  if (e.kind === 'main') return 'main-check';
  if (e.baseRefName !== 'main') return 'not-main-base';
  if (e.stack) return 'stacked';
  if (e.peerAttempt) return 'peer-attempt';
  if (e.preflightReplay) return 'preflight-replay';
  if (e.smallPeerTrial || opts.trial) return 'trial';
  if (e.baseSha === opts.newMain) return 'base-current';
  return null;
}

/**
 * The tree rule shared with the merge hand-off: a run whose tested base TREE equals the new
 * main's tree is still exactly what would merge, so it keeps running. Unknown trees keep it too.
 */
export function treeVerdict(testedBaseTree: string | null | undefined, mainTree: string | null | undefined): 'differs' | 'equal' | 'unreadable' {
  if (!testedBaseTree || !mainTree) return 'unreadable';
  return testedBaseTree === mainTree ? 'equal' : 'differs';
}
