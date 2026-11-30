/**
 * Nonce store for replay prevention.
 *
 * Triple-layer anti-replay:
 * 1. Timestamp: 30-second window
 * 2. Nonce: unique per request, persisted to disk
 * 3. Sequence number: monotonic per peer
 *
 * Nonces are pruned continuously (every 5 minutes) and on startup.
 *
 * Part of Phase 4 (secret sync infrastructure).
 */

import fs from 'node:fs';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import path from 'node:path';

// ── Constants (defaults) ─────────────────────────────────────────────

const NONCE_FILE = 'nonces.jsonl';
const DEFAULT_NONCE_MAX_AGE_MS = 60_000; // 60 seconds
const DEFAULT_TIMESTAMP_WINDOW_MS = 30_000; // 30-second window
const DEFAULT_PRUNE_INTERVAL_MS = 5 * 60_000; // 5 minutes

// ── Types ────────────────────────────────────────────────────────────

interface NonceEntry {
  nonce: string;
  timestamp: number;
}

interface SequenceState {
  [peerId: string]: number;
}

export interface NonceStoreConfig {
  /** Timestamp window for freshness validation (default: 30s). */
  timestampWindowMs?: number;
  /** Max age for nonce retention before pruning (default: 60s). */
  nonceMaxAgeMs?: number;
  /** Interval between automatic prune runs (default: 5 min). */
  pruneIntervalMs?: number;
  /** Test seams for the signed-refusal startup grace (anti-replay-sender-retry §2.4). */
  wallClock?: () => number;
  monoClock?: () => number;
  /** Test seam: replaces the durable append+fsync of a refused nonce. */
  writeDurably?: (filePath: string, line: string) => void;
  /**
   * Test seam: replaces the crash-safe whole-file replace used by prune(). Returns
   * `{ dirSynced: false }` when the rename landed but the directory entry may not be durable.
   */
  replaceDurably?: (filePath: string, content: string) => { dirSynced: boolean } | void;
  /** Test seam: fsync of the journal's directory; throws on failure. */
  syncDir?: (dir: string) => void;
}

/** A torn record that still holds its whole nonce string (salvaged on load and prune). */
const TORN_NONCE_RE = /"nonce":"([^"\\]{1,256})"/;

/** Why a request failed the anti-replay check. `lastSeen` is set only for `sequence`. */
export type NonceRefusal = { valid: false; reason: string; code: 'timestamp' | 'nonce' | 'sequence'; lastSeen?: number };

/** How long after start the receiver signs no sequence refusal: the timestamp
 *  window counted in both directions (anti-replay-sender-retry §2.4). */
export const SIGNED_REFUSAL_GRACE_MS = 60_000;

// ── NonceStore ───────────────────────────────────────────────────────

export class NonceStore {
  private stateDir: string;
  /** Known nonces with the wall time they were recorded (prune keeps in-window memory entries). */
  private nonces: Map<string, number> = new Map();
  private sequences: SequenceState = {};
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private initialized: boolean = false;
  private timestampWindowMs: number;
  private nonceMaxAgeMs: number;
  private pruneIntervalMs: number;
  private readonly wallClock: () => number;
  private readonly monoClock: () => number;
  private readonly writeDurablyImpl: (filePath: string, line: string) => void;
  private readonly replaceDurablyImpl: (filePath: string, content: string) => { dirSynced: boolean } | void;
  private readonly syncDirImpl: (dir: string) => void;
  /**
   * False after a compaction whose rename may not be durable yet (its directory fsync failed).
   * While false, no refused record counts as durable, so no refusal is signed, until a
   * directory fsync succeeds.
   */
  private renameDurable = true;
  private readonly startedWallMs: number;
  private readonly startedMonoMs: number;
  /** Newest nonce-entry wall time found on disk at load: the latest pre-restart record. */
  private newestPersistedAtLoad = 0;

  constructor(stateDir: string, config?: NonceStoreConfig) {
    this.stateDir = stateDir;
    this.timestampWindowMs = config?.timestampWindowMs ?? DEFAULT_TIMESTAMP_WINDOW_MS;
    // Retention must outlast a replay's whole validity: the window both ways, plus margin.
    this.nonceMaxAgeMs = Math.max(config?.nonceMaxAgeMs ?? DEFAULT_NONCE_MAX_AGE_MS, 2 * this.timestampWindowMs + 5_000);
    this.pruneIntervalMs = config?.pruneIntervalMs ?? DEFAULT_PRUNE_INTERVAL_MS;
    this.wallClock = config?.wallClock ?? Date.now;
    this.monoClock = config?.monoClock ?? (() => performance.now());
    this.writeDurablyImpl = config?.writeDurably ?? defaultWriteDurably;
    this.replaceDurablyImpl = config?.replaceDurably ?? defaultReplaceDurably;
    this.syncDirImpl = config?.syncDir ?? defaultSyncDir;
    this.startedWallMs = this.wallClock();
    this.startedMonoMs = this.monoClock();
  }

  /**
   * True while the receiver must not sign a sequence refusal (§2.4): during the
   * first 60 s of monotonic uptime, and until the wall clock is 60 s past the
   * newest pre-restart record (the newest nonce entry found at load, or the start
   * time). An accepted nonce lost in a fast host crash could otherwise earn a
   * signed refusal once ordinary traffic refills the high mark.
   */
  signingGraceActive(): boolean {
    this.initialize();
    if (this.monoClock() - this.startedMonoMs < SIGNED_REFUSAL_GRACE_MS) return true;
    const newestBefore = Math.max(this.newestPersistedAtLoad, this.startedWallMs);
    return this.wallClock() < newestBefore + SIGNED_REFUSAL_GRACE_MS;
  }

  /**
   * Record a refused nonce as used, flushed to disk before returning (§2.4), so a
   * held copy of the refused request is refused as `Nonce already seen` even
   * after a restart. Returns true only when the record is durably and parseably on
   * disk: written whole, fsynced, and not behind a compaction rename that may not be
   * durable yet. Otherwise it returns false and the caller sends the refusal unsigned.
   * The nonce is remembered in memory either way (refusing it again is always safe).
   */
  recordRefusedNonceDurably(nonce: string): boolean {
    const now = this.wallClock();
    try {
      this.initialize();
      // A leading newline is the record boundary: if an earlier append was torn part-way, its
      // fragment ends here and this record stays a whole line of its own (loaders skip blank lines).
      this.writeDurablyImpl(this.noncePath, '\n' + JSON.stringify({ nonce, timestamp: now }) + '\n');
    } catch {
      // @silent-fallback-ok: a failed write is reported to the caller as false, which then refuses unsigned (no retry is unlocked)
      this.nonces.set(nonce, now);
      return false;
    }
    this.nonces.set(nonce, now);
    if (!this.renameDurable) {
      try { this.syncDirImpl(this.stateDir); this.renameDurable = true; } catch { /* @silent-fallback-ok: still not durable, so the refusal stays unsigned */ }
    }
    return this.renameDurable;
  }

  /**
   * Initialize: load persisted nonces and prune old ones.
   * Must be called before use. Idempotent.
   */
  initialize(): void {
    if (this.initialized) return;

    fs.mkdirSync(this.stateDir, { recursive: true });
    // A symlinked journal would be replaced by a plain file at the first compaction, and
    // its target orphaned: refuse to start on one rather than move the journal silently.
    let created = false;
    try {
      if (fs.lstatSync(this.noncePath).isSymbolicLink()) throw new Error('nonce journal is a symbolic link; refusing to use it');
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
      fs.closeSync(fs.openSync(this.noncePath, 'a', 0o600));
      created = true;
    }
    if (created) {
      // The first record's directory entry must be durable too.
      try { this.syncDirImpl(this.stateDir); } catch { /* @silent-fallback-ok: the first durable record retries the directory sync */ this.renameDurable = false; }
    }
    this.sweepStaleCompactionTemps();
    this.loadFromDisk();
    this.prune();

    // Start continuous pruning. A failing prune never escapes the timer; the journal and
    // the in-memory set stay as they were and the next run tries again.
    this.pruneTimer = setInterval(() => {
      try { this.prune(); } catch { /* @silent-fallback-ok: prune failure keeps the journal and memory; retried next interval */ }
    }, this.pruneIntervalMs);
    if (this.pruneTimer.unref) this.pruneTimer.unref(); // Don't keep process alive

    this.initialized = true;
  }

  /**
   * Stop the prune timer. Call on shutdown.
   */
  destroy(): void {
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }

  /**
   * Validate a request's anti-replay fields.
   * Returns { valid: true } or { valid: false, reason }.
   *
   * @param timestamp - ISO string or epoch ms
   * @param nonce - Unique nonce for this request
   * @param sequence - Monotonic sequence number
   * @param peerId - The sending machine's ID
   */
  validate(
    timestamp: string | number,
    nonce: string,
    sequence: number,
    peerId: string,
  ): { valid: true } | NonceRefusal {
    const verdict = this.check(timestamp, nonce, sequence, peerId);
    if (!verdict.valid) return verdict;

    // All checks passed — record the nonce and sequence
    this.nonces.set(nonce, this.wallClock());
    this.sequences[peerId] = sequence;
    this.persistNonce(nonce);

    return { valid: true };
  }

  /**
   * The same checks as `validate`, writing nothing. Used where a refusal must
   * know the request is fresh and unseen without claiming its nonce (SEC-147: a
   * signed binding-mismatch rejection is issued only for a delivery that could
   * still have been admitted).
   */
  check(
    timestamp: string | number,
    nonce: string,
    sequence: number,
    peerId: string,
  ): { valid: true } | NonceRefusal {
    this.initialize();

    // 1. Timestamp window
    const ts = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp;
    const age = Math.abs(Date.now() - ts);
    if (age > this.timestampWindowMs) {
      return { valid: false, code: 'timestamp', reason: `Timestamp outside ${this.timestampWindowMs / 1000}s window (age: ${Math.round(age / 1000)}s)` };
    }

    // 2. Nonce uniqueness
    if (this.nonces.has(nonce)) {
      return { valid: false, code: 'nonce', reason: 'Nonce already seen (replay detected)' };
    }

    // 3. Sequence number (monotonic per peer)
    const lastSeq = this.sequences[peerId] ?? -1;
    if (sequence <= lastSeq) {
      return { valid: false, code: 'sequence', lastSeen: lastSeq, reason: `Sequence ${sequence} <= last seen ${lastSeq} from ${peerId}` };
    }

    return { valid: true };
  }

  /**
   * Get the next sequence number to use when sending to a peer.
   * Returns the last seen + 1, or 0 if never communicated.
   */
  getNextSequence(peerId: string): number {
    this.initialize();
    return (this.sequences[peerId] ?? -1) + 1;
  }

  /**
   * Get the current nonce count (for diagnostics).
   */
  get size(): number {
    return this.nonces.size;
  }

  /**
   * Prune expired nonces and compact the journal crash-safely: survivors go to a new
   * file that is fully written and fsynced, renamed over the journal, then the
   * directory is fsynced. Survivors are every in-window record on disk (a torn line
   * keeps its nonce when the whole nonce string was written) plus every in-window
   * nonce held only in memory, so compaction can never forget a nonce.
   *
   * - Before the rename, any failure throws and the old journal is untouched.
   * - After the rename, a failed directory fsync marks the rename as not yet durable,
   *   so no refusal is signed until a directory fsync succeeds.
   * - An unreadable journal (anything but "does not exist") throws: it is never
   *   treated as empty.
   *
   * It runs every 5 minutes on about a minute of nonces, so the syncs are small and bounded.
   */
  prune(): void {
    const now = this.wallClock();
    const cutoff = now - this.nonceMaxAgeMs;
    const filePath = this.noncePath;
    const content = readJournal(filePath);
    if (content === null) return; // no journal yet

    const survivors = new Map<string, number>();
    for (const line of content.split('\n')) {
      const entry = parseRecord(line, now);
      if (entry && entry.timestamp >= cutoff) survivors.set(entry.nonce, Math.max(survivors.get(entry.nonce) ?? 0, entry.timestamp));
    }
    for (const [nonce, ts] of this.nonces) {
      if (ts >= cutoff && !survivors.has(nonce)) survivors.set(nonce, ts);
    }
    const lines = [...survivors].map(([nonce, timestamp]) => JSON.stringify({ nonce, timestamp }));
    let result: { dirSynced: boolean } | void;
    try {
      result = this.replaceDurablyImpl(filePath, lines.join('\n') + (lines.length ? '\n' : ''));
    } catch {
      // @silent-fallback-ok: a failed compaction (before its rename) leaves the old journal whole and memory as it was; the next prune tries again
      return;
    }
    if (result && result.dirSynced === false) this.renameDurable = false;
    this.nonces = survivors;
  }

  // ── Private ──────────────────────────────────────────────────────

  private get noncePath(): string {
    return path.join(this.stateDir, NONCE_FILE);
  }

  private loadFromDisk(): void {
    // Only "does not exist" is empty; any other read failure throws, so the store fails
    // closed instead of forgetting every nonce from before the restart.
    const content = readJournal(this.noncePath);
    if (content === null) return;
    const now = this.wallClock();
    for (const line of content.split('\n')) {
      const entry = parseRecord(line, now);
      if (!entry) continue;
      this.nonces.set(entry.nonce, Math.max(this.nonces.get(entry.nonce) ?? 0, entry.timestamp));
      // A future-dated record (old clock skew) must not extend the signing grace without bound.
      const ts = Math.min(entry.timestamp, now);
      if (ts > this.newestPersistedAtLoad) this.newestPersistedAtLoad = ts;
    }
  }

  /** Remove compaction temp files left by a crash (`nonces.jsonl.<id>.compact.tmp`). */
  private sweepStaleCompactionTemps(): void {
    let names: string[] = [];
    try { names = fs.readdirSync(this.stateDir); } catch { return; } // @silent-fallback-ok: nothing to sweep
    for (const n of names) {
      if (!n.startsWith(`${NONCE_FILE}.`) || !n.endsWith('.compact.tmp')) continue;
      try { SafeFsExecutor.safeUnlinkSync(path.join(this.stateDir, n), { operation: 'NonceStore:sweep-stale-compaction-temp' }); } catch { /* @silent-fallback-ok: a leftover temp is harmless */ }
    }
  }

  private persistNonce(nonce: string): void {
    const entry: NonceEntry = { nonce, timestamp: this.wallClock() };
    // Leading newline: a record boundary after any torn earlier append (see recordRefusedNonceDurably).
    fs.appendFileSync(this.noncePath, '\n' + JSON.stringify(entry) + '\n');
  }
}

/** The journal's text, or null when it does not exist. Any other read failure throws. */
function readJournal(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
    throw error;
  }
}

/** One journal line as a record; a torn line keeps its nonce (stamped now) if the nonce string is whole. */
function parseRecord(line: string, now: number): NonceEntry | null {
  const t = line.trim();
  if (!t) return null;
  try {
    const e = JSON.parse(t) as Partial<NonceEntry>;
    if (e && typeof e.nonce === 'string' && e.nonce) return { nonce: e.nonce, timestamp: typeof e.timestamp === 'number' ? e.timestamp : now };
  } catch { /* @silent-fallback-ok: a torn or corrupt line is salvaged below or skipped */ }
  const m = TORN_NONCE_RE.exec(t);
  return m ? { nonce: m[1], timestamp: now } : null;
}

/** fsync a directory; throws on failure, except where the filesystem does not support it. */
function defaultSyncDir(dir: string): void {
  let dirFd: number | null = null;
  try {
    dirFd = fs.openSync(dir, 'r');
    fs.fsyncSync(dirFd);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (!code || !DIR_SYNC_UNSUPPORTED.has(code)) throw error;
    // @silent-fallback-ok: this filesystem does not support a directory fsync
  } finally {
    if (dirFd !== null) fs.closeSync(dirFd);
  }
}

/**
 * Write every byte of `text` to `fd`. fs.writeSync may write fewer bytes than asked; a short
 * write must never be synced and treated as complete, so this loops on the remainder and
 * throws if the disk accepts nothing.
 */
function writeAllSync(fd: number, text: string): void {
  const buf = Buffer.from(text, 'utf-8');
  let off = 0;
  while (off < buf.length) {
    const n = fs.writeSync(fd, buf, off, buf.length - off);
    if (!(n > 0)) throw Object.assign(new Error('nonce journal write made no progress'), { code: 'EIO' });
    off += n;
  }
}

/** Directory-fsync errors that mean "not supported here", not an I/O failure. */
const DIR_SYNC_UNSUPPORTED = new Set(['EINVAL', 'ENOTSUP', 'EOPNOTSUPP', 'EISDIR', 'EPERM', 'EBADF']);

/**
 * Write `content` to a uniquely named sibling temp file (every byte, then fsync), rename
 * it over `filePath`, then fsync the directory.
 *
 * - Before the rename, any failure throws, the old journal is untouched, and the temp file
 *   is removed.
 * - After the rename, the journal holds the compacted content. A real directory-fsync
 *   failure returns `{ dirSynced: false }`: a crash could still bring back the old journal,
 *   so the store signs no refusal until a later directory sync succeeds.
 */
function defaultReplaceDurably(filePath: string, content: string): { dirSynced: boolean } {
  const tmp = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2, 10)}.compact.tmp`;
  try {
    const fd = fs.openSync(tmp, 'wx', 0o600);
    try {
      writeAllSync(fd, content);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, filePath);
  } catch (error) {
    try { if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'NonceStore:failed-compaction-temp' }); } catch { /* @silent-fallback-ok: the original error is rethrown */ }
    throw error;
  }
  try {
    defaultSyncDir(path.dirname(filePath));
    return { dirSynced: true };
  } catch {
    // @silent-fallback-ok: reported as dirSynced false; the store then signs no refusal until a directory sync succeeds
    return { dirSynced: false };
  }
}

/** Append one line and flush it to disk (open, write every byte, fsync, close). */
function defaultWriteDurably(filePath: string, line: string): void {
  const fd = fs.openSync(filePath, 'a');
  let fsynced = false;
  try {
    writeAllSync(fd, line);
    fs.fsyncSync(fd);
    fsynced = true;
  } finally {
    try {
      fs.closeSync(fd);
    } catch (error) {
      // Once fsynced, the record is durable: a failing close must not make it count as lost.
      if (!fsynced) throw error;
    }
  }
}
