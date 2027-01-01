/**
 * HeldInServiceCopy: every machine keeps one verified copy of the build it is running
 * (docs/specs/held-in-service-copy.md).
 *
 * After a healthy promotion (the running server, the installed package.json and the install
 * record all name one version, and the server has stayed up for the settle window), a pass
 * clones `shadow-install` into a private staging folder, verifies the clone against the live
 * install, and publishes it as `shadow-install.held-previous-live-<version>` with one rename
 * that cannot replace a non-empty folder. The boot-restore helper (instar-shadow-restore.mjs)
 * already reads every `shadow-install.held-previous-*` folder; a development build can only be
 * restored from such a local copy.
 *
 * Authority: over its OWN folders only. It removes an older copy only when the creation record
 * owns it by directory, inode, nonce and package digest, re-checked immediately before removal,
 * and never a hand-made copy. The live install is only read. Every pass holds the restore
 * helper's own lock, so a copy, a retirement and a restore never overlap.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { readBounded, readBoundedSync, readSmallTextSync } from './boundedRead.js';

/** Bound for a hashed install file (cli.js is a few MB). */
const HASH_MAX = 256 * 1024 * 1024;
/** Bound for a package.json, the record, a marker or a lock. */
const SMALL_MAX = 1024 * 1024;
import { withShadowSwapLock, readSwapGeneration, acquireFileLock, ShadowSwapBusyError, ShadowSwapUnsafeError } from './shadowSwapLock.js';

export const HELD_PREFIX = 'shadow-install.held-previous-live-';
const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const OWN_TEMP_RE = /^\.held-live-(staging|retiring)-([0-9a-f]{32})$/;
const RECORD_REL = path.join('state', 'held-in-service-copy.json');
const JOURNAL_REL = path.join('logs', 'held-in-service-copy.jsonl');
const LOCK_NAME = 'shadow-install.restore.lock';
/** The restore helper's LOCK_STALE_MS (instar-shadow-restore.mjs). A pass is bounded to 10 minutes, well inside it. */
const RESTORE_LOCK_STALE_MS = 15 * 60 * 1000;
/**
 * The ownership marker inside every copy this module makes (and its staging folder): the nonce
 * bound to the directory itself, so a recycled inode alone never proves a folder is ours.
 * Excluded from the manifest; never copied from the live install.
 */
export const OWNER_MARKER = '.instar-held-copy-owner.json';

export const HELD_COPY_DEFAULTS = Object.freeze({
  /** The server must have stayed up this long on the build before it is copied. */
  settleMs: 15 * 60_000,
  /** A pass abandons its work past this; well inside the helper's 15-minute stale-lock window. */
  budgetMs: 10 * 60_000,
  /** Free space kept after the copy, on top of twice the install's logical size. */
  floorBytes: 5 * 1024 ** 3,
  /** Passes after the first. */
  intervalMs: 6 * 60 * 60_000,
});

/**
 * The costly action (copying the whole install) is bounded per installed build, across restarts:
 * at most `maxAttempts` copy attempts for one build identity (version, package digest and the live
 * folder's identity), each at least `spacingMs` after the last. The record is durable, so a restart
 * neither resets the count nor shortens the spacing. A new install (a new build, or a re-install that
 * repairs the live folder) is a new identity with fresh attempts. Cheap checks (not in service,
 * settling, low disk, something in flight, already held) never spend an attempt, so a repaired disk
 * recovers on the next pass. A build that used its attempts stays without a held copy until the next
 * install, and the route reports it.
 * @self-action-controller: held-in-service-copy-attempt
 */
export const HELD_COPY_ATTEMPTS = Object.freeze({
  maxAttempts: 3,
  spacingMs: 6 * 60 * 60_000,
});

export interface CopyAttempts {
  /** The build identity: version, package digest, live folder inode. */
  buildKey: string;
  count: number;
  /** Epoch ms of the last attempt. */
  lastAt: number;
}

export function heldCopyBuildKey(b: { version: string; pkgSha: string; dev: string; ino: string }): string {
  return `${b.version}|${b.pkgSha}|${b.ino}`;
}

/**
 * The production decision: may a pass spend a copy attempt on this build now? Pure, so the pass
 * and the convergence ratchet's model (src/testing/selfActionRegistry.ts) call the same code.
 */
export function heldCopyAttemptDue(
  prior: CopyAttempts | null,
  buildKey: string,
  nowMs: number,
  limits: { maxAttempts: number; spacingMs: number } = HELD_COPY_ATTEMPTS,
): { due: boolean; reason: string } {
  if (!prior || prior.buildKey !== buildKey) return { due: true, reason: 'first-attempt-for-build' };
  if (prior.count >= limits.maxAttempts) return { due: false, reason: 'attempts-used-for-build' };
  // A last attempt dated in the future (a clock set back) waits for the spacing from now on;
  // it is never treated as long ago.
  if (nowMs - prior.lastAt < limits.spacingMs) return { due: false, reason: 'attempt-spacing' };
  return { due: true, reason: 'retry' };
}

/** The next attempt record once an attempt is spent. */
export function heldCopyAttemptSpent(prior: CopyAttempts | null, buildKey: string, nowMs: number): CopyAttempts {
  const count = prior && prior.buildKey === buildKey ? prior.count + 1 : 1;
  return { buildKey, count, lastAt: nowMs };
}

export interface HeldCopyEntry {
  name: string;
  version: string;
  dev: string;
  ino: string;
  pkgSha: string;
  nonce: string;
  madeAt: string;
  bytes: number;
}

interface PendingEntry {
  kind: 'staging' | 'retiring'; nonce: string; dev: string; ino: string;
  /** The folder passed the full retire test at its retiring name and is being emptied, its owner mark last. */
  emptying?: true;
}

interface HeldCopyRecord { v: 1; copies: HeldCopyEntry[]; pending: PendingEntry | null; attempts: CopyAttempts | null }

export type PassOutcome =
  | 'made' | 'held' | 'held-not-product-made' | 'conflict' | 'failed' | 'skipped';

export interface PassResult {
  outcome: PassOutcome;
  version: string | null;
  reason?: string;
  bytes?: number;
  retired?: string[];
  preserved?: string[];
  at: string;
}

export interface HeldCopyStatus {
  enabled: boolean;
  held: boolean;
  heldName: string | null;
  productMade: boolean;
  lastPass: PassResult | null;
  copies: Array<{ name: string; version: string; madeAt: string; bytes: number }>;
  /** Copy attempts spent on the current build without a published copy (null when none). */
  attempts: { count: number; max: number; lastAt: string } | null;
}

export interface HeldCopyDeps {
  stateDir: string;
  /** The version the running server process started with (ProcessIntegrity.runningVersion). */
  runningVersion: () => string | null;
  /** Epoch ms the server process started. */
  processStartedAt: number;
  enabled?: () => boolean;
  now?: () => number;
  settleMs?: number;
  budgetMs?: number;
  floorBytes?: number;
  /** Free bytes on the volume holding stateDir; tests inject. */
  freeBytes?: (dir: string) => Promise<number>;
  /** How long a publish or retire step waits for the swap lock (default 5 s). */
  swapWaitMs?: number;
  /** Test seam: runs after the staging folder is made, before the attempt and staging entry are recorded. */
  beforeAttemptRecordHook?: () => Promise<void> | void;
  /** Test seam: runs after the copy, before verification (a switch during the copy). */
  afterCopyHook?: () => Promise<void> | void;
  /** Test seam: runs after publish, before retirement (a rollback before retirement). */
  beforeRetireHook?: () => Promise<void> | void;
  /** Test seam: runs after a copy is moved out of the helper prefix, before it is validated again and removed. */
  afterRetireMoveHook?: (retiringPath: string) => Promise<void> | void;
}

class PassStop extends Error {
  constructor(readonly outcome: PassOutcome, readonly reason: string) { super(reason); }
}

interface LiveIdentity { dev: string; ino: string; version: string; pkgSha: string; cliSha: string }

interface Manifest { hash: string; bytes: number }

export function heldCopyName(version: string): string {
  if (!VERSION_RE.test(version) || version.includes('..') || version.includes('/') || version.includes('\0')) {
    throw new Error(`not a valid build version: ${JSON.stringify(version).slice(0, 80)}`);
  }
  return `${HELD_PREFIX}${version}`;
}

/** Off the event loop, non-blocking and bounded (boundedRead.ts); throws when absent or unsafe. */
async function sha256File(file: string): Promise<string> {
  const r = await readBounded(file, HASH_MAX);
  if (r.kind !== 'ok') throw new Error(`${path.basename(file)}: ${r.kind === 'absent' ? 'absent' : r.why}`);
  return crypto.createHash('sha256').update(r.data).digest('hex');
}

async function readVersion(dir: string): Promise<string | null> {
  try {
    const r = await readBounded(path.join(dir, 'node_modules', 'instar', 'package.json'), SMALL_MAX);
    if (r.kind !== 'ok') return null;
    const v = JSON.parse(r.data.toString('utf8'))?.version;
    return typeof v === 'string' && VERSION_RE.test(v) ? v : null;
  } catch { return null; } // @silent-fallback-ok: an unreadable version is "no version", which every caller refuses on
}

// The hourly sync can run git add -A. Keep its rule with the copy, never in the owner's repository settings.
const IGNORE_ALL = '*\n';
function keepCopyLocal(dir: string): void {
  const file = path.join(dir, '.gitignore');
  try {
    fs.writeFileSync(file, IGNORE_ALL, { flag: 'wx' });
  } catch (err) {
    // @silent-fallback-ok — never overwrite an existing rule or stop a verified backup for a Git warning.
    if ((err as NodeJS.ErrnoException).code === 'EEXIST' && readSmallTextSync(file, 2) === IGNORE_ALL) return;
    console.warn(`[HeldInServiceCopy] Could not create ${file}. Git may stage this copy. ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Every entry below `root` (root itself excluded): relative path, type, size, mode and link
 * target, hashed in sorted order. A link's own mode is left out: it has no effect, and a copy
 * gets it from the umask of the copying process. Throws when a link resolves outside `root` or to nothing
 * (checked only when `checkLinks`, i.e. on the copy).
 */
async function manifestOf(root: string, checkLinks: boolean): Promise<Manifest> {
  const rows: string[] = [];
  let bytes = 0;
  const rootReal = await fs.promises.realpath(root);
  const walk = async (rel: string): Promise<void> => {
    const abs = path.join(root, rel);
    const names = (await fs.promises.readdir(abs)).sort();
    for (const name of names) {
      if (!rel && name === OWNER_MARKER) continue;
      const r = rel ? `${rel}/${name}` : name;
      const p = path.join(root, r);
      const st = await fs.promises.lstat(p);
      const mode = (st.mode & 0o7777).toString(8);
      if (st.isSymbolicLink()) {
        const target = await fs.promises.readlink(p);
        rows.push(`l ${r} -> ${target}`);
        if (checkLinks) {
          const resolved = path.resolve(path.dirname(p), target);
          if (resolved !== root && !resolved.startsWith(root + path.sep)) throw new PassStop('failed', `verify:link-escapes:${r}`);
          let real: string;
          try { real = await fs.promises.realpath(p); } catch { throw new PassStop('failed', `verify:link-dangling:${r}`); }
          if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new PassStop('failed', `verify:link-escapes:${r}`);
        }
      } else if (st.isDirectory()) {
        rows.push(`d ${mode} ${r}`);
        await walk(r);
      } else if (st.isFile()) {
        // A restore copies this metadata into the live folder too. A failed write can
        // leave an empty file or just '*'. Neither must invalidate a verified install.
        if (!rel && name === '.gitignore' && st.size <= IGNORE_ALL.length) {
          const rule = readSmallTextSync(p, IGNORE_ALL.length);
          if (rule !== null && IGNORE_ALL.startsWith(rule)) continue;
        }
        rows.push(`f ${mode} ${st.size} ${r}`);
        bytes += st.size;
      } else {
        // A FIFO, socket or device has no place in an install, and reading or copying one can block.
        // (fs.cp also refuses FIFOs and sockets itself: ERR_FS_CP_FIFO_PIPE, ERR_FS_CP_SOCKET.)
        throw new PassStop('failed', `verify:special-file:${r}`);
      }
    }
  };
  await walk('');
  return { hash: crypto.createHash('sha256').update(rows.join('\n')).digest('hex'), bytes };
}

async function bigStat(p: string): Promise<fs.BigIntStats | null> {
  try { return await fs.promises.lstat(p, { bigint: true }); } catch { return null; } // @silent-fallback-ok: absent is a valid answer the caller branches on
}

/** Synchronous, non-blocking and bounded; throws when absent or unsafe (callers preserve or skip). */
function sha256FileSync(file: string): string {
  const r = readBoundedSync(file, HASH_MAX);
  if (r.kind !== 'ok') throw new Error(`${path.basename(file)}: ${r.kind === 'absent' ? 'absent' : r.why}`);
  return crypto.createHash('sha256').update(r.data).digest('hex');
}

/** Exported for the subprocess test of a FIFO marker. */
export function readMarkerSync(dir: string): { nonce: string; version: string } | null {
  // Never through a link, never blocking on a special file, bounded (boundedRead.ts). Absent or
  // unsafe means "not proven ours", which preserves.
  const r = readBoundedSync(path.join(dir, OWNER_MARKER), 4096);
  if (r.kind !== 'ok') return null;
  try {
    const m = JSON.parse(r.data.toString('utf8'));
    return m && typeof m.nonce === 'string' && typeof m.version === 'string' ? m : null;
  } catch { return null; } // @silent-fallback-ok: an unparseable marker proves nothing, which preserves
}

export class HeldInServiceCopy {
  private readonly stateDir: string;
  private readonly live: string;
  private readonly now: () => number;
  private readonly settleMs: number;
  private readonly budgetMs: number;
  private readonly floorBytes: number;
  private readonly freeBytes: (dir: string) => Promise<number>;
  private running = false;
  private lastPass: PassResult | null = null;
  private timer: NodeJS.Timeout | null = null;
  private passStartedAt = 0;
  private restoreLockContent: string | null = null;

  constructor(private readonly deps: HeldCopyDeps) {
    this.stateDir = deps.stateDir;
    this.live = path.join(deps.stateDir, 'shadow-install');
    this.now = deps.now ?? Date.now;
    this.settleMs = deps.settleMs ?? HELD_COPY_DEFAULTS.settleMs;
    this.budgetMs = deps.budgetMs ?? HELD_COPY_DEFAULTS.budgetMs;
    this.floorBytes = deps.floorBytes ?? HELD_COPY_DEFAULTS.floorBytes;
    this.freeBytes = deps.freeBytes ?? (async (dir) => { const s = await fs.promises.statfs(dir); return Number(s.bavail) * Number(s.bsize); });
  }

  private enabled(): boolean { return this.deps.enabled ? this.deps.enabled() : true; }

  /** First pass just after the settle window, then every six hours. Timers never hold the process open. */
  start(intervalMs: number = HELD_COPY_DEFAULTS.intervalMs): void {
    if (this.timer) return;
    const firstIn = Math.max(0, this.deps.processStartedAt + this.settleMs + 60_000 - this.now());
    const run = () => { void this.pass().catch(() => { /* @silent-fallback-ok: pass() journals its own failures */ }); };
    this.timer = setTimeout(() => {
      run();
      this.timer = setInterval(run, intervalMs);
      this.timer.unref?.();
    }, firstIn);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) { clearTimeout(this.timer); clearInterval(this.timer); this.timer = null; }
  }

  status(): HeldCopyStatus {
    const rec = this.readRecordForStatus();
    const last = this.lastPass;
    const held = last?.outcome === 'made' || last?.outcome === 'held' || last?.outcome === 'held-not-product-made';
    return {
      enabled: this.enabled(),
      held,
      heldName: held && last?.version ? heldCopyName(last.version) : null,
      productMade: last?.outcome === 'made' || last?.outcome === 'held',
      lastPass: last,
      copies: rec.copies.filter((c) => c.nonce !== rec.pending?.nonce).map((c) => ({ name: c.name, version: c.version, madeAt: c.madeAt, bytes: c.bytes })),
      attempts: rec.attempts ? { count: rec.attempts.count, max: HELD_COPY_ATTEMPTS.maxAttempts, lastAt: new Date(rec.attempts.lastAt).toISOString() } : null,
    };
  }

  /** One pass. Never throws: every outcome is returned and journaled. */
  async pass(): Promise<PassResult> {
    const at = () => new Date(this.now()).toISOString();
    if (!this.enabled()) return this.finish({ outcome: 'skipped', version: null, reason: 'off', at: at() });
    if (this.running) return { outcome: 'skipped', version: null, reason: 'pass-running', at: at() };
    this.running = true;
    this.passStartedAt = this.now();
    let release: (() => void) | null = null;
    const preserved: string[] = [];
    try {
      release = this.takeLock();
      if (!release) return this.finish({ outcome: 'skipped', version: null, reason: 'restore-lock-busy', at: at() });
      // Before anything else may write the record: an unsafe record is never overwritten by an
      // empty one (that would reset the attempt count), only replaced by an exhausted one.
      if (this.parseRecord().kind === 'unsafe') await this.replaceUnsafeRecord();
      await this.reconcile(preserved);
      const r = await this.copyIfNeeded(preserved);
      return this.finish({ ...r, ...(preserved.length ? { preserved } : {}), at: at() });
    } catch (err) {
      const stop = err instanceof PassStop ? err : null;
      return this.finish({
        outcome: stop ? stop.outcome : 'failed', version: this.deps.runningVersion(),
        reason: stop ? stop.reason : `error:${err instanceof Error ? err.message.slice(0, 160) : String(err).slice(0, 160)}`,
        ...(preserved.length ? { preserved } : {}), at: at(),
      });
    } finally {
      release?.();
      this.running = false;
    }
  }

  private finish(r: PassResult): PassResult {
    this.lastPass = r;
    try {
      fs.mkdirSync(path.join(this.stateDir, 'logs'), { recursive: true });
      fs.appendFileSync(path.join(this.stateDir, JOURNAL_REL), JSON.stringify(r) + '\n');
    } catch { /* @silent-fallback-ok: the journal is observability; lastPass and the route still carry the outcome */ }
    return r;
  }

  private checkBudget(): void {
    if (this.now() - this.passStartedAt > this.budgetMs) throw new PassStop('failed', 'budget-exceeded');
  }

  /** The swap generation; an unreadable or corrupt one is unsafe and stops the pass. */
  private generationNow(): string {
    try { return readSwapGeneration(this.stateDir); } catch (err) {
      if (err instanceof ShadowSwapUnsafeError) throw new PassStop('skipped', 'swap-generation-unsafe');
      throw err;
    }
  }

  /** Before any mutation, after any await: the restore lock is still ours and the budget holds. */
  private assertStillOurs(): void {
    this.checkBudget();
    let held = '';
    held = readSmallTextSync(path.join(this.stateDir, LOCK_NAME), 4096) ?? '';
    if (!this.restoreLockContent || held !== this.restoreLockContent) throw new PassStop('failed', 'restore-lock-lost');
  }

  /**
   * Synchronous re-check inside the swap lock: same swap generation (no switch away and back),
   * same live folder identity and digests, nothing in flight.
   */
  private assertNoSwapSync(start: LiveIdentity, generation: string, stillHeld: () => boolean): void {
    if (!stillHeld()) throw new PassStop('failed', 'swap-lock-lost');
    this.assertStillOurs();
    if (this.generationNow() !== generation) throw new PassStop('skipped', 'install-switched');
    let st: fs.BigIntStats;
    try { st = fs.lstatSync(this.live, { bigint: true }); } catch { throw new PassStop('skipped', 'live-install-changed'); }
    if (!st.isDirectory() || String(st.dev) !== start.dev || String(st.ino) !== start.ino) throw new PassStop('skipped', 'live-install-changed');
    try {
      if (sha256FileSync(path.join(this.live, 'node_modules', 'instar', 'package.json')) !== start.pkgSha
        || sha256FileSync(path.join(this.live, 'node_modules', 'instar', 'dist', 'cli.js')) !== start.cliSha) {
        throw new PassStop('skipped', 'live-install-changed');
      }
    } catch (err) { if (err instanceof PassStop) throw err; throw new PassStop('skipped', 'live-install-changed'); }
    const names = fs.readdirSync(this.stateDir);
    if (names.some((n) => n.startsWith('shadow-install.pending-') || n.startsWith('shadow-install.restore-'))) {
      throw new PassStop('skipped', 'promotion-or-restore-in-flight');
    }
  }

  // ── the restore helper's lock, by the helper's own protocol (acquireFileLock): create-by-link of a
  // written temp file; a dead holder's lock, or one older than the helper's 15 minutes, is taken over
  // only inside the shared `<lock>.takeover` gate and only if it is the judged snapshot; a live holder
  // younger than that is left alone; release only our own. The helper takes this lock only when the
  // live entry point is missing, so a lock left by a killed pass is recovered here, not by the helper.
  private takeLock(): (() => void) | null {
    const lock = path.join(this.stateDir, LOCK_NAME);
    const mine = `${process.pid} ${new Date(this.now()).toISOString()}\n`;
    let release: () => void;
    try {
      release = acquireFileLock(lock, mine, { waitMs: 0, staleMs: RESTORE_LOCK_STALE_MS, evictLiveOnAge: true });
    } catch (err) {
      if (err instanceof ShadowSwapBusyError) return null;
      if (err instanceof ShadowSwapUnsafeError) throw new PassStop('skipped', 'restore-lock-unsafe');
      throw err;
    }
    this.restoreLockContent = mine;
    return () => { this.restoreLockContent = null; release(); };
  }

  // ── record ──
  /**
   * The record, read once: absent (nothing made, nothing spent), ok, or unsafe (it exists but
   * cannot be read or does not have the record's shape). Absent and unsafe are never the same:
   * an unsafe record may hold a spent attempt count, so it is never replaced by an empty one.
   */
  private parseRecord(): { kind: 'absent' } | { kind: 'ok'; rec: HeldCopyRecord } | { kind: 'unsafe' } {
    let rr: ReturnType<typeof readBoundedSync>;
    try { rr = readBoundedSync(path.join(this.stateDir, RECORD_REL), SMALL_MAX); } catch { return { kind: 'unsafe' }; } // @silent-fallback-ok: an unreadable record is unsafe, never empty
    if (rr.kind === 'absent') return { kind: 'absent' };
    if (rr.kind !== 'ok') return { kind: 'unsafe' };
    try {
      const raw = JSON.parse(rr.data.toString('utf8'));
      if (!raw || raw.v !== 1 || !Array.isArray(raw.copies)) return { kind: 'unsafe' };
      const copies = (raw.copies as unknown[]).filter((c): c is HeldCopyEntry => {
        const e = c as HeldCopyEntry;
        return !!e && typeof e.name === 'string' && typeof e.version === 'string' && typeof e.dev === 'string'
          && typeof e.ino === 'string' && typeof e.pkgSha === 'string' && /^[0-9a-f]{32}$/.test(String(e.nonce));
      });
      const p = raw.pending as PendingEntry | null;
      const pending = p && (p.kind === 'staging' || p.kind === 'retiring') && /^[0-9a-f]{32}$/.test(String(p.nonce))
        && typeof p.dev === 'string' && typeof p.ino === 'string' ? p : null;
      let attempts: CopyAttempts | null = null;
      if (raw.attempts != null) {
        const a = raw.attempts as CopyAttempts;
        if (!(typeof a.buildKey === 'string' && Number.isInteger(a.count) && a.count >= 0 && Number.isFinite(a.lastAt))) return { kind: 'unsafe' };
        attempts = { buildKey: a.buildKey, count: a.count, lastAt: a.lastAt };
      }
      return { kind: 'ok', rec: { v: 1, copies, pending, attempts } };
    } catch { return { kind: 'unsafe' }; } // @silent-fallback-ok: unparseable is unsafe, never empty
  }

  /** The record for any read that may lead to a write: an unsafe record stops the pass, so it is never overwritten. */
  private readRecord(): HeldCopyRecord {
    const r = this.parseRecord();
    if (r.kind === 'unsafe') throw new PassStop('skipped', 'record-unreadable');
    return r.kind === 'ok' ? r.rec : { v: 1, copies: [], pending: null, attempts: null };
  }

  /** Status only (read-only): an unsafe record shows as empty and is never written from here. */
  private readRecordForStatus(): HeldCopyRecord {
    const r = this.parseRecord();
    return r.kind === 'ok' ? r.rec : { v: 1, copies: [], pending: null, attempts: null };
  }

  /**
   * An unsafe record's attempt count is unknown. It is replaced in ONE atomic write (temp file and
   * rename) by a record that marks the running build as having used its attempts, so the count is
   * never reset and the next build starts fresh. Until the build is identified the unsafe record
   * is left exactly as it is. Copies it named are no longer known as ours, so they are kept, never
   * removed. Always stops the pass.
   */
  private async replaceUnsafeRecord(): Promise<never> {
    let live: LiveIdentity;
    try { live = await this.liveIdentity(); } catch { throw new PassStop('skipped', 'record-unreadable'); } // @silent-fallback-ok: unidentified build, so the unsafe record stays as it is
    this.assertStillOurs();
    if (this.parseRecord().kind === 'unsafe') {
      this.writeRecord({ v: 1, copies: [], pending: null, attempts: { buildKey: heldCopyBuildKey(live), count: HELD_COPY_ATTEMPTS.maxAttempts, lastAt: this.now() } });
    }
    throw new PassStop('skipped', 'record-unreadable');
  }

  private writeRecord(rec: HeldCopyRecord): void {
    const file = path.join(this.stateDir, RECORD_REL);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(rec, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  private tempPath(kind: 'staging' | 'retiring', nonce: string): string {
    return path.join(this.stateDir, `.held-live-${kind}-${nonce}`);
  }

  /**
   * Remove one of our own temp folders, only when it is a real directory with the recorded identity.
   * The marker goes last: a removal that stops halfway leaves a folder the next pass still knows as ours.
   */
  private async removeOwnTemp(p: PendingEntry, preserved: string[], resumed = false): Promise<void> {
    const dir = this.tempPath(p.kind, p.nonce);
    const st = await bigStat(dir);
    if (!st) return;
    if (!st.isDirectory() || (resumed ? st.dev !== fs.statSync(this.stateDir, { bigint: true }).dev : String(st.dev) !== p.dev) || String(st.ino) !== p.ino || readMarkerSync(dir)?.nonce !== p.nonce) {
      preserved.push(path.basename(dir));
      return;
    }
    this.assertStillOurs();
    await this.emptyOwn(dir, `HeldInServiceCopy.remove-own-${p.kind}`);
  }

  /**
   * Remove a folder of ours one file at a time, so the server answers in between: removing a whole build in one
   * blocking call stopped it for seconds after an update. The folder already has a name nothing restores from.
   * Its owner mark goes last, so a pass after a restart in the middle still knows it and finishes the removal.
   * Before each package the lock and the time are asked again: a stop throws and leaves the record as it is.
   */
  private async emptyOwn(dir: string, operation: string): Promise<void> {
    const rm = async (target: string): Promise<void> => {
      this.assertStillOurs();
      await SafeFsExecutor.safeRmTreeSerial(target, { operation });
    };
    const modules = path.join(dir, 'node_modules');
    if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isDirectory()) for (const n of fs.readdirSync(modules)) await rm(path.join(modules, n));
    for (const n of fs.readdirSync(dir)) if (n !== OWNER_MARKER) await rm(path.join(dir, n));
    await rm(dir);
  }

  // The OS may renumber a volume at boot. Compare a saved copy to its parent on this boot.
  // The live install must still keep its original device and inode throughout a pass.
  /** Bring the record in line with the disk before anything else. */
  private async reconcile(preserved: string[]): Promise<void> {
    const rec = this.readRecord();
    if (rec.pending?.kind === 'retiring') {
      // A pass died during a retirement. The copy entry is still in the record (it is dropped only
      // after removal); the retiring folder gets the FULL retire test again (directory, place,
      // current volume and inode, marker nonce, package digest) before any recursive removal. One that had
      // passed it and was being emptied may have lost its package; one that differs still keeps it. Any doubt,
      // or no entry to test against, preserves it.
      const p = rec.pending;
      const entry = rec.copies.find((c) => c.nonce === p.nonce && c.ino === p.ino);
      const dir = this.tempPath('retiring', p.nonce);
      const why = entry ? this.ownedSync(entry, dir, p.emptying) : 'no-record-entry';
      if (why === 'missing') { /* already removed before the death */ } else if (why) {
        preserved.push(`${path.basename(dir)}:${why}`);
      } else {
        this.assertStillOurs();
        p.emptying = true; this.writeRecord(rec); // this removal can be interrupted too
        await this.emptyOwn(dir, 'HeldInServiceCopy.retire-own-older:resumed');
      }
      if (entry) rec.copies = rec.copies.filter((c) => c !== entry);
      rec.pending = null;
    } else if (rec.pending) {
      await this.removeOwnTemp(rec.pending, preserved, true);
      rec.pending = null;
    }
    const keep: HeldCopyEntry[] = [];
    for (const e of rec.copies) {
      let name: string;
      try { name = heldCopyName(e.version); } catch { continue; } // a forged version owns nothing
      if (name !== e.name) continue; // a forged name owns nothing
      const st = await bigStat(path.join(this.stateDir, name));
      if (!st) continue; // gone: no longer held, a fresh copy will be made
      if (!st.isDirectory() || st.dev !== fs.statSync(this.stateDir, { bigint: true }).dev || String(st.ino) !== e.ino
        || readMarkerSync(path.join(this.stateDir, name))?.nonce !== e.nonce) { preserved.push(name); continue; }
      const dir = path.join(this.stateDir, name);
      if (!fs.existsSync(path.join(dir, '.gitignore')) && !this.ownedSync(e, dir)) {
        this.assertStillOurs();
        keepCopyLocal(dir);
      }
      keep.push(e);
    }
    rec.copies = keep;
    this.writeRecord(rec);
    // Any other temp-named folder is foreign: preserved and named.
    for (const n of await fs.promises.readdir(this.stateDir)) {
      if (OWN_TEMP_RE.test(n)) preserved.push(n);
    }
  }

  private async liveIdentity(): Promise<LiveIdentity> {
    const st = await bigStat(this.live);
    if (!st || !st.isDirectory()) throw new PassStop('skipped', 'no-live-install');
    const version = await readVersion(this.live);
    if (!version) throw new PassStop('skipped', 'live-version-unreadable');
    const pkgSha = await sha256File(path.join(this.live, 'node_modules', 'instar', 'package.json'));
    let cliSha: string;
    try { cliSha = await sha256File(path.join(this.live, 'node_modules', 'instar', 'dist', 'cli.js')); } catch { throw new PassStop('skipped', 'live-entry-point-missing'); }
    return { dev: String(st.dev), ino: String(st.ino), version, pkgSha, cliSha };
  }

  private async inFlight(): Promise<boolean> {
    const names = await fs.promises.readdir(this.stateDir);
    return names.some((n) => n.startsWith('shadow-install.pending-') || n.startsWith('shadow-install.restore-'));
  }

  /** Verify `dir` against the live install; throws PassStop on any difference. */
  private async verifyAgainst(dir: string, live: LiveIdentity, liveManifest: Manifest): Promise<Manifest> {
    if ((await readVersion(dir)) !== live.version) throw new PassStop('failed', 'verify:version');
    if ((await sha256File(path.join(dir, 'node_modules', 'instar', 'package.json'))) !== live.pkgSha) throw new PassStop('failed', 'verify:package');
    let cli: string;
    try { cli = await sha256File(path.join(dir, 'node_modules', 'instar', 'dist', 'cli.js')); } catch { throw new PassStop('failed', 'verify:entry-point'); }
    if (cli !== live.cliSha) throw new PassStop('failed', 'verify:entry-point');
    const m = await manifestOf(dir, true);
    if (m.hash !== liveManifest.hash) throw new PassStop('failed', 'verify:manifest');
    return m;
  }

  private async copyIfNeeded(preserved: string[]): Promise<Omit<PassResult, 'at'>> {
    // The swap generation BEFORE anything is read from the live install: any switch after this,
    // even away and back to the same folder, changes it.
    const generation = this.generationNow();
    // 1. The promotion is complete and in service.
    const running = this.deps.runningVersion();
    const live = await this.liveIdentity();
    let migrated: string | null = null;
    try { migrated = JSON.parse(readSmallTextSync(path.join(this.stateDir, 'state', 'last-migrated-version.json'), SMALL_MAX) ?? 'null')?.version ?? null; } catch { migrated = null; } // @silent-fallback-ok: unreadable means not proven, refused below
    if (!running || running !== live.version || migrated !== live.version) {
      throw new PassStop('skipped', 'not-in-service');
    }
    // 2. Healthy: up for the settle window on this build.
    if (this.now() - this.deps.processStartedAt < this.settleMs) throw new PassStop('skipped', 'settling');
    // 3. Nothing in flight (the restore lock is already ours).
    if (await this.inFlight()) throw new PassStop('skipped', 'promotion-or-restore-in-flight');

    const name = heldCopyName(live.version);
    const final = path.join(this.stateDir, name);
    const liveManifest = await manifestOf(this.live, false);
    this.assertStillOurs();

    // 5. Already held? Decided by the actual folder, never the record alone.
    const finalSt = await bigStat(final);
    if (finalSt) {
      if (!finalSt.isDirectory()) return { outcome: 'conflict', version: live.version, reason: 'final-name-not-a-directory' };
      try { await this.verifyAgainst(final, live, liveManifest); } catch (err) {
        return { outcome: 'conflict', version: live.version, reason: `occupant-does-not-verify:${err instanceof PassStop ? err.reason : 'error'}` };
      }
      const rec = this.readRecord();
      const own = rec.copies.find((c) => c.name === name && this.ownedSync(c, final) === null);
      const retired = await this.retireOlder(live, generation, name, preserved);
      return { outcome: own ? 'held' : 'held-not-product-made', version: live.version, bytes: liveManifest.bytes, ...(retired.length ? { retired } : {}) };
    }

    // 4. Room.
    const free = await this.freeBytes(this.stateDir);
    if (free < liveManifest.bytes * 2 + this.floorBytes) throw new PassStop('skipped', 'low-disk');

    // The costly action is bounded per build across restarts (HELD_COPY_ATTEMPTS).
    const buildKey = heldCopyBuildKey(live);
    const before = this.readRecord().attempts;
    const due = heldCopyAttemptDue(before, buildKey, this.now());
    if (!due.due) throw new PassStop('skipped', due.reason);

    // Stage: the folder and its marker (the nonce bound to the directory), then ONE record write
    // that carries both the spent attempt and the staging entry, after re-reading the record and
    // checking the count did not change. Nothing is copied before that write lands, so a killed
    // process cannot copy without the attempt counted, and no read between spend and staging can
    // replace the count.
    this.assertStillOurs();
    const nonce = crypto.randomBytes(16).toString('hex');
    const staging = this.tempPath('staging', nonce);
    await fs.promises.mkdir(staging, { mode: 0o700 });
    await fs.promises.writeFile(path.join(staging, OWNER_MARKER), JSON.stringify({ nonce, version: live.version }), { mode: 0o644, flag: 'wx' });
    const sst = await bigStat(staging);
    if (!sst) throw new PassStop('failed', 'staging-vanished');
    try {
      await this.deps.beforeAttemptRecordHook?.();
      const rec = this.readRecord();
      if (JSON.stringify(rec.attempts) !== JSON.stringify(before)) throw new PassStop('skipped', 'attempt-record-changed');
      this.assertStillOurs();
      rec.attempts = heldCopyAttemptSpent(before, buildKey, this.now());
      rec.pending = { kind: 'staging', nonce, dev: String(sst.dev), ino: String(sst.ino) };
      this.writeRecord(rec);
    } catch (err) {
      // Not recorded: remove the staging folder just made, through the same ownership test as any
      // other own temp folder (the restore lock still ours, a real directory with the same device,
      // inode and marker), and only while it holds nothing but the marker. On any doubt it is
      // kept and named in the result. Nothing was copied.
      try {
        const entries = await fs.promises.readdir(staging).catch(() => null);
        if (entries && entries.length === 1 && entries[0] === OWNER_MARKER) {
          await this.removeOwnTemp({ kind: 'staging', nonce, dev: String(sst.dev), ino: String(sst.ino) }, preserved);
        } else preserved.push(path.basename(staging)); // unexpected contents or an unreadable folder: kept and named
      } catch { preserved.push(path.basename(staging)); } // @silent-fallback-ok: kept and named in the result (a lost lock lands here)
      throw err;
    }
    const cleanup = async () => {
      let r2: HeldCopyRecord;
      try { r2 = this.readRecord(); } catch { preserved.push(path.basename(staging)); return; } // @silent-fallback-ok: an unsafe record is never rewritten; the staging folder is kept and named
      if (r2.pending?.nonce === nonce) {
        // A pass out of time may not remove anything: the entry stays, and the next pass removes the folder.
        try { await this.removeOwnTemp(r2.pending, preserved); } catch { return; } // @silent-fallback-ok: the next pass's reconcile retries it
        r2.pending = null;
        this.writeRecord(r2);
      }
    };
    try {
      // Entry by entry onto the staging folder (copying the folder onto an existing one is EEXIST on
      // some Node versions), cloned where the filesystem can. A marker the live install may carry
      // (a restore copies a held copy's entries) is never copied.
      for (const n of await fs.promises.readdir(this.live)) {
        if (n === OWNER_MARKER) continue;
        await fs.promises.cp(path.join(this.live, n), path.join(staging, n), {
          recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false, mode: fs.constants.COPYFILE_FICLONE,
        });
        this.assertStillOurs();
      }
      await this.deps.afterCopyHook?.();
      await this.verifyAgainst(staging, live, liveManifest);
      if (readMarkerSync(staging)?.nonce !== nonce) throw new PassStop('failed', 'verify:owner-marker');
      // Publish inside the swap lock, after a synchronous re-check: no switch since the generation
      // was read, the same live folder and digests, nothing in flight, nothing at the final name.
      withShadowSwapLock(this.stateDir, (stillHeld) => {
        this.assertNoSwapSync(live, generation, stillHeld);
        let occupied = true;
        try { fs.lstatSync(final); } catch { occupied = false; }
        if (occupied) throw new PassStop('conflict', 'final-name-appeared');
        keepCopyLocal(staging);
        fs.chmodSync(staging, 0o755);
        fs.renameSync(staging, final);
      }, { waitMs: this.deps.swapWaitMs });
    } catch (err) {
      await cleanup();
      if (err instanceof ShadowSwapBusyError) throw new PassStop('skipped', 'swap-lock-busy');
      if (err instanceof ShadowSwapUnsafeError) throw new PassStop('skipped', 'swap-lock-unsafe');
      throw err;
    }
    // Published: ownership is the published directory's identity plus the marker's nonce.
    const pst = await bigStat(final);
    const r3 = this.readRecord();
    r3.pending = null;
    if (r3.attempts?.buildKey === buildKey) r3.attempts = null; // published: the attempts for this build are done
    if (pst && pst.isDirectory() && String(pst.ino) === String(sst.ino) && readMarkerSync(final)?.nonce === nonce) {
      r3.copies.push({ name, version: live.version, dev: String(pst.dev), ino: String(pst.ino), pkgSha: live.pkgSha, nonce, madeAt: new Date(this.now()).toISOString(), bytes: liveManifest.bytes });
    }
    this.writeRecord(r3);
    // Read back at the final name.
    await this.verifyAgainst(final, live, liveManifest);
    await this.deps.beforeRetireHook?.();
    const retired = await this.retireOlder(live, generation, name, preserved);
    return { outcome: 'made', version: live.version, bytes: liveManifest.bytes, ...(retired.length ? { retired } : {}) };
  }

  /** The full ownership test for one recorded copy, synchronous so it can run inside the swap lock. */
  private ownedSync(e: HeldCopyEntry, dir: string, emptying = false): string | null {
    let st: fs.BigIntStats;
    try { st = fs.lstatSync(dir, { bigint: true }); } catch (err) { return (err as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : 'stat-failed'; } // @silent-fallback-ok: a stat error is a named reason and prevents removal in this pass; only ENOENT reads as missing
    if (!st.isDirectory()) return 'not-a-directory';
    if (path.dirname(dir) !== this.stateDir) return 'outside-state-dir';
    if (st.dev !== fs.statSync(this.stateDir, { bigint: true }).dev || String(st.ino) !== e.ino) return 'identity-differs';
    if (readMarkerSync(dir)?.nonce !== e.nonce) return 'owner-marker-differs';
    if (emptying && !fs.existsSync(path.join(dir, 'node_modules', 'instar', 'package.json'))) return null;
    try { if (sha256FileSync(path.join(dir, 'node_modules', 'instar', 'package.json')) !== e.pkgSha) return 'package-differs'; } catch { return 'package-unreadable'; } // @silent-fallback-ok: a named reason; every caller keeps the folder on any reason
    return null;
  }

  /**
   * Remove older copies the record owns. Each is first moved out of the helper's prefix inside the
   * swap lock (after the same no-switch re-check as publish, so a rollback or a switch away and back
   * since the copy began retires nothing), then validated again where it landed, and only then removed.
   */
  private async retireOlder(live: LiveIdentity, generation: string, keepName: string, preserved: string[]): Promise<string[]> {
    const retired: string[] = [];
    for (const e of this.readRecord().copies) {
      if (e.name === keepName) continue;
      let name: string;
      try { name = heldCopyName(e.version); } catch { preserved.push(e.name); continue; }
      if (name !== e.name) { preserved.push(e.name); continue; }
      const dir = path.join(this.stateDir, name);
      const retiring = this.tempPath('retiring', e.nonce);
      let moved = false;
      try {
        withShadowSwapLock(this.stateDir, (stillHeld) => {
          this.assertNoSwapSync(live, generation, stillHeld);
          const why = this.ownedSync(e, dir);
          if (why) throw new PassStop('skipped', `retire-preserved:${why}`);
          let occupied = true;
          try { fs.lstatSync(retiring); } catch { occupied = false; }
          if (occupied) throw new PassStop('skipped', 'retire-preserved:retiring-name-occupied');
          const rec = this.readRecord();
          rec.pending = { kind: 'retiring', nonce: e.nonce, dev: e.dev, ino: e.ino };
          this.writeRecord(rec);
          fs.renameSync(dir, retiring);
          moved = true;
        }, { waitMs: this.deps.swapWaitMs });
      } catch (err) {
        // @silent-fallback-ok: the folder is kept; its name and the reason go into the pass result's preserved list
        preserved.push(e.name);
        if (err instanceof ShadowSwapUnsafeError || (err instanceof PassStop && ['install-switched', 'live-install-changed', 'promotion-or-restore-in-flight', 'swap-generation-unsafe', 'restore-lock-lost', 'swap-lock-lost', 'budget-exceeded'].includes(err.reason))) {
          // A switch or rollback since the copy began: retire nothing this pass; the next pass decides again.
          preserved.push(`retire-deferred:${err instanceof PassStop ? err.reason : 'swap-lock-unsafe'}`);
          break;
        }
        preserved.push(err instanceof PassStop ? err.reason : `retire-preserved:${err instanceof Error ? err.name : 'unknown-error'}`);
        if (!moved) { const r = this.readRecord(); if (r.pending?.kind === 'retiring' && r.pending.nonce === e.nonce) { r.pending = null; this.writeRecord(r); } }
        continue;
      }
      await this.deps.afterRetireMoveHook?.(retiring);
      // Validate the moved folder again before the recursive removal; on any doubt, preserve it.
      const after = this.ownedSync(e, retiring);
      if (after) {
        preserved.push(path.basename(retiring), `retire-preserved:${after}`);
        const r = this.readRecord();
        r.pending = null;
        r.copies = r.copies.filter((c) => c.nonce !== e.nonce);
        this.writeRecord(r);
        continue;
      }
      this.assertStillOurs();
      const begun = this.readRecord();
      if (begun.pending?.nonce === e.nonce) { begun.pending.emptying = true; this.writeRecord(begun); }
      try {
        await this.emptyOwn(retiring, 'HeldInServiceCopy.retire-own-older');
      } catch (err) {
        if (!(err instanceof PassStop)) throw err;
        preserved.push(`retire-deferred:${err.reason}`); // the record still names the folder: the next pass goes on
        break;
      }
      const r = this.readRecord();
      r.pending = null;
      r.copies = r.copies.filter((c) => c.nonce !== e.nonce);
      this.writeRecord(r);
      retired.push(e.name);
    }
    return retired;
  }
}
