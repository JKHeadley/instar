import type { QueueEntry } from './LocalVerifyService.js';
import type { PeerHealth } from './peer.js';
import { peerHealthy } from './peer.js';
import { isValidPr, isValidSha } from './record.js';
import type { TrainPlan } from './trainPrefix.js';

export function trainPolicy(raw: unknown) {
  const t = (raw as {train?:{ enabled?:unknown; machineId?:unknown; predict?:unknown }} | null)?.train;
  if (t?.enabled !== true || typeof t.machineId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(t.machineId)) return null;
  return { machineId: t.machineId, predict: t.predict === true };
}

export function ordinaryTrainEntry(e: QueueEntry): boolean {
  return e.kind !== 'main' && e.baseRefName === 'main' && !e.stack && !e.resumeFirst
    && !e.preflightReplay && !e.preflightBypassRetry && !e.ruleTestsBypassRetry
    && !e.peerAttempt && !e.explicitRerun && !e.interruptions && !e.errorRetries && !e.attempts
    && !e.remoteAttempts && !e.remote;
}

export function trainPeerReady(h: PeerHealth | undefined, now: number, verifier: string, policy: string): boolean {
  const s = h?.status;
  return !!h && !!s && s.enabled !== false && !s.smallPeerTrial && !h.consecutiveFailures
    && peerHealthy(h, now) && now >= h.statusAt && now - h.statusAt <= 90_000
    && s.verifierVersion === verifier && s.policyHash === policy && (!s.slotBusy || !!s.inFlight);
}

// Structural check only. Workers must reconstruct both commits.
export function validPair(v: unknown, basePr: number, baseHead: string, pr: number, head: string, main: string): v is TrainPlan {
  const p = v as TrainPlan | null;
  if (!p || !Array.isArray(p.cars) || !Array.isArray(p.prefix) || p.cars.length !== 2 || p.prefix.length !== 2
    || !Number.isSafeInteger(p.leaseEpoch) || p.leaseEpoch < 0 || typeof p.leaseHolder !== 'string' || !p.leaseHolder
    || typeof p.policyHash !== 'string' || !/^[0-9a-f]{64}$/.test(p.policyHash) || typeof p.verifierVersion !== 'string' || !p.verifierVersion
    || p.mainSha !== main || !isValidSha(main) || basePr === pr || new Set([main,baseHead,head]).size !== 3) return false;
  return p.cars.every((c, i) => {
    const s = p.prefix[i];
    return !!c && !!s && isValidPr(c.pr) && isValidSha(c.headSha) && c.pr === (i ? pr : basePr)
      && c.headSha === (i ? head : baseHead) && s.pr === c.pr && s.headSha === c.headSha
      && s.baseSha === (i ? p.prefix[0].commit : main) && isValidSha(s.tree) && isValidSha(s.commit);
  });
}

/** The original stack pin names the first predecessor. All intermediate
 * heads and synthetic bases are also bound by the signed plan. */
export function validOrdered(v: unknown, basePr: number, baseHead: string, pr: number, head: string, main: string): v is TrainPlan {
  const p = v as TrainPlan | null;
  if (!p || !Array.isArray(p.cars) || !Array.isArray(p.prefix) ||
      p.cars.length !== p.prefix.length || p.cars.length < 2 || p.cars.length > 4) return false;
  if (p.cars.length === 2) return validPair(p, basePr, baseHead, pr, head, main);
  const second = p.cars[1], last = p.cars.at(-1);
  if (!second || !last || last.pr !== pr || last.headSha !== head ||
      !validPair({ ...p, cars: p.cars.slice(0, 2), prefix: p.prefix.slice(0, 2) },
        basePr, baseHead, second.pr, second.headSha, main)) return false;
  const ids = new Set<number>();
  const objects = new Set([main, '0'.repeat(40)]);
  for (let i = 0; i < p.cars.length; i++) {
    const car = p.cars[i], step = p.prefix[i];
    if (!car || !step || !isValidPr(car.pr) || ids.has(car.pr) || !isValidSha(car.headSha) ||
        objects.has(car.headSha) || step.pr !== car.pr || step.headSha !== car.headSha ||
        step.baseSha !== (i ? p.prefix[i - 1].commit : main) || !isValidSha(step.tree) ||
        !isValidSha(step.commit) || objects.has(step.commit) || step.commit === car.headSha) return false;
    ids.add(car.pr);
    objects.add(car.headSha);
    objects.add(step.commit);
  }
  return true;
}
