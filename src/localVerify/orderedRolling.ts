import { createHash } from 'node:crypto';
import type { LocalVerifyRecord } from './record.js';
import type { QueueEntry } from './LocalVerifyService.js';
import type { RemoteMarker } from './peer.js';
import { ordinaryTrainEntry, validOrdered } from './trainDispatch.js';
import { isValidPr, isValidSha } from './record.js';
import { sameTrainPlan, validateTrainAdvance, type TrainLanding, type TrainPlan } from './trainPrefix.js';

/** Queue is in normal priority order after the accepted leader. No skipping. */
export function rollingWindow(parent: RemoteMarker, queue: readonly QueueEntry[], predecessors: number): QueueEntry[] | null {
  if (parent.state !== 'accepted' || ![1, 2, 3].includes(predecessors) || queue.length < predecessors) return null;
  const { pr, headSha, baseSha } = parent.dispatched;
  const batch = queue.slice(0, predecessors);
  const prs = new Set([pr]);
  const heads = new Set([headSha, baseSha]);
  for (const e of batch) {
    if (!e || !ordinaryTrainEntry(e) || e.baseSha !== baseSha || !isValidPr(e.pr) ||
        !isValidSha(e.headSha) || prs.has(e.pr) || heads.has(e.headSha)) return null;
    prs.add(e.pr);
    heads.add(e.headSha);
  }
  return batch;
}

/** read must confirm the exact merged PR and head AT that commit and return
 * the commit's first parent and tree. Final caller also checks current ownership,
 * signed full results, the live preview and lease after the final await. */
export async function rollingProof(plan: TrainPlan, main: string,
  read: (pr: number, head: string, commit: string) => Promise<{ parentSha: string; tree: string } | null>): Promise<boolean> {
  if (!Array.isArray(plan?.cars) || !Array.isArray(plan.prefix) || ![2, 3, 4].includes(plan.cars.length)) return false;
  const pinned: TrainPlan = structuredClone(plan);
  const first = pinned.cars[0], next = pinned.cars.at(-1);
  if (!first || !next || !isValidSha(main) ||
      !validOrdered(pinned, first.pr, first.headSha, next.pr, next.headSha, pinned.mainSha)) return false;
  const landed: TrainLanding[] = [];
  let commit = main;
  for (let i = pinned.cars.length - 2; i >= 0; --i) {
    const car = pinned.cars[i];
    const fact = await read(car.pr, car.headSha, commit);
    if (!fact || fact.tree !== pinned.prefix[i].tree || !isValidSha(fact.parentSha)) return false;
    landed.unshift({ ...car, commit, parentSha: fact.parentSha, tree: fact.tree });
    commit = fact.parentSha;
  }
  return sameTrainPlan(pinned, plan) && validateTrainAdvance(pinned, landed, { ...pinned, mainSha: main, cars: [next] });
}

export function rollingDecision(input: {
  invalid: boolean; retired: boolean; helperExited: boolean; helperResult: 'unknown' | 'passed' | 'failed';
  atFront: boolean; independentEligible: boolean; takeoverRequired: boolean;
}) {
  if (input.retired) return input.helperExited ? 'solo' : 'await-exit';
  if (input.invalid || input.takeoverRequired || input.helperResult === 'failed') return 'retire';
  if (!input.atFront) return 'advance';
  if (input.helperExited && input.helperResult === 'passed') return 'prove';
  if (input.independentEligible) return 'independent';
  return 'wait';
}


// Receipts carry file-level failure sets. Never treat missing or truncated
// evidence as the same failure, or claim matching individual assertions.
function signature(r: LocalVerifyRecord) {
  if (r.outcome !== 'failure' || !r.failedFiles?.length || r.rerunCutOff?.length) return null;
  return createHash('sha256').update(JSON.stringify([...r.failedFiles].sort())).digest('hex');
}

export function classifySolo(failed: LocalVerifyRecord, solo: LocalVerifyRecord) {
  if (failed.outcome !== 'failure' || !failed.attempt?.id || !solo.attempt?.id ||
      failed.attempt.id === solo.attempt.id || failed.repo !== solo.repo || failed.pr !== solo.pr ||
      !failed.mergeTree || !solo.mergeTree || !failed.verifierVersion || !failed.policyHash) return 'unknown';
  if (failed.headSha !== solo.headSha || failed.mergeTree !== solo.mergeTree ||
      failed.verifierVersion !== solo.verifierVersion || failed.policyHash !== solo.policyHash) return 'changed-inputs';
  if (solo.outcome === 'success') return 'clean-repeat';
  const from = signature(failed), to = signature(solo);
  return !from || !to ? 'unknown' : from === to ? 'same-failed-files' : 'different-failed-files';
}

export function soloEvidence(plan: TrainPlan, failed: LocalVerifyRecord, solo: LocalVerifyRecord) {
  const describe = (r: LocalVerifyRecord) => ({
    attemptId: r.attempt?.id ?? null, head: r.headSha, tree: r.mergeTree, verifier: r.verifierVersion,
    policy: r.policyHash, outcome: r.outcome, failedFilesDigest: signature(r),
  });
  return {
    kind: 'ordered-solo-repeat' as const, predecessors: plan.cars.slice(0, -1),
    predictedParentTree: plan.prefix.at(-2)!.tree, speculative: describe(failed),
    actualMain: solo.baseSha, solo: describe(solo), category: classifySolo(failed, solo),
  };
}
