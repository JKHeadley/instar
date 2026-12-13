/**
 * Dependency cache per lockfile hash (docs/specs/feedback-triage-and-execution.md §4 step 3).
 *
 * Built by trusted code from the BASE SHA's manifests only — no script from any feedback branch
 * ever runs during install (`--ignore-scripts`). Then only a pinned allow-list of native modules
 * is built: copied from the agent home when the module version and Node ABI match (no network),
 * otherwise rebuilt inside the sandbox runtime with network limited to the npm registry, GitHub
 * release-asset hosts and nodejs.org. Session workspaces link `node_modules` to the cache, which
 * the confinement policy makes read-only. The two most recent hashes (plus any in use) are kept.
 */
import { createHash } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { SafeGitExecutor } from '../../core/SafeGitExecutor.js';
import { removeAttemptTree } from './attemptFs.js';
import { NATIVE_REBUILD_ALLOWLIST, NATIVE_REBUILD_NETWORK, CONFINED_COMMAND_TIMEOUT_MS, buildSandboxRuntimeSettings, confinedEnv } from './executePolicy.js';
import type { ConfinedRunner, ConfinedResult } from './ConfinedRunner.js';
import { scrubForStore } from '../../core/durableSecretScrub.js';

const execFileAsync = promisify(execFile);

/**
 * Sibling scripts that `scripts/fix-better-sqlite3.cjs` requires by relative path. node resolves a
 * relative require from the SCRIPT's directory, so each must be copied next to it in the cache or the
 * script dies with `Cannot find module` before doing any work. Ratcheted by a test that parses the
 * script's own requires, so a future third sibling cannot be forgotten.
 */
export const FIX_SCRIPT_SIBLINGS = ['resolve-node-binary.cjs'] as const;

export interface DepsCacheSize {
  bytes: number;
  state: 'pending' | 'current' | 'stale' | 'capped' | 'unavailable';
}

export interface DepsCachePort {
  /** Ensure the cache for `baseSha` exists; returns its directory (holding node_modules). */
  ensure(sourceRepoPath: string, baseSha: string): Promise<{ ok: true; dir: string; hash: string; gateKey?: string } | { ok: false; reason: string }>;
  /** Evict all but the two most recent caches and any in `inUse`. */
  evict(inUse: Set<string>): number;
  /** The latest size measurement. May start an asynchronous refresh. */
  sizeSnapshot(): DepsCacheSize;
}

export interface DepsCacheOptions {
  root: string;
  agentHome: string;
  trashRoot: string;
  runner: ConfinedRunner;
  /** Read a file at a commit in the trusted checkout (null when absent). */
  readAtCommit?: (sourceRepoPath: string, sha: string, file: string) => string | null;
  /** List files under a path at a commit. */
  listAtCommit?: (sourceRepoPath: string, sha: string, dir: string) => string[];
  /** Run the trusted install (unconfined, base-SHA manifests only, no scripts). */
  install?: (dir: string, tool: 'pnpm' | 'npm') => Promise<void>;
  hasPnpm?: () => boolean;
  /**
   * Does this native binary load under the Node that runs attempts (the server's own node)? A copied or
   * rebuilt binary is used only when it does. Tests inject a stand-in; production loads it for real.
   */
  loadsNative?: (binaryPath: string) => boolean;
  testRunnerHoldersFile: string;
}

/**
 * Bumped when a cache built by an earlier layout cannot be trusted. Layout 2 (2026-11-28): layout-1
 * caches could hold a native binary built for ANOTHER Node: the binary was copied from the agent home
 * by package version alone, and the home's node_modules were built by a different Node (v22) than the
 * server's (v24), so every attempt's `sqlite-open` probe failed ERR_DLOPEN_FAILED.
 */
export const DEPS_CACHE_LAYOUT = '2';

const SIZE_FRESH_MS = 5 * 60_000;
const SIZE_RETRY_MS = 60_000;
const SIZE_SCAN_BUDGET_MS = 15_000;
const SIZE_SCAN_MAX_ENTRIES = 500_000;
const SIZE_SCAN_MAX_DEPTH = 64;

/** The executor owns this root. Ignore symlinks at every level, including the root. */
export async function scanDepsCacheSize(
  root: string,
  { budgetMs = SIZE_SCAN_BUDGET_MS, maxEntries = SIZE_SCAN_MAX_ENTRIES } = {},
): Promise<DepsCacheSize> {
  const deadline = performance.now() + budgetMs;
  let bytes = 0;
  let entries = 0;
  const withinBudget = () => performance.now() < deadline;

  async function walk(directory: string, depth: number): Promise<boolean> {
    if (!withinBudget() || depth >= SIZE_SCAN_MAX_DEPTH) return false;
    const stat = await fs.promises.lstat(directory);
    if (!withinBudget()) return false;
    if (!stat.isDirectory()) return true;
    const handle = await fs.promises.opendir(directory);
    for await (const entry of handle) {
      if (!withinBudget() || entries >= maxEntries) return false;
      entries++;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!await walk(full, depth + 1)) return false;
      } else {
        const file = await fs.promises.lstat(full);
        if (!file.isSymbolicLink() && !file.isDirectory()) bytes += file.size;
      }
    }
    return withinBudget();
  }

  try {
    const complete = await walk(root, 0);
    return { bytes, state: complete ? 'current' : 'capped' };
  } catch (error) {
    // An absent root is an empty cache. An unreadable root or child gives no complete result.
    const failure = error as NodeJS.ErrnoException;
    if (failure.code === 'ENOENT' && failure.path === root && entries === 0) {
      return { bytes: 0, state: 'current' };
    }
    return { bytes: 0, state: 'unavailable' };
  }
}


/** Load the binary in a child of THIS node (the one attempts run under): exit 0 means it loads. */
export function defaultLoadsNative(binaryPath: string): boolean {
  const r = spawnSync(process.execPath, ['-e', `process.dlopen({ exports: {} }, ${JSON.stringify(binaryPath)})`], { timeout: 20_000, stdio: 'ignore' });
  return r.status === 0;
}

export function defaultReadAtCommit(sourceRepoPath: string, sha: string, file: string): string | null {
  try { return SafeGitExecutor.readSync(['show', `${sha}:${file}`], { cwd: sourceRepoPath, operation: 'feedback-execute read base manifest', sourceTreeReadOk: true, maxBuffer: 64 * 1024 * 1024 }); }
  catch { return null; } // @silent-fallback-ok: an absent manifest at the base SHA is simply not part of the install
}

export function defaultListAtCommit(sourceRepoPath: string, sha: string, dir: string): string[] {
  try {
    return SafeGitExecutor.readSync(['ls-tree', '-r', '--name-only', sha, '--', dir], { cwd: sourceRepoPath, operation: 'feedback-execute list base manifests', sourceTreeReadOk: true })
      .split('\n').filter(Boolean);
  } catch { return []; } // @silent-fallback-ok: no workspace packages at the base SHA
}

/**
 * Every release bumps the project's own version in package.json and package-lock.json. That changes
 * no dependency, so it must not change the cache key: each release forced a new install and native
 * rebuild, and two attempts on 2026-11-07 ended when that rebuild hit its time limit.
 */
export function dependencyManifestText(text: string): string {
  try {
    const parsed = JSON.parse(text) as { version?: unknown; packages?: Record<string, { version?: unknown }> };
    if (!parsed || typeof parsed !== 'object') return text;
    delete parsed.version;
    if (parsed.packages?.['']) delete parsed.packages[''].version;
    return JSON.stringify(parsed);
  } catch { return text; } // @silent-fallback-ok: a lockfile that is not JSON (pnpm) has no project version at its root
}

export class DepsCache implements DepsCachePort {
  private size: DepsCacheSize = { bytes: 0, state: 'pending' };
  private lastCompleteBytes: number | undefined;
  private sizeNextScan = 0;
  private sizeScanRunning = false;
  private sizeGeneration = 0;
  private sizeMutations = 0;
  private readonly ensured = new Map<string, { ok: true; dir: string; hash: string; gateKey: string }>();

  constructor(private readonly opts: DepsCacheOptions) {}

  private read(src: string, sha: string, file: string): string | null { return (this.opts.readAtCommit ?? defaultReadAtCommit)(src, sha, file); }

  async ensure(sourceRepoPath: string, baseSha: string): Promise<{ ok: true; dir: string; hash: string; gateKey: string } | { ok: false; reason: string }> {
    // Manifests at a fixed commit never change. Without this, every attempt ran three synchronous
    // `git show` reads (multi-MB lockfiles) on the server's main thread even when the cache was ready.
    // The marker check sends an evicted or discarded cache back through the full path below.
    const known = this.ensured.get(baseSha);
    if (known && fs.existsSync(path.join(known.dir, '.ready'))) return known;
    const pnpmLock = this.read(sourceRepoPath, baseSha, 'pnpm-lock.yaml');
    const npmLock = this.read(sourceRepoPath, baseSha, 'package-lock.json');
    const pkg = this.read(sourceRepoPath, baseSha, 'package.json');
    if (!pkg || (!pnpmLock && !npmLock)) return { ok: false, reason: 'lockfile-missing-at-base' };
    const tool: 'pnpm' | 'npm' = pnpmLock && (this.opts.hasPnpm ?? defaultHasPnpm)() ? 'pnpm' : 'npm';
    const lock = tool === 'pnpm' ? pnpmLock! : npmLock;
    if (!lock) return { ok: false, reason: 'lockfile-missing-at-base' };
    const hash = createHash('sha256').update(`${tool}\n${process.versions.modules}\nlayout:${DEPS_CACHE_LAYOUT}\n${dependencyManifestText(pkg)}\n${dependencyManifestText(lock)}`).digest('hex').slice(0, 20);
    // The base gate still reruns for each release: it is what catches a red main before an item pays for it.
    const gateKey = createHash('sha256').update(`${tool}\n${process.versions.modules}\n${pkg}\n${lock}`).digest('hex').slice(0, 20);
    const dir = path.join(this.opts.root, hash);
    const ready = { ok: true as const, dir, hash, gateKey };
    if (fs.existsSync(path.join(dir, '.ready'))) { this.ensured.set(baseSha, ready); return ready; }
    this.invalidateSize();
    removeAttemptTree(dir, this.opts.trashRoot, 'feedback-execute discard partial deps cache');
    fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
    this.sizeMutations++;
    try {
      // Base-SHA manifests only.
      fs.writeFileSync(path.join(dir, 'package.json'), pkg);
      fs.writeFileSync(path.join(dir, tool === 'pnpm' ? 'pnpm-lock.yaml' : 'package-lock.json'), lock);
      for (const extra of ['pnpm-workspace.yaml', '.npmrc']) {
        const text = this.read(sourceRepoPath, baseSha, extra);
        if (text !== null) fs.writeFileSync(path.join(dir, extra), text);
      }
      for (const file of (this.opts.listAtCommit ?? defaultListAtCommit)(sourceRepoPath, baseSha, 'packages')) {
        if (!file.endsWith('/package.json') || file.split('/').includes('..')) continue;
        const text = this.read(sourceRepoPath, baseSha, file);
        if (text === null) continue;
        fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
        fs.writeFileSync(path.join(dir, file), text);
      }
      await (this.opts.install ?? defaultInstall)(dir, tool);
      await this.buildNatives(dir, sourceRepoPath, baseSha);
      fs.writeFileSync(path.join(dir, '.ready'), JSON.stringify({ hash, tool, builtAt: new Date().toISOString(), nodeAbi: process.versions.modules }));
      this.ensured.set(baseSha, ready);
      return ready;
    } catch (error) {
      try { removeAttemptTree(dir, this.opts.trashRoot, 'feedback-execute discard failed deps cache'); } catch { /* @silent-fallback-ok: the next ensure() discards a partial cache before rebuilding */ }
      return { ok: false, reason: `deps-install-failed: ${error instanceof Error ? error.message.slice(0, 400) : 'unknown'}` };
    } finally {
      this.sizeMutations--;
      this.invalidateSize();
    }
  }

  /** Copy a same-version, same-ABI binary from the agent home; otherwise rebuild confined with a narrow network allowlist. */
  private async buildNatives(dir: string, sourceRepoPath: string, baseSha: string): Promise<void> {
    const needRebuild: string[] = [];
    for (const mod of NATIVE_REBUILD_ALLOWLIST) {
      const cacheMod = path.join(dir, 'node_modules', mod);
      if (!fs.existsSync(cacheMod)) continue;
      const homeMod = path.join(this.opts.agentHome, 'node_modules', mod);
      const version = (p: string) => { try { return (JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')) as { version?: string }).version ?? null; } catch { return null; } };
      const binRel = mod === 'better-sqlite3' ? path.join('build', 'Release', 'better_sqlite3.node') : null;
      if (!binRel) continue; // sqlite-vec ships prebuilt platform packages through the lockfile.
      const wanted = version(cacheMod);
      const candidates = [homeMod, ...this.readyCacheDirs(dir).map((cache) => path.join(cache, 'node_modules', mod))];
      // Same version is not enough: the binary must also load under this node (an agent home's
      // node_modules can be built by a different Node than the server's).
      const loads = this.opts.loadsNative ?? defaultLoadsNative;
      const source = wanted ? candidates.find((candidate) => version(candidate) === wanted && fs.existsSync(path.join(candidate, binRel)) && loads(path.join(candidate, binRel))) : undefined;
      if (source) {
        const target = path.join(fs.realpathSync(cacheMod), binRel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(source, binRel), target);
        continue;
      }
      needRebuild.push(mod);
    }
    if (needRebuild.length === 0) return;
    const fixScript = this.read(sourceRepoPath, baseSha, 'scripts/fix-better-sqlite3.cjs');
    // The fix script `require`s siblings by relative path, and node resolves those from the SCRIPT's
    // own directory — so a sibling left behind makes it exit 1 with `Cannot find module` on its first
    // line, after the rebuild itself already succeeded. Copying only fix-better-sqlite3.cjs is why
    // every attempt reported `native rebuild failed (exit 1)` while the compile was fine.
    const siblings = FIX_SCRIPT_SIBLINGS.map((name) => ({ name, text: this.read(sourceRepoPath, baseSha, `scripts/${name}`) }));
    // If a declared sibling is missing at the base SHA, running the script is a GUARANTEED failure.
    // Skip it instead: the rebuild above is what produces the binary, and the script only verifies it.
    const fixScriptRunnable = Boolean(fixScript) && siblings.every((s) => Boolean(s.text));
    if (fixScriptRunnable) {
      fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'scripts', 'fix-better-sqlite3.cjs'), fixScript!);
      for (const s of siblings) fs.writeFileSync(path.join(dir, 'scripts', s.name), s.text!);
    }
    const tmp = path.join(dir, '.tmp');
    fs.mkdirSync(tmp, { recursive: true });
    const settings = buildSandboxRuntimeSettings({
      workspace: dir, tmpDir: tmp, depsCache: dir, agentHome: this.opts.agentHome, publishClone: path.join(dir, '.no-publish-clone'),
      testRunnerHoldersFile: this.opts.testRunnerHoldersFile,
    }, { network: NATIVE_REBUILD_NETWORK });
    // The cache is the rebuild's own working tree here (it is read-only only to attempt commands).
    settings.filesystem.denyWrite = settings.filesystem.denyWrite.filter((p) => p !== dir);
    // npm and node-gyp keep caches under $HOME (macOS: ~/Library/Caches/node-gyp, ~/.npm), and the
    // confinement denies the whole home — so node-gyp's `configure` died with EPERM opening its devdir
    // and no rebuild could ever succeed here. Point HOME at the attempt's own writable temp instead:
    // the real home stays denied, we simply stop asking the toolchain to use it.
    const confinedHome = path.join(tmp, 'home');
    fs.mkdirSync(confinedHome, { recursive: true });
    const command = `npm rebuild ${needRebuild.join(' ')}${fixScriptRunnable ? ' && node scripts/fix-better-sqlite3.cjs' : ''}`;
    const result = await this.opts.runner.run({ command, cwd: dir, settings, env: confinedEnv(process.env, { TMPDIR: tmp, HOME: confinedHome }), timeoutMs: CONFINED_COMMAND_TIMEOUT_MS });
    // The runner captures both streams and this threw them away, so a one-line EPERM was only
    // recoverable by re-running the whole sandbox by hand. Carry a bounded, scrubbed tail instead.
    if (result.exitCode !== 0) throw new Error(`native rebuild failed (exit ${String(result.exitCode)}${result.timedOut ? ', timed out' : ''})${rebuildFailureTail(result)}`);
    // A rebuild by a different node on the confined PATH would exit 0 with an unloadable binary: check
    // it before the cache is marked ready, so an attempt never inherits it.
    const loads = this.opts.loadsNative ?? defaultLoadsNative;
    for (const mod of needRebuild) {
      if (mod !== 'better-sqlite3') continue;
      let modDir = path.join(dir, 'node_modules', mod);
      try { modDir = fs.realpathSync(modDir); } catch { /* @silent-fallback-ok: an unresolvable module dir simply fails the load check below */ }
      const built = path.join(modDir, 'build', 'Release', 'better_sqlite3.node');
      if (!loads(built)) throw new Error(`native rebuild produced a ${mod} binary that does not load under node ${process.version}`);
    }
  }

  /** Other finished caches built for this Node ABI: their native binaries are safe to reuse at the same version. */
  private readyCacheDirs(except: string): string[] {
    let names: string[] = [];
    try { names = fs.readdirSync(this.opts.root); } catch { return []; } // @silent-fallback-ok: no cache root means nothing to reuse
    return names.filter((name) => /^[0-9a-f]{20}$/.test(name)).map((name) => path.join(this.opts.root, name)).filter((cache) => {
      if (cache === except) return false;
      try {
        return (JSON.parse(fs.readFileSync(path.join(cache, '.ready'), 'utf8')) as { nodeAbi?: string }).nodeAbi === process.versions.modules;
      } catch { return false; } // @silent-fallback-ok: an unready or unreadable cache is not a source
    });
  }

  evict(inUse: Set<string>): number {
    let entries: Array<{ name: string; mtime: number }> = [];
    try {
      entries = fs.readdirSync(this.opts.root).filter((n) => /^[0-9a-f]{20}$/.test(n)).map((name) => {
        let mtime = 0;
        try { mtime = fs.statSync(path.join(this.opts.root, name, '.ready')).mtimeMs; } catch { mtime = 0; } // @silent-fallback-ok: an unready cache sorts oldest and is evicted first
        return { name, mtime };
      });
    } catch { return 0; } // @silent-fallback-ok: no cache root yet
    entries.sort((a, b) => b.mtime - a.mtime);
    let removed = 0;
    for (const entry of entries.slice(2)) {
      if (inUse.has(entry.name)) continue;
      this.invalidateSize();
      removeAttemptTree(path.join(this.opts.root, entry.name), this.opts.trashRoot, 'feedback-execute deps cache eviction');
      removed++;
    }
    return removed;
  }

  private invalidateSize(): void {
    this.sizeGeneration++;
    this.sizeNextScan = 0;
    this.size = {
      bytes: this.lastCompleteBytes ?? 0,
      state: this.lastCompleteBytes === undefined ? 'pending' : 'stale',
    };
  }

  sizeSnapshot(): DepsCacheSize {
    const now = performance.now();
    if (this.size.state === 'current' && now >= this.sizeNextScan) {
      this.size = { ...this.size, state: 'stale' };
    }
    if (!this.sizeScanRunning && this.sizeMutations === 0 && now >= this.sizeNextScan) {
      this.sizeScanRunning = true;
      void this.refreshSize(this.sizeGeneration);
    }
    return this.size;
  }

  private async refreshSize(generation: number): Promise<void> {
    try {
      const result = await scanDepsCacheSize(this.opts.root);
      if (generation !== this.sizeGeneration) return;
      if (result.state === 'current') this.lastCompleteBytes = result.bytes;
      this.size = { state: result.state, bytes: this.lastCompleteBytes ?? result.bytes };
      this.sizeNextScan = performance.now() + (result.state === 'current' ? SIZE_FRESH_MS : SIZE_RETRY_MS);
    } finally {
      this.sizeScanRunning = false;
    }
  }
}

function defaultHasPnpm(): boolean {
  const dirs = (process.env.PATH ?? '').split(path.delimiter);
  return dirs.some((d) => { try { fs.accessSync(path.join(d, 'pnpm'), fs.constants.X_OK); return true; } catch { return false; } });
}

async function defaultInstall(dir: string, tool: 'pnpm' | 'npm'): Promise<void> {
  const args = tool === 'pnpm' ? ['install', '--frozen-lockfile', '--ignore-scripts'] : ['ci', '--ignore-scripts', '--no-audit', '--no-fund'];
  await execFileAsync(tool, args, { cwd: dir, timeout: 20 * 60_000, maxBuffer: 32 * 1024 * 1024, env: confinedEnv(process.env, {}) });
}

/**
 * The one diagnostic line from a failed confined rebuild, bounded and secret-scrubbed.
 *
 * A plain tail is useless here: npm's last lines are its own epilogue ("Log files were not written",
 * "You can rerun the command with --loglevel=verbose"), while the cause sits further up. So prefer the
 * first line naming a real failure, skipping `warn` lines — a non-fatal `prebuild-install warn EPERM`
 * precedes the fatal `gyp ERR! stack Error: EPERM ...` and would otherwise mask it.
 */
export function rebuildFailureTail(result: Pick<ConfinedResult, 'stderr' | 'stdout'>, limit = 150): string {
  const signal = /(EPERM|EACCES|ENOENT|ENOTDIR|EROFS|not permitted|permission denied|Cannot find module|MODULE_NOT_FOUND|ERR!\s+stack|^Error:|command failed)/i;
  const split = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);
  const diagnostic = (lines: string[]) => lines.find((l) => signal.test(l) && !/\bwarn\b/i.test(l)) ?? lines.find((l) => signal.test(l)) ?? null;
  const err = split(result.stderr);
  const out = split(result.stdout);
  // stderr FIRST, and its last line beats stdout's. The command is a chain (`rebuild && fix`), so a
  // successful first half leaves an upbeat trailing stdout line ("rebuilt dependencies successfully")
  // that silently masked the second half's failure the first time this ran for real.
  const pick = diagnostic(err) ?? diagnostic(out) ?? err[err.length - 1] ?? out[out.length - 1];
  if (!pick) return '';
  // A scrub that cannot vouch for the text withholds it rather than risk carrying a credential.
  const scrubbed = scrubForStore(pick, { maxBytes: 4096 });
  if (scrubbed.error) return ': [rebuild output withheld: scrub failed]';
  const text = scrubbed.text.replace(/\s+/g, ' ').trim().slice(0, limit);
  return text ? `: ${text}` : '';
}
