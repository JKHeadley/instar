/**
 * `instar server restart` on macOS must not claim success while launchd has the
 * job loaded but not running (2026-12-11, Mini: down ~8 min after a restart).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  launchdJobPid, waitForBootoutComplete, confirmLaunchdRunning,
  type LaunchctlRun,
} from '../../src/commands/launchdRestart.js';

const T = 'gui/501/ai.instar.echo';
const RUNNING = `gui/501/ai.instar.echo = {\n\tactive count = 1\n\tstate = running\n\n\tprogram = /bin/bash\n\tpid = 57061\n\tendpoints = {\n\t\t"x" = {\n\t\t\tstate = active\n\t\t}\n\t}\n}\n`;
const NOT_RUNNING = `gui/501/ai.instar.echo = {\n\tactive count = 0\n\tstate = not running\n\n\truns = 0\n\tlast exit code = (never exited)\n}\n`;
const noSleep = async () => {};
const opts = { timeoutMs: 1000, pollMs: 250, sleep: noSleep };

/** A scripted launchctl: each `print` takes the next scripted reply (the last repeats). */
function fake(prints: Array<string | null>) {
  const calls: string[][] = [];
  let i = 0;
  const run: LaunchctlRun = (args) => {
    calls.push(args);
    if (args[0] !== 'print') return { status: 0, stdout: '' };
    const out = prints[Math.min(i++, prints.length - 1)];
    return out === null ? { status: 113, stdout: '' } : { status: 0, stdout: out };
  };
  return { run, calls };
}

describe('launchdJobPid', () => {
  it('reads the pid of a running job', () => {
    expect(launchdJobPid(fake([RUNNING]).run, T)).toBe(57061);
  });
  it('is null for a loaded job that is not running (the Mini state)', () => {
    expect(launchdJobPid(fake([NOT_RUNNING]).run, T)).toBeNull();
  });
  it('is null when the job is not loaded', () => {
    expect(launchdJobPid(fake([null]).run, T)).toBeNull();
  });
  it('ignores a nested state line', () => {
    const nestedOnly = NOT_RUNNING.replace('runs = 0', 'endpoints = {\n\t\tstate = running\n\t\tpid = 9\n\t}');
    expect(launchdJobPid(fake([nestedOnly]).run, T)).toBeNull();
  });
});

describe('waitForBootoutComplete', () => {
  it('waits while the old job is still loaded, then returns true', async () => {
    const f = fake([RUNNING, RUNNING, null]);
    expect(await waitForBootoutComplete(f.run, T, opts)).toBe(true);
    expect(f.calls.filter(c => c[0] === 'print')).toHaveLength(3);
  });
  it('returns true at once when the job is already unloaded', async () => {
    const f = fake([null]);
    expect(await waitForBootoutComplete(f.run, T, opts)).toBe(true);
    expect(f.calls).toHaveLength(1);
  });
  it('returns false when the job is still loaded at the deadline', async () => {
    expect(await waitForBootoutComplete(fake([RUNNING]).run, T, opts)).toBe(false);
  });
});

describe('confirmLaunchdRunning', () => {
  it('confirms a job that runs, without a kickstart', async () => {
    const f = fake([NOT_RUNNING, RUNNING]);
    expect(await confirmLaunchdRunning(f.run, T, opts)).toEqual({ running: true, pid: 57061, kicked: false });
    expect(f.calls.some(c => c[0] === 'kickstart')).toBe(false);
  });
  it('starts a loaded-but-not-running job once with a plain kickstart', async () => {
    const f = fake([NOT_RUNNING, NOT_RUNNING, NOT_RUNNING, NOT_RUNNING, NOT_RUNNING, RUNNING]);
    expect(await confirmLaunchdRunning(f.run, T, opts)).toEqual({ running: true, pid: 57061, kicked: true });
    const kicks = f.calls.filter(c => c[0] === 'kickstart');
    expect(kicks).toEqual([['kickstart', T]]);
  });
  it('reports not running when the kickstart does not help', async () => {
    const f = fake([NOT_RUNNING]);
    expect(await confirmLaunchdRunning(f.run, T, opts)).toEqual({ running: false, pid: null, kicked: true });
  });
});

describe('restartServer (macOS) uses the confirmation', () => {
  it('waits for the bootout and confirms the job runs instead of a fixed sleep', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
    const body = src.slice(src.indexOf('export async function restartServer('));
    const darwin = body.slice(body.indexOf("process.platform === 'darwin'"), body.indexOf("process.platform === 'linux'"));
    expect(darwin).toContain('waitForBootoutComplete(');
    expect(darwin).toContain('confirmLaunchdRunning(');
    expect(darwin).not.toContain('setTimeout(');
  });
});
