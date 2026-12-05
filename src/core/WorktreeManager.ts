/**
 * WorktreeManager — Topic-bound parallel-dev isolation (PARALLEL-DEV-ISOLATION-SPEC.md iter 4).
 *
 * Source of truth for: topic→worktree bindings, exclusive locks, fencing tokens,
 * commit-trailer signing, force-take protocol, state reconciliation matrix.
 *
 * Two storage layers:
 *   - Machine-local (gitignored): bindings, locks, fencing, binding-history.db, snapshots/
 *   - Git-synced (signed): topic-branch-map (path-free), binding-history-log.jsonl
 *
 * Authority model:
 *   - Local advisory: pre-commit gate (cwd-vs-binding, lock-owner)
 *   - Local authoritative-on-trailer: commit-msg hook (Ed25519 sign tree+nonce+parent)
 *   - Origin authoritative: GitHub Repository Ruleset + workflow check (Ed25519 verify offline)
 *
 * Same-topic concurrency: EXCLUSIVE — one session per topic worktree.
 */

import { traceStudioSync } from '../monitoring/StudioServingTrace.js';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { SafeGitExecutor, type SafeGitOptions } from './SafeGitExecutor.js';
import { isInstarSourceTree } from './SourceTreeGuard.js';

const execFileAsync = promisify(execFile);

// ── Types ────────────────────────────────────────────────────────────

export type WorktreeMode = 'dev' | 'read-only' | 'doc-fix' | 'platform';

export interface WorktreeBinding {
  topicId: number | 'platform';
  slug: string;
  branch: string;
  worktreePath: string;
  mode: WorktreeMode;
  status: 'active' | 'merged' | 'abandoned' | 'lost' | 'quarantined';
  createdAt: string;
  createdBy: string; // sessionId
  machineId: string;
  fencingToken: string; // "<machineId>:<counter>"
  serverSignature: string;
}

export interface SessionLock {
  schema: 'v2';
  machineId: string;
  bootId: string;
  pid: number;
  processStartTime: number;
  sessionId: string;
  fencingToken: string;
  topicId: number | 'platform';
  acquiredAt: string;
  heartbeatAt: string;
  serverSignature: string;
}

export interface ResolveResult {
  cwd: string;
  branch: string;
  fencingToken: string;
  sessionContextPath: string;
  mode: WorktreeMode;
  binding: WorktreeBinding;
}

export interface SignedTrailerResult {
  trailers: string[]; // 9 trailer lines, ready to feed `git interpret-trailers`
  nonce: string;
  issued: number;
  maxPushDelay: number;
  keyVersion: number;
}

export interface WorktreeManagerOptions {
  projectDir: string;
  stateDir: string; // typically `<projectDir>/.instar`
  signingKey: { privateKeyPem: string; publicKeyPem: string; keyVersion: number };
  hmacKey: Buffer;
  machineId: string;
  bootId: string;
  repoOriginUrl: string;
  fsTypeProbe?: () => Promise<FsType>; // injected for tests
  maxPushDelaySeconds?: number; // default 7d
}

type FsType = 'apfs' | 'btrfs' | 'xfs' | 'ext4' | 'hfs+' | 'ntfs' | 'tmpfs' | 'unknown';

// ── Constants ────────────────────────────────────────────────────────

const SCHEMA_BINDINGS = 'v1';
const SCHEMA_LOCK = 'v2';
const DEFAULT_MAX_PUSH_DELAY_S = 7 * 24 * 3600;
const TRAILER_NONCE_BYTES = 16;
const HEARTBEAT_STALE_MS = 60_000;
/** Written inside a node_modules copied by fastCopyDeps (topic-worktree-reclaim C). */
export const DEPS_COPY_MARKER = '.instar-deps-copy';
const FORCE_TAKE_TIMEOUT_MS = 10_000;
const MAX_ACTIVE_BINDINGS = 30;
/**
 * Time allowed for the git steps that check out a whole tree. They run off the
 * event loop, so a slow one delays only the session waiting for its workspace.
 * `worktree add` had 30 s while it ran synchronously; a busy disk can take
 * longer for a large checkout, and failing the spawn at 30 s helps nobody.
 */
export const HEAVY_GIT_TIMEOUT_MS = { worktreeAdd: 120_000, clone: 120_000 } as const;

// File modes
const SECURE_FILE_MODE = 0o600;

// ── Helpers ──────────────────────────────────────────────────────────

function slugify(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30) || 'topic';
}

function sanitizeTopicId(topicId: unknown): number | 'platform' {
  if (topicId === 'platform') return 'platform';
  const n = Number(topicId);
  if (!Number.isInteger(n) || n <= 0 || n > 1e12) {
    throw new Error(`Invalid topicId: ${String(topicId)} — must be positive integer or "platform"`);
  }
  return n;
}

function detectBootId(): string {
  try {
    if (process.platform === 'darwin') {
      return execFileSync('sysctl', ['-n', 'kern.boottime'], { encoding: 'utf-8', timeout: 2000 }).trim();
    }
    if (process.platform === 'linux') {
      return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf-8').trim();
    }
    if (process.platform === 'win32') {
      return execFileSync('wmic', ['os', 'get', 'lastbootuptime'], { encoding: 'utf-8', timeout: 2000 }).trim();
    }
  } catch {
    /* @silent-fallback-ok */
  }
  return `unknown:${process.pid}`;
}

async function detectFsType(workingPath: string): Promise<FsType> {
  try {
    if (process.platform === 'darwin') {
      const { stdout } = await execFileAsync('df', ['-T', 'apfs,hfs', workingPath], { timeout: 3000 });
      if (stdout.includes('apfs')) return 'apfs';
      if (stdout.includes('hfs')) return 'hfs+';
      return 'unknown';
    }
    if (process.platform === 'linux') {
      const { stdout } = await execFileAsync('stat', ['-f', '-c', '%T', workingPath], { timeout: 3000 });
      const t = stdout.trim().toLowerCase();
      if (t.includes('btrfs')) return 'btrfs';
      if (t.includes('xfs')) return 'xfs';
      if (t.includes('ext')) return 'ext4';
      if (t.includes('tmpfs')) return 'tmpfs';
      return 'unknown';
    }
    if (process.platform === 'win32') return 'ntfs';
  } catch {
    /* @silent-fallback-ok */
  }
  return 'unknown';
}

// ── WorktreeManager ──────────────────────────────────────────────────

export class WorktreeManager extends EventEmitter {
  private opts: Required<Omit<WorktreeManagerOptions, 'fsTypeProbe'>> & { fsTypeProbe: (p: string) => Promise<FsType> };

  // In-memory state (mirrors machine-local files)
  private bindings: Map<string, WorktreeBinding> = new Map(); // key = `${topicId}:${mode}`
  private locks: Map<string, SessionLock> = new Map(); // key = worktreePath
  private fencingCounter: Map<string, number> = new Map(); // machineId → counter
  /**
   * Binding creations in progress, by binding key. Creation awaits git and a
   * dependency copy, so two resolves for one topic can overlap; the second
   * joins the first's creation, where it used to start a second `git worktree
   * add` on the same path.
   */
  private creatingBindings: Map<string, Promise<WorktreeBinding>> = new Map();

  private bindingsFile: string;
  private fencingFile: string;
  private bindingHistoryLog: string;
  private worktreesRoot: string;
  private snapshotsDir: string;
  private quarantineDir: string;

  constructor(options: WorktreeManagerOptions) {
    super();
    const stateDir = options.stateDir;
    this.opts = {
      ...options,
      maxPushDelaySeconds: options.maxPushDelaySeconds ?? DEFAULT_MAX_PUSH_DELAY_S,
      fsTypeProbe: options.fsTypeProbe ?? detectFsType,
    };

    const localStateDir = path.join(stateDir, 'local-state');
    const stateSyncDir = path.join(stateDir, 'state');
    this.bindingsFile = path.join(localStateDir, 'topic-worktree-bindings.json');
    this.fencingFile = path.join(localStateDir, 'fencing.json');
    this.bindingHistoryLog = path.join(stateSyncDir, 'binding-history-log.jsonl');
    this.worktreesRoot = path.join(stateDir, 'worktrees');
    this.snapshotsDir = path.join(this.worktreesRoot, '.snapshots');
    this.quarantineDir = path.join(this.worktreesRoot, '.quarantine');
  }

  /**
   * Load persistent state from disk. Idempotent.
   */
  initialize(): void {
    fs.mkdirSync(this.worktreesRoot, { recursive: true });
    fs.mkdirSync(this.snapshotsDir, { recursive: true });
    fs.mkdirSync(this.quarantineDir, { recursive: true });
    fs.mkdirSync(path.dirname(this.bindingsFile), { recursive: true });
    fs.mkdirSync(path.dirname(this.bindingHistoryLog), { recursive: true });

    this.loadBindings();
    this.loadFencing();
    this.loadLocks();
  }

  // ── Bindings I/O ───────────────────────────────────────────────────

  private loadBindings(): void {
    if (!fs.existsSync(this.bindingsFile)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.bindingsFile, 'utf-8'));
      if (raw.schema !== SCHEMA_BINDINGS) {
        throw new Error(`Bindings schema mismatch: ${raw.schema} ≠ ${SCHEMA_BINDINGS}`);
      }
      for (const b of raw.bindings ?? []) {
        if (!this.verifySignature(b)) {
          this.emit('tamper', { kind: 'binding', binding: b });
          continue;
        }
        this.bindings.set(this.bindingKey(b.topicId, b.mode), b);
      }
    } catch (err) {
      this.emit('error', new Error(`Failed to load bindings: ${(err as Error).message}`));
    }
  }

  private saveBindings(): void {
    const tmp = `${this.bindingsFile}.tmp`;
    const data = {
      schema: SCHEMA_BINDINGS,
      bindings: [...this.bindings.values()],
    };
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: SECURE_FILE_MODE });
    fs.renameSync(tmp, this.bindingsFile);
  }

  private loadFencing(): void {
    if (!fs.existsSync(this.fencingFile)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.fencingFile, 'utf-8'));
      // verify HMAC over each {machineId, counter}
      for (const [machineId, entry] of Object.entries(raw.counters ?? {})) {
        const e = entry as { counter: number; signature: string };
        const want = this.hmacHex(`fencing:${machineId}:${e.counter}`);
        if (want === e.signature) {
          this.fencingCounter.set(machineId, e.counter);
        } else {
          this.emit('tamper', { kind: 'fencing', machineId });
        }
      }
    } catch (err) {
      this.emit('error', new Error(`Failed to load fencing: ${(err as Error).message}`));
    }
  }

  private saveFencing(): void {
    const counters: Record<string, { counter: number; signature: string }> = {};
    for (const [machineId, counter] of this.fencingCounter) {
      counters[machineId] = { counter, signature: this.hmacHex(`fencing:${machineId}:${counter}`) };
    }
    const tmp = `${this.fencingFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ schema: 'v1', counters }, null, 2), { mode: SECURE_FILE_MODE });
    fs.renameSync(tmp, this.fencingFile);
  }

  private loadLocks(): void {
    // Walk worktrees/ for .session.lock files
    if (!fs.existsSync(this.worktreesRoot)) return;
    for (const entry of fs.readdirSync(this.worktreesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const lockFile = path.join(this.worktreesRoot, entry.name, '.session.lock');
      if (!fs.existsSync(lockFile)) continue;
      try {
        const lock = JSON.parse(fs.readFileSync(lockFile, 'utf-8')) as SessionLock;
        if (this.verifyLockSignature(lock)) {
          this.locks.set(path.join(this.worktreesRoot, entry.name), lock);
        }
      } catch {
        /* @silent-fallback-ok */
      }
    }
  }

  // ── Signing ────────────────────────────────────────────────────────

  private hmacHex(input: string): string {
    return crypto.createHmac('sha256', this.opts.hmacKey).update(input).digest('hex');
  }

  private signBinding(b: Omit<WorktreeBinding, 'serverSignature'>): WorktreeBinding {
    const payload = `binding:${b.topicId}:${b.branch}:${b.worktreePath}:${b.mode}:${b.machineId}:${b.fencingToken}:${b.createdAt}:${b.createdBy}:${b.status}`;
    return { ...b, serverSignature: this.hmacHex(payload) };
  }

  private verifySignature(b: WorktreeBinding): boolean {
    if (!b.serverSignature) return false;
    const payload = `binding:${b.topicId}:${b.branch}:${b.worktreePath}:${b.mode}:${b.machineId}:${b.fencingToken}:${b.createdAt}:${b.createdBy}:${b.status}`;
    return this.hmacHex(payload) === b.serverSignature;
  }

  private signLock(lock: Omit<SessionLock, 'serverSignature'>): SessionLock {
    const payload = `lock:${lock.machineId}:${lock.bootId}:${lock.pid}:${lock.processStartTime}:${lock.sessionId}:${lock.fencingToken}:${lock.topicId}:${lock.acquiredAt}:${lock.heartbeatAt}`;
    return { ...lock, serverSignature: this.hmacHex(payload) };
  }

  private verifyLockSignature(lock: SessionLock): boolean {
    if (!lock.serverSignature) return false;
    const payload = `lock:${lock.machineId}:${lock.bootId}:${lock.pid}:${lock.processStartTime}:${lock.sessionId}:${lock.fencingToken}:${lock.topicId}:${lock.acquiredAt}:${lock.heartbeatAt}`;
    return this.hmacHex(payload) === lock.serverSignature;
  }

  // ── Fencing tokens ─────────────────────────────────────────────────

  private nextFencingToken(): string {
    const machineId = this.opts.machineId;
    const current = this.fencingCounter.get(machineId) ?? 0;
    const next = current + 1;
    this.fencingCounter.set(machineId, next);
    this.saveFencing();
    return `${machineId}:${next}`;
  }

  // ── Resolve / spawn-time entry point ───────────────────────────────

  /**
   * Atomically: ensure binding for (topicId, mode) exists, ensure worktree exists,
   * acquire exclusive lock, return the cwd to spawn into.
   *
   * Throws on lock contention with `code: 'LOCK_HELD'`.
   */
  async resolve(args: {
    topicId: number | 'platform';
    mode: WorktreeMode;
    sessionId: string;
    pid: number;
    processStartTime: number;
    slug?: string; // for first-time binding
  }): Promise<ResolveResult> {
    const topicId = sanitizeTopicId(args.topicId);
    const slug = args.slug ? slugify(args.slug) : `topic-${topicId}`;
    const key = this.bindingKey(topicId, args.mode);

    let binding = this.bindings.get(key);
    if (!binding) {
      let creating = this.creatingBindings.get(key);
      if (!creating) {
        creating = this.createBinding({ topicId, mode: args.mode, slug, sessionId: args.sessionId })
          .finally(() => { this.creatingBindings.delete(key); });
        this.creatingBindings.set(key, creating);
      }
      binding = await creating;
    }

    // Lock-acquire
    const existingLock = this.locks.get(binding.worktreePath);
    if (existingLock && this.isLockLive(existingLock)) {
      const ageMs = Date.now() - new Date(existingLock.heartbeatAt).getTime();
      const err: any = new Error(`Lock held by session ${existingLock.sessionId} (machine ${existingLock.machineId}, age ${ageMs}ms)`);
      err.code = 'LOCK_HELD';
      err.holder = { sessionId: existingLock.sessionId, machineId: existingLock.machineId, ageMs };
      throw err;
    }

    const fencingToken = this.nextFencingToken();
    const now = new Date().toISOString();
    const lock = this.signLock({
      schema: SCHEMA_LOCK,
      machineId: this.opts.machineId,
      bootId: this.opts.bootId,
      pid: args.pid,
      processStartTime: args.processStartTime,
      sessionId: args.sessionId,
      fencingToken,
      topicId,
      acquiredAt: now,
      heartbeatAt: now,
    });
    this.writeLockAtomic(binding.worktreePath, lock);
    this.locks.set(binding.worktreePath, lock);

    // Update binding fencing token
    binding = this.signBinding({ ...binding, fencingToken });
    this.bindings.set(key, binding);
    this.saveBindings();

    // Write session-context.json
    const sessionContextPath = path.join(binding.worktreePath, '.instar', 'session-context.json');
    fs.mkdirSync(path.dirname(sessionContextPath), { recursive: true });
    const ctx = {
      schema: 'v1',
      sessionId: args.sessionId,
      topicId,
      mode: args.mode,
      branch: binding.branch,
      fencingToken,
      worktreePath: binding.worktreePath,
      machineId: this.opts.machineId,
      uid: process.getuid?.() ?? 0,
      pid: args.pid,
      issuedAt: now,
    };
    const ctxSig = this.hmacHex(`session-context:${JSON.stringify(ctx)}`);
    fs.writeFileSync(
      sessionContextPath,
      JSON.stringify({ ...ctx, serverSignature: ctxSig }, null, 2),
      { mode: SECURE_FILE_MODE },
    );

    this.emit('lock:acquired', { binding, lock });
    return {
      cwd: binding.worktreePath,
      branch: binding.branch,
      fencingToken,
      sessionContextPath,
      mode: args.mode,
      binding,
    };
  }

  /** This machine's id as WorktreeManager writes it into bindings and history. */
  get machineId(): string { return this.opts.machineId; }

  /**
   * Release every lock this machine holds for an ended session (topic-worktree-reclaim A).
   * Called on sessionComplete AND sessionKilled; nothing called release() before, so every
   * lock file stayed on disk forever. Returns how many were released.
   */
  releaseForSession(sessionId: string): number {
    let released = 0;
    for (const [worktreePath, lock] of [...this.locks]) {
      if (lock.sessionId !== sessionId || lock.machineId !== this.opts.machineId) continue;
      try {
        SafeFsExecutor.safeUnlinkSync(path.join(worktreePath, '.session.lock'), { operation: 'src/core/WorktreeManager.ts:releaseForSession' });
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
          // Not released: keep it in the map so the next start's orphan release retries it.
          console.warn(`[worktrees] could not release lock ${worktreePath}: ${(err as NodeJS.ErrnoException)?.code ?? String(err)}`);
          continue;
        }
      }
      this.locks.delete(worktreePath);
      this.emit('lock:released', { worktreePath, sessionId });
      released++;
    }
    return released;
  }

  /**
   * At start: release this machine's locks whose session has no running record. A session
   * that survives a server restart still signs through its loaded lock (signTrailer reads
   * the map without a liveness check), so liveness cannot decide; the session record can.
   * `isRunning` returns null when the records cannot be read, and then nothing is released.
   * `paneCwds` lists every live tmux pane's working directory; a lock whose worktree has a
   * pane inside it is kept whatever the record says (Verify the State, not the record alone).
   * null pane state releases nothing.
   */
  releaseOrphanedLocks(isRunning: (sessionId: string) => boolean | null, paneCwds: string[] | null): number {
    if (paneCwds === null) return 0; // live state unknown: release nothing
    const real = (p: string): string => { try { return fs.realpathSync(p); } catch { return p; } }; // @silent-fallback-ok — unresolvable ⇒ compare the literal path
    // Compare both spellings of each side: a pane folder that no longer exists cannot be resolved.
    const panes = paneCwds.flatMap((c) => [c, real(c)]);
    const active = (worktreePath: string): boolean => [worktreePath, real(worktreePath)].some((w) => panes.some((c) => c === w || c.startsWith(w + path.sep)));
    const verdicts = new Map<string, boolean>();
    for (const [worktreePath, lock] of this.locks) {
      if (lock.machineId !== this.opts.machineId) continue;
      if (active(worktreePath)) { verdicts.set(lock.sessionId, true); continue; }
      if (verdicts.has(lock.sessionId)) continue;
      const running = isRunning(lock.sessionId);
      if (running === null) return 0; // records unreadable: release nothing
      verdicts.set(lock.sessionId, running);
    }
    let released = 0;
    for (const [sessionId, running] of verdicts) if (!running) released += this.releaseForSession(sessionId);
    return released;
  }

  /**
   * Release the lock held by (sessionId, fencingToken). No-op if not the holder.
   */
  release(args: { sessionId: string; fencingToken: string }): { released: boolean } {
    for (const [worktreePath, lock] of this.locks) {
      if (lock.sessionId === args.sessionId && lock.fencingToken === args.fencingToken) {
        this.locks.delete(worktreePath);
        const lockFile = path.join(worktreePath, '.session.lock');
        try { SafeFsExecutor.safeUnlinkSync(lockFile, { operation: 'src/core/WorktreeManager.ts:433' }); } catch { /* @silent-fallback-ok */ }
        this.emit('lock:released', { worktreePath, sessionId: args.sessionId });
        return { released: true };
      }
    }
    return { released: false };
  }

  /**
   * Server-stamped heartbeat. Validates fencing token before accepting.
   */
  heartbeat(args: { sessionId: string; fencingToken: string }): { ok: boolean; reason?: string } {
    for (const [worktreePath, lock] of this.locks) {
      if (lock.sessionId === args.sessionId) {
        if (lock.fencingToken !== args.fencingToken) {
          return { ok: false, reason: 'fencing-token-superseded' };
        }
        const now = new Date().toISOString();
        const updated = this.signLock({ ...lock, heartbeatAt: now });
        this.writeLockAtomic(worktreePath, updated);
        this.locks.set(worktreePath, updated);
        return { ok: true };
      }
    }
    return { ok: false, reason: 'no-such-session' };
  }

  /**
   * Force-take an existing lock (per spec section "Force-take protocol iter 4").
   * Performs FS snapshot + scoped stash (no --include-ignored), then bumps fencing token.
   */
  async forceTake(args: {
    topicId: number | 'platform';
    mode: WorktreeMode;
    bySessionId: string;
    pid: number;
    processStartTime: number;
  }): Promise<{ snapshotPath: string; stashRef: string | null; previousLock: SessionLock | null }> {
    const key = this.bindingKey(args.topicId, args.mode);
    const binding = this.bindings.get(key);
    if (!binding) throw new Error(`No binding for ${args.topicId}/${args.mode}`);

    const previousLock = this.locks.get(binding.worktreePath) ?? null;

    // FS snapshot tarball (excluding obvious build dirs; .env preserved)
    const snapshotPath = path.join(
      this.snapshotsDir,
      `${path.basename(binding.worktreePath)}-${Date.now()}.tar.zst`,
    );
    await this.snapshotWorktree(binding.worktreePath, snapshotPath);

    // git stash --include-untracked (NOT --include-ignored — would bloat .git/objects)
    let stashRef: string | null = null;
    try {
      const { stdout } = await execFileAsync(
        'git',
        ['-C', binding.worktreePath, 'stash', 'push', '--include-untracked',
         '-m', `instar-force-take from ${previousLock?.sessionId ?? '<none>'} by ${args.bySessionId} at ${new Date().toISOString()}`],
        { timeout: FORCE_TAKE_TIMEOUT_MS },
      );
      const refMatch = stdout.match(/stash@\{\d+\}/);
      if (refMatch) stashRef = refMatch[0];
    } catch {
      // stash may fail on a clean tree — that's ok
    }

    if (
      previousLock &&
      previousLock.machineId === this.opts.machineId &&
      previousLock.bootId === this.opts.bootId &&
      previousLock.pid !== process.pid // never SIGTERM ourselves
    ) {
      try { process.kill(previousLock.pid, 'SIGTERM'); } catch { /* @silent-fallback-ok */ }
    }

    this.locks.delete(binding.worktreePath);
    try { SafeFsExecutor.safeUnlinkSync(path.join(binding.worktreePath, '.session.lock'), { operation: 'src/core/WorktreeManager.ts:510' }); } catch { /* @silent-fallback-ok */ }

    this.appendHistoryEvent({
      kind: 'force-take',
      topicId: args.topicId,
      bySessionId: args.bySessionId,
      previousSessionId: previousLock?.sessionId ?? null,
      snapshotPath,
      stashRef,
    });

    this.emit('force-take', { binding, snapshotPath, stashRef, previousLock });
    return { snapshotPath, stashRef, previousLock };
  }

  // ── Trailer signing (commit-msg path) ──────────────────────────────

  /**
   * Issue a signed trailer set for a new commit.
   * The hook calls this after computing treeHash + parents.
   */
  signTrailer(args: {
    sessionId: string;
    fencingToken: string;
    treeHash: string;
    parents: string[];
  }): SignedTrailerResult {
    // Validate session lock is current
    let binding: WorktreeBinding | null = null;
    let lock: SessionLock | null = null;
    for (const [worktreePath, l] of this.locks) {
      if (l.sessionId === args.sessionId && l.fencingToken === args.fencingToken) {
        lock = l;
        for (const b of this.bindings.values()) {
          if (b.worktreePath === worktreePath) { binding = b; break; }
        }
        break;
      }
    }
    if (!lock || !binding) throw new Error('No matching lock for session/fencingToken');

    const nonce = crypto.randomBytes(TRAILER_NONCE_BYTES).toString('base64url');
    const issued = Math.floor(Date.now() / 1000);
    const maxPushDelay = this.opts.maxPushDelaySeconds;
    const keyVersion = this.opts.signingKey.keyVersion;

    const payload = [
      args.treeHash,
      String(binding.topicId),
      args.sessionId,
      nonce,
      args.parents.join(','),
      String(issued),
      String(maxPushDelay),
      String(keyVersion),
      this.opts.repoOriginUrl,
    ].join('|');

    const signature = crypto.sign(null, Buffer.from(crypto.createHash('sha256').update(payload).digest()), {
      key: this.opts.signingKey.privateKeyPem,
    }).toString('base64url');

    const trailers = [
      `Instar-Topic-Id: ${binding.topicId}`,
      `Instar-Session: ${args.sessionId}`,
      `Instar-Worktree-Branch: ${binding.branch}`,
      `Instar-Trailer-Nonce: ${nonce}`,
      `Instar-Trailer-Parent: ${args.parents.join(',')}`,
      `Instar-Trailer-Issued: ${issued}`,
      `Instar-Trailer-MaxPushDelay: ${maxPushDelay}`,
      `Instar-Trailer-KeyVersion: ${keyVersion}`,
      `Instar-Trailer-Sig: ${signature}`,
    ];

    this.appendHistoryEvent({
      kind: 'trailer-issued',
      topicId: binding.topicId,
      sessionId: args.sessionId,
      treeHash: args.treeHash,
      parents: args.parents,
      nonce,
      issued,
    });

    return { trailers, nonce, issued, maxPushDelay, keyVersion };
  }

  /**
   * Verify a trailer set (used by GH check via /gh-check/verify-nonce).
   * Returns ok plus a reason on failure (uniform error for oracle protection).
   */
  verifyTrailer(args: {
    trailers: Record<string, string>;
    pushReceivedAt?: number;
  }): { ok: boolean; reason?: string } {
    const t = args.trailers;
    const required = [
      'Instar-Topic-Id', 'Instar-Session', 'Instar-Worktree-Branch',
      'Instar-Trailer-Nonce', 'Instar-Trailer-Parent', 'Instar-Trailer-Issued',
      'Instar-Trailer-MaxPushDelay', 'Instar-Trailer-KeyVersion', 'Instar-Trailer-Sig',
    ];
    for (const k of required) {
      if (!t[k]) return { ok: false, reason: 'verifier_says_no' };
    }

    const issued = Number(t['Instar-Trailer-Issued']);
    const maxPushDelay = Number(t['Instar-Trailer-MaxPushDelay']);
    const now = args.pushReceivedAt ?? Math.floor(Date.now() / 1000);
    if (now < issued || now > issued + maxPushDelay) {
      return { ok: false, reason: 'verifier_says_no' };
    }

    // Signature verification handled by GH workflow offline using public key.
    // Server-side only checks nonce uniqueness.
    return { ok: true };
  }

  // ── Binding history log (git-synced; future: K3 Merkle chain) ──────

  /**
   * Append-only signed log with Merkle chain (K3 hardening).
   *
   * Each entry includes `prevEntrySha = sha256(previousLine)`, so a malicious
   * `git rebase -i` that drops or reorders entries breaks the chain — detectable
   * by `verifyHistoryChain()`. The chain head is periodically anchored to a
   * GitHub Repo Variable for cross-machine tamper detection.
   */
  private appendHistoryEvent(event: Record<string, unknown>): void {
    const prevEntrySha = this.computeChainHead();
    const entry = {
      ts: Date.now(),
      machineId: this.opts.machineId,
      prevEntrySha,
      ...event,
    };
    const line = JSON.stringify(entry);
    const sig = this.hmacHex(line);
    fs.appendFileSync(this.bindingHistoryLog, `${line}\t${sig}\n`, { mode: SECURE_FILE_MODE });
  }

  /**
   * Compute SHA-256 of the most recent log line (Merkle chain head).
   * Returns null on empty log.
   */
  computeChainHead(): string | null {
    if (!fs.existsSync(this.bindingHistoryLog)) return null;
    const data = fs.readFileSync(this.bindingHistoryLog, 'utf-8');
    const lines = data.split('\n').filter(Boolean);
    if (lines.length === 0) return null;
    const lastLine = lines[lines.length - 1];
    return crypto.createHash('sha256').update(lastLine).digest('hex');
  }

  /**
   * Walk the entire log and verify (a) HMAC of each line, and (b) prevEntrySha
   * chain integrity. Returns null on success, or the first detected breach.
   */
  verifyHistoryChain(): { lineNumber: number; reason: string } | null {
    if (!fs.existsSync(this.bindingHistoryLog)) return null;
    const data = fs.readFileSync(this.bindingHistoryLog, 'utf-8');
    const lines = data.split('\n').filter(Boolean);
    let prevSha: string | null = null;
    for (let i = 0; i < lines.length; i++) {
      const [line, sig] = lines[i].split('\t');
      if (this.hmacHex(line) !== sig) return { lineNumber: i, reason: 'hmac-mismatch' };
      try {
        const parsed = JSON.parse(line);
        if ((parsed.prevEntrySha ?? null) !== prevSha) {
          return { lineNumber: i, reason: 'merkle-chain-break' };
        }
        prevSha = crypto.createHash('sha256').update(lines[i]).digest('hex');
      } catch {
        return { lineNumber: i, reason: 'invalid-json' };
      }
    }
    return null;
  }

  /**
   * Check whether nonce was previously used for a different commit.
   * Idempotent: returns 'unseen' or 'seen-for-same-commit' (allowed retry) or 'seen-for-different-commit'.
   */
  checkNonceUnique(args: { nonce: string; commitSha: string }): 'unseen' | 'seen-for-same-commit' | 'seen-for-different-commit' {
    if (!fs.existsSync(this.bindingHistoryLog)) return 'unseen';
    const data = fs.readFileSync(this.bindingHistoryLog, 'utf-8');
    for (const rawLine of data.split('\n')) {
      if (!rawLine) continue;
      const [line] = rawLine.split('\t');
      try {
        const e = JSON.parse(line);
        // Only `nonce-bound` events establish commit bindings. `trailer-issued` events
        // record issuance but don't bind a commitSha yet (the commit hasn't happened).
        if (e.kind !== 'nonce-bound') continue;
        if (e.nonce === args.nonce) {
          if (e.commitSha === args.commitSha) return 'seen-for-same-commit';
          return 'seen-for-different-commit';
        }
      } catch { /* @silent-fallback-ok */ }
    }
    return 'unseen';
  }

  /**
   * Bind a commit SHA to a previously-issued trailer (called post-push).
   */
  recordCommitForNonce(args: { nonce: string; commitSha: string }): void {
    this.appendHistoryEvent({ kind: 'nonce-bound', ...args });
  }

  // ── Worktree creation (cross-platform) ─────────────────────────────

  private async createBinding(args: {
    topicId: number | 'platform';
    mode: WorktreeMode;
    slug: string;
    sessionId: string;
  }): Promise<WorktreeBinding> {
    if (this.bindings.size >= MAX_ACTIVE_BINDINGS) {
      // LRU evict merged/abandoned first
      let evicted = false;
      for (const [k, b] of this.bindings) {
        if (b.status === 'merged' || b.status === 'abandoned') {
          this.bindings.delete(k);
          evicted = true;
          break;
        }
      }
      // Nothing ever marks a binding merged or abandoned, so at the cap every
      // record is still 'active' and the check above evicts nothing: once 30
      // topics had a workspace, no new topic could get one. Evict the oldest
      // binding that no session currently holds a live lock on. Only the
      // record goes: the worktree stays on disk, and a later resolve for that
      // topic adopts the existing path (see "Adopt existing" below).
      if (!evicted) {
        const idle = [...this.bindings.entries()]
          .filter(([, b]) => {
            const lock = this.locks.get(b.worktreePath);
            return !lock || !this.isLockLive(lock);
          })
          .sort(([, a], [, b]) => a.createdAt.localeCompare(b.createdAt));
        if (idle.length > 0) {
          const [k, b] = idle[0]!;
          this.bindings.delete(k);
          evicted = true;
          this.appendHistoryEvent({
            kind: 'binding-evicted-idle',
            topicId: b.topicId,
            mode: b.mode,
            branch: b.branch,
            worktreePath: b.worktreePath,
          });
        }
      }
      if (!evicted) throw new Error(`Max active bindings (${MAX_ACTIVE_BINDINGS}) reached, all held by live sessions`);
    }

    const branch = args.mode === 'platform'
      ? `platform/${args.slug}`
      : args.mode === 'doc-fix'
        ? `topic/${args.topicId}-doc-fix`
        : `topic/${args.topicId}-${args.slug}`;
    const dirName = args.mode === 'read-only'
      ? `topic-${args.topicId}-readonly`
      : args.mode === 'doc-fix'
        ? `topic-${args.topicId}-doc-fix`
        : args.mode === 'platform'
          ? `topic-platform-${args.slug}`
          : `topic-${args.topicId}-${args.slug}`;
    const worktreePath = path.join(this.worktreesRoot, dirName);

    // Refuse if exists
    if (fs.existsSync(worktreePath)) {
      // Adopt existing if .git is valid
      try {
        SafeGitExecutor.readSync(['-C', worktreePath, 'rev-parse', 'HEAD'], { stdio: 'pipe', timeout: 3000, operation: 'src/core/WorktreeManager.ts:759', sourceTreeWorktreeManagerOk: true });
      } catch {
        throw new Error(`Worktree path ${worktreePath} exists but is not a valid git worktree`);
      }
    } else if (isInstarSourceTree(this.opts.projectDir)) {
      // The project is itself an instar source checkout (e.g. the instar-dev
      // agent's home). SourceTreeGuard refuses `git branch` and the clone path's
      // writes against it, which made every topic-bound spawn fail. Create the
      // branch and worktree in ONE `git worktree add`, the shape the guard's
      // narrow worktree-manager carve-out admits, and base a new branch on
      // origin/main: the checkout's own HEAD may be any local branch.
      await this.addInstarSourceWorktree(worktreePath, branch);
      await this.fastCopyDeps(worktreePath);
    } else if (this.shouldCloneInsteadOfWorktree()) {
      // Clone-default for cross-project worktrees: when the source repo lives
      // outside agent home, `git worktree add` leaves per-worktree metadata
      // (HEAD, ORIG_HEAD, gitdir) inside the SOURCE repo's .git/worktrees/
      // path. Claude Code's sandbox can EPERM-block paths under
      // /Users/justin/Documents/Projects/* mid-session, killing every git
      // command from the worktree (confirmed 2026-05-22, recovery cost ~20m).
      // A `git clone` produces a self-contained .git/ directory inside agent
      // home — no shared-path dependency, no mid-session sandbox failure.
      //
      // Spec: docs/specs/silently-stopped-trio.md
      // SourceTreeGuard targets defaults to cwd. `git clone src dest` doesn't
      // need any particular cwd, but the guard would flag this op as
      // "destructive against the instar source" if cwd happens to be inside
      // it. Pin cwd to the worktrees root (always outside the source tree,
      // and guaranteed to exist since worktreePath lives there).
      await this.gitWriteOffLoop(
        ['clone', '--quiet', this.opts.projectDir, worktreePath],
        { timeout: HEAVY_GIT_TIMEOUT_MS.clone, cwd: this.worktreesRoot, operation: 'src/core/WorktreeManager.ts:clone-default' },
      );
      // Create branch on the clone (mirrors the worktree path's branch-prep).
      try {
        SafeGitExecutor.readSync(
          ['-C', worktreePath, 'rev-parse', '--verify', branch],
          { stdio: 'pipe', timeout: 3000, operation: 'src/core/WorktreeManager.ts:clone-branch-check' },
        );
        // Branch already exists on the clone (came from source) — check it out.
        SafeGitExecutor.execSync(
          ['-C', worktreePath, 'checkout', branch],
          { timeout: 5000, operation: 'src/core/WorktreeManager.ts:clone-checkout-existing' },
        );
      } catch {
        // Branch doesn't exist yet — create + check out.
        SafeGitExecutor.execSync(
          ['-C', worktreePath, 'checkout', '-b', branch],
          { timeout: 5000, operation: 'src/core/WorktreeManager.ts:clone-checkout-new' },
        );
      }
      await this.fastCopyDeps(worktreePath);
    } else {
      // In-tree worktree (source is already under agent home — the sandbox
      // hazard doesn't apply, and worktree is cheaper than clone).
      // Create branch if needed; then `git worktree add`
      try {
        SafeGitExecutor.readSync(['-C', this.opts.projectDir, 'rev-parse', '--verify', branch], { stdio: 'pipe', timeout: 3000, operation: 'src/core/WorktreeManager.ts:767' });
      } catch {
        SafeGitExecutor.execSync(['-C', this.opts.projectDir, 'branch', branch], { timeout: 5000, operation: 'src/core/WorktreeManager.ts:branch' });
      }
      await this.gitWriteOffLoop(['-C', this.opts.projectDir, 'worktree', 'add', worktreePath, branch], { timeout: HEAVY_GIT_TIMEOUT_MS.worktreeAdd, operation: 'src/core/WorktreeManager.ts:773' });

      // Cross-platform fast-copy node_modules from main if present (avoid `cp -al` per K-fix; use clonefile/reflink only)
      await this.fastCopyDeps(worktreePath);
    }

    // Seed the repo's git-hooks shim into the fresh worktree/clone so the
    // commit/push gates are LIVE from the first commit — see seedGitHooks.
    // Without this a fresh checkout silently runs NO hook (the git-ignored
    // husky `.husky/_` shim is absent), and the instar-dev pre-commit/pre-push
    // enforcement is bypassed until an install regenerates it.
    this.seedGitHooks(worktreePath);

    const fencingToken = this.nextFencingToken();
    const now = new Date().toISOString();
    const binding = this.signBinding({
      topicId: args.topicId,
      slug: args.slug,
      branch,
      worktreePath,
      mode: args.mode,
      status: 'active',
      createdAt: now,
      createdBy: args.sessionId,
      machineId: this.opts.machineId,
      fencingToken,
    });
    this.bindings.set(this.bindingKey(args.topicId, args.mode), binding);
    this.saveBindings();
    this.appendHistoryEvent({
      kind: 'binding-created',
      topicId: args.topicId,
      mode: args.mode,
      branch,
      worktreePath,
    });
    this.emit('binding:created', binding);
    return binding;
  }

  /**
   * `git worktree add` for an instar source checkout, under the
   * `sourceTreeWorktreeManagerOk` carve-out (worktree add only — no `branch`,
   * no clone writes). Reuses the branch when it exists; otherwise creates it
   * from origin/main, falling back to HEAD when there is no origin/main.
   */
  private async addInstarSourceWorktree(worktreePath: string, branch: string): Promise<void> {
    const refExists = (ref: string): boolean => {
      try {
        SafeGitExecutor.readSync(['-C', this.opts.projectDir, 'rev-parse', '--verify', '--quiet', ref], { stdio: 'pipe', timeout: 3000, operation: 'src/core/WorktreeManager.ts:source-tree-ref-check', sourceTreeWorktreeManagerOk: true });
        return true;
      } catch {
        // @silent-fallback-ok: expected path — rev-parse --verify exits non-zero when the ref is absent
        return false;
      }
    };
    const args = refExists(`refs/heads/${branch}`)
      ? ['worktree', 'add', worktreePath, branch]
      : ['worktree', 'add', '-b', branch, worktreePath, refExists('refs/remotes/origin/main') ? 'origin/main' : 'HEAD'];
    await this.gitWriteOffLoop(['-C', this.opts.projectDir, ...args], {
      timeout: HEAVY_GIT_TIMEOUT_MS.worktreeAdd,
      operation: 'src/core/WorktreeManager.ts:source-tree-worktree-add',
      sourceTreeWorktreeManagerOk: true,
    });
  }

  /**
   * A git write that can take tens of seconds (a checkout of the whole tree, a
   * clone), run as a child the server does not wait on synchronously. The
   * synchronous form held the event loop for the child's whole life: on
   * 2026-11-13 a `git worktree add` of the instar checkout on a busy disk
   * outlasted the supervisor's 60 s of failed health checks and the server was
   * killed. Same guard, environment scrub and audit as SafeGitExecutor.execSync
   * (it goes through SafeGitExecutor.spawn).
   *
   * Git runs as the leader of its own process group. `git worktree add` does its
   * checkout in a helper process that outlives a kill of the parent and keeps
   * the output pipe open, so at the time limit the whole group is killed and
   * the promise rejects at once: it never waits for the pipe to close. Rejects
   * on a non-zero exit, a spawn error, or the time limit.
   *
   * What a killed creation leaves on disk is NOT cleaned up here: a partial
   * directory, and for `worktree add` a git record locked as "initializing".
   * The next resolve for that topic meets the directory in the "Adopt existing"
   * branch, as it did after the old synchronous timeout.
   */
  private gitWriteOffLoop(args: readonly string[], opts: SafeGitOptions & { timeout: number }): Promise<void> {
    return new Promise((resolve, reject) => {
      let child: ReturnType<typeof SafeGitExecutor.spawn>;
      try {
        child = SafeGitExecutor.spawn(args, { ...opts, stdio: ['ignore', 'ignore', 'pipe'], detached: true });
      } catch (err) { reject(err); return; }
      // The words of the command only (`git worktree add`, `git clone`): no paths.
      const what = `git ${args.filter((a) => /^[a-z][a-z-]*$/.test(a)).slice(0, 2).join(' ')}`;
      let stderr = '';
      let settled = false;
      const killGroup = (): void => {
        try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); }
        catch { /* @silent-fallback-ok: the group is already gone, which is the state wanted */ }
      };
      const settle = (err?: Error): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err); else resolve();
      };
      child.stderr?.on('data', (d) => { stderr = (stderr + String(d)).slice(-600); });
      const timer = setTimeout(() => {
        killGroup();
        settle(new Error(`${what} timed out after ${opts.timeout}ms`));
      }, opts.timeout);
      timer.unref?.();
      child.on('error', (err) => settle(err));
      // 'exit', not 'close': a helper that outlives git holds the pipe open.
      child.on('exit', (code, signal) => {
        if (code === 0) { settle(); return; }
        killGroup(); // a failed git must not leave a helper still writing the tree
        // One turn of the loop so stderr already in the pipe is read into the message.
        setImmediate(() => settle(new Error(`${what} failed (${code === null ? `signal ${signal}` : `exit ${code}`}): ${stderr.trim()}`)));
      });
    });
  }

  /**
   * Decide whether to create a self-contained clone instead of a git
   * worktree. True when the source `projectDir` is outside agent home —
   * which is when the sandbox-revocation hazard applies. Set
   * `INSTAR_WORKTREE_FORCE_CLONE=1` to force clone regardless (for tests +
   * unusual deployments); set `INSTAR_WORKTREE_FORCE_WORKTREE=1` to force
   * the legacy worktree path (rollback escape hatch).
   *
   * Spec: docs/specs/silently-stopped-trio.md
   */
  private shouldCloneInsteadOfWorktree(): boolean {
    if (process.env.INSTAR_WORKTREE_FORCE_WORKTREE === '1') return false;
    if (process.env.INSTAR_WORKTREE_FORCE_CLONE === '1') return true;
    // Resolve both paths to absolute, then test prefix membership in
    // ~/.instar — we use the worktree's parent dir as the "agent home"
    // anchor since that's where the new clone will live.
    try {
      const sourceReal = fs.realpathSync(this.opts.projectDir);
      const home = process.env.HOME || os.homedir();
      // Both paths must be canonicalized for the prefix-match to work
      // cross-platform (macOS resolves /var/folders/… → /private/var/folders/…).
      let agentHome = path.join(home, '.instar');
      try { agentHome = fs.realpathSync(agentHome); } catch { /* dir may not exist yet */ }
      // If the source already lives under agent home, clone is unnecessary —
      // worktree is cheaper and the sandbox hazard doesn't apply.
      return !sourceReal.startsWith(agentHome + path.sep) && sourceReal !== agentHome;
    } catch {
      // realpath failed — be conservative and clone (safer).
      return true;
    }
  }

  private async fastCopyDeps(worktreePath: string): Promise<void> {
    const mainNodeModules = path.join(this.opts.projectDir, 'node_modules');
    const wtNodeModules = path.join(worktreePath, 'node_modules');
    if (!fs.existsSync(mainNodeModules) || fs.existsSync(wtNodeModules)) return;

    const fsType = await this.opts.fsTypeProbe(worktreePath);
    try {
      if (fsType === 'apfs') {
        // CoW clone — sub-second, isolation-safe (writes diverge)
        await execFileAsync('cp', ['-c', '-R', mainNodeModules, wtNodeModules], { timeout: 60_000 });
      } else if (fsType === 'btrfs' || fsType === 'xfs') {
        await execFileAsync('cp', ['-R', '--reflink=auto', mainNodeModules, wtNodeModules], { timeout: 60_000 });
      } else {
        // ext4, HFS+, NTFS, tmpfs, unknown — full copy. NEVER `cp -al` (inode aliasing breaks isolation).
        await execFileAsync('cp', ['-R', mainNodeModules, wtNodeModules], { timeout: 600_000 });
      }
      // topic-worktree-reclaim C: mark the copy as WorktreeManager-made and rebuildable,
      // so a later measurement can tell it from a hand-patched dependency tree.
      try {
        fs.writeFileSync(path.join(wtNodeModules, DEPS_COPY_MARKER), JSON.stringify({ source: mainNodeModules, copiedAt: new Date().toISOString(), fsType }) + '\n');
      } catch { /* @silent-fallback-ok — no marker means the copy is treated as work (kept), the safe reading */ }
    } catch (err) {
      this.emit('warn', `node_modules copy failed (${(err as Error).message}); will need fresh install`);
    }
  }

  /**
   * Seed the repo's git-hooks shim into a freshly-created worktree/clone so
   * that commit/push gates run from the FIRST commit.
   *
   * Husky (v9) sets `core.hooksPath = .husky/_`, but `.husky/_` is git-ignored,
   * generated content the `prepare` script writes on `npm install`. A fresh
   * `git worktree add` inherits that hooksPath (shared `.git/config`) yet lacks
   * the `.husky/_` directory; a fresh `git clone` gets a default config with NO
   * hooksPath at all AND lacks the directory. Either way git resolves the
   * hooksPath to a missing dir and silently runs NO hook (no error) — so the
   * instar-dev pre-commit/pre-push enforcement is bypassed until an install
   * regenerates the shim. This copies the shim from the source repo (and, on
   * the clone path, replicates the hooksPath config) so the gate is live.
   *
   * Generic (never names husky), best-effort (warn, never throw — must never
   * block worktree creation), and a no-op when: no hooksPath is configured in
   * the worktree OR the source, the hooksPath is absolute (shared / user-owned —
   * nothing worktree-local to seed), the shim already exists in the worktree, or
   * the source repo has no shim to copy. Both resolved paths are containment-
   * checked, so a hooksPath escaping the worktree/source root is refused.
   */
  private seedGitHooks(worktreePath: string): void {
    try {
      const readHooksPath = (dir: string): string => {
        try {
          return SafeGitExecutor.readSync(
            ['-C', dir, 'config', '--get', 'core.hooksPath'],
            // Read-only `config --get` (inside the worktree-manager carve-out) so an
            // instar source checkout and its worktrees still get their hooks.
            { stdio: 'pipe', timeout: 3000, operation: 'src/core/WorktreeManager.ts:seedGitHooks-read', sourceTreeWorktreeManagerOk: true },
          ).trim();
        } catch {
          // @silent-fallback-ok: expected path — `git config --get` exits non-zero when the key is unset
          return ''; // unset (git exits non-zero) or unreadable — treat as no hooks configured
        }
      };

      // A `git worktree add` inherits the source hooksPath via the shared
      // `.git/config`; a fresh `git clone` does not, so fall back to the
      // source's hooksPath and replicate it onto the clone.
      let hooksPath = readHooksPath(worktreePath);
      let needsConfigSet = false;
      if (!hooksPath) {
        hooksPath = readHooksPath(this.opts.projectDir);
        if (!hooksPath) return; // no git hooks configured anywhere — nothing to seed
        needsConfigSet = true;
      }
      if (path.isAbsolute(hooksPath)) return; // absolute hooksPath resolves identically everywhere

      const destDir = path.resolve(worktreePath, hooksPath);
      const srcDir = path.resolve(this.opts.projectDir, hooksPath);
      const wtRoot = path.resolve(worktreePath) + path.sep;
      const projRoot = path.resolve(this.opts.projectDir) + path.sep;
      if (!destDir.startsWith(wtRoot)) return; // hooksPath escapes the worktree — refuse
      if (!srcDir.startsWith(projRoot)) return; // hooksPath escapes the source — refuse

      // Symlink-safe containment: `path.resolve` is lexical and does NOT follow
      // symlinks, so a tracked symlink on the path (e.g. `.husky` → elsewhere)
      // could redirect the copy outside the root. Resolve the real path of the
      // nearest existing ancestor of each side and require it stays within the
      // worktree/source real root.
      const realContained = (candidate: string, rootReal: string): boolean => {
        let probe = candidate;
        while (!fs.existsSync(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
        try {
          const r = fs.realpathSync(probe);
          return r === rootReal || r.startsWith(rootReal + path.sep);
        } catch {
          // @silent-fallback-ok: fail-closed — an unresolvable real path REFUSES the copy, never permits it
          return false;
        }
      };
      let wtReal: string;
      let projReal: string;
      try {
        wtReal = fs.realpathSync(worktreePath);
        projReal = fs.realpathSync(this.opts.projectDir);
      } catch {
        // @silent-fallback-ok: fail-closed — unresolvable roots refuse the seed rather than risk an escape
        return; // roots unresolvable — refuse rather than risk an escape
      }
      if (!realContained(destDir, wtReal)) return; // symlinked dest escape — refuse
      if (fs.existsSync(srcDir) && !realContained(srcDir, projReal)) return; // symlinked source escape — refuse

      if (!fs.existsSync(destDir)) {
        if (!fs.existsSync(srcDir)) {
          this.emit('warn', `git-hooks shim not seeded: source '${hooksPath}' absent in projectDir; commit/push gates inactive in the new worktree until an install regenerates them`);
          return;
        }
        fs.mkdirSync(path.dirname(destDir), { recursive: true });
        fs.cpSync(srcDir, destDir, { recursive: true });
      }
      if (needsConfigSet) {
        SafeGitExecutor.execSync(
          ['-C', worktreePath, 'config', 'core.hooksPath', hooksPath],
          { timeout: 3000, operation: 'src/core/WorktreeManager.ts:seedGitHooks-set' },
        );
      }
    } catch (err) {
      this.emit('warn', `git-hooks shim seed failed (${(err as Error).message}); commit/push gates may be inactive in the new worktree`);
    }
  }

  // ── Snapshot ───────────────────────────────────────────────────────

  private async snapshotWorktree(worktreePath: string, snapshotPath: string): Promise<void> {
    const exclusions = ['node_modules', 'dist', '.next', 'build', 'target', '.cache'];
    const excludeArgs: string[] = [];
    for (const x of exclusions) excludeArgs.push('--exclude', x);

    // Use `tar` (BSD or GNU); pipe through zstd if available
    const zstdAvailable = (() => {
      try { execFileSync('zstd', ['--version'], { stdio: 'pipe' }); return true; }
      catch { return false; }
    })();

    if (zstdAvailable) {
      await execFileAsync('sh', ['-c',
        `tar -C "${path.dirname(worktreePath)}" ${excludeArgs.map(a => `'${a}'`).join(' ')} -cf - "${path.basename(worktreePath)}" | zstd -o "${snapshotPath}"`,
      ], { timeout: FORCE_TAKE_TIMEOUT_MS });
    } else {
      const fallback = snapshotPath.replace(/\.zst$/, '.gz');
      await execFileAsync('tar', [
        '-C', path.dirname(worktreePath),
        ...excludeArgs,
        '-czf', fallback,
        path.basename(worktreePath),
      ], { timeout: FORCE_TAKE_TIMEOUT_MS });
    }
    fs.chmodSync(zstdAvailable ? snapshotPath : snapshotPath.replace(/\.zst$/, '.gz'), SECURE_FILE_MODE);
  }

  // ── Lock helpers ───────────────────────────────────────────────────

  private writeLockAtomic(worktreePath: string, lock: SessionLock): void {
    const lockFile = path.join(worktreePath, '.session.lock');
    const tmp = `${lockFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(lock, null, 2), { flag: 'wx', mode: SECURE_FILE_MODE });
    fs.renameSync(tmp, lockFile);
  }

  private isLockLive(lock: SessionLock): boolean {
    const ageMs = Date.now() - new Date(lock.heartbeatAt).getTime();
    if (ageMs > HEARTBEAT_STALE_MS) return false;
    if (lock.machineId !== this.opts.machineId) return true; // can't verify other machine's PID
    if (lock.bootId !== this.opts.bootId) return false; // PID reuse risk after reboot
    try { process.kill(lock.pid, 0); return true; }
    catch { /* @silent-fallback-ok — A failed PID probe cannot establish a live lock. */ return false; }
  }

  // ── State reconciliation matrix ────────────────────────────────────

  /**
   * Walk worktree state from three sources (bindings ∪ filesystem ∪ git worktree list)
   * and return the rows that need action per the matrix.
   */
  reconcile(): Array<{ row: string; binding: WorktreeBinding | null; gitWorktree: { path: string } | null; fsPath: string | null; action: string }> {
    return traceStudioSync('worktree-reconcile', () => this.reconcileWorktrees());
  }

  private reconcileWorktrees(): Array<{ row: string; binding: WorktreeBinding | null; gitWorktree: { path: string } | null; fsPath: string | null; action: string }> {
    const out: Array<{ row: string; binding: WorktreeBinding | null; gitWorktree: { path: string } | null; fsPath: string | null; action: string }> = [];

    let gitWorktrees: Array<{ path: string }> = [];
    try {
      const stdout = SafeGitExecutor.readSync(['-C', this.opts.projectDir, 'worktree', 'list', '--porcelain', '-z'], { encoding: 'utf-8', timeout: 5000, operation: 'src/core/WorktreeManager.ts:886' });
      for (const block of stdout.split('\0\0')) {
        const m = block.match(/worktree\s+(.+)/);
        if (m) gitWorktrees.push({ path: m[1] });
      }
    } catch { /* @silent-fallback-ok */ }

    const fsWorktrees: string[] = fs.existsSync(this.worktreesRoot)
      ? fs.readdirSync(this.worktreesRoot, { withFileTypes: true })
          .filter(e => e.isDirectory() && !e.name.startsWith('.'))
          .map(e => path.join(this.worktreesRoot, e.name))
      : [];

    const bindingByPath = new Map<string, WorktreeBinding>();
    for (const b of this.bindings.values()) bindingByPath.set(b.worktreePath, b);

    const allPaths = new Set([
      ...bindingByPath.keys(),
      ...gitWorktrees.map(w => w.path),
      ...fsWorktrees,
    ]);

    for (const p of allPaths) {
      const binding = bindingByPath.get(p) ?? null;
      const gw = gitWorktrees.find(w => w.path === p) ?? null;
      const onFs = fsWorktrees.includes(p) || fs.existsSync(p);

      if (binding && onFs && gw) {
        out.push({ row: 'binding+fs+git', binding, gitWorktree: gw, fsPath: p, action: 'normal' });
      } else if (binding && onFs && !gw) {
        out.push({ row: 'binding+fs-no-git', binding, gitWorktree: null, fsPath: p, action: 'repair-worktree-add' });
      } else if (binding && !onFs) {
        out.push({ row: 'binding-no-fs', binding, gitWorktree: gw, fsPath: null, action: 'quarantine-binding' });
      } else if (!binding && onFs && p.startsWith(this.worktreesRoot) && gw) {
        out.push({ row: 'no-binding+fs+git', binding: null, gitWorktree: gw, fsPath: p, action: 'adopt-binding' });
      } else if (!binding && onFs && p.startsWith(this.worktreesRoot) && !gw) {
        out.push({ row: 'no-binding+fs-no-git', binding: null, gitWorktree: null, fsPath: p, action: 'quarantine-orphan' });
      } else if (!binding && !p.startsWith(this.worktreesRoot) && gw) {
        out.push({ row: 'external-worktree', binding: null, gitWorktree: gw, fsPath: p, action: 'adopt-external-alert-once' });
      }
    }
    return out;
  }

  // ── Internal ───────────────────────────────────────────────────────

  private bindingKey(topicId: number | 'platform', mode: WorktreeMode): string {
    return `${topicId}:${mode}`;
  }

  // ── Read accessors ─────────────────────────────────────────────────

  getBinding(topicId: number | 'platform', mode: WorktreeMode): WorktreeBinding | undefined {
    return this.bindings.get(this.bindingKey(topicId, mode));
  }
  listBindings(): WorktreeBinding[] { return [...this.bindings.values()]; }
  getLock(worktreePath: string): SessionLock | undefined { return this.locks.get(worktreePath); }
}

// ── Factory ──────────────────────────────────────────────────────────

/**
 * Build a WorktreeManager from an instar agent config + machine identity.
 * Generates an HMAC key on first start; persists to keychain (or flat file fallback).
 */
export function createWorktreeManager(args: {
  projectDir: string;
  stateDir: string;
  signingKey: { privateKeyPem: string; publicKeyPem: string; keyVersion: number };
  hmacKey: Buffer;
  machineId: string;
  repoOriginUrl: string;
}): WorktreeManager {
  const mgr = new WorktreeManager({
    ...args,
    bootId: detectBootId(),
  });
  mgr.initialize();
  return mgr;
}
