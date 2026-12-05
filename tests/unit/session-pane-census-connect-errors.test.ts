/**
 * listAllPaneCwds feeds the topic-worktree reclaimer: an empty list lets it release a lock, null makes
 * it keep every lock. Only a provably absent tmux server may read as "no panes"; any other connect
 * error is unknown (second-pass review of #3452, 2026-11-27).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ impl: null as null | (() => string) }));
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, execFileSync: vi.fn((...args: unknown[]) => (h.impl ? h.impl() : (real.execFileSync as any)(...args))) };
});

import { SessionManager } from '../../src/core/SessionManager.js';

const census = () => (SessionManager.prototype as any).listAllPaneCwds.call({ config: { tmuxPath: 'tmux' } }) as string[] | null;
const fail = (stderr: string) => () => { const e = new Error(`Command failed: tmux list-panes\n${stderr}`); throw e; };

describe('pane census: connect errors', () => {
  beforeEach(() => { h.impl = null; });

  it('reads live pane directories', () => {
    h.impl = () => '/a\n/b\n\n';
    expect(census()).toEqual(['/a', '/b']);
  });

  it('"no server running" means no panes', () => {
    h.impl = fail('no server running on /private/tmp/tmux-501/default');
    expect(census()).toEqual([]);
  });

  it('a missing socket means no panes', () => {
    h.impl = fail('error connecting to /private/tmp/tmux-501/default (No such file or directory)');
    expect(census()).toEqual([]);
  });

  it('permission denied on the socket is unknown, not empty', () => {
    h.impl = fail('error connecting to /private/tmp/tmux-501/default (Permission denied)');
    expect(census()).toBeNull();
  });

  it('a refused connection is unknown, not empty', () => {
    h.impl = fail('error connecting to /private/tmp/tmux-501/default (Connection refused)');
    expect(census()).toBeNull();
  });

  it('any other failure is unknown', () => {
    h.impl = fail('some other tmux failure');
    expect(census()).toBeNull();
  });
});
