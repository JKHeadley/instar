/**
 * ReplicatedPeerStreamReader — materializes a replicated store's per-origin records
 * from the coherence-journal streams on disk (WS2 send-side, the union-read half).
 *
 * Spec: docs/specs/WS2-SEND-SIDE-EMISSION-SPEC.md §3.3 + §3.4; the substrate is
 * docs/specs/multi-machine-replicated-store-foundation.md §7.1 (namespaced per-origin
 * storage), §7.2 (the union the reader merges).
 *
 * THE GAP THIS CLOSES: `ReplicatedStoreReader.loadOriginRecords` returned only the OWN
 * origin, so even a correctly-received peer record (durably written by
 * JournalSyncApplier to `peers/<M>.<kind>.jsonl`) was invisible to a read. This reader
 * is the seam that makes the union real: it reads the OWN stream
 * (`<self>.<kind>.jsonl` + archives) AND every peer replica stream
 * (`peers/<M>.<kind>.jsonl` + archives; quarantine + meta excluded), validates each
 * line through the SAME `validateReplicatedEnvelope` + store schema the writer used,
 * and folds to the LATEST record per `(origin, recordKey)` by HLC-max. A delete is a
 * tombstone (kept) so the union's delete-resolution + resurrection guard work.
 *
 * It supplies three seams to the rest of the system:
 *   - `loadOriginRecords(store, recordKey)` + `listRecordKeys(store)` — the
 *     ReplicatedStoreReader seams (the no-clobber union's per-origin input).
 *   - `loadWitness(store, recordKey)` — the emitter's `observed` source (the MAX HLC
 *     over every origin record held for the key — own prior + applied peers).
 *   - `loadOwnEntries(store, origin)` — the snapshot-serve seam (raw OWN entries by
 *     kind), replacing the `loadOwnEntries: () => ({})` stub.
 *
 * PURE-ish: all I/O is the injected `fsImpl` (defaults to node:fs); no Date, no
 * network. Bounded — replicated memory stores are small (per-kind retention caps), and
 * the read ceiling mirrors the applier's SERVE_READ_BYTE_CEILING.
 */

import fs from 'node:fs';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';

import {
  type JournalFs,
  type JournalEntry,
  type JournalKind,
  sanitizeMachineId,
  readTailTolerant,
} from './CoherenceJournal.js';
import { HybridLogicalClock, type HlcTimestamp } from './HybridLogicalClock.js';
import {
  validateReplicatedEnvelope,
  type ReplicatedKindRegistry,
  type EnvelopeValidationCounters,
  type StoreFieldSchema,
} from './ReplicatedRecordEnvelope.js';
import type { OriginRecord } from './UnionReader.js';
import type { RawJournalEntry } from './StoreSnapshot.js';

/** The byte ceiling for one stream read (mirrors JournalSyncApplier.SERVE_READ_BYTE_CEILING). */
const READ_BYTE_CEILING = 64 * 1024 * 1024;

/** A counters bag that ignores every bump — the reader surfaces nothing per-field
 *  (a malformed replica line is simply dropped from the union, the safe direction). */
const NOOP_COUNTERS: EnvelopeValidationCounters = {
  bumpSchemaReject: () => {},
  bumpDroppedField: () => {},
  bumpJailReject: () => {},
};

const STREAM_CHUNK_BYTES = 64 * 1024;
const WITNESS_KEY_SEPARATOR = '\u0000';

interface WitnessIndexEntry {
  hlc: HlcTimestamp;
}

/** One own-origin record as the reconciler seed sees it (envelope fields stripped). */
export interface OwnOriginRecord {
  op: 'put' | 'delete';
  hlc: HlcTimestamp;
  /** The validated store fields (reserved envelope fields already stripped). */
  storeFields: Record<string, unknown>;
  /** When the newest record is a delete: the newest PUT's store fields, if still readable. */
  lastPutFields?: Record<string, unknown>;
}

type StreamFold = Map<string, Map<string, OriginRecord>>;

/** One stream file as far as it has been read. Streams only grow, so the next read takes what was added. */
interface FollowedFile {
  ino: number;
  size: number;
  mtimeMs: number;
  /** Behind the last whole line read. */
  offset: number;
  /** The last whole line (or its last 64 KB): it carries the number and time of its entry. */
  tail: Buffer;
  /** A line that is no journal entry, or a last line that was never finished. */
  damaged: boolean;
  fold: StreamFold;
}

interface RegisteredStreamRecord {
  store: string;
  recordKey: string;
  origin: string;
  hlc: HlcTimestamp;
}

export interface ReplicatedPeerStreamReaderConfig {
  /** Absolute path to the agent's `.instar/` directory (the stateDir). */
  stateDir: string;
  /** The replicated-kind registry — resolves store → kind + the store schema. */
  registry: ReplicatedKindRegistry;
  /** This machine's id (the OWN origin). */
  selfMachineId: string;
  /** Optional fs seam for fault-injection tests. Defaults to node:fs. */
  fsImpl?: JournalFs;
  /** Optional logger for parity/index degradation. */
  logger?: (msg: string) => void;
  /** Control seam for non-server consumers. The server starts rebuild after listen. */
  autoRebuild?: boolean;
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

/** A store whose streams are larger than this is re-read each time rather than held in memory. */
const FOLD_CACHE_MAX_BYTES = 32 * 1024 * 1024;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// RULE 3: EXEMPT — this is NOT a state-detector. ReplicatedPeerStreamReader reads
// the agent's OWN coherence-journal stream files (a fixed, self-authored JSONL format)
// and validates each line through validateReplicatedEnvelope. It does not parse
// provider/CLI output, does not detect external/environment state, and has no
// signature-matching that could drift across providers — it deterministically folds
// in-house journal entries by HLC. The "*Reader" name matches the Rule-3 pattern
// heuristic but the substance is an internal-format reader (mirrors the same exemption
// on ReplicatedStoreReader).
export class ReplicatedPeerStreamReader {
  private readonly stateDir: string;
  private readonly registry: ReplicatedKindRegistry;
  private readonly selfMachineId: string;
  private readonly io: JournalFs;
  private readonly logger?: (msg: string) => void;
  private witnessIndexTrusted = false;
  private readonly foldCache = new Map<string, { signature: string; fold: Map<string, Map<string, OriginRecord>> }>();
  private readonly historyCache = new Map<string, { signature: string; records: OriginRecord[] }>();
  private readonly momentumFiles = new Map<string, {
    stamp: string; records: OriginRecord[]; bytes: number;
  }>();
  /** store → file → what was read of it. Holds the newest record per key, not the lines, so no size limit applies. */
  private readonly followed = new Map<string, Map<string, FollowedFile>>();
  /** store → the reading under way. Each question reads after the one before it, so none is answered from before it was asked. */
  private readonly following = new Map<string, Promise<unknown>>();
  private readonly witnessIndex = new Map<string, WitnessIndexEntry>();
  private loggedWitnessParityMismatch = false;
  private witnessGeneration = 0;
  private rebuildRunning = false;

  constructor(config: ReplicatedPeerStreamReaderConfig) {
    if (!config) throw new Error('ReplicatedPeerStreamReader: config required');
    if (!config.registry) throw new Error('ReplicatedPeerStreamReader: registry required (not null)');
    if (typeof config.selfMachineId !== 'string' || config.selfMachineId.length === 0) {
      throw new Error('ReplicatedPeerStreamReader: selfMachineId must be a non-empty string');
    }
    this.stateDir = config.stateDir;
    this.registry = config.registry;
    this.selfMachineId = config.selfMachineId;
    this.io = config.fsImpl ?? realFs();
    this.logger = config.logger;
    // Boot-critical invariant: constructor performs NO journal scan. Until the
    // cooperative rebuild + parity pass completes, loadWitness serves the
    // legacy path. Production starts this explicitly only after server.listen.
    if (config.autoRebuild === true) setImmediate(() => { void this.rebuildWitnessIndexAsync(); });
  }

  // ── The ReplicatedStoreReader seams ────────────────────────────────────────

  /**
   * Every origin's CURRENT record for (store, recordKey) — the own stream + each peer
   * replica namespace, ONE record per origin (the latest by HLC, a delete kept as a
   * tombstone). The union reader merges these via the no-clobber rule. A single-machine
   * install returns only the own origin (so the union is a strict no-op = that record).
   */
  loadOriginRecords(store: string, recordKey: string): OriginRecord[] {
    const byOrigin = this.materialize(store).get(recordKey);
    // A copy: the fold is cached and shared, and callers are free to change what they get.
    return byOrigin ? structuredClone([...byOrigin.values()]) : [];
  }

  /** Every record the store holds, keyed by recordKey, from one scan (per-key reads rescan the store). */
  loadAllOriginRecords(store: string): Map<string, OriginRecord[]> {
    const out = new Map<string, OriginRecord[]>();
    for (const [recordKey, byOrigin] of this.materialize(store)) out.set(recordKey, structuredClone([...byOrigin.values()]));
    return out;
  }

  /**
   * Every PEER record the store holds, keyed by recordKey, read from the peer replica streams only.
   * This machine's own stream is never read, so an own append does not invalidate the cache and a
   * caller that already holds its own records pays only for the (usually small) peer streams.
   */
  loadPeerOriginRecords(store: string): Map<string, OriginRecord[]> {
    const out = new Map<string, OriginRecord[]>();
    for (const [recordKey, byOrigin] of this.materialize(store, true)) out.set(recordKey, structuredClone([...byOrigin.values()]));
    return out;
  }

  /**
   * EVERY record the other machines wrote of these record types, oldest writes too: for a fold in which a later record
   * takes an earlier one back, so that the newest alone tells the wrong story. Cached by file stamp like the fold.
   */
  loadPeerHistory(store: string, recordTypes: readonly string[]): OriginRecord[] {
    const reg = this.registry.getByStore(store);
    if (!reg) return [];
    const kind = reg.kind as JournalKind, files = this.peerStreamFiles(kind);
    const cacheKey = JSON.stringify([store, recordTypes]), stamp = this.streamStamp(files), cached = this.historyCache.get(cacheKey);
    if (stamp && cached?.signature === stamp.signature) return structuredClone(cached.records);
    this.historyCache.delete(cacheKey);
    const records: OriginRecord[] = [];
    let readFailed = false;
    for (const file of files) {
      const entries = this.readKindEntries([file]);
      if (entries.length === 0) readFailed = true;
      for (const { kind: written, data } of entries) {
        if (written !== kind || !data || typeof data !== 'object') continue;
        const result = validateReplicatedEnvelope(data as Record<string, unknown>, reg.schema, NOOP_COUNTERS);
        if (result.ok && recordTypes.includes(String(result.storeFields.recordType))) records.push({ origin: result.envelope.origin, envelope: result.envelope, data: result.storeFields });
      }
    }
    if (stamp && !readFailed && stamp.bytes <= FOLD_CACHE_MAX_BYTES) this.historyCache.set(cacheKey, { signature: stamp.signature, records });
    return structuredClone(records);
  }

  /**
   * The newest record of each key and origin, and which of the named machines have no whole copy here: nothing
   * received yet, or a file that cannot be read in full. `ownWhole` says the same of this machine's own stream.
   * The first call reads the streams in small steps that let other work in between; later ones read only what
   * was added. The records are shared: do not change them.
   */
  async readNamingGaps(store: string, machineIds: readonly string[]): Promise<{ records: Map<string, OriginRecord[]>; missing: string[]; ownWhole: boolean }> {
    const reg = this.registry.getByStore(store);
    if (!reg) return { records: new Map(), missing: [...machineIds], ownWhole: false };
    const kind = reg.kind as JournalKind;
    const turn = (this.following.get(store) ?? Promise.resolve()).then(() => this.followStore(store, kind, reg.schema));
    this.following.set(store, turn.catch(() => undefined));
    const { records, whole } = await turn;
    const missing = machineIds.filter((id) => {
      const safe = sanitizeMachineId(id);
      const current = path.join(this.peersDir(), `${safe}.${kind}.jsonl`);
      const files = [...(this.io.existsSync(current) ? [current] : []), ...this.archivesFor(this.peersDir(), safe, kind)];
      return files.length === 0 || !files.every((file) => whole.has(file));
    });
    return { records, missing, ownWhole: this.ownStreamFiles(this.selfMachineId, kind).every((file) => whole.has(file)) };
  }

  private async followStore(store: string, kind: JournalKind, schema: StoreFieldSchema): Promise<{ records: Map<string, OriginRecord[]>; whole: Set<string> }> {
    const own = () => this.ownStreamFiles(this.selfMachineId, kind);
    const inoOf = (file: string): number | null => {
      try { return this.io.statSync(file).ino; } catch { /* @silent-fallback-ok: a file that is gone counts as changed and is read again */ return null; }
    };
    let now = this.followed.get(store) ?? new Map<string, FollowedFile>();
    // A stream can be split or replaced while it is read: then once more, and what is still open is not called whole.
    for (let round = 1; ; round++) {
      const before = now;
      const files = [...own(), ...this.peerStreamFiles(kind)];
      now = new Map();
      for (const file of files) {
        try { now.set(file, await this.followFile(file, kind, schema, before.get(file))); } catch { /* @silent-fallback-ok: the file is not called whole, and the caller names its machine */ }
      }
      const after = [...own(), ...this.peerStreamFiles(kind)];
      const changed = after.filter((file) => now.get(file)?.ino !== inoOf(file));
      if (round < 3 && (changed.length > 0 || after.length !== files.length)) continue;
      this.followed.set(store, now);
      const mine = new Set(own());
      const whole = new Set<string>();
      const all: StreamFold = new Map();
      for (const [file, seen] of now) {
        if (!seen.damaged && !changed.includes(file) && (mine.has(file) || seen.fold.size > 0)) whole.add(file);
        for (const byOrigin of seen.fold.values()) for (const rec of byOrigin.values()) this.keepLatest(all, rec);
      }
      const records = new Map<string, OriginRecord[]>();
      for (const [recordKey, byOrigin] of all) records.set(recordKey, [...byOrigin.values()]);
      return { records, whole };
    }
  }

  /**
   * The writers append whole lines, cut off a last line that was never finished, or put a new file in place by a
   * rename. So what stands before `offset` never changes in one file, and `tail` tells another file with its number.
   */
  private async followFile(file: string, kind: JournalKind, schema: StoreFieldSchema, known?: FollowedFile): Promise<FollowedFile> {
    const { ino, size, mtimeMs } = this.io.statSync(file);
    if (known && known.ino === ino && known.size === size && known.mtimeMs === mtimeMs) return known;
    const fd = this.io.openSync(file, 'r');
    try {
      const grown = known !== undefined && known.ino === ino && size > known.size && size >= known.offset && !known.damaged && this.bytesAt(fd, known.offset - known.tail.length, known.tail.length).equals(known.tail);
      const seen: FollowedFile = grown ? known : { ino, size, mtimeMs, offset: 0, tail: Buffer.alloc(0), damaged: false, fold: new Map() };
      let rest: Buffer = Buffer.alloc(0);
      for (;;) {
        const chunk = this.bytesAt(fd, seen.offset + rest.length, STREAM_CHUNK_BYTES);
        if (chunk.length === 0) break;
        rest = Buffer.concat([rest, chunk]);
        const end = rest.lastIndexOf(0x0a) + 1;
        if (end > 0) {
          const entries: JournalEntry[] = [];
          for (const line of rest.toString('utf-8', 0, end).split('\n')) {
            if (line && !this.parseJournalLine(line, (entry) => entries.push(entry))) seen.damaged = true;
          }
          this.foldEntries(seen.fold, entries, kind, schema);
          seen.offset += end;
          seen.tail = Buffer.from(rest.subarray(Math.max(end - 1 > 0 ? rest.lastIndexOf(0x0a, end - 2) + 1 : 0, end - STREAM_CHUNK_BYTES), end));
          rest = rest.subarray(end);
        }
        await new Promise<void>((resolve) => { setImmediate(resolve); });
      }
      if (rest.length > 0) seen.damaged = true;
      return Object.assign(seen, { size, mtimeMs });
    } finally {
      this.io.closeSync(fd);
    }
  }

  private bytesAt(fd: number, position: number, length: number): Buffer {
    const buf = Buffer.alloc(length);
    return buf.subarray(0, this.io.readSync(fd, buf, 0, length, position));
  }

  /** Every recordKey the store currently holds across ALL origins (for readAll). */
  listRecordKeys(store: string): string[] {
    return [...this.materialize(store).keys()];
  }

  /**
   * Whether the derived witness index is trusted (rebuilt + parity-checked). While
   * false, `loadWitness` falls back to a full synchronous scan per call.
   */
  isWitnessIndexTrusted(): boolean {
    return this.witnessIndexTrusted;
  }

  /**
   * The latest OWN-origin record per recordKey for `store` (a delete kept as a
   * tombstone), folded by HLC-max over this machine's own stream files only —
   * current + archives; peer replica files are never read. Uses the chunked async
   * line reader so a large own stream never holds the event loop. The replicated-
   * store reconciler seeds its "what have I already emitted" cache from this.
   */
  async loadOwnOriginRecordsAsync(store: string): Promise<Map<string, OwnOriginRecord>> {
    const out = new Map<string, OwnOriginRecord>();
    const newestPut = new Map<string, { hlc: HlcTimestamp; storeFields: Record<string, unknown> }>();
    const reg = this.registry.getByStore(store);
    if (!reg) return out;
    const kind = reg.kind as JournalKind;
    for (const file of this.ownStreamFiles(this.selfMachineId, kind)) {
      await this.forEachJournalEntryInFileAsync(file, (entry) => {
        if (entry.kind !== kind) return;
        const data = entry.data;
        if (!data || typeof data !== 'object') return;
        const result = validateReplicatedEnvelope(data as Record<string, unknown>, reg.schema, NOOP_COUNTERS);
        if (!result.ok || result.envelope.origin !== this.selfMachineId) return;
        if (result.envelope.op === 'put') {
          const p = newestPut.get(result.envelope.recordKey);
          if (!p || HybridLogicalClock.compare(result.envelope.hlc, p.hlc) > 0) {
            newestPut.set(result.envelope.recordKey, { hlc: result.envelope.hlc, storeFields: result.storeFields });
          }
        }
        const prior = out.get(result.envelope.recordKey);
        if (!prior || HybridLogicalClock.compare(result.envelope.hlc, prior.hlc) > 0) {
          out.set(result.envelope.recordKey, {
            op: result.envelope.op,
            hlc: result.envelope.hlc,
            storeFields: result.storeFields,
          });
        }
      });
    }
    for (const [key, rec] of out) {
      if (rec.op === 'delete') {
        const p = newestPut.get(key);
        if (p) rec.lastPutFields = p.storeFields;
      }
    }
    return out;
  }

  // ── The emitter `observed`-witness seam (§7.2) ─────────────────────────────

  /**
   * The MAX HLC over every origin record this machine currently holds for
   * (store, recordKey) — own prior + applied peers. The author stamps this as the
   * record's `observed` witness. Returns undefined when none is held (first write of
   * the key) ⇒ the author omits `observed` ⇒ flag-on-conflict (the safe direction).
   * Sound: it only witnesses a version provably on disk, so a not-yet-pulled peer
   * version is absent here and the merge flags concurrent rather than silently
   * resolving (§7.2 err-toward-flag).
   */
  loadWitness(store: string, recordKey: string): HlcTimestamp | undefined {
    if (this.witnessIndexTrusted) {
      return this.witnessIndex.get(this.witnessKey(store, recordKey))?.hlc;
    }
    // Parity safety valve: if the derived index ever disagrees with a legacy
    // scan during rebuild, serve the old full-scan answer until a later rebuild
    // restores parity.
    const records = this.loadOriginRecords(store, recordKey);
    let max: HlcTimestamp | undefined;
    for (const r of records) {
      if (max === undefined || HybridLogicalClock.compare(r.envelope.hlc, max) > 0) {
        max = r.envelope.hlc;
      }
    }
    return max;
  }

  /**
   * Incrementally update the DERIVED witness index after replicated entries have
   * crossed a durability boundary. The journal/replica streams remain the source
   * of truth; crash/loss simply rebuilds this map from disk.
   */
  observeCommittedEntries(kind: JournalKind, entries: JournalEntry[]): void {
    const reg = this.registry.getByKind(kind);
    if (!reg || entries.length === 0) return;
    for (const entry of entries) {
      const rec = this.validRegisteredRecord(reg.store, reg.schema, kind, entry);
      if (!rec) continue;
      this.putWitness(rec.store, rec.recordKey, rec.hlc, this.witnessIndex);
    }
    this.witnessGeneration++;
  }

  /** Rebuild the derived witness index from the journal streams and parity-check it. */
  rebuildWitnessIndex(): void {
    const next = new Map<string, WitnessIndexEntry>();
    this.scanRegisteredStreams((rec) => {
      this.putWitness(rec.store, rec.recordKey, rec.hlc, next);
    });

    const legacy = this.scanWitnessesLegacy();
    if (!this.witnessMapsEqual(next, legacy)) {
      this.witnessIndexTrusted = false;
      this.witnessIndex.clear();
      for (const [k, v] of next.entries()) this.witnessIndex.set(k, v);
      if (!this.loggedWitnessParityMismatch) {
        this.loggedWitnessParityMismatch = true;
        this.logger?.('[replicated-peer-stream-reader] witness index parity mismatch; falling back to legacy scan until rebuild parity is restored');
      }
      return;
    }

    this.witnessIndexTrusted = true;
    this.witnessIndex.clear();
    for (const [k, v] of next.entries()) this.witnessIndex.set(k, v);
  }

  /**
   * Cooperative post-boot rebuild. Each filesystem read is one fixed chunk and
   * yields before the next, so journal size cannot monopolize boot/the event loop.
   * The candidate map is never served until a separate cooperative legacy pass
   * agrees. A durable append during either pass invalidates publication and queues
   * a fresh rebuild, preventing a half-built/stale index from becoming trusted.
   */
  async rebuildWitnessIndexAsync(): Promise<void> {
    if (this.rebuildRunning) return;
    this.rebuildRunning = true;
    const generation = this.witnessGeneration;
    try {
      const next = new Map<string, WitnessIndexEntry>();
      await this.scanRegisteredStreamsAsync((rec) => this.putWitness(rec.store, rec.recordKey, rec.hlc, next));
      const legacy = await this.scanWitnessesLegacyAsync();
      if (generation !== this.witnessGeneration) {
        setImmediate(() => { void this.rebuildWitnessIndexAsync(); });
        return;
      }
      if (!this.witnessMapsEqual(next, legacy)) {
        this.witnessIndexTrusted = false;
        if (!this.loggedWitnessParityMismatch) {
          this.loggedWitnessParityMismatch = true;
          this.logger?.('[replicated-peer-stream-reader] witness index parity mismatch; falling back to legacy scan until rebuild parity is restored');
        }
        return;
      }
      this.witnessIndex.clear();
      for (const [key, value] of next) this.witnessIndex.set(key, value);
      this.witnessIndexTrusted = true;
    } catch { /* @silent-fallback-ok: derived optimization only; legacy witness scanning remains authoritative while an async rebuild fails. */
      this.witnessIndexTrusted = false;
    } finally {
      this.rebuildRunning = false;
    }
  }

  // ── The snapshot-serve seam (replaces loadOwnEntries: () => ({})) ──────────

  /**
   * The OWN-stream raw entries for `store`, keyed by contributing journal kind — the
   * single-origin snapshot input (§6). `origin` MUST be this machine (single-origin,
   * §6.1); a request for any other origin returns `{}` (we only serve what we
   * authored). Reads the own current + archive streams; returns ALL entries (the
   * materializer folds to the latest per recordKey and computes the seq watermark).
   */
  loadOwnEntries(store: string, origin: string): Record<string, RawJournalEntry[]> {
    const reg = this.registry.getByStore(store);
    if (!reg) return {};
    // Single-origin: only serve OUR OWN authored stream.
    if (origin !== this.selfMachineId) return {};
    const kind = reg.kind as JournalKind;
    const entries = this.readKindEntries(this.ownStreamFiles(origin, kind));
    if (entries.length === 0) return {};
    const raw: RawJournalEntry[] = entries.map((e) => ({
      seq: e.seq,
      ts: e.ts,
      machine: e.machine,
      kind: e.kind,
      data: e.data,
    }));
    return { [kind]: raw };
  }

  // ── Materialization (own + peer streams → latest per (origin, recordKey)) ──

  /**
   * Build `recordKey → (origin → latest OriginRecord)` for a store by reading the own
   * stream + every peer replica stream and folding by HLC-max per (origin, recordKey).
   * `peersOnly` reads the peer replica streams alone (no own stream). The public loaders cache
   * the result by file stamp (see the callers), so an unchanged set of streams is not re-parsed;
   * a changed stamp is always re-read, so a write-then-read stays consistent.
   */
  private materialize(store: string, peersOnly = false): Map<string, Map<string, OriginRecord>> {
    const out = new Map<string, Map<string, OriginRecord>>();
    const reg = this.registry.getByStore(store);
    if (!reg) return out;
    const kind = reg.kind as JournalKind;
    const schema = reg.schema;

    // peersOnly skips this machine's own stream: a caller that keeps its own records locally would
    // otherwise re-read (and throw away) its whole own stream, and every own append would empty the cache.
    const files = peersOnly
      ? this.peerStreamFiles(kind)
      : [...this.ownStreamFiles(this.selfMachineId, kind), ...this.peerStreamFiles(kind)];
    const cacheKey = peersOnly ? `peers\u0000${store}` : store;
    // Per-key callers ask once per record, so without this a list rescans the store N times.
    const stamp = this.streamStamp(files);
    const cached = this.foldCache.get(cacheKey);
    if (stamp && cached?.signature === stamp.signature) return cached.fold;
    this.foldCache.delete(cacheKey);
    let readFailed = false;
    for (const file of files) {
      const entries = this.readKindEntries([file]);
      // `readTailTolerant` answers a failed read with no entries; never remember that as the truth.
      if (entries.length === 0) readFailed = true;
      this.foldEntries(out, entries, kind, schema);
    }
    if (stamp && !readFailed && stamp.bytes <= FOLD_CACHE_MAX_BYTES) {
      this.foldCache.set(cacheKey, { signature: stamp.signature, fold: out });
    }
    return out;
  }

  private foldEntries(
    out: Map<string, Map<string, OriginRecord>>, entries: JournalEntry[], kind: JournalKind, schema: StoreFieldSchema,
  ): void {
    for (const entry of entries) {
      if (entry.kind !== kind) continue;
      const data = entry.data;
      if (!data || typeof data !== 'object') continue;
      const result = validateReplicatedEnvelope(data as Record<string, unknown>, schema, NOOP_COUNTERS);
      if (!result.ok) continue;
      const origin = result.envelope.origin;
      const rec: OriginRecord = { origin, envelope: result.envelope, data: result.storeFields };
      this.keepLatest(out, rec);
    }
  }

  private keepLatest(out: Map<string, Map<string, OriginRecord>>, rec: OriginRecord): void {
    const key = rec.envelope.recordKey;
    let group = out.get(key);
    if (!group) { group = new Map(); out.set(key, group); }
    const prior = group.get(rec.origin);
    // Strict comparison preserves the first record on a tie, including tombstones.
    if (!prior || HybridLogicalClock.compare(rec.envelope.hlc, prior.envelope.hlc) > 0) group.set(rec.origin, rec);
  }

  /** Reuse successful project reads only while every file attribute still matches.
   * An append changes the current file stamp. Replay each file in directory order so an equal
   * clock still keeps the first record, exactly as in the original one-pass fold. */
  readMomentumPeers(): { records: Map<string, OriginRecord[]>; complete: boolean } {
    const kind = 'project-momentum-record';
    const reg = this.registry.getByKind(kind);
    const records = new Map<string, OriginRecord[]>();
    if (!reg) return { records, complete: false };
    const list = (): string[] | null => {
      try {
        return this.peerStreamFiles(kind, this.io.readdirSync(this.peersDir()) as string[]);
      } catch (err) { /* @silent-fallback-ok: only an absent peers directory is empty */
        return (err as NodeJS.ErrnoException).code === 'ENOENT' ? [] : null;
      }
    };
    const files = list();
    if (!files) return { records, complete: false };
    const present = new Set(files);
    for (const file of this.momentumFiles.keys()) {
      if (!present.has(file)) this.momentumFiles.delete(file);
    }
    const folded = new Map<string, Map<string, OriginRecord>>();
    let complete = true;
    let remaining = FOLD_CACHE_MAX_BYTES;
    const stamps = new Map<string, string>();
    for (const file of files) {
      const archive = /\.project-momentum-record\.\d+\.jsonl$/.test(file);
      const before = this.streamStamp([file], true);
      if (!before) { complete = false; continue; }
      stamps.set(file, before.signature);
      let saved = this.momentumFiles.get(file);
      if (saved?.stamp !== before.signature) {
        this.momentumFiles.delete(file);
        const read = readTailTolerant(this.io, file, Number.MAX_SAFE_INTEGER, READ_BYTE_CEILING, { allowMissing: false });
        const valid = !read.ioFailed && !read.truncated && !read.skippedCorrupt
          && (read.entries.length > 0 || (!archive && before.bytes === 0));
        if (!valid) {
          complete = false;
          this.foldEntries(folded, read.entries, kind, reg.schema);
          continue;
        }
        const part = new Map<string, Map<string, OriginRecord>>();
        this.foldEntries(part, read.entries, kind, reg.schema);
        const rows = [...part.values()].flatMap(group => [...group.values()]);
        // Charge retained records, not the superseded history on disk.
        const bytes = rows.reduce((n, row) => n + Buffer.byteLength(JSON.stringify(row)), 0);
        saved = { stamp: before.signature, records: rows, bytes };
      }
      for (const row of saved.records) this.keepLatest(folded, row);
      if (saved.bytes <= remaining) {
        remaining -= saved.bytes;
        this.momentumFiles.set(file, saved);
      } else this.momentumFiles.delete(file);
    }
    const after = list();
    if (!after || after.length !== files.length || after.some(file => !present.has(file))) complete = false;
    for (const [file, stamp] of stamps) {
      if (this.streamStamp([file], true)?.signature !== stamp) {
        this.momentumFiles.delete(file);
        complete = false;
      }
    }
    for (const [key, group] of folded) records.set(key, structuredClone([...group.values()]));
    return { records, complete };
  }

  /** Read the bytes used by the fold once and carry their observed coverage to the caller. */
  loadAllOriginRecordsWithCoverage(store: string, files: readonly string[] | null): { records: Map<string, OriginRecord[]>; complete: boolean } {
    const records = new Map<string, OriginRecord[]>();
    const reg = this.registry.getByStore(store);
    if (!reg) return { records, complete: false };
    const kind = reg.kind as JournalKind;
    const folded = new Map<string, Map<string, OriginRecord>>();
    let complete = files !== null;
    const expectedFiles = files ?? [...this.ownStreamFiles(this.selfMachineId, kind), ...this.peerStreamFiles(kind)];
    for (const file of expectedFiles) {
      const read = readTailTolerant(this.io, file, Number.MAX_SAFE_INTEGER, READ_BYTE_CEILING, { allowMissing: false });
      if (read.ioFailed || read.truncated || read.skippedCorrupt > 0) complete = false;
      this.foldEntries(folded, read.entries, kind, reg.schema);
    }
    for (const [key, byOrigin] of folded) records.set(key, [...byOrigin.values()]);
    return { records, complete };
  }

  /**
   * True when every peer replica stream of the store reads in full: none unreadable, none past the read ceiling,
   * no skipped line (conversation-groups-phone §3: "already a project?" must not come from a partial peer copy).
   * Says nothing about replication lag: a record a peer has not sent yet is unknowable here.
   */
  peerStreamsReadComplete(store: string): boolean {
    const reg = this.registry.getByStore(store);
    if (!reg) return false;
    const kind = reg.kind as JournalKind;
    // Its own directory read: only "no peers directory" (ENOENT) means no peers; any other listing error is incomplete.
    const listing = (): string | null => {
      try { return (this.io.readdirSync(this.peersDir()) as string[]).slice().sort().join('|'); } catch (e) {
        /* @silent-fallback-ok: answered as incomplete (refuses), except a missing directory = no peers */
        return (e as NodeJS.ErrnoException)?.code === 'ENOENT' ? '' : null;
      }
    };
    const before = listing();
    if (before === null) return false;
    for (const file of this.peerStreamFiles(kind)) {
      let size = 0;
      try { size = this.io.statSync(file).size; } catch { /* @silent-fallback-ok: answered as incomplete, which refuses */ return false; }
      if (size === 0) continue;
      const read = readTailTolerant(this.io, file, Number.MAX_SAFE_INTEGER, READ_BYTE_CEILING);
      if (read.truncated || read.skippedCorrupt > 0 || read.entries.length === 0) return false;
    }
    // A replica file added or renamed while reading: list again and compare.
    return listing() === before;
  }

  /**
   * The same stamp the fold cache uses, for a caller that caches something derived from this store:
   * it changes whenever any own or peer stream file of the store does. Null = unknown, do not cache.
   */
  foldSignature(store: string): string | null {
    const reg = this.registry.getByStore(store);
    if (!reg) return null;
    const kind = reg.kind as JournalKind;
    return this.streamStamp([...this.ownStreamFiles(this.selfMachineId, kind), ...this.peerStreamFiles(kind)])?.signature ?? null;
  }

  /** What changes when any stream file does: its path, size, mtime and inode. Null = unknown, do not cache. */
  private streamStamp(files: string[], includeChangeTime = false): { signature: string; bytes: number } | null {
    let bytes = 0;
    const parts: string[] = [];
    try {
      for (const file of [...files].sort()) {
        const st = this.io.statSync(file);
        bytes += st.size;
        parts.push(`${file}:${st.size}:${st.mtimeMs}:${st.ino}${includeChangeTime ? ':' + st.ctimeMs : ''}`);
      }
    } catch { /* @silent-fallback-ok: a file that vanished mid-read just means this fold is not cached; the read itself still runs. */
      return null;
    }
    return { signature: parts.join('|'), bytes };
  }

  /** Read + tolerant-parse every JournalEntry from the given stream files. */
  private readKindEntries(files: string[]): JournalEntry[] {
    const out: JournalEntry[] = [];
    for (const f of files) {
      const read = readTailTolerant(this.io, f, Number.MAX_SAFE_INTEGER, READ_BYTE_CEILING);
      for (const e of read.entries) out.push(e);
    }
    return out;
  }

  private scanRegisteredStreams(visit: (record: RegisteredStreamRecord) => void): void {
    for (const store of this.registry.stores()) {
      const reg = this.registry.getByStore(store);
      if (!reg) continue;
      const kind = reg.kind as JournalKind;
      const files = [
        ...this.ownStreamFiles(this.selfMachineId, kind),
        ...this.peerStreamFiles(kind),
      ];
      for (const file of files) {
        this.forEachJournalEntryInFile(file, (entry) => {
          const rec = this.validRegisteredRecord(store, reg.schema, kind, entry);
          if (rec) visit(rec);
        });
      }
    }
  }

  private async scanRegisteredStreamsAsync(visit: (record: RegisteredStreamRecord) => void): Promise<void> {
    for (const store of this.registry.stores()) {
      const reg = this.registry.getByStore(store);
      if (!reg) continue;
      const kind = reg.kind as JournalKind;
      const files = [...this.ownStreamFiles(this.selfMachineId, kind), ...this.peerStreamFiles(kind)];
      for (const file of files) {
        await this.forEachJournalEntryInFileAsync(file, (entry) => {
          const rec = this.validRegisteredRecord(store, reg.schema, kind, entry);
          if (rec) visit(rec);
        });
      }
    }
  }

  /**
   * Legacy witness answer used only for parity mode. This intentionally uses the
   * pre-index materializer so an attribution bug in the derived index is caught
   * before the index is trusted.
   */
  private scanWitnessesLegacy(): Map<string, WitnessIndexEntry> {
    const out = new Map<string, WitnessIndexEntry>();
    for (const store of this.registry.stores()) {
      for (const recordKey of this.materialize(store).keys()) {
        const records = this.loadOriginRecords(store, recordKey);
        for (const r of records) {
          this.putWitness(store, recordKey, r.envelope.hlc, out);
        }
      }
    }
    return out;
  }

  /** Separate parity fold: latest per (store, key, origin), then max by key. */
  private async scanWitnessesLegacyAsync(): Promise<Map<string, WitnessIndexEntry>> {
    const byOrigin = new Map<string, RegisteredStreamRecord>();
    await this.scanRegisteredStreamsAsync((rec) => {
      const key = `${rec.store}${WITNESS_KEY_SEPARATOR}${rec.recordKey}${WITNESS_KEY_SEPARATOR}${rec.origin}`;
      const prior = byOrigin.get(key);
      if (!prior || HybridLogicalClock.compare(rec.hlc, prior.hlc) > 0) byOrigin.set(key, rec);
    });
    const out = new Map<string, WitnessIndexEntry>();
    for (const rec of byOrigin.values()) this.putWitness(rec.store, rec.recordKey, rec.hlc, out);
    return out;
  }

  private validRegisteredRecord(
    store: string,
    schema: StoreFieldSchema,
    kind: JournalKind,
    entry: JournalEntry,
  ): RegisteredStreamRecord | null {
    if (entry.kind !== kind) return null;
    const data = entry.data;
    if (!data || typeof data !== 'object') return null;
    const result = validateReplicatedEnvelope(data as Record<string, unknown>, schema, NOOP_COUNTERS);
    if (!result.ok) return null;
    return {
      store,
      recordKey: result.envelope.recordKey,
      origin: result.envelope.origin,
      hlc: result.envelope.hlc,
    };
  }

  private putWitness(store: string, recordKey: string, hlc: HlcTimestamp, target: Map<string, WitnessIndexEntry>): void {
    const key = this.witnessKey(store, recordKey);
    const prior = target.get(key);
    if (!prior || HybridLogicalClock.compare(hlc, prior.hlc) > 0) {
      target.set(key, { hlc });
    }
  }

  private witnessKey(store: string, recordKey: string): string {
    return `${store}${WITNESS_KEY_SEPARATOR}${recordKey}`;
  }

  private witnessMapsEqual(a: Map<string, WitnessIndexEntry>, b: Map<string, WitnessIndexEntry>): boolean {
    if (a.size !== b.size) return false;
    for (const [key, av] of a.entries()) {
      const bv = b.get(key);
      if (!bv || HybridLogicalClock.compare(av.hlc, bv.hlc) !== 0) return false;
    }
    return true;
  }

  /** Stream a JSONL file forward in fixed chunks. Never materializes the file. */
  private forEachJournalEntryInFile(filePath: string, visit: (entry: JournalEntry) => void): void {
    if (!this.io.existsSync(filePath)) return;
    let fd: number | null = null;
    try {
      fd = this.io.openSync(filePath, 'r');
      const buf = Buffer.alloc(STREAM_CHUNK_BYTES);
      const decoder = new StringDecoder('utf8');
      let carry = '';
      for (;;) {
        const read = this.io.readSync(fd, buf, 0, buf.length, null);
        if (read <= 0) break;
        carry += decoder.write(buf.subarray(0, read));
        let nl: number;
        while ((nl = carry.indexOf('\n')) >= 0) {
          const line = carry.slice(0, nl);
          carry = carry.slice(nl + 1);
          this.parseJournalLine(line, visit);
        }
      }
      carry += decoder.end();
      this.parseJournalLine(carry, visit);
    } catch { /* @silent-fallback-ok: witness index is derived/rebuildable; unreadable streams are treated like absent witness and parity fallback can use the legacy scan. */
      return;
    } finally {
      if (fd !== null) {
        try {
          this.io.closeSync(fd);
        } catch { /* @silent-fallback-ok: closing a derived-index read descriptor is best-effort; the authoritative journal remains intact. */
        }
      }
    }
  }

  /** Fixed-chunk cooperative reader: at most one 64 KiB sync read per turn. */
  private async forEachJournalEntryInFileAsync(filePath: string, visit: (entry: JournalEntry) => void): Promise<void> {
    if (!this.io.existsSync(filePath)) return;
    let fd: number | null = null;
    try {
      fd = this.io.openSync(filePath, 'r');
      const buf = Buffer.alloc(STREAM_CHUNK_BYTES);
      const decoder = new StringDecoder('utf8');
      let carry = '';
      for (;;) {
        const read = this.io.readSync(fd, buf, 0, buf.length, null);
        if (read <= 0) break;
        carry += decoder.write(buf.subarray(0, read));
        let nl: number;
        while ((nl = carry.indexOf('\n')) >= 0) {
          const line = carry.slice(0, nl);
          carry = carry.slice(nl + 1);
          this.parseJournalLine(line, visit);
        }
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
      carry += decoder.end();
      this.parseJournalLine(carry, visit);
    } finally {
      if (fd !== null) {
        try { this.io.closeSync(fd); } catch { /* @silent-fallback-ok: closing a derived-index read descriptor is best-effort; legacy reads remain authoritative. */ }
      }
    }
  }

  /** False = the line is no journal entry. */
  private parseJournalLine(line: string, visit: (entry: JournalEntry) => void): boolean {
    if (!line) return false;
    try {
      const obj = JSON.parse(line) as JournalEntry;
      if (typeof obj.seq === 'number' && typeof obj.kind === 'string') { visit(obj); return true; }
    } catch { /* @silent-fallback-ok: tolerant journal readers skip corrupt/torn lines; authoritative repair happens at the journal layer. */
    }
    return false;
  }

  // ── Path enumeration ───────────────────────────────────────────────────────

  private journalDir(): string {
    return path.join(this.stateDir, 'state', 'coherence-journal');
  }

  private peersDir(): string {
    return path.join(this.journalDir(), 'peers');
  }

  /** Own current + archive stream files for (origin, kind), newest-first by stamp. */
  private ownStreamFiles(origin: string, kind: JournalKind): string[] {
    const safe = sanitizeMachineId(origin);
    const dir = this.journalDir();
    const current = path.join(dir, `${safe}.${kind}.jsonl`);
    const out: string[] = [];
    if (this.io.existsSync(current)) out.push(current);
    out.push(...this.archivesFor(dir, safe, kind));
    return out;
  }

  /** Every peer replica current + archive stream file for `kind` (quarantine excluded). */
  private peerStreamFiles(kind: JournalKind, listed?: string[]): string[] {
    const dir = this.peersDir();
    let names: string[];
    try {
      names = listed ?? this.io.readdirSync(dir) as string[];
    } catch { /* @silent-fallback-ok: peers dir absent = no peers yet (single-machine / fresh) — an empty union, never an error. */
      return [];
    }
    const k = escapeRegExp(kind);
    // `<id>.<kind>.jsonl` (current) OR `<id>.<kind>.<digits>.jsonl` (archive). The
    // `<id>` is greedy (`.+`) and may itself contain dots. Quarantine files
    // (`<id>.<kind>.quarantine.<digits>.jsonl`) are EXCLUDED — they are a fenced
    // old incarnation, never part of the live union.
    const re = new RegExp(`^(.+)\\.${k}(?:\\.\\d+)?\\.jsonl$`);
    const out: string[] = [];
    for (const n of names) {
      if (n.includes('.quarantine.')) continue;
      if (re.test(n)) out.push(path.join(dir, n));
    }
    return out;
  }

  /** Archive files `<safe>.<kind>.<stamp>.jsonl` in `dir`, newest-first. */
  private archivesFor(dir: string, safe: string, kind: JournalKind): string[] {
    let names: string[];
    try {
      names = this.io.readdirSync(dir) as string[];
    } catch { /* @silent-fallback-ok: dir absent = nothing to read — empty, never an error. */
      return [];
    }
    const re = new RegExp(`^${escapeRegExp(`${safe}.${kind}.`)}(\\d+)\\.jsonl$`);
    const archives: { file: string; stamp: number }[] = [];
    for (const n of names) {
      const m = re.exec(n);
      if (m) archives.push({ file: path.join(dir, n), stamp: Number(m[1]) });
    }
    archives.sort((a, b) => b.stamp - a.stamp);
    return archives.map((a) => a.file);
  }
}
