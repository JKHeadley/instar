/**
 * ResumeQueue — the durable, ordered queue of mid-work reaped sessions
 * awaiting revival (reap-notify spec R2.2/R2.3, parts of R2.9/R2.10).
 *
 * One queue per machine, JSON-file backed (`state/resume-queue.json`),
 * in-memory authoritative with SYNCHRONOUS persist on every mutation using
 * the crash-durable discipline: write temp → fsync temp → rename → fsync
 * parent dir. A crash loses at most the latest mutation, which boot
 * reconciliation absorbs (a lost enqueue is re-created from the reap-log; a
 * lost transition replays as a failed attempt).
 *
 * Single-writer is ENFORCED, not assumed: a lockfile
 * (`state/resume-queue.lock`, pid + hostname + optional hardware `hostKey` +
 * per-acquire `token` + heartbeat mtime) is taken at start, published
 * atomically (temp file + link(), never seen empty). "Same machine" is decided
 * by the hardware key where both sides carry one (a DHCP rename keeps it; a
 * file copy cannot carry it), otherwise by hostname as before (spec
 * reaper-open-work-revival-cmt2813 D2). Stale-lock recovery is automatic on
 * the same machine (dead pid or old heartbeat ⇒ reclaim + log); a LIVE other
 * process disables the queue. A lock from another machine is probed and
 * reclaimed only under the fleet gate on storage measured local.
 *
 * A disabled queue is not disabled for the life of the process any more (D3):
 * the drainer's tick retries the lock (one cheap stat per tick, a full attempt
 * per new lock signature or per backoff expiry, capped at 15 minutes), and the
 * first successful acquire runs the full start path. While disabled the queue
 * never writes its state file (`persist()` refuses without the lock and a
 * completed load).
 *
 * Eligibility (R2.2) is stricter than midWork: terminal + autonomous +
 * (≥1 strong signal, OR topic-bound with ≥2 distinct weak signals); jobs
 * must opt in (`resumeOnReap:true`, default false); sessions with neither a
 * topic binding nor a jobSlug are excluded at enqueue; operator kills
 * excluded by default; watchdog stuck-kills and topic-moved closeouts never
 * queue. The resurrection LEDGER (keyed on stable identity
 * `topicId ?? jobSlug ?? tmuxSession`, tombstones surviving dequeue, 24h
 * reset window) caps kill-resume-kill loops at `maxResurrections`.
 *
 * Dry-run posture (the fleet's shipped default): entries ARE durably
 * enqueued (observable in `GET /sessions/resume-queue` — the soak needs real
 * midWork entries), but the drainer never spawns (it audits `would-resume`)
 * and nothing user-facing claims a queued resume. Deliberate interpretation
 * of "observe-only", recorded in the side-effects review.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { withSyncOp } from '../core/InFlightSyncOpMarker.js';
import { recordedHolderIsLive } from '../core/processIdentity.js';
import { START_TIME_SKEW_MS } from '../core/hostTestRunnerSemaphore.js';
import { evidenceEligible, clampWorkEvidence, isAutoResumableEmergencyPauseReason } from '../core/WorkEvidence.js';
import { mergeDefaults } from '../core/mergeDefaults.js';

export type ResumePriorityClass = 'interactive' | 'job' | 'other';

export type ResumeEntryStatus =
  | 'queued'
  | 'starting'
  | 'respawned'
  | 'failed'
  | 'cancelled'
  | `invalidated:${string}`
  | `gave-up:${string}`;

export interface ResumeQueueEntry {
  id: string;
  queuedAt: string;
  /** TTL re-anchor on an operator requeue (R2.10); TTL keys on max(queuedAt, requeuedAt). */
  requeuedAt?: string;
  /** Stable identity: topicId ?? jobSlug ?? tmuxSession (R2.3). */
  stableKey: string;
  sessionName: string;
  tmuxSession: string;
  topicId?: number;
  /** Threadline conversation recovered after an unbound warm worker is reaped. */
  threadId?: string;
  /** Canonical inbound message whose processing must be retried. */
  threadlineMessageId?: string;
  /** Conversation-resume UUID snapshot at enqueue time (R2.6 revalidates). */
  resumeUuid?: string;
  jobSlug?: string;
  cwd: string;
  worktreePath?: string;
  priorityClass: ResumePriorityClass;
  reason: string;
  workEvidence: string[];
  attempts: number;
  status: ResumeEntryStatus;
  lastAttemptAt?: string;
  /** Backoff hold between attempts (R2.9). */
  nextAttemptAt?: string;
  /** Milliseconds of operator-pause time excluded from this entry's TTL clock. */
  frozenMs?: number;
  /** TTL expiry under sustained pressure carries this marker (R2.9). */
  pressureStarved?: boolean;
}

/** Tombstone ledger row — survives dequeue (R2.9 resurrection cap). */
export interface ResurrectionTombstone {
  stableKey: string;
  resurrections: number;
  windowStartAt: string;
  lastResumeAt?: string;
}

/**
 * FD1 — Is the resume-queue state dir on a HOST-LOCAL filesystem (not a network/
 * shared mount)? FAIL-CLOSED: anything we cannot positively confirm as local
 * returns false, so a genuine shared volume is NEVER auto-healed (the two-hosts-
 * one-volume corruption the host-lock invariant protects against). Portable
 * device-column classification via `df -P` (field 1 of the data row):
 *   - `/dev/...`           → local disk          → true
 *   - `host:/path` (NFS) / `//host/share` (SMB)  → network             → false
 *   - df failure / timeout / unparseable / unknown source → false (fail-closed)
 * Checked ONCE at lock-acquisition. Exported for the unit truth-table + canary.
 */
export function isStateDirHostLocalDefault(stateDir: string): boolean {
  return probeStateDirHostLocalSync(stateDir) === true;
}

/** Parse `df -P` output: true/false from the device column, null when unparseable. */
function parseDfOutput(out: string): boolean | null {
  const lines = out.trim().split('\n');
  if (lines.length < 2) return null; // unparseable → unknown
  const source = lines[1]?.trim().split(/\s+/)[0] ?? '';
  return classifyDfSourceLocal(source);
}

/**
 * Boot-time (synchronous) `df` probe. `true` local, `false` measured not
 * local, `null` unknown (df failed, timed out or printed nothing usable).
 * Boot only: the retry path never reaches this (D3 "fsLocal").
 */
export function probeStateDirHostLocalSync(stateDir: string): boolean | null {
  let out: string;
  try {
    out = withSyncOp(() => execFileSync('df', ['-P', stateDir], { timeout: 3000, encoding: 'utf-8', killSignal: 'SIGKILL' }), 'resume-queue:df');
  } catch {
    // @silent-fallback-ok — df unavailable/failed ⇒ cannot confirm local ⇒
    // unknown; every caller treats unknown as NOT confirmed (fail-closed).
    return null;
  }
  return parseDfOutput(out);
}

/**
 * Retry-path (asynchronous) `df` probe, so the drainer's tick never blocks the
 * event loop (D3). Same answers as the sync probe; a timeout is `null`.
 */
export function probeStateDirHostLocalAsync(stateDir: string): Promise<boolean | null> {
  return new Promise((resolve) => {
    try {
      execFile('df', ['-P', stateDir], { timeout: 3000, encoding: 'utf-8', killSignal: 'SIGKILL' }, (err, stdout) => {
        if (err) { resolve(null); return; }
        resolve(parseDfOutput(String(stdout ?? '')));
      });
    } catch {
      // @silent-fallback-ok — a spawn failure is "could not confirm local" (unknown), never local
      resolve(null);
    }
  });
}

/**
 * Pure FD1 classifier over the `df -P` device-source column. Exported for the
 * unit truth-table + drift canary. FAIL-CLOSED: only a positively-recognized
 * local block device is local; network signatures and anything unrecognized
 * (map/tmpfs/empty) are NOT local.
 */
export function classifyDfSourceLocal(source: string): boolean {
  if (!source) return false;
  // Network/shared mount signatures → NOT local.
  if (source.startsWith('//')) return false; // SMB/CIFS //host/share
  if (/^[^/][^:]*:/.test(source)) return false; // NFS host:/path (a colon before any slash)
  // Positively-local: a real block device.
  if (source.startsWith('/dev/')) return true;
  // map (devfs/autofs), tmpfs, anything else we don't recognize → fail-closed.
  return false;
}

export interface ResumeQueueConfig {
  enabled: boolean;
  dryRun: boolean;
  /**
   * FD5 — auto-heal a stale FOREIGN-host lock when it is provably a single-host
   * RENAME (local FS + dead pid + stale heartbeat), instead of disabling the
   * queue. Fleet code-default FALSE (touches a durable-state-corruption
   * invariant — never "cheap"); the dev-agent gate flips it true at the
   * consumption site, dryRun-first. When false → today's disable-on-mismatch.
   */
  autoHealStaleHostLock: boolean;
  maxAttempts: number;
  maxResurrections: number;
  entryTtlHours: number;
  maxQueueSize: number;
  includeOperatorKills: boolean;
}

export const DEFAULT_RESUME_QUEUE_CONFIG: ResumeQueueConfig = {
  enabled: true,
  dryRun: true, // code default — the fleet ships observe-only (decision 2)
  autoHealStaleHostLock: false, // FD5 — fleet code-default OFF; dev-agent gate flips true
  maxAttempts: 3,
  maxResurrections: 2,
  entryTtlHours: 24,
  maxQueueSize: 50,
  includeOperatorKills: false,
};

const RESURRECTION_WINDOW_MS = 24 * 3600_000;
const REASON_CAP = 500;

interface PersistedState {
  version: 1;
  paused: boolean;
  pausedAt?: string;
  pauseReason?: string;
  entries: ResumeQueueEntry[];
  tombstones: ResurrectionTombstone[];
}

export interface EnqueueDecision {
  enqueued: boolean;
  /** Why not (audit vocabulary). */
  why?: string;
  entry?: ResumeQueueEntry;
}

export interface ResumeCandidateInput {
  sessionName: string;
  tmuxSession: string;
  topicId?: number | null;
  threadId?: string;
  threadlineMessageId?: string;
  jobSlug?: string;
  jobResumeOptIn?: boolean;
  resumeUuid?: string | null;
  cwd: string;
  worktreePath?: string;
  reason: string;
  disposition: 'terminal' | 'recovery-bounce';
  origin: 'operator' | 'autonomous';
  workEvidence: string[];
  /**
   * Age-limit kill only: the session was seen working after it passed its age
   * limit. It lived and worked a full lifetime since any earlier resume, so this
   * re-reap is not a kill-resume-kill loop: the resurrection ledger restarts
   * instead of counting it (2026-09-30 18:14Z, topic 52075: a coordinator that
   * worked five hours after its last revival was refused by the cap).
   */
  seenWorkingPastAgeLimit?: boolean;
  /** The reap's own midWork verdict; recorded on the disabled-queue `enqueue-skipped` trace (D3). */
  midWork?: boolean;
}

export interface ResumeQueueDeps {
  /** `.instar` state dir — files live under `<stateDir>/state/`. */
  stateDir: string;
  /** Decision-transition audit sink (logs/resume-queue.jsonl). */
  audit?: (event: Record<string, unknown>) => void;
  /** Aggregated attention surface (ONE rolling item — the caller dedupes). */
  raiseAggregated?: (kind: string, detail: string) => void;
  now?: () => number;
  hostname?: () => string;
  /** pid liveness probe (tests override). */
  pidAlive?: (pid: number) => boolean;
  /** FD1 host-local FS probe, boot only (tests override; default the sync `df` probe). */
  isStateDirHostLocal?: (stateDir: string) => boolean | null;
  /**
   * D3: the asynchronous single-flight `df` the retry path uses (tests
   * override). Default `probeStateDirHostLocalAsync`; when only the sync
   * `isStateDirHostLocal` is injected, that one is wrapped.
   */
  isStateDirHostLocalAsync?: (stateDir: string) => Promise<boolean | null>;
  /** Device id (`st_dev`) of the state directory; the fsLocal cache is kept per device (tests override). */
  statDev?: (dir: string) => number;
  /**
   * D2: this machine's hardware key (HMAC of IOPlatformUUID), read ONCE per
   * process at boot by `readHostKey()` and injected. Absent on Linux, Windows,
   * macOS virtual machines and every read failure: the lock then keeps
   * today's hostname rules exactly.
   */
  hostKey?: string;
  /** D2: this process's own start time (epoch ms), read once at boot; written as `procStart`. */
  procStart?: number | null;
  /**
   * D2: start time of a live pid, used ONLY at boot for a key-matched lock to
   * recognise a reused pid. Never called by a runtime retry (no child process
   * after boot). Absent ⇒ every live pid counts as alive (today's rule).
   */
  processStartOf?: (pid: number) => number | null;
  /** `INSTAR_ALLOW_SECOND_INSTANCE` is set (tests override; default reads the env). */
  allowSecondInstance?: () => boolean;
  /** One `internalOnly` degradation per episode, with a running count (the caller routes it). */
  reportDegradation?: (event: { feature: string; reason: string; count: number }) => void;
  /** D3 backoff base: one drainer tick (default 60 s). */
  retryTickMs?: number;
}

/**
 * The queue's stable identity for a topic-bound entry (`topic:<id>`). Exported
 * pure so every producer of a topic-keyed string (the yield-safety commitment
 * key, spec reaper-open-work-revival-cmt2813 D1.2) builds it from ONE place
 * instead of a hand-built literal. The private `stableKeyFor` delegates here.
 */
export function topicStableKey(topicId: number): string {
  return `topic:${topicId}`;
}

/**
 * The persisted pause reason every pre-CMT-2813 owner emergency stop wrote.
 * Nothing writes it any more (D1.1); a loaded pause carrying it is a stranded
 * leftover and is lifted at acquire (D1.7).
 */
export const LEGACY_EMERGENCY_PAUSE_REASON = 'message-sentinel emergency stop';

/**
 * `cancelByTopic` result (D1.5). `cancelled` counts only transitions that were
 * durably written; `refused` counts matching entries whose cancellation could
 * not be written (left as they were); `unavailable` means the queue could not
 * act on its entries at all (disabled / not holding the lock). The two sentinel
 * stop paths treat `refused > 0 || unavailable` as custody unknown.
 */
export interface CancelByTopicResult {
  cancelled: number;
  refused: number;
  unavailable: boolean;
}

/** Pure eligibility classifier (R2.2) — exported for tests. */
export function classifyEligibility(
  input: ResumeCandidateInput,
  cfg: Pick<ResumeQueueConfig, 'includeOperatorKills'>,
): { eligible: boolean; why?: string } {
  if (input.disposition !== 'terminal') return { eligible: false, why: 'not-terminal' };
  if (input.origin === 'operator' && !cfg.includeOperatorKills) {
    return { eligible: false, why: 'operator-kill' };
  }
  // A stuck session is not interrupted work; resuming recreates the wedge —
  // watchdog escalation owns that recovery (R2.1).
  if (input.reason === 'watchdog-stuck') return { eligible: false, why: 'watchdog-kill' };
  // Post-transfer closeouts: the conversation continues on the owning machine.
  if (input.reason.startsWith('topic moved')) return { eligible: false, why: 'topic-moved' };
  const topicBound = input.topicId != null;
  const threadBound = !!input.threadId && !!input.threadlineMessageId;
  if (!topicBound && !input.jobSlug && !threadBound) return { eligible: false, why: 'no-resume-path' };
  if (!topicBound && input.jobSlug && !input.jobResumeOptIn) {
    return { eligible: false, why: 'job-not-opted-in' };
  }
  if (!evidenceEligible(input.workEvidence, topicBound)) {
    return { eligible: false, why: 'insufficient-evidence' };
  }
  return { eligible: true };
}


// ── Writes, lock records and bounded readers (spec reaper-open-work-revival-cmt2813 D2/D3) ──

/**
 * `persist()` outcome (D2 "Writes"). Only `written` counts as done.
 * `refused`: this process does not hold the lock with a completed load.
 * `io-failed`: the write itself failed (EACCES, EIO, ENOSPC, …).
 */
export type PersistResult = 'written' | 'refused' | 'io-failed';
/** `transition()` outcome: the persist result, or `not-found`. */
export type TransitionResult = PersistResult | 'not-found';
/**
 * `pause()` outcome. `not-applied`: the queue does not hold its lock, so
 * nothing was written and no pause is pending (D3). `memory-only`: the pause
 * holds in memory but its write failed; a restart before the retry loses it.
 */
export type PauseOutcome = 'written' | 'memory-only' | 'not-applied' | 'unchanged';
/** `unpause()` outcome. */
export type UnpauseOutcome = PersistResult | 'not-paused' | 'not-applied';

const LOCK_READ_CAP = 4096;
/** State-file cap for the side-effect-free reads (GET while disabled, Chief of Staff check). */
export const STATE_READ_CAP = 5 * 1024 * 1024;
const HEARTBEAT_STALE_MS = 5 * 60_000;
/** A signature-triggered takeover of a PRESENT record runs at most once per 5 minutes (D3). */
const PRESENT_TAKEOVER_FLOOR_MS = 5 * 60_000;
const BACKOFF_CAP_MS = 15 * 60_000;
const DISK_SNAPSHOT_TTL_MS = 10_000;
const TEMP_NAME_ATTEMPTS = 3;
const AUDIT_FIELD_CAP = 255;
const CANCEL_INCOMPLETE_MAX_KEYS = 256;
/** Where the conditional guidance for a disabled queue lives; named in audit rows only, never in `disabledReason`. */
export const RESUME_QUEUE_AWARENESS_ENTRY = 'src/data/awareness/resume-queue-topic-stop.md';
const O_NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;
const O_NONBLOCK = fs.constants.O_NONBLOCK ?? 0;

/**
 * `disabledReason` texts, in plain words, split by class (D3 "disabledReason").
 * None carries a hostname, path, file name or awareness reference, and none
 * tells anyone to delete a file.
 */
export const DISABLED_REASON_TEXT = {
  // Healable by retry.
  retrying: 'Revival queue disabled for now: it cannot take its lock yet and is retrying by itself.',
  retryingDiskUnconfirmed: 'Revival queue disabled for now: it could not confirm the disk is local; still retrying.',
  partialLock: 'Revival queue disabled for now: its lock looks part-way written, so it is left alone and checked again shortly.',
  lostRace: 'Revival queue disabled for now: another process took the lock first; it is retrying by itself.',
  lockError: 'Revival queue disabled for now: taking its lock failed; it is retrying by itself.',
  stateUnreadable: 'Revival queue disabled for now: it holds its lock but could not read its saved list. The saved list is left unchanged and it keeps retrying.',
  stateUnparseable: 'Revival queue disabled for now: it holds its lock but its saved list is not in a form it understands. The saved list is left unchanged and it keeps retrying.',
  // Restart only.
  restartOnly: 'Revival queue disabled: another record holds its lock, and this server cannot take the lock back while it runs. A restart of this server applies the usual startup checks, which take back a lock from this machine whose process has ended or stopped checking in, and a lock from another machine only where the stale-lock heal is allowed.',
  notLocalRestart: 'Revival queue disabled: its lock is on a disk that does not read as local, so it is not retried while this server runs; a restart of this server brings it back.',
  // Not healable by retry.
  notHealable: 'Revival queue disabled: its lock was written on another machine, and this queue will not recover by itself.',
  notLocal: 'Revival queue disabled: its lock is on a disk that does not read as local. It will not recover by itself, and neither a retry nor a restart brings it back.',
  wouldAutoheal: 'Revival queue disabled (dry run): it would take back a stale lock left by this machine under an earlier name, but dry run leaves the lock in place, so it will not recover by itself.',
  // Another record is present.
  liveLocalHolder: 'Revival queue disabled: a lock from this machine is held by a process that is still running. This queue cannot confirm whether that process is serving it.',
  liveForeignHolder: 'Revival queue disabled: a lock from another machine is present and its process is not checked from here. This queue cannot confirm whether that process is serving it.',
} as const;

/** The lock file's record. `hostKey`, `acquiredAt`, `token` and `procStart` are optional; older builds ignore them. */
export interface ResumeQueueLockRecord {
  pid?: number;
  hostname?: string;
  hostKey?: string;
  acquiredAt?: string;
  token?: string;
  procStart?: number;
}

/**
 * Parse a lock record. `null` (unparseable) for anything that is not a plain
 * object, a pid that is not a positive safe integer, or a `hostname`,
 * `hostKey`, `token` or `acquiredAt` of the wrong type or over its length
 * limit (255 / 64 / 32 / 40).
 */
export function parseResumeQueueLock(raw: string): ResumeQueueLockRecord | null {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    // @silent-fallback-ok — unparseable is a classified lock state (null), handled by the caller's stale rule
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const rec: ResumeQueueLockRecord = {};
  if (o.pid !== undefined) {
    if (typeof o.pid !== 'number' || !Number.isSafeInteger(o.pid) || o.pid <= 0) return null;
    rec.pid = o.pid;
  }
  const limits: Array<[keyof ResumeQueueLockRecord, number]> = [['hostname', 255], ['hostKey', 64], ['token', 32], ['acquiredAt', 40]];
  for (const [k, max] of limits) {
    const val = o[k];
    if (val === undefined) continue;
    if (typeof val !== 'string' || val.length > max) return null;
    (rec as Record<string, unknown>)[k] = val;
  }
  if (typeof o.procStart === 'number') rec.procStart = o.procStart;
  return rec;
}

type BoundedRead =
  | { kind: 'missing' }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'oversized'; ino: number; mtimeMs: number; size: number }
  | { kind: 'ok'; raw: string; ino: number; mtimeMs: number; size: number };

/**
 * One bounded, type-checked read: `lstat` (only ENOENT is "missing"), a
 * regular file only, opened with `O_NOFOLLOW | O_NONBLOCK`, `fstat` of the
 * descriptor must report a regular file, and at most `cap + 1` bytes read. A
 * FIFO, symlink or other type is `unavailable` and is never opened.
 */
function readFileBounded(p: string, cap: number): BoundedRead {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(p);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code ?? 'error';
    return code === 'ENOENT' ? { kind: 'missing' } : { kind: 'unavailable', reason: code };
  }
  if (!st.isFile()) return { kind: 'unavailable', reason: 'not-regular' };
  let fd: number;
  try {
    fd = fs.openSync(p, fs.constants.O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code ?? 'error';
    return code === 'ENOENT' ? { kind: 'missing' } : { kind: 'unavailable', reason: code };
  }
  try {
    const fst = fs.fstatSync(fd);
    if (!fst.isFile()) return { kind: 'unavailable', reason: 'not-regular' };
    if (fst.size > cap) return { kind: 'oversized', ino: fst.ino, mtimeMs: fst.mtimeMs, size: fst.size };
    const want = Math.min(cap, fst.size) + 1;
    const buf = Buffer.alloc(want);
    let total = 0;
    while (total < want) {
      const n = fs.readSync(fd, buf, total, want - total, null);
      if (n <= 0) break;
      total += n;
    }
    if (total > cap) return { kind: 'oversized', ino: fst.ino, mtimeMs: fst.mtimeMs, size: total };
    return { kind: 'ok', raw: buf.subarray(0, total).toString('utf-8'), ino: fst.ino, mtimeMs: fst.mtimeMs, size: total };
  } catch (err) {
    return { kind: 'unavailable', reason: (err as NodeJS.ErrnoException)?.code ?? 'read-error' };
  } finally {
    try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — closing a read-only descriptor */ }
  }
}

type LockRead =
  | { kind: 'absent' }
  | { kind: 'unknown'; reason: string }
  | { kind: 'present'; rec: ResumeQueueLockRecord | null; ino: number; mtimeMs: number };

/** The lock through the bounded reader (4 KB cap). Oversized or unparseable ⇒ `rec: null`. */
function readLockBounded(lockPath: string): LockRead {
  const r = readFileBounded(lockPath, LOCK_READ_CAP);
  if (r.kind === 'missing') return { kind: 'absent' };
  if (r.kind === 'unavailable') return { kind: 'unknown', reason: r.reason };
  if (r.kind === 'oversized') return { kind: 'present', rec: null, ino: r.ino, mtimeMs: r.mtimeMs };
  return { kind: 'present', rec: parseResumeQueueLock(r.raw), ino: r.ino, mtimeMs: r.mtimeMs };
}

export type DecodedResumeQueueState =
  | { ok: true; state: PersistedState; invalidEntries: unknown[] }
  | { ok: false; reason: 'parse' | 'shape' };

/**
 * The ONE decoder `load()`, GET and the Chief of Staff check share (D3). The
 * file-level rule is today's (`version` 1 and `entries` an array). An
 * individual entry that is not an object or has no string `status` is kept
 * aside untouched (written back as it was), never drained, and makes the
 * Chief of Staff check hold every topic.
 */
export function decodeResumeQueueState(raw: string): DecodedResumeQueueState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // @silent-fallback-ok — a parse failure is a classified outcome every caller handles
    return { ok: false, reason: 'parse' };
  }
  const p = parsed as Partial<PersistedState> | null;
  if (!p || typeof p !== 'object' || p.version !== 1 || !Array.isArray(p.entries)) return { ok: false, reason: 'shape' };
  const entries: ResumeQueueEntry[] = [];
  const invalidEntries: unknown[] = [];
  for (const e of p.entries as unknown[]) {
    if (e && typeof e === 'object' && !Array.isArray(e) && typeof (e as { status?: unknown }).status === 'string') {
      entries.push(e as ResumeQueueEntry);
    } else {
      invalidEntries.push(e);
    }
  }
  return {
    ok: true,
    state: {
      version: 1,
      paused: !!p.paused,
      pausedAt: p.pausedAt,
      pauseReason: p.pauseReason,
      entries,
      tombstones: Array.isArray(p.tombstones) ? p.tombstones : [],
    },
    invalidEntries,
  };
}

/** A pause reason as GET reports it while disabled: the known set, or `other`. */
export function mapOnDiskPauseReason(reason: string | undefined): 'message-sentinel emergency stop' | 'autonomous stop-all' | 'other' | null {
  if (reason === undefined) return null;
  if (reason === LEGACY_EMERGENCY_PAUSE_REASON) return 'message-sentinel emergency stop';
  if (reason === 'autonomous stop-all') return 'autonomous stop-all';
  return 'other';
}

/** Strip control characters and cap at 255 (audit rows only). */
function auditField(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, AUDIT_FIELD_CAP);
}

/** D3 retry backoff: one tick, doubling, capped at 15 minutes. Nothing shortens it. */
/** Exported for the self-action convergence registry (src/testing/selfActionRegistry.ts). */
export class RetryBackoff {
  private attempts = 0;
  private nextAt = 0;
  constructor(private readonly baseMs: number) {}
  armed(): boolean { return this.attempts > 0; }
  due(now: number): boolean { return this.attempts > 0 && now >= this.nextAt; }
  fail(now: number): number {
    this.attempts += 1;
    const d = Math.min(BACKOFF_CAP_MS, this.baseMs * 2 ** Math.min(this.attempts - 1, 20));
    this.nextAt = now + d;
    return d;
  }
  armIfIdle(now: number): void { if (!this.armed()) this.fail(now); }
  reset(): void { this.attempts = 0; this.nextAt = 0; }
}

/** What the side-effect-free disk read saw (GET while disabled, Chief of Staff check). */
export type OnDiskView =
  | { kind: 'missing' }
  | { kind: 'unreadable'; reason: 'unavailable' | 'oversized' | 'parse' | 'shape' }
  | { kind: 'ok'; state: PersistedState; invalidCount: number };

interface PendingFollowUp {
  attemptId: string;
  status: ResumeEntryStatus;
  extra?: Partial<ResumeQueueEntry>;
}

export class ResumeQueue {
  private readonly deps: ResumeQueueDeps;
  private readonly cfg: ResumeQueueConfig;
  private readonly now: () => number;
  private readonly statePath: string;
  private readonly lockPath: string;
  private state: PersistedState = { version: 1, paused: false, entries: [], tombstones: [] };
  /** Entries kept on disk untouched because they are not objects or carry no string status (D3). */
  private invalidEntries: unknown[] = [];
  private seq = 0;
  /** Non-null ⇒ the queue is disabled (lock not held, or held without a completed load). */
  private disabledReason: string | null = null;
  private lockHeld = false;
  /** The `token` this process wrote at its acquire (D2); `stop()` deletes only a lock carrying it. */
  private lockToken: string | null = null;
  /** A successful `load()` in the current hold (D2 "Writes"). */
  private stateLoaded = false;
  /** Initialization completed (acquire + load + lift attempt + starting-entry fix). Once true, for life. */
  private initialized = false;
  private readonly initListeners: Array<() => void> = [];
  /** D1.7 — a loaded legacy emergency pause whose lift has not been durably written yet. */
  private legacyLiftPendingFlag = false;
  /** D1.5 — `cancel-by-topic-incomplete` dedupe (one row per topic and outcome per episode). */
  private readonly cancelIncomplete = new Map<string, number>();
  private cancelIncompleteOverflowed = false;
  // ── D3 retry state ──
  private readonly acquireBackoff: RetryBackoff;
  private readonly writeBackoff: RetryBackoff;
  /** The last lock signature seen by the per-tick check (a single value). */
  private lastSignature: string | null = null;
  private lastPresentTakeoverAt = Number.NEGATIVE_INFINITY;
  /** fsLocal: only a SUCCESS is cached, for the `st_dev` it was measured on. */
  private fsLocalDev: number | null = null;
  /** Last measurement said "not local" for this `st_dev` (never a cached success). */
  private fsNonLocalDev: number | null = null;
  private dfInFlight = false;
  /** An async `df` just reported local: the next tick may make one immediate attempt. */
  private dfLocalArrived = false;
  /** Dedupe key for retry audits: only a changed refusal reason or holder is audited. */
  private lastLockAuditKey: string | null = null;
  // ── D2 write state ──
  private persistFailingFlag = false;
  /** Memory holds a change the disk does not (an in-place mutation whose write failed). */
  private memoryAheadOfDisk = false;
  private readonly pendingFollowUps = new Map<string, PendingFollowUp>();
  /** `starting` entries whose settle at load failed to write: id → attempt id (D3 step 3). */
  private readonly unsettled = new Map<string, string>();
  private readonly attemptIds = new Map<string, string>();
  private attemptSeq = 0;
  private readonly degradationCounts = new Map<string, number>();
  // ── D3 reads while disabled ──
  private refusedWhileDisabled = 0;
  private diskSnapshotCache: { at: number; view: OnDiskView } | null = null;
  private chiefOfStaffHoldReason: 'state-unreadable' | 'state-oversized' | null = null;

  constructor(deps: ResumeQueueDeps, cfg?: Partial<ResumeQueueConfig>) {
    this.deps = deps;
    this.cfg = mergeDefaults(DEFAULT_RESUME_QUEUE_CONFIG, (cfg ?? {}));
    this.now = deps.now ?? (() => Date.now());
    const stateRoot = path.join(deps.stateDir, 'state');
    this.statePath = path.join(stateRoot, 'resume-queue.json');
    this.lockPath = path.join(stateRoot, 'resume-queue.lock');
    const tick = deps.retryTickMs ?? 60_000;
    this.acquireBackoff = new RetryBackoff(tick);
    this.writeBackoff = new RetryBackoff(tick);
  }

  config(): ResumeQueueConfig {
    return { ...this.cfg };
  }

  isDisabled(): string | null {
    return this.disabledReason;
  }

  /** True once this process completed initialization (acquire + load). Never reverts. */
  isInitialized(): boolean {
    return this.initialized;
  }

  /** Called once, when a RUNTIME retry completes initialization (D3: build the rest of the queue block). */
  onInitialized(cb: () => void): void {
    this.initListeners.push(cb);
  }

  isPaused(): boolean {
    return this.state.paused;
  }

  isDryRun(): boolean {
    return this.cfg.dryRun;
  }

  /** GET `persistFailing`: the last write failed and is retried on the backoff (D2). */
  persistFailing(): boolean {
    return this.persistFailingFlag;
  }

  /**
   * Acquire the single-writer lock + run the start path (load, legacy-pause
   * lift, starting-entry fix). Returns false (queue disabled, reason in
   * `isDisabled()`) when the lock cannot be taken or the state cannot be
   * loaded — never throws for those. A false start is retried by the drainer's
   * tick (`retryInitialize`).
   */
  start(): boolean {
    if (!this.acquireLock({ runtime: false, quiet: false })) {
      this.acquireBackoff.armIfIdle(this.now());
      // D3: seed the fsLocal cache with the boot `df` (once, synchronously, at
      // boot only), so a released lock is re-acquired on the next tick without
      // a runtime `df`. Only a success is cached.
      if (this.fsLocalState() === 'unknown') this.bootFsLocal();
      return false;
    }
    if (!this.runStartPath('boot')) {
      this.acquireBackoff.armIfIdle(this.now());
      return false;
    }
    return true;
  }

  /**
   * D3 — the start path, run at the first successful acquire (boot or later).
   * Steps 1-3 run synchronously: load (a failed load keeps the lock and leaves
   * `stateLoaded` false), the legacy-pause lift, `reconcileStartingEntries`.
   */
  private runStartPath(phase: 'boot' | 'runtime'): boolean {
    // A successful acquire ends any disabled episode (D1.5 dedupe).
    this.endCancelIncompleteEpisode();
    if (!this.stateLoaded && !this.load(phase)) return false;
    // Step 2: the legacy-pause lift, before anything else writes the state file.
    this.liftLegacyEmergencyPause();
    if (this.legacyLiftPendingFlag) this.writeBackoff.armIfIdle(this.now());
    // Step 3: a `starting` entry (the lift credited it) is settled as after a crash.
    this.reconcileStartingEntries();
    this.initialized = true;
    this.disabledReason = null;
    this.lastLockAuditKey = null;
    this.acquireBackoff.reset();
    this.endDegradationEpisode('resume-queue.state-load');
    this.endDegradationEpisode('resume-queue.lock');
    if (phase === 'runtime') {
      this.audit({ event: 'lock-reacquired', awareness: RESUME_QUEUE_AWARENESS_ENTRY });
      for (const cb of this.initListeners) {
        try { cb(); } catch { /* @silent-fallback-ok — a listener failure is the listener's to report; the queue is initialized */ }
      }
    }
    return true;
  }

  /**
   * D3 — the disabled branch, called by the drainer on every tick until the
   * queue initializes. One `lstat` and a 4 KB read of the lock per tick, never
   * a `df` and never a child process. A full acquire runs at once when the lock
   * signature changed to a takeable one (a present record at most once per
   * 5 minutes; an absent lock is exempt), or when the backoff expires (one
   * tick, doubling to 15 minutes). Returns whether the queue is initialized.
   */
  /* @self-action-controller: resume-queue-lock-retry */
  retryInitialize(): boolean {
    if (this.initialized) return true;
    const now = this.now();
    if (this.lockHeld && !this.stateLoaded) {
      // Holding the lock with a failed load: re-verify our own token, retry load
      // on the backoff, never release (no other process can slip in).
      if (!this.acquireBackoff.due(now)) return false;
      const lock = readLockBounded(this.lockPath);
      if (lock.kind !== 'present' || lock.rec?.pid !== process.pid || lock.rec?.token !== this.lockToken) {
        this.lockHeld = false;
        this.lockToken = null;
        this.disabledReason = DISABLED_REASON_TEXT.retrying;
        this.audit({ event: 'lock-own-token-missing' });
        this.acquireBackoff.fail(now);
        return false;
      }
      if (this.runStartPath('runtime')) return true;
      this.acquireBackoff.fail(now);
      return false;
    }
    const sig = this.lockSignature(now);
    let immediate = false;
    if (sig.key !== this.lastSignature) {
      this.lastSignature = sig.key;
      if (sig.takeable && (sig.absent || now - this.lastPresentTakeoverAt >= PRESENT_TAKEOVER_FLOOR_MS)) immediate = true;
    }
    if (!immediate && this.dfLocalArrived && sig.takeable && (sig.absent || now - this.lastPresentTakeoverAt >= PRESENT_TAKEOVER_FLOOR_MS)) {
      immediate = true;
    }
    this.dfLocalArrived = false;
    const due = this.acquireBackoff.due(now);
    if (!immediate && !due) return false;
    if (immediate && !due && !sig.absent) this.lastPresentTakeoverAt = now;
    if (this.acquireLock({ runtime: true, quiet: true }) && this.runStartPath('runtime')) return true;
    if (due) this.acquireBackoff.fail(now);
    else this.acquireBackoff.armIfIdle(now);
    return false;
  }

  /**
   * The per-tick lock signature (absent, or inode + mtime + pid + stale bit)
   * and whether it is takeable: absent; a same-machine record with a dead pid;
   * or a record from another (or no-key) machine whose pid is dead and whose
   * heartbeat is stale, under the fleet gate and a cached local disk (the pid
   * of such a record is probed only then). An unparseable record is takeable
   * once stale. Never runs `df`.
   */
  private lockSignature(now: number): { key: string; takeable: boolean; absent: boolean } {
    const read = readLockBounded(this.lockPath);
    if (read.kind === 'absent') return { key: 'absent', takeable: true, absent: true };
    if (read.kind === 'unknown') return { key: `unknown:${read.reason}`, takeable: false, absent: false };
    const stale = now - read.mtimeMs >= HEARTBEAT_STALE_MS;
    const key = `${read.ino}:${read.mtimeMs}:${read.rec?.pid ?? 'x'}:${stale ? 1 : 0}`;
    if (read.rec === null) return { key, takeable: stale, absent: false };
    const rec = read.rec;
    const pidDead = (): boolean => typeof rec.pid !== 'number' || rec.pid === process.pid || !this.pidAlive(rec.pid);
    const hostname = this.deps.hostname?.() ?? os.hostname();
    const km = this.keyMatch(rec);
    const sameName = !rec.hostname || rec.hostname === hostname;
    const fsLocal = this.fsLocalState() === true;
    if (km === true || (sameName && km === 'absent') || (sameName && km === false && fsLocal)) {
      return { key, takeable: pidDead(), absent: false };
    }
    const gate = this.cfg.autoHealStaleHostLock && !this.cfg.dryRun;
    return { key, takeable: gate && fsLocal && stale && pidDead(), absent: false };
  }

  /** D1.7 — true while a loaded legacy emergency pause has not been durably lifted. */
  legacyLiftPending(): boolean {
    return this.legacyLiftPendingFlag;
  }

  /** D1.7 — retry a pending lift now if the shared write backoff is due (the drainer's tick). */
  retryLegacyPauseLift(): boolean {
    this.retryPendingWrites();
    return !this.legacyLiftPendingFlag;
  }

  /**
   * D1.7 — lift a persisted pause whose reason is EXACTLY the legacy emergency
   * reason. Idempotent: writes and audits only when the loaded state is paused
   * with that reason (a pending lift whose reason changed, e.g. upgraded by a
   * stop-all, is dropped with no credit and no audit). Works like `unpause()`
   * in one `persist()`, with a PER-ENTRY credit (time the entry actually spent
   * paused, anchored like the TTL). If the write fails the loaded pause stays
   * in place and the lift is retried on the write backoff; the audit row is
   * written only after the write succeeds, so each entry is credited once.
   */
  private liftLegacyEmergencyPause(): void {
    if (!this.state.paused || this.state.pauseReason !== LEGACY_EMERGENCY_PAUSE_REASON) {
      this.legacyLiftPendingFlag = false;
      return;
    }
    const now = this.now();
    const pausedAtMs = this.state.pausedAt ? Date.parse(this.state.pausedAt) : NaN;
    const pausedAtUsable = Number.isFinite(pausedAtMs) && pausedAtMs <= now;
    const prior = this.state;
    const credits: Array<{ id: string; creditMs: number }> = [];
    const entries = prior.entries.map((entry) => {
      if (entry.status !== 'queued' && entry.status !== 'starting') return entry;
      let creditMs = 0;
      if (pausedAtUsable) {
        const anchor = Date.parse(entry.requeuedAt ?? entry.queuedAt);
        const from = Number.isFinite(anchor) ? Math.max(pausedAtMs, anchor) : pausedAtMs;
        creditMs = Math.max(0, now - from);
      }
      credits.push({ id: entry.id, creditMs });
      return { ...entry, frozenMs: (entry.frozenMs ?? 0) + creditMs };
    });
    const staged: PersistedState = { ...prior, paused: false, pausedAt: undefined, pauseReason: undefined, entries };
    if (this.persistState(staged) !== 'written') {
      // Keep the loaded pause; retry on the backoff. Nothing audited as lifted.
      this.legacyLiftPendingFlag = true;
      this.audit({ event: 'legacy-emergency-pause-lift-failed' });
      return;
    }
    this.state = staged;
    this.legacyLiftPendingFlag = false;
    if (!pausedAtUsable) {
      this.audit({ event: 'legacy-emergency-pause-unusable-pausedAt', pausedAt: prior.pausedAt ?? null });
    }
    this.audit({ event: 'legacy-emergency-pause-lifted', pausedAt: prior.pausedAt ?? null, waiting: credits.length, credits });
  }

  /**
   * Release the lock — only when the pid and `token` on disk are this
   * process's own (D2 "Shutdown"); a lock someone else wrote is left in place.
   */
  stop(): void {
    if (!this.lockHeld) return;
    const lock = readLockBounded(this.lockPath);
    if (lock.kind === 'present' && lock.rec?.pid === process.pid && lock.rec?.token === this.lockToken) {
      try {
        SafeFsExecutor.safeUnlinkSync(this.lockPath, { operation: 'ResumeQueue.stop lock release' });
      } catch {
        /* @silent-fallback-ok — already gone */
      }
    } else {
      this.audit({ event: 'lock-release-skipped-not-own' });
    }
    this.lockHeld = false;
    this.lockToken = null;
  }

  /** Refresh the lock heartbeat (drainer calls this every tick). Unchanged: no re-read (D2). */
  heartbeat(): void {
    if (!this.lockHeld) return;
    try {
      const t = new Date(this.now());
      fs.utimesSync(this.lockPath, t, t);
    } catch {
      /* @silent-fallback-ok — heartbeat touch is best-effort; a stale heartbeat
         only makes THIS holder's lock reclaimable (the safe direction). */
    }
  }

  // ── Lock classification (D2) ───────────────────────────────────────────

  /** Pid probe: EPERM counts as ALIVE (a live holder running as another user). */
  private pidAlive(pid: number): boolean {
    if (this.deps.pidAlive) return this.deps.pidAlive(pid);
    try {
      process.kill(pid, 0);
      return true;
    } catch (err) {
      // @silent-fallback-ok — not a fallback: ESRCH IS the "pid is dead" answer; EPERM means alive
      return (err as NodeJS.ErrnoException)?.code === 'EPERM';
    }
  }

  /** `true` keys equal, `false` both present and different, `'absent'` otherwise. Never the value itself. */
  private keyMatch(rec: ResumeQueueLockRecord): true | false | 'absent' {
    const ours = this.deps.hostKey;
    if (!ours || !rec.hostKey) return 'absent';
    return ours === rec.hostKey;
  }

  /**
   * Boot only, key-matched lock only: is the live pid still the holder? A pid
   * whose live start is more than 120 s after the recorded `procStart` is a
   * reused pid (holder dead). pid 1, a missing / non-finite / negative / far
   * future `procStart`, or an unreadable start time count as alive.
   */
  private bootHolderStillLive(pid: number, procStart: unknown): boolean {
    if (pid === 1) return true;
    if (typeof procStart !== 'number' || !Number.isFinite(procStart) || procStart < 0) return true;
    if (procStart > this.now() + START_TIME_SKEW_MS) return true;
    if (!this.deps.processStartOf) return true;
    return recordedHolderIsLive(pid, procStart, { pidAlive: (p) => this.pidAlive(p), startOf: this.deps.processStartOf }, START_TIME_SKEW_MS);
  }

  private allowSecondInstance(): boolean {
    if (this.deps.allowSecondInstance) return this.deps.allowSecondInstance();
    return process.env.INSTAR_ALLOW_SECOND_INSTANCE === '1';
  }

  private stateDirDev(): number | null {
    try {
      return this.deps.statDev ? this.deps.statDev(this.deps.stateDir) : fs.statSync(this.deps.stateDir).dev;
    } catch {
      // @silent-fallback-ok — an unstatable state dir means fsLocal is unknown (never confirmed)
      return null;
    }
  }

  /** Cached fsLocal for the state directory's CURRENT device: true, false (measured), or unknown. */
  private fsLocalState(): true | false | 'unknown' {
    const dev = this.stateDirDev();
    if (dev === null) return 'unknown';
    if (this.fsLocalDev !== null && this.fsLocalDev !== dev) this.fsLocalDev = null; // remount discards the cache
    if (this.fsLocalDev === dev) return true;
    if (this.fsNonLocalDev === dev) return false;
    return 'unknown';
  }

  /** Start the asynchronous single-flight `df` (fills the cache only; never blocks). */
  private startDfProbe(): void {
    if (this.dfInFlight) return;
    const dev = this.stateDirDev();
    if (dev === null) return;
    const injectedSync = this.deps.isStateDirHostLocal;
    const probe = this.deps.isStateDirHostLocalAsync
      ?? (injectedSync ? async (d: string) => injectedSync(d) : probeStateDirHostLocalAsync);
    this.dfInFlight = true;
    let pending: Promise<boolean | null>;
    try {
      pending = Promise.resolve(probe(this.deps.stateDir));
    } catch {
      // @silent-fallback-ok — a probe that throws synchronously is "unknown"; retried on the backoff
      this.dfInFlight = false;
      return;
    }
    pending.then(
      (local) => {
        this.dfInFlight = false;
        if (this.stateDirDev() !== dev) return; // remounted while pending → discard
        if (local === true) {
          this.fsLocalDev = dev;
          this.fsNonLocalDev = null;
          this.dfLocalArrived = true;
        } else if (local === false) {
          this.fsNonLocalDev = dev;
        }
      },
      () => { this.dfInFlight = false; },
    );
  }

  /** Boot: the existing synchronous `df` (once), its success cached under the current `st_dev`. */
  private bootFsLocal(): true | false | 'unknown' {
    if (this.fsLocalState() === true) return true;
    let local: boolean | null;
    try {
      local = this.deps.isStateDirHostLocal ? this.deps.isStateDirHostLocal(this.deps.stateDir) : probeStateDirHostLocalSync(this.deps.stateDir);
    } catch {
      // @silent-fallback-ok — detector threw ⇒ unknown ⇒ never auto-heal on doubt
      local = null;
    }
    const dev = this.stateDirDev();
    if (dev !== null && local === true) { this.fsLocalDev = dev; this.fsNonLocalDev = null; }
    if (dev !== null && local === false) this.fsNonLocalDev = dev;
    return local === true ? true : local === false ? false : 'unknown';
  }

  /**
   * Runtime retries need `fsLocal` cached true for EVERY acquisition (D3).
   * Unknown starts the async `df` and waits; measured non-local never acquires.
   */
  private runtimeFsLocalOk(restartHeals: boolean): boolean {
    const st = this.fsLocalState();
    if (st === true) return true;
    if (st === 'unknown') {
      this.startDfProbe();
      this.setDisabled(DISABLED_REASON_TEXT.retryingDiskUnconfirmed, 'lock-fs-unconfirmed', {}, true);
      return false;
    }
    this.setDisabled(restartHeals ? DISABLED_REASON_TEXT.notLocalRestart : DISABLED_REASON_TEXT.notLocal, 'lock-fs-not-local', {}, true);
    return false;
  }

  /** Record a refusal: the text, plus one audit row per changed reason or holder. */
  private setDisabled(text: string, event: string, fields: Record<string, unknown>, quiet: boolean): void {
    this.disabledReason = text;
    const key = `${event}|${String(fields.priorPid ?? fields.otherPid ?? '')}|${text}`;
    if (quiet && key === this.lastLockAuditKey) return;
    this.lastLockAuditKey = key;
    this.audit({ event, ...fields, awareness: RESUME_QUEUE_AWARENESS_ENTRY });
  }

  /**
   * Take the lock (D2 classification; D3 runtime rules when `runtime`).
   * `quiet` suppresses `raiseAggregated` (retries never post).
   */
  private acquireLock(opts: { runtime: boolean; quiet: boolean }): boolean {
    const hostname = this.deps.hostname?.() ?? os.hostname();
    const raise = (kind: string, detail: string): void => {
      if (!opts.quiet) this.deps.raiseAggregated?.(kind, detail);
    };
    try {
      fs.mkdirSync(path.dirname(this.lockPath), { recursive: true });
      const read = readLockBounded(this.lockPath);
      if (read.kind === 'unknown') {
        // A FIFO, symlink, other type or unreadable lock: never opened, retried on the backoff.
        this.setDisabled(DISABLED_REASON_TEXT.retrying, 'lock-unreadable', { reason: read.reason }, opts.quiet);
        return false;
      }
      if (read.kind === 'absent') {
        // "Gone" = no file: an exclusive create, whatever the fleet gate. At
        // runtime only with fsLocal cached true (boot keeps today's create).
        if (opts.runtime && !this.runtimeFsLocalOk(true)) return false;
        return this.publishFreshLock(hostname);
      }
      const now = this.now();
      const stale = now - read.mtimeMs >= HEARTBEAT_STALE_MS;
      const rec = read.rec;
      if (rec === null) {
        // Unparseable or over 4 KB: a fresh one may be part-way written — leave it.
        if (!stale) {
          this.setDisabled(DISABLED_REASON_TEXT.partialLock, 'lock-unparseable-fresh', {}, opts.quiet);
          return false;
        }
        if (opts.runtime) {
          if (this.allowSecondInstance()) {
            this.setDisabled(DISABLED_REASON_TEXT.restartOnly, 'lock-retry-override', {}, opts.quiet);
            return false;
          }
          if (!this.runtimeFsLocalOk(true)) return false;
        }
        this.audit({ event: 'lock-stale-reclaimed', priorPid: null, unparseable: true, heartbeatFresh: false });
        return this.takeOverLockAtomic(hostname, read);
      }
      if (opts.runtime && this.allowSecondInstance()) {
        // An overridden instance never takes over a PRESENT record at runtime.
        this.setDisabled(DISABLED_REASON_TEXT.restartOnly, 'lock-retry-override', { otherPid: rec.pid ?? null }, opts.quiet);
        return false;
      }
      const km = this.keyMatch(rec);
      const sameName = !rec.hostname || rec.hostname === hostname;
      const auditBase = {
        keyMatch: km,
        lockHost: auditField(rec.hostname),
        thisHost: auditField(hostname),
      };
      if (km === true) {
        return this.acquireSameHost(hostname, read, rec, stale, { keyed: true, renamed: !sameName }, opts, raise, auditBase);
      }
      if (sameName && km === 'absent') {
        return this.acquireSameHost(hostname, read, rec, stale, { keyed: false, renamed: false }, opts, raise, auditBase);
      }
      if (sameName && km === false) {
        // Both keys present and different, one hostname: the same-host path
        // only on storage measured local (two same-named Macs on a shared
        // volume no longer probe each other's pids). Otherwise foreign.
        const fl = opts.runtime ? this.fsLocalState() : this.bootFsLocal();
        if (fl === true) {
          return this.acquireSameHost(hostname, read, rec, stale, { keyed: false, renamed: false }, opts, raise, auditBase);
        }
      }
      return this.acquireForeign(hostname, read, rec, stale, opts, raise, auditBase);
    } catch (err) {
      // @silent-fallback-ok — not silent: stored as disabledReason, surfaced by
      // isDisabled() and GET, and retried on the backoff (safe side).
      this.setDisabled(DISABLED_REASON_TEXT.lockError, 'lock-error', { error: auditField(err instanceof Error ? err.message : String(err)) }, opts.quiet);
      this.reportDegradationOnce('resume-queue.lock', `Taking the revival queue lock raised: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /**
   * The same-host path: today's rules (a dead pid or a stale heartbeat is
   * reclaimed at boot; a live pid with a fresh heartbeat is refused), with:
   * - a key-matched RENAME (equal key, different hostname) needing fsLocal,
   *   and reclaiming only a dead pid, never a live pid on a stale heartbeat;
   * - a reused-pid check at boot for a key-matched lock only;
   * - at runtime, never a live pid, whatever its heartbeat (a suspended holder
   *   keeps writing when it resumes), and only with fsLocal cached true.
   */
  private acquireSameHost(
    hostname: string,
    read: Extract<LockRead, { kind: 'present' }>,
    rec: ResumeQueueLockRecord,
    stale: boolean,
    how: { keyed: boolean; renamed: boolean },
    opts: { runtime: boolean; quiet: boolean },
    raise: (kind: string, detail: string) => void,
    auditBase: Record<string, unknown>,
  ): boolean {
    if (how.renamed) {
      const fl = opts.runtime ? this.fsLocalState() : this.bootFsLocal();
      if (fl !== true) {
        if (opts.runtime && fl === 'unknown') this.startDfProbe();
        const text = fl === false ? DISABLED_REASON_TEXT.notLocal : DISABLED_REASON_TEXT.retryingDiskUnconfirmed;
        this.setDisabled(text, 'lock-foreign-host', { ...auditBase, fsLocal: fl, renamedHost: true }, opts.quiet);
        raise('lock-foreign-host', text);
        return false;
      }
    } else if (opts.runtime && !this.runtimeFsLocalOk(true)) {
      return false;
    }
    const pid = rec.pid;
    let alive = typeof pid === 'number' && pid !== process.pid && this.pidAlive(pid);
    if (alive && how.keyed && !opts.runtime && typeof pid === 'number') {
      alive = this.bootHolderStillLive(pid, rec.procStart);
      if (!alive) this.audit({ event: 'lock-pid-reused', priorPid: pid, keyMatch: auditBase.keyMatch });
    }
    const takeable = opts.runtime || how.renamed ? !alive : (!alive || stale);
    if (!takeable) {
      this.setDisabled(DISABLED_REASON_TEXT.liveLocalHolder, 'lock-live-other', { otherPid: pid ?? null, heartbeatFresh: !stale, keyMatch: auditBase.keyMatch }, opts.quiet);
      raise('lock-live-other', DISABLED_REASON_TEXT.liveLocalHolder);
      return false;
    }
    this.audit({
      event: how.renamed ? 'lock-renamed-host-reclaimed' : 'lock-stale-reclaimed',
      priorPid: pid ?? null,
      heartbeatFresh: !stale,
      ...auditBase,
    });
    return this.takeOverLockAtomic(hostname, read);
  }

  /**
   * The foreign path: today's rule exactly — a lock from another (or no-key)
   * machine is probed and taken only under the fleet gate
   * (`autoHealStaleHostLock && !dryRun`), on storage confirmed local, with a
   * dead pid (EPERM alive) and a stale heartbeat; the pid is probed only after
   * fsLocal is confirmed. A different key is never more trusted than today.
   */
  private acquireForeign(
    hostname: string,
    read: Extract<LockRead, { kind: 'present' }>,
    rec: ResumeQueueLockRecord,
    stale: boolean,
    opts: { runtime: boolean; quiet: boolean },
    raise: (kind: string, detail: string) => void,
    auditBase: Record<string, unknown>,
  ): boolean {
    let fsLocal: true | false | 'unknown' = 'unknown';
    let pidDead = false;
    if (this.cfg.autoHealStaleHostLock) {
      fsLocal = opts.runtime ? this.fsLocalState() : this.bootFsLocal();
      if (opts.runtime && fsLocal === 'unknown') this.startDfProbe();
      pidDead = fsLocal === true && (typeof rec.pid !== 'number' || !this.pidAlive(rec.pid));
    }
    const renameSafe = fsLocal === true && pidDead && stale;
    const auditFields = { ...auditBase, autoHeal: this.cfg.autoHealStaleHostLock, fsLocal, pidDead, foreignHeartbeatStale: stale };
    if (this.cfg.autoHealStaleHostLock && renameSafe) {
      if (this.cfg.dryRun) {
        this.setDisabled(DISABLED_REASON_TEXT.wouldAutoheal, 'lock-foreign-host-would-autoheal', auditFields, opts.quiet);
        raise('lock-foreign-host-would-autoheal', DISABLED_REASON_TEXT.wouldAutoheal);
        return false;
      }
      const took = this.takeOverLockAtomic(hostname, read);
      this.audit({ event: 'lock-foreign-host-autohealed', ...auditBase, took });
      if (took) return true;
      raise('lock-autoheal-lost-race', DISABLED_REASON_TEXT.lostRace);
      return false;
    }
    const text = !this.cfg.autoHealStaleHostLock
      ? DISABLED_REASON_TEXT.notHealable
      : fsLocal === false
        ? DISABLED_REASON_TEXT.notLocal
        : fsLocal === 'unknown'
          ? DISABLED_REASON_TEXT.retryingDiskUnconfirmed
          : !pidDead
            ? DISABLED_REASON_TEXT.liveForeignHolder
            : this.cfg.dryRun
              ? DISABLED_REASON_TEXT.wouldAutoheal
              : DISABLED_REASON_TEXT.retrying;
    this.setDisabled(text, 'lock-foreign-host', auditFields, opts.quiet);
    raise('lock-foreign-host', text);
    return false;
  }

  /**
   * FD4 — atomic first-writer-wins takeover of a classified lock. Re-reads the
   * record immediately before its unlink and aborts if inode, mtime, pid or
   * `token` differ from what was classified; then the atomic create
   * (temp + link()), which fails if another racer created first.
   */
  private takeOverLockAtomic(hostname: string, classified: Extract<LockRead, { kind: 'present' }>): boolean {
    const again = readLockBounded(this.lockPath);
    if (
      again.kind !== 'present' ||
      again.ino !== classified.ino ||
      again.mtimeMs !== classified.mtimeMs ||
      again.rec?.pid !== classified.rec?.pid ||
      again.rec?.token !== classified.rec?.token
    ) {
      this.disabledReason = DISABLED_REASON_TEXT.lostRace;
      this.audit({ event: 'lock-takeover-aborted-changed' });
      return false;
    }
    try {
      SafeFsExecutor.safeUnlinkSync(this.lockPath, { operation: 'ResumeQueue.takeOverLockAtomic stale lock' });
    } catch {
      // @silent-fallback-ok — already gone (another racer removed it); the exclusive create decides
    }
    return this.publishFreshLock(hostname);
  }

  /**
   * D2 atomic create. The record is written to a temp file (opened `wx`,
   * mode 0600, never following a planted symlink, named with pid, acquire time
   * and the random token), then link()ed into place — which fails if the lock
   * exists, so the lock is never seen empty. The writer unlinks only its own
   * temp file, through SafeFsExecutor, in a `finally`. Where link() is not
   * supported (ENOTSUP / EPERM) the create falls back to `wx` + write (0600).
   * After the create the lock is re-read; it is held only if pid and token on
   * disk are this process's own.
   */
  private publishFreshLock(hostname: string): boolean {
    const dir = path.dirname(this.lockPath);
    for (let attempt = 0; attempt < TEMP_NAME_ATTEMPTS; attempt++) {
      const token = crypto.randomBytes(16).toString('hex');
      const acquiredAtMs = this.now();
      const record: ResumeQueueLockRecord = {
        pid: process.pid,
        hostname,
        ...(this.deps.hostKey ? { hostKey: this.deps.hostKey } : {}),
        acquiredAt: new Date(acquiredAtMs).toISOString(),
        token,
        ...(typeof this.deps.procStart === 'number' && Number.isFinite(this.deps.procStart) ? { procStart: this.deps.procStart } : {}),
      };
      const body = JSON.stringify(record);
      const tmp = path.join(dir, `.resume-queue.lock.tmp-${process.pid}-${acquiredAtMs}-${token}`);
      let fd: number;
      try {
        fd = fs.openSync(tmp, 'wx', 0o600);
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') continue; // never unlink a temp we did not create
        throw err;
      }
      let outcome: 'published' | 'lost' = 'lost';
      try {
        try {
          fs.writeSync(fd, body);
        } finally {
          fs.closeSync(fd);
        }
        try {
          fs.linkSync(tmp, this.lockPath);
          outcome = 'published';
        } catch (err) {
          const code = (err as NodeJS.ErrnoException)?.code;
          if (code === 'EEXIST') {
            outcome = 'lost';
          } else if (code === 'ENOTSUP' || code === 'EOPNOTSUPP' || code === 'EPERM') {
            // No hard links here (exFAT and the like): today's exclusive create.
            let lfd: number | null = null;
            try {
              lfd = fs.openSync(this.lockPath, 'wx', 0o600);
              fs.writeSync(lfd, body);
              outcome = 'published';
            } catch (inner) {
              if ((inner as NodeJS.ErrnoException)?.code !== 'EEXIST') throw inner;
              outcome = 'lost';
            } finally {
              if (lfd !== null) fs.closeSync(lfd);
            }
          } else {
            throw err;
          }
        }
      } finally {
        try {
          SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'ResumeQueue lock temp cleanup' });
        } catch {
          // @silent-fallback-ok — a leftover 0600 machine-local temp file is the accepted, bounded crash residue
        }
      }
      const check = readLockBounded(this.lockPath);
      if (outcome === 'published' && check.kind === 'present' && check.rec?.pid === process.pid && check.rec?.token === token) {
        this.lockHeld = true;
        this.lockToken = token;
        this.stateLoaded = false;
        this.lastLockAuditKey = null;
        return true;
      }
      this.disabledReason = DISABLED_REASON_TEXT.lostRace;
      this.audit({ event: 'lock-create-lost' });
      return false;
    }
    this.disabledReason = DISABLED_REASON_TEXT.lostRace;
    this.audit({ event: 'lock-temp-name-exhausted' });
    return false;
  }

  /**
   * D2 — guard-posture self-report. `enabled:false` whenever the queue is
   * disabled, so the guard-posture inventory classifies a disabled revival
   * queue as `off-runtime-divergent`. ALWAYS reflects live runtime state — NOT
   * dryRun-gated.
   */
  guardStatus(): { enabled: boolean; dryRun: boolean; reason?: string } {
    return {
      enabled: this.cfg.enabled && !this.disabledReason,
      dryRun: this.cfg.dryRun,
      reason: this.disabledReason ?? undefined,
    };
  }

  // ── Load and persist ───────────────────────────────────────────────────

  /**
   * Step 1 of the start path. Only ENOENT from `lstat` means a first run with
   * an empty queue; any other error, or a state file that is not a regular
   * file, is a FAILED load: the lock is kept, `stateLoaded` stays false (so
   * `persist()` refuses), the file's bytes are untouched, and the load is
   * retried on the backoff. A regular file that does not decode keeps today's
   * copy-aside-and-start-empty at BOOT only; after boot it is a failed load
   * (quiet: an audit row and one internalOnly degradation per episode).
   */
  private load(phase: 'boot' | 'runtime'): boolean {
    const read = readFileBounded(this.statePath, Number.MAX_SAFE_INTEGER);
    if (read.kind === 'missing') {
      this.state = { version: 1, paused: false, entries: [], tombstones: [] };
      this.invalidEntries = [];
      this.stateLoaded = true;
      return true;
    }
    if (read.kind !== 'ok') {
      const reason = read.kind === 'unavailable' ? read.reason : 'oversized';
      this.stateLoaded = false;
      this.disabledReason = DISABLED_REASON_TEXT.stateUnreadable;
      this.audit({ event: 'state-load-failed', reason, phase });
      this.reportDegradationOnce('resume-queue.state-load', `The revival queue could not read its saved list (${reason}); it keeps the lock and retries.`);
      return false;
    }
    const decoded = decodeResumeQueueState(read.raw);
    if (decoded.ok) {
      this.state = decoded.state;
      this.invalidEntries = decoded.invalidEntries;
      if (decoded.invalidEntries.length > 0) this.audit({ event: 'state-invalid-entries-kept', count: decoded.invalidEntries.length });
      this.stateLoaded = true;
      return true;
    }
    if (phase === 'runtime') {
      this.stateLoaded = false;
      this.disabledReason = DISABLED_REASON_TEXT.stateUnparseable;
      this.audit({ event: 'state-unparseable-at-reacquire', reason: decoded.reason });
      this.reportDegradationOnce('resume-queue.state-load', `The revival queue's saved list is not in a form it understands (${decoded.reason}); the file is left unchanged and it retries.`);
      return false;
    }
    // Boot: today's copy-aside-and-start-empty — never a silent reset, never a crash (R2.3).
    const sidecar = path.join(path.dirname(this.statePath), `resume-queue.corrupt-${this.now().toString(36)}.json`);
    try {
      fs.copyFileSync(this.statePath, sidecar);
    } catch {
      /* @silent-fallback-ok — keep going; the original may be unreadable */
    }
    this.state = { version: 1, paused: false, entries: [], tombstones: [] };
    this.invalidEntries = [];
    this.stateLoaded = true;
    this.audit({ event: 'state-corrupt', sidecar, error: decoded.reason === 'parse' ? 'unparseable JSON' : 'unrecognized shape' });
    this.deps.raiseAggregated?.(
      'state-corrupt',
      `resume-queue.json was unreadable and has been preserved at ${sidecar}; the queue restarted empty. ` +
      `Losing the resurrection ledger in this rare path is accepted and surfaced.`,
    );
    return true;
  }

  /** Persist the in-memory state (crash-durable). */
  private persist(): PersistResult {
    return this.persistState(this.state);
  }

  /**
   * Crash-durable persist of `candidate`: temp → fsync temp → rename → fsync
   * parent dir. REFUSES unless this process holds the lock with a completed
   * load in that hold (D2 "Writes"; D3 "No writes while disabled"). Entries
   * kept aside as invalid are written back unchanged.
   */
  private persistState(candidate: PersistedState): PersistResult {
    if (!this.lockHeld || !this.stateLoaded) {
      this.audit({ event: 'persist-refused', lockHeld: this.lockHeld, stateLoaded: this.stateLoaded });
      return 'refused';
    }
    const dir = path.dirname(this.statePath);
    const tmp = path.join(dir, `.resume-queue.tmp-${process.pid}`);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const fd = fs.openSync(tmp, 'w');
      try {
        const body = this.invalidEntries.length > 0
          ? { ...candidate, entries: [...candidate.entries, ...this.invalidEntries] }
          : candidate;
        fs.writeSync(fd, JSON.stringify(body, null, 2));
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, this.statePath);
      try {
        const dirFd = fs.openSync(dir, 'r');
        try {
          fs.fsyncSync(dirFd);
        } finally {
          fs.closeSync(dirFd);
        }
      } catch {
        /* @silent-fallback-ok — dir-fsync unsupported on some platforms; rename already landed */
      }
      // A written persist ends the disabled / failing episodes.
      this.endCancelIncompleteEpisode();
      if (this.persistFailingFlag) this.audit({ event: 'persist-recovered' });
      this.persistFailingFlag = false;
      this.memoryAheadOfDisk = false;
      this.endDegradationEpisode('resume-queue.persist');
      return 'written';
    } catch (err) {
      this.persistFailingFlag = true;
      this.writeBackoff.armIfIdle(this.now());
      const message = err instanceof Error ? err.message : String(err);
      this.audit({ event: 'persist-failed', error: auditField(message) });
      this.reportDegradationOnce('resume-queue.persist', `The revival queue could not save its list (${message}); it retries on a backoff.`);
      return 'io-failed';
    }
  }

  /** Persist an IN-PLACE mutation; on failure memory is ahead of disk and the write is retried. */
  private persistInPlace(): PersistResult {
    const r = this.persist();
    if (r !== 'written') {
      this.memoryAheadOfDisk = true;
      this.writeBackoff.armIfIdle(this.now());
    }
    return r;
  }

  private audit(event: Record<string, unknown>): void {
    try {
      this.deps.audit?.({ ts: new Date(this.now()).toISOString(), ...event });
    } catch {
      /* @silent-fallback-ok — the audit sink never endangers the queue; the
         decision the audit row describes still happened and is persisted. */
    }
  }

  /** One internalOnly degradation per feature per episode, with a running count. */
  private reportDegradationOnce(feature: string, reason: string): void {
    const count = (this.degradationCounts.get(feature) ?? 0) + 1;
    this.degradationCounts.set(feature, count);
    if (count > 1) return;
    try {
      this.deps.reportDegradation?.({ feature, reason, count });
    } catch {
      /* @silent-fallback-ok — reporting never endangers the queue */
    }
  }

  private endDegradationEpisode(feature: string): void {
    this.degradationCounts.delete(feature);
  }

  /**
   * D3 — retry writes that failed, on the shared write backoff (one tick,
   * doubling to 15 minutes): a pending legacy lift, spawn follow-ups,
   * unsettled `starting` entries, and in-memory changes the disk does not hold
   * (a memory-only stop-all included). Each pass stops at its first write that
   * does not return `written`. The drainer calls this every tick.
   */
  retryPendingWrites(): void {
    if (!this.initialized) return;
    const pending = this.legacyLiftPendingFlag || this.pendingFollowUps.size > 0 || this.unsettled.size > 0 ||
      this.memoryAheadOfDisk || this.persistFailingFlag;
    if (!pending) return;
    const now = this.now();
    if (!this.writeBackoff.due(now)) return;
    let ok = true;
    if (this.legacyLiftPendingFlag) {
      this.liftLegacyEmergencyPause();
      if (this.legacyLiftPendingFlag) ok = false;
    }
    if (ok) {
      for (const [id, f] of [...this.pendingFollowUps]) {
        const e = this.get(id);
        if (!e || e.status !== 'starting' || this.attemptIds.get(id) !== f.attemptId) {
          this.pendingFollowUps.delete(id); // superseded by a write that landed first
          continue;
        }
        if (this.transitionInternal(id, f.status, f.extra, true) !== 'written') { ok = false; break; }
      }
    }
    if (ok) {
      for (const id of [...this.unsettled.keys()]) {
        if (!this.settleStartingAtLoad(id)) { ok = false; break; }
      }
    }
    if (ok && (this.memoryAheadOfDisk || this.persistFailingFlag)) {
      if (this.persist() !== 'written') ok = false;
    }
    if (ok) this.writeBackoff.reset();
    else this.writeBackoff.fail(now);
  }

  /** Boot reconciliation half 1 (R2.4): `starting` found at load = failed attempt. */
  private reconcileStartingEntries(): void {
    for (const entry of [...this.state.entries]) {
      if (entry.status !== 'starting') continue;
      // A write failure affects the whole store: stop the pass at the first one.
      if (!this.settleStartingAtLoad(entry.id)) break;
    }
  }

  /**
   * Settle one `starting` entry a dead holder left (staged; committed only on
   * `written`). A failed write keeps it in the unsettled set, tagged with its
   * attempt, retried on the write backoff while it is still `starting` in
   * that attempt; any other written change settles it.
   */
  private settleStartingAtLoad(id: string): boolean {
    const entry = this.get(id);
    const tag = this.unsettled.get(id);
    if (!entry || entry.status !== 'starting' || (tag !== undefined && (this.attemptIds.get(id) ?? 'load') !== tag)) {
      this.unsettled.delete(id);
      return true;
    }
    const attempts = entry.attempts + 1;
    const status: ResumeEntryStatus = attempts >= this.cfg.maxAttempts ? 'gave-up:max-attempts' : 'queued';
    const r = this.transitionInternal(id, status, { attempts, nextAttemptAt: undefined }, false);
    if (r === 'written') {
      this.audit({ event: 'boot-reconcile-starting', id, attempts, status });
      return true;
    }
    this.unsettled.set(id, this.attemptIds.get(id) ?? 'load');
    this.writeBackoff.armIfIdle(this.now());
    return false;
  }

  /**
   * Boot reconciliation half 2 (R2.4): recent reap-log midWork terminal
   * autonomous entries with no queue entry AND no tombstone are re-enqueued —
   * closing the crash window where an enqueue's persist was lost. The caller
   * supplies reconstruction (session records, resume map) — a candidate that
   * cannot be reconstructed is skipped (the next re-reap recreates it).
   */
  reconcileFromReapLog(candidates: ResumeCandidateInput[]): number {
    let enqueued = 0;
    for (const candidate of candidates) {
      const stableKey = this.stableKeyFor(candidate);
      const known =
        this.state.entries.some((e) => e.stableKey === stableKey) ||
        this.state.tombstones.some((t) => t.stableKey === stableKey);
      if (known) continue;
      const decision = this.considerEnqueue(candidate, { source: 'boot-reconcile' });
      if (decision.enqueued) enqueued++;
    }
    return enqueued;
  }

  private stableKeyFor(input: { topicId?: number | null; threadId?: string; jobSlug?: string; tmuxSession: string }): string {
    if (input.topicId != null) return topicStableKey(input.topicId);
    if (input.threadId) return `thread:${input.threadId}`;
    if (input.jobSlug) return `job:${input.jobSlug}`;
    return `tmux:${input.tmuxSession}`;
  }

  /**
   * The enqueue decision (R2.2 + R2.3 + R2.9 resurrection cap). Audited on
   * every outcome. In dry-run the entry is still durably enqueued (the soak's
   * observable), but nothing downstream spawns or claims a resume.
   *
   * While the queue is disabled the reap is NOT kept (unchanged; CMT-2884), but
   * it now leaves a trace: an audit-only `enqueue-skipped` row with
   * `why: 'queue-disabled'`, the session, topic, midWork and evidence, and a
   * count in GET `refusedWhileDisabled` (D3, Non-goals). No notice.
   */
  considerEnqueue(input: ResumeCandidateInput, opts?: { source?: string }): EnqueueDecision {
    if (!this.initialized) {
      this.refusedWhileDisabled += 1;
      this.audit({
        event: 'enqueue-skipped',
        why: 'queue-disabled',
        session: auditField(input.sessionName),
        topicId: input.topicId ?? null,
        midWork: input.midWork ?? null,
        evidence: clampWorkEvidence(input.workEvidence ?? []),
        source: opts?.source,
      });
      return { enqueued: false, why: 'queue-disabled' };
    }
    if (!this.cfg.enabled) return { enqueued: false, why: 'queue-off' };

    const verdict = classifyEligibility(input, this.cfg);
    if (!verdict.eligible) {
      this.audit({ event: 'enqueue-skipped', why: verdict.why, session: input.sessionName, source: opts?.source });
      return { enqueued: false, why: verdict.why };
    }

    const stableKey = this.stableKeyFor(input);

    // Dedupe on stable identity: one open entry per topic/job/session.
    const open = this.state.entries.find(
      (e) => e.stableKey === stableKey && (e.status === 'queued' || e.status === 'starting'),
    );
    if (open) {
      this.audit({ event: 'enqueue-skipped', why: 'duplicate-open-entry', stableKey, source: opts?.source });
      return { enqueued: false, why: 'duplicate-open-entry' };
    }

    // Resurrection cap (R2.9): a re-reap AFTER a successful resume within the
    // window increments the ledger; at the cap the enqueue is refused LOUDLY —
    // the most diagnostic event this feature produces (P14).
    const tombstone = this.tombstoneFor(stableKey);
    if (tombstone?.lastResumeAt) {
      const windowFresh = this.resurrectionWindowFresh(tombstone);
      if (input.seenWorkingPastAgeLimit) {
        // The revived session worked past its whole age limit — not a loop.
        // Restart the ledger; later re-reaps are counted from here.
        tombstone.resurrections = 0;
        tombstone.windowStartAt = new Date(this.now()).toISOString();
        this.audit({ event: 'resurrection-ledger-reset', why: 'worked-past-age-limit', stableKey, source: opts?.source });
      } else if (!windowFresh) {
        // The prior resume is outside the 24h window — stale history, not a
        // kill-resume-kill loop. Reset the ledger; this re-reap starts fresh.
        tombstone.resurrections = 0;
        tombstone.windowStartAt = new Date(this.now()).toISOString();
      } else {
        tombstone.resurrections += 1;
      }
      if (windowFresh && tombstone.resurrections >= this.cfg.maxResurrections) {
        this.persistInPlace();
        this.audit({ event: 'resurrection-cap', stableKey, resurrections: tombstone.resurrections });
        this.deps.raiseAggregated?.(
          'resurrection-cap',
          `${stableKey} was reaped again after ${tombstone.resurrections} resume(s) in 24h — ` +
          `not resuming it again automatically (something keeps killing it). Message the topic to bring ` +
          `it back, or ask me to retry it.`,
        );
        return { enqueued: false, why: 'resurrection-cap' };
      }
    }

    // Bound (R2.3): overflow drops the oldest LOW-priority entry into the
    // aggregated surface — never silently.
    const openEntries = this.state.entries.filter((e) => e.status === 'queued' || e.status === 'starting');
    let dropped: ResumeQueueEntry | undefined;
    if (openEntries.length >= this.cfg.maxQueueSize) {
      const dropOrder: ResumePriorityClass[] = ['other', 'job', 'interactive'];
      for (const cls of dropOrder) {
        dropped = openEntries.filter((e) => e.priorityClass === cls).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))[0];
        if (dropped) break;
      }
    }

    const entry: ResumeQueueEntry = {
      id: `rq-${this.now().toString(36)}-${(this.seq++).toString(36)}`,
      queuedAt: new Date(this.now()).toISOString(),
      stableKey,
      sessionName: input.sessionName,
      tmuxSession: input.tmuxSession,
      ...(input.topicId != null ? { topicId: input.topicId } : {}),
      ...(input.threadId ? { threadId: input.threadId } : {}),
      ...(input.threadlineMessageId ? { threadlineMessageId: input.threadlineMessageId } : {}),
      ...(input.resumeUuid ? { resumeUuid: input.resumeUuid } : {}),
      ...(input.jobSlug ? { jobSlug: input.jobSlug } : {}),
      cwd: input.cwd,
      ...(input.worktreePath ? { worktreePath: input.worktreePath } : {}),
      priorityClass: input.topicId != null || input.threadId ? 'interactive' : input.jobSlug ? 'job' : 'other',
      reason: input.reason.slice(0, REASON_CAP),
      workEvidence: clampWorkEvidence(input.workEvidence),
      attempts: 0,
      status: 'queued',
    };
    // Staged: the new entry (and any overflow drop) is committed to memory only on `written`.
    const entries = this.state.entries.map((e) => (dropped && e.id === dropped.id ? { ...e, status: 'gave-up:overflow' as const } : e));
    entries.push(entry);
    const candidate: PersistedState = { ...this.state, entries };
    const r = this.persistState(candidate);
    if (r !== 'written') {
      this.audit({ event: 'enqueue-skipped', why: 'persist-failed', stableKey, result: r, source: opts?.source });
      return { enqueued: false, why: 'persist-failed' };
    }
    this.state = candidate;
    if (dropped) {
      this.audit({ event: 'overflow-drop', id: dropped.id, stableKey: dropped.stableKey });
      this.deps.raiseAggregated?.(
        'overflow',
        `The resume queue hit its cap (${this.cfg.maxQueueSize}); the oldest low-priority entry ` +
        `(${dropped.sessionName}) was dropped.`,
      );
    }
    this.audit({
      event: 'enqueued',
      id: entry.id,
      stableKey,
      priorityClass: entry.priorityClass,
      midWorkEvidence: entry.workEvidence,
      dryRun: this.cfg.dryRun,
      source: opts?.source,
    });
    return { enqueued: true, entry };
  }

  /** GET `refusedWhileDisabled`: reaps offered while the queue was disabled (telemetry only). */
  refusedWhileDisabledCount(): number {
    return this.refusedWhileDisabled;
  }

  private resurrectionWindowFresh(tombstone: ResurrectionTombstone): boolean {
    return this.now() - Date.parse(tombstone.windowStartAt) < RESURRECTION_WINDOW_MS;
  }

  private tombstoneFor(stableKey: string): ResurrectionTombstone | undefined {
    return this.state.tombstones.find((t) => t.stableKey === stableKey);
  }

  /**
   * Public read of the resurrection count for a topic — the SAME stable key the
   * queue's own cap uses. Read-only; never mutates. 0 when the window has expired or no tombstone exists.
   */
  resurrectionCountForTopic(topicId: number): number {
    const tombstone = this.tombstoneFor(topicStableKey(topicId));
    return tombstone && this.resurrectionWindowFresh(tombstone) ? (tombstone.resurrections ?? 0) : 0;
  }

  /** Record a successful resume (drainer, after spawn verification). */
  recordResumeSuccess(stableKey: string): void {
    if (!this.initialized) return;
    let tombstone = this.tombstoneFor(stableKey);
    if (!tombstone) {
      tombstone = {
        stableKey,
        resurrections: 0,
        windowStartAt: new Date(this.now()).toISOString(),
      };
      this.state.tombstones.push(tombstone);
    }
    tombstone.lastResumeAt = new Date(this.now()).toISOString();
    this.persistInPlace();
  }

  /** Ordered open entries: interactive → job → other, FIFO inside each (R2.5). */
  nextCandidates(): ResumeQueueEntry[] {
    const order: Record<ResumePriorityClass, number> = { interactive: 0, job: 1, other: 2 };
    return this.state.entries
      .filter((e) => e.status === 'queued')
      .sort(
        (a, b) =>
          (order[a.priorityClass] ?? 3) - (order[b.priorityClass] ?? 3) || String(a.queuedAt).localeCompare(String(b.queuedAt)),
      );
  }

  list(): ResumeQueueEntry[] {
    return [...this.state.entries];
  }

  get(id: string): ResumeQueueEntry | undefined {
    return this.state.entries.find((e) => e.id === id);
  }

  /**
   * State transition (persists + audits). The change is staged on a copy of
   * the entry and put into memory only after `persist()` returned `written`;
   * the same result goes to every caller, and only `written` counts as done
   * (D2 "Writes"). Any written transition supersedes a pending follow-up or an
   * unsettled `starting` retry for the entry.
   */
  transition(id: string, status: ResumeEntryStatus, extra?: Partial<ResumeQueueEntry>): TransitionResult {
    return this.transitionInternal(id, status, extra, true);
  }

  private transitionInternal(id: string, status: ResumeEntryStatus, extra: Partial<ResumeQueueEntry> | undefined, auditIt: boolean): TransitionResult {
    const idx = this.state.entries.findIndex((e) => e.id === id);
    if (idx < 0) return 'not-found';
    const prior = this.state.entries[idx];
    const staged: ResumeQueueEntry = { ...prior, status, ...(extra ?? {}) };
    const entries = this.state.entries.slice();
    entries[idx] = staged;
    const r = this.persistState({ ...this.state, entries });
    if (r !== 'written') return r;
    this.state.entries[idx] = staged;
    this.pendingFollowUps.delete(id);
    this.unsettled.delete(id);
    if (staged.status === 'starting') this.attemptIds.set(id, `${id}#${++this.attemptSeq}`);
    if (auditIt) this.audit({ event: 'transition', id, from: prior.status, to: staged.status, attempts: staged.attempts });
    return r;
  }

  /** The id of the current spawn attempt for a `starting` entry (set by the `starting` transition). */
  attemptIdFor(id: string): string | null {
    return this.attemptIds.get(id) ?? null;
  }

  /**
   * The follow-up transition after a spawn (`respawned`, `queued` or
   * `gave-up:*`). If its write fails it is kept in memory, tagged with the
   * spawn attempt, and retried first on later ticks on the write backoff —
   * only while the entry is still `starting` in that same attempt. The entry
   * stays `starting` (never drained again) until a write settles it.
   */
  settleAttempt(id: string, attemptId: string | null, status: ResumeEntryStatus, extra?: Partial<ResumeQueueEntry>): TransitionResult | 'superseded' {
    const e = this.get(id);
    if (!e || e.status !== 'starting' || (attemptId !== null && this.attemptIds.get(id) !== attemptId)) return 'superseded';
    const r = this.transitionInternal(id, status, extra, true);
    if (r !== 'written' && r !== 'not-found') {
      this.pendingFollowUps.set(id, { attemptId: attemptId ?? this.attemptIds.get(id) ?? 'unknown', status, extra });
      this.writeBackoff.armIfIdle(this.now());
      this.audit({ event: 'follow-up-pending', id, to: status, result: r });
    }
    return r;
  }

  /**
   * Operator/API cancel (R2.7). `not-found` / `not-open` for an unknown or
   * already-settled entry; `refused` on a queue that does not hold its lock;
   * otherwise the transition's own result (only `written` cancelled it).
   */
  cancel(id: string): TransitionResult | 'not-open' {
    if (!this.initialized) return 'refused';
    const entry = this.get(id);
    if (!entry) return 'not-found';
    if (entry.status !== 'queued' && entry.status !== 'starting') return 'not-open';
    return this.transition(id, 'cancelled');
  }

  /**
   * Cancel a stopped topic's open entries (D1.5). Each cancellation is staged
   * and kept only when its `persist()` wrote, so `cancelled` counts only
   * transitions that were durably published; a matching entry whose write
   * failed is left exactly as it was and counted in `refused`.
   *
   * A queue that has not acquired its lock answers `unavailable: true` AT ONCE,
   * reading neither the lock nor the state file: a process that does not hold
   * the lock cannot cancel an entry or establish custody, because a holder can
   * enqueue between any check and read.
   *
   * Whenever the result is incomplete (`refused > 0` or `unavailable`), ONE
   * `cancel-by-topic-incomplete` audit row is written per topic and outcome per
   * episode, with a running count.
   */
  cancelByTopic(topicId: number): CancelByTopicResult {
    if (!this.initialized || !this.lockHeld) {
      const result: CancelByTopicResult = { cancelled: 0, refused: 0, unavailable: true };
      this.noteIncompleteCancel(topicId, result);
      return result;
    }
    let cancelled = 0;
    let refused = 0;
    for (const entry of [...this.state.entries]) {
      if (entry.topicId !== topicId || (entry.status !== 'queued' && entry.status !== 'starting')) continue;
      if (this.transition(entry.id, 'cancelled') === 'written') cancelled++;
      else refused++;
    }
    const result: CancelByTopicResult = { cancelled, refused, unavailable: false };
    this.noteIncompleteCancel(topicId, result);
    return result;
  }

  /** One `cancel-by-topic-incomplete` row per (topic, outcome) per episode; at most 256 keys, then one aggregate row. */
  private noteIncompleteCancel(topicId: number, result: CancelByTopicResult): void {
    if (result.refused <= 0 && !result.unavailable) return;
    const topicKey = Number.isSafeInteger(topicId) ? String(topicId) : 'invalid-topic';
    const outcome = result.unavailable ? 'unavailable' : 'refused';
    const dedupeKey = `${topicKey}:${outcome}`;
    if (!this.cancelIncomplete.has(dedupeKey) && this.cancelIncomplete.size >= CANCEL_INCOMPLETE_MAX_KEYS) {
      if (!this.cancelIncompleteOverflowed) {
        this.cancelIncompleteOverflowed = true;
        this.audit({ event: 'cancel-by-topic-incomplete', topicId: null, aggregate: true, keys: this.cancelIncomplete.size });
      }
      return;
    }
    const count = (this.cancelIncomplete.get(dedupeKey) ?? 0) + 1;
    this.cancelIncomplete.set(dedupeKey, count);
    if (count > 1) return;
    this.audit({
      event: 'cancel-by-topic-incomplete',
      topicId: topicKey === 'invalid-topic' ? null : topicId,
      refused: result.refused,
      unavailable: result.unavailable,
      count,
    });
  }

  private endCancelIncompleteEpisode(): void {
    this.cancelIncomplete.clear();
    this.cancelIncompleteOverflowed = false;
  }

  /** Running counts of incomplete per-topic cancels in the current episode (read-only). */
  cancelIncompleteCounts(): Record<string, number> {
    return Object.fromEntries(this.cancelIncomplete);
  }

  /**
   * Requeue clamps (R2.10): eligible from gave-up:* ONLY — never `cancelled`
   * (an operator stop) and refused while paused (callers enforce the 409).
   * Resets attempts and RE-ANCHORS the TTL clock while preserving the original
   * queuedAt for the R2.6 operator-stop / job-ran-since checks. Requeueing a
   * gave-up:resurrection-cap entry grants exactly ONE audited override. A write
   * that does not land answers `persist-failed` and changes nothing.
   */
  requeue(id: string): { ok: boolean; why?: string } {
    if (!this.initialized) return { ok: false, why: 'queue-disabled' };
    if (this.state.paused) return { ok: false, why: 'queue-paused' };
    const entry = this.get(id);
    if (!entry) return { ok: false, why: 'not-found' };
    if (!entry.status.startsWith('gave-up:')) return { ok: false, why: 'not-gave-up' };
    const wasCap = entry.status === 'gave-up:resurrection-cap';
    const r = this.transition(id, 'queued', {
      attempts: 0,
      requeuedAt: new Date(this.now()).toISOString(),
      nextAttemptAt: undefined,
      pressureStarved: false,
    });
    if (r !== 'written') return { ok: false, why: 'persist-failed' };
    if (wasCap) {
      // The requeue itself IS the one audited override (it bypasses the
      // considerEnqueue cap check); the next re-reap re-caps (R2.10).
      this.audit({ event: 'resurrection-override-granted', stableKey: entry.stableKey, id });
    }
    return { ok: true };
  }

  /**
   * Queue-global pause (R2.7): entries keep their states; TTLs freeze.
   *
   * Only the deliberate `autonomous stop-all` calls this now: a one-conversation
   * emergency stop never pauses the queue (reaper-open-work-revival-cmt2813 D1).
   *
   * UPGRADE-ON-DELIBERATE-HALT (resume-queue-stale-emergency-pause.md): a
   * deliberate, non-auto-resumable reason upgrades an existing auto-resumable
   * (legacy emergency) pause in place, so the legacy-pause lift never releases
   * a stop-all. The reverse stays a no-op.
   *
   * On a queue that does not hold its lock this writes nothing and keeps no
   * pending pause (`not-applied`): the queue is not paused when it comes back
   * (D3; applying the halt at re-acquire is CMT-2934). If the write fails on a
   * holding queue the pause holds in memory and is retried (`memory-only`).
   */
  pause(reason: string): PauseOutcome {
    if (!this.initialized) {
      this.audit({ event: 'pause-not-applied', reason: auditField(reason) });
      return 'not-applied';
    }
    if (this.state.paused) {
      const currentAutoResumable = isAutoResumableEmergencyPauseReason(this.state.pauseReason);
      const incomingAutoResumable = isAutoResumableEmergencyPauseReason(reason);
      // Only upgrade: auto-resumable (current) → deliberate halt (incoming).
      if (currentAutoResumable && !incomingAutoResumable) {
        const priorReason = this.state.pauseReason;
        this.state.pauseReason = reason;
        // pausedAt is NOT advanced — the freeze clock is continuous.
        const r = this.persistInPlace();
        this.audit({ event: 'pause-upgraded', from: priorReason, to: reason, result: r });
        return r === 'written' ? 'written' : 'memory-only';
      }
      return 'unchanged';
    }
    this.state.paused = true;
    this.state.pausedAt = new Date(this.now()).toISOString();
    this.state.pauseReason = reason;
    const r = this.persistInPlace();
    this.audit({ event: 'paused', reason, result: r });
    return r === 'written' ? 'written' : 'memory-only';
  }

  /**
   * Explicit unpause lever (R2.7) — accumulates the pause into frozenMs. The
   * in-memory pause is cleared BEFORE the write (D3: an explicit resume settles
   * a memory-only stop-all as resumed), and a failed write is retried on the
   * write backoff (`io-failed` is returned so the route answers retryable).
   * A pause still carrying the legacy emergency reason is released through the
   * D1.7 lift instead, with its per-entry credit in the same write, so a lift
   * still pending is completed here and never credits twice.
   */
  unpause(): UnpauseOutcome {
    if (!this.initialized) return 'not-applied';
    if (!this.state.paused) return 'not-paused';
    if (this.state.pauseReason === LEGACY_EMERGENCY_PAUSE_REASON) {
      this.liftLegacyEmergencyPause();
      return this.legacyLiftPendingFlag ? (this.persistFailingFlag ? 'io-failed' : 'refused') : 'written';
    }
    const parsedPausedAt = this.state.pausedAt ? Date.parse(this.state.pausedAt) : NaN;
    const pausedMs = Number.isFinite(parsedPausedAt) ? Math.max(0, this.now() - parsedPausedAt) : 0;
    this.state = {
      ...this.state,
      paused: false,
      pausedAt: undefined,
      pauseReason: undefined,
      entries: this.state.entries.map((entry) =>
        entry.status === 'queued' || entry.status === 'starting'
          ? { ...entry, frozenMs: (entry.frozenMs ?? 0) + pausedMs }
          : entry),
    };
    const r = this.persistInPlace();
    this.audit({ event: 'unpaused', pausedMs, result: r });
    return r;
  }

  pauseInfo(): { paused: boolean; pausedAt?: string; reason?: string } {
    return { paused: this.state.paused, pausedAt: this.state.pausedAt, reason: this.state.pauseReason };
  }

  /**
   * TTL sweep (R2.9): INCIDENT-AGE semantics — wall clock since
   * max(queuedAt, requeuedAt), minus operator-pause freeze, NOT frozen by
   * pressure. No sweep while paused.
   */
  expireTtl(pressureCalm: boolean): ResumeQueueEntry[] {
    if (this.state.paused || !this.initialized) return [];
    const expired: ResumeQueueEntry[] = [];
    const ttlMs = this.cfg.entryTtlHours * 3600_000;
    for (const entry of this.state.entries) {
      if (entry.status !== 'queued') continue;
      const anchor = Date.parse(entry.requeuedAt ?? entry.queuedAt);
      const ageMs = this.now() - anchor - (entry.frozenMs ?? 0);
      if (ageMs > ttlMs) {
        entry.pressureStarved = !pressureCalm;
        entry.status = 'gave-up:ttl';
        expired.push(entry);
        this.audit({ event: 'ttl-expired', id: entry.id, pressureStarved: entry.pressureStarved, ageMs });
      }
    }
    if (expired.length > 0) this.persistInPlace();
    return expired;
  }

  // ── Reads while disabled (D3) ──────────────────────────────────────────

  /**
   * Side-effect-free read of the state file through the shared bounded reader
   * (5 MB cap) and the shared decoder. Never copies a corrupt file aside,
   * never raises, never touches memory.
   */
  private readOnDisk(): OnDiskView {
    const r = readFileBounded(this.statePath, STATE_READ_CAP);
    if (r.kind === 'missing') return { kind: 'missing' };
    if (r.kind === 'unavailable') return { kind: 'unreadable', reason: 'unavailable' };
    if (r.kind === 'oversized') return { kind: 'unreadable', reason: 'oversized' };
    const d = decodeResumeQueueState(r.raw);
    if (!d.ok) return { kind: 'unreadable', reason: d.reason };
    return { kind: 'ok', state: d.state, invalidCount: d.invalidEntries.length };
  }

  /** GET's view: re-parsed at most once every 10 s per process, re-read when that snapshot expires. */
  private cachedOnDisk(): { view: OnDiskView; asOf: string } {
    const now = this.now();
    if (!this.diskSnapshotCache || now - this.diskSnapshotCache.at >= DISK_SNAPSHOT_TTL_MS) {
      this.diskSnapshotCache = { at: now, view: this.readOnDisk() };
    }
    return { view: this.diskSnapshotCache.view, asOf: new Date(this.diskSnapshotCache.at).toISOString() };
  }

  /**
   * The Chief of Staff's `resumeQueueHolds` (D3): only `queued` and
   * `starting` entries hold a topic. On a queue that has never initialized it
   * does a FRESH read (never GET's 10-second snapshot) and applies the same
   * rule; an unreadable, oversized or unparseable file — or any invalid entry —
   * holds every topic. A missing file holds nothing.
   */
  chiefOfStaffHolds(topicId: number): boolean {
    if (this.initialized) {
      if (this.invalidEntries.length > 0) return true;
      return this.state.entries.some((e) => e.topicId === topicId && (e.status === 'queued' || e.status === 'starting'));
    }
    const view = this.readOnDisk();
    if (view.kind === 'missing') { this.chiefOfStaffHoldReason = null; return false; }
    if (view.kind === 'unreadable') {
      this.chiefOfStaffHoldReason = view.reason === 'oversized' ? 'state-oversized' : 'state-unreadable';
      this.reportDegradationOnce('resume-queue.chief-of-staff-hold', `The revival queue's saved list could not be read (${view.reason}); the Chief of Staff treats every conversation as held.`);
      return true;
    }
    this.chiefOfStaffHoldReason = null;
    this.endDegradationEpisode('resume-queue.chief-of-staff-hold');
    if (view.invalidCount > 0) return true;
    return view.state.entries.some((e) => e.topicId === topicId && (e.status === 'queued' || e.status === 'starting'));
  }

  /** Snapshot for the API surface (R2.10), with the D3 fields while disabled. */
  snapshot(): {
    paused: boolean;
    pauseReason?: string;
    disabled: string | null;
    dryRun: boolean;
    entries: ResumeQueueEntry[];
    tombstones: ResurrectionTombstone[];
    refusedWhileDisabled: number;
    persistFailing: boolean;
    entriesUnloaded?: true;
    onDiskEntryCount?: number | null;
    onDiskPaused?: boolean | null;
    onDiskPauseReason?: 'message-sentinel emergency stop' | 'autonomous stop-all' | 'other' | null;
    unreadable?: true;
    reason?: string;
    asOf?: string;
    chiefOfStaffHold?: 'state-unreadable' | 'state-oversized';
  } {
    const base = {
      paused: this.state.paused,
      pauseReason: this.state.pauseReason,
      disabled: this.disabledReason,
      dryRun: this.cfg.dryRun,
      entries: this.list(),
      tombstones: [...this.state.tombstones],
      refusedWhileDisabled: this.refusedWhileDisabled,
      persistFailing: this.persistFailingFlag,
    };
    if (this.initialized) return base;
    const { view, asOf } = this.cachedOnDisk();
    const disk = view.kind === 'ok'
      ? {
          onDiskEntryCount: view.state.entries.length + view.invalidCount,
          onDiskPaused: view.state.paused,
          onDiskPauseReason: view.state.paused ? mapOnDiskPauseReason(view.state.pauseReason) : null,
        }
      : view.kind === 'missing'
        ? { onDiskEntryCount: 0, onDiskPaused: false, onDiskPauseReason: null }
        : { onDiskEntryCount: null, onDiskPaused: null, onDiskPauseReason: null, unreadable: true as const, reason: view.reason };
    return {
      ...base,
      entriesUnloaded: true as const,
      ...disk,
      asOf,
      ...(this.chiefOfStaffHoldReason ? { chiefOfStaffHold: this.chiefOfStaffHoldReason } : {}),
    };
  }

  /** OWNERSHIP predicate — true when a LIVE (non-dry-run) queued entry exists
   *  for this tmux session, REGARDLESS of pause state. Intentionally
   *  paused-BLIND (honest-session-state-surfaces Finding (c)). False while the
   *  queue is not initialized, as today. */
  hasLiveQueuedEntryFor(tmuxSession: string): boolean {
    if (this.cfg.dryRun || !this.initialized || this.disabledReason || !this.cfg.enabled) return false;
    return this.state.entries.some(
      (e) => e.tmuxSession === tmuxSession && (e.status === 'queued' || e.status === 'starting'),
    );
  }

  /** CLAIMABILITY predicate — a live queued entry exists AND the queue is NOT
   *  paused (a revival will actually happen soon). (honest-session-state-surfaces Finding (c).) */
  hasClaimableQueuedEntryFor(tmuxSession: string): boolean {
    return this.hasLiveQueuedEntryFor(tmuxSession) && !this.isPaused();
  }
}
