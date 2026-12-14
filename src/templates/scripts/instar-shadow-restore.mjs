#!/usr/bin/env node
// instar-shadow-restore.mjs: restore a missing shadow install at its RECORDED
// version, never at whatever is newest. Spec: docs/specs/watchdog-heal-keeps-version.md
//
// Usage: node instar-shadow-restore.mjs <stateDir> [--dry-run] [--local-only]
//   exit 0  restored, or nothing to restore (stdout: one line)
//   exit 3  refused, nothing changed (stdout: one line, the reason)
//   exit 1  an attempt failed, nothing half-done in place (stdout: one line)
//   --local-only  never use the registry (the lifeline preflight: it must not block for minutes)
//
// Standard library only: this file must run when the shadow install is gone, so it
// cannot use SafeFsExecutor. The only thing it ever removes is its OWN staging folder
// from this run (and a stale lock file); install copies are copied or set aside, never removed.
// Written beside the boot wrappers by installBootWrapper (src/commands/setup.ts).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** The whole run's budget: registry install + native rebuild together. Every caller's timeout is longer than this. */
const RUN_BUDGET_MS = 6 * 60 * 1000;
/** A lock (or staging folder) older than this is from a run that died or was killed; it is well past RUN_BUDGET_MS. */
const LOCK_STALE_MS = 15 * 60 * 1000;
/** A takeover folder older than this was left by a run killed mid-takeover (a takeover takes milliseconds). */
const TAKEOVER_STALE_MS = 60 * 1000;
const startedAt = Date.now();

const VERSION_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const RELEASE_RE = /^\d+\.\d+\.\d+$/;

let releaseLock = () => {};
/** An error that stopped takeLock (not a busy lock): reported by its code so a disk or permission fault is not read as a busy lock. */
let lockError = null;
let stagedToClean = null;

function done(code, line) {
  // A synchronous write: process.exit must not cut off the one line the callers act on.
  try { fs.writeSync(1, line + '\n'); } catch { /* the exit code still carries the outcome */ }
  if (stagedToClean) { try { fs.rmSync(stagedToClean, { recursive: true, force: true }); } catch { /* best effort: our own staging folder */ } }
  releaseLock();
  process.exit(code);
}

/** One restore at a time per agent: the watchdog, both boot wrappers and the preflight may race. */
function takeLock(shadow) {
  const lock = `${shadow}.restore.lock`;
  const mine = `${process.pid} ${new Date().toISOString()}\n`;
  // Create-if-absent with the content already in place (link of a written temp file), so a lock is never
  // seen empty, even if this run is killed mid-way.
  const tryCreate = () => {
    const tmp = `${lock}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, mine, { mode: 0o600 });
    try {
      fs.linkSync(tmp, lock);
    } catch (err) {
      if (err && err.code === 'EEXIST') return false;
      if (!err || !['EPERM', 'ENOTSUP', 'ENOSYS', 'EOPNOTSUPP'].includes(err.code)) throw err;
      // A volume without hard links: an exclusive create, then the content (a brief empty window only here).
      try {
        const fd = fs.openSync(lock, 'wx', 0o600);
        fs.writeSync(fd, mine);
        fs.closeSync(fd);
      } catch (err2) {
        if (err2 && err2.code === 'EEXIST') return false;
        throw err2;
      }
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* our own temp file */ }
    }
    // Release only our own lock: a run that took over a stale lock must not have its lock removed by us.
    releaseLock = () => {
      releaseLock = () => {};
      try { if (fs.readFileSync(lock, 'utf-8') === mine) fs.unlinkSync(lock); } catch { /* already gone */ }
    };
    return true;
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (tryCreate()) return true;
      if (attempt === 2) return false;
      // Only one contender at a time judges and removes a stale lock. Without this, two contenders that read
      // the same dead lock could interleave: the slower one moves the winner's fresh lock aside, and while it
      // puts it back a third contender creates its own, so two restores install at once.
      if (!enterTakeover(lock)) return false;
      try {
        // Judge staleness on ONE snapshot of the lock, and take it over only if what we moved is that snapshot.
        let snap, st;
        try { snap = fs.readFileSync(lock, 'utf-8'); st = fs.statSync(lock); } catch (err) { if (err && err.code === 'ENOENT') continue; lockError = err; return false; }
        if (Date.now() - st.mtimeMs < LOCK_STALE_MS && holderAlive(snap)) return false;
        const aside = `${lock}.stale-${process.pid}`;
        try { fs.renameSync(lock, aside); } catch { continue; }
        let moved = null;
        try { moved = fs.readFileSync(aside, 'utf-8'); } catch { /* vanished: treat as not ours */ }
        if (moved !== snap) {
          // The holder released and a new run took the lock between our read and our move: put it back
          // (EEXIST if a third run already holds one), and yield.
          try { fs.linkSync(aside, lock); } catch { /* someone holds it */ }
          try { fs.unlinkSync(aside); } catch { /* our renamed copy */ }
          return false;
        }
        try { fs.unlinkSync(aside); } catch { /* our renamed copy */ }
      } finally {
        leaveTakeover(lock);
      }
    } catch (err) { lockError = err; return false; }
  }
  return false;
}

/**
 * The takeover folder: an exclusive mkdir, so it works on volumes without hard links too. A contender that
 * finds it held yields ("another restore is running"); the holder is about to take the lock. A folder older
 * than TAKEOVER_STALE_MS was left by a run killed mid-takeover and is removed once, then the mkdir is retried.
 */
function enterTakeover(lock) {
  const dir = `${lock}.takeover`;
  for (let attempt = 0; attempt < 2; attempt++) {
    // Any error other than "already held" propagates to takeLock, which refuses (exit 3) and changes nothing.
    try { fs.mkdirSync(dir, { mode: 0o700 }); return true; } catch (err) { if (!err || err.code !== 'EEXIST') throw err; }
    if (attempt === 1) return false;
    let st;
    try { st = fs.statSync(dir); } catch (err) { if (err && err.code === 'ENOENT') continue; throw err; }
    if (Date.now() - st.mtimeMs < TAKEOVER_STALE_MS) return false;
    // ENOENT: another contender removed the leftover folder first; the mkdir below decides who enters.
    try { fs.rmdirSync(dir); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
  }
  return false;
}

function leaveTakeover(lock) {
  // ENOENT only: the folder is ours, so any other error is real and reaches takeLock's refusal.
  try { fs.rmdirSync(`${lock}.takeover`); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
}

/** Whether the process named in a lock file is still running (a killed run's lock is stale at once). */
function holderAlive(content) {
  const pid = Number.parseInt(String(content).split(' ')[0], 10);
  if (!Number.isInteger(pid) || pid <= 0) return true; // unreadable: wait for the age rule
  try { process.kill(pid, 0); return true; } catch (err) { return !(err && err.code === 'ESRCH'); }
}

/**
 * Staging folders left by a run that was killed mid-way (its caller's timeout): only the lock holder
 * creates them, so once we hold the lock, any older than LOCK_STALE_MS belongs to no live run.
 */
function sweepStaleStaging(stateDir) {
  try {
    for (const name of fs.readdirSync(stateDir)) {
      if (!/^shadow-install\.restore-[A-Za-z0-9]{6}$/.test(name)) continue;
      const p = path.join(stateDir, name);
      try { if (Date.now() - fs.statSync(p).mtimeMs >= LOCK_STALE_MS) fs.rmSync(p, { recursive: true, force: true }); } catch { /* next run tries again */ }
    }
  } catch { /* unreadable folder: nothing to sweep */ }
}

/** Milliseconds left in this run's budget, at least `floor`. */
function remaining(floor = 30_000) {
  return Math.max(floor, RUN_BUDGET_MS - (Date.now() - startedAt));
}

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch { return null; }
}

function validVersion(v) {
  return typeof v === 'string' && v.length <= 128 && VERSION_RE.test(v) ? v : null;
}

/** The recorded version and where it came from, or null. */
export function recordedVersion(stateDir) {
  const shadow = path.join(stateDir, 'shadow-install');
  const own = validVersion(readJson(path.join(shadow, 'node_modules', 'instar', 'package.json'))?.version);
  if (own) return { version: own, source: 'installed package.json' };
  const lock = readJson(path.join(shadow, 'package-lock.json'));
  const locked = validVersion(lock?.packages?.['node_modules/instar']?.version);
  if (locked) return { version: locked, source: 'package-lock.json' };
  const migrated = validVersion(readJson(path.join(stateDir, 'state', 'last-migrated-version.json'))?.version);
  if (migrated) return { version: migrated, source: 'last-migrated-version.json' };
  return null;
}

function installedVersionAt(dir) {
  return validVersion(readJson(path.join(dir, 'node_modules', 'instar', 'package.json'))?.version);
}

function hasCli(dir) {
  try { return fs.statSync(path.join(dir, 'node_modules', 'instar', 'dist', 'cli.js')).isFile(); } catch { return false; }
}

/** Sibling local copies holding exactly `version` with an entry point. */
export function localCopies(stateDir, version) {
  let names = [];
  try { names = fs.readdirSync(stateDir); } catch { return []; }
  const wanted = names
    .filter((n) => n === 'shadow-install.previous' || n.startsWith('shadow-install.held-previous-'))
    .sort((a, b) => (a === 'shadow-install.previous' ? -1 : b === 'shadow-install.previous' ? 1 : a.localeCompare(b)));
  return wanted
    .map((n) => path.join(stateDir, n))
    .filter((dir) => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } })
    .filter((dir) => installedVersionAt(dir) === version && hasCli(dir));
}

/**
 * The npm-cli.js entry point, run as `node npm-cli.js` so npm's own
 * `#!/usr/bin/env node` shebang is never needed (launchd gives an empty PATH).
 * A caller that already resolved it passes INSTAR_SHADOW_RESTORE_NPM_CLI; the
 * tests pass a recording stub the same way.
 */
function findNpmCli() {
  const cands = [
    process.env.INSTAR_SHADOW_RESTORE_NPM_CLI || '',
    path.resolve(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    '/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js',
    '/usr/local/lib/node_modules/npm/bin/npm-cli.js',
    '/usr/lib/node_modules/npm/bin/npm-cli.js',
  ];
  for (const c of cands) {
    if (!c) continue;
    try { if (fs.statSync(c).isFile()) return c; } catch { /* next */ }
  }
  return null;
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

/** A fresh staging folder for this run only; removed by done() unless it was swapped in. */
function makeStaging(shadow) {
  const dir = fs.mkdtempSync(`${shadow}.restore-`);
  stagedToClean = dir;
  return dir;
}

/** Move a broken shadow-install aside (never delete), then rename `staged` into place. */
function swapIn(stateDir, staged, version) {
  const shadow = path.join(stateDir, 'shadow-install');
  // Another restore (or an update) may have put a working install back meanwhile: keep it.
  if (hasCli(shadow)) done(0, `nothing to restore: an entry point appeared while restoring v${version}; kept it`);
  // Installs are world-readable like a normal npm install; mkdtemp created the staging folder as 0700.
  fs.chmodSync(staged, 0o755);
  let brokenAside = null;
  if (fs.existsSync(shadow)) {
    brokenAside = `${shadow}.broken-${stamp()}`;
    fs.renameSync(shadow, brokenAside);
  }
  try {
    fs.renameSync(staged, shadow);
  } catch (err) {
    // Put the broken folder back, so the next run reads the same recorded version from it.
    if (brokenAside) { try { fs.renameSync(brokenAside, shadow); } catch { /* leave it aside; the record still names it */ } }
    throw err;
  }
  stagedToClean = null;
  if (!hasCli(shadow) || installedVersionAt(shadow) !== version) {
    throw new Error(`read-back after the swap did not show v${version} with its entry point`);
  }
}

export function main(argv) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const dryRun = argv.includes('--dry-run');
  const localOnly = argv.includes('--local-only');
  const stateDir = args[0] ? path.resolve(args[0]) : '';
  if (!stateDir || !fs.existsSync(stateDir)) done(3, `refused: state folder not found (${stateDir || 'none given'})`);

  const shadow = path.join(stateDir, 'shadow-install');
  if (hasCli(shadow)) done(0, 'nothing to restore: the entry point is present');
  if (!dryRun && !takeLock(shadow)) {
    if (lockError) done(3, `refused: the restore lock could not be taken (${(lockError && lockError.message) || String(lockError)}); nothing changed`);
    done(3, 'refused: another restore of this install is running');
  }
  if (!dryRun) sweepStaleStaging(stateDir);
  if (hasCli(shadow)) done(0, 'nothing to restore: the entry point is present');

  const rec = recordedVersion(stateDir);
  if (!rec) done(3, 'refused: no recorded version (installed package.json, package-lock.json and last-migrated-version.json are all unreadable); not choosing one');
  const { version, source } = rec;

  const copies = localCopies(stateDir, version);
  if (copies.length > 0) {
    const from = copies[0];
    if (dryRun) done(0, `dry run: would copy v${version} (recorded in ${source}) from ${path.basename(from)}`);
    let staged;
    try {
      staged = makeStaging(shadow);
      // Copy entry by entry into the empty staging folder: copying the folder itself onto the existing
      // staging folder is refused as EEXIST by some Node versions (26.10) and allowed by others.
      for (const name of fs.readdirSync(from)) {
        fs.cpSync(path.join(from, name), path.join(staged, name), { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false });
      }
      if (installedVersionAt(staged) !== version || !hasCli(staged)) throw new Error('the copy did not read back as the recorded version');
      swapIn(stateDir, staged, version);
    } catch (err) {
      done(1, `failed: local copy of v${version} from ${path.basename(from)}: ${err && err.message ? err.message : String(err)}`);
    }
    done(0, `restored v${version} (recorded in ${source}) from local copy ${path.basename(from)}`);
  }

  if (!RELEASE_RE.test(version)) {
    done(3, `refused: v${version} (recorded in ${source}) is a development or prerelease build with no matching local copy; the registry cannot supply it and no other version will be installed`);
  }

  if (localOnly) done(3, `refused: v${version} (recorded in ${source}) has no matching local copy and this caller does not use the registry`);
  const npm = findNpmCli();
  if (!npm) done(3, `refused: v${version} needs the registry but no npm was found`);
  if (dryRun) done(0, `dry run: would install exactly instar@${version} (recorded in ${source}) from the registry`);

  try {
    const staged = makeStaging(shadow);
    fs.writeFileSync(path.join(staged, 'package.json'), JSON.stringify({ name: 'instar-shadow', private: true }, null, 2));
    const env = { ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH || ''}`, npm_config_scripts_prepend_node_path: 'true' };
    const npmRun = (args, timeout) => {
      const r = spawnSync(process.execPath, [npm, ...args], { encoding: 'utf-8', timeout, env, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
      if (r.status === 0) return;
      const lines = (r.stderr || '').trim().split('\n').map((l) => l.trim()).filter((l) => l && !/complete log of this run|A complete log/i.test(l));
      throw new Error(`npm ${args[0]} exited ${r.status === null ? (r.signal || 'without a status') : r.status}: ${lines.slice(-1)[0] || ''}`);
    };
    // The same steps as the update path (UpdateChecker.applyUpdate): install with scripts off,
    // then rebuild the one native module, so the restored copy can open its databases.
    npmRun(['install', `instar@${version}`, '--save-exact', '--ignore-scripts', '--no-audit', '--no-fund', '--prefix', staged], Math.min(4 * 60 * 1000, remaining()));
    const got = installedVersionAt(staged);
    if (got !== version || !hasCli(staged)) throw new Error(`npm installed ${got ? 'v' + got : 'no readable version'}, not v${version}`);
    npmRun(['rebuild', 'better-sqlite3', '--prefix', staged], remaining());
    swapIn(stateDir, staged, version);
  } catch (err) {
    done(1, `failed: registry install of exactly v${version}: ${err && err.message ? err.message : String(err)}`);
  }
  done(0, `restored v${version} (recorded in ${source}) from the registry, exact`);
}

const invokedDirectly = (() => {
  // fileURLToPath, not URL.pathname: a path with a space or non-ASCII character is percent-encoded
  // in the URL, and the comparison would silently fail, leaving the helper doing nothing.
  try { return fs.realpathSync(process.argv[1] || '') === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (invokedDirectly) main(process.argv.slice(2));
