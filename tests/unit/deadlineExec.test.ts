/**
 * Unit test — runWithDeadline enforces its time limit OUTSIDE the calling process.
 *
 * Bug (Studio update incident, 2026-11-29): `execFile(..., { timeout })` uses a JavaScript timer in the
 * parent, so while the server's event loop was blocked a 120 s npm limit let one install run 4.5 to 5.8
 * minutes, and only npm (not its node-gyp children) was signalled. These tests use REAL child processes:
 * the central one blocks this process's event loop and checks the child was already stopped.
 */

import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runWithDeadline, DeadlineExecError } from '../../src/core/deadlineExec.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { withinLimit } from '../helpers/elapsedBound.js';

const isWin = process.platform === 'win32';
const root = fs.mkdtempSync(path.join('/tmp', 'deadline-exec-'));

afterAll(() => {
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/deadlineExec.test.ts:cleanup' });
});

function alive(pid: number): boolean {
  // kill(0, 0) signals our own process group and always succeeds: a pid of 0 (an empty pid file) is not a process.
  if (!Number.isInteger(pid) || pid <= 0) throw new Error(`not a process id: ${pid}`);
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function waitFor(check: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return check();
}

function readPid(file: string): number {
  return Number(fs.readFileSync(file, 'utf-8').trim());
}

describe.skipIf(isWin)('runWithDeadline', () => {
  it('resolves with trimmed stdout on success, well inside the limit', async () => {
    const out = await runWithDeadline('/bin/sh', ['-c', 'echo hello; echo world'], { timeoutMs: 10_000, label: 'echo test' });
    expect(out).toBe('hello\nworld');
  });

  it('rejects a failing command with its exit code and stderr, not as a timeout', async () => {
    const err = await runWithDeadline('/bin/sh', ['-c', 'echo bad thing >&2; exit 3'], { timeoutMs: 10_000, label: 'failing step' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err).toBeInstanceOf(DeadlineExecError);
    expect(err!.code).toBe('EEXIT');
    expect(err!.exitCode).toBe(3);
    expect(err!.stderr).toContain('bad thing');
    expect(err!.message).toContain('failing step');
    expect(err!.message).toContain('bad thing');
  });

  it('stops a command at its limit and names the step and the limit', async () => {
    const started = Date.now();
    const err = await runWithDeadline('/bin/sh', ['-c', 'sleep 30'], { timeoutMs: 1000, graceMs: 500, label: 'npm install instar@1.2.3' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(Date.now() - started).toBeLessThan(6000);
    expect(err).toBeInstanceOf(DeadlineExecError);
    expect(err!.code).toBe('ETIMEDOUT');
    expect(err!.message).toContain('npm install instar@1.2.3');
    expect(err!.message).toContain('1 s limit');
    expect(err!.timeoutMs).toBe(1000);
  });

  it('still reports a timeout when the command traps the stop signal and exits non-zero (no signal)', async () => {
    const err = await runWithDeadline('/bin/sh', ['-c', "trap 'exit 143' TERM; sleep 60 & wait"], { timeoutMs: 800, graceMs: 300, label: 'trapping step' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err?.code).toBe('ETIMEDOUT');
    expect(err?.message).toContain('trapping step');
  });

  it('a command killed by something else BEFORE the limit is an ordinary failure, not a timeout', async () => {
    const err = await runWithDeadline('/bin/sh', ['-c', 'kill -KILL $$'], { timeoutMs: 30_000, label: 'crashing step' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err?.code).toBe('EEXIT');
    expect(err?.signal).toBe('SIGKILL');
  });

  it('stops the whole process group, not just the command it started', async () => {
    const pidFile = path.join(root, 'grandchild.pid');
    // The limit must leave the shell time to write the grandchild's pid: at 800 ms a loaded machine likely cut the shell
    // between the redirect and the echo (Studio main 12 Dec 2026, inferred), leaving an empty pid file that read as pid 0.
    const err = await runWithDeadline('/bin/sh', ['-c', `sleep 60 & echo $! > "${pidFile}"; wait`], { timeoutMs: 3000, graceMs: 300, label: 'group step' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err?.code).toBe('ETIMEDOUT');
    const grandchild = readPid(pidFile);
    expect(grandchild, 'the shell wrote the grandchild pid before the limit').toBeGreaterThan(0);
    // waitFor returns as soon as the grandchild is gone; the cap only bounds a real failure. The kill is done by a
    // separate watchdog process, which took longer than 4 s on the loaded Studio main check of 12 Dec 2026.
    expect(await waitFor(() => !alive(grandchild), 20_000), 'grandchild must be dead').toBe(true);
  }, 30_000);

  it('stops the command on time even while THIS process event loop is blocked', async () => {
    const pidFile = path.join(root, 'blocked-loop.pid');
    const promise = runWithDeadline('/bin/sh', ['-c', `sleep 60 & echo $! > "${pidFile}"; wait`], { timeoutMs: 3000, graceMs: 300, label: 'frozen loop step' });
    promise.catch(() => { /* asserted below */ });
    // Let the child start and write its pid, then freeze this event loop well past the limit.
    // At 500 ms a loaded machine stopped the shell before it wrote the pid (Studio main, 19 and 22 Dec 2026).
    expect(await waitFor(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf-8').trim() !== '', 3000),
      'the shell wrote the grandchild pid before the limit').toBe(true);
    const grandchild = readPid(pidFile);
    expect(alive(grandchild)).toBe(true);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000); // longer than limit plus grace; no timer in this process can fire during this
    // The watchdog is a separate process: the group is already stopped, BEFORE this loop ran a single tick.
    expect(alive(grandchild), 'killed by the watchdog while the loop was frozen').toBe(false);
    const err = await promise.then(() => null, (e) => e as DeadlineExecError);
    expect(err?.code).toBe('ETIMEDOUT');
  }, 30_000);

  it('stops a command that writes more output than the buffer allows', async () => {
    const err = await runWithDeadline('/bin/sh', ['-c', 'yes | head -c 200000; sleep 30'], { timeoutMs: 10_000, maxBuffer: 1000, graceMs: 300, label: 'noisy step' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err?.code).toBe('EMAXBUFFER');
    expect(err?.message).toContain('noisy step');
  });

  it('reports a command that cannot start', async () => {
    const err = await runWithDeadline('/no/such/binary', [], { timeoutMs: 5000, label: 'missing binary' })
      .then(() => null, (e) => e as DeadlineExecError);
    expect(err).toBeInstanceOf(DeadlineExecError);
    expect(err!.code).toBe('ESPAWN');
  });

  it('a fast command leaves no watchdog process behind', async () => {
    // 54321 ms shows up in the watchdog's own arguments as "54.321", which marks it in the process list.
    const before = Date.now();
    await runWithDeadline('/bin/sh', ['-c', 'true'], { timeoutMs: 54_321, graceMs: 60_000, label: 'quick step' });
    expect(Date.now() - before).toBeLessThan(withinLimit(2000)); // held up by the watchdog it would be a minute
    const watchdogs = () => execFileSync('ps', ['-axo', 'command'], { encoding: 'utf-8' })
      .split('\n').filter((l) => l.includes('deadline-watchdog') && l.includes('54.321'));
    expect(await waitFor(() => watchdogs().length === 0, 3000), `leftover watchdog: ${watchdogs().join(' | ')}`).toBe(true);
  });
});

describe('UpdateChecker uses the deadline runner (wiring)', () => {
  const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/core/UpdateChecker.ts'), 'utf-8');

  it('execAsync delegates to runWithDeadline and no longer uses execFile directly', () => {
    expect(src).toContain("import { runWithDeadline } from './deadlineExec.js'");
    expect(src).toMatch(/private execAsync\([^)]*label\?: string\): Promise<string> \{[\s\S]*?runWithDeadline\(cmd, args, \{ timeoutMs, maxBuffer, env, label: step \}\)/);
    expect(src).not.toMatch(/\bexecFile\(/);
  });

  it('the npm steps carry a step name that identifies the subcommand and package', () => {
    expect(src).toContain('`npm ${args[0]}${args[1] ? ` ${args[1]}` : \'\'}`');
    expect(src).toContain("'validate: better-sqlite3 load'");
  });
});
