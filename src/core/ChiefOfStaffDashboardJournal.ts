import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { CoherenceJournal } from './CoherenceJournal.js';
import {
  CHIEF_OF_STAFF_KIND_REGISTRATION, CHIEF_OF_STAFF_RECORD_KIND,
  CHIEF_OF_STAFF_STORE_KEY, type UnionEntry,
} from './ChiefOfStaffStore.js';
import { journalSourceSnapshot } from './CreationPlacementSnapshot.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, PROJECT_MOMENTUM_RECORD_KIND, PROJECT_MOMENTUM_STORE_KEY } from './ProjectMomentumRecords.js';
import { createMomentumUnionReader } from './ProjectMomentumUnion.js';
import { FRESH_FOR_WAKE_MS, momentumRetryObservation } from './MomentumCaptureService.js';
import { enrolledKeys } from './MomentumStopgapBridge.js';
import { ReplicatedKindRegistry } from './ReplicatedRecordEnvelope.js';
import { ReplicatedPeerStreamReader } from './ReplicatedPeerStreamReader.js';

export interface ChiefOfStaffDashboardUnion {
  complete: UnionEntry[] | null;
  recent: UnionEntry[];
  momentumProjects?: string[];
  /** What Momentum last found for each of these projects, from the same read: the detail view uses it too. */
  momentumObservations?: Record<string, NonNullable<ReturnType<typeof momentumRetryObservation>>>;
  // Complete always starts with this machine's entries. The prefix gives the gate's local evidence.
  localCount?: number;
  unfoldedProjects?: string[];
  refreshAt?: number;
}

interface ReadOptions {
  stateDir: string;
  machineId: string;
  knownVersion: string | null;
  includeMomentum?: boolean;
}

type ReadResult =
  | { unchanged: true }
  | { unchanged: false; version: string | null; union: ChiefOfStaffDashboardUnion };

// The complete own reader already caps journal input at 64 MiB. Use that
// ceiling for the dashboard's combined own/peer input in each store as well.
const DASHBOARD_SOURCE_MAX_BYTES = 64 * 1024 * 1024;
const DASHBOARD_READ_TIMEOUT_MS = 10_000;

export function readChiefOfStaffDashboardJournal({ stateDir, machineId, knownVersion, includeMomentum }: ReadOptions): ReadResult {
  const chiefSource = () => journalSourceSnapshot(stateDir, CHIEF_OF_STAFF_RECORD_KIND, machineId);
  const momentumSource = () => journalSourceSnapshot(stateDir, PROJECT_MOMENTUM_RECORD_KIND, machineId);
  const chiefBefore = chiefSource();
  const momentumBefore = includeMomentum ? momentumSource() : null;
  if (!chiefBefore || chiefBefore.bytes > DASHBOARD_SOURCE_MAX_BYTES) {
    throw new Error('Chief of Staff dashboard journal coverage is unavailable');
  }
  const momentumVersion = includeMomentum ? momentumBefore?.version ?? null : 'disabled';
  const before = momentumVersion === null ? null : JSON.stringify([chiefBefore.version, momentumVersion]);
  if (before !== null && before === knownVersion) return { unchanged: true };

  const journal = new CoherenceJournal({ stateDir, machineId });
  const registry = new ReplicatedKindRegistry();
  registry.register(CHIEF_OF_STAFF_KIND_REGISTRATION);
  if (includeMomentum) registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
  const peerReader = new ReplicatedPeerStreamReader({ stateDir, registry, selfMachineId: machineId });
  const ownComplete = journal.readKindComplete(CHIEF_OF_STAFF_RECORD_KIND);
  const peerFold = peerReader.loadAllOriginRecordsWithCoverage(CHIEF_OF_STAFF_STORE_KEY, chiefBefore.files);
  const peers: UnionEntry[] = [];
  for (const byOrigin of peerFold.records.values()) {
    for (const { data, envelope, origin } of byOrigin) {
      peers.push({ data: { ...data, recordKey: envelope.recordKey, hlc: envelope.hlc, op: envelope.op, origin }, origin });
    }
  }
  const asUnion = (entries: typeof ownComplete.entries): UnionEntry[] => entries.map((entry) => {
    const data = entry.data as Record<string, unknown>;
    return { data, origin: String(data.origin ?? machineId) };
  });
  const ownRecent = journal.readTail(CHIEF_OF_STAFF_RECORD_KIND, 10_000, undefined, true);
  const recent = [...asUnion(ownRecent.entries), ...peers];
  const chiefStable = chiefBefore.version === chiefSource()?.version;
  const complete = chiefStable && ownComplete.complete && peerFold.complete
    ? [...asUnion(ownComplete.entries), ...peers]
    : null;

  let refreshAt = Infinity;
  const unfolded = new Set<string>();
  let momentumProjects: string[] | undefined;
  const momentumObservations: ChiefOfStaffDashboardUnion['momentumObservations'] = {};
  if (momentumBefore && momentumBefore.bytes <= DASHBOARD_SOURCE_MAX_BYTES) {
    // The own files are read by readKindComplete below; here only the other machines' files, so no own record counts twice.
    const peerFiles = momentumBefore.files.filter((file) => path.basename(path.dirname(file)) === 'peers');
    const fold = peerReader.loadAllOriginRecordsWithCoverage(PROJECT_MOMENTUM_STORE_KEY, peerFiles);
    const union = createMomentumUnionReader({
      journal: {
        // Dashboard observations never flush a writer's pending mutations.
        flush: () => {},
        readKindComplete: () => journal.readKindComplete(PROJECT_MOMENTUM_RECORD_KIND),
      },
      peers: { loadPeerOriginRecords: () => fold.records, loadAllOriginRecords: () => fold.records, peerStreamsReadComplete: () => fold.complete },
      selfMachineId: machineId,
    })();
    if (union.complete && momentumBefore.version === momentumSource()?.version) {
      for (const { data } of union.entries) {
        if (data.recordType === 'milestone-node' && typeof data.conversationKey === 'string') unfolded.add(data.conversationKey);
      }
      const now = Date.now();
      momentumProjects = enrolledKeys(union.entries, now, (key, nodes) => {
        // Reuse the enrollment fold. No per-project journal reads and no evidence text crosses the worker boundary.
        unfolded.delete(key);
        const observation = momentumRetryObservation(union.entries, key, now, nodes);
        if (!observation || !Number.isFinite(observation.at)) return;
        momentumObservations[key] = { ...observation, reason: '' };
        if (observation.state === 'stalled') refreshAt = Math.min(refreshAt, observation.at + FRESH_FOR_WAKE_MS + 1);
        if (observation.at > now) refreshAt = Math.min(refreshAt, observation.at);
      });
    }
  }
  return {
    unchanged: false,
    version: complete && !ownRecent.ioFailed && (!includeMomentum || momentumProjects !== undefined) ? before : null,
    union: { complete, recent, momentumProjects,
      ...(momentumProjects ? { momentumObservations } : {}),
      ...(includeMomentum ? { refreshAt, unfoldedProjects: [...unfolded], localCount: ownComplete.entries.length } : {}) },
  };
}

/** The read-only dashboard path shares one worker among concurrent requests. */
export class ChiefOfStaffDashboardJournal {
  private cached: { version: string; union: ChiefOfStaffDashboardUnion } | null = null;
  private lastMomentum?: {
    at: number;
    fields: Pick<ChiefOfStaffDashboardUnion, 'momentumProjects' | 'momentumObservations' | 'refreshAt' | 'unfoldedProjects'>;
  };
  private running: { includeMomentum: boolean; promise: Promise<ChiefOfStaffDashboardUnion> } | null = null;
  private retiringWorker = false;

  constructor(private readonly source: Omit<ReadOptions, 'knownVersion' | 'includeMomentum'>) {}

  read(includeMomentum = false): Promise<ChiefOfStaffDashboardUnion> {
    return this.readUntil(includeMomentum, performance.now() + DASHBOARD_READ_TIMEOUT_MS);
  }

  private readUntil(includeMomentum: boolean, deadline: number): Promise<ChiefOfStaffDashboardUnion> {
    if (this.running) {
      if (this.running.includeMomentum === includeMomentum) return this.running.promise;
      return this.readAfter(this.running.promise, includeMomentum, deadline);
    }
    if (this.retiringWorker) return Promise.reject(new Error('Chief of Staff dashboard reader is still stopping'));
    const promise = this.readInWorker(includeMomentum).finally(() => { this.running = null; });
    this.running = { includeMomentum, promise };
    return promise;
  }

  private async readAfter(
    previous: Promise<ChiefOfStaffDashboardUnion>, includeMomentum: boolean, deadline: number,
  ): Promise<ChiefOfStaffDashboardUnion> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Chief of Staff dashboard request timed out')), Math.max(0, deadline - performance.now()));
        const next = () => {
          if (performance.now() >= deadline) return;
          void this.readUntil(includeMomentum, deadline).then(resolve, reject);
        };
        void previous.then(next, next);
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async readInWorker(includeMomentum: boolean): Promise<ChiefOfStaffDashboardUnion> {
    if (Date.now() >= (this.cached?.union.refreshAt ?? Infinity)) this.cached = null;
    const result = await new Promise<ReadResult>((resolve, reject) => {
      const worker = new Worker(new URL('./chiefOfStaffDashboardWorker.js', import.meta.url), {
        workerData: { ...this.source, includeMomentum, knownVersion: this.cached?.version ?? null },
        env: {},
        execArgv: [],
      });
      const timer = setTimeout(() => {
        this.retiringWorker = true;
        worker.unref();
        reject(new Error('Chief of Staff dashboard journal read timed out'));
        void worker.terminate().catch(() => { /* @silent-fallback-ok: exit still controls the worker slot. */ });
      }, DASHBOARD_READ_TIMEOUT_MS);
      let result: ReadResult | undefined;
      worker.once('message', (message: ReadResult) => { result = message; });
      worker.once('error', () => { this.retiringWorker = true; });
      worker.once('exit', (code) => {
        this.retiringWorker = false;
        clearTimeout(timer);
        if (code === 0 && result) resolve(result);
        else reject(new Error('Chief of Staff dashboard reader exited before producing a result'));
      });
    });
    if (result.unchanged) {
      if (!this.cached) throw new Error('Chief of Staff dashboard reader returned an unknown version');
      if (includeMomentum && this.lastMomentum) this.lastMomentum.at = Date.now();
      return this.cached.union;
    }
    this.cached = result.version === null ? null : { version: result.version, union: result.union };
    if (includeMomentum) {
      // A concurrent write can invalidate just Momentum. Keep the new Chief records
      // and leave the version null so the next request tries the journal again.
      const { momentumProjects, momentumObservations, refreshAt, unfoldedProjects } = result.union;
      const now = Date.now();
      if (momentumProjects !== undefined) {
        this.lastMomentum = { at: now, fields: { momentumProjects, momentumObservations, refreshAt, unfoldedProjects } };
      } else if (this.lastMomentum && now >= this.lastMomentum.at && now - this.lastMomentum.at <= 10 * 60_000) {
        return { ...result.union, ...this.lastMomentum.fields };
      } else {
        this.lastMomentum = undefined;
      }
    }
    return result.union;
  }
}
