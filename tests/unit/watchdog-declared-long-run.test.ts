/**
 * A command may declare itself long-running with INSTAR_LONG_RUN=<minutes> (honoured up to 6 h).
 * 2026-12-10: the watchdog stopped the test line's screenwatch.sh at 2 h 28 min (the 2 h protected-wait
 * bound) and a long `rm` in a disk-cleanup wrapper after ~3 min. Within its bound a declared command is
 * skipped in stuck-child selection; past it, the normal rules apply.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  SessionWatchdog,
  declaredLongRunMs,
  MAX_DECLARED_LONG_RUN_MS,
} from '../../src/monitoring/SessionWatchdog.js';

describe('declaredLongRunMs', () => {
  it('reads a valid declaration as an env prefix, inside a quoted eval, or as a later token', () => {
    expect(declaredLongRunMs('INSTAR_LONG_RUN=240 bash screenwatch.sh')).toBe(240 * 60_000);
    expect(declaredLongRunMs("/bin/zsh -c source snap.sh && eval 'INSTAR_LONG_RUN=30 bash cleanup.sh' < /dev/null"))
      .toBe(30 * 60_000);
    expect(declaredLongRunMs('bash cleanup.sh INSTAR_LONG_RUN=15')).toBe(15 * 60_000);
  });

  it('caps the honoured bound at 6 h', () => {
    expect(MAX_DECLARED_LONG_RUN_MS).toBe(6 * 60 * 60 * 1000);
    expect(declaredLongRunMs('INSTAR_LONG_RUN=360 bash a.sh')).toBe(MAX_DECLARED_LONG_RUN_MS);
    expect(declaredLongRunMs('INSTAR_LONG_RUN=10000 bash a.sh')).toBe(MAX_DECLARED_LONG_RUN_MS);
  });

  it('treats zero, garbage and absence as no declaration', () => {
    expect(declaredLongRunMs('INSTAR_LONG_RUN=0 bash a.sh')).toBeNull();
    expect(declaredLongRunMs('INSTAR_LONG_RUN=-5 bash a.sh')).toBeNull();
    expect(declaredLongRunMs('INSTAR_LONG_RUN=abc bash a.sh')).toBeNull();
    expect(declaredLongRunMs('INSTAR_LONG_RUN=1.5 bash a.sh')).toBeNull();
    expect(declaredLongRunMs('INSTAR_LONG_RUN= bash a.sh')).toBeNull();
    expect(declaredLongRunMs('XINSTAR_LONG_RUN=60 bash a.sh')).toBeNull();
    expect(declaredLongRunMs('bash a.sh')).toBeNull();
    expect(declaredLongRunMs('')).toBeNull();
  });
});

const config = () => ({
  stateDir: '/tmp/test-watchdog-declared-long-run',
  sessions: { tmuxPath: 'tmux' },
  monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, pollIntervalMs: 30_000 } },
}) as any;

const sessionManager = () => ({
  listRunningSessions: vi.fn().mockReturnValue([]),
  captureOutput: vi.fn().mockReturnValue(''),
  sendKey: vi.fn().mockReturnValue(true),
  isSessionAlive: vi.fn().mockReturnValue(true),
}) as any;

function watchdog() {
  const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
  wd.getClaudePid = vi.fn().mockReturnValue(12345);
  wd.isProcessAlive = vi.fn().mockReturnValue(true);
  wd.judgeCommand = vi.fn().mockResolvedValue({ verdict: 'undecided', by: 'none' });
  return wd;
}

// The env prefix shows only in the wrapping shell's argv; the command it starts carries no token.
const SHELL = { pid: 7001, parentPid: 12345, command: "/bin/zsh -c eval 'INSTAR_LONG_RUN=60 bash disk-cleanup.sh'" };
const CLEANUP = { pid: 7002, parentPid: 7001, command: 'bash disk-cleanup.sh' };

describe('SessionWatchdog declared long-run selection', () => {
  it('a declared command and the command its prefix starts are not chosen as stuck within the bound', async () => {
    const wd = watchdog();
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 40 * 60_000 },
      { ...CLEANUP, elapsedMs: 40 * 60_000 - 1_000 },
    ]);
    await wd.checkSession('s');
    expect(wd.judgeCommand).not.toHaveBeenCalled();
    wd.stop?.();
  });

  it('past its bound the declared command is chosen as before', async () => {
    const wd = watchdog();
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ ...SHELL, elapsedMs: 61 * 60_000 }]);
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1);
    expect(wd.judgeCommand.mock.calls[0][0]).toBe(SHELL.command);
    wd.stop?.();
  });

  it('a later child hung under a declared command is judged on its own', async () => {
    const wd = watchdog();
    const HUNG = { pid: 7009, parentPid: 7001, command: 'curl -s http://unreachable.example/x', elapsedMs: 10 * 60_000 };
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ ...SHELL, elapsedMs: 40 * 60_000 }, HUNG]);
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1);
    expect(wd.judgeCommand.mock.calls[0][0]).toBe(HUNG.command);
    wd.stop?.();
  });

  it('logs the first sighting and the passing of the bound once each, and forgets an exited pid', async () => {
    const wd = watchdog();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ ...SHELL, elapsedMs: 40 * 60_000 }]);
    await wd.checkSession('s');
    await wd.checkSession('s');
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ ...SHELL, elapsedMs: 61 * 60_000 }]);
    await wd.checkSession('s');
    await wd.checkSession('s');
    const lines = log.mock.calls.map((c) => String(c[0]));
    expect(lines.filter((l) => l.includes('declared long-run 60 min, honoured 60 min'))).toHaveLength(1);
    expect(lines.filter((l) => l.includes('passed its declared long-run bound'))).toHaveLength(1);
    wd.isProcessAlive = vi.fn().mockReturnValue(false);
    wd.getChildProcesses = vi.fn().mockResolvedValue([]);
    await wd.checkSession('s');
    expect(wd.declaredLongRunSeen.has(SHELL.pid)).toBe(false);
    log.mockRestore();
    wd.stop?.();
  });
});
