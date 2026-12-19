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
