// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 "the feature is alive" E2E for the test-runner progress extension.
 *
 * The unit tests prove the bounds and the tracker in isolation; the
 * integration tests prove the watchdog pipeline with synthetic process rows.
 * Neither proves the thing that actually failed on 2026-10-20: that a REAL
 * test run, seen through the REAL process table, is recognised as still
 * working and spared.
 *
 * So this spawns a genuine `npm test` subtree (npm → shell → node, burning
 * real CPU), lets the watchdog enumerate it with its own production snapshot,
 * and drives `checkSession` as the poll loop does. Everything here is real
 * except the one thing a test cannot wait for: the clock. Each row's
 * `elapsedMs` is aged past the one-hour floor so the extension path is the one
 * under test — the commands, the pids, the parent links and the CPU readings
 * all come from the live process table.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  classifyTestRunnerCommand,
  MAX_TEST_RUNNER_PROTECTION_MS,
  SessionWatchdog,
} from '../../src/monitoring/SessionWatchdog.js';
import { formatWatchdogUserMessage } from '../../src/monitoring/watchdog-notifications.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AGED_MS = MAX_TEST_RUNNER_PROTECTION_MS + 60_000; // 61 minutes
/** The fixture must outlive every poll in this file, with margin. */
const BURN_MS = 150_000;
/**
 * Real polls, a real sample gap. The tracker compares samples at least
 * MIN_PROGRESS_SAMPLE_GAP_MS (20s) apart — the watchdog's own poll interval.
 * Shortening that here would prove only the one-poll grace, not the
 * measurement, which is the whole point of this tier.
 */
const POLL_GAP_MS = 21_000;

interface Row { pid: number; parentPid: number; command: string; elapsedMs: number; cpuMs?: number }

/**
 * The fixture's burner. It notes its owner (the process that started it) first and refuses to
 * run at all if it is already orphaned. Only then does it write its pid file, which is also its
 * ready signal. It stops by itself as soon as its owner is gone, so it cannot outlive npm even
 * when no teardown runs.
 */
function burnerSource(burnMs: number): string {
  return [
    '#!/usr/bin/env node',
    "const fs = require('node:fs');",
    'const owner = process.ppid;',
    'if (owner === 1) process.exit(0);',
    "fs.writeFileSync(process.env.BURNER_PID_FILE || 'burner.pid', String(process.pid));",
    `const end = Date.now() + ${burnMs};`,
    'let n = 0;',
    'while (Date.now() < end) {',
    '  Math.sqrt(Math.random());',
    '  if ((++n & 0xffff) === 0 && process.ppid !== owner) process.exit(0);',
    '}',
    '',
  ].join('\n');
}

/** Every live descendant of `root` in the process table (npm's shell and the burner below it). */
function descendantsOf(root: number): number[] {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }).trim().split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number));
  const found = new Set<number>([root]);
  for (let changed = true; changed;) {
    changed = false;
    for (const [pid, ppid] of rows) if (found.has(ppid) && !found.has(pid)) { found.add(pid); changed = true; }
  }
  found.delete(root);
  return [...found];
}

/** Only ESRCH means gone; any other answer (EPERM included) counts as still there. */
function gone(pid: number): boolean {
  try { process.kill(pid, 0); return false; } catch (error) { return (error as NodeJS.ErrnoException).code === 'ESRCH'; }
}

/**
 * Whether `pid` is running a command that names `marker` (this file's private folder). A pid is
 * signalled only on 'match'. 'unknown' means ps could not answer for a pid that is still present.
 */
function identity(pid: number, marker: string): 'match' | 'other' | 'gone' | 'unknown' {
  try { return execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).includes(marker) ? 'match' : 'other'; }
  catch { return gone(pid) ? 'gone' : 'unknown'; } // ps exits non-zero for a pid that is gone
}

/** Wait (bounded) until every pid answers ESRCH; returns the ones still present. */
async function survivorsAfter(pids: number[], ms: number): Promise<number[]> {
  const until = performance.now() + ms;
  while (pids.some((pid) => !gone(pid)) && performance.now() < until) await delay(50);
  return pids.filter((pid) => !gone(pid));
}

describe('E2E: a real test run past the floor is spared while it is still working', () => {
  let dir: string;
  let child: ReturnType<typeof spawn>;
  let closed = false;
  let joined: Promise<void>;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-real-suite-'));
    // A real package whose `npm test` burns CPU — a genuine test-runner argv
    // with a genuine subtree below it, not a process pretending to be one.
    //
    // The burner is a local `vitest` bin, the shape of a real suite: a
    // recognisable runner below npm.
    const bin = path.join(dir, 'node_modules', '.bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(path.join(bin, 'vitest'), burnerSource(BURN_MS), { mode: 0o755 });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
      name: 'watchdog-e2e-fixture',
      version: '0.0.0',
      private: true,
      scripts: { test: 'vitest' },
    }));
    child = spawn('npm', ['test', '--silent'], { cwd: dir, stdio: ['ignore', 'ignore', 'ignore'] });
    joined = new Promise<void>((resolve) => child.once('close', () => { closed = true; resolve(); }));
  });

  afterAll(async () => {
    // Killing npm alone left its 150 s burner running, reparented, after the file ended. Every
    // step below runs; errors are collected and reported at the end, after the folder is gone.
    const errors: unknown[] = [];
    const owned: number[] = [];
    if (!closed && child.pid !== undefined) {
      owned.push(child.pid);
      try { owned.push(...descendantsOf(child.pid)); } catch (error) { errors.push(error); }
    }
    // The burner's own record covers the case where npm already exited and the parent link is gone.
    try {
      const recorded = Number(fs.readFileSync(path.join(dir, 'burner.pid'), 'utf8'));
      if (Number.isInteger(recorded) && recorded > 0 && !owned.includes(recorded)) {
        const who = identity(recorded, dir);
        if (who === 'match') owned.push(recorded);
        else if (who === 'unknown') errors.push(new Error(`burner pid ${recorded} is still present but ps could not read its command; not signalled`));
      }
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') errors.push(error); }
    for (const pid of owned) {
      try { process.kill(pid, 'SIGKILL'); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') errors.push(error); }
    }
    await Promise.race([joined, delay(5_000)]);
    const survivors = await survivorsAfter(owned, 5_000);
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/watchdog-test-runner-progress-alive.test.ts' }); }
    catch (error) { errors.push(error); }
    if (errors.length > 0) throw new AggregateError(errors, 'watchdog fixture teardown');
    expect(survivors, 'no process of the npm fixture outlives the file').toEqual([]);
  });

  it('the burner stops by itself when its owner exits first, with no teardown', async () => {
    // A shell starts the same burner in the background, waits (bounded, 10 s) for its ready
    // signal (the pid file, written only after the burner noted the shell as its owner), then
    // exits: the burner is reparented, as it was under npm when only npm was killed. It must
    // notice and stop.
    const pidFile = path.join(dir, 'early-exit-burner.pid');
    const burner = path.join(dir, 'node_modules', '.bin', 'vitest');
    const script = '"$NODE" "$BURNER" >/dev/null 2>&1 & i=0; '
      + 'while [ ! -s "$BURNER_PID_FILE" ] && [ "$i" -lt 200 ]; do sleep 0.05; i=$((i+1)); done; '
      + '[ -s "$BURNER_PID_FILE" ]';
    execFileSync('/bin/sh', ['-c', script], {
      env: { ...process.env, NODE: process.execPath, BURNER: burner, BURNER_PID_FILE: pidFile }, stdio: 'ignore', timeout: 15_000,
    }); // throws if the ready signal never came
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    expect(Number.isInteger(pid) && pid > 0).toBe(true);
    const left = await survivorsAfter([pid], 5_000);
    let who: ReturnType<typeof identity> = 'gone';
    if (left.length > 0) {
      who = identity(pid, dir);
      if (who === 'match') {
        try { process.kill(pid, 'SIGKILL'); } catch { /* @silent-fallback-ok: cleanup of a failed case */ }
      }
    }
    expect(who, 'ps could read a still-present burner pid').not.toBe('unknown');
    expect(left, 'a reparented burner stops on its own').toEqual([]);
  });

  it('a burner that starts already orphaned refuses to run', async () => {
    // Deterministic orphan: a shell starts a subshell that blocks on a named pipe, prints the
    // subshell's pid and exits. Once the subshell's parent (pid 1) is confirmed, the pipe is
    // released and the subshell execs the burner, which therefore starts with owner pid 1.
    const pidFile = path.join(dir, 'orphan-burner.pid');
    const burner = path.join(dir, 'node_modules', '.bin', 'vitest');
    const gate = path.join(dir, 'orphan-gate');
    execFileSync('mkfifo', [gate]);
    const env = { ...process.env, NODE: process.execPath, BURNER: burner, BURNER_PID_FILE: pidFile, GATE: gate };
    const pid = Number(execFileSync('/bin/sh', ['-c', '( read _ < "$GATE"; exec "$NODE" "$BURNER" ) >/dev/null 2>&1 & echo $!'],
      { encoding: 'utf8', env, timeout: 10_000 }).trim());
    expect(Number.isInteger(pid) && pid > 0).toBe(true);
    let parent = '';
    const until = performance.now() + 5_000;
    while (performance.now() < until) {
      try { parent = execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).trim(); } catch { parent = ''; }
      if (parent === '1') break;
      await delay(25);
    }
    // Non-blocking open: without a reader this throws ENXIO instead of hanging the worker. On a busy
    // machine the subshell may be orphaned before it reaches its `read`, so ENXIO is asked again for 5 s;
    // a subshell that is gone still fails here.
    let fd: number | undefined;
    for (const limit = performance.now() + 5_000; fd === undefined;) {
      try { fd = fs.openSync(gate, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENXIO' || performance.now() >= limit) throw error;
        await delay(25);
      }
    }
    try { fs.writeSync(fd, 'go\n'); } finally { fs.closeSync(fd); } // releases the subshell
    const left = await survivorsAfter([pid], 5_000);
    if (left.length > 0 && identity(pid, dir) === 'match') {
      try { process.kill(pid, 'SIGKILL'); } catch { /* @silent-fallback-ok: cleanup of a failed case */ }
    }
    expect(parent, 'the subshell was orphaned before the burner started').toBe('1');
    expect(left, 'an orphaned burner exits at once').toEqual([]);
    expect(fs.existsSync(pidFile), 'an orphaned burner never signals ready').toBe(false);
  });

  function watchdog(stateName = 'state') {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'echo-real-suite', framework: 'claude-code' }]),
      captureOutput: vi.fn(() => 'RUN  v2.1.9\n ✓ tests/unit/a.test.ts (12 tests)'),
      sendKey: vi.fn(),
      sendInput: vi.fn(),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: path.join(dir, stateName),
      sessions: { tmuxPath: 'tmux' },
      // The same shape server.ts passes, including the 30-minute ceiling that
      // makes every fail-closed path vote to interrupt past the floor.
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, hardCeilingSec: 1800 } },
    } as any, sm as any, {} as any);
    const judge = vi.fn(async () => 'stuck');
    const signal = vi.fn(async () => true);
    wd.intelligence = { evaluate: judge } as any;
    (wd as any).signalIfIdentityMatches = signal;
    (wd as any).getClaudePid = vi.fn(async () => process.pid);
    (wd as any).hasActivePipelineSibling = vi.fn(async () => false);
    (wd as any).persistAudit = vi.fn();
    (wd as any).persistEvent = vi.fn();
    const realSnapshot = ((wd as any).getChildProcesses as (pid: number) => Promise<Row[]>).bind(wd);
    return { wd, sm, judge, signal, realSnapshot };
  }

  /**
   * The production snapshot with only the clock aged. `realSnapshot` is the
   * watchdog's own `getChildProcesses`, captured before the instance method is
   * replaced, so the rows are genuinely enumerated by the shipped code.
   */
  function agedSnapshot(realSnapshot: (pid: number) => Promise<Row[]>, freeze?: Map<number, number>) {
    return async (): Promise<Row[]> => {
      const all = await realSnapshot(process.pid);
      // Only the fixture's own subtree. The test runner that hosts THIS file
      // has its own descendants (its pool workers, its esbuild service), and
      // ageing those to 61 minutes would invent stuck commands the scenario is
      // not about. The fixture's rows are untouched apart from the clock.
      const subtree = new Set<number>([child.pid as number]);
      for (let changed = true; changed;) {
        changed = false;
        for (const r of all) {
          if (subtree.has(r.parentPid) && !subtree.has(r.pid)) { subtree.add(r.pid); changed = true; }
        }
      }
      const rows = all.filter((r) => subtree.has(r.pid));
      return rows.map((r) => {
        if (!freeze || r.cpuMs === undefined) return { ...r, elapsedMs: AGED_MS };
        const pinned = freeze.get(r.pid);
        if (pinned === undefined) freeze.set(r.pid, r.cpuMs);
        return { ...r, elapsedMs: AGED_MS, cpuMs: pinned ?? r.cpuMs };
      });
    };
  }

  /**
   * Wait for the state any production judgment sees. On Linux, npm's
   * process.title rewrites what `ps` shows: the original argv (`node
   * /usr/bin/npm test --silent`), then bare `npm` (entry.js), then `npm test`
   * once config has loaded (npm.js setTitle). The middle state lasts about a
   * second, and the watchdog never judges a command under 3 minutes old, so
   * production never sees it. This test ages the clock to 61 minutes, so it
   * must not poll inside that window: CI runs 39753464476 / 39767066373 judged
   * a 3-character `npm` row on poll 1, while the later test in the same run
   * read `npm test`. macOS `ps` never shows the title, so it never raced.
   */
  async function waitForSuite(snapshot: () => Promise<Row[]>): Promise<Row[]> {
    const deadline = performance.now() + 15_000;
    while (performance.now() < deadline) {
      const rows = await snapshot();
      const npmClassifies = rows.some((r) => /(?:^|\/)npm\b/.test(r.command) && classifyTestRunnerCommand(r.command) !== null);
      const vitestRunning = rows.some((r) => /(?:^|\/)vitest\b/.test(r.command));
      if (npmClassifies && vitestRunning) return rows;
      await delay(100);
    }
    return [];
  }

  it('sees the real npm-test subtree and reads CPU time for it', async () => {
    const { realSnapshot } = watchdog();
    const rows = await waitForSuite(agedSnapshot(realSnapshot));
    expect(rows.length, 'the real process table must show the spawned suite').toBeGreaterThan(0);
    const npmRow = rows.find((r) => /(?:^|\/)npm\b/.test(r.command));
    expect(npmRow, 'npm test must be visible as a descendant').toBeDefined();
    expect(npmRow!.cpuMs, 'the production snapshot must carry a CPU reading').toBeTypeOf('number');
  }, 40_000);

  describe('two polls a real sample gap apart', () => {
    // Two watchdogs watch the same run through the same gap: one reads its real CPU time, the other
    // reads each pid's CPU pinned to its first value (the shape of a run that is alive but doing
    // nothing, which a test cannot produce from a real suite on demand). Nothing else is shared.
    let working: ReturnType<typeof watchdog>;
    let idle: ReturnType<typeof watchdog>;
    const logs: string[] = [];
    const seen: any[] = [];

    beforeAll(async () => {
      working = watchdog('state-working');
      idle = watchdog('state-idle');
      const snapshot = agedSnapshot(working.realSnapshot);
      await waitForSuite(snapshot);
      (working.wd as any).getChildProcesses = vi.fn(snapshot);
      (idle.wd as any).getChildProcesses = vi.fn(agedSnapshot(idle.realSnapshot, new Map<number, number>()));
      idle.wd.on('intervention', (e) => seen.push(e));
      const pollBoth = async () => {
        // Only the working run's own lines are collected.
        const spy = vi.spyOn(console, 'log').mockImplementation((...args) => { logs.push(args.join(' ')); });
        try { await (working.wd as any).checkSession('echo-real-suite'); } finally { spy.mockRestore(); }
        await (idle.wd as any).checkSession('echo-real-suite');
      };
      // A process at full tilt accrues far more than the 1s of CPU the bound asks for in this gap.
      await pollBoth();
      await delay(POLL_GAP_MS);
      await pollBoth();
      if (!idle.signal.mock.calls.length) {
        const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 600_000);
        try { await (idle.wd as any).checkSession('echo-real-suite'); } finally { clock.mockRestore(); }
      }
    }, 90_000);

    it('does not judge or interrupt it, and says why, while its CPU time is climbing', () => {
      expect(working.judge, 'a working test run must never reach the stuck judge').not.toHaveBeenCalled();
      expect(working.signal, 'a working test run must never be signalled').not.toHaveBeenCalled();
      // Proof the sparing came from the MEASUREMENT, not merely from the floor:
      // the floor is expired at 61 minutes, so this line can only appear when a
      // real CPU delta was observed.
      expect(logs.join('\n')).toMatch(/protected wait \(test-runner(?:-ancestor)?, still working\)/);
    });

    it('still interrupts — and now announces — a run whose CPU time has stopped moving', () => {
      expect(idle.judge, 'an idle run past the floor is still handed to the judge').toHaveBeenCalled();
      expect(idle.signal).toHaveBeenCalled();
      expect(seen.length, 'the interruption must be recorded once').toBeGreaterThan(0);
      const testRunEvent = seen.find((e) => e.stuckCommandKind);
      expect(testRunEvent, 'the event must name this as a test run — the notice depends on it').toBeDefined();
      const msg = formatWatchdogUserMessage(testRunEvent);
      expect(msg, 'an interrupted test run must produce a user-facing line').not.toBeNull();
      expect(msg).toMatch(/61 minutes/);
      expect(msg).toMatch(/run again/i);
    });
  });
});

it('spares the real HTTPS transport while a local git push runs its pre-push test hook', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-git-push-'));
  // The fixture supplies a private Git config and a loopback receive-pack advertisement.
  // Reject the push in the hook so no receive-pack upload can take place.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  Object.assign(env, {
    HOME: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1',
  });
  const operation = 'watchdog pre-push lifecycle fixture';
  const git = (...args: string[]) => SafeGitExecutor.run(args, { cwd: dir, env, timeout: 10_000, operation });
  const marker = path.join(dir, 'release-hook');
  let server: https.Server | undefined;
  let joined: Promise<number | null> | undefined;
  try {
    git('init', '--quiet');
    git('-c', 'user.name=Watchdog Fixture', '-c', 'user.email=fixture@example.invalid',
      'commit', '--quiet', '--allow-empty', '-m', 'fixture');
    // Smart HTTP packet lines for an empty remote advertising push support.
    const packet = (line: string) => (4 + Buffer.byteLength(line)).toString(16).padStart(4, '0') + line;
    const advertisement = packet('0'.repeat(40) + ' capabilities^{}\0report-status\n') + '0000';
    const key = path.join(dir, 'tls-key.pem');
    const cert = path.join(dir, 'tls-cert.pem');
    const tlsConfig = path.join(dir, 'openssl.cnf');
    fs.writeFileSync(tlsConfig, '[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=cert\n[dn]\nCN=127.0.0.1\n[cert]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=CA:TRUE\n');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key,
      '-out', cert, '-config', tlsConfig, '-days', '1'],
      { cwd: dir, stdio: 'ignore', timeout: 10_000 });
    env.GIT_SSL_CAINFO = cert;
    let uploads = 0;
    server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
      if (req.method !== 'GET' || req.url !== '/repo.git/info/refs?service=git-receive-pack') {
        if (req.method === 'POST') uploads++;
        res.writeHead(403).end();
        return;
      }
      const service = '# service=git-receive-pack\n';
      res.writeHead(200, { 'Content-Type': 'application/x-git-receive-pack-advertisement' });
      res.end(packet(service) + '0000' + advertisement);
    });
    await new Promise<void>((resolve, reject) => {
      server!.once('error', reject);
      server!.listen(0, '127.0.0.1', resolve);
    });
    git('remote', 'add', 'origin', `https://127.0.0.1:${(server.address() as AddressInfo).port}/repo.git`);
    const runner = path.join(dir, 'vitest');
    fs.writeFileSync(runner, [
      "const fs = require('node:fs');",
      "fs.writeFileSync('hook-ready', 'ready');",
      "const deadline = Date.now() + 20_000;",
      "setInterval(() => { if (Date.now() >= deadline || fs.existsSync('release-hook')) process.exit(1); }, 25);",
    ].join('\n'));
    fs.writeFileSync(path.join(dir, '.git/hooks/pre-push'), '#!/bin/sh\n"$WATCHDOG_NODE" ./vitest\nexit $?\n', { mode: 0o755 });
    const child = SafeGitExecutor.spawn(['push', 'origin', 'HEAD:refs/heads/fixture'], {
      cwd: dir, env: { ...env, WATCHDOG_NODE: process.execPath }, stdio: 'ignore', operation,
    });
    joined = new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    const until = performance.now() + 15_000;
    while (!fs.existsSync(path.join(dir, 'hook-ready')) && child.exitCode === null && performance.now() < until) await delay(50);
    expect(fs.existsSync(path.join(dir, 'hook-ready')), 'the private HTTPS push reached its own Git hook').toBe(true);
    const wd = new SessionWatchdog({
      stateDir: dir, sessions: { tmuxPath: 'tmux' }, monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, { isSessionAlive: () => true, captureOutput: () => '' } as any, {} as any);
    const probe = wd as any;
    const snapshot = await probe.getChildProcesses(process.pid) as Row[];
    const push = snapshot.find(row => row.pid === child.pid)!;
    expect(push).toBeDefined();
    const descendants = await probe.getChildProcesses(push.pid) as Row[];
    expect(descendants.some(row => row.parentPid === push.pid && /git(?:\s+|-)remote-https\s/.test(row.command))).toBe(true);
    expect(descendants.some(row => row.parentPid === push.pid && /hooks\/pre-push\s/.test(row.command))).toBe(true);
    expect(descendants.some(row => classifyTestRunnerCommand(row.command) && typeof row.cpuMs === 'number')).toBe(true);
    probe.getClaudePid = async () => process.pid;
    probe.getChildProcesses = async () => [push, ...descendants].map(row => ({ ...row, elapsedMs: 757_000 }));
    probe.signalIfIdentityMatches = vi.fn(async () => true);
    const evaluate = vi.fn(async () => 'stuck');
    wd.intelligence = { evaluate } as any;
    await probe.checkSession('fixture-git-push');
    expect(evaluate).not.toHaveBeenCalled();
    expect(probe.signalIfIdentityMatches).not.toHaveBeenCalled();
    fs.writeFileSync(marker, '');
    expect(await joined).toBe(1);
    expect(uploads).toBe(0);
  } finally {
    fs.writeFileSync(marker, '');
    try { await joined; }
    finally {
      if (server?.listening) await new Promise<void>(resolve => server!.close(() => resolve()));
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/watchdog-test-runner-progress-alive.test.ts' });
    }
  }
}, 60_000);
