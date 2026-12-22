import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { OrderedTrial, PairPermission } from './pairCredit.js';

const budgetMs = 65 * 60_000;
type Identity = Pick<PairPermission, 'coordinator' | 'machineId' | 'activationId' | 'verifierVersion' | 'policyHash'>;
type Activation = Identity & {
  startAt: number; endAt: number; leaseEpoch: number; generation: number; predecessors: 1 | 3;
  version: 1 | 2; repeatable?: true; localHelper: boolean; remoteHelperId?: string;
  maxOpenings: number; maxElapsedMs: number;
};
const fields = ['startAt','endAt','generation','leaseEpoch','predecessors','activationId','coordinator','localHelper','machineId','maxElapsedMs','maxOpenings','policyHash','verifierVersion','version'].sort();
function activationFields(a: Activation) {
  if (a.version === 1) return fields;
  return [...fields, 'repeatable', 'remoteHelperId'].sort();
}
const fingerprint = (a: Activation) => createHash('sha256').update(JSON.stringify(a, activationFields(a))).digest('hex');
const identifier = (v: unknown) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);

// A version bump alone never expands the deployment. Version 2 explicitly
// opts into repeatable placement and names a helper for a two-worker pair.
function validMode(a: Pick<Activation,'localHelper'|'remoteHelperId'|'repeatable'|'maxOpenings'|'machineId'>,
  coordinator: string, predecessors: number): boolean {
  if (!Number.isSafeInteger(a.maxOpenings) || a.maxOpenings < 1) return false;
  if (a.localHelper === true) return predecessors === 3 && a.remoteHelperId === undefined
    && a.repeatable === undefined && a.maxOpenings === 1;
  return a.localHelper === false && a.repeatable === true && predecessors === 1 &&
    identifier(a.remoteHelperId) && a.remoteHelperId !== coordinator && a.remoteHelperId !== a.machineId;
}

function limitsFor(a: Pick<Activation, 'localHelper'|'maxOpenings'|'repeatable'|'remoteHelperId'|'machineId'|'activationId'>,
  activationDigest: string): OrderedTrial {
  return { localHelper: a.localHelper, maxOpenings: a.maxOpenings, maxElapsedMs: budgetMs,
    machineId: a.machineId, activationId: a.activationId, activationDigest,
    ...(a.repeatable ? { repeatable: true } : {}),
    ...(a.remoteHelperId ? { remoteHelperId: a.remoteHelperId } : {}) };
}

/** Read the original bounded deployment independently of the mutable pause
 * and lease permission. Neither file by itself authorizes a send. */
function activation(directory: string): Activation | undefined {
  const file = path.join(directory, 'activation.json');
  const dir = fs.lstatSync(directory);
  if (!dir.isDirectory() || (dir.mode & 0o022)) return;
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.nlink !== 1 || s.size > 4096 || (s.mode & 0o022) ||
        (process.getuid && s.uid !== process.getuid())) return;
    const a: Activation = JSON.parse(fs.readFileSync(fd, 'utf8'));
    if (!a || Object.keys(a).sort().join(',') !== activationFields(a).join(',') ||
        !(a.version === 1 || (a.version === 2 && a.repeatable === true)) ||
        !validMode(a, a.coordinator, a.predecessors) || !Number.isSafeInteger(a.generation) || a.generation < 1 ||
        !Number.isSafeInteger(a.leaseEpoch) || a.leaseEpoch < 0 ||
        !Number.isSafeInteger(a.startAt) || !Number.isSafeInteger(a.endAt) ||
        a.startAt <= 0 || a.endAt - a.startAt < budgetMs ||
        a.maxElapsedMs !== budgetMs ||
        !identifier(a.activationId) || !identifier(a.coordinator) || !identifier(a.machineId) ||
        a.machineId === a.coordinator || typeof a.verifierVersion !== 'string' ||
        !/^vh3:[0-9a-f]{32}$/.test(a.verifierVersion) || typeof a.policyHash !== 'string' ||
        !/^[0-9a-f]{64}$/.test(a.policyHash)) return;
    return a;
  } finally { fs.closeSync(fd); }
}

/** No activation means normal scheduling. An orphaned journal must never
 * disappear from recovery simply because an operator removed a grant. */
export function installedOrderedTrial(stateDir: string, coordinator: string, verifierVersion: string,
  policyHash: string): OrderedTrial | undefined {
  const directory = path.join(stateDir, 'state', 'local-verify', 'ordered-credit');
  const stop = { localHelper: true as const, maxOpenings: 0, maxElapsedMs: 0 };
  let held = false;
  try {
    if (!fs.lstatSync(directory).isDirectory()) return stop;
    held = fs.readdirSync(directory).some(f => /^(reservation|outcome|claim)-/.test(f));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : stop;
  }
  let prior: OrderedTrial | undefined;
  if (held) {
    // An absent, replaced or expired authorization cannot erase the original
    // limits needed to reconcile the exact attempts that already spent it.
    try {
      const fd = fs.openSync(path.join(directory, 'reservation-1.json'),
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || st.nlink !== 1 || st.size > 1024 * 1024 || (st.mode & 0o022) ||
            (process.getuid && st.uid !== process.getuid())) return stop;
        const row = JSON.parse(fs.readFileSync(fd, 'utf8'));
        const l = row.orderedLimits;
        if (!l || !validMode(l, coordinator, row.predecessors) || l.maxElapsedMs !== budgetMs ||
            !identifier(l.machineId) || !identifier(l.activationId) || l.activationId !== row.activationId ||
            typeof l.activationDigest !== 'string' || !/^[0-9a-f]{64}$/.test(l.activationDigest) ||
            row.plan?.leaseHolder !== coordinator || row.child?.machineId !== (l.remoteHelperId ?? coordinator) ||
            row.parent?.machineId !== l.machineId || l.machineId === coordinator) return stop;
        prior = { ...limitsFor(l, l.activationDigest), recoveryOnly: true };
      } finally { fs.closeSync(fd); }
    } catch { return stop; } // @silent-fallback-ok: damaged ownership still fences dispatch.
  }
  try {
    const a = activation(directory);
    if (a && (!prior || prior.activationDigest === fingerprint(a)) && a.coordinator === coordinator && a.verifierVersion === verifierVersion && a.policyHash === policyHash)
      return limitsFor(a, fingerprint(a));
  } catch { /* @silent-fallback-ok: missing or unreadable activation cannot enable dispatch. */ }
  return prior;
}

export function orderedActivationCurrent(directory: string, limits: OrderedTrial | undefined, p: PairPermission, nowMs = Date.now(), firstDispatchMs?: number): boolean {
  if (limits?.recoveryOnly) return false;
  if (!limits?.activationId) return true; // Only private injected trials omit this identity.
  try {
    const a = activation(directory);
    if (!a || fingerprint(a) !== limits.activationDigest || !Number.isSafeInteger(nowMs) ||
        nowMs < a.startAt || nowMs >= a.endAt || p.leaseEpoch !== a.leaseEpoch ||
        p.generation !== a.generation || !p.enabled || !Array.isArray(p.repairs) || p.repairs.length) return false;
    if (firstDispatchMs !== undefined && (!Number.isSafeInteger(firstDispatchMs) ||
        firstDispatchMs < a.startAt || firstDispatchMs > nowMs ||
        a.endAt - firstDispatchMs < budgetMs || nowMs - firstDispatchMs >= budgetMs)) return false;
    return limits.localHelper === a.localHelper && limits.remoteHelperId === a.remoteHelperId &&
      limits.repeatable === a.repeatable && a.activationId === limits.activationId &&
      a.activationId === p.activationId && a.maxOpenings === limits.maxOpenings && a.maxElapsedMs === limits.maxElapsedMs &&
      a.coordinator === p.coordinator && (a.remoteHelperId ?? a.coordinator) === p.orderedPeerId && p.predecessors === a.predecessors &&
      a.machineId === limits.machineId && a.machineId === p.machineId && a.verifierVersion === p.verifierVersion && a.policyHash === p.policyHash;
  } catch { return false; } // @silent-fallback-ok: uncertain activation cannot authorize a new attempt.
}
