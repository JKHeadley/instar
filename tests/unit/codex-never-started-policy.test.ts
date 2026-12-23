import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import {
  CODEX_NEVER_STARTED_MAX_RESTARTS, CODEX_NEVER_STARTED_REFLAG_MS, codexNeverStartedDecision, wireCodexNeverStartedRestart,
} from '../../src/core/codexNeverStartedPolicy.js';

// CMT-2795: the bounded restart rule for a Codex session that never started.
describe('codexNeverStartedDecision', () => {
  it('restarts, then waits out the re-flag window, then stops at the limit and reports once', () => {
    let history: number[] = [];
    let t = 1_000;
    for (let i = 0; i < CODEX_NEVER_STARTED_MAX_RESTARTS; i++) {
      const d = codexNeverStartedDecision(history, t, false);
      expect(d.kind).toBe('restart');
      if (d.kind === 'restart') history = d.history;
      expect(codexNeverStartedDecision(history, t + 60_000, false)).toEqual({ kind: 'wait' });
      t += CODEX_NEVER_STARTED_REFLAG_MS;
    }
    expect(codexNeverStartedDecision(history, t, false)).toEqual({ kind: 'exhausted', firstTime: true });
    expect(codexNeverStartedDecision(history, t, true)).toEqual({ kind: 'exhausted', firstTime: false });
  });
});

describe('wireCodexNeverStartedRestart', () => {
  it('restarts the named session through the refresher read at event time', async () => {
    const bus = new EventEmitter();
    const refreshSession = vi.fn().mockResolvedValue({ ok: true });
    let refresher: { refreshSession: typeof refreshSession } | null = null;
    const log = { log: vi.fn(), warn: vi.fn() };
    wireCodexNeverStartedRestart(bus, () => refresher, log);
    bus.emit('codexIncarnationNeverStarted', { tmuxSession: 'early' });
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('session refresh is not ready'));
    refresher = { refreshSession };
    bus.emit('codexIncarnationNeverStarted', { tmuxSession: 'codex-a' });
    await new Promise((r) => setImmediate(r));
    expect(refreshSession).toHaveBeenCalledWith(expect.objectContaining({ sessionName: 'codex-a', callerClass: 'codex-never-started' }));
    expect(log.log).toHaveBeenCalledWith('[codex-never-started] restarted "codex-a"');
  });

  it('logs a refused or failed restart and never throws', async () => {
    const bus = new EventEmitter();
    const log = { log: vi.fn(), warn: vi.fn() };
    wireCodexNeverStartedRestart(bus, () => ({ refreshSession: vi.fn().mockResolvedValue({ ok: false, code: 'refresh_in_progress' }) }), log);
    bus.emit('codexIncarnationNeverStarted', { tmuxSession: 'b' });
    await new Promise((r) => setImmediate(r));
    expect(log.warn).toHaveBeenCalledWith('[codex-never-started] restart of "b" refused: refresh_in_progress');
  });
});
