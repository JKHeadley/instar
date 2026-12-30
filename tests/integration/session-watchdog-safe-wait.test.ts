import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyLongLivedServiceProcess, SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import { MIN_PROGRESS_CPU_DELTA_MS, TestRunnerProgressTracker } from '../../src/monitoring/testRunnerProgress.js';
import { formatWatchdogUserMessage } from '../../src/monitoring/watchdog-notifications.js';

async function confirmStall(wd: SessionWatchdog, session = 'echo-test-runner') {
  if ((wd as any).signalIfIdentityMatches.mock.calls.length) return;
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 600_000);
  try { await (wd as any).checkSession(session); } finally { clock.mockRestore(); }
}

describe('SessionWatchdog safe-wait pipeline', () => {
  const cleanups: Array<() => Promise<void>> = [];
  afterEach(async () => {
    for (const close of cleanups.splice(0).reverse()) await close();
  }, 30_000);
  it('protects cut behind a stalled search and interrupts only the first stage on a socket', async () => {
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-safe-wait-integration', sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, { listRunningSessions: () => [], captureOutput: () => '', isSessionAlive: () => true } as any, {} as any) as any;
    wd.getClaudePid = async () => 10;
    wd.getChildProcesses = async () => [
      { pid: 900001, parentPid: 10, command: 'cut -c1-8', elapsedMs: 1_800_001 },
      { pid: 900002, parentPid: 10, command: 'ugrep -n sample', elapsedMs: 700_000 },
    ];
    wd.intelligence = { evaluate: async () => 'stuck' };
    wd.isProcessAlive = () => true;
    wd.pipeDescriptors = async (fd: number, pid: number) => fd === 1
      ? 'p900002\nf1\naw\ntFIFO\nD0xf\ni9\nnpipe\n'
      : pid === 900001 ? 'p900001\nf0\nar\ntFIFO\nD0xf\ni9\nnpipe\n' : 'p900002\nf0\nau\ntunix\nd0x12\nn->0x34\n';
    wd.signalIfIdentityMatches = vi.fn(async () => true);
    await wd.checkSession('pipeline');
    expect(wd.signalIfIdentityMatches).not.toHaveBeenCalled();
    await wd.checkSession('pipeline');
    await confirmStall(wd, 'pipeline');
    expect(wd.signalIfIdentityMatches).toHaveBeenCalledWith(expect.objectContaining({ pid: 900002 }), 'SIGINT');
    wd.stop();
  });

  it('does not call the LLM judge or Ctrl+C for a live safe-merge wait', async () => {
    const sm = {
      captureOutput: vi.fn(() => 'safe-merge: waiting for PR #1981 checks to finish (deadline 1200s)...'),
      sendKey: vi.fn(),
      sendInput: vi.fn(),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-safe-wait-integration',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } },
    } as any, sm as any, {} as any);
    (wd as any).getClaudePid = vi.fn(async () => 10);
    (wd as any).getChildProcesses = vi.fn(async () => [{
      pid: 11,
      command: 'node scripts/safe-merge.mjs 1981 --squash --admin',
      elapsedMs: 200_000,
    }]);
    (wd as any).hasActivePipelineSibling = vi.fn(async () => false);
    const evaluate = vi.fn(async () => 'stuck');
    wd.intelligence = { evaluate } as any;

    await (wd as any).checkSession('echo-stall-sentinel-recovery');
    await (wd as any).checkSession('echo-stall-sentinel-recovery');

    expect(evaluate).not.toHaveBeenCalled();
    expect(sm.sendKey).not.toHaveBeenCalled();
    expect((wd as any).temporaryExclusions.has(11)).toBe(false);
  });

  function testRunnerWatchdog(opts: { command: string; elapsedMs: number; judge?: 'stuck' | 'legitimate' | 'throw' | 'none'; wd?: Record<string, unknown>; live?: () => any; cpuMs?: () => number | undefined }) {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'echo-test-runner', framework: 'claude-code' }]),
      captureOutput: vi.fn(() => ' RUN  v2.1.9 /repo\n ✓ tests/unit/a.test.ts (12 tests)'),
      sendKey: vi.fn(),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-test-runner-integration',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, hardCeilingSec: 1800, ...(opts.wd ?? {}) } },
    } as any, sm as any, {} as any, { readLiveWatchdogConfig: opts.live });
    (wd as any).getClaudePid = vi.fn(async () => 10);
    // Rows carry a CPU column only when a test asks for one: the pre-existing
    // cases leave it absent, which is exactly how a platform with no readable
    // `ps` time column behaves — and they must keep their old verdicts.
    const cpu = () => (opts.cpuMs ? { cpuMs: opts.cpuMs() } : {});
    (wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 11, parentPid: 10, command: '/bin/zsh -c source /Users/x/.claude/shell-snapshots/snapshot-zsh-1.sh && eval \'npm test\'', elapsedMs: opts.elapsedMs, ...cpu() },
      { pid: 12, parentPid: 11, command: opts.command, elapsedMs: opts.elapsedMs, ...cpu() },
      // Real test runs (and a git push running a test hook) have Vitest below
      // them; an ordinary command does not.
      ...(/^python/.test(opts.command) ? [] : [
        { pid: 13, parentPid: 12, command: 'node (vitest)', elapsedMs: opts.elapsedMs },
        { pid: 14, parentPid: 13, command: 'node (vitest 1)', elapsedMs: opts.elapsedMs },
      ]),
    ]);
    (wd as any).hasActivePipelineSibling = vi.fn(async () => false);
    const evaluate = vi.fn(async () => { if (opts.judge === 'throw') throw new Error('rate limited'); return opts.judge === 'legitimate' ? 'legitimate' : 'stuck'; });
    if (opts.judge !== 'none') wd.intelligence = { evaluate } as any;
    const signal = vi.fn(async () => true);
    (wd as any).signalIfIdentityMatches = signal;
    (wd as any).persistAudit = vi.fn();
    return { wd, evaluate, signal };
  }

  it('does not judge or SIGINT a busy npm test at ~190 s (the 2026-10-08 case)', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm test', elapsedMs: 190_000 });
    await (wd as any).checkSession('echo-test-runner');
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
    expect((wd as any).temporaryExclusions.has(12)).toBe(false);
  });

  it('protects a git push whose pre-push hook is running Vitest, but not a bare git push', async () => {
    const hooked = testRunnerWatchdog({ command: 'git push -u origin fix/x', elapsedMs: 190_000 });
    await (hooked.wd as any).checkSession('echo-test-runner');
    expect(hooked.evaluate).not.toHaveBeenCalled();
    expect(hooked.signal).not.toHaveBeenCalled();

    const bare = testRunnerWatchdog({ command: 'git push -u origin fix/x', elapsedMs: 190_000 });
    (bare.wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 12, parentPid: 10, command: 'git push -u origin fix/x', elapsedMs: 190_000 },
      { pid: 13, parentPid: 12, command: 'ssh git@github.com git-receive-pack', elapsedMs: 190_000 },
    ]);
    await (bare.wd as any).checkSession('echo-test-runner');
    expect(bare.evaluate).toHaveBeenCalledTimes(1);
  });

  const incidentPush = [
    { pid: 12, parentPid: 10, command: 'git push origin fix/capacity', elapsedMs: 758_000, cpuMs: 120 },
    { pid: 13, parentPid: 12, command: '/opt/homebrew/opt/git/libexec/git-core/git remote-https origin https://github.com/JKHeadley/instar.git', elapsedMs: 757_000, cpuMs: 10 },
    { pid: 14, parentPid: 13, command: '/opt/homebrew/opt/git/libexec/git-core/git-remote-https origin https://github.com/JKHeadley/instar.git', elapsedMs: 757_000, cpuMs: 20 },
    { pid: 15, parentPid: 12, command: 'sh .husky/_/pre-push origin https://github.com/JKHeadley/instar.git', elapsedMs: 751_000, cpuMs: 3 },
    { pid: 16, parentPid: 15, command: 'npm run test:smoke', elapsedMs: 747_000, cpuMs: 150 },
    { pid: 17, parentPid: 16, command: 'node (vitest)', elapsedMs: 740_000, cpuMs: 130_000 },
  ];

  it('spares both HTTPS transport processes while their push is waiting on the pre-push test hook', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
    fastProgress(wd);
    let runnerCpu = incidentPush.at(-1)!.cpuMs;
    (wd as any).getChildProcesses = vi.fn(async () => incidentPush.map(row =>
      row.pid === 17 ? { ...row, cpuMs: runnerCpu } : row));
    await (wd as any).checkSession('echo-test-runner');
    await delay(5);
    runnerCpu += 2000;
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();

    // The push is still waiting on the transport, but the hook has now exited.
    // A fresh scan must judge the push; protection cannot stick to its PID.
    (wd as any).getChildProcesses = vi.fn(async () => incidentPush.slice(0, 3));
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('judges a separate transport outside the push even when it names the same remote', async () => {
    const { wd, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
    let runnerCpu = incidentPush.at(-1)!.cpuMs;
    (wd as any).getChildProcesses = vi.fn(async () => [
      ...incidentPush.map(row => row.pid === 17 ? { ...row, cpuMs: runnerCpu } : row),
      { ...incidentPush[1], pid: 22, parentPid: 10 },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    runnerCpu += 2000; // The unrelated push's hook is still working at the second look.
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledTimes(1);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 22 }), 'SIGINT');
  });

  it('spares a push during a pre-push lint check that has no Vitest process', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
    fastProgress(wd);
    let lintCpu = 45_000;
    (wd as any).getChildProcesses = vi.fn(async () => [
      ...incidentPush.slice(0, 4),
      { pid: 16, parentPid: 15, command: 'node scripts/run-lint-parallel.mjs', elapsedMs: 747_000, cpuMs: lintCpu },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    await delay(5);
    lintCpu += 2000;
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
  });

  it('returns the HTTPS transport to the judge when hook CPU stays flat after the first sample', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
    fastProgress(wd);
    (wd as any).getChildProcesses = vi.fn(async () => incidentPush);
    await (wd as any).checkSession('echo-test-runner');
    expect(signal).not.toHaveBeenCalled();
    await delay(5);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 13 }), 'SIGINT');
  });

  // CMT-2810: helper interruptions record what the watchdog knew, so a later
  // reader can tell an idle hook from a finished hook from a plain fetch.
  // Recording only: these cases keep exactly the verdicts asserted above.
  describe('Git HTTPS helper interruptions record their push context', () => {
    const lastEvent = (wd: SessionWatchdog) => (wd as any).interventionHistory.at(-1);
    // The fixture PIDs are not real processes. Count them as alive so the
    // per-poll cleanup does not drop a sighting between two polls.
    const keepFixturePidsAlive = (wd: SessionWatchdog) => { (wd as any).isProcessAlive = vi.fn(() => true); };

    it('beside an idle pre-push hook: under a push, hook present, last hook CPU idle', async () => {
      const { wd, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
      fastProgress(wd);
      (wd as any).getChildProcesses = vi.fn(async () => incidentPush);
      await (wd as any).checkSession('echo-test-runner');
      await delay(5);
      await (wd as any).checkSession('echo-test-runner');
      await confirmStall(wd);
      expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 13 }), 'SIGINT');
      const event = lastEvent(wd);
      expect(event.stuckPid).toBe(13);
      expect(event.gitTransport).toMatchObject({ underPush: true, prePushHook: 'present', lastHookCpu: 'idle' });
      expect(event.gitTransport.msSinceHookSeen).toBeGreaterThanOrEqual(0);
    });

    it('just after its hook finished: under a push, hook absent, the earlier hook sighting kept', async () => {
      const { wd, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
      fastProgress(wd);
      keepFixturePidsAlive(wd);
      let runnerCpu = incidentPush.at(-1)!.cpuMs;
      (wd as any).getChildProcesses = vi.fn(async () => incidentPush.map(row =>
        row.pid === 17 ? { ...row, cpuMs: runnerCpu } : row));
      await (wd as any).checkSession('echo-test-runner');
      await delay(5);
      runnerCpu += 2000;
      await (wd as any).checkSession('echo-test-runner');
      expect(signal).not.toHaveBeenCalled();
      expect((wd as any).transportHookSeen.get(13)).toMatchObject({ cpu: 'progressed' });
      // The hook exits. A previous poll judged the push itself legitimate, so
      // the helper is what the search reaches next.
      (wd as any).temporaryExclusions.add(12);
      (wd as any).getChildProcesses = vi.fn(async () => incidentPush.slice(0, 3));
      await (wd as any).checkSession('echo-test-runner');
      await confirmStall(wd);
      expect(signal).toHaveBeenCalledTimes(1);
      const event = lastEvent(wd);
      expect(event.stuckPid).toBe(13);
      expect(event.gitTransport).toMatchObject({ underPush: true, prePushHook: 'absent', lastHookCpu: 'progressed' });
      expect(event.gitTransport.msSinceHookSeen).toBeGreaterThanOrEqual(0);
    });

    it('a helper outside any push (a fetch or ls-remote): not under a push, hook absent, never seen with one', async () => {
      const { wd, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
      // The parent fetch was already judged legitimate on an earlier poll, so
      // the search reaches its helper (the 5 Dec 15:35 shape).
      (wd as any).temporaryExclusions.add(30);
      (wd as any).getChildProcesses = vi.fn(async () => [
        { pid: 30, parentPid: 10, command: 'git fetch origin main', elapsedMs: 240_000, cpuMs: 5 },
        { pid: 31, parentPid: 30, command: '/opt/homebrew/opt/git/libexec/git-core/git-remote-https origin https://github.com/JKHeadley/instar.git', elapsedMs: 238_000, cpuMs: 5 },
      ]);
      await (wd as any).checkSession('echo-test-runner');
      await confirmStall(wd);
      expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 31 }), 'SIGINT');
      const event = lastEvent(wd);
      expect(event.gitTransport).toEqual({ underPush: false, prePushHook: 'absent' });
    });

    it('a stuck command that is not a Git helper carries no transport context', async () => {
      const { wd, signal } = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 300_000 });
      await (wd as any).checkSession('echo-test-runner');
      await confirmStall(wd);
      expect(signal).toHaveBeenCalledTimes(1);
      expect(lastEvent(wd).gitTransport).toBeUndefined();
    });

    it('forgets a helper sighting once the helper process has exited', async () => {
      const { wd } = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 10_000 });
      (wd as any).transportHookSeen.set(999_991, { at: Date.now(), cpu: 'progressed' });
      (wd as any).isProcessAlive = vi.fn((pid: number) => pid !== 999_991);
      await (wd as any).checkSession('echo-test-runner');
      expect((wd as any).transportHookSeen.has(999_991)).toBe(false);
    });
  });

  it('rechecks the transport before SIGINT when the pre-push hook starts during judgment', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'git push', elapsedMs: 758_000 });
    let rows = incidentPush.slice(0, 3);
    (wd as any).getChildProcesses = vi.fn(async () => rows);
    // A previous poll judged the push itself legitimate. Its children still receive independent checks.
    (wd as any).temporaryExclusions.add(12);
    evaluate.mockImplementationOnce(async () => {
      rows = incidentPush;
      return 'stuck';
    });
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(signal).not.toHaveBeenCalled();
    expect((wd as any).escalationState.has('echo-test-runner')).toBe(false);
  });

  it('a protected test run does not hide an unrelated stuck command in the same session', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm test', elapsedMs: 190_000 });
    (wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 11, parentPid: 10, command: '/bin/zsh -lc cd /repo && npm test', elapsedMs: 400_000 },
      { pid: 21, parentPid: 10, command: 'python3 /tmp/poll.py', elapsedMs: 300_000 },
      { pid: 12, parentPid: 11, command: 'npm test', elapsedMs: 399_000 },
      { pid: 13, parentPid: 12, command: 'node (vitest)', elapsedMs: 398_000 },
      { pid: 14, parentPid: 13, command: 'node (vitest 1)', elapsedMs: 397_000 },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledTimes(1);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 21 }), 'SIGINT');
  });

  it('under a shared parent, the test run is protected but its unrelated stuck sibling is not', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm test', elapsedMs: 190_000 });
    (wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 11, parentPid: 10, command: '/bin/zsh -lc npm test & python3 /tmp/poll.py', elapsedMs: 400_000 },
      { pid: 12, parentPid: 11, command: 'npm test', elapsedMs: 399_000 },
      { pid: 21, parentPid: 11, command: 'python3 /tmp/poll.py', elapsedMs: 399_000 },
      { pid: 13, parentPid: 12, command: 'node (vitest)', elapsedMs: 398_000 },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledTimes(1);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 21 }), 'SIGINT');
  });

  it('an ancestor past 60 min is judged even when the test below it started recently', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm test', elapsedMs: 190_000 });
    (wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 11, parentPid: 10, command: '/bin/zsh -lc ./long-setup.sh && npm test', elapsedMs: 61 * 60_000 },
      { pid: 12, parentPid: 11, command: 'npm test', elapsedMs: 60_000 },
      { pid: 13, parentPid: 12, command: 'node (vitest)', elapsedMs: 59_000 },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 11 }), 'SIGINT');
  });

  it('the 30 min hard ceiling does not kill a protected test run before its own 60 min bound', async () => {
    for (const judge of ['throw', 'none'] as const) {
      const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm run test:integration', elapsedMs: 45 * 60_000, judge });
      await (wd as any).checkSession('echo-test-runner');
      expect(evaluate).not.toHaveBeenCalled();
      expect(signal).not.toHaveBeenCalled();
    }
  });

  it('past the 60 min bound, protection is removed and the judge (or ceiling) decides', async () => {
    const stuck = testRunnerWatchdog({ command: 'npm test', elapsedMs: 61 * 60_000, judge: 'stuck' });
    await (stuck.wd as any).checkSession('echo-test-runner');
    expect(stuck.evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(stuck.wd);
    expect(stuck.signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');

    const legit = testRunnerWatchdog({ command: 'npm test', elapsedMs: 61 * 60_000, judge: 'legitimate' });
    await (legit.wd as any).checkSession('echo-test-runner');
    expect(legit.evaluate).toHaveBeenCalledTimes(1);
    expect(legit.signal).not.toHaveBeenCalled();

    // Judge erroring past the bound: the 30 min hard ceiling is already exceeded.
    const down = testRunnerWatchdog({ command: 'npm test', elapsedMs: 61 * 60_000, judge: 'throw' });
    await (down.wd as any).checkSession('echo-test-runner');
    expect(down.signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('protects a shell wrapper whose child is the test run (compound command)', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'npm test', elapsedMs: 190_000 });
    (wd as any).getChildProcesses = vi.fn(async () => [
      { pid: 11, parentPid: 10, command: '/bin/zsh -lc cd /repo && npm test', elapsedMs: 191_000 },
      { pid: 12, parentPid: 11, command: 'npm test', elapsedMs: 190_000 },
      { pid: 13, parentPid: 12, command: 'node (vitest)', elapsedMs: 189_000 },
    ]);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
  });

  it('still judges an ordinary quiet command at the same age', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 190_000 });
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1);
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('reads stuckCommandSec live at check time, falling back to the boot value', async () => {
    let live: any = { stuckCommandSec: 600 };
    const { wd, evaluate } = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 300_000, live: () => live });
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled(); // 300 s < live 600 s
    live = { stuckCommandSec: 'bogus' };
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalledTimes(1); // invalid live value → boot 180 s
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5]) {
      live = { stuckCommandSec: bad };
      expect((wd as any).currentStuckThresholdMs()).toBe(180_000);
    }
    live = { stuckCommandSec: 0 };
    expect((wd as any).currentStuckThresholdMs()).toBe(0); // 0 is honoured, as at boot
    live = undefined;
    expect((wd as any).currentStuckThresholdMs()).toBe(180_000);
    const throwing = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 1, live: () => { throw new Error('config unreadable'); } });
    expect((throwing.wd as any).currentStuckThresholdMs()).toBe(180_000);
  });

  it('reads hardCeilingSec live when the judge cannot run', async () => {
    const { wd, signal } = testRunnerWatchdog({ command: 'python3 /tmp/poll.py', elapsedMs: 20 * 60_000, judge: 'none', live: () => ({ hardCeilingSec: 600 }) });
    await (wd as any).checkSession('echo-test-runner');
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('never judges or signals Vitest\'s esbuild service child', async () => {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'topic-67366', framework: 'codex-cli' }]),
      captureOutput: vi.fn(() => 'RUN tests/unit/example.test.ts'),
      sendKey: vi.fn(),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-esbuild-service-integration',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 1, hardCeilingSec: 2 } },
    } as any, sm as any, {} as any);
    (wd as any).getClaudePid = vi.fn(async () => 10);
    (wd as any).getChildProcesses = vi.fn(async () => [{
      pid: 11,
      parentPid: 10,
      command: '/repo/node_modules/@esbuild/darwin-arm64/bin/esbuild --service=0.21.5 --ping',
      elapsedMs: 60_000,
    }]);
    const evaluate = vi.fn(async () => 'stuck');
    const signal = vi.fn(async () => true);
    wd.intelligence = { evaluate } as any;
    (wd as any).signalIfIdentityMatches = signal;

    await (wd as any).checkSession('topic-67366');

    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
    expect(sm.sendKey).not.toHaveBeenCalled();
  });

  it('recognizes a live esbuild service process from the real process table', async () => {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'real-esbuild', framework: 'codex-cli' }]),
      captureOutput: vi.fn(() => 'RUN real test process'),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-real-esbuild-integration',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 0 } },
    } as any, sm as any, {} as any);
    type Row = { pid: number; parentPid: number; command: string; elapsedMs: number };
    const snapshot = (): Promise<Row[]> => (wd as any).getChildProcesses(process.pid);
    // Cleanup uses a strict whole-table read: production enumeration intentionally
    // returns [] on failure and excludes children orphaned by an unexpected exit.
    const cleanupSnapshot = async (): Promise<Row[]> => {
      const { stdout } = await promisify(execFile)('ps', ['-axo', 'pid=,ppid=,command='], { timeout: 2000, maxBuffer: 4 * 1024 * 1024 });
      if (!stdout.trim()) throw new Error('fixture cleanup process table unavailable');
      return stdout.split('\n').flatMap(line => {
        const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
        return match ? [{ pid: Number(match[1]), parentPid: Number(match[2]), command: match[3], elapsedMs: 0 }] : [];
      });
    };
    const esbuild = spawn(path.resolve('node_modules/.bin/esbuild'), ['--service=0.21.5', '--ping'], {
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    let spawnError: string | null = null;
    esbuild.on('error', error => { spawnError = (error as NodeJS.ErrnoException).code ?? 'spawn-error'; });
    let closed = false;
    const joined = new Promise<void>(resolve => esbuild.once('close', () => { closed = true; resolve(); }));
    const owned = new Map<number, Row>();
    const observeOwned = (rows: Row[]) => {
      // npm may install a native executable or a Node shim with a native child.
      const ids = new Set([esbuild.pid]);
      for (let changed = true; changed;) {
        changed = false;
        for (const row of rows) if (ids.has(row.parentPid) && !ids.has(row.pid)) {
          ids.add(row.pid); changed = true;
        }
      }
      for (const row of rows) if (ids.has(row.pid)) owned.set(row.pid, row);
      return rows.filter(row => ids.has(row.pid));
    };
    const liveOwned = (rows: Row[]) => rows.filter(row => {
      const prior = owned.get(row.pid);
      return prior && prior.parentPid === row.parentPid && prior.command === row.command;
    });
    cleanups.push(async () => {
      // EOF lets the service exit and the shim's synchronous child wait unwind.
      esbuild.stdin?.on('error', () => { /* EPIPE means the reader already exited. */ });
      esbuild.stdin?.end();
      const deadline = performance.now() + 3000;
      while (!closed && performance.now() < deadline) await delay(25);
      if (!closed) {
        const rows = await cleanupSnapshot();
        if (esbuild.exitCode === null && esbuild.signalCode === null &&
          rows.some(row => row.pid === esbuild.pid && row.parentPid === process.pid)) observeOwned(rows);
        const candidates = liveOwned(rows);
        // Recheck each identity immediately before signalling. Descendants first.
        candidates.sort((left, right) => Number(left.pid === esbuild.pid) - Number(right.pid === esbuild.pid));
        for (const candidate of candidates) {
          const current = (await cleanupSnapshot()).find(row => row.pid === candidate.pid);
          if (!current || current.parentPid !== candidate.parentPid || current.command !== candidate.command) continue;
          try { process.kill(candidate.pid, 'SIGKILL'); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
        }
        const killDeadline = performance.now() + 3000;
        while (!closed && performance.now() < killDeadline) await delay(25);
      }
      expect(closed, 'owned esbuild fixture must close after EOF or bounded cleanup').toBe(true);
      await joined;
      expect((await cleanupSnapshot()).filter(row => owned.get(row.pid)?.command === row.command),
        'owned esbuild descendants must be reaped, including unexpectedly orphaned children').toEqual([]);
    });
    let service: Row | undefined;
    const deadline = performance.now() + 5000;
    while (performance.now() < deadline) {
      if (spawnError || closed || esbuild.exitCode !== null || esbuild.signalCode !== null) {
        throw new Error(`esbuild fixture exited before readiness: ${spawnError ?? esbuild.exitCode ?? esbuild.signalCode ?? 'closed'}`);
      }
      service = observeOwned(await snapshot()).find(entry => classifyLongLivedServiceProcess(entry.command).protected);
      if (service) break;
      await delay(50);
    }
    expect(service?.command, 'owned esbuild service must appear in the real process table within 5s')
      .toContain('esbuild --service=0.21.5 --ping');
    (wd as any).getClaudePid = vi.fn(async () => process.pid);
    (wd as any).getChildProcesses = vi.fn(async () => [{ ...service, elapsedMs: 60_000 }]);
    const judge = vi.fn(async () => 'stuck');
    const signal = vi.fn(async () => true);
    wd.intelligence = { evaluate: judge } as any;
    (wd as any).signalIfIdentityMatches = signal;

    await (wd as any).checkSession('real-esbuild');

    expect(judge).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
    expect(esbuild.exitCode).toBeNull();
    expect(esbuild.signalCode).toBeNull();
    expect(closed).toBe(false);
  }, 15_000);

  /**
   * The floor expired on wall clock alone, so a healthy full suite was
   * SIGINT-ed at 3610s on 2026-10-20. Past the floor the hard ceiling (1800s)
   * is already exceeded, which is why every fail-closed path below votes to
   * interrupt. Measured CPU progress is what holds the door open now.
   */
  function fastProgress(wd: SessionWatchdog) {
    // Production compares samples ≥20s apart (one poll interval). The bound
    // itself is unit-tested; here the pipeline is what matters, so the gap is
    // shortened rather than sleeping a real 20s in CI.
    (wd as any).testRunnerProgress = new TestRunnerProgressTracker({ minGapMs: 1, minCpuDeltaMs: 1 });
  }

  it('past the 60 min bound, a run whose CPU time is still climbing is neither judged nor interrupted', async () => {
    let cpu = 40 * 60_000;
    const { wd, evaluate, signal } = testRunnerWatchdog({
      command: 'npm test', elapsedMs: 61 * 60_000, judge: 'stuck', cpuMs: () => cpu,
    });
    fastProgress(wd);
    await (wd as any).checkSession('echo-test-runner'); // first poll: baseline only
    await delay(5);
    cpu += 25_000; // 25s of CPU burned since the previous snapshot
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).not.toHaveBeenCalled();
    expect(signal).not.toHaveBeenCalled();
  });

  it('past the bound, a run burning no CPU is handed to the judge exactly as before', async () => {
    const { wd, evaluate, signal } = testRunnerWatchdog({
      command: 'npm test', elapsedMs: 61 * 60_000, judge: 'stuck', cpuMs: () => 40 * 60_000,
    });
    fastProgress(wd);
    await (wd as any).checkSession('echo-test-runner');
    await delay(5);
    await (wd as any).checkSession('echo-test-runner');
    expect(evaluate).toHaveBeenCalled();
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('a climbing run is still released at the three-hour absolute bound', async () => {
    let cpu = 60 * 60_000;
    const { wd, signal } = testRunnerWatchdog({
      command: 'npm test', elapsedMs: 3 * 60 * 60_000 + 60_000, judge: 'stuck', cpuMs: () => cpu,
    });
    fastProgress(wd);
    await (wd as any).checkSession('echo-test-runner');
    await delay(5);
    cpu += 25_000;
    // A full sample interval lets the active-tree guard see that progress.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_000);
    try { await (wd as any).checkSession('echo-test-runner'); } finally { clock.mockRestore(); }
    await confirmStall(wd);
    expect(signal).toHaveBeenCalledWith(expect.objectContaining({ pid: 12 }), 'SIGINT');
  });

  it('the interruption it does perform is announced, with the run named as a test run', async () => {
    const { wd, signal } = testRunnerWatchdog({
      command: 'npm test', elapsedMs: 61 * 60_000, judge: 'stuck', cpuMs: () => 40 * 60_000,
    });
    fastProgress(wd);
    const seen: any[] = [];
    wd.on('intervention', (e) => seen.push(e));
    await (wd as any).checkSession('echo-test-runner');
    await delay(5);
    await (wd as any).checkSession('echo-test-runner');
    await confirmStall(wd);
    expect(signal).toHaveBeenCalled();
    expect(seen).toHaveLength(1);
    expect(seen[0].stuckCommandKind).toBe('test-runner');
    expect(seen[0].stuckElapsedMs).toBe(61 * 60_000);
    // The wiring that was missing: an interrupted test run now produces a
    // user-facing line instead of a silent audit row.
    const msg = formatWatchdogUserMessage(seen[0]);
    expect(msg).toMatch(/test run/i);
    expect(msg).toMatch(/61 minutes/);
  });

  it('reads advancing CPU time for a real subtree out of the real process table', async () => {
    const sm = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: 'real-cpu-subtree', framework: 'claude-code' }]),
      captureOutput: vi.fn(() => 'RUN real test process'),
      isSessionAlive: vi.fn(() => true),
    };
    const wd = new SessionWatchdog({
      stateDir: '/tmp/watchdog-real-cpu-integration',
      sessions: { tmuxPath: 'tmux' },
      monitoring: { watchdog: { enabled: true, stuckCommandSec: 0 } },
    } as any, sm as any, {} as any);

    // A real process burning real CPU: this is the contract the extension
    // rests on — `ps` must give a readable time column that advances.
    const burner = spawn(process.execPath, ['-e', 'const end = Date.now() + 20000; while (Date.now() < end) Math.sqrt(Math.random());'], {
      stdio: ['ignore', 'ignore', 'ignore'],
    });
    let closed = false;
    const joined = new Promise<void>(resolve => burner.once('close', () => { closed = true; resolve(); }));
    cleanups.push(async () => {
      if (!closed && burner.pid !== undefined) {
        try { process.kill(burner.pid, 'SIGKILL'); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
      }
      await joined;
      expect(closed, 'owned CPU-burner fixture must be reaped').toBe(true);
    });
    expect(burner.pid, 'fixture must have a pid').toBeDefined();

    const readRow = async () => {
      const rows: Array<{ pid: number; cpuMs?: number }> = await (wd as any).getChildProcesses(process.pid);
      return rows.find(r => r.pid === burner.pid);
    };
    let first = await readRow();
    const deadline = performance.now() + 5000;
    while (!first && performance.now() < deadline) { await delay(50); first = await readRow(); }
    expect(first, 'the fixture must appear in the real process table within 5s').toBeDefined();
    expect(first!.cpuMs, 'the real ps snapshot must carry a readable CPU column').toBeTypeOf('number');

    // Wait until the burner has accrued more than MIN_PROGRESS_CPU_DELTA_MS
    // (1s of CPU). A fixed 1.5s wait failed on a busy host: under CPU
    // contention a process at full tilt gets less than one core, so the
    // delta fell short. Polling keeps the real bound and only waits longer.
    let second = await readRow();
    const cpuDeadline = performance.now() + 10_000;
    while (performance.now() < cpuDeadline
      && !((second?.cpuMs ?? 0) - first!.cpuMs! > MIN_PROGRESS_CPU_DELTA_MS)) {
      await delay(250);
      second = await readRow();
    }
    expect(second?.cpuMs, 'a process at full tilt must show more CPU time on the next snapshot')
      .toBeGreaterThan(first!.cpuMs!);

    // And the tracker turns those two real readings into a progress verdict,
    // at the real CPU-delta bound — not a loosened one.
    const tracker = new TestRunnerProgressTracker({ minGapMs: 1 });
    expect(tracker.observe(burner.pid!, first!.cpuMs, 1_000)).toBe('baseline');
    expect(tracker.observe(burner.pid!, second!.cpuMs, 2_000)).toBe('progressed');
  }, 20_000);
});
