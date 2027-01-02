/**
 * PendingInjectStore — durable record of in-flight initial-message injects.
 *
 * THE GAP THIS CLOSES (finding 8d300555, 2026-06-06): when a session is
 * spawned with an initial message, the inject happens AFTER an async
 * readiness wait (codex can take tens of seconds to boot). That pending
 * inject was process-local state — a server restart in the window between
 * spawn and inject silently dropped the user's message. The live incident:
 * the auto-updater's scheduled restart (60s delay) killed the server while
 * the fresh-spawned codex session was still booting; tmux survived showing
 * an idle prompt, the bootstrap file sat unconsumed on disk, the operator
 * waited 50+ minutes, and nothing anywhere knew a message had been lost.
 *
 * The store is one JSON file per pending inject, keyed by tmux session name,
 * under `<stateDir>/pending-injects/`. Records are written at spawn time and
 * cleared ONLY after the inject actually runs. Boot-time recovery
 * (SessionManager.recoverPendingInjects) sweeps survivors: a still-alive
 * session gets the message re-delivered through the normal readiness path; a
 * dead session is reported loudly (DegradationReporter) and expired — never
 * silently dropped.
 *
 * Delivery semantics are deliberately AT-LEAST-ONCE: if the server dies
 * after the inject but before the clear, the next boot re-injects a
 * duplicate. A duplicated message to an agent session is recoverable noise;
 * a silently dropped user message is not.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export interface PendingInjectRecord {
  /** tmux session name the inject targets (also the record's key). */
  tmuxSession: string;
  /** The message queued for injection (may be a bootstrap-file pointer). */
  initialMessage: string;
  /** Telegram topic the message belongs to, when known. */
  telegramTopicId?: number;
  /** Persisted session incarnation the Telegram bootstrap was prepared for. */
  telegramSessionId?: string;
  /** A live inbound owns recovery until its first handoff, including a refused start. */
  startupDelivery?: boolean;
  /** The first launch died. Only the live retry may type, a later boot must tell the sender. */
  retryPending?: boolean;
  /** Canonical durable delivery-ledger identity, including non-Telegram channels. */
  conversationId?: number;
  /** ISO timestamp the record was written (spawn time). */
  createdAt: string;
  /** Compatibility projector evidence. New binaries never replay these. */
  deliveryId?: string;
  tombstone?: boolean;
  doNotReplay?: boolean;
  /** Positive authorization for the one pre-rollout bootstrap dispatch. */
  freshPreRolloutBootstrap?: boolean;
  /**
   * context-budget-layered-summaries §9.1: the server's post-compaction
   * fallback, staged here so it survives a restart. Always written with
   * `doNotReplay`, so the generic boot sweep never re-injects it; the
   * CompactionSentinel owns its idle-gated delivery and its resume at boot.
   * Keyed `compactionFallbackKey(tmuxSession)`, never the session's own key,
   * so it can never overwrite a pending initial-message record.
   */
  compactionFallback?: { tmuxSession: string; epoch: string; trigger: string; boundaryAt?: number };
  /**
   * context-budget-layered-summaries §9.3: an inject that belongs to a fold
   * (its handoff or probe turn). Never redelivered by the generic sweep; the
   * fold's terminal transition (or the fold boot sweep, for an orphan)
   * releases it.
   */
  fold?: { foldId: string; topicKey: string };
}

/** The store key of a session's staged compaction fallback. */
export function compactionFallbackKey(tmuxSession: string): string {
  return `__compaction_fallback__-${tmuxSession}`;
}

const TOMBSTONE_PREFIX = '__delivery_tombstone__-';

type CompatibilityTombstone = { conversationId: string; deliveryId: string; createdAt: number };
type ProjectionDirectoryStamp = { identity: string; revision?: string };
/** A directory revision younger than this is not trusted to show a change (coarse file times, small clock skew). */
const RACY_DIRECTORY_NS = 2_000_000_000n;
type VerifiedTombstone = { contents: string; stamp: string };

function projectionFileStamp(stat: fs.BigIntStats): string | undefined {
  return stat.isFile() ? `${stat.dev}:${stat.ino}:${stat.size}:${stat.ctimeNs}:${stat.mtimeNs}` : undefined;
}

function parsePendingInjectRecord(bytes: string): PendingInjectRecord | undefined {
  const record = JSON.parse(bytes) as Partial<PendingInjectRecord> | null;
  if (record && typeof record === 'object' && typeof record.tmuxSession === 'string'
    && typeof record.initialMessage === 'string' && typeof record.createdAt === 'string') {
    return record as PendingInjectRecord;
  }
  return undefined;
}

export class PendingInjectStore {
  private dir: string;
  private downgradeFloorPath: string;
  private projectedTombstones = new Map<string, VerifiedTombstone>();
  private projectionDirectoryStamp: ProjectionDirectoryStamp | undefined;
  private projectedFloorCount: number | undefined;

  constructor(stateDir: string) {
    this.dir = path.join(stateDir, 'pending-injects');
    this.downgradeFloorPath = path.join(stateDir, 'codex-lifecycle-downgrade-floor.json');
  }

  /** Key → filename. tmux session names are already shell-safe, but clamp anyway. */
  private fileFor(tmuxSession: string): string {
    const safe = tmuxSession.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
    return path.join(this.dir, `${safe}.json`);
  }

  /** Write (or overwrite) the pending record for a session. Never throws —
   *  a failed durability write must not block the spawn itself. */
  record(entry: Omit<PendingInjectRecord, 'createdAt'> & { createdAt?: string }): void {
    const file = this.fileFor(entry.tmuxSession);
    this.projectedTombstones.delete(file);
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      const full: PendingInjectRecord = {
        tmuxSession: entry.tmuxSession,
        initialMessage: entry.initialMessage,
        ...(entry.telegramTopicId !== undefined ? { telegramTopicId: entry.telegramTopicId } : {}),
        ...(entry.retryPending ? { retryPending: true } : {}),
        ...(entry.startupDelivery ? { startupDelivery: true } : {}),
        ...(entry.telegramSessionId ? { telegramSessionId: entry.telegramSessionId } : {}),
        ...(entry.conversationId !== undefined ? { conversationId: entry.conversationId } : {}),
        createdAt: entry.createdAt ?? new Date().toISOString(),
        ...(entry.deliveryId ? { deliveryId: entry.deliveryId } : {}),
        ...(entry.tombstone ? { tombstone: true } : {}),
        ...(entry.doNotReplay ? { doNotReplay: true } : {}),
        ...(entry.freshPreRolloutBootstrap ? { freshPreRolloutBootstrap: true } : {}),
        ...(entry.compactionFallback ? { compactionFallback: { ...entry.compactionFallback } } : {}),
        ...(entry.fold ? { fold: { ...entry.fold } } : {}),
      };
      const contents = JSON.stringify(full, null, 2);
      // A normalized or case-folded alias must change the directory revision
      // so another projector cannot reuse evidence for the old bytes.
      if (path.basename(file).toLowerCase().startsWith(TOMBSTONE_PREFIX)) {
        SafeFsExecutor.atomicWriteFileSync(file, contents, {
          operation: 'PendingInjectStore.recordTombstonePath', mode: 0o600,
        });
      } else {
        fs.writeFileSync(file, contents);
      }
    } catch (err) {
      // @silent-fallback-ok a durable-ledger write must NEVER break the spawn it
      // is protecting — warn with context and continue; a missed record only
      // means this one inject isn't restart-recoverable (the pre-fix behavior).
      console.warn(`[PendingInjectStore] record failed for "${entry.tmuxSession}" (non-fatal): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  projectTombstone(entry: CompatibilityTombstone): void {
    this.projectTombstones([entry]);
  }

  /** Project the live ledger for both active delivery and the dark-start downgrade path. */
  projectLifecycleCompatibility(entries: readonly CompatibilityTombstone[], options?: { strictFloor?: boolean }): void {
    const count = entries.length;
    try {
      const exists = fs.existsSync(this.downgradeFloorPath);
      if (exists && this.projectedFloorCount === undefined) {
        this.projectedFloorCount = this.readFloorCount();
      }
      if (count > 0 && (count !== this.projectedFloorCount || !exists)) {
        const contents = JSON.stringify({ schemaVersion: 1, liveEvidence: count, projectedAt: Date.now() });
        SafeFsExecutor.atomicWriteFileSync(this.downgradeFloorPath, contents, {
          operation: 'PendingInjectStore.projectLifecycleFloor', mode: 0o600,
        });
        if (!this.readExactFileStamp(this.downgradeFloorPath, contents)) throw new Error('Incomplete downgrade floor write');
      } else if (count === 0 && exists) {
        SafeFsExecutor.safeUnlinkSync(this.downgradeFloorPath, {
          operation: 'PendingInjectStore.clearLifecycleFloor',
        });
      }
      this.projectedFloorCount = count;
    } catch (error) {
      if (count > 0 && options?.strictFloor) throw error;
      console.error(`[PendingInjectStore] Lifecycle downgrade-floor refresh failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.projectTombstones(entries);
    }
  }

  private readFloorCount(): number | undefined {
    try {
      const floor = JSON.parse(fs.readFileSync(this.downgradeFloorPath, 'utf8'));
      if (floor.schemaVersion === 1 && Number.isSafeInteger(floor.liveEvidence) && floor.liveEvidence > 0
        && Number.isSafeInteger(floor.projectedAt)) {
        return floor.liveEvidence;
      }
    } catch {
      // @silent-fallback-ok: rebuild an unreadable fence from current evidence and report write errors.
    }
    return undefined;
  }

  private projectTombstones(entries: readonly CompatibilityTombstone[]): void {
    const stamp = this.directoryStamp();
    const previous = this.projectionDirectoryStamp;
    const sameDirectory = stamp !== undefined && stamp.identity === previous?.identity;
    const unchangedDirectory = sameDirectory && previous?.revision !== undefined && stamp.revision === previous.revision;
    if (!sameDirectory) this.projectedTombstones.clear();
    const desired = new Map<string, string>();
    for (const { deliveryId, createdAt } of entries) {
      const tmuxSession = `${TOMBSTONE_PREFIX}${deliveryId}`;
      // Preserve the last row's bytes when different IDs normalize to the same old filename.
      desired.set(this.fileFor(tmuxSession), JSON.stringify({
        tmuxSession, initialMessage: '', createdAt: new Date(createdAt).toISOString(),
        deliveryId, tombstone: true, doNotReplay: true,
      }, null, 2));
    }
    const verified = new Map<string, VerifiedTombstone>();
    for (const [file, contents] of desired) {
      const cached = this.projectedTombstones.get(file);
      if (cached?.contents === contents && (unchangedDirectory || this.matchesProjectionStamp(file, cached.stamp))) {
        verified.set(file, cached);
        continue;
      }
      const checked = this.persistTombstone(file, contents);
      if (checked) verified.set(file, { contents, stamp: checked });
    }
    // Bound the cache to the current ledger window. A failed write stays unverified.
    const after = this.directoryStamp();
    this.projectedTombstones = after && (!stamp || stamp.identity === after.identity) ? verified : new Map();
    // Another writer can change the directory during a repair. Keep the revision
    // observed before checking files so the next pass reconciles any later changes.
    this.projectionDirectoryStamp = stamp ?? (after && { identity: after.identity });
  }

  private directoryStamp(): ProjectionDirectoryStamp | undefined {
    try {
      const { dev, ino, ctimeNs, mtimeNs } = fs.statSync(this.dir, { bigint: true });
      // Racily clean (as git treats its index): a directory time this close to now may not have
      // moved yet for a change made in the same clock tick (Linux file times advance once per
      // tick, about 4 ms), so it proves nothing. Without a revision every file's own stamp is checked.
      const newest = ctimeNs > mtimeNs ? ctimeNs : mtimeNs;
      if (BigInt(Date.now()) * 1_000_000n - newest < RACY_DIRECTORY_NS) return { identity: `${dev}:${ino}` };
      return { identity: `${dev}:${ino}`, revision: `${ctimeNs}:${mtimeNs}` };
    } catch {
      // @silent-fallback-ok: an unknown directory stamp invalidates the cache and forces verification.
      return undefined;
    }
  }

  private matchesProjectionStamp(file: string, expected: string): boolean {
    try {
      return projectionFileStamp(fs.lstatSync(file, { bigint: true })) === expected;
    } catch {
      // @silent-fallback-ok: a missing or unreadable stamp requires exact readback and repair.
      return false;
    }
  }

  private readExactFileStamp(file: string, contents: string): string | undefined {
    let fd: number | undefined;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const info = fs.fstatSync(fd, { bigint: true });
      const before = projectionFileStamp(info);
      if (!before || info.size !== BigInt(Buffer.byteLength(contents)) || fs.readFileSync(fd, 'utf8') !== contents) {
        return undefined;
      }
      return projectionFileStamp(fs.fstatSync(fd, { bigint: true })) === before ? before : undefined;
    } catch {
      // @silent-fallback-ok: failed readback never caches evidence, and any failed repair is reported.
      return undefined;
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: this read-only descriptor cannot change persisted bytes. */ }
      }
    }
  }

  private persistTombstone(file: string, contents: string): string | undefined {
    // Confirm bytes rather than mistaking a partial file for durable evidence.
    const existing = this.readExactFileStamp(file, contents);
    if (existing) return existing;
    try {
      SafeFsExecutor.atomicWriteFileSync(file, contents, {
        operation: 'PendingInjectStore.projectTombstone', mode: 0o600,
      });
      const written = this.readExactFileStamp(file, contents);
      if (!written) throw new Error('Incomplete tombstone write');
      return written;
    } catch (error) {
      // @silent-fallback-ok: the warning reports the failure and the next refresh retries the uncached record.
      console.warn(`[PendingInjectStore] Tombstone projection failed (will retry): ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  /** Exact bootstrap-custody proof for the pre-rollout Codex path. */
  matches(tmuxSession: string, initialMessage: string): boolean {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.fileFor(tmuxSession), 'utf8')) as Partial<PendingInjectRecord>;
      return parsed.tmuxSession === tmuxSession && parsed.initialMessage === initialMessage
        && parsed.freshPreRolloutBootstrap === true
        && parsed.tombstone !== true && parsed.doNotReplay !== true;
    } catch {
      return false;
    }
  }

  /** Remove the record after a verified inject. Never throws. */
  clear(tmuxSession: string): void {
    const file = this.fileFor(tmuxSession);
    this.projectedTombstones.delete(file);
    try {
      SafeFsExecutor.safeUnlinkSync(file, {
        operation: 'PendingInjectStore.clear',
      });
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        // Already-cleared (ENOENT) is the expected no-op; anything else is
        // non-fatal — a stale record is re-examined (and expired) by the next
        // boot sweep, so we report rather than throw into the inject path.
        console.warn(`[PendingInjectStore] clear failed for "${tmuxSession}" (non-fatal): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  /** Read only the canonical file written by record(), including legacy schema rows. */
  hasReplayablePendingInject(tmuxSession: string, startupOnly = false): boolean {
    let fd: number | undefined;
    try {
      fd = fs.openSync(this.fileFor(tmuxSession), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      if (!fs.fstatSync(fd).isFile()) return false;
      const record = parsePendingInjectRecord(fs.readFileSync(fd, 'utf8'));
      return record?.tmuxSession === tmuxSession && !record.doNotReplay && !record.tombstone
        && (!startupOnly || record.startupDelivery === true);
    } catch {
      // @silent-fallback-ok: no readable record means no pending inject was found. Pane readiness still gates delivery.
      return false;
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: closing a read-only descriptor cannot change the record. */ }
      }
    }
  }

  /** All surviving records (corrupt files are skipped, reported via return). */
  list(): { records: PendingInjectRecord[]; corrupt: string[] } {
    const records: PendingInjectRecord[] = [];
    const corrupt: string[] = [];
    let files: string[] = [];
    try {
      files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    } catch {
      // @silent-fallback-ok no pending-injects dir yet (fresh install / nothing
      // ever queued) is the normal empty case, not a degradation — return empty.
      return { records, corrupt };
    }
    for (const f of files) {
      try {
        const record = parsePendingInjectRecord(fs.readFileSync(path.join(this.dir, f), 'utf8'));
        if (record) {
          records.push(record);
        } else {
          corrupt.push(f);
        }
      } catch {
        corrupt.push(f);
      }
    }
    return { records, corrupt };
  }
}

export interface PendingInjectSweepDeps {
  sessionAlive(tmuxSession: string): boolean;
  /** Re-deliver through the normal readiness path; resolves once injected (or throws). */
  redeliver(record: PendingInjectRecord): Promise<void>;
  /** Loud reporting for the cases recovery cannot fix on its own. */
  reportLoss(record: PendingInjectRecord, reason: string): void;
  topicHistory?: (topic: number) => ReadonlyArray<{ timestamp: string }>;
  interruptedRetry?: (topic: number, since: string) => Promise<void>;
  now?: () => number;
  /** Records older than this are expired (reported, not re-injected). Default 6h. */
  maxAgeMs?: number;
}

export interface PendingInjectSweepResult {
  redelivered: string[];
  expired: string[];
  deadSession: string[];
  failed: string[];
}

/**
 * Boot-time recovery over surviving records. Decision per record:
 *  - older than maxAge       → expire + reportLoss (stale enough that re-injecting
 *                              mid-conversation would confuse more than help)
 *  - tmux session still alive → redeliver via the readiness path, clear on success
 *  - tmux session gone        → reportLoss + clear (the bridge respawns on the
 *                              user's next message; the loss is now VISIBLE)
 */
export async function sweepPendingInjects(
  store: PendingInjectStore,
  deps: PendingInjectSweepDeps,
): Promise<PendingInjectSweepResult> {
  const result: PendingInjectSweepResult = { redelivered: [], expired: [], deadSession: [], failed: [] };
  const now = deps.now ?? (() => Date.now());
  const maxAgeMs = deps.maxAgeMs ?? 6 * 60 * 60 * 1000;
  const { records, corrupt } = store.list();
  for (const f of corrupt) {
    console.warn(`[PendingInjectStore] corrupt pending-inject file skipped: ${f}`);
  }

  for (const record of records) {
    const age = now() - Date.parse(record.createdAt);
    if (record.fold) {
      // Owned by its fold record (§9.3): the fold settles it, never this sweep.
      continue;
    }
    const interrupted = (r: PendingInjectRecord) => r.retryPending
      || (r.startupDelivery && !r.doNotReplay && !deps.sessionAlive(r.tmuxSession));
    if (!record.tombstone && record.telegramTopicId !== undefined && interrupted(record)) {
      const stillPending = () => store.list().records.some(r => r.tmuxSession === record.tmuxSession
        && r.telegramSessionId === record.telegramSessionId && !r.tombstone && interrupted(r));
      if (!stillPending()) continue;
      try {
        if (!Number.isFinite(age) || age > maxAgeMs) {
          deps.reportLoss(record, 'interrupted startup expired');
          store.clear(record.tmuxSession);
          result.expired.push(record.tmuxSession);
          continue;
        }
        if (deps.topicHistory?.(record.telegramTopicId).some(row => Date.parse(row.timestamp) > Date.parse(record.createdAt))) {
          deps.reportLoss(record, 'conversation continued after interrupted startup');
        } else {
          if (!deps.interruptedRetry) throw new Error('No delivery notice channel');
          await deps.interruptedRetry(record.telegramTopicId, record.createdAt);
        }
        if (stillPending()) store.clear(record.tmuxSession);
        result.deadSession.push(record.tmuxSession);
      } catch {
        deps.reportLoss(record, 'interrupted retry notice failed');
        result.failed.push(record.tmuxSession);
      }
      continue;
    }
    if (record.tombstone || record.doNotReplay) {
      if (!Number.isFinite(age) || age > 24 * 60 * 60 * 1000) {
        store.clear(record.tmuxSession);
        result.expired.push(record.tmuxSession);
      }
      continue;
    }
    if (!Number.isFinite(age) || age > maxAgeMs) {
      deps.reportLoss(record, `record expired (age ${Math.round(age / 60000)}m > ${Math.round(maxAgeMs / 60000)}m)`);
      store.clear(record.tmuxSession);
      result.expired.push(record.tmuxSession);
      continue;
    }
    if (!deps.sessionAlive(record.tmuxSession)) {
      deps.reportLoss(record, 'target tmux session no longer exists');
      store.clear(record.tmuxSession);
      result.deadSession.push(record.tmuxSession);
      continue;
    }
    try {
      await deps.redeliver(record);
      store.clear(record.tmuxSession);
      result.redelivered.push(record.tmuxSession);
    } catch (err) {
      // Keep the record — the NEXT boot retries. Failing loudly beats dropping.
      deps.reportLoss(record, `redeliver failed: ${err instanceof Error ? err.message : String(err)}`);
      result.failed.push(record.tmuxSession);
    }
  }
  return result;
}
