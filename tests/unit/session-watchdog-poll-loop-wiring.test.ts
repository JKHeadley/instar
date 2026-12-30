/**
 * Wiring for the poll-loop protection (2026-11-27): the watchdog itself must record a timed sleep it
 * sees below a long-lived shell and use that evidence on a later poll, when the loop is mid-check and
 * no sleep is visible. The pure classifier rule is covered in session-watchdog-timed-sleep-and-notice.
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionWatchdog, POLL_LOOP_SLEEP_RECENT_MS, isSleepingPythonCommand } from '../../src/monitoring/SessionWatchdog.js';

const config = () => ({
  stateDir: '/tmp/test-watchdog-poll-loop',
  sessions: { tmuxPath: 'tmux' },
  monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, pollIntervalMs: 30_000 } },
}) as any;

const sessionManager = () => ({
  listRunningSessions: vi.fn().mockReturnValue([]),
  captureOutput: vi.fn().mockReturnValue(''),
  sendKey: vi.fn().mockReturnValue(true),
  isSessionAlive: vi.fn().mockReturnValue(true),
}) as any;

const SHELL = { pid: 5001, parentPid: 12345, command: '/bin/zsh /private/tmp/scratchpad/watch-07a05cb5.sh' };

afterEach(() => { vi.useRealTimers(); });

describe('SessionWatchdog poll-loop wiring', () => {
  it('a quiet watch loop is left alone while sleeping and mid-check, and judged once it stops sleeping', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T08:00:00Z'));
    const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
    wd.getClaudePid = vi.fn().mockReturnValue(12345);
    wd.isProcessAlive = vi.fn().mockReturnValue(true);
    const judge = vi.fn().mockResolvedValue({ verdict: 'undecided', by: 'none' });
    wd.judgeCommand = judge;

    // Poll 1: the loop is 400 s old and its 15 s sleep is running below it.
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 400_000 },
      { pid: 5002, parentPid: 5001, command: 'sleep 15', elapsedMs: 3_000 },
    ]);
    await wd.checkSession('echo-subscription-management');
    expect(judge).not.toHaveBeenCalled();

    // Poll 2, 30 s later: caught mid-check (curl, no sleep visible). The recent sleep still protects it.
    vi.setSystemTime(new Date('2026-11-27T08:00:30Z'));
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 430_000 },
      { pid: 5003, parentPid: 5001, command: 'curl -s -m 30 http://localhost:4042/x', elapsedMs: 1_000 },
    ]);
    await wd.checkSession('echo-subscription-management');
    expect(judge).not.toHaveBeenCalled();

    // Poll 3: no sleep seen for longer than the window (the loop hung inside its check): judged as before.
    vi.setSystemTime(new Date(Date.parse('2026-11-27T08:00:00Z') + POLL_LOOP_SLEEP_RECENT_MS + 1_000));
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 400_000 + POLL_LOOP_SLEEP_RECENT_MS + 1_000 },
      { pid: 5003, parentPid: 5001, command: 'curl -s -m 30 http://localhost:4042/x', elapsedMs: 290_000 },
    ]);
    await wd.checkSession('echo-subscription-management');
    expect(judge).toHaveBeenCalledTimes(1);
    expect(judge.mock.calls[0][0]).toBe(SHELL.command);
    wd.stop?.();
  });

  it('a protected loop does not hide an unrelated stuck command in the same session', async () => {
    // Second-pass review of #4008: the loop must be skipped in selection, not end the poll.
    const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
    wd.getClaudePid = vi.fn().mockReturnValue(12345);
    wd.isProcessAlive = vi.fn().mockReturnValue(true);
    const judge = vi.fn().mockResolvedValue({ verdict: 'undecided', by: 'none' });
    wd.judgeCommand = judge;
    const STUCK = { pid: 6001, parentPid: 12345, command: 'node scripts/build-everything.mjs', elapsedMs: 300_000 };
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 900_000 },                                  // older, listed first, sleeping
      { pid: 5002, parentPid: 5001, command: 'sleep 15', elapsedMs: 3_000 },
      STUCK,                                                            // younger, genuinely stuck
    ]);
    await wd.checkSession('echo-subscription-management');
    expect(judge).toHaveBeenCalledTimes(1);
    expect(judge.mock.calls[0][0]).toBe(STUCK.command);
    wd.stop?.();
  });

  it("Claude Code's own git file watcher is never judged; the same text elsewhere and a stuck command beside it are", async () => {
    const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
    wd.getClaudePid = vi.fn().mockReturnValue(12345);
    wd.isProcessAlive = vi.fn().mockReturnValue(true);
    const judge = vi.fn().mockResolvedValue({ verdict: 'legitimate', by: 'judge' });
    wd.judgeCommand = judge;
    const WRAPPER = '/bin/sh -c exec 3<&0; "$@" & watcher=$!; (read -r _ <&3; kill 0) & stopper=$!; wait $watcher; kill $stopper sh git';
    const GIT = '/opt/homebrew/bin/git -c protocol.ext.allow=never fsmonitor--daemon run';
    // A new copy with new process numbers every ten minutes, each long past the three-minute threshold.
    for (const pid of [7001, 7101, 7201]) {
      wd.getChildProcesses = vi.fn().mockResolvedValue([
        { pid, parentPid: 12345, command: WRAPPER, elapsedMs: 40_000_000 },
        { pid: pid + 1, parentPid: pid, command: GIT, elapsedMs: 40_000_000 },
        { pid: pid + 2, parentPid: pid, command: WRAPPER, elapsedMs: 40_000_000 },
      ]);
      for (let poll = 0; poll < 3; poll += 1) await wd.checkSession('echo-subscription-management');
    }
    expect(judge).not.toHaveBeenCalled();

    const STUCK = { pid: 8001, parentPid: 12345, command: 'node scripts/build-everything.mjs', elapsedMs: 300_000 };
    const ELSEWHERE = { pid: 8003, parentPid: 8002, command: WRAPPER, elapsedMs: 300_000 };
    // A direct child that only contains the helper's text is not the helper.
    const MENTIONS = { pid: 8004, parentPid: 12345, command: `grep -rn ${WRAPPER} /repo`, elapsedMs: 700_000 };
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ pid: 7001, parentPid: 12345, command: WRAPPER, elapsedMs: 40_000_000 }, STUCK, ELSEWHERE, MENTIONS]);
    for (let poll = 0; poll < 3; poll += 1) await wd.checkSession('echo-subscription-management');
    expect(judge.mock.calls.map((call: unknown[]) => call[0])).toEqual([STUCK.command, ELSEWHERE.command, MENTIONS.command]);
    wd.stop?.();
  });

  it('a check hung inside a sleeping loop is still judged on its own', async () => {
    const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
    wd.getClaudePid = vi.fn().mockReturnValue(12345);
    wd.isProcessAlive = vi.fn().mockReturnValue(true);
    const judge = vi.fn().mockResolvedValue({ verdict: 'undecided', by: 'none' });
    wd.judgeCommand = judge;
    const HUNG = { pid: 5009, parentPid: 5001, command: 'curl -s http://unreachable.example/x', elapsedMs: 400_000 };
    // The loop saw a sleep a minute ago (recent evidence) and is now inside a hung check.
    wd.timedSleepSeenAt.set(SHELL.pid, Date.now() - 60_000);
    wd.getChildProcesses = vi.fn().mockResolvedValue([{ ...SHELL, elapsedMs: 900_000 }, HUNG]);
    await wd.checkSession('s');
    expect(judge).toHaveBeenCalledTimes(1);
    expect(judge.mock.calls[0][0]).toBe(HUNG.command);
    wd.stop?.();
  });

  it('protects Claude helpers but still interrupts stuck shells and descendants', async () => {
    vi.useFakeTimers();
    const child = (command: string, pid = 5001, parentPid = 12345) => ({ command, pid, parentPid, elapsedMs: 900_000 });
    const interrupted = async (children: object[], framework = 'claude-code') => {
      const manager = sessionManager();
      manager.listRunningSessions.mockReturnValue([{ tmuxSession: 's', framework }]);
      const wd = new SessionWatchdog(config(), manager, {} as any) as any;
      wd.getClaudePid = vi.fn().mockReturnValue(12345);
      wd.getChildProcesses = vi.fn().mockResolvedValue(children);
      wd.judgeCommand = vi.fn().mockResolvedValue({ verdict: 'stuck', by: 'judge' });
      wd.signalIfIdentityMatches = vi.fn().mockResolvedValue(true);
      wd.recordIntervention = vi.fn();
      try {
        await wd.checkSession('s');
        if (!wd.signalIfIdentityMatches.mock.calls.length) {
          vi.advanceTimersByTime(600_000);
          await wd.checkSession('s');
        }
        return wd.signalIfIdentityMatches.mock.calls.map((call: any[]) => call[0].pid);
      } finally { wd.stop(); }
    };
    const mail = '/usr/bin/python3 -I /home/user/.local/lib/aria-outlook/info_mcp.py';
    const swift = '/Library/Developer/CommandLineTools/usr/bin/sourcekit-lsp';
    const helpers = [mail, swift, 'npm exec @modelcontextprotocol/server-pdf --stdio',
      'node /opt/calendar-mcp.js', 'node /opt/notes_mcp.mjs', 'npx -y @modelcontextprotocol/server-filesystem',
      'custom-lsp', 'typescript-language-server --stdio', '/opt/example-langserver'];
    expect(await interrupted(helpers.map((command, i) => child(command, 5100 + i)))).toEqual([]);
    const desktop = 'npm exec @wonderwhy-er/desktop-commander@latest';
    const chain = [child(desktop),
      child('sh -c desktop-commander', 5002, 5001),
      child('node /opt/.bin/desktop-commander', 5003, 5002)];
    expect(await interrupted(chain)).toEqual([]);
    expect(await interrupted([...chain, child('make all', 5004, 5003)])).toEqual([5004]);
    expect(await interrupted([chain[0], child('node /opt/.bin/desktop-commander-other', 5002, 5001)])).toEqual([5002]);
    expect(await interrupted([child(desktop)], 'codex-cli')).toEqual([5001]);
    expect(await interrupted([child(desktop, 5002, 5001)])).toEqual([5002]);
    expect(await interrupted([child(desktop), child('make all', 5002, 5001)])).toEqual([5002]);
    for (const command of ['sh -c ' + desktop, desktop + '-other', desktop + ' run']) {
      expect(await interrupted([child(command)]), command).toEqual([5001]);
    }
    const pdf = [child('npm exec @modelcontextprotocol/server-pdf --stdio'),
      child('sh -c mcp-server-pdf --stdio', 5002, 5001),
      child('node /opt/.bin/mcp-server-pdf --stdio', 5003, 5002)];
    expect(await interrupted(pdf)).toEqual([]);
    expect(await interrupted([...pdf, child('make all', 5004, 5003)])).toEqual([5004]);
    expect(await interrupted([child('npm exec @playwright/mcp'),
      child('sh -c playwright-mcp', 5002, 5001), child('node /opt/.bin/playwright-mcp', 5003, 5002)])).toEqual([]);
    expect(await interrupted([child(mail), pdf[1]])).toEqual([5002]);
    expect(await interrupted([pdf[0], child('node worker.js mcp-server-pdf', 5002, 5001)])).toEqual([5002]);
    for (const command of ['/bin/bash -c python3 /tmp/mail_mcp.py',
      '/bin/zsh -c npm exec @modelcontextprotocol/server-pdf --stdio', 'python3 run_mcp_tests.py',
      'node worker.js /tmp/mail_mcp.js', 'python3 -c info_mcp.py', 'make all']) {
      expect(await interrupted([child(command)]), command).toEqual([5001]);
    }
    for (const command of [mail, 'node /opt/calendar_mcp.js', 'sh -c mcp-server-pdf --stdio']) {
      const shell = { ...child('/bin/sh -c wait'), elapsedMs: 1 };
      expect(await interrupted([shell, child(command, 5002, shell.pid)])).toEqual([5002]);
    }
    expect(await interrupted([child(mail), child('make all', 5002, 5001)])).toEqual([5002]);
    expect(await interrupted([child(mail)], 'codex-cli')).toEqual([5001]);
  });

  it('a Python wait is left alone for two hours and does not hide a stuck sibling', async () => {
    vi.useFakeTimers();
    // 19 to 23 Dec 2026: at least 11 waiting Python scripts were interrupted as stuck.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-py-'));
    try {
      fs.writeFileSync(path.join(dir, 'wait.py'), 'import time\nwhile not done():\n    time.sleep(5)\n');
      fs.writeFileSync(path.join(dir, 'work.py'), 'print(open("x").read())\n');
      expect(isSleepingPythonCommand('/opt/x/Python -I wait.py 07:16', dir)).toBe(true);
      expect(isSleepingPythonCommand('/bin/zsh -c python3 -c "import time;time.sleep(900)"', dir)).toBe(true);
      expect(isSleepingPythonCommand('/opt/x/Python work.py', dir)).toBe(false);
      expect(isSleepingPythonCommand('/opt/x/Python gone.py', dir)).toBe(false);
      expect(isSleepingPythonCommand('/opt/x/Python -', dir)).toBe(false);
      expect(isSleepingPythonCommand('node wait.py', dir)).toBe(false);

      const WAIT = { pid: 7001, parentPid: 12345, command: '/opt/x/Python -I wait.py', elapsedMs: 900_000 };
      const HUNG = { pid: 7002, parentPid: 12345, command: '/opt/x/Python work.py', elapsedMs: 300_000 };
      const interrupted = async (children: object[]) => {
        const wd = new SessionWatchdog({ ...config(), projectDir: dir }, sessionManager(), {} as any) as any;
        wd.getClaudePid = vi.fn().mockReturnValue(12345);
        wd.isProcessAlive = vi.fn().mockReturnValue(true);
        wd.judgeCommand = vi.fn().mockResolvedValue({ verdict: 'stuck', by: 'judge' });
        wd.signalIfIdentityMatches = vi.fn().mockResolvedValue(true);
        wd.recordIntervention = vi.fn();
        wd.getChildProcesses = vi.fn().mockResolvedValue(children);
        await wd.checkSession('s');
        if (!wd.signalIfIdentityMatches.mock.calls.length) {
          vi.advanceTimersByTime(600_000);
          await wd.checkSession('s');
        }
        wd.stop?.();
        return wd.signalIfIdentityMatches.mock.calls.map((call: any[]) => call[0].pid);
      };
      expect(await interrupted([WAIT])).toEqual([]);
      // Without sleep in it, a hung script is still ended, also behind a waiting one.
      expect(await interrupted([WAIT, HUNG])).toEqual([HUNG.pid]);
      // A script that names sleep but hangs elsewhere is ended once it is two hours old.
      expect(await interrupted([{ ...WAIT, elapsedMs: 2 * 60 * 60_000 + 1 }])).toEqual([WAIT.pid]);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-watchdog-poll-loop-wiring.test.ts' });
    }
  });

  it('forgets a loop once its process exits', async () => {
    const wd = new SessionWatchdog(config(), sessionManager(), {} as any) as any;
    wd.getClaudePid = vi.fn().mockReturnValue(12345);
    wd.judgeCommand = vi.fn().mockResolvedValue({ verdict: 'undecided', by: 'none' });
    wd.getChildProcesses = vi.fn().mockResolvedValue([
      { ...SHELL, elapsedMs: 400_000 },
      { pid: 5002, parentPid: 5001, command: 'sleep 15', elapsedMs: 3_000 },
    ]);
    wd.isProcessAlive = vi.fn().mockReturnValue(true);
    await wd.checkSession('s');
    expect(wd.timedSleepSeenAt.has(SHELL.pid)).toBe(true);
    wd.isProcessAlive = vi.fn().mockReturnValue(false);
    wd.getChildProcesses = vi.fn().mockResolvedValue([]);
    await wd.checkSession('s');
    expect(wd.timedSleepSeenAt.has(SHELL.pid)).toBe(false);
    wd.stop?.();
  });
});
