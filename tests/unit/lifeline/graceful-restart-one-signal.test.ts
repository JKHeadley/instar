/**
 * A graceful restart sends the server one signal (Ctrl-C) and leaves it the usual three seconds.
 * A second signal cuts the server's orderly shutdown short, and the server is one of the processes
 * the cleanup lists. Only a server that is still there after those three seconds gets it. All processes here are simulated; none is started or signalled.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Process = { started: string; ignoresTerm?: boolean };
const PANE = 900_001, SERVER = 900_002, TUNNEL = 900_003;
const world = vi.hoisted(() => ({ alive: new Map<number, Process>(), events: [] as string[], onInterrupt: () => {} }));

vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  execFileSync: (_tmux: string, args: string[]) => {
    if (args[0] === 'list-panes') return `${PANE}\n`;
    world.events.push(args[0]!);
    if (args[0] === 'send-keys') world.onInterrupt();
    if (args[0] === 'kill-session') { world.alive.delete(PANE); world.alive.delete(SERVER); }
    return '';
  },
  spawnSync: (_shell: string, [, command]: string[]) => {
    if (!command?.includes('-p ') && !command?.startsWith('pgrep')) return { stdout: '' };
    if (command.startsWith('pgrep')) return { stdout: [...world.alive.keys()].join('\n') };
    const asked = command.split('-p ')[1]!.split(',').map(Number);
    return { stdout: asked.filter((pid) => world.alive.has(pid)).map((pid) => `${pid} ${world.alive.get(pid)!.started}    `).join('\n') };
  },
}));
const { ServerSupervisor } = await import('../../../src/lifeline/ServerSupervisor.js');

const EARLY = 'Mon Jan  5 09:00:00 2026', LATER = 'Mon Jan  5 09:00:04 2026';
let supervisor: any;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'log').mockImplementation(() => {});
   world.alive = new Map([[PANE, { started: EARLY }], [SERVER, { started: EARLY }], [TUNNEL, { started: EARLY }]]);
  world.onInterrupt = () => { world.alive.delete(PANE); world.alive.delete(SERVER); };
  vi.spyOn(process, 'kill').mockImplementation((pid, signal) => {
    const target = world.alive.get(pid);
    if (!target) throw new Error('ESRCH');
    if (signal === 0) return true;
    world.events.push(`${signal} ${pid}`);
    if (signal === 'SIGKILL' || !target.ignoresTerm) world.alive.delete(pid);
    if (!world.alive.has(SERVER)) world.alive.delete(PANE); // the shell of the session ends with the server
    return true;
  });
  supervisor = new ServerSupervisor({ projectDir: '/tmp/one-signal', projectName: 'one-signal', port: 59_997 });
  Object.assign(supervisor, {
    tmuxPath: 'tmux', captureCrashOutput: () => {}, startHealthChecks: () => {},
    isServerSessionAlive: () => world.alive.has(PANE),
    spawnServer: () => { world.events.push('spawn'); return true; },
  });
  world.events.length = 0; // looking for tmux while it was built does not count
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

async function restart(): Promise<string[]> {
  const done = supervisor.performGracefulRestart('update');
  await vi.advanceTimersByTimeAsync(9000);
  expect(await done).toBe(true);
  return world.events;
}

describe('a graceful restart', () => {
  it('sends the server Ctrl-C and nothing else, then ends what it left behind', async () => {
    expect(await restart()).toEqual(['send-keys', `SIGTERM ${TUNNEL}`, 'spawn']);
  });

  it('gives a slow server its three seconds, and then lets it leave by its own short way', async () => {
    world.onInterrupt = () => {};
    const done = supervisor.performGracefulRestart('update');
    await vi.advanceTimersByTimeAsync(2990);
    expect(world.events).toEqual(['send-keys']);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await done).toBe(true);
    expect(world.events).toEqual(['send-keys', `SIGTERM ${SERVER}`, `SIGTERM ${TUNNEL}`, 'spawn']);
  });

  it('ends the session of a server that does not listen to either signal', async () => {
    world.onInterrupt = () => {};
    world.alive.get(SERVER)!.ignoresTerm = true;
    expect(await restart()).toEqual(['send-keys', `SIGTERM ${SERVER}`, `SIGTERM ${TUNNEL}`, 'kill-session', 'spawn']);
  });

  it('a lifeline that lets go in the last second does not end the session', async () => {
    world.onInterrupt = () => {};
    world.alive.get(SERVER)!.ignoresTerm = true;
    const done = supervisor.performGracefulRestart('update');
    await vi.advanceTimersByTimeAsync(3500);
    supervisor.detach();
    await vi.advanceTimersByTimeAsync(9000);
    expect(await done).toBe(false);
    expect(world.events).toEqual(['send-keys', `SIGTERM ${SERVER}`, `SIGTERM ${TUNNEL}`]);
  });

  it('still forces a child that does not listen', async () => {
    world.alive.get(TUNNEL)!.ignoresTerm = true;
    expect(await restart()).toEqual(['send-keys', `SIGTERM ${TUNNEL}`, 'spawn', `SIGKILL ${TUNNEL}`]);
    expect(world.alive.size).toBe(0);
  });

  it('a number that belongs to a new process by then gets no signal', async () => {
    world.onInterrupt = () => { world.alive = new Map([[TUNNEL, { started: LATER }]]); };
    expect(await restart()).toEqual(['send-keys', 'spawn']);
    expect(world.alive.has(TUNNEL)).toBe(true);
  });

  it('a number that is given away between the two signals does not get the second one', async () => {
    const kill = vi.mocked(process.kill).getMockImplementation()!;
    vi.mocked(process.kill).mockImplementation((pid, signal) => {
      const result = kill(pid, signal);
      if (signal === 'SIGTERM' && pid === TUNNEL) world.alive.set(TUNNEL, { started: LATER });
      return result;
    });
    expect(await restart()).toEqual(['send-keys', `SIGTERM ${TUNNEL}`, 'spawn']);
  });

  it('a lifeline that lets go during the wait signals nothing more', async () => {
    const done = supervisor.performGracefulRestart('update');
    await vi.advanceTimersByTimeAsync(10);
    supervisor.detach();
    await vi.advanceTimersByTimeAsync(9000);
    expect(await done).toBe(false);
    expect(world.events).toEqual(['send-keys']);
  });
});

it('the forced cleanup of an unhealthy server still ends everything at once', () => {
  supervisor.cleanupChildProcesses();
  expect(world.events).toEqual([`SIGTERM ${SERVER}`, `SIGTERM ${TUNNEL}`]);
});
