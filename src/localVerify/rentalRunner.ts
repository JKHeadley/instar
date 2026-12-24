/** A booked peer owns both portions. Only the installed controller opens the
 * authenticated guest channel. No checkout path, environment or credential is
 * copied into its protocol. The controller must never provision on replay. */
import { rentalDiagnostic } from './rentalDiagnostics.js';
import { spawn } from 'node:child_process';
import { isUtf8 } from 'node:buffer';
import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { LANES, type Inventory } from './inventory.js';
import type { LaneRunInput } from './laneReport.js';
import type { VerifyRunInput } from './orchestrator.js';
import { requestDigest } from './peerResultSignature.js';
import { RentalEvidenceStore, verifyRentalReceipt, type RentalAssignment } from './rentalEvidence.js';
import { assertSplitManifest, joinSplitEvidence, type SplitAssignment, type SplitReport } from './splitEvidence.js';
import { isValidAttemptRef } from './record.js';
import { meshFailover, readRentalBooking, rentalMacFiles } from './rentalBooking.js';
import { validOrdered } from './trainDispatch.js';
import { sameTrainPlan, type TrainPlan } from './trainPrefix.js';

export interface RentalRunInput {
  childDigest: string;
  generation: number;
  untilMs: number;
  controller: string;
  stateDir: string;
  macFiles: string[];
  bookingPath: string;
  bookingDigest: string;
}

export function requireLanCase(report: SplitReport): void {
  const root = report.rootDir.replace(/\/+$/, '') + '/';
  const rows = JSON.parse(report.json).testResults.filter((row: { name: string }) =>
    row.name === meshFailover || row.name === root + meshFailover);
  const title = 'confirms over the working LAN rope when a higher-priority rope is dead';
  const required = title + ' (LAN required)';
  const cases = rows[0]?.assertionResults.filter((a: { title?: string }) =>
    a.title === title || a.title === required);
  if (rows.length !== 1 || cases?.length !== 1 || cases[0].title !== required
    || !['passed', 'failed'].includes(cases[0].status)) {
    throw new Error('Missing Mini LAN execution');
  }
}

export interface RentalReceipt {
  assignment: RentalAssignment;
  publicKeyPem: string;
  packet: unknown;
  packetDigest: string;
  joinDigest: string;
}

interface Preparation {
  assignment: RentalAssignment;
  train: TrainPlan;
  assignments: SplitAssignment[];
  grants: readonly [];
}
export type RentalTransport = (controller: string, prepare: Preparation,
  pin: (publicKeyPem: string) => string, signal: AbortSignal, stateDir?: string) => Promise<unknown>;

/** One JSON line each direction per phase. Wait for clean exit, including
 * after receiving a syntactically valid answer. A protocol error is terminal. */
export const bookedController: RentalTransport = (controller, prepare, pin, signal, stateDir) => new Promise((resolve, reject) => {
  signal.throwIfAborted();
  const start = performance.now();
  const child = spawn(controller, [], {
    cwd: path.dirname(controller), stdio: ['pipe', 'pipe', 'ignore'],
    env: { PATH: [path.dirname(process.execPath), '/usr/bin', '/bin'].join(path.delimiter) },
  });
  let failure: Error | undefined;
  let pinned = false;
  let bytes = 0;
  const chunks: Buffer[] = [];
  const frame = () => {
    const line = Buffer.concat(chunks);
    if (!line.length || !isUtf8(line) || line.indexOf(10) !== line.length - 1) throw Error('Invalid rental frame');
    return JSON.parse(line.toString('utf8'));
  };
  const stop = () => {
    if (failure) return;
    failure = new Error('Rental controller interrupted or invalid response');
    child.kill('SIGKILL');
    child.stdout.destroy();
    child.stdin.destroy();
  };
  signal.addEventListener('abort', stop, { once: true });
  child.on('error', stop);
  child.stdin.on('error', stop);
  child.stdout.on('error', stop);
  child.stdout.on('data', (chunk: Buffer) => {
    if (failure) return;
    bytes += chunk.length;
    if (bytes > (pinned ? 128 * 1024 * 1024 : 8192)) return stop();
    chunks.push(chunk);
    if (pinned || !chunk.includes(10)) return;
    try {
      const pem = frame().publicKeyPem;
      if (typeof pem !== 'string') return stop();
      const digest = pin(pem);
      chunks.length = bytes = 0;
      pinned = true;
      child.stdin.end(JSON.stringify({ op: 'run', requestDigest: digest }) + '\n');
    } catch { stop(); }
  });
  child.once('close', (code, killed) => {
    signal.removeEventListener('abort', stop);
    if (stateDir) rentalDiagnostic(stateDir, start, { phase: pinned ? 'run' : 'prepare', exitCode: code, signal: killed });
    if (failure || code !== 0 || killed || !pinned) return reject(failure ?? new Error('Rental controller failed'));
    try { resolve(frame()); }
    catch { reject(new Error('Incomplete rental packet')); }
  });
  child.stdin.write(JSON.stringify({ op: 'prepare', ...prepare }) + '\n');
});

export function rentalPartition(inventory: Inventory, configured: readonly string[]): SplitAssignment[] {
  const macFiles = rentalMacFiles(inventory, configured);
  const mac = new Set(macFiles);
  const assignments: SplitAssignment[] = [];
  let matched = 0;
  for (const { name: lane } of LANES) {
    const local = inventory.byLane[lane].filter(file => mac.has(file));
    const remote = inventory.byLane[lane].filter(file => !mac.has(file));
    matched += local.length;
    // Both Vitest runners select by case-insensitive substring.
    if (local.some(f => remote.some(g => f.toLowerCase().includes(g.toLowerCase())
      || g.toLowerCase().includes(f.toLowerCase())))) throw new Error('Ambiguous rental filter');
    if (local.length) assignments.push({ host: 'mac', lane, files: local });
    if (remote.length) assignments.push({ host: 'linux', lane, files: remote });
  }
  if (matched !== macFiles.length) throw new Error('Unknown or duplicate Mac assignment');
  assertSplitManifest(inventory, assignments);
  return assignments;
}

interface RentalOptions {
  input: VerifyRunInput;
  train: TrainPlan;
  inventory: Inventory;
  lock: string;
  deadlineMs: number;
  current: () => boolean;
  stop: AbortController;
  runMac: (group: SplitAssignment) => Promise<SplitReport>;
  transport?: RentalTransport;
}

export async function runRental({ input, train, inventory, lock, deadlineMs, current, stop, runMac,
  transport = bookedController }: RentalOptions) {
  if (!input.rental || !Array.isArray(input.rental.macFiles)) throw new Error('Missing rental assignment');
  const b = { ...input.rental, macFiles: [...input.rental.macFiles] };
  const peer = input.attempt;
  if (!peer || !isValidAttemptRef(peer) || input.kind !== undefined || input.baseRefName !== 'main'
    || !input.stackReviewBaseSha || !sameTrainPlan(train, input.train)
    || !validOrdered(train, train.cars[0].pr, input.baseSha, input.pr, input.headSha, input.stackReviewBaseSha)
    || input.verifierVersion !== train.verifierVersion || input.policyHash !== train.policyHash
    || input.machineId === train.leaseHolder || (input.slotId ?? 0) !== 0
    || peer.leaseEpoch !== train.leaseEpoch || peer.coordinatorMachineId !== train.leaseHolder
    || ![b.controller, b.stateDir, b.bookingPath].every(x => path.isAbsolute(x))
    || !/^[a-f0-9]{64}$/.test(b.childDigest) || !/^[a-f0-9]{64}$/.test(lock)) throw new Error('Unbound rental');
  if (!Number.isSafeInteger(b.generation) || b.generation < 0 || !Number.isSafeInteger(b.untilMs)
    || !Number.isFinite(deadlineMs) || deadlineMs <= 0) throw new Error('Invalid rental booking');
  const assignments = rentalPartition(inventory, b.macFiles);
  // No guest-proposed retries. The initial deployment issues no retry grants.
  const grants = [] as const;
  const assignment: RentalAssignment = {
    purpose: 'rental-result-v1', host: 'linux', slotId: input.slotId ?? 0,
    attemptId: requestDigest([b.childDigest, peer.id, b.generation]),
    peerAttempt: peer.id, leaseEpoch: peer.leaseEpoch, coordinator: peer.coordinatorMachineId,
    childDigest: b.childDigest, bookingDigest: b.bookingDigest, planDigest: requestDigest({ assignments, grants }),
    orderedPlanDigest: requestDigest(train), predictedTree: train.prefix.at(-1)!.tree,
    generation: b.generation, untilMs: b.untilMs, repo: input.repo, pr: input.pr, head: input.headSha,
    base: input.baseSha, policy: input.policyHash, verifier: input.verifierVersion, node: input.nodeVersion, lock,
  };
  const end = Math.min(Date.now() + deadlineMs, b.untilMs);
  const stillCurrent = () => {
    if (!current() || stop.signal.aborted || Date.now() >= end || !isDeepStrictEqual(input.rental, b)
      || input.attempt?.id !== assignment.peerAttempt || input.repo !== assignment.repo
      || input.nodeVersion !== assignment.node) return false;
    const local = readRentalBooking(path.resolve(b.stateDir, '../..'), Date.now());
    return !!local && isDeepStrictEqual({ ...local, childDigest: b.childDigest }, b) && Date.now() < end;
  };
  const live = () => stillCurrent() ? assignment : null;
  if (!live()) throw new Error('Stale rental booking');
  const file = path.join(b.stateDir, 'rental.sqlite');
  const store = new RentalEvidenceStore(file, live);
  const timer = setTimeout(() => stop.abort(), Math.max(1, end - Date.now()));
  try {
    // claim holds the separate SQLite owner lock through Mac completion,
    // even if the guest finishes and the provider deletes it first.
    // Retrying the peer request with a different attempt id cannot spend the booking twice.
    store.claim(assignment);
    if (!live()) throw new Error('Expired rental claim');
    let publicKeyPem = '';
    const guest = transport(b.controller, { assignment, train, assignments, grants }, pem => {
      if (publicKeyPem || !live()) throw new Error('Unexpected rental key');
      publicKeyPem = pem;
      const digest = store.pin(assignment, pem);
      if (!live()) throw new Error('Expired rental key');
      return digest;
    }, stop.signal, b.stateDir);
    // One group at a time: side by side they pushed the small Mac about 11 GB into swap (2026-12-23).
    let turn: Promise<unknown> = Promise.resolve();
    const local = assignments.filter(a => a.host === 'mac').map(a => {
      const group = turn.then(() => { stop.signal.throwIfAborted(); return runMac(a); });
      turn = group.catch(() => {});
      return group;
    });
    // Wait for every process to finish before the caller releases its suite slot.
    const done = await Promise.allSettled([guest, ...local].map(p => p.catch(e => { stop.abort(); throw e; })));
    const error = done.find(r => r.status === 'rejected');
    if (error?.status === 'rejected') throw error.reason;
    const raw = await guest;
    const mac = await Promise.all(local);
    if (inventory.byLane.integration.includes(meshFailover)) {
      const part = mac.find(r => r.lane === 'integration');
      if (!part) throw new Error('Missing Mini integration report');
      requireLanCase(part);
    }
    const joined: LaneRunInput[] = [];
    store.consume(assignment, raw, run => {
      if (run.reports.some(r => r.host !== 'linux') || mac.some(r => r.host !== 'mac')) throw new Error('Wrong rental report owner');
      joined.push(...joinSplitEvidence(inventory, assignments, [...mac, ...run.reports], grants));
    });
    if (joined.length !== LANES.length || !live()) throw new Error('Incomplete rental join');
    const evidence = { assignments, grants, mac, lanes: joined.map(l => ({ ...l, report: [...l.report!.files] })) };
    store.saveJoin(assignment, evidence);
    if (!live()) throw new Error('Replaced rental booking');
    const packet = verifyRentalReceipt(assignment, publicKeyPem, raw);
    const receipt: RentalReceipt = { assignment, publicKeyPem, packet, packetDigest: requestDigest(packet), joinDigest: requestDigest(evidence) };
    if (!stillCurrent()) throw new Error('Expired rental settlement');
    store.finishClaim(assignment, receipt.joinDigest);
    // The caller publishes after cleanup. Losing the proof or advancing the
    // generation in that interval invalidates this answer, even with a live lease.
    return { lanes: joined, receipt, stillCurrent: () => stillCurrent()
      && RentalEvidenceStore.proofIntact(file, receipt) && stillCurrent() };
  } finally {
    clearTimeout(timer);
    // Release ownership even on interruption, leaving the spent row recoverable.
    store.close();
  }
}
