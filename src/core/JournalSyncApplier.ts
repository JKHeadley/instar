/**
 * JournalSyncApplier — the RECEIVE (and own-stream SERVE) side of coherence
 * journal replication (P1.3 of multi-machine coherence).
 *
 * Spec: docs/specs/COHERENCE-JOURNAL-SPEC.md §3.4 (replication trust model —
 * ALL seven rules), §3.1 (stream/meta layout), §5 (trust model).
 *
 * This class is PURE and MESH-INDEPENDENT. It owns disk state only; another
 * workstream wires the `journal-sync` MeshRpc verb, the `session-status`
 * advert, and the delta-request loop on top of it. It NEVER imports MeshRpc,
 * the server, or the mesh dispatcher — it is the engine those call.
 *
 * Replica layout (§3.1): peer copies of machine M's stream of kind K live at
 *   <stateDir>/state/coherence-journal/peers/<safeMachineId(M)>.<kind>.jsonl
 * Project Momentum also retains <safeMachineId(M)>.<kind>.<lastSeq>.jsonl archives.
 * Each peer has one sidecar
 *   <stateDir>/state/coherence-journal/peers/<safeMachineId(M)>.meta.json
 * holding the stream-set incarnation token (top-level, mirroring the writer's
 * own meta so `CoherenceJournalReader.readIncarnation` parses it) plus per-kind
 * apply bookkeeping (lastHeldSeq, status, suspect/flap counters, gap sentinels)
 * and the bounded quarantine record.
 *
 * The receive-side §4.1 durability rule lives HERE: a replica append fsyncs
 * BEFORE the entries are reported `applied`, so a journal-sync ack is an
 * ack-after-durable-commit. Author-side durability is the writer's separate
 * best-effort flush window — this is the receiver's contract.
 *
 * Trust model enforced (§3.4):
 *  1. FIRST-HOP SENDER BINDING — every entry's `machine` must === the
 *     authenticated sender; the target file derives from the sender, NEVER a
 *     payload field. Forged entries are rejected + counted, never appended.
 *  2. SCHEMA-VALIDATED APPLY — per entry: parseable + size-cap, seq exactly
 *     lastHeldSeq+1, ts parses, kind known-or-ignorable, data passes the kind's
 *     typed schema. ANY failure marks the stream `suspect` and STOPS the batch
 *     at the last valid line. `suspect` self-clears after K=20 consecutive
 *     valid in-order applies.
 *  3. INCARNATION FENCING — a known stream arriving with a NEW incarnation
 *     quarantines the old replica (rename aside, ≤2 kept per stream), starts
 *     fresh, and surfaces a coalesced divergence signal (per-machine 10min
 *     window); >3 flips in the window → status `reset-flapping`, surfaced once.
 *  4. TRUNCATION SIGNALS — a batch may carry `oldestRetainedSeq`; when
 *     lastHeldSeq+1 < oldestRetainedSeq the receiver records a gap sentinel in
 *     the replica meta (NOT a fake journal line), fast-forwards lastHeldSeq to
 *     oldestRetainedSeq-1, and marks the stream `gapped` until the next clean
 *     apply. (Gap re-request PACING is the caller's job; this exposes status.)
 *
 * All replica writes go through the injected guardWrite seam (same seam as the
 * writer) and O_APPEND single-line writes. The applier is tolerant + bounded
 * everywhere and NEVER throws into its caller; degradation is surfaced via
 * counters and per-stream status.
 */

import crypto from 'node:crypto';
import { timedSync } from '../monitoring/timedSync.js';
import fs from 'node:fs';
import path from 'node:path';

import { APP_PLACEMENT_KEY } from './CoherenceJournal.js';
import {
  type ThreadlineConversationAction,
  type GuardLatchAction,
  DEFAULT_RETENTION,
  JOURNAL_KINDS,
  sanitizeMachineId,
  readTailTolerant,
  type JournalEntry,
  type JournalKind,
  type JournalFs,
  type AutonomousAction,
  type PlacementReason,
  type SessionStatus,
  REPLICATED_RECORD_MAX_ENTRY_BYTES,
} from './CoherenceJournal.js';
import {
  validateReplicatedEnvelope,
  type ReplicatedKindRegistry,
  type EnvelopeValidationCounters,
} from './ReplicatedRecordEnvelope.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

// ---- tunables (§3.4) -------------------------------------------------------

/** Per-entry size cap on the receive side (§3.4 rule 2). Mirrors the writer's
 *  DEFAULT_MAX_ENTRY_BYTES (source of truth: CoherenceJournal.ts). */
export const APPLIER_MAX_ENTRY_BYTES = 8 * 1024;
/** Consecutive valid in-order applies that self-clear `suspect` (§3.4 rule 2). */
export const SUSPECT_CLEAR_THRESHOLD = 20;
/** Quarantined replica files kept per stream before evicting the oldest (rule 3). */
export const MAX_QUARANTINE_PER_STREAM = 2;
/** Incarnation-flap coalescing window per machine (rule 3). */
export const FLAP_WINDOW_MS = 10 * 60 * 1000;
/** Flips within the window past this → `reset-flapping`, surfaced once (rule 3). */
export const FLAP_RESET_THRESHOLD = 3;
/** Default serve-batch size cap (§3.4 rule 5 — journalSyncMaxBatchBytes). */
export const DEFAULT_MAX_BATCH_BYTES = 262144;
/** Reverse-tail read ceiling when reading own stream to serve. */
const SERVE_READ_BYTE_CEILING = 64 * 1024 * 1024;

const PROJECT_KIND = 'project-momentum-record';
const PROJECT_FILE_BYTES = DEFAULT_RETENTION[PROJECT_KIND].maxFileBytes;

// ---- public types ----------------------------------------------------------

/** Per-stream replication status surfaced to the caller (§3.4 rule 4). */
export type StreamReplStatus = 'current' | 'behind' | 'gapped' | 'suspect' | 'reset-flapping';

/** One stream's apply bookkeeping, persisted in the peer meta sidecar. */
export interface PeerKindState {
  /** Highest contiguously-applied seq held locally for this peer+kind. */
  lastHeldSeq: number;
  status: StreamReplStatus;
  /** Consecutive valid in-order applies since the stream last went `suspect`. */
  consecutiveValid: number;
  /** Gap sentinels recorded by truncation fast-forwards (§3.4 rule 4). */
  gaps: GapSentinel[];
}

/** A recorded hole in a replica stream (rule 4) — meta bookkeeping, NOT a line. */
export interface GapSentinel {
  /** First seq known-missing (the old lastHeldSeq+1). */
  fromSeq: number;
  /** Last seq known-missing (oldestRetainedSeq-1). */
  toSeq: number;
  /** When this machine recorded the gap. */
  recordedAt: string;
}

/** The peer meta sidecar (§3.1) — incarnation top-level (reader-compatible). */
export interface PeerMeta {
  incarnation: string;
  /** Per-kind apply bookkeeping. */
  kinds: Partial<Record<JournalKind, PeerKindState>>;
  /** Incarnation flips observed (timestamps ms) for the flap window. */
  flipsMs: number[];
  /** Sticky once a machine has been flagged reset-flapping (surfaced once). */
  resetFlapping: boolean;
}

/** A divergence signal coalesced per machine within FLAP_WINDOW_MS (rule 3). */
export interface DivergenceSignal {
  machineId: string;
  kind: JournalKind;
  oldIncarnation: string;
  newIncarnation: string;
  at: string;
}

/** One stream's slice of an inbound batch. */
export interface ApplyBatchStream {
  kind: JournalKind;
  incarnation: string;
  entries: JournalEntry[];
  /** Optional truncation watermark (§3.4 rule 4). */
  oldestRetainedSeq?: number;
}

/** Result of an apply() call — never thrown, fully observable. */
export interface ApplyResult {
  /** Total entries durably appended across all streams in this call. */
  applied: number;
  /** Entries rejected by first-hop sender binding (rule 1). */
  forgedEntries: number;
  /** Entries dropped as duplicates (seq <= lastHeldSeq) — silent (rule 2). */
  duplicates: number;
  /** Entries failing schema/seq/size/ts validation (rule 2). */
  invalidEntries: number;
  /** Streams marked suspect in this call (rule 2). */
  suspectStreams: number;
  /** Streams quarantined for a new incarnation in this call (rule 3). */
  quarantined: number;
  /** Truncation gaps recorded in this call (rule 4). */
  gapsRecorded: number;
  /** Append batches skipped because guardWrite refused (never thrown). */
  guardSkips: number;
  /** Divergence signals emitted (coalesced) in this call (rule 3). */
  signals: DivergenceSignal[];
  /** Per-stream final status after this call. */
  statuses: Record<string, StreamReplStatus>;
}

/** Aggregate degradation counters (lifetime). */
export interface ApplierDegradation {
  applied: number;
  forgedEntries: number;
  duplicates: number;
  invalidEntries: number;
  suspectMarks: number;
  quarantines: number;
  gapsRecorded: number;
  guardSkips: number;
  appendErrors: number;
  signals: number;
}

export interface JournalSyncApplierConfig {
  /** Absolute path to the agent's `.instar/` directory (the stateDir). */
  stateDir: string;
  /**
   * Injected standby read-only guard (§3.1). Called with the target replica
   * file path before each append batch; throwing skips the batch + counts.
   * Same seam the writer uses (`StateManager.guardJournalWrite`).
   */
  guardWrite?: (filePath: string) => void;
  /** Optional clock override (tests). */
  now?: () => Date;
  /** Optional logger; called once per failure class. */
  logger?: (msg: string) => void;
  /** Optional fs seam for fault-injection tests. Defaults to node:fs. */
  fsImpl?: JournalFs;
  /**
   * Write the peer meta sidecar off the main thread (the server sets this). The replica is still
   * appended and fdatasync'd synchronously first; only the small meta temp-write + rename becomes
   * async, one write in flight per peer with the newest meta queued behind it, so the main thread
   * never waits on a slow disk (4.5 s on 12 Dec 2026 during a main check). The in-memory meta
   * cache stays the running source of truth; call `flushMeta()` before a planned exit.
   * Absent/false ⇒ the synchronous write, unchanged.
   */
  asyncMetaWrite?: boolean;
  /** Async write seam for `asyncMetaWrite` (tests). Defaults to fs.promises writeFile + rename. */
  metaWriteAsync?: (tmpPath: string, data: string, finalPath: string) => Promise<void>;
  /** Per-entry size cap override. Default APPLIER_MAX_ENTRY_BYTES. */
  maxEntryBytes?: number;
  /**
   * The replicated-kind registry (WS2 send-side receive half). Injected so the
   * applier can VALIDATE + APPLY a registered `*-record` kind a peer serves —
   * without it, a peer's learning-record would be marked `invalid` and
   * suspect-flag the stream (the receive-only gap). ABSENT ⇒ unchanged behavior
   * (only the 5 lifecycle kinds validate). The registry is the SAME instance the
   * journal writer + the stateSyncReceive advert read (one source of truth).
   */
  replicatedRegistry?: ReplicatedKindRegistry;
  /**
   * Optional derived-index observer for replicated records. Called only after a
   * peer replica batch has been written and fdatasync has returned, so the index
   * tracks durable bytes, never uncommitted inbound data.
   */
  onReplicatedRecordsCommitted?: (senderMachineId: string, kind: JournalKind, entries: JournalEntry[]) => void;
}

function realFs(): JournalFs {
  return {
    openSync: fs.openSync,
    writeSync: fs.writeSync,
    fdatasyncSync: fs.fdatasyncSync,
    closeSync: fs.closeSync,
    existsSync: fs.existsSync,
    statSync: fs.statSync,
    renameSync: fs.renameSync,
    writeFileSync: fs.writeFileSync,
    readFileSync: fs.readFileSync,
    readdirSync: fs.readdirSync,
    truncateSync: fs.truncateSync,
    mkdirSync: fs.mkdirSync,
    readSync: fs.readSync,
  };
}

/** Replicated kinds whose peer records are this applier's evidence for a switched-off sync feature. */
const STATE_SYNC_FEATURE_BY_KIND: Readonly<Record<string, string>> = {
  'relationship-record': 'multiMachine.stateSync.relationships',
  'user-record': 'multiMachine.stateSync.userRegistry',
  'topic-operator-record': 'multiMachine.stateSync.topicOperator',
  'threadline-pairing-record': 'multiMachine.stateSync.threadlinePairing',
  'class-review-record': 'multiMachine.stateSync.classReview',
  'evolution-action-record': 'multiMachine.stateSync.evolutionActions',
  'knowledge-record': 'multiMachine.stateSync.knowledge',
  'learning-record': 'multiMachine.stateSync.learnings',
  'pref-record': 'multiMachine.stateSync.preferences',
  'topic-pin-record': 'multiMachine.seamlessness.ws13PinReplicate',
  'chief-of-staff-record': 'multiMachine.stateSync.chiefOfStaff',
  'work-card-record': 'multiMachine.stateSync.workBoard',
  'trust-grant-record': 'multiMachine.stateSync.trustJourney',
  'trust-outcome-record': 'multiMachine.stateSync.trustJourneyOutcomes',
  'project-app-record': 'multiMachine.stateSync.projectApps',
  'project-app-blob': 'multiMachine.stateSync.projectAppBlobs',
  'conversation-graph-suggestion-record': 'multiMachine.stateSync.conversationGraphSuggestions',
  'telegram-topic-name-record': 'multiMachine.stateSync.telegramTopicNames',
  'context-layer-record': 'multiMachine.stateSync.contextLayers',
  'project-momentum-record': 'multiMachine.stateSync.projectMomentum',
  'session-transcript-checkpoint': 'multiMachine.stateSync.sessionTranscripts',
  'antigravity-settings-record': 'multiMachine.stateSync.antigravitySettings',
  'level1-endorsement': 'multiMachine.stateSync.level1Endorsement',
};
/** A peer retries a refused batch every sync, so one row per stream and verdict per hour. */
const STATE_SYNC_REFUSAL_EVIDENCE_WINDOW_MS = 60 * 60 * 1000;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class JournalSyncApplier {
  private readonly stateDir: string;
  private readonly guardWrite?: (filePath: string) => void;
  private readonly now: () => Date;
  private readonly logger?: (msg: string) => void;
  private readonly io: JournalFs;
  private readonly maxEntryBytes: number;
  /** The replicated-kind registry (WS2 send-side receive half). Settable because the
   *  applier is constructed before the registry is populated (server.ts boot order);
   *  the config option is for tests that have the registry up front. */
  private replicatedRegistry?: ReplicatedKindRegistry;
  private replicatedCommitObserver?: (senderMachineId: string, kind: JournalKind, entries: JournalEntry[]) => void;

  /** In-memory meta cache per peer machine (keyed by RAW machineId). */
  private metaCache = new Map<string, PeerMeta>();
  private readonly asyncMetaWrite: boolean;
  private readonly metaWriteAsync: (tmpPath: string, data: string, finalPath: string) => Promise<void>;
  /** Per peer: the meta write in flight, and the newest serialized meta waiting behind it. */
  private metaWrites = new Map<string, { inFlight: Promise<void>; pending: string | null }>();
  /** Peers whose newest async meta write failed (cleared by a later success). */
  private metaWriteFailed = new Set<string>();
  /** Set by closeMetaWrites(): from then on every meta write is synchronous again. */
  private metaWritesClosed = false;
  /** Peers whose new incarnation is not yet on disk: no replica row is appended until it is. */
  private incarnationFencePending = new Set<string>();
  /** Peers whose flip could not move every old replica aside yet: no row is appended until it has. */
  private quarantinePending = new Set<string>();
  /** `${peer}\0${kind}` replica files whose torn tail could not be cut: no row is appended to them. */
  private tailUnsafe = new Set<string>();

  private degradation: ApplierDegradation = {
    applied: 0,
    forgedEntries: 0,
    duplicates: 0,
    invalidEntries: 0,
    suspectMarks: 0,
    quarantines: 0,
    gapsRecorded: 0,
    guardSkips: 0,
    appendErrors: 0,
    signals: 0,
  };
  private loggedClasses = new Set<string>();

  constructor(config: JournalSyncApplierConfig) {
    this.stateDir = config.stateDir;
    this.guardWrite = config.guardWrite;
    this.now = config.now ?? (() => new Date());
    this.logger = config.logger;
    this.io = config.fsImpl ?? realFs();
    this.asyncMetaWrite = config.asyncMetaWrite === true;
    this.metaWriteAsync = config.metaWriteAsync ?? (async (tmpPath, data, finalPath) => {
      await fs.promises.writeFile(tmpPath, data, { mode: 0o644 });
      await fs.promises.rename(tmpPath, finalPath);
    });
    this.maxEntryBytes = config.maxEntryBytes ?? APPLIER_MAX_ENTRY_BYTES;
    this.replicatedRegistry = config.replicatedRegistry;
    this.replicatedCommitObserver = config.onReplicatedRecordsCommitted;
  }

  /** The per-entry byte cap for a kind — RAISED for replicated `*-record` kinds so
   *  a fat-but-legal record the writer emitted is not rejected as oversize on
   *  receive (must match CoherenceJournal.maxEntryBytesForKind). */
  private maxEntryBytesForKind(kind: JournalKind): number {
    return this.replicatedRegistry?.isReplicatedKind(kind)
      ? REPLICATED_RECORD_MAX_ENTRY_BYTES
      : this.maxEntryBytes;
  }

  getDegradation(): Readonly<ApplierDegradation> {
    return { ...this.degradation };
  }

  /** Inject the replicated-kind registry (WS2 send-side). Called once at wiring time
   *  after the concrete stores register, so a peer's registered `*-record` kind
   *  validates + applies instead of suspect-flagging the stream. Idempotent. */
  setReplicatedKindRegistry(registry: ReplicatedKindRegistry | undefined): void {
    this.replicatedRegistry = registry;
  }

  /**
   * Attach/replace the derived-index observer after boot wiring has constructed
   * the peer-stream reader. The replica files remain authoritative; this observer
   * is only an incremental cache update.
   */
  setReplicatedRecordCommitObserver(observer: ((senderMachineId: string, kind: JournalKind, entries: JournalEntry[]) => void) | undefined): void {
    this.replicatedCommitObserver = observer;
  }

  // ---- advert state (for delta requests) ---------------------------------

  /**
   * What this machine holds per peer stream — `{ machineId → { kind →
   * { incarnation, lastSeq } } }` — so the caller can compare against a peer's
   * advert and request only the missing ranges (§3.4 rule 5). Sourced from the
   * persisted peer meta (incarnation + per-kind lastHeldSeq).
   */
  getAdvertState(): Record<string, Record<string, { incarnation: string; lastSeq: number }>> {
    const out: Record<string, Record<string, { incarnation: string; lastSeq: number }>> = {};
    for (const machineId of this.discoverPeerMachines()) {
      const meta = this.loadMeta(machineId);
      const perKind: Record<string, { incarnation: string; lastSeq: number }> = {};
      for (const kind of JOURNAL_KINDS) {
        const ks = meta.kinds[kind];
        // Surface a stream only if we hold something for it (lastHeldSeq > 0)
        // OR it has bookkeeping (a gap/suspect). A bare zero is "nothing held".
        if (ks && (ks.lastHeldSeq > 0 || ks.status !== 'current' || ks.gaps.length > 0)) {
          perKind[kind] = { incarnation: meta.incarnation, lastSeq: ks.lastHeldSeq };
        }
      }
      if (Object.keys(perKind).length > 0) out[machineId] = perKind;
    }
    return out;
  }

  /** Per-stream replication status (§3.4 rule 4 — caller drives gap pacing). */
  getStreamStatus(): Record<string, StreamReplStatus> {
    const out: Record<string, StreamReplStatus> = {};
    for (const machineId of this.discoverPeerMachines()) {
      const meta = this.loadMeta(machineId);
      if (meta.resetFlapping) {
        // A reset-flapping machine surfaces that status across all its kinds.
        for (const kind of JOURNAL_KINDS) {
          if (meta.kinds[kind]) out[`${machineId}.${kind}`] = 'reset-flapping';
        }
      }
      for (const kind of JOURNAL_KINDS) {
        const ks = meta.kinds[kind];
        if (!ks) continue;
        const key = `${machineId}.${kind}`;
        if (out[key]) continue; // reset-flapping already wins
        out[key] = ks.status;
      }
    }
    return out;
  }

  // ---- apply (the RECEIVE side, §3.4 rules 1-4) --------------------------

  /**
   * Apply an inbound batch from `senderMachineId` (the AUTHENTICATED envelope
   * identity). Implements §3.4 rules 1-4. Never throws; the result is fully
   * observable. The target replica files derive from `senderMachineId` only —
   * NEVER from any payload field.
   */
  apply(senderMachineId: string, batch: ApplyBatchStream[]): ApplyResult {
    const result: ApplyResult = {
      applied: 0,
      forgedEntries: 0,
      duplicates: 0,
      invalidEntries: 0,
      suspectStreams: 0,
      quarantined: 0,
      gapsRecorded: 0,
      guardSkips: 0,
      signals: [],
      statuses: {},
    };
    try {
      if (!senderMachineId || typeof senderMachineId !== 'string') return result;
      const meta = this.loadMeta(senderMachineId);

      for (const stream of batch || []) {
        try {
          this.applyStream(senderMachineId, meta, stream, result);
        } catch (e) {
          // A single bad stream slice must never poison the rest of the batch.
          this.log('apply-stream', `[journal-sync] applyStream failed for ${stream?.kind}: ${(e as Error)?.message}`);
          featureEvidence.recordAtMostEvery('multiMachine.coherenceJournal', `apply-stream:${senderMachineId}`, 3_600_000, { kind: 'error', reason: 'apply-stream-failed', context: { senderMachineId, journalKind: String(stream?.kind ?? 'unknown') } });
        }
      }

      // Persist the (possibly mutated) meta once per apply call.
      this.persistMeta(senderMachineId, meta);

      // Final per-stream statuses for the caller.
      for (const kind of JOURNAL_KINDS) {
        const ks = meta.kinds[kind];
        if (ks) {
          result.statuses[`${senderMachineId}.${kind}`] = meta.resetFlapping ? 'reset-flapping' : ks.status;
        }
      }
      // A peer syncs every few seconds: one row per peer and verdict per ten minutes, carrying how many it stands for.
      const refused = result.forgedEntries + result.invalidEntries + result.quarantined;
      if (result.applied > 0 || refused > 0) {
        featureEvidence.recordAtMostEvery('multiMachine.coherenceJournal', `apply:${senderMachineId}:${refused > 0 ? 'refused' : 'ok'}`, 600_000, {
          kind: refused > 0 ? 'error' : 'fired',
          reason: refused > 0 ? 'batch-entries-refused' : 'batch-applied',
          context: { senderMachineId, applied: result.applied, duplicates: result.duplicates, forged: result.forgedEntries, invalid: result.invalidEntries, quarantined: result.quarantined, gaps: result.gapsRecorded },
        });
      }
    } catch (e) {
      this.log('apply', `[journal-sync] apply failed (swallowed): ${(e as Error)?.message}`);
      featureEvidence.recordAtMostEvery('multiMachine.coherenceJournal', `apply:${senderMachineId}:failed`, 3_600_000, { kind: 'error', reason: 'apply-failed', context: { senderMachineId } });
    }
    return result;
  }

  private applyStream(
    senderMachineId: string,
    meta: PeerMeta,
    stream: ApplyBatchStream,
    result: ApplyResult,
  ): void {
    if (!stream || !JOURNAL_KINDS.includes(stream.kind)) {
      // Unknown / ignorable kind: nothing applied, no poisoning (forward-compat).
      return;
    }
    const kind = stream.kind;
    const incarnation = typeof stream.incarnation === 'string' ? stream.incarnation : '';

    // An incarnation transition (first adoption or a flip) is written to disk synchronously BEFORE any
    // replica row of the new incarnation, so the on-disk meta always names the incarnation of the rows
    // in the replica file (the load-time reconcile relies on it). If an async meta write is still in
    // flight for this peer, the stream waits for the next sync (nothing applied, the peer re-sends):
    // a late rename of the older meta must never land after the transition.
    const transition = !meta.incarnation || (incarnation !== '' && incarnation !== meta.incarnation);
    if (transition && this.metaWrites.has(senderMachineId)) {
      this.log(`fence-defer-${senderMachineId}`, `[journal-sync] incarnation change for ${senderMachineId} deferred until its meta write lands`);
      return;
    }

    // First batch ever for this peer: adopt its incarnation (no quarantine —
    // there is no old history to fence against).
    if (!meta.incarnation) {
      meta.incarnation = incarnation || this.mintIncarnation();
    }

    // §3.4 rule 3 — INCARNATION FENCING. A KNOWN stream arriving with a NEW
    // incarnation quarantines the old replica + starts fresh + signals.
    if (incarnation && incarnation !== meta.incarnation) {
      this.handleIncarnationFlip(senderMachineId, meta, kind, incarnation, result);
    }
    if (transition) this.incarnationFencePending.add(senderMachineId);
    // Every old replica must be aside before the new incarnation is fenced or any row of it appended.
    if (this.quarantinePending.has(senderMachineId)) {
      let allAside = true;
      for (const k of JOURNAL_KINDS) allAside = this.quarantineReplica(senderMachineId, k) && allAside;
      if (!allAside) return;
      this.quarantinePending.delete(senderMachineId);
    }
    if (this.incarnationFencePending.has(senderMachineId)) {
      if (this.metaWrites.has(senderMachineId) || !this.writeMetaFence(senderMachineId, meta)) return;
      this.incarnationFencePending.delete(senderMachineId);
    }

    const ks = this.ensureKind(meta, kind);

    // A torn replica tail that could not be cut at load is retried; until it is cut, nothing is appended.
    const tailKey = `${senderMachineId}\0${kind}`;
    if (this.tailUnsafe.has(tailKey)) {
      const seq = this.replicaTail(senderMachineId, kind);
      if (seq === 'unsafe') return;
      this.tailUnsafe.delete(tailKey);
      if (seq !== null && seq > ks.lastHeldSeq) ks.lastHeldSeq = seq;
    }

    // §3.4 rule 4 — TRUNCATION SIGNAL. If our next-needed seq fell below what
    // the peer still retains, record a gap sentinel + fast-forward + mark gapped.
    if (typeof stream.oldestRetainedSeq === 'number' && Number.isFinite(stream.oldestRetainedSeq)) {
      const nextNeeded = ks.lastHeldSeq + 1;
      if (nextNeeded < stream.oldestRetainedSeq) {
        ks.gaps.push({
          fromSeq: nextNeeded,
          toSeq: stream.oldestRetainedSeq - 1,
          recordedAt: this.now().toISOString(),
        });
        // Bound the gap record (No Unbounded Loops) — keep the most recent few.
        if (ks.gaps.length > 16) ks.gaps.splice(0, ks.gaps.length - 16);
        ks.lastHeldSeq = stream.oldestRetainedSeq - 1;
        ks.status = 'gapped';
        ks.consecutiveValid = 0;
        this.degradation.gapsRecorded++;
        result.gapsRecorded++;
      }
    }

    // §3.4 rules 1 + 2 — validate every entry IN ORDER, append durably, stop at
    // the first failure (suspect), skip duplicates silently.
    const toAppend: string[] = [];
    let stopped = false;
    for (const entry of stream.entries || []) {
      const verdict = this.validateEntry(senderMachineId, kind, entry, ks.lastHeldSeq + toAppend.length);
      if (verdict === 'forged') {
        this.degradation.forgedEntries++;
        result.forgedEntries++;
        this.recordStateSyncRefusal(senderMachineId, kind, 'forged');
        // Rule 1: a forged entry is rejected + counted. It is NOT a torn write
        // (it's a trust violation), so it does NOT mark the stream suspect; we
        // simply do not append it and stop the batch (cannot trust ordering past it).
        stopped = true;
        break;
      }
      if (verdict === 'duplicate') {
        this.degradation.duplicates++;
        result.duplicates++;
        continue; // silent drop, keep scanning (rule 2)
      }
      if (verdict === 'invalid') {
        this.degradation.invalidEntries++;
        result.invalidEntries++;
        this.recordStateSyncRefusal(senderMachineId, kind, 'invalid');
        // Rule 2: ANY failure marks suspect + STOPS the batch at the last valid.
        this.markSuspect(ks);
        this.degradation.suspectMarks++;
        result.suspectStreams++;
        stopped = true;
        break;
      }
      // valid + in order → queue for durable append.
      toAppend.push(JSON.stringify(entry));
    }

    if (toAppend.length === 0) {
      return; // nothing to durably write (all dup/forged/invalid, or empty)
    }

    const appendedCount = this.durablyAppend(senderMachineId, kind, toAppend, result);
    if (appendedCount > 0) {
      ks.lastHeldSeq += appendedCount;
      // §3.4 rule 2 — `suspect` self-clears after K consecutive valid in-order
      // applies. A clean apply that advances the stream out of `gapped` returns
      // it to `current`/`behind` honestly.
      if (ks.status === 'suspect') {
        ks.consecutiveValid += appendedCount;
        if (ks.consecutiveValid >= SUSPECT_CLEAR_THRESHOLD) {
          ks.status = 'current';
          ks.consecutiveValid = 0;
        }
      } else if (ks.status === 'gapped') {
        // A clean apply after a gap returns the stream to current (the hole is
        // recorded in meta; the read API reports it honestly via the sentinel).
        ks.status = 'current';
        ks.consecutiveValid = 0;
      } else {
        ks.consecutiveValid += appendedCount;
        ks.status = 'current';
      }
    }

    // If the batch stopped short (invalid/forged) the stream is "behind" the
    // peer's advert from the caller's POV — but suspect/quarantine status wins.
    if (stopped && ks.status === 'current') {
      ks.status = 'behind';
    }
  }

  /**
   * Per-entry verdict (§3.4 rules 1 + 2). `expectedSeq` is lastHeldSeq + count
   * already queued this batch, so seq must be exactly contiguous.
   */
  private validateEntry(
    senderMachineId: string,
    kind: JournalKind,
    entry: JournalEntry,
    lastHeldSeq: number,
  ): 'valid' | 'forged' | 'duplicate' | 'invalid' {
    if (!entry || typeof entry !== 'object') return 'invalid';

    // Rule 1: FIRST-HOP SENDER BINDING. entry.machine must === the sender.
    if (typeof entry.machine !== 'string' || entry.machine !== senderMachineId) {
      return 'forged';
    }

    // Failure evidence namespaces are origin-qualified. Bind the inner origin
    // as well as the transport entry, so a peer cannot impersonate another
    // case's sole writer. Other historical kinds keep their existing contract.
    if (kind === 'failure-callout-chunk' && entry.data?.origin !== senderMachineId) return 'forged';
    // Transcript checkpoints (native-conversation-any-machine-access §3f) come only from the machine
    // that ran the session: the inner origin and the named source must both be the sender.
    if (kind === 'session-transcript-checkpoint' && (entry.data?.origin !== senderMachineId || entry.data?.sourceMachineId !== senderMachineId)) return 'forged';

    // Size cap (parseable ≤ cap). The line we'd write is the serialized entry.
    let line: string;
    try {
      line = JSON.stringify(entry);
    } catch {
      return 'invalid';
    }
    if (Buffer.byteLength(line, 'utf-8') > this.maxEntryBytesForKind(kind)) return 'invalid';

    // kind binding — the entry must belong to the stream slice it arrived in.
    if (entry.kind !== kind) return 'invalid';

    // seq must be a finite integer; <= lastHeld is a duplicate (silent drop),
    // != lastHeld+1 (a forward gap) is invalid (stop the batch).
    const seq = entry.seq;
    if (typeof seq !== 'number' || !Number.isFinite(seq) || Math.floor(seq) !== seq) return 'invalid';
    if (seq <= lastHeldSeq) return 'duplicate';
    if (seq !== lastHeldSeq + 1) return 'invalid';

    // ts must parse.
    if (typeof entry.ts !== 'string' || Number.isNaN(Date.parse(entry.ts))) return 'invalid';

    // topic, when present, must be a finite number.
    if (entry.topic !== undefined && (typeof entry.topic !== 'number' || !Number.isFinite(entry.topic))) {
      return 'invalid';
    }

    // data must pass the kind's typed schema.
    if (!this.validateData(kind, entry.data)) return 'invalid';

    return 'valid';
  }

  /**
   * §3.2 typed schema validation — MIRRORED from CoherenceJournal.validate()
   * (source of truth: src/core/CoherenceJournal.ts). The applier validates
   * STRICTLY (reject on unknown/extra fields too) so a peer's buggy/forged
   * writer cannot smuggle free text past the receiver. Returns true if the
   * data is a well-formed instance of the kind's schema.
   */
  private validateData(kind: JournalKind, data: unknown): boolean {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    const raw = data as Record<string, unknown>;
    const keys = Object.keys(raw);

    // WS2 send-side receive half: a registered replicated `*-record` kind
    // validates through the GENERIC envelope validator + its store schema — the
    // SAME strict discipline the writer applied (reject free text / unknown fields,
    // jail path-shaped fields, validate hlc + observed). Without this branch a
    // peer's learning-record would be `invalid` ⇒ suspect-flag the stream (the
    // receive-only gap). The counters are a no-op here — the applier surfaces
    // receive degradation via its own ApplierDegradation counters / suspect status,
    // not these per-field bumps; we only need the boolean verdict.
    const reg = this.replicatedRegistry?.getByKind(kind);
    if (reg) {
      const noopCounters: EnvelopeValidationCounters = {
        bumpSchemaReject: () => {},
        bumpDroppedField: () => {},
        bumpJailReject: () => {},
      };
      return validateReplicatedEnvelope(raw, reg.schema, noopCounters).ok;
    }

    if (kind === 'topic-placement') {
      // KEEP IN SYNC with CoherenceJournal.validate() topic-placement branch (the
      // emit-side source of truth). WS1.3/Fix #3 (#1311) added the 'reconcile' reason
      // AND the cooperative-handoff fields (status/transferTo/timestamp/drainInFlight)
      // on the emit side but NOT here — so a real cross-machine transferring record
      // failed receive-validation, marked the peer stream `suspect`, and halted
      // replication so the target never claimed (live two-machine proof catch,
      // 2026-06-30; in-process tests covered emit + applier-materialize, never this
      // receive-validation path). Mirror EXACTLY.
      const reasons: PlacementReason[] = ['user-move', 'placed', 'failover', 'released', 'quota-block-move', 'reconcile'];
      if (typeof raw.owner !== 'string' || !raw.owner) return false;
      if (typeof raw.epoch !== 'number' || !Number.isFinite(raw.epoch)) return false;
      if (typeof raw.reason !== 'string' || !reasons.includes(raw.reason as PlacementReason)) return false;
      if (raw.prevOwner !== undefined && typeof raw.prevOwner !== 'string') return false;
      // Fix #3 OPTIONAL handoff fields. Back-compat: an absent `status` is `active`.
      // A present-but-malformed field rejects the record (never a silent partial accept).
      if (raw.status !== undefined && raw.status !== 'active' && raw.status !== 'transferring' && raw.status !== 'released') return false;
      if (raw.transferTo !== undefined && typeof raw.transferTo !== 'string') return false;
      if (raw.timestamp !== undefined && (typeof raw.timestamp !== 'number' || !Number.isFinite(raw.timestamp))) return false;
      if (raw.drainInFlight !== undefined && typeof raw.drainInFlight !== 'boolean') return false;
      // app-conversations-in-the-pool §2.7: an app row carries its key and, for "bring it back here", the marker.
      if (raw.sessionKey !== undefined && (typeof raw.sessionKey !== 'string' || !APP_PLACEMENT_KEY.test(raw.sessionKey))) return false;
      if (raw.takeover !== undefined && raw.takeover !== true) return false;
      const known = ['owner', 'epoch', 'reason', 'prevOwner', 'status', 'transferTo', 'timestamp', 'drainInFlight', 'sessionKey', 'takeover'];
      return keys.every((k) => known.includes(k));
    }
    if (kind === 'session-lifecycle') {
      const statuses: SessionStatus[] = ['created', 'completed', 'killed', 'reaped', 'failed'];
      if (typeof raw.sessionId !== 'string' || !raw.sessionId) return false;
      if (typeof raw.status !== 'string' || !statuses.includes(raw.status as SessionStatus)) return false;
      if (raw.reapReason !== undefined && typeof raw.reapReason !== 'string') return false;
      if (raw.reapLogRef !== undefined && typeof raw.reapLogRef !== 'string') return false;
      const known = ['sessionId', 'status', 'reapReason', 'reapLogRef'];
      return keys.every((k) => known.includes(k));
    }
    if (kind === 'autonomous-run') {
      const actions: AutonomousAction[] = ['started', 'stopped'];
      if (typeof raw.action !== 'string' || !actions.includes(raw.action as AutonomousAction)) return false;
      if (typeof raw.runId !== 'string' || !raw.runId) return false;
      if (!Array.isArray(raw.artifactPaths)) return false;
      if (!raw.artifactPaths.every((p) => typeof p === 'string')) return false;
      const known = ['action', 'runId', 'artifactPaths'];
      return keys.every((k) => known.includes(k));
    }
    if (kind === 'threadline-conversation') {
      // P3 §3.1 — the receive-side mirror of CoherenceJournal.validate
      // (round-1: without this branch the applier rejects the kind and
      // suspect-flags the sending peer).
      const actions: ThreadlineConversationAction[] = ['started', 'bound', 'unbound', 'closed'];
      if (typeof raw.action !== 'string' || !actions.includes(raw.action as ThreadlineConversationAction)) return false;
      if (typeof raw.conversationId !== 'string' || !raw.conversationId || raw.conversationId.length > 256) return false;
      if (typeof raw.peerFingerprint !== 'string' || !raw.peerFingerprint || raw.peerFingerprint.length > 256) return false;
      if (raw.topicId !== undefined && (typeof raw.topicId !== 'number' || !Number.isFinite(raw.topicId))) return false;
      const known = ['action', 'conversationId', 'peerFingerprint', 'topicId'];
      return keys.every((k) => known.includes(k));
    }
    if (kind === 'guard-latch') {
      // green-pr-automerge R9/R7 — receive-side mirror of CoherenceJournal.validate.
      const actions: GuardLatchAction[] = ['set', 'clear'];
      if (typeof raw.latchKind !== 'string' || !raw.latchKind || raw.latchKind.length > 64) return false;
      if (typeof raw.latchId !== 'string' || !raw.latchId || raw.latchId.length > 128) return false;
      if (typeof raw.action !== 'string' || !actions.includes(raw.action as GuardLatchAction)) return false;
      if (typeof raw.epoch !== 'number' || !Number.isFinite(raw.epoch)) return false;
      if (typeof raw.seq !== 'number' || !Number.isFinite(raw.seq)) return false;
      if (raw.reason !== undefined && typeof raw.reason !== 'string') return false;
      const known = ['latchKind', 'latchId', 'action', 'epoch', 'seq', 'reason'];
      return keys.every((k) => known.includes(k));
    }
    if (kind === 'ssh-direction-proof') {
      const stringFields = ['sourceMachineId', 'targetMachineId', 'observerBootId', 'endpointId', 'targetHostKeyFingerprint', 'verifiedAt', 'expiresAt', 'challengeDigest', 'machineSignature'];
      if (!stringFields.every(field => typeof raw[field] === 'string' && String(raw[field]).length >= 1 && String(raw[field]).length <= 512)) return false;
      const numberFields = ['pairingEpoch', 'sourceClientKeyGeneration', 'targetHostKeyGeneration'];
      if (!numberFields.every(field => Number.isSafeInteger(raw[field]) && Number(raw[field]) >= 1)) return false;
      if (Number.isNaN(Date.parse(String(raw.verifiedAt))) || Number.isNaN(Date.parse(String(raw.expiresAt)))) return false;
      return keys.every(key => stringFields.includes(key) || numberFields.includes(key));
    }
    return false;
  }

  // ---- incarnation fencing (§3.4 rule 3) ---------------------------------

  private handleIncarnationFlip(
    senderMachineId: string,
    meta: PeerMeta,
    kind: JournalKind,
    newIncarnation: string,
    result: ApplyResult,
  ): void {
    const oldIncarnation = meta.incarnation;

    // Quarantine every existing replica file for this peer (rename aside),
    // bounded at MAX_QUARANTINE_PER_STREAM per stream (oldest evicted).
    let allAside = true;
    for (const k of JOURNAL_KINDS) {
      allAside = this.quarantineReplica(senderMachineId, k) && allAside;
    }
    if (!allAside) this.quarantinePending.add(senderMachineId);
    this.degradation.quarantines++;
    result.quarantined++;

    // Reset ALL per-kind apply state — a fresh incarnation is a fresh history.
    meta.incarnation = newIncarnation;
    meta.kinds = {};

    // Record the flip in the coalescing window and decide flapping.
    const nowMs = this.now().getTime();
    meta.flipsMs.push(nowMs);
    meta.flipsMs = meta.flipsMs.filter((t) => nowMs - t <= FLAP_WINDOW_MS);

    if (meta.flipsMs.length > FLAP_RESET_THRESHOLD) {
      // Past the threshold → reset-flapping, surfaced ONCE.
      if (!meta.resetFlapping) {
        meta.resetFlapping = true;
        this.log(
          `flap-${senderMachineId}`,
          `[journal-sync] peer ${senderMachineId} is reset-flapping (${meta.flipsMs.length} incarnation flips in window)`,
        );
      }
      // No per-flip divergence signal once flapping — coalesced to the one above.
    } else {
      // Coalesce the divergence signal per machine within the window: emit one
      // signal per flip up to the threshold (these are the "loud" ones), but
      // only the FIRST flip in a fresh window emits to the caller — subsequent
      // ones within the window are folded (coalesced) into the lifetime count.
      const signal: DivergenceSignal = {
        machineId: senderMachineId,
        kind,
        oldIncarnation,
        newIncarnation,
        at: this.now().toISOString(),
      };
      // Coalescing: only surface to the caller if this is the first flip in the
      // current window (flipsMs has exactly 1 entry after the filter above).
      if (meta.flipsMs.length === 1) {
        result.signals.push(signal);
        this.degradation.signals++;
        this.log(
          `diverge-${senderMachineId}`,
          `[journal-sync] divergence: peer ${senderMachineId} new incarnation ${newIncarnation.slice(0, 8)} (old ${oldIncarnation.slice(0, 8)})`,
        );
      }
    }
  }

  /** Only numeric archives of this exact stream. A listing error must fence a replacement. */
  private projectArchives(file: string): string[] {
    const dir = path.dirname(file);
    const pattern = new RegExp('^' + escapeRegExp(path.basename(file, '.jsonl')) + '\\.(\\d+)\\.jsonl$');
    const archives: { file: string; seq: number }[] = [];
    let names: string[];
    try {
      names = this.io.readdirSync(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    for (const name of names) {
      const match = pattern.exec(name);
      if (match) archives.push({ file: path.join(dir, name), seq: Number(match[1]) });
    }
    return archives.sort((a, b) => b.seq - a.seq).map(a => a.file);
  }

  /** Move all parts aside before publishing a new incarnation, including on retry. */
  private quarantineReplica(senderMachineId: string, kind: JournalKind): boolean {
    const file = this.replicaFilePath(senderMachineId, kind);
    const stem = file.slice(0, -'.jsonl'.length);
    try {
      const parts = kind === PROJECT_KIND ? this.projectArchives(file) : [];
      if (this.io.existsSync(file)) parts.push(file);
      if (!parts.length) return true;
      let stamp = this.now().getTime();
      const target = (part: string) => stem + '.quarantine.' + stamp + part.slice(stem.length);
      // At most two prior generations are retained. Refuse an unresolved
      // collision instead of overwriting one when the clock repeats.
      for (let i = 0; i < MAX_QUARANTINE_PER_STREAM && parts.some(part => this.io.existsSync(target(part))); i++) stamp++;
      if (parts.some(part => this.io.existsSync(target(part)))) throw new Error('quarantine name collision');
      for (const part of parts) this.guardWrite?.(target(part));
      for (const part of parts) {
        this.io.renameSync(part, target(part));
      }
    } catch (e) { /* @silent-fallback-ok: logged, and false keeps the peer in quarantinePending, so appends wait and the next apply retries */
      this.log('quarantine', `[journal-sync] quarantine rename failed for ${kind}: ${(e as Error)?.message}`);
      return false;
    }
    this.pruneQuarantine(senderMachineId, kind);
    return true;
  }

  private pruneQuarantine(senderMachineId: string, kind: JournalKind): void {
    const safe = sanitizeMachineId(senderMachineId);
    const re = new RegExp(`^${escapeRegExp(`${safe}.${kind}.quarantine.`)}(\\d+)(?:\\.\\d+)?\\.jsonl$`);
    let names: string[];
    try {
      names = this.io.readdirSync(this.peersDirPath()) as string[];
    } catch {
      return;
    }
    const matched: { name: string; stamp: number }[] = [];
    for (const n of names) {
      const m = re.exec(n);
      if (m) matched.push({ name: n, stamp: Number(m[1]) });
    }
    const keep = new Set([...new Set(matched.map(m => m.stamp))].sort((a, b) => b - a).slice(0, MAX_QUARANTINE_PER_STREAM));
    const drop = matched.filter(m => !keep.has(m.stamp));
    for (const d of drop) {
      const p = path.join(this.peersDirPath(), d.name);
      try {
        // Receiver-managed peer replica eviction — through the destructive-fs
        // funnel (mirrors CoherenceJournal.pruneArchives, the source of truth
        // for journal file deletion).
        SafeFsExecutor.safeRmSync(p, { force: true, operation: 'journal-sync:prune-quarantine' });
      } catch (e) {
        this.log('quarantine-prune', `[journal-sync] quarantine prune failed for ${d.name}: ${(e as Error)?.message}`);
      }
    }
  }

  private replicaTail(machine: string, kind: JournalKind): number | null | 'unsafe' {
    const file = this.replicaFilePath(machine, kind);
    const tail = this.lastDurableSeq(file);
    if (kind !== PROJECT_KIND || tail !== null) return tail;
    try {
      const newest = this.projectArchives(file)[0];
      return newest ? this.lastDurableSeq(newest) : null;
    } catch (e) { /* @silent-fallback-ok: tailUnsafe holds appends until the next successful recovery */
      this.log('project-recovery', '[journal-sync] project replica recovery failed: ' + (e as Error).message);
      return 'unsafe';
    }
  }

  private projectArchive(file: string, seq: number): string {
    return file.slice(0, -'.jsonl'.length) + '.' + seq + '.jsonl';
  }

  // ---- durable append (§4.1 — ack-after-fsync) ---------------------------

  /**
   * Append validated lines to the peer replica file with O_APPEND single-line
   * writes, then fdatasync BEFORE returning the applied count (§4.1 — the
   * receiver's durability-before-ack rule lives HERE). Returns the number of
   * lines durably committed (0 if the guard refused or the open/write failed
   * before any byte landed). Never throws.
   */
  private durablyAppend(senderMachineId: string, kind: JournalKind, lines: string[], result: ApplyResult): number {
    const file = this.replicaFilePath(senderMachineId, kind);
    this.ensurePeersDir();

    // Injected standby guard — throwing skips the batch + counts (never thrown).
    try {
      if (this.guardWrite) this.guardWrite(file);
    } catch (e) { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      this.degradation.guardSkips++;
      result.guardSkips++;
      this.log('guard', `[journal-sync] guardWrite refused ${kind}: ${(e as Error)?.message}`);
      return 0;
    }

    let fd: number | null = null;
    let committed = 0;
    let beforeWrite: number | undefined;
    try {
      let size = kind === PROJECT_KIND && this.io.existsSync(file) ? this.io.statSync(file).size : 0;
      for (const [index, line] of lines.entries()) {
        const buf = Buffer.from(line + '\n', 'utf-8');
        if (kind === PROJECT_KIND && size && size + buf.length > PROJECT_FILE_BYTES) {
          if (fd !== null) {
            this.io.fdatasyncSync(fd);
            committed = index;
            beforeWrite = undefined;
            this.io.closeSync(fd);
            fd = null;
          }
          const seq = this.lastDurableSeq(file);
          if (typeof seq !== 'number') throw new Error('missing project archive sequence');
          const archive = this.projectArchive(file, seq);
          this.guardWrite?.(archive);
          if (this.io.existsSync(archive)) throw new Error('project archive already exists');
          this.io.renameSync(file, archive);
          size = 0;
        }
        fd ??= this.io.openSync(file, 'a');
        if (kind === PROJECT_KIND) beforeWrite ??= size;
        const written = this.io.writeSync(fd, buf, 0, buf.length);
        if (kind === PROJECT_KIND && written !== buf.length) throw new Error('short replica write');
        size += buf.length;
      }
      if (fd !== null) this.io.fdatasyncSync(fd);
      committed = lines.length;
    } catch (e) {
      this.degradation.appendErrors++;
      this.log('append', `[journal-sync] replica append/fsync failed for ${kind}: ${(e as Error)?.message}`);
      this.recordStateSyncRefusal(senderMachineId, kind, 'append-failed');
      // A retry starts at the first unconfirmed row. Leave the already
      // confirmed archive alone and roll back only this attempt's suffix.
      if (beforeWrite !== undefined) {
        try {
          this.io.truncateSync(file, beforeWrite);
        } catch (error) { /* @silent-fallback-ok: block appends pending tail repair */
          this.tailUnsafe.add(senderMachineId + '\0' + kind);
          this.log('project-tail', '[journal-sync] could not restore project tail: ' + (error as Error).message);
        }
      }
    } finally {
      if (fd !== null) {
        try {
          this.io.closeSync(fd);
        } catch {
          /* best-effort */
        }
      }
    }

    if (committed > 0) {
      this.degradation.applied += committed;
      result.applied += committed;
      // Pairing evidence is the inheritance decision (pairingReplicationWiring), not the copy.
      if (STATE_SYNC_FEATURE_BY_KIND[kind] && kind !== 'threadline-pairing-record') {
        featureEvidence.record(STATE_SYNC_FEATURE_BY_KIND[kind], {
          kind: 'fired',
          reason: 'peer-records-applied',
          context: { journalKind: kind, senderMachineId, applied: committed },
        });
      }
      this.notifyReplicatedRecordsCommitted(senderMachineId, kind, lines.slice(0, committed));
    }
    return committed;
  }

  private recordStateSyncRefusal(senderMachineId: string, kind: JournalKind, verdict: 'forged' | 'invalid' | 'append-failed'): void {
    const feature = STATE_SYNC_FEATURE_BY_KIND[kind];
    if (!feature) return;
    featureEvidence.recordAtMostEvery(feature, `${senderMachineId}|${verdict}`, STATE_SYNC_REFUSAL_EVIDENCE_WINDOW_MS, {
      kind: 'error',
      reason: `peer-record-${verdict}`,
      context: { journalKind: kind, senderMachineId, verdict },
    });
  }

  private notifyReplicatedRecordsCommitted(senderMachineId: string, kind: JournalKind, lines: string[]): void {
    if (!this.replicatedRegistry?.isReplicatedKind(kind) || !this.replicatedCommitObserver) return;
    const entries: JournalEntry[] = [];
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as JournalEntry;
        if (entry && entry.kind === kind && typeof entry.seq === 'number') entries.push(entry);
      } catch { /* @silent-fallback-ok: observer notification is derived-index maintenance; replica files remain authoritative and rebuildable. */
      }
    }
    if (entries.length === 0) return;
    try {
      this.replicatedCommitObserver(senderMachineId, kind, entries);
    } catch (e) { /* @silent-fallback-ok: derived-index observer failure must never endanger replica durability or ack accounting; parity/rebuild falls back to disk. */
      this.log('replicated-commit-observer', `[journal-sync] replicated commit observer failed for ${kind}: ${(e as Error)?.message}`);
    }
  }

  // ---- SERVE side (§3.4 rules 5 and 7 — own stream only) ------------------

  /**
   * Build a delta batch from THIS machine's OWN stream for a peer that is
   * behind (§3.4 rule 5). Reads one kind of local journal directly from its
   * files. The writer advertises confirmed sequence numbers, but this read
   * does not cap the batch at that mark. A peer can receive a complete line
   * while the disk is still confirming the write.
   *
   * @param kind          which own stream to serve.
   * @param fromSeq       serve entries with seq > fromSeq (the peer's lastSeq).
   * @param maxBatchBytes total serialized byte cap (default DEFAULT_MAX_BATCH_BYTES).
   * @param ownMachineId  this machine's id (the producer of the served stream).
   */
  buildServeBatch(
    kind: JournalKind,
    fromSeq: number,
    ownMachineId: string,
    maxBatchBytes = DEFAULT_MAX_BATCH_BYTES,
  ): { kind: JournalKind; incarnation: string; entries: JournalEntry[]; oldestRetainedSeq?: number } {
    const out: { kind: JournalKind; incarnation: string; entries: JournalEntry[]; oldestRetainedSeq?: number } = {
      kind,
      incarnation: this.readOwnIncarnation(ownMachineId),
      entries: [],
    };
    if (!JOURNAL_KINDS.includes(kind)) return out;

    // Read own current file + archives newest→oldest, collect entries with
    // seq > fromSeq, then return them ascending and byte-capped.
    const files = this.ownStreamFilesNewestFirst(ownMachineId, kind);
    const collected: JournalEntry[] = [];
    // Track the smallest seq we can still serve (for oldestRetainedSeq honesty).
    let minServableSeq = Number.POSITIVE_INFINITY;

    // A stream is appended in seq order and files are walked newest first, so the first entry at
    // or below `fromSeq` means everything older is already held by the peer: stop there. Without
    // this every request read and parsed every file whole (about 10 MB plus archives, on the
    // server's main thread) even for a peer three entries behind. That entry is still returned,
    // so `minServableSeq` lands at or below `fromSeq` and no false hole is signalled. A `fromSeq`
    // that has rotated out is never met, and the read is the full one it always was.
    const heldByPeer = (e: JournalEntry): boolean => e.seq <= fromSeq;
    for (const f of files) {
      const read = readTailTolerant(this.io, f, Number.MAX_SAFE_INTEGER, SERVE_READ_BYTE_CEILING, undefined, heldByPeer);
      for (const e of read.entries) {
        if (typeof e.seq !== 'number') continue;
        if (e.seq < minServableSeq) minServableSeq = e.seq;
        if (e.seq > fromSeq) collected.push(e);
      }
      if (read.stopped) break;
    }

    // Ascending by seq (the apply side requires contiguous in-order).
    collected.sort((a, b) => a.seq - b.seq);

    // Byte-cap mid-batch: include entries until adding the next would exceed
    // maxBatchBytes. At least one entry is always included if any exists and it
    // fits; an entry that alone exceeds the cap is still included (so a single
    // over-cap line is served rather than the stream stalling forever).
    let bytes = 0;
    for (const e of collected) {
      const lineBytes = Buffer.byteLength(JSON.stringify(e), 'utf-8') + 1; // +newline
      if (out.entries.length > 0 && bytes + lineBytes > maxBatchBytes) break;
      out.entries.push(e);
      bytes += lineBytes;
    }

    // §3.4 rule 4 — include oldestRetainedSeq when fromSeq has rotated out: the
    // peer asked from `fromSeq` but the oldest seq we can still serve is higher,
    // so signal the truncation. Only set it when there IS a hole below what we hold.
    if (Number.isFinite(minServableSeq) && minServableSeq > fromSeq + 1) {
      out.oldestRetainedSeq = minServableSeq;
    }

    return out;
  }

  // ---- meta (load / persist / cache) -------------------------------------

  private ensureKind(meta: PeerMeta, kind: JournalKind): PeerKindState {
    let ks = meta.kinds[kind];
    if (!ks) {
      ks = { lastHeldSeq: 0, status: 'current', consecutiveValid: 0, gaps: [] };
      meta.kinds[kind] = ks;
    }
    return ks;
  }

  private markSuspect(ks: PeerKindState): void {
    ks.status = 'suspect';
    ks.consecutiveValid = 0;
  }

  private loadMeta(machineId: string): PeerMeta {
    const cached = this.metaCache.get(machineId);
    if (cached) return cached;

    const metaPath = this.metaPath(machineId);
    let meta: PeerMeta = { incarnation: '', kinds: {}, flipsMs: [], resetFlapping: false };
    if (this.io.existsSync(metaPath)) {
      try {
        const raw = this.io.readFileSync(metaPath, 'utf-8') as string;
        const obj = JSON.parse(raw) as Partial<PeerMeta>;
        if (obj && typeof obj === 'object') {
          meta = {
            incarnation: typeof obj.incarnation === 'string' ? obj.incarnation : '',
            kinds: this.normalizeKinds(obj.kinds),
            flipsMs: Array.isArray(obj.flipsMs) ? obj.flipsMs.filter((n) => typeof n === 'number') : [],
            resetFlapping: obj.resetFlapping === true,
          };
        }
      } catch {
        // malformed meta → start clean (tolerant).
      }
    }
    // The replica is durable before its meta is written, so after a crash or a lost meta write the
    // on-disk meta can lag the replica. Raise each kind's lastHeldSeq to the last durable entry so a
    // peer's re-send is a duplicate, never a second durable row. Only when the meta file named an
    // incarnation: with no meta at all the replica's history cannot be tied to the peer's stream.
    this.reconcileWithReplica(machineId, meta);
    this.metaCache.set(machineId, meta);
    return meta;
  }

  /**
   * Cut any torn (unterminated) tail off each replica file, so a later append never joins a valid row
   * onto it; then raise (never lower) each kind's lastHeldSeq to the seq of the last complete entry.
   * The raise needs a meta that names an incarnation: a transition is on disk before any row of it.
   */
  private reconcileWithReplica(machineId: string, meta: PeerMeta): void {
    for (const kind of JOURNAL_KINDS) {
      const seq = this.replicaTail(machineId, kind);
      if (seq === 'unsafe') { this.tailUnsafe.add(`${machineId}\0${kind}`); continue; }
      if (seq === null || !meta.incarnation) continue;
      const ks = this.ensureKind(meta, kind);
      if (seq > ks.lastHeldSeq) {
        this.log(`reconcile-${machineId}-${kind}`, `[journal-sync] meta for ${machineId}.${kind} lagged its replica (${ks.lastHeldSeq} < ${seq}); raised to the durable replica`);
        ks.lastHeldSeq = seq;
      }
    }
  }

  /**
   * The seq of the last complete, parseable line of a replica file, reading only its tail (64 KiB,
   * growing to at most 4 MiB). A torn (unterminated) tail is first cut back to the last newline: those
   * bytes were never acknowledged (no fdatasync returned). null: absent, empty, or no parseable seq in
   * a clean file. 'unsafe': a torn tail that could not be cut, or a file that could not be read; the
   * caller appends nothing to it until a retry succeeds.
   */
  private lastDurableSeq(file: string): number | null | 'unsafe' {
    const MAX = 4 * 1024 * 1024;
    let fd: number | undefined;
    try {
      if (!this.io.existsSync(file)) return null;
      const size = (this.io.statSync(file) as fs.Stats).size;
      if (!size) return null;
      fd = (this.io.openReadSync ?? this.io.openSync)(file, 'r') as number;
      for (let chunk = 64 * 1024; ; chunk *= 4) {
        const len = Math.min(chunk, size);
        const buf = Buffer.alloc(len);
        this.io.readSync(fd, buf, 0, len, size - len);
        if (buf[len - 1] !== 0x0a) {
          const nl = buf.lastIndexOf(0x0a);
          if (nl < 0 && len < size) {
            if (chunk >= MAX) return 'unsafe';
            continue; // look further back for the last newline
          }
          const cut = nl < 0 ? 0 : size - len + nl + 1;
          this.io.closeSync(fd);
          fd = undefined;
          if (this.guardWrite) this.guardWrite(file);
          this.io.truncateSync(file, cut);
          this.log(`torn-${file}`, `[journal-sync] cut a torn tail (${size - cut} bytes) off ${path.basename(file)}`);
          return cut === 0 ? null : this.lastDurableSeq(file);
        }
        const lines = buf.toString('utf-8').split('\n');
        // The first line of a partial read may be cut; only trust it when the read started at byte 0.
        const from = len === size ? 0 : 1;
        for (let i = lines.length - 1; i >= from; i--) {
          const l = lines[i].trim();
          if (!l) continue;
          try {
            const seq = (JSON.parse(l) as { seq?: unknown }).seq;
            if (typeof seq === 'number' && Number.isInteger(seq)) return seq;
          } catch { /* @silent-fallback-ok: an unparseable complete line is skipped; the previous one counts */ }
        }
        if (len === size || chunk >= MAX) return null;
      }
    } catch (e) { /* @silent-fallback-ok: an unreadable or uncut replica is fenced from appends ('unsafe'), never thrown */
      this.log(`tail-${file}`, `[journal-sync] replica tail check failed for ${path.basename(file)}: ${(e as Error)?.message}`);
      return 'unsafe';
    } finally {
      if (fd !== undefined) { try { this.io.closeSync(fd); } catch { /* @silent-fallback-ok: close of a read fd */ } }
    }
  }

  private normalizeKinds(raw: unknown): Partial<Record<JournalKind, PeerKindState>> {
    const out: Partial<Record<JournalKind, PeerKindState>> = {};
    if (!raw || typeof raw !== 'object') return out;
    const r = raw as Record<string, unknown>;
    const validStatus: StreamReplStatus[] = ['current', 'behind', 'gapped', 'suspect', 'reset-flapping'];
    for (const kind of JOURNAL_KINDS) {
      const ks = r[kind] as Partial<PeerKindState> | undefined;
      if (!ks || typeof ks !== 'object') continue;
      out[kind] = {
        lastHeldSeq: typeof ks.lastHeldSeq === 'number' && Number.isFinite(ks.lastHeldSeq) ? ks.lastHeldSeq : 0,
        status: validStatus.includes(ks.status as StreamReplStatus) ? (ks.status as StreamReplStatus) : 'current',
        consecutiveValid: typeof ks.consecutiveValid === 'number' ? ks.consecutiveValid : 0,
        gaps: Array.isArray(ks.gaps)
          ? ks.gaps.filter(
              (g): g is GapSentinel =>
                !!g && typeof g === 'object' && typeof (g as GapSentinel).fromSeq === 'number',
            )
          : [],
      };
    }
    return out;
  }

  /** Synchronous temp-then-rename meta write for an incarnation transition; true when it landed. */
  private writeMetaFence(machineId: string, meta: PeerMeta): boolean {
    return timedSync('JournalSyncApplier.writeMetaFence', () => {
      const metaPath = this.metaPath(machineId);
      try {
        this.ensurePeersDir();
        if (this.guardWrite) this.guardWrite(metaPath);
        this.io.writeFileSync(metaPath + '.tmp', JSON.stringify(meta, null, 2), { mode: 0o644 });
        this.io.renameSync(metaPath + '.tmp', metaPath);
        return true;
      } catch (e) { /* @silent-fallback-ok: no row is appended until the fence lands; the peer re-sends */
        this.log('meta-fence', `[journal-sync] incarnation meta write failed for ${machineId}: ${(e as Error)?.message}`);
        return false;
      }
    });
  }

  private persistMeta(machineId: string, meta: PeerMeta): void {
    // A transition not yet fenced (old replicas still to move aside, or the fence write itself) keeps the
    // on-disk meta at the old incarnation: only writeMetaFence may publish the new one.
    if (this.quarantinePending.has(machineId) || this.incarnationFencePending.has(machineId)) return;
    // After closeMetaWrites() a peer with an async write still in flight queues behind it (never two
    // writers on one .tmp path, newest still lands last); every other peer writes synchronously.
    if (this.asyncMetaWrite && (!this.metaWritesClosed || this.metaWrites.has(machineId))) { this.persistMetaAsync(machineId, meta); return; }
    timedSync('JournalSyncApplier.persistMeta', () => this.persistMetaUntimed(machineId, meta));
  }

  /**
   * Off-main-thread meta write: same file, same temp-then-rename, same format. Started right
   * after the durable replica append (no delay timer), so a crash loses at most the write in
   * flight, as the synchronous write could. Writes for one peer never overlap: a newer meta
   * waits behind the one in flight and only the newest waiting one is written next.
   */
  private persistMetaAsync(machineId: string, meta: PeerMeta): void {
    const metaPath = this.metaPath(machineId);
    try {
      this.ensurePeersDir();
      if (this.guardWrite) this.guardWrite(metaPath);
    } catch (e) { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      this.log('persist-meta', `[journal-sync] persistMeta failed for ${machineId}: ${(e as Error)?.message}`);
      return;
    }
    const data = JSON.stringify(meta, null, 2);
    const slot = this.metaWrites.get(machineId);
    if (slot) { slot.pending = data; return; }
    const run = async (first: string): Promise<void> => {
      let next: string | null = first;
      while (next !== null) {
        const current: string = next;
        const s = this.metaWrites.get(machineId);
        if (s) s.pending = null;
        try {
          await this.metaWriteAsync(metaPath + '.tmp', current, metaPath);
          this.metaWriteFailed.delete(machineId);
        } catch (e) { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
          this.metaWriteFailed.add(machineId);
          this.log('persist-meta', `[journal-sync] persistMeta failed for ${machineId}: ${(e as Error)?.message}`);
        }
        next = this.metaWrites.get(machineId)?.pending ?? null;
      }
      this.metaWrites.delete(machineId);
    };
    const entry = { inFlight: Promise.resolve(), pending: null as string | null };
    this.metaWrites.set(machineId, entry);
    entry.inFlight = run(data);
  }

  /**
   * Wait (bounded) for every off-main-thread meta write to land. 'persisted': all landed;
   * 'failed': a peer's newest write failed (its on-disk meta lags); 'timeout': the bound passed.
   */
  async flushMeta(timeoutMs = 3000): Promise<'persisted' | 'failed' | 'timeout'> {
    const deadline = Date.now() + timeoutMs;
    while (this.metaWrites.size > 0) {
      const left = deadline - Date.now();
      if (left <= 0) return 'timeout';
      let timer: NodeJS.Timeout | undefined;
      const bound = new Promise<'timeout'>((r) => { timer = setTimeout(() => r('timeout'), left); timer.unref?.(); });
      const res = await Promise.race([Promise.all([...this.metaWrites.values()].map((w) => w.inFlight)), bound]);
      if (timer) clearTimeout(timer);
      if (res === 'timeout') return 'timeout';
    }
    return this.metaWriteFailed.size > 0 ? 'failed' : 'persisted';
  }

  /**
   * For a planned stop: from now on every meta write is synchronous again (an apply that arrives
   * during teardown writes its meta before it returns), then wait (bounded) for the async writes
   * already in flight.
   */
  async closeMetaWrites(timeoutMs = 3000): Promise<'persisted' | 'failed' | 'timeout'> {
    this.metaWritesClosed = true;
    return this.flushMeta(timeoutMs);
  }

  /**
   * The server's shutdown step (kept out of server.ts, whose main function is at the compiler's flow-analysis
   * limit): close the meta writes within the bound and warn when they did not all land. Never throws; a lag
   * left behind is healed at the next boot from the durable replica.
   */
  async closeForShutdown(timeoutMs = 3000): Promise<void> {
    try {
      const metaFlush = await this.closeMetaWrites(timeoutMs);
      if (metaFlush !== 'persisted') console.warn(`[shutdown] journal peer meta not fully written (${metaFlush}); the next boot reconciles it from the replica`);
    } catch { /* @silent-fallback-ok: teardown continues; the next boot reconciles the meta from the replica */ }
  }

  private persistMetaUntimed(machineId: string, meta: PeerMeta): void {
    this.ensurePeersDir();
    const metaPath = this.metaPath(machineId);
    const tmp = metaPath + '.tmp';
    try {
      if (this.guardWrite) this.guardWrite(metaPath);
      this.io.writeFileSync(tmp, JSON.stringify(meta, null, 2), { mode: 0o644 });
      this.io.renameSync(tmp, metaPath);
    } catch (e) { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      this.log('persist-meta', `[journal-sync] persistMeta failed for ${machineId}: ${(e as Error)?.message}`);
    }
  }

  private mintIncarnation(): string {
    return crypto.randomBytes(12).toString('hex');
  }

  // ---- peer / own discovery ----------------------------------------------

  /** Discover peer machine ids from the peers/ meta sidecars + replica files. */
  private discoverPeerMachines(): string[] {
    const dir = this.peersDirPath();
    let names: string[];
    try {
      names = this.io.readdirSync(dir) as string[];
    } catch { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      return [];
    }
    const ids = new Set<string>();
    // Pull machineIds from `<machineId>.meta.json` first (authoritative set).
    for (const n of names) {
      const m = /^(.+)\.meta\.json$/.exec(n);
      if (m) {
        ids.add(this.unsanitizeBestEffort(m[1]));
      }
    }
    // Also pull from replica files for machines without a meta yet.
    for (const kind of JOURNAL_KINDS) {
      const k = escapeRegExp(kind);
      const re = new RegExp(`^(.+)\\.${k}(?:\\.(?:\\d+|quarantine\\.\\d+))?\\.jsonl$`);
      for (const n of names) {
        const m = re.exec(n);
        if (m) ids.add(this.unsanitizeBestEffort(m[1]));
      }
    }
    return [...ids];
  }

  /**
   * The peer file grammar uses the SANITIZED machine id as the literal. The raw
   * id is only needed for first-hop binding (which uses the sender id directly,
   * not a derived one) — for advert/status keys we surface the on-disk literal
   * (already sanitized + injective), so reverse-mapping is unnecessary and we
   * keep the literal as the machine key. (sanitizeMachineId is injective, so
   * the literal is a faithful, stable handle.)
   */
  private unsanitizeBestEffort(safeLiteral: string): string {
    return safeLiteral;
  }

  /** Own current + archive stream files (newest-first) for serve reads. */
  private ownStreamFilesNewestFirst(ownMachineId: string, kind: JournalKind): string[] {
    const safe = sanitizeMachineId(ownMachineId);
    const dir = this.dirPath();
    const current = path.join(dir, `${safe}.${kind}.jsonl`);
    const out: string[] = [];
    if (this.io.existsSync(current)) out.push(current);

    let names: string[];
    try {
      names = this.io.readdirSync(dir) as string[];
    } catch { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      return out;
    }
    const re = new RegExp(`^${escapeRegExp(`${safe}.${kind}.`)}(\\d+)\\.jsonl$`);
    const archives: { file: string; stamp: number }[] = [];
    for (const n of names) {
      const m = re.exec(n);
      if (m) archives.push({ file: path.join(dir, n), stamp: Number(m[1]) });
    }
    archives.sort((a, b) => b.stamp - a.stamp); // newest first
    return [...out, ...archives.map((a) => a.file)];
  }

  private readOwnIncarnation(ownMachineId: string): string {
    const safe = sanitizeMachineId(ownMachineId);
    const metaPath = path.join(this.dirPath(), `${safe}.meta.json`);
    try {
      if (!this.io.existsSync(metaPath)) return '';
      const raw = this.io.readFileSync(metaPath, 'utf-8') as string;
      const obj = JSON.parse(raw);
      return typeof obj?.incarnation === 'string' ? obj.incarnation : '';
    } catch { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
      return '';
    }
  }

  // ---- paths -------------------------------------------------------------

  private dirPath(): string {
    return path.join(this.stateDir, 'state', 'coherence-journal');
  }

  private peersDirPath(): string {
    return path.join(this.dirPath(), 'peers');
  }

  private replicaFilePath(senderMachineId: string, kind: JournalKind): string {
    return path.join(this.peersDirPath(), `${sanitizeMachineId(senderMachineId)}.${kind}.jsonl`);
  }

  private metaPath(machineId: string): string {
    return path.join(this.peersDirPath(), `${sanitizeMachineId(machineId)}.meta.json`);
  }

  private ensurePeersDir(): void {
    const p = this.peersDirPath();
    if (!this.io.existsSync(p)) this.io.mkdirSync(p, { recursive: true });
  }

  private log(cls: string, msg: string): void {
    if (this.loggedClasses.has(cls)) return;
    this.loggedClasses.add(cls);
    this.logger?.(msg);
  }
}
