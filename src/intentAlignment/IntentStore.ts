/**
 * The ledger's durable store (docs/specs/user-intent-alignment.md §2 "Store", Multi-machine posture).
 *
 * Own records are appended to a local log under the state directory (never pruned, backed up) and emitted to the
 * replicated journal when one runs, on the `intentRequests` kind (or `intentReceipts` for coverage-only receipts).
 * A read is own records ∪ every peer's replicated records, latest per record key per origin; across origins the
 * newest HLC (or write time) wins, which is safe because every key has one writer at a time (the accepting machine,
 * or the lease holder).
 *
 * Coverage-only receipts rotate: the local coverage log keeps COVERAGE_RETENTION_DAYS. Pending receipts are never
 * coverage-only, so they never rotate out.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import {
  INTENT_REQUEST_STORE, INTENT_RECEIPT_STORE, COVERAGE_RETENTION_DAYS, validateIntentRecord, recordKeyOf,
  buildIntentRecordData, isCoverageOnly,
} from './IntentRecords.js';
import type { IntentRecord } from './types.js';
import { foldLedger, type LedgerFold } from './IntentLedger.js';

export interface IntentStoreSeams {
  stateDir: string;
  machineId: string;
  now?: () => number;
  /** The journal emitter (absent: single machine, local log only). */
  emit?: (store: string, recordKey: string, build: ReturnType<typeof buildIntentRecordData>) => { outcome: string };
  /** Every origin's replicated records for a store (absent: no journal). */
  loadReplicas?: (store: string) => Array<{ origin: string; data: Record<string, unknown>; hlcPhysical: number; hlcLogical?: number; hlcNode?: string }>;
  /** Monotonic milliseconds for timing a fold (default `performance.now`); tests inject it. */
  clock?: () => number;
  /** Where a slow-fold warning goes (default `console.warn`, the server log). */
  warn?: (line: string) => void;
}

/** A single fold slower than this blocks the server thread noticeably (CMT-2921 saw up to ~500 ms); it is recorded. */
export const SLOW_FOLD_MS = 50;

interface Row { k: string; at: number; rec: IntentRecord }

export class IntentStore {
  private readonly dir: string;
  private readonly mainPath: string;
  private readonly coveragePath: string;
  private own = new Map<string, Row>();
  private coverage = new Map<string, Row>();
  private loaded = false;
  /** A log is there and could not be read: it is read again at the next use, and never rewritten meanwhile. */
  private unread = false;
  private foldCache: { sig: string; fold: LedgerFold } | null = null;
  /** The last peer read (null until the first): reused by `fold(false)`, refreshed by `fold(true)`. */
  private peers: { rows: Array<{ k: string; at: number; rec: IntentRecord }>; sig: string } | null = null;
  /** Rises on every change to the own or coverage maps, so the fold cache key never serialises records. */
  private ownGen = 0;
  private writes = 0;
  readonly stats = { appended: 0, emitted: 0, emitRefused: 0, compactions: 0, invalidLines: 0, peerReads: 0, folds: 0, slowFolds: 0, lastSlowFoldMs: 0 };

  constructor(private readonly s: IntentStoreSeams) {
    this.dir = path.join(s.stateDir, 'state', 'intent-alignment');
    this.mainPath = path.join(this.dir, 'ledger.jsonl');
    this.coveragePath = path.join(this.dir, 'coverage.jsonl');
  }

  private now(): number { return (this.s.now ?? Date.now)(); }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.unread = false;
    for (const [p, m] of [[this.mainPath, this.own], [this.coveragePath, this.coverage]] as const) {
      let text = '';
      try { text = fs.readFileSync(p, 'utf8'); } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') { this.unread = true; this.loaded = false; }
        continue; /* @silent-fallback-ok — no log yet, or read again at the next use */
      }
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        try {
          const row = JSON.parse(line) as Row;
          const rec = validateIntentRecord(row.rec);
          if (!rec || typeof row.k !== 'string' || typeof row.at !== 'number') { this.stats.invalidLines++; continue; }
          m.set(row.k, { k: row.k, at: row.at, rec });
        } catch { this.stats.invalidLines++; /* @silent-fallback-ok — a torn last line from a crash is skipped and counted */ }
      }
    }
    // A verdict can move between logs. Resolve the pair before coverage expires, or
    // a restart after retention brings the earlier pending receipt back to life.
    for (const [key, row] of this.coverage) {
      const own = this.own.get(key);
      if (!own) continue;
      if (row.at > own.at) this.own.delete(key);
      else this.coverage.delete(key);
    }
    this.pruneCoverage();
    this.ownGen++;
  }

  /** Append one own record (validated), then emit it. Returns false when the record is invalid. */
  put(rec: IntentRecord): boolean {
    this.load();
    const valid = validateIntentRecord(rec);
    if (!valid) return false;
    const k = recordKeyOf(valid);
    const coverageOnly = isCoverageOnly(valid);
    const row: Row = { k, at: this.now(), rec: valid };
    fs.mkdirSync(this.dir, { recursive: true });
    fs.appendFileSync(coverageOnly ? this.coveragePath : this.mainPath, `${JSON.stringify(row)}\n`);
    if (coverageOnly) { this.coverage.set(k, row); this.own.delete(k); } else { this.own.set(k, row); this.coverage.delete(k); }
    this.stats.appended++;
    this.ownGen++;
    this.foldCache = null;
    if (this.s.emit) {
      const out = this.s.emit(coverageOnly ? INTENT_RECEIPT_STORE : INTENT_REQUEST_STORE, k, buildIntentRecordData(valid));
      if (out.outcome === 'emitted' || out.outcome === 'unconfirmed') this.stats.emitted++; else this.stats.emitRefused++;
    }
    if (++this.writes % 500 === 0) this.compact();
    return true;
  }

  /** Rewrite the logs with only the latest version of each key (never drops a live record). */
  compact(): void {
    this.load();
    if (this.unread) return;
    for (const [p, m] of [[this.mainPath, this.own], [this.coveragePath, this.coverage]] as const) {
      const tmp = `${p}.${process.pid}.tmp`;
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(tmp, [...m.values()].map((r) => JSON.stringify(r)).join('\n') + (m.size ? '\n' : ''));
      fs.renameSync(tmp, p);
    }
    this.stats.compactions++;
  }

  private pruneCoverage(): void {
    const floor = this.now() - COVERAGE_RETENTION_DAYS * 86_400_000;
    for (const [k, r] of this.coverage) if (r.at < floor) this.coverage.delete(k);
  }

  /** Read every peer's replicated records (never this machine's own: those are in the local logs). */
  private readPeers(): NonNullable<IntentStore['peers']> {
    const rows: Array<{ k: string; at: number; rec: IntentRecord }> = [];
    const tokens: string[] = [];
    if (this.s.loadReplicas) {
      for (const store of [INTENT_REQUEST_STORE, INTENT_RECEIPT_STORE]) {
        let reps: Array<{ origin: string; data: Record<string, unknown>; hlcPhysical: number; hlcLogical?: number; hlcNode?: string }> = [];
        try { reps = this.s.loadReplicas(store); } catch { reps = []; /* @silent-fallback-ok — an unreadable journal leaves own records; coverage marks peers unknown */ }
        for (const r of reps) {
          if (r.origin === this.s.machineId) continue;
          const rec = validateIntentRecord(r.data.rec);
          if (!rec || r.data.op === 'delete') continue;
          rows.push({ k: recordKeyOf(rec), at: r.hlcPhysical, rec });
          // Every write gets a new full HLC (physical, logical, node), but two writes can share the
          // physical part: same millisecond, or a clock pulled ahead by a faster peer. So the token
          // carries all three; without the logical counter a rewrite could keep a stale fold.
          tokens.push(`${r.origin}|${recordKeyOf(rec)}@${r.hlcPhysical}.${r.hlcLogical ?? ''}.${r.hlcNode ?? ''}`);
        }
      }
    }
    this.stats.peerReads++;
    const sig = createHash('sha256').update(tokens.join('\n')).digest('hex');
    return { rows, sig };
  }

  /**
   * Own and replicated records, latest per key. `refreshPeers` false reuses the last peer read (read once if there
   * was none), so a caller that only needs its own latest writes never re-reads the peer journals. Peer rows seen
   * that way can be as old as the last refreshing call (the runtime's catch-up timer calls fold(true) through
   * applyRevokes about every 30 s on every enabled machine); own writes are always current.
   */
  all(refreshPeers = true): IntentRecord[] {
    this.load();
    if (refreshPeers || !this.peers) this.peers = this.readPeers();
    const best = new Map<string, { at: number; rec: IntentRecord }>();
    const verdict = (r: IntentRecord) => r.t !== 'reply' || r.firstPromises === undefined ? 0 : r.firstPromises === null ? 1 : 2;
    const offer = (k: string, at: number, rec: IntentRecord) => {
      const b = best.get(k);
      // A peer can resend a pre-correction verdict with a later clock. Keep the archived first verdict.
      const newerReading = b ? verdict(rec) - verdict(b.rec) : 0;
      if (!b || newerReading > 0 || (newerReading === 0 && at >= b.at)) best.set(k, { at, rec });
    };
    for (const r of this.own.values()) offer(r.k, r.at, r.rec);
    for (const r of this.coverage.values()) offer(r.k, r.at, r.rec);
    for (const r of this.peers.rows) offer(r.k, r.at, r.rec);
    return [...best.values()].map((b) => b.rec);
  }

  /**
   * The folded ledger, cached until the own logs or the peer set change. `fold(true)` re-reads the peer journals
   * (cheap when unchanged: the reader caches by file stamp); `fold(false)` reuses the last peer read, so a peer
   * change is not seen until the next refreshing call. The cache key is the own-write generation plus a digest of
   * every peer row's key and full HLC (physical, logical, node), never a serialisation of the records.
   */
  fold(refreshPeers = true): LedgerFold {
    this.load();
    if (refreshPeers || !this.peers) this.peers = this.readPeers();
    const sig = `${this.ownGen}|${this.peers.sig}`;
    if (this.foldCache && this.foldCache.sig === sig) return this.foldCache.fold;
    const clock = this.s.clock ?? (() => performance.now());
    const started = clock();
    const records = this.all(false);
    const fold = foldLedger(records);
    this.stats.folds++;
    const ms = clock() - started;
    if (ms > SLOW_FOLD_MS) {
      // A slow fold means the CMT-2921 repair has regressed; record it so it is seen without anyone timing by hand.
      this.stats.slowFolds++;
      this.stats.lastSlowFoldMs = Math.round(ms);
      try { (this.s.warn ?? console.warn)(`[intent] slow request-tracking fold: ${Math.round(ms)} ms over ${records.length} records (limit ${SLOW_FOLD_MS} ms)`); } catch { /* @silent-fallback-ok — a failing log line must never break a fold; the counter above still records it */ }
    }
    this.foldCache = { sig, fold };
    return fold;
  }

  /** Every withdrawn source. Throws while the own log cannot be read: an empty answer would say that none is. */
  withdrawn(): Iterable<string> {
    const { tombstones } = this.fold(false);
    if (this.unread) throw new Error('the intent ledger cannot be read');
    return tombstones;
  }

  ownRecord<T extends IntentRecord['t']>(t: T, key: string): Extract<IntentRecord, { t: T }> | null {
    this.load();
    const r = this.own.get(key) ?? this.coverage.get(key);
    return r && r.rec.t === t ? r.rec as Extract<IntentRecord, { t: T }> : null;
  }

  /** Any machine's record by key (own first). `refreshPeers` false reuses the last peer read, as `all(false)`. */
  get(key: string, refreshPeers = true): IntentRecord | null {
    this.load();
    const own = this.own.get(key) ?? this.coverage.get(key);
    if (own) return own.rec;
    return this.all(refreshPeers).find((r) => recordKeyOf(r) === key) ?? null;
  }
}
