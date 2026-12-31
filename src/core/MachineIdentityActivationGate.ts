/** Mechanical fleet-coherence gate for live machine-identity trust mutation. */
import type { MachineCapacity } from './types.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const MACHINE_IDENTITY_ACCEPT_ROUTE_MIN_VERSION = '1.3.1217';
export const MACHINE_IDENTITY_COHERENCE_FLAGS = [
  'identityReannounce.enabled',
  'recoveryKeyEscrow.enabled',
] as const;

export type IdentityFeatureMode = 'off' | 'dry-run' | 'live';
export interface IdentityActivationPeerEvidence { machineId: string; advertHash: string; receivedAt: string }

function versionAtLeast(actual: string, minimum: string): boolean {
  const parse = (value: string) => value.replace(/^v/, '').split(/[.-]/).slice(0, 3).map((part) => Number(part));
  const a = parse(actual);
  const b = parse(minimum);
  if (a.length < 3 || b.length < 3 || a.some((n) => !Number.isSafeInteger(n))) return false;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return true;
}

export function evaluateMachineIdentityActivation(input: {
  selfMachineId: string;
  capacities: MachineCapacity[];
  localModes: Record<(typeof MACHINE_IDENTITY_COHERENCE_FLAGS)[number], IdentityFeatureMode>;
  requiredPeerMachineIds?: string[];
  minimumVersion?: string;
  now?: number;
  maxAdvertAgeMs?: number;
}): { allowed: true; evidence: IdentityActivationPeerEvidence[] } | { allowed: false; reasons: string[] } {
  if (!MACHINE_IDENTITY_COHERENCE_FLAGS.some(key => input.localModes[key] === 'live')) return { allowed: true, evidence: [] };
  const reasons: string[] = [];
  const now = input.now ?? Date.now();
  const maxAdvertAgeMs = input.maxAdvertAgeMs ?? 2 * 60_000;
  const required = [...new Set(input.requiredPeerMachineIds
    ?? input.capacities.filter((row) => row.online && row.machineId !== input.selfMachineId).map((row) => row.machineId))].sort();
  const evidence: IdentityActivationPeerEvidence[] = [];
  for (const machineId of required) {
    const peer = input.capacities.find((row) => row.machineId === machineId && row.online);
    if (!peer) {
      reasons.push(`${machineId}:authenticated-presence-missing`);
      continue;
    }
    const advert = peer.coherenceAdvert;
    if (!advert) {
      reasons.push(`${peer.machineId}:accept-route-version-unverified`);
      continue;
    }
    const receivedAtMs = Date.parse(peer.coherenceAdvertReceivedAt ?? '');
    if (!Number.isFinite(receivedAtMs) || receivedAtMs > now || now - receivedAtMs > maxAdvertAgeMs) {
      reasons.push(`${peer.machineId}:coherence-advert-stale`);
      continue;
    }
    if (!versionAtLeast(advert.instarVersion, input.minimumVersion ?? MACHINE_IDENTITY_ACCEPT_ROUTE_MIN_VERSION)) {
      reasons.push(`${peer.machineId}:accept-route-version-too-old`);
    }
    for (const key of MACHINE_IDENTITY_COHERENCE_FLAGS) {
      if (advert.flags[key] !== input.localModes[key]) reasons.push(`${peer.machineId}:flag-skew:${key}`);
    }
    if (!reasons.some((reason) => reason.startsWith(`${peer.machineId}:`))) {
      evidence.push({
        machineId: peer.machineId,
        advertHash: crypto.createHash('sha256').update(JSON.stringify(advert)).digest('hex'),
        receivedAt: peer.coherenceAdvertReceivedAt!,
      });
    }
  }
  return reasons.length === 0 ? { allowed: true, evidence } : { allowed: false, reasons };
}

interface ActivationProof {
  version: 2;
  verifiedAt: string;
  localModes: Record<string, IdentityFeatureMode>;
  verifiedPeers: IdentityActivationPeerEvidence[];
}

export function recordMachineIdentityActivationProof(
  stateDir: string,
  localModes: Record<string, IdentityFeatureMode>,
  verifiedPeers: IdentityActivationPeerEvidence[],
  now = Date.now(),
): void {
  const file = path.join(stateDir, 'state', 'machine-identity-activation-proof.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify({
    version: 2, verifiedAt: new Date(now).toISOString(),
    localModes: Object.fromEntries(MACHINE_IDENTITY_COHERENCE_FLAGS.map(key => [key, localModes[key]])),
    verifiedPeers: [...verifiedPeers].sort((a, b) => a.machineId.localeCompare(b.machineId)),
  }, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function hasFreshMachineIdentityActivationProof(
  stateDir: string,
  localModes: Record<string, IdentityFeatureMode>,
  requiredPeerMachineIds: string[] = [],
  now = Date.now(),
  maxAgeMs = 24 * 60 * 60_000,
): boolean {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(stateDir, 'state', 'machine-identity-activation-proof.json'), 'utf8')) as ActivationProof;
    const expectedPeers = [...new Set(requiredPeerMachineIds)].sort();
    return parsed?.version === 2
      && now - Date.parse(parsed.verifiedAt) >= 0
      && now - Date.parse(parsed.verifiedAt) <= maxAgeMs
      && MACHINE_IDENTITY_COHERENCE_FLAGS.every(key =>
        localModes[key] !== undefined && parsed.localModes?.[key] === localModes[key])
      && Array.isArray(parsed.verifiedPeers)
      && JSON.stringify(parsed.verifiedPeers.map((row) => row.machineId).sort()) === JSON.stringify(expectedPeers)
      && parsed.verifiedPeers.every((row) => /^[a-f0-9]{64}$/.test(row.advertHash)
        && Number.isFinite(Date.parse(row.receivedAt)) && Date.parse(row.receivedAt) <= Date.parse(parsed.verifiedAt));
  } catch { // @silent-fallback-ok: missing/corrupt proof is the fail-closed false verdict and keeps mutation held
    return false;
  }
}

/** Production boot-order seam: authenticated presence must finish before the
 * activation verdict is evaluated or persisted. */
export async function activateMachineIdentityAfterAuthenticatedPull(input: {
  pullAuthenticatedPresence: () => Promise<unknown>;
  selfMachineId: string;
  requiredPeerMachineIds: string[];
  capacities: () => MachineCapacity[];
  localModes: Record<(typeof MACHINE_IDENTITY_COHERENCE_FLAGS)[number], IdentityFeatureMode>;
  stateDir: string;
  now?: () => number;
}): Promise<ReturnType<typeof evaluateMachineIdentityActivation>> {
  await input.pullAuthenticatedPresence();
  const now = input.now?.() ?? Date.now();
  const verdict = evaluateMachineIdentityActivation({
    selfMachineId: input.selfMachineId,
    capacities: input.capacities(),
    localModes: input.localModes,
    requiredPeerMachineIds: input.requiredPeerMachineIds,
    now,
  });
  if (verdict.allowed && MACHINE_IDENTITY_COHERENCE_FLAGS.some(key => input.localModes[key] === 'live')) {
    recordMachineIdentityActivationProof(input.stateDir, input.localModes, verdict.evidence, now);
  }
  return verdict;
}

/**
 * The longest a server start waits for the first answers of the other machines. Enough for an agent without other
 * machines; a remote answer takes longer than a start should wait, and counts when it comes.
 */
export const ACTIVATION_START_WAIT_MS = 250;

/**
 * Waits for the first activation, but never longer than `waitMs`: a slow machine must not hold the start of this one.
 * The activation itself is not stopped; its answer counts whenever it comes. An error within the wait is thrown as
 * before, a later one goes to `onLateError`. Resolves true if the activation finished in time.
 */
export function waitForActivationAtStart(
  activation: Promise<unknown>,
  onLateError: (err: unknown) => void,
  waitMs: number = ACTIVATION_START_WAIT_MS,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let startWentOn = false;
    const timer = setTimeout(() => { startWentOn = true; resolve(false); }, waitMs);
    activation.then(
      () => { clearTimeout(timer); resolve(true); },
      (err: unknown) => { clearTimeout(timer); if (startWentOn) onLateError(err); else reject(err); },
    );
  });
}

/** The longest one round of hearing the other machines may take. */
export const ACTIVATION_ROUND_LIMIT_MS = 120_000;

/** One round: it names what it is doing, and learns when its time is over. */
export interface ActivationRound {
  /** True once the round was given up: it must change nothing any more. */
  over: () => boolean;
  /** What is being waited for now, per machine. For the log line only. */
  waiting: Map<string, string>;
  /** Names the next step. Throws in a round that was given up, so that its late end does nothing more. */
  step: (name: string) => void;
}

/**
 * Runs one round at a time, and none for ever: after `limitMs` the round fails with one error that names the step and
 * the machines it was waiting for, and the next call starts a new one. A call during a round waits for that round; its
 * error goes only to the caller that started it.
 */
export function createActivationRounds(limitMs: number = ACTIVATION_ROUND_LIMIT_MS): (run: (round: ActivationRound) => Promise<void>) => Promise<void> {
  let current: Promise<void> | null = null;
  return (run) => {
    if (current) return current.catch(() => { /* @silent-fallback-ok — the caller that started the round reports it */ });
    let over = false;
    let at = 'start';
    const waiting = new Map<string, string>();
    const round: ActivationRound = {
      over: () => over,
      waiting,
      step: (name) => {
        if (over) throw new Error(`a round that was given up ended late, before: ${name}`);
        at = name;
      },
    };
    const mine = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        over = true;
        const forWhom = [...waiting].map(([machineId, what]) => `${machineId} (${what})`).join(', ');
        reject(new Error(`round given up after ${limitMs / 1000} s at step ${at}${forWhom ? `, still waiting for ${forWhom}` : ''}`));
      }, limitMs);
      timer.unref?.();
      // After the limit both calls do nothing: a promise settles once.
      run(round).then(() => { clearTimeout(timer); resolve(); }, (err: unknown) => { clearTimeout(timer); reject(err); });
    }).finally(() => { if (current === mine) current = null; });
    current = mine;
    return mine;
  };
}
