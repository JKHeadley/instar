/**
 * realExec with isolatedGroup: when every `ps` read of the group is ended by its own timeout,
 * the result is not quiescent AND says why (groupReadDeadlineKilled), instead of looking like a
 * group that stayed alive. When the group can be read, the field is absent.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ psTimesOut: false }));
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return {
    ...real,
    execFileSync: ((cmd: string, ...rest: unknown[]) => {
      if (cmd === 'ps' && state.psTimesOut) throw Object.assign(new Error('spawnSync ps ETIMEDOUT'), { code: 'ETIMEDOUT', signal: 'SIGTERM' });
      return (real.execFileSync as (...a: unknown[]) => unknown)(cmd, ...rest);
    }) as typeof real.execFileSync,
  };
});

const { realExec } = await import('../../../src/localVerify/orchestratorSeams.js');
const env = { PATH: process.env.PATH ?? '/usr/bin:/bin' };

afterEach(() => { state.psTimesOut = false; vi.restoreAllMocks(); });

describe('realExec — a group read ended by its own ps timeout', () => {
  it('reports groupReadDeadlineKilled with quiescent false', { timeout: 30_000 }, async () => {
    state.psTimesOut = true;
    // With the group unknown, realExec falls back to signalling the child's pid after it exited;
    // nothing is signalled for real here, so a reused pid can never be hit.
    vi.spyOn(process, 'kill').mockImplementation(() => true);
    const r = await realExec('true', [], { cwd: process.cwd(), env, deadlineMs: 20_000, isolatedGroup: true });
    expect(r.status).toBe(0);
    expect(r.quiescent).toBe(false);
    expect(r.groupReadDeadlineKilled).toBe(true);
  });
  it('without isolatedGroup the field never appears', async () => {
    state.psTimesOut = true;
    const r = await realExec('true', [], { cwd: process.cwd(), env, deadlineMs: 10_000 });
    expect(r.status).toBe(0);
    expect(r.groupReadDeadlineKilled).toBeUndefined();
  });
});
