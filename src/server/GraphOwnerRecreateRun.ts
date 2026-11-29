/**
 * graph-owner-groups-recreate §2.6: the run, on the creator (the lease holder named in the signed manifest).
 *
 *   1. check: the stored phone approval re-verifies; this machine is the creator and holds the lease; the plan bytes
 *      received hash to the signed planHash; run.json records the run before genesis;
 *   2. genesis through ensureOwner, carrying the verified approval so the genesis hold admits this call only;
 *      the publication is recorded in run.json, and a resume adopts only a publication carrying this run's id;
 *   3. replay each group (the engine), re-verifying the approval before every change and recording each change
 *      under the captured owner-device admission and the stored approval's id;
 *   4. close: a report of re-created and skipped groups.
 * The cross-machine preparation (set-aside, config, restarts) is done before this, through Stewardship turns,
 * recorded in the preparation journal; this module never touches another machine.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { canonicalHash } from '../core/GraphWitnessTypes.js';
import { replayGroups, type ReplayPorts, type GroupResult, type ConversationRef } from '../core/GraphOwnerRecreateReplay.js';
import { recreatePlanHash, type RecreateManifest } from '../core/GraphOwnerRecreateManifest.js';
import { checkRecreateApproval, type ApprovalCheckDeps } from './GraphOwnerRecreateApprovalCheck.js';
import { recreateAdmissionIdentity } from '../core/trustJourney/TrustJourneyStore.js';
import type { ConversationGraphOwnerChanges } from './ConversationGraphOwnerChanges.js';
import type { GraphDefaultOwnerAdmission } from './ConversationGraphDefault.js';

export const RUN_FILE = path.join('state', 'graph-owner-recreate', 'run.json');
const NO_PROGRESS_MS = 30 * 60_000;
/** The graph's transient "not ready" answer: waited for, never treated as an answer. Anything else stops the run. */
const notReady = (e: unknown) => e instanceof Error && e.message === 'graph-runtime-not-ready';
export const RECREATE_START_MARGIN_MS = 4 * NO_PROGRESS_MS;
export const RECREATE_MAX_IN_FLIGHT = 4;

interface RunRecord { v: 1; runId: string; manifestHash: string; state: 'genesis-pending' | 'replaying' | 'closed'; publicationHash?: string; committed: Record<string, { createdEffortId?: string; placementEventId?: string }> }

export interface RecreateRunDeps extends ApprovalCheckDeps {
  stateDir: string;
  /** The graph's agent id; the owner principal is `owner:<agentId>`, and the manifest must name this agent. */
  agentId: string;
  machineId: string;
  holdsLease(): boolean;
  changes: ConversationGraphOwnerChanges;
  /** ensureOwner on the graph default; the approval rides on the owner admission. */
  ensureOwner(owner: GraphDefaultOwnerAdmission): Promise<unknown>;
  /** The installed publication's hash and the run id its local record carries (genesis writes both). */
  installedPublication(): { publicationHash: string; runId: string | null } | null;
  sleep(ms: number): Promise<void>;
  /** The run id the preparation journal on this machine names (`instar graph-recreate --run`), so both are one id. */
  prepRunId?(): string | null;
  /** This machine's preparation journal phase; the run refuses unless it is 'configured' (never after an undo). */
  prepPhase(): string | null;
  /** Every other member reports, for this run, configured + forward + not undone (signed machine route). */
  membersReady(memberIds: string[], runId: string): Promise<{ ok: true } | { ok: false; reason: string }>;
}

export interface RecreateRunReport { runId: string; recreated: number; skipped: GroupResult[]; results: GroupResult[] }

function readRun(stateDir: string): RunRecord | null {
  try { return JSON.parse(fs.readFileSync(path.join(stateDir, RUN_FILE), 'utf8')) as RunRecord; }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
}
function writeRun(stateDir: string, r: RunRecord): void {
  const file = path.join(stateDir, RUN_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(r)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

export async function runRecreate(manifest: RecreateManifest, manifestHash: string, planBytes: Buffer, deps: RecreateRunDeps): Promise<RecreateRunReport> {
  const verify = () => { const v = checkRecreateApproval(manifest, manifestHash, deps); if (!v.ok) throw new Error(v.reason); return v.approval; };
  // 1. check
  const approval = verify();
  if (manifest.agentId !== deps.agentId) throw new Error('graph-owner-recreate-other-agent');
  if (manifest.creatorMachineId !== deps.machineId) throw new Error('graph-owner-recreate-not-creator');
  const principalKey = `owner:${deps.agentId}`;
  if (!deps.holdsLease()) throw new Error('graph-owner-recreate-lease-lost');
  if (deps.prepPhase() !== 'configured') throw new Error('graph-owner-recreate-prep-not-configured');
  if (canonicalHash(JSON.parse(planBytes.toString('utf8'))) !== recreatePlanHash(manifest)) throw new Error('graph-owner-recreate-plan-hash-mismatch');
  const record = deps.record(manifestHash)!;
  let run = readRun(deps.stateDir);
  if (run && run.manifestHash !== manifestHash) throw new Error('graph-owner-recreate-other-run-present');
  if (!run) { run = { v: 1, runId: deps.prepRunId?.() ?? `recreate-${crypto.randomUUID()}`, manifestHash, state: 'genesis-pending', committed: {} }; writeRun(deps.stateDir, run); }

  // 2. genesis (or adopt, on resume, only a publication carrying this run's id)
  const installed = deps.installedPublication();
  if (installed) {
    if (installed.runId !== run.runId) throw new Error('graph-owner-recreate-foreign-publication');
    run.publicationHash = installed.publicationHash;
  } else {
    // Never start the fresh group while any member could still undo by default (review round 3).
    const members = await deps.membersReady(manifest.members.map(m => m.machineId), run.runId);
    if (!members.ok) throw new Error(members.reason);
    const stillCurrent = () => { try { verify(); return deps.holdsLease(); } catch { return false; } };
    await deps.ensureOwner({ principalKey: principalKey, authenticationMethod: 'owner-device', requestId: `${run.runId}:genesis`, isCurrent: stillCurrent, recreateApproval: { ...approval, runId: run.runId } });
    const created = deps.installedPublication();
    if (!created || created.runId !== run.runId) throw new Error('graph-owner-recreate-genesis-unconfirmed');
    run.publicationHash = created.publicationHash;
  }
  run.state = 'replaying'; writeRun(deps.stateDir, run);

  // 3. replay
  const admission = { kind: 'owner-device' as const, deviceId: record.deviceId, identity: recreateAdmissionIdentity(record) };
  const runPlacements = new Set<string>();
  const current = () => { const p = deps.installedPublication(); return !!p && p.publicationHash === run!.publicationHash; };
  const ports: ReplayPorts = {
    now: () => deps.now().getTime(),
    sleep: deps.sleep,
    observed: async (c: ConversationRef) => { try { return deps.changes.recreateObserved(c as never); } catch (e) { if (notReady(e)) { await deps.changes.recreateRefreshReadiness(); return false; } throw e; } },
    placementHeads: async (c: ConversationRef) => {
      try { return deps.changes.recreatePlacementHeads(c as never).map(eventId => ({ eventId, byThisRun: runPlacements.has(eventId) })); }
      catch (e) { if (notReady(e)) { await deps.changes.recreateRefreshReadiness(); return null; } throw e; }
    },
    submit: async (requestId, change) => {
      verify(); // before recording each new change
      if (!current()) return { state: 'refused', code: 'graph-owner-recreate-publication-changed' };
      await deps.changes.submitForRecreateRun({ requestId, change: change as never, principalKey: principalKey, admission, recreateApprovalId: record.approvalId, isCurrent: () => current() });
      return note(requestId, await deps.changes.recreateStepStatus(principalKey, requestId));
    },
    poll: async (requestId) => note(requestId, await deps.changes.recreateStepStatus(principalKey, requestId)),
  };
  const note = (requestId: string, o: Awaited<ReturnType<ConversationGraphOwnerChanges['recreateStepStatus']>>) => {
    if (o.state === 'committed') {
      if (o.placementEventId) runPlacements.add(o.placementEventId);
      run!.committed[requestId] = { ...(o.createdEffortId ? { createdEffortId: o.createdEffortId } : {}), ...(o.placementEventId ? { placementEventId: o.placementEventId } : {}) };
      writeRun(deps.stateDir, run!);
    }
    return o;
  };
  for (const v of Object.values(run.committed)) if (v.placementEventId) runPlacements.add(v.placementEventId);
  const results = await replayGroups({
    planHash: recreatePlanHash(manifest), entries: manifest.entries, lifetimeEndsAt: new Date(record.expiresAt).getTime(),
    startMarginMs: RECREATE_START_MARGIN_MS, noProgressMs: NO_PROGRESS_MS, maxInFlight: RECREATE_MAX_IN_FLIGHT, priorCommitted: run.committed,
  }, ports);

  // 4. close
  run.state = 'closed'; writeRun(deps.stateDir, run);
  const skipped = results.filter(r => r.state === 'skipped');
  return { runId: run.runId, recreated: results.length - skipped.length, skipped, results };
}
