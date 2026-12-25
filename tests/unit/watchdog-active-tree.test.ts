/**
 * A command whose process tree started a process or used CPU since the previous poll is working, not
 * stuck (bounded at 6 h from its own start). 2026-12-12: the watchdog stopped the test line's lane runner
 * (`bash q4.sh`, idle in `wait` while its lane loops started ssh and screen-watch children) at its 2 h
 * ceiling, and the same shape three times that morning; its pane was silent because the loops wrote to files.
 */
import { describe, expect, it, vi } from 'vitest';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { TestRunnerProgressTracker } from '../../src/monitoring/testRunnerProgress.js';
import { ACTIVE_TREE_MAX_MS, DescendantSpawnTracker, descendantPids } from '../../src/monitoring/processTreeActivity.js';

const MIN = 60_000;

describe('DescendantSpawnTracker', () => {
  it('reports a new descendant only against an earlier sighting of the same process', () => {
    const t = new DescendantSpawnTracker();
    expect(t.observe(1, [2, 3], 0)).toBe(false); // first sighting proves nothing
    expect(t.observe(1, [2, 3], 30_000)).toBe(false); // same tree
    expect(t.observe(1, [2], 60_000)).toBe(false); // a child exiting is not work started
    expect(t.observe(1, [2, 4], 90_000)).toBe(true); // a new child
    expect(t.observe(1, [2, 4], 120_000)).toBe(false);
  });

  it('drops a sighting not renewed within 30 minutes', () => {
    const t = new DescendantSpawnTracker();
    t.observe(1, [2], 0);
    t.observe(9, [], 31 * MIN);
    expect(t.size).toBe(1);
    expect(t.observe(1, [5], 31 * MIN)).toBe(false); // compared with nothing: a fresh first sighting
  });

  it('descendantPids walks the whole subtree, root excluded', () => {
    const rows = [{ pid: 1, parentPid: 0 }, { pid: 3, parentPid: 2 }, { pid: 2, parentPid: 1 }, { pid: 9, parentPid: 8 }];
    expect(descendantPids(rows, 1).sort()).toEqual([2, 3]);
    expect(descendantPids(rows, 3)).toEqual([]);
  });
});

const config = () => ({
  stateDir: '/tmp/test-watchdog-active-tree',
  sessions: { tmuxPath: 'tmux' },
  monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, pollIntervalMs: 30_000 } },
}) as any;

function watchdog(rows: () => any[]) {
  const sm = {
    listRunningSessions: vi.fn().mockReturnValue([]),
    captureOutput: vi.fn().mockReturnValue(''),
    sendKey: vi.fn().mockReturnValue(true),
    isSessionAlive: vi.fn().mockReturnValue(true),
  };
  const wd = new SessionWatchdog(config(), sm as any, {} as any) as any;
  wd.getClaudePid = vi.fn().mockReturnValue(10);
  wd.isProcessAlive = vi.fn().mockReturnValue(true);
  wd.hasActivePipelineSibling = vi.fn(async () => false);
  wd.judgeCommand = vi.fn().mockResolvedValue({ verdict: 'legitimate', by: 'judge' });
  wd.getChildProcesses = vi.fn(async () => rows());
  return wd;
}

// The lane runner: its shell waits; each lane loop starts a short ssh child per screen check.
const runner = (elapsedMs: number, sshPid: number, extra: Record<string, unknown> = {}) => [
  { pid: 20, parentPid: 10, command: 'bash q4.sh', elapsedMs, ...extra },
  { pid: 21, parentPid: 20, command: 'bash q4.sh', elapsedMs: elapsedMs - 100 },
  { pid: sshPid, parentPid: 21, command: 'ssh -n mini cat q-1.out', elapsedMs: 2_000 },
];

describe('SessionWatchdog active-tree selection', () => {
  it('a command past the 2 h ceiling whose tree started a process since the last poll is not judged', async () => {
    let ssh = 30;
    const wd = watchdog(() => runner(121 * MIN, ssh));
    await wd.checkSession('s'); // first sighting: judged as before
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1);
    wd.temporaryExclusions.clear(); // let the next poll consider it again
    ssh = 31; // the lane loop started its next ssh
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1);
  });

  it('the same command with an unchanged tree and no CPU reading is judged as before', async () => {
    const wd = watchdog(() => runner(121 * MIN, 30));
    await wd.checkSession('s');
    wd.temporaryExclusions.clear();
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(2);
    expect(wd.judgeCommand.mock.calls[1][0]).toBe('bash q4.sh');
  });

  it('CPU used since the last poll counts as working; flat CPU does not', async () => {
    let cpu = 10_000;
    const wd = watchdog(() => [{ pid: 40, parentPid: 10, command: 'python3 crunch.py', elapsedMs: 30 * MIN, cpuMs: cpu }]);
    wd.treeCpu = new TestRunnerProgressTracker({ minGapMs: 1 });
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1);
    wd.temporaryExclusions.clear();
    await new Promise((r) => setTimeout(r, 5));
    cpu += 2_000;
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(1); // spared
    await new Promise((r) => setTimeout(r, 5));
    await wd.checkSession('s'); // flat since the last poll
    expect(wd.judgeCommand).toHaveBeenCalledTimes(2);
  });

  it.each([
    { scenario: 'working child protects both ancestors', gain: 2000, age: 198_000, sibling: false, judged: [] },
    { scenario: 'idle child', gain: 0, age: 198_000, sibling: false, judged: ['bash release.sh'] },
    { scenario: 'past six hours', gain: 2000, age: ACTIVE_TREE_MAX_MS + 1, sibling: false, judged: ['bash release.sh'] },
    { scenario: 'idle sibling', gain: 2000, age: 198_000, sibling: true, judged: ['python3 idle.py'] },
  ])('when a busy worker exits between polls: $scenario', async ({ gain, age, sibling, judged }) => {
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      let elapsedMs = age - 30_000;
      const wd = watchdog(() => [
        { pid: 20, parentPid: 10, command: 'bash release.sh', elapsedMs, cpuMs: 50 },
        { pid: 21, parentPid: 20, command: 'bash lane.sh', elapsedMs, cpuMs: 50 },
        // The departing worker takes its CPU total out of both ancestors' sums.
        ...(elapsedMs < age ? [{ pid: 22, parentPid: 21, command: 'python3 done.py', elapsedMs, cpuMs: 20_000 }] : []),
        { pid: 23, parentPid: 21, command: 'python3 worker.py', elapsedMs, cpuMs: 1000 + (elapsedMs === age ? gain : 0) },
        ...(sibling ? [{ pid: 24, parentPid: 21, command: 'python3 idle.py', elapsedMs, cpuMs: 100 }] : []),
      ]);
      await wd.checkSession('s');
      wd.temporaryExclusions.clear();
      wd.judgeCommand.mockClear();
      elapsedMs = age;
      clock.mockReturnValue(now + 30_000);
      await wd.checkSession('s');
      expect(wd.judgeCommand.mock.calls.map(([command]: string[]) => command)).toEqual(judged);
    } finally { clock.mockRestore(); }
  });

  it('past the 6 h bound an active tree is judged as before', async () => {
    expect(ACTIVE_TREE_MAX_MS).toBe(6 * 60 * MIN);
    let ssh = 30;
    const wd = watchdog(() => runner(ACTIVE_TREE_MAX_MS + MIN, ssh));
    await wd.checkSession('s');
    wd.temporaryExclusions.clear();
    ssh = 31;
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(2);
  });

  it('a hung child below an active command is still found and judged', async () => {
    let probe = 50;
    const wd = watchdog(() => [
      { pid: 20, parentPid: 10, command: 'bash lanes.sh', elapsedMs: 60 * MIN },
      { pid: probe, parentPid: 20, command: 'ssh -n mini true', elapsedMs: 1_000 },
      { pid: 22, parentPid: 20, command: 'python3 hung-probe.py', elapsedMs: 50 * MIN },
    ]);
    await wd.checkSession('s');
    wd.temporaryExclusions.clear();
    probe = 51;
    await wd.checkSession('s');
    expect(wd.judgeCommand).toHaveBeenCalledTimes(2);
    expect(wd.judgeCommand.mock.calls[1][0]).toBe('python3 hung-probe.py');
  });

  it('a protected wait is named once per process and reason, and stays protected at every poll', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const lines = () => log.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('protected wait ('));
      let loop = 20;
      const wd = watchdog(() => [
        { pid: loop, parentPid: 10, command: '/bin/zsh /private/tmp/watch.sh', elapsedMs: 10 * MIN },
        { pid: loop + 1, parentPid: loop, command: 'sleep 15', elapsedMs: 3_000 },
      ]);
      for (let poll = 0; poll < 20; poll += 1) await wd.checkSession('s');
      expect(lines()).toHaveLength(1);
      loop = 30; // another loop in the same session
      for (let poll = 0; poll < 3; poll += 1) await wd.checkSession('s');
      expect(lines()).toHaveLength(2);
      expect(lines()[0]).toContain('poll-loop-sleep');
      expect(wd.judgeCommand).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
