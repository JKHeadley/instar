/**
 * A plain `tmux kill-server` on the shared server ends every session of every agent on the machine (it happened on
 * 26 December 2026). Real tmux on a private server that plays the shared one: refused there, and only there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { detectTmuxPath } from '../../src/core/Config.js';
import { ensureCleanTmuxServer } from '../../src/core/tmuxCleanServer.js';
import { startPrivateTmuxServer, type PrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const tmuxPath = detectTmuxPath();

describe.skipIf(!tmuxPath)('a stop command on the shared tmux server (real tmux)', () => {
  let server: PrivateTmuxServer;
  /** Always the private socket, never the machine's own server. */
  const tmux = (...args: string[]) => spawnSync(tmuxPath!, ['-S', server.socket, ...args], { encoding: 'utf-8', timeout: 20_000 });
  /** How every spawn calls it; the private server plays the shared one. */
  const ensure = () => ensureCleanTmuxServer(tmuxPath!, { timeoutMs: 20_000, isSharedSocket: (s) => s.endsWith(server.socket) });
  const sessions = () => tmux('list-sessions', '-F', '#{session_name}').stdout.trim();
  const takeOff = () => tmux('set-option', '-su', 'command-alias[90]');

  beforeEach(() => { server = startPrivateTmuxServer(tmuxPath!, 'tests/integration/tmux-shared-server-refuses-stop.test.ts'); });
  afterEach(() => { takeOff(); server.stop(); });

  it('is refused with an error code and a sentence that says what to do; the session lives, also at the end of a command list', () => {
    tmux('new-session', '-d', '-s', 'keep', 'sleep 120');
    ensure();
    for (const args of [['kill-server'], ['set-option', '-g', 'status', 'off', ';', 'kill-server']]) {
      const r = tmux(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('this tmux server holds every session on this machine');
      expect(r.stderr).toContain('tmux -L NAME kill-server');
      expect(r.stderr).toContain('tmux kill-session -t NAME');
      expect(sessions()).toBe('keep');
    }
    expect(tmux('kill-session', '-t', '=keep').status).toBe(0);
  });

  it('comes back by itself on a server started anew, and can be taken off by hand', async () => {
    ensure();
    expect(tmux('kill-server').status).toBe(1);
    takeOff();
    expect(tmux('kill-server').status).toBe(0);
    await vi.waitFor(() => expect(tmux('list-sessions').status).not.toBe(0), { timeout: 20_000 }); // the old one is gone
    ensure(); // starts a new one, as the next spawn does
    expect(tmux('kill-server').status).toBe(1);
  });

  it('leaves a private server stoppable, and somebody\'s own alias as it is', () => {
    ensureCleanTmuxServer(tmuxPath!, { timeoutMs: 20_000 });
    expect(tmux('show-options', '-sqv', 'command-alias[90]').stdout.trim()).toBe('');
    tmux('set-option', '-s', 'command-alias[90]', 'mine=list-keys');
    ensure();
    expect(tmux('show-options', '-sqv', 'command-alias[90]').stdout.trim()).toBe('mine=list-keys');
  });
});
