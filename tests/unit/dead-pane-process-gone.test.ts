/**
 * deadPaneProcessGone: the process check behind a tmux pane that is marked dead
 * before it reports an exit status. "No such process" or a zombie ends the job; a
 * process owned by another user is still running; any other failure is
 * reported (never silently treated as running) and the job keeps its slot.
 */
import { spawn, execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deadPaneProcessGone } from '../../src/core/SessionManager.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const failing = (code?: string) => () => {
  const error = new Error(`kill failed${code ? ` (${code})` : ''}`) as NodeJS.ErrnoException;
  if (code) error.code = code;
  throw error;
};

describe('deadPaneProcessGone', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports a live process as running without a report', () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const probe = vi.fn();
    expect(deadPaneProcessGone(4242, 'agent-job-a', probe, () => false)).toBe(false);
    expect(probe).toHaveBeenCalledWith(4242, 0);
    expect(report).not.toHaveBeenCalled();
  });

  it('treats ESRCH as the process having exited', () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    expect(deadPaneProcessGone(4242, 'agent-job-a', failing('ESRCH'))).toBe(true);
    expect(report).not.toHaveBeenCalled();
  });

  it('treats a real zombie as exited, and the live process beside it as running', async () => {
    // The shell starts a short child and then becomes a program that never collects it.
    const parent = spawn('/bin/sh', ['-c', 'sleep 0.1 & echo $!; exec sleep 60'], { stdio: ['ignore', 'pipe', 'ignore'] });
    try {
      const zombie = await new Promise<number>((resolve, reject) => {
        parent.once('error', reject);
        parent.stdout.once('data', (d: Buffer) => resolve(Number(d.toString().trim())));
      });
      await vi.waitFor(
        () => expect(execFileSync('ps', ['-o', 'stat=', '-p', String(zombie)], { encoding: 'utf-8' }).trim()).toMatch(/^Z/),
        { timeout: 20_000, interval: 100 },
      );
      expect(() => process.kill(zombie, 0)).not.toThrow();
      expect(deadPaneProcessGone(zombie, 'agent-job-a')).toBe(true);
      expect(deadPaneProcessGone(parent.pid!, 'agent-job-a')).toBe(false);
    } finally {
      parent.kill('SIGKILL');
    }
  }, 30_000);

  it('treats EPERM as a process that still exists under another user', () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    expect(deadPaneProcessGone(4242, 'agent-job-a', failing('EPERM'))).toBe(false);
    expect(report).not.toHaveBeenCalled();
  });

  it.each(['EINVAL', undefined])('reports an unexpected failure (%s) and keeps the job running', (code) => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    expect(deadPaneProcessGone(4242, 'agent-job-a', failing(code))).toBe(false);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0]).toMatchObject({ feature: 'SessionManager.reconcileDeadJobSlots' });
    expect(report.mock.calls[0][0].reason).toContain(code ?? 'no error code');
    expect(report.mock.calls[0][0].impact).toContain('agent-job-a');
  });
});
