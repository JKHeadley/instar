/**
 * externalCaches — where the two large downloads an agent needs at run time live, and how
 * they are kept healthy (docs/specs/caches-outside-install-folder.md).
 *
 *   - the embedding model  → <stateDir>/state/caches/models/
 *   - the cloudflared binary → <stateDir>/state/caches/cloudflared/cloudflared[.exe]
 *
 * Both used to be written inside the install folder (`.instar/shadow-install/node_modules`),
 * so every update threw them away (about 130 MB re-downloaded before semantic search and the
 * tunnel worked again) and the installed tree drifted from the staged one. `<stateDir>/state/`
 * is never replaced by an update and is ignored by both git paths.
 *
 * Rules this module enforces (spec §1, §3):
 *   - every delete goes through SafeFsExecutor's async methods; all other file work is async;
 *   - one per-process, non-re-entrant async lock per cache folder serialises the short steps
 *     that change the cache's files (model loads, renames into place, the temp sweep);
 *   - downloads and their `--version` probes never hold the lock; only the final rename does;
 *   - temp folders are `<name>.tmp-<pid>-<random>` beside the target (same disk, atomic rename);
 *   - a heal is attempted at most once per instar version per machine (heal-<kind>.json);
 *   - `CLOUDFLARED_BIN` (non-empty) wins: nothing is installed, checked, healed or deleted.
 *
 * cloudflared freshness is by parity with the old package install: it is re-installed once per
 * instar version through the same install path (as every update used to re-run the package
 * install), installed when missing, and healed once per instar version when damaged. A failed
 * per-version re-install keeps the working binary. There is NO automatic refresh between
 * versions (security review 2026-12-08); adding one back needs independently trusted
 * digest/signature verification before anything is executed or swapped in, and a re-check of
 * the staged bytes at swap.
 */

import { promises as fsp } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';

// ─── Paths ────────────────────────────────────────────────────────

export type CacheKind = 'model' | 'cloudflared';

export function externalCacheRoot(stateDir: string): string {
  return path.join(stateDir, 'state', 'caches');
}

export function modelCacheDir(stateDir: string): string {
  return path.join(externalCacheRoot(stateDir), 'models');
}

export function cloudflaredCacheDir(stateDir: string): string {
  return path.join(externalCacheRoot(stateDir), 'cloudflared');
}

export function cloudflaredBinName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
}

/**
 * The one cloudflared path every existence check, install, token-file check and spawn uses.
 * `CLOUDFLARED_BIN` set (non-empty) → the operator's binary, never installed, healed or deleted.
 */
export function resolveCloudflaredBin(
  stateDir: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): { path: string; managed: boolean } {
  const override = env.CLOUDFLARED_BIN;
  if (typeof override === 'string' && override.length > 0) return { path: override, managed: false };
  const join = platform === 'win32' ? path.win32.join : path.posix.join;
  return { path: join(stateDir, 'state', 'caches', 'cloudflared', cloudflaredBinName(platform)), managed: true };
}

/** True when `cacheDir` is the models folder of an external cache root (…/state/caches/models). */
export function isExternalModelCacheDir(cacheDir: string): boolean {
  const resolved = path.resolve(cacheDir);
  return path.basename(resolved) === 'models'
    && path.basename(path.dirname(resolved)) === 'caches'
    && path.basename(path.dirname(path.dirname(resolved))) === 'state';
}

export const SPOTLIGHT_MARKER = '.metadata_never_index';

/**
 * Create (or tighten) the cache root to 0700 with a Spotlight marker, before any library
 * writes into it. Idempotent.
 */
export async function ensureCacheRoot(root: string): Promise<void> {
  await fsp.mkdir(root, { recursive: true, mode: 0o700 });
  await fsp.chmod(root, 0o700);
  const marker = path.join(root, SPOTLIGHT_MARKER);
  try {
    await fsp.access(marker);
  } catch {
    await fsp.writeFile(marker, '');
  }
}

/** Root for a models folder: only an external cache layout gets its root created/tightened. */
export async function prepareModelCacheDir(cacheDir: string): Promise<void> {
  if (isExternalModelCacheDir(cacheDir)) await ensureCacheRoot(path.dirname(path.resolve(cacheDir)));
  await fsp.mkdir(cacheDir, { recursive: true });
}

// ─── Lock, in-flight set, temp names ──────────────────────────────

const locks = new Map<string, Promise<void>>();

/**
 * Per-process async lock keyed by cache folder. NOT re-entrant: code already inside the
 * section must call unlocked inner helpers, never `withCacheLock` again for the same folder.
 */
export async function withCacheLock<T>(cacheDir: string, fn: () => Promise<T>): Promise<T> {
  const key = path.resolve(cacheDir);
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => { release = r; });
  const tail = prev.then(() => mine);
  locks.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === tail) locks.delete(key);
  }
}

/** Temp folders a running download in THIS process is filling. The sweep never removes these. */
const inFlightTemps = new Set<string>();

export function inFlightTempPaths(): ReadonlySet<string> {
  return inFlightTemps;
}

export function tempNameFor(target: string): string {
  return `${target}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
}

const TEMP_RE = /\.tmp-(\d+)-[0-9a-f]+$/;

function pidIsLive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) { // @silent-fallback-ok — a liveness probe: the error IS the answer
    // ESRCH = no such process. EPERM = exists but not ours → live.
    return (err as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/**
 * Remove `*.tmp-<pid>-<random>` siblings in `dir` whose writer is gone: the pid is not a live
 * process, or it is this process and the folder is not in the in-flight set. A live or
 * unparseable pid is left alone. Call under the cache's lock.
 */
export async function sweepTempsUnlocked(dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await fsp.readdir(dir);
  } catch {
    return []; // @silent-fallback-ok — no folder yet means nothing to sweep
  }
  const removed: string[] = [];
  for (const name of names) {
    const m = TEMP_RE.exec(name);
    if (!m) continue;
    const pid = Number(m[1]);
    if (!Number.isSafeInteger(pid) || pid <= 0) continue;
    const full = path.join(dir, name);
    const orphan = pid === process.pid ? !inFlightTemps.has(full) : !pidIsLive(pid);
    if (!orphan) continue;
    try {
      await SafeFsExecutor.safeRm(full, { recursive: true, force: true, operation: 'externalCaches.sweepTemps' });
      removed.push(full);
    } catch {
      // @silent-fallback-ok — a temp folder that cannot be removed now is retried at the next sweep
    }
  }
  return removed;
}

// ─── Small JSON records (temp + rename) ───────────────────────────

async function readJson<T extends object>(file: string): Promise<Partial<T>> {
  try {
    const parsed = JSON.parse(await fsp.readFile(file, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {}; // @silent-fallback-ok — unreadable or missing means "nothing recorded"
  }
}

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = tempNameFor(file);
  try {
    await fsp.writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
    await fsp.rename(tmp, file);
  } finally {
    try {
      await fsp.access(tmp);
      await SafeFsExecutor.safeUnlink(tmp, { operation: 'externalCaches.writeJsonAtomic' });
    } catch { /* @silent-fallback-ok — temp already renamed into place */ }
  }
}

// ─── Heal budget (once per instar version per machine) ────────────

/**
 * One record per kind (heal-model.json, heal-cloudflared.json). Each kind's record is only ever
 * written under that kind's own lock, so a model heal and a cloudflared heal running at the same
 * boot can never overwrite each other's entry (one shared file under two different locks could).
 */
export function healFilePath(root: string, kind: CacheKind): string {
  return path.join(root, `heal-${kind}.json`);
}

/** The marker only gates an attempt; it is never trusted as proof of anything. */
export async function healBudgetUnused(root: string, kind: CacheKind, instarVersion: string): Promise<boolean> {
  const record = await readJson<{ version?: string }>(healFilePath(root, kind));
  return record.version !== instarVersion;
}

export async function recordHeal(root: string, kind: CacheKind, instarVersion: string): Promise<void> {
  await writeJsonAtomic(healFilePath(root, kind), { version: instarVersion });
}

export async function currentInstarVersion(): Promise<string> {
  const { getInstarVersion } = await import('./Config.js');
  return getInstarVersion();
}

export function reportCacheDegradation(event: { feature: string; primary: string; fallback: string; reason: string; impact: string }): void {
  try {
    DegradationReporter.getInstance().report(event);
  } catch {
    // @silent-fallback-ok — the reporter itself failing must never break a tunnel start or a model load
  }
}

// ─── cloudflared version parsing ──────────────────────────────────

/** `cloudflared version 2025.11.1 (built 2025-11-13-1316 UTC)` → `2025.11.1`. */
export function parseCloudflaredVersion(output: string): string | null {
  const m = /cloudflared version (\d{4})\.(\d{1,2})\.(\d{1,3})\b/.exec(output);
  return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : null;
}

// ─── cloudflared `--version` probe ────────────────────────────────

export type ProbeResult =
  | { kind: 'ok'; version: string | null }
  | { kind: 'timeout' }
  | { kind: 'damaged'; reason: string }
  | { kind: 'eacces'; reason: string }
  | { kind: 'missing' };

/**
 * Run `<bin> --version`. Timeout = unknown (never damage); non-zero exit or ENOEXEC = possible
 * damage; EACCES = permission/host restriction (reported, never healed).
 */
export function probeCloudflaredVersion(bin: string, timeoutMs: number): Promise<ProbeResult> {
  return new Promise((resolve) => {
    execFile(bin, ['--version'], { timeout: timeoutMs, encoding: 'utf-8', windowsHide: true }, (err, stdout, stderr) => {
      const out = `${stdout ?? ''}\n${stderr ?? ''}`;
      if (!err) { resolve({ kind: 'ok', version: parseCloudflaredVersion(out) }); return; }
      const e = err as unknown as { message: string; killed?: boolean; signal?: string | null; code?: string | number | null };
      // execFile's own timeout kills the child and sets `killed`; a crash by signal is damage.
      if (e.killed) { resolve({ kind: 'timeout' }); return; }
      if (e.code === 'ENOENT') { resolve({ kind: 'missing' }); return; }
      if (e.code === 'EACCES') { resolve({ kind: 'eacces', reason: e.message }); return; }
      if (e.code === 'ENOEXEC') { resolve({ kind: 'damaged', reason: 'ENOEXEC: not an executable for this machine' }); return; }
      if (typeof e.code === 'number') { resolve({ kind: 'damaged', reason: `--version exited ${e.code}` }); return; }
      if (e.signal) { resolve({ kind: 'damaged', reason: `--version was killed by ${e.signal}` }); return; }
      resolve({ kind: 'damaged', reason: e.message });
    });
  });
}

// ─── Managed cloudflared ──────────────────────────────────────────

export interface CloudflaredRecord {
  fetchedAt?: string;
  /** The instar version whose once-per-version install was claimed (recorded BEFORE the download). */
  installedFor?: string;
}

export interface CloudflaredCacheDeps {
  /** The `cloudflared` package's `install(to)`: no version given = its default (the current release). */
  install: (to: string) => Promise<string>;
  probe: (bin: string, timeoutMs: number) => Promise<ProbeResult>;
  instarVersion: () => Promise<string>;
  report: (event: { feature: string; primary: string; fallback: string; reason: string; impact: string }) => void;
  /** A download is abandoned when its temp files have not grown for this long (default 2 min). */
  stallMs: number;
  stallPollMs: number;
  /** Install probe timeout (default 60 s: a fresh binary on a loaded Mac is slow to first start). */
  installProbeTimeoutMs: number;
  /** Start probe timeout (default 10 s). */
  startProbeTimeoutMs: number;
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
}

/** At most one cloudflared download in flight per process, per cache folder. */
const downloadsInFlight = new Map<string, { dest: string; promise: Promise<boolean> }>();

export function cloudflaredDownloadInFlight(cacheDir: string): boolean {
  return downloadsInFlight.has(path.resolve(cacheDir));
}

async function exists(p: string): Promise<boolean> {
  try { await fsp.access(p); return true; } catch { return false; } // @silent-fallback-ok — an existence probe: absent is the answer
}

async function treeSize(dir: string): Promise<number> {
  let total = 0;
  let entries: import('node:fs').Dirent[];
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return 0; } // @silent-fallback-ok — no temp folder yet: nothing written
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    try {
      if (ent.isDirectory()) total += await treeSize(full);
      else total += (await fsp.stat(full)).size;
    } catch { /* @silent-fallback-ok — a file renamed away mid-walk */ }
  }
  return total;
}

export class CloudflaredCache {
  readonly binPath: string;
  readonly managed: boolean;
  readonly dir: string;
  readonly root: string;
  readonly recordPath: string;
  private readonly deps: CloudflaredCacheDeps;

  constructor(stateDir: string, deps: Partial<CloudflaredCacheDeps> & Pick<CloudflaredCacheDeps, 'install'>) {
    this.deps = {
      probe: probeCloudflaredVersion,
      instarVersion: currentInstarVersion,
      report: reportCacheDegradation,
      stallMs: 120_000,
      stallPollMs: 5_000,
      installProbeTimeoutMs: 60_000,
      startProbeTimeoutMs: 10_000,
      env: process.env,
      platform: process.platform,
      ...deps,
    };
    const resolved = resolveCloudflaredBin(stateDir, this.deps.env, this.deps.platform);
    this.binPath = resolved.path;
    this.managed = resolved.managed;
    this.root = externalCacheRoot(stateDir);
    this.dir = cloudflaredCacheDir(stateDir);
    this.recordPath = path.join(this.dir, 'cloudflared.json');
  }

  private readRecord(): Promise<Partial<CloudflaredRecord>> {
    return readJson<CloudflaredRecord>(this.recordPath);
  }

  /**
   * Under the lock: remove a `cloudflared.next[.exe]` staged by an older build that had the
   * (removed) automatic refresh. It is never run or swapped in. Never throws.
   */
  private async removeLegacyStagedUnlocked(): Promise<void> {
    for (const name of ['cloudflared.next', 'cloudflared.next.exe']) {
      const legacy = path.join(this.dir, name);
      if (!(await exists(legacy))) continue;
      try {
        await SafeFsExecutor.safeRm(legacy, { force: true, operation: 'externalCaches.removeLegacyStagedCloudflared' });
      } catch { /* @silent-fallback-ok — never run; retried at the next start */ }
    }
  }

  private async updateRecord(patch: Partial<CloudflaredRecord>): Promise<void> {
    const current = await this.readRecord();
    const next: Record<string, unknown> = { ...current, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    await writeJsonAtomic(this.recordPath, next);
  }

  /**
   * Everything that must happen at a tunnel start, BEFORE anything is spawned:
   * sweep orphaned temps (and a leftover `.next` from an older build), install a missing
   * binary, re-install once per instar version (parity with the old package install every
   * update ran), probe the binary and heal possible damage once per instar version. Throws
   * `binary-missing: …` only when no usable binary can exist (missing, or damaged and the heal
   * failed); a failed per-version re-install keeps the working binary and never throws.
   * Nothing here contacts a release index. Unmanaged (`CLOUDFLARED_BIN`) does nothing.
   */
  async prepareForStart(opts: { installIfMissing?: boolean } = {}): Promise<void> {
    if (!this.managed) return;
    const installIfMissing = opts.installIfMissing ?? true;
    await ensureCacheRoot(this.root);
    await fsp.mkdir(this.dir, { recursive: true, mode: 0o700 });

    await withCacheLock(this.dir, async () => {
      await sweepTempsUnlocked(this.dir);
      await this.removeLegacyStagedUnlocked();
    });

    const version = await this.deps.instarVersion();

    if (!installIfMissing) {
      // No-download mode (named tunnel in config-file mode): exactly the old route. Spawn the
      // binary that is there; never install, re-install, probe or heal (Identity 7090ab5f).
      if (!(await exists(this.binPath))) throw new Error(`binary-missing: cloudflared binary not installed: ${this.binPath}`);
      return;
    }

    if (!(await exists(this.binPath))) {
      // Claimed before the download, like the heal budget: this install is this version's install.
      await withCacheLock(this.dir, () => this.updateRecord({ installedFor: version }));
      const ok = await this.download({ dest: this.binPath });
      if (!ok || !(await exists(this.binPath))) {
        throw new Error('binary-missing: cloudflared install failed (download failed, stalled or did not verify)');
      }
      return;
    }

    // Once per instar version: re-run the same install, as every update used to (parity).
    // Recorded BEFORE the download, under the lock, so a crash loop cannot re-download every boot.
    const reinstallDue = await withCacheLock(this.dir, async () => {
      const record = await this.readRecord();
      if (record.installedFor === version) return false;
      await this.updateRecord({ installedFor: version });
      return true;
    });
    if (reinstallDue) {
      const ok = await this.download({ dest: this.binPath });
      if (ok) return; // the new binary already passed its install probe
      this.deps.report({
        feature: 'Tunnel.cloudflaredBinary',
        primary: 're-install cloudflared once for this instar version, as every update did',
        fallback: 'keep the current cloudflared binary',
        reason: 'the per-version cloudflared download failed, stalled or did not verify',
        impact: 'the tunnel keeps running on the previous cloudflared release until the next instar version',
      });
      // Fall through: the existing binary is untouched and the start continues normally.
    }

    const probe = await this.deps.probe(this.binPath, this.deps.startProbeTimeoutMs);
    if (probe.kind === 'ok' || probe.kind === 'timeout') return; // timeout = unknown, proceed as today
    if (probe.kind === 'eacces') {
      this.deps.report({
        feature: 'Tunnel.cloudflaredBinary',
        primary: 'run the cached cloudflared binary',
        fallback: 'start the tunnel as is; the binary is not replaced',
        reason: `cloudflared could not be run (permission or host restriction): ${probe.reason}`,
        impact: 'the dashboard tunnel may not start until the permission is fixed',
      });
      return;
    }
    // 'damaged' (non-zero exit / ENOEXEC) or vanished between checks ('missing').
    const reason = probe.kind === 'damaged' ? probe.reason : 'binary vanished';
    const claimed = await withCacheLock(this.dir, async () => {
      if (!(await healBudgetUnused(this.root, 'cloudflared', version))) return false;
      await recordHeal(this.root, 'cloudflared', version);
      return true;
    });
    if (!claimed) {
      this.deps.report({
        feature: 'Tunnel.cloudflaredBinary',
        primary: 'run the cached cloudflared binary',
        fallback: 'start the tunnel with the current binary; the next instar version may heal it',
        reason: `cloudflared looks damaged (${reason}) and this version already used its one heal`,
        impact: 'the dashboard tunnel may fail to start until the next update',
      });
      return;
    }
    const healed = await this.download({ dest: this.binPath });
    if (!healed) {
      this.deps.report({
        feature: 'Tunnel.cloudflaredBinary',
        primary: 'replace a damaged cloudflared binary with a verified download',
        fallback: 'keep the existing binary untouched',
        reason: `cloudflared looks damaged (${reason}) and the replacement download failed or stalled`,
        impact: 'the dashboard tunnel is unavailable until the next instar version retries the heal',
      });
      throw new Error(`binary-missing: cloudflared looks damaged (${reason}) and the heal did not complete`);
    }
  }

  /**
   * Download + chmod + `--version` probe in a pid-named temp folder OUTSIDE the lock; rename
   * into `dest` under the lock only when verified. Abandoned when the temp files stop growing
   * for `stallMs`. At most one per process: a caller finding one running waits for it.
   */
  private download(opts: { dest: string }): Promise<boolean> {
    const key = path.resolve(this.dir);
    const running = downloadsInFlight.get(key);
    // Never start a second one: wait for it, and count it only if it filled the same target.
    if (running) return running.promise.then((ok) => ok && running.dest === opts.dest);
    const entry = { dest: opts.dest, promise: Promise.resolve(false) };
    entry.promise = new Promise<boolean>((resolve) => {
      let settled = false;
      this.runDownload(opts, (v) => {
        if (settled) return;
        settled = true;
        if (downloadsInFlight.get(key) === entry) downloadsInFlight.delete(key); // abandonment frees the slot at once
        resolve(v);
      });
    });
    downloadsInFlight.set(key, entry);
    return entry.promise;
  }

  private runDownload(opts: { dest: string }, done: (ok: boolean) => void): void {
    const tmpDir = tempNameFor(opts.dest);
    const tmpBin = path.join(tmpDir, cloudflaredBinName(this.deps.platform));
    let abandoned = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    inFlightTemps.add(tmpDir); // before the folder exists, so a sweep never sees it unclaimed

    const stopWatch = () => { if (timer) { clearInterval(timer); timer = null; } };
    const abandon = () => {
      if (abandoned) return;
      abandoned = true;
      stopWatch();
      inFlightTemps.delete(tmpDir); // the next sweep removes the folder (own pid, not in set)
      done(false);
    };

    const work = async (): Promise<boolean> => {
      await fsp.mkdir(tmpDir, { recursive: true, mode: 0o700 });
      let lastSize = -1;
      let lastGrowth = Date.now();
      timer = setInterval(() => {
        void treeSize(tmpDir).then((size) => {
          if (size !== lastSize) { lastSize = size; lastGrowth = Date.now(); return; }
          if (Date.now() - lastGrowth >= this.deps.stallMs) abandon();
        });
      }, this.deps.stallPollMs);
      timer.unref?.();

      await this.deps.install(tmpBin);
      stopWatch();
      if (abandoned) return false;
      await fsp.chmod(tmpBin, 0o755);
      const probe = await this.deps.probe(tmpBin, this.deps.installProbeTimeoutMs);
      if (abandoned) return false;
      if (probe.kind !== 'ok') return false;
      return withCacheLock(this.dir, async () => {
        if (abandoned) return false; // a late completion renames nothing
        await fsp.rename(tmpBin, opts.dest);
        await this.updateRecord({ fetchedAt: new Date().toISOString() });
        return true;
      });
    };

    void work()
      .catch(() => false) // @silent-fallback-ok — any failure leaves the existing binary untouched; callers report
      .then(async (ok) => {
        stopWatch();
        if (!abandoned) {
          try {
            if (await exists(tmpDir)) {
              await SafeFsExecutor.safeRm(tmpDir, { recursive: true, force: true, operation: 'externalCaches.cloudflaredDownloadCleanup' });
            }
          } catch { /* @silent-fallback-ok — an orphaned temp is removed by the next sweep */ }
          inFlightTemps.delete(tmpDir);
          done(ok);
        }
      });
  }
}
