/**
 * realExec with isolatedGroup: when every `ps` read of the group is ended by its own timeout,
 * the result is not quiescent AND says why (groupReadDeadlineKilled), instead of looking like a
 * group that stayed alive. When the group can be read, the field is absent.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ psTimesOut: false, snapshots: [] as string[] }));
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return {
    ...real,
    execFileSync: ((cmd: string, ...rest: unknown[]) => {
      if (cmd === 'ps' && state.snapshots.length) return state.snapshots.shift()!;
      if (cmd === 'ps' && state.psTimesOut) throw Object.assign(new Error('spawnSync ps ETIMEDOUT'), { code: 'ETIMEDOUT', signal: 'SIGTERM' });
      return (real.execFileSync as (...a: unknown[]) => unknown)(cmd, ...rest);
    }) as typeof real.execFileSync,
  };
});

const { realExec, confirmGroupEmpty } = await import('../../../src/localVerify/orchestratorSeams.js');
const env = { PATH: process.env.PATH ?? '/usr/bin:/bin' };

afterEach(() => { state.psTimesOut = false; state.snapshots = []; vi.restoreAllMocks(); });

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
    expect(r.groupReadUnknown).toBe(true);
  });
  it('without isolatedGroup the field never appears', async () => {
    state.psTimesOut = true;
    const r = await realExec('true', [], { cwd: process.cwd(), env, deadlineMs: 10_000 });
    expect(r.status).toBe(0);
    expect(r.groupReadDeadlineKilled).toBeUndefined();
  });
});

describe('final group observation', () => {
  function observe(readings: (number[] | null)[], elapsed: number[]) {
    const budgets: number[] = [];
    let time = 0;
    const result = confirmGroupEmpty((timeout) => {
      budgets.push(timeout);
      time += elapsed.shift()!;
      return readings.shift()!;
    }, () => time);
    return { result, budgets };
  }
  it('accepts a fresh empty group after one unreadable snapshot within the original budget', () => {
    expect(observe([null, []], [120.5, 40])).toEqual({ result: 'empty', budgets: [5000, 4879] });
    expect(observe([[]], [2])).toEqual({ result: 'empty', budgets: [5000] });
  });
  it('never polls away a survivor, including one found on the second read', () => {
    expect(observe([[42], []], [2, 1])).toEqual({ result: 'live', budgets: [5000] });
    expect(observe([null, [42], []], [1, 1])).toEqual({ result: 'live', budgets: [5000, 4999] });
  });
  it('refuses repeated uncertainty, exhausted budgets and late empty snapshots', () => {
    expect(observe([null, null, []], [1, 2])).toEqual({ result: 'unknown', budgets: [5000, 4999] });
    for (const elapsed of [4999.5, 5000, 5001]) {
      expect(observe([null, []], [elapsed])).toEqual({ result: 'unknown', budgets: [5000] });
    }
    expect(observe([[]], [5000]).result).toBe('unknown');
    expect(observe([null, []], [100, 4901]).result).toBe('unknown');
  });
});

describe('isolated command final read', () => {
  it('requires fresh leader evidence and clears uncertainty only on a confirmed empty group', async () => {
    const empty = `${process.pid} 1 ${process.pid} node`;
    vi.spyOn(process, 'kill').mockImplementation(() => true);
    for (const last of [empty, '', empty + '\nmalformed', empty + '\n42 1 ' + process.pid + ' worker']) {
      // The TERM and KILL checks and their two wait conditions all see an empty group.
      // A worker seen in the last look: the listing to end it from, its wait condition, one more look.
      state.snapshots = [empty, empty, empty, empty, '', last, ...(last.endsWith('worker') ? [last, empty, last] : [])];
      const result = await realExec('true', [], { cwd: process.cwd(), env, deadlineMs: 10_000, isolatedGroup: true });
      expect(state.snapshots).toHaveLength(0);
      expect(result.status).toBe(0);
      expect(result.quiescent).toBe(last === empty);
      expect(result.groupReadUnknown).toBe(last === '' || last.endsWith('malformed') ? true : undefined);
      expect(result.groupReadDeadlineKilled).toBeUndefined();
    }
  });
});

describe('mixed process listings', () => {
  const leader = `${process.pid} 1 ${process.pid} verifier`;
  const worker = `42 1 ${process.pid} worker`;
  const mixed = [leader, worker, 'malformed'].join('\n');
  const run = () => realExec('true', [], { cwd: process.cwd(), env, deadlineMs: 10_000, isolatedGroup: true });

  it('ends a worker the last look finds, looks once more, and takes no third look', async () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => true);
    for (const [listing, second, quiescent, signalled] of [
      [mixed, leader, true, true],
      [mixed, mixed, false, true],
      // No leader in the listing: nothing is signalled, and the worker still counts as alive.
      [worker + '\nmalformed', worker + '\nmalformed', false, false],
    ] as const) {
      kill.mockClear();
      state.snapshots = [leader, leader, leader, leader, listing, listing, leader, second, leader];
      const result = await run();
      expect(result.quiescent).toBe(quiescent);
      expect(result.groupReadUnknown).toBeUndefined();
      expect(result.groupLeftover).toBe(quiescent ? undefined : 'worker');
      expect(state.snapshots).toEqual([leader]);
      expect(kill.mock.calls).toEqual(signalled ? [[42, 'SIGKILL']] : []);
    }
  });

  it("takes the listing's own ps for no worker when macOS prints its name in brackets, and names a real leftover", async () => {
    vi.spyOn(process, 'kill').mockImplementation(() => true);
    for (const [row, leftover] of [
      [`42 ${process.pid} ${process.pid} (ps)`, undefined],
      [`42 ${process.pid} ${process.pid} /bin/ps`, undefined],
      [`42 1 ${process.pid} (ps)`, '(ps)'],
      [`42 1 ${process.pid} /opt/tools/worker`, 'worker'],
    ] as const) {
      const seen = `${leader}\n${row}`;
      state.snapshots = [leader, leader, leader, leader, seen, ...(leftover ? [seen, leader, seen] : [])];
      const result = await run();
      expect(result.quiescent).toBe(leftover === undefined);
      expect(result.groupLeftover).toBe(leftover);
    }
  });

  it('preserves signal targets and never signals the exited child for a malformed extra row', async () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => true);
    for (const listing of [mixed, leader + '\nmalformed']) {
      kill.mockClear();
      state.snapshots = [mixed, listing, leader, leader, leader, leader];
      expect((await run()).quiescent).toBe(true);
      expect(kill.mock.calls).toEqual(listing === mixed ? [[42, 'SIGTERM']] : []);
    }
  });
});
