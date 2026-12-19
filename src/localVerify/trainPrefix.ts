/**
 * Predict a chain of merges of independently admitted heads. This is a plan only.
 * The coordinator owns admission, slot reservations, and proof of each passing run.
 * No synthetic commit may replace the actual protected branch in a landing check.
 */
import { isDeepStrictEqual } from 'node:util';
import { isValidPr, isValidSha } from './record.js';

export interface TrainCar {
  readonly pr: number;
  readonly headSha: string;
}

export interface TrainSnapshot {
  readonly mainSha: string;
  readonly cars: readonly TrainCar[];
  readonly leaseEpoch: number;
  readonly leaseHolder: string;
  readonly policyHash: string;
  readonly verifierVersion: string;
}

export interface TrainStep extends TrainCar {
  readonly baseSha: string;
  readonly tree: string;
  readonly commit: string;
}

export interface TrainPlan extends TrainSnapshot {
  readonly prefix: readonly TrainStep[];
}

import type { RunDegradation } from './orchestrator.js';

// Use the server's reporter or the run child's existing delivery channel.
// Reporting must never change a refused proof into a successful one.
export function sendToDegradationReporter(
  report: ((event: RunDegradation) => void) | undefined, primary: string, fallback: string,
): void {
  try {
    report?.({ feature: 'local-verify-' + primary, primary, fallback,
      reason: 'Verification could not complete the check for ' + primary + '.',
      impact: 'Work may wait for a fresh check. Inspect the local verification log.' });
  } catch {
    console.warn('Local verification could not record the failed check for ' + primary);
  }
}

export interface TrainDeps {
  onDegradation?: (event: RunDegradation) => void;
  /** Return a deterministic two-parent commit and its tree, or null on conflict or missing objects. */
  mergeTree(baseSha: string, headSha: string): Promise<{ tree: string; commit: string } | null>;
  /** Check the current lease, main observation, heads, eligibility and ownership after every wait. */
  isCurrent(snapshot: TrainSnapshot): boolean;
}

export interface TrainLanding extends TrainCar {
  readonly commit: string;
  readonly parentSha: string;
  readonly tree: string;
}

function objectId(x: unknown): x is string {
  return isValidSha(x) && x !== '0'.repeat(40);
}

function pins(snapshot: TrainSnapshot): TrainSnapshot | null {
  if (!snapshot || !objectId(snapshot.mainSha) || !Array.isArray(snapshot.cars) || snapshot.cars.length < 2
    || !Number.isSafeInteger(snapshot.leaseEpoch) || snapshot.leaseEpoch < 0
    || typeof snapshot.leaseHolder !== 'string' || !snapshot.leaseHolder.trim()
    || typeof snapshot.policyHash !== 'string' || !/^[a-f0-9]{64}$/.test(snapshot.policyHash)
    || typeof snapshot.verifierVersion !== 'string' || !snapshot.verifierVersion.trim()) return null;
  const cars: TrainCar[] = [];
  const prs = new Set<number>();
  const heads = new Set([snapshot.mainSha]);
  for (const car of snapshot.cars) {
    if (!car || !isValidPr(car.pr) || !objectId(car.headSha) || prs.has(car.pr) || heads.has(car.headSha)) return null;
    prs.add(car.pr);
    heads.add(car.headSha);
    cars.push(Object.freeze({ pr: car.pr, headSha: car.headSha }));
  }
  const { mainSha, leaseEpoch, leaseHolder, policyHash, verifierVersion } = snapshot;
  return Object.freeze({ mainSha, leaseEpoch, leaseHolder, policyHash, verifierVersion, cars: Object.freeze(cars) });
}

/** Discard the entire plan on failure. In particular, a successful first merge never reserves a partial train. */
export async function planTrainPrefix(snapshot: TrainSnapshot, deps: TrainDeps): Promise<TrainPlan | null> {
  try {
    const pinned = pins(snapshot);
    if (!pinned || deps.isCurrent(pinned) !== true) return null;
    const prefix: TrainStep[] = [];
    const objects = new Set([pinned.mainSha, ...pinned.cars.map(c => c.headSha)]);
    let baseSha = pinned.mainSha;
    for (const car of pinned.cars) {
      const merge = await deps.mergeTree(baseSha, car.headSha);
      if (deps.isCurrent(pinned) !== true || !merge) return null;
      const { tree, commit } = merge;
      if (!objectId(tree) || !objectId(commit) || tree === commit || objects.has(tree) || objects.has(commit)) return null;
      objects.add(tree);
      objects.add(commit);
      prefix.push(Object.freeze({ ...car, baseSha, tree, commit }));
      baseSha = commit;
    }
    return Object.freeze({ ...pinned, prefix: Object.freeze(prefix) });
  } catch {
    sendToDegradationReporter(deps?.onDegradation, 'ordered merge planning', 'refuse the ordered result');
    return null; // An unreadable merge or reservation state cannot authorize any prefix.
  }
}

/** Only compare a stored JSON value to a freshly planned chain. Never dispatch the stored object. */
export function sameTrainPlan(trusted: TrainPlan, candidate: unknown): boolean {
  return isDeepStrictEqual(trusted, candidate);
}

export async function recomputeTrainPlan(snapshot: TrainSnapshot, candidate: unknown, deps: TrainDeps): Promise<TrainPlan | null> {
  const plan = await planTrainPrefix(snapshot, deps);
  try {
    return plan && deps.isCurrent(plan) === true && sameTrainPlan(plan, candidate) ? plan : null;
  } catch {
    sendToDegradationReporter(deps?.onDegradation, 'reservation validation', 'refuse the ordered result');
    return null; // The reservation must still be live when the recomputation returns.
  }
}

/**
 * Check only the direct, exact-tree case. The caller supplies independently proven
 * landings in first-parent order and the remaining reservations. A release or other
 * intervening commit requires separate evidence and cannot skip a link here.
 */
export function validateTrainAdvance(plan: TrainPlan, landed: readonly TrainLanding[], current: TrainSnapshot): boolean {
  if (!plan || !current || !Array.isArray(landed) || !Array.isArray(current.cars)
    || plan.leaseEpoch !== current.leaseEpoch || plan.leaseHolder !== current.leaseHolder
    || plan.policyHash !== current.policyHash || plan.verifierVersion !== current.verifierVersion
    || plan.prefix.length !== plan.cars.length || landed.length + current.cars.length !== plan.prefix.length) return false;
  let parent = plan.mainSha;
  const seen = new Set([parent]);
  for (let i = 0; i < plan.prefix.length; i++) {
    const step = plan.prefix[i];
    const car = i < landed.length ? landed[i] : current.cars[i - landed.length];
    if (!step || !car || step.pr !== car.pr || step.headSha !== car.headSha) return false;
    if (i < landed.length) {
      const actual = landed[i];
      if (actual.parentSha !== parent || actual.tree !== step.tree || !objectId(actual.commit) || seen.has(actual.commit)) return false;
      parent = actual.commit;
      seen.add(parent);
    }
  }
  return current.mainSha === parent;
}
