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
  /** Test seam: replaces the crash-safe whole-file replace used by prune(). */
  replaceDurably?: (filePath: string, content: string) => void;
}

/** Why a request failed the anti-replay check. `lastSeen` is set only for `sequence`. */
export type NonceRefusal = { valid: false; reason: string; code: 'timestamp' | 'nonce' | 'sequence'; lastSeen?: number };

/** How long after start the receiver signs no sequence refusal: the timestamp
 *  window counted in both directions (anti-replay-sender-retry §2.4). */
export const SIGNED_REFUSAL_GRACE_MS = 60_000;

// ── NonceStore ───────────────────────────────────────────────────────

export class NonceStore {
  private stateDir: string;
  private nonces: Set<string> = new Set();
  private sequences: SequenceState = {};
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private initialized: boolean = false;
  private timestampWindowMs: number;
  private nonceMaxAgeMs: number;
  private pruneIntervalMs: number;
  private readonly wallClock: () => number;
  private readonly monoClock: () => number;
  private readonly writeDurablyImpl: (filePath: string, line: string) => void;
  private readonly replaceDurablyImpl: (filePath: string, content: string) => void;
  private readonly startedWallMs: number;
  private readonly startedMonoMs: number;
  /** Newest nonce-entry wall time found on disk at load: the latest pre-restart record. */
  private newestPersistedAtLoad = 0;

  constructor(stateDir: string, config?: NonceStoreConfig) {
    this.stateDir = stateDir;
    this.timestampWindowMs = config?.timestampWindowMs ?? DEFAULT_TIMESTAMP_WINDOW_MS;
    this.nonceMaxAgeMs = config?.nonceMaxAgeMs ?? DEFAULT_NONCE_MAX_AGE_MS;
    this.pruneIntervalMs = config?.pruneIntervalMs ?? DEFAULT_PRUNE_INTERVAL_MS;
    this.wallClock = config?.wallClock ?? Date.now;
    this.monoClock = config?.monoClock ?? (() => performance.now());
    this.writeDurablyImpl = config?.writeDurably ?? defaultWriteDurably;
    this.replaceDurablyImpl = config?.replaceDurably ?? defaultReplaceDurably;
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
   * after a restart. Returns false (and records nothing new on disk) if the
   * durable write fails; the caller then sends the refusal unsigned.
   */
  recordRefusedNonceDurably(nonce: string): boolean {
    this.initialize();
    try {
      this.writeDurablyImpl(this.noncePath, JSON.stringify({ nonce, timestamp: this.wallClock() }) + '\n');
    } catch {
      // @silent-fallback-ok: a failed write is reported to the caller as false, which then refuses unsigned (no retry is unlocked)
      return false;
    }
    this.nonces.add(nonce);
    return true;
  }

  /**
   * Initialize: load persisted nonces and prune old ones.
   * Must be called before use. Idempotent.
   */
  initialize(): void {
    if (this.initialized) return;

    fs.mkdirSync(this.stateDir, { recursive: true });
    this.loadFromDisk();
    this.prune();

    // Start continuous pruning
    this.pruneTimer = setInterval(() => this.prune(), this.pruneIntervalMs);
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
    this.nonces.add(nonce);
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
   * Prune expired nonces from memory and compact the file, crash-safely: the
   * surviving entries go to a new file that is fsynced and then renamed over the
   * old one (and the directory fsynced). A crash or I/O failure at any step leaves
   * the old file whole, or, after the rename, at worst brings the old (larger) journal
   * back, so an unexpired nonce is never lost to a compaction. On a failure the
   * in-memory set is left as it was too. It runs every 5 minutes on a
   * file that holds about a minute of nonces, so the syncs are small and bounded.
   */
  prune(): void {
    const cutoff = Date.now() - this.nonceMaxAgeMs;
    const filePath = this.noncePath;

    if (!fs.existsSync(filePath)) return;

    const content = fs.readFileSync(filePath, 'utf-8').trim();
    if (!content) return;

    const lines = content.split('\n');
    const surviving: string[] = [];
    const survivingNonces = new Set<string>();

    for (const line of lines) {
      try {
        const entry: NonceEntry = JSON.parse(line);
        if (entry.timestamp >= cutoff) {
          surviving.push(line);
          survivingNonces.add(entry.nonce);
        }
      } catch {
        // Skip corrupt entries
      }
    }

    try {
      this.replaceDurablyImpl(filePath, surviving.join('\n') + (surviving.length ? '\n' : ''));
    } catch {
      // @silent-fallback-ok: a failed compaction keeps the in-memory set; before the rename the old journal is untouched, after it a failed directory sync can only bring back the old (larger) journal; the next prune tries again
      return;
    }
    this.nonces = survivingNonces;
  }

  // ── Private ──────────────────────────────────────────────────────

  private get noncePath(): string {
    return path.join(this.stateDir, NONCE_FILE);
  }

  private loadFromDisk(): void {
    const filePath = this.noncePath;
    if (!fs.existsSync(filePath)) return;

    const content = fs.readFileSync(filePath, 'utf-8').trim();
    if (!content) return;

    for (const line of content.split('\n')) {
      try {
        const entry: NonceEntry = JSON.parse(line);
        this.nonces.add(entry.nonce);
        if (typeof entry.timestamp === 'number' && entry.timestamp > this.newestPersistedAtLoad) this.newestPersistedAtLoad = entry.timestamp;
      } catch {
        // Skip corrupt entries
      }
    }
  }

  private persistNonce(nonce: string): void {
    const entry: NonceEntry = { nonce, timestamp: Date.now() };
    fs.appendFileSync(this.noncePath, JSON.stringify(entry) + '\n');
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
 * Write `content` to a sibling temp file (every byte, then fsync), rename it over `filePath`,
 * then fsync the directory.
 *
 * - Before the rename, any failure throws and the old journal is untouched; the temp file is
 *   removed.
 * - After the rename, the journal holds the compacted content. If the directory fsync then
 *   fails with a real I/O error, it is rethrown: the rename may not be durable yet, so a crash
 *   could bring back the OLD journal, a superset of the new one, and nothing is lost. The
 *   caller keeps its in-memory set. Only a "not supported" directory fsync is ignored.
 */
function defaultReplaceDurably(filePath: string, content: string): void {
  const tmp = `${filePath}.${process.pid}.compact.tmp`;
  try {
    const fd = fs.openSync(tmp, 'w', 0o600);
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
  let dirFd: number | null = null;
  try {
    dirFd = fs.openSync(path.dirname(filePath), 'r');
    fs.fsyncSync(dirFd);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (!code || !DIR_SYNC_UNSUPPORTED.has(code)) throw error;
    // @silent-fallback-ok: this filesystem does not support a directory fsync; the rename itself replaced the file whole
  } finally {
    if (dirFd !== null) fs.closeSync(dirFd);
  }
}

/** Append one line and flush it to disk (open, write every byte, fsync, close). */
function defaultWriteDurably(filePath: string, line: string): void {
  const fd = fs.openSync(filePath, 'a');
  try {
    writeAllSync(fd, line);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}
