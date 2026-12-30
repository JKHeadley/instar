/**
 * One watchdog poll reads the process and pane tables once for all sessions.
 *
 * Before, every session cost three shells per poll (pane, pane command, whole process table) and in
 * most polls the same three again in the compaction check: 72 to 144 program starts every 30 seconds
 * for 24 sessions, each one work for the server's main thread.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const shells: string[] = [];
let table = '';
const panes = (n: number) => Array.from({ length: n }, (_, i) => `1 ${100 + i} s-${i}`).join('\n');
const N = 12;

vi.mock('node:child_process', async (load) => ({
  ...(await load<typeof import('node:child_process')>()),
  execFile: (_file: string, args: string[], _opts: unknown, done: (e: null, r: { stdout: string }) => void) => {
    const cmd = args[1];
    shells.push(cmd);
    let stdout = '';
    if (cmd.includes('list-panes -a')) stdout = `0 999 s-1\n${panes(N)}\n1 555 s-1 other`;
    else if (cmd.includes('list-panes -t')) stdout = String(100 + Number(/s-(\d+)/.exec(cmd)![1]));
    else if (cmd.includes('-axo pid=,comm=')) stdout = Array.from({ length: N }, (_, i) => `  ${100 + i} /opt/bin/claude`).join('\n');
    else if (cmd.startsWith('ps -p 203 -o ppid=')) stdout = cmd.includes('lstart=')
      ? '103 Mon Dec  7 12:00:00 2026 node work-3.mjs' : '103 node work-3.mjs';
    else if (cmd.includes('-o comm=')) stdout = '/opt/bin/claude';
    else if (cmd.includes('-axo pid=,ppid=')) stdout = cmd.includes('lstart=') ? table.replace(/0:00.10 /g, '0:00.10 Mon Dec  7 12:00:00 2026 ') : table;
    setImmediate(() => done(null, { stdout }));
  },
}));

// The watchdog loads its list of framework programs with a lazy require of the built file, which does
// not exist when the source runs under the test runner: hand it the same module from the source.
const loaded = vi.hoisted(() => ({ signals: null as unknown }));
vi.mock('node:module', async (load) => {
  const real = await load<typeof import('node:module')>();
  return {
    ...real,
    createRequire: (from: string | URL) => new Proxy(real.createRequire(from), {
      apply: (target, self, args) => (args[0] === './frameworkProcessSignals.js' ? loaded.signals : Reflect.apply(target, self, args)),
    }),
  };
});

const { SessionWatchdog } = await import('../../src/monitoring/SessionWatchdog.js');
loaded.signals = await import('../../src/monitoring/frameworkProcessSignals.js');

describe('SessionWatchdog: one reading per poll', () => {
  let wd: any;
  const poll = async () => { shells.length = 0; await wd.poll(); return [...shells]; };

  beforeEach(() => {
    table = Array.from({ length: N }, (_, i) => `${200 + i} ${100 + i} 00:05 0:00.10 node work-${i}.mjs`).join('\n');
    wd = new SessionWatchdog(
      { stateDir: '/tmp/test-watchdog-shared-poll', sessions: { tmuxPath: 'tmux' }, monitoring: { watchdog: { enabled: true, stuckCommandSec: 180 } } } as any,
      {
        listRunningSessions: () => Array.from({ length: N }, (_, i) => ({ id: `id-${i}`, tmuxSession: `s-${i}`, startedAt: '2026-12-24T00:00:00Z', framework: 'claude-code' })),
        captureOutput: () => null, sendKey: () => true, isSessionAlive: () => true,
      } as any,
      {} as any,
    );
  });
  afterEach(() => wd.stop());

  it('starts three programs for twelve sessions, and three again in the next poll', async () => {
    expect(await poll()).toHaveLength(3);
    expect(await poll()).toHaveLength(3); // a new poll reads again, so progress is judged on new numbers
  });

  it('still gives every session its own children', async () => {
    const seen = new Map<number, string[]>();
    const real = wd.getChildProcesses.bind(wd);
    wd.getChildProcesses = async (pid: number, ...rest: unknown[]) => {
      const rows = await real(pid, ...rest);
      seen.set(pid, rows.map((r: { command: string }) => r.command));
      return rows;
    };
    await poll();
    expect([...seen]).toEqual(Array.from({ length: N }, (_, i) => [100 + i, [`node work-${i}.mjs`]]));
  });

  it('checks the original start again before signalling a reused pid with identical arguments', async () => {
    const [child] = await wd.getChildProcesses(103);
    expect(await wd.processIdentityMatches(child)).toBe(true);
    expect(await wd.processIdentityMatches({ ...child, started: 'Mon Dec  7 11:59:59 2026' })).toBe(false);
  });

  it('reads the tables again before an intervention', async () => {
    await poll();
    table = '';
    shells.length = 0;
    await wd.liveTransportWait('s-3', { pid: 203, command: 'node work-3.mjs' });
    expect(shells.map((c) => c.split(' ').slice(0, 3).join(' '))).toEqual(['tmux list-panes -t', 'ps -p 103', expect.stringMatching(/^ps -axo pid=,ppid=,etime=,time=,(?:lstart=,)?command=$/)]);
  });

  it('asks again before it calls a compacted session idle', async () => {
    table = '1 0 00:05 0:00.10 launchd'; // the poll keeps a table without any command
    await poll();
    wd.sessionManager.captureOutput = () => 'Conversation compacted\n❯ ';
    const idle: string[] = [];
    wd.on('compaction-idle', (s: string) => idle.push(s));
    table = '203 103 00:01 0:00.10 node work-3.mjs'; // s-3 has started one since
    await wd.checkCompactionIdle('s-3');
    await wd.checkCompactionIdle('s-4');
    expect(idle).toEqual(['s-4']);
  });

  it('reads again when the poll takes longer than five seconds', async () => {
    const now = vi.spyOn(Date, 'now');
    let t = 1_800_000_000_000;
    now.mockImplementation(() => (t += 1_000));
    try { expect((await poll()).length).toBeGreaterThan(3); } finally { now.mockRestore(); }
  });
});
