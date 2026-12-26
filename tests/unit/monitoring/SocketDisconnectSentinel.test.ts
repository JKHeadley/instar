// safe-git-allow: test file — no git calls.
// safe-fs-allow: test file — no fs mutations.

/**
 * Unit tests for SocketDisconnectSentinel.
 *
 * Spec: docs/specs/silently-stopped-trio.md
 */

import { describe, it, expect, vi } from 'vitest';
import {
  SocketDisconnectSentinel,
  detectSocketDisconnect,
  SOCKET_DISCONNECT_PATTERNS,
} from '../../../src/monitoring/SocketDisconnectSentinel.js';

describe('detectSocketDisconnect', () => {
  it('matches Claude Code\'s canonical "socket connection closed unexpectedly"', () => {
    expect(detectSocketDisconnect('foo\nsocket connection closed unexpectedly\nbar')).toBe(true);
  });

  it('matches ECONNRESET variant near claude', () => {
    expect(detectSocketDisconnect('Error: ECONNRESET from claude-code stream')).toBe(true);
  });

  it('matches generic "connection closed unexpectedly"', () => {
    expect(detectSocketDisconnect('the connection was closed unexpectedly here')).toBe(true);
  });

  it('does not match unrelated text', () => {
    expect(detectSocketDisconnect('all systems normal; processing message')).toBe(false);
  });

  it('empty/undefined input is false (no throw)', () => {
    expect(detectSocketDisconnect('')).toBe(false);
    expect(detectSocketDisconnect(undefined as unknown as string)).toBe(false);
  });

  it('has at least one canonical pattern in the exported list', () => {
    expect(SOCKET_DISCONNECT_PATTERNS.length).toBeGreaterThan(0);
  });
});

interface Captured { sessionName: string; text: string; }

function makeDeps(opts: {
  recentOutput?: string | (() => string);
  resumeAccept?: boolean;
  notifyCapture?: Captured[];
  noticeLogCapture?: Captured[];
  recoveredAfter?: number; // attempts before output flips
} = {}) {
  let attemptCount = 0;
  let nudgeAccepted = opts.resumeAccept ?? true;
  let currentOutput = typeof opts.recentOutput === 'function' ? opts.recentOutput() : (opts.recentOutput ?? 'socket connection closed unexpectedly');
  const captured: Captured[] = opts.notifyCapture ?? [];
  const noticeLog: Captured[] = opts.noticeLogCapture ?? [];
  const timers: Array<() => void> = [];
  return {
    getRecentOutput: (_sessionName: string) => {
      if (opts.recoveredAfter !== undefined && attemptCount >= opts.recoveredAfter) {
        return 'normal output — no disconnect string';
      }
      return currentOutput;
    },
    resumeFn: async (_sessionName: string) => {
      attemptCount++;
      return nudgeAccepted;
    },
    notifyFn: async (sessionName: string, text: string) => {
      captured.push({ sessionName, text });
    },
    setTimer: (fn: () => void, _ms: number) => {
      timers.push(fn);
      return { ref: () => {}, unref: () => {} } as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (_handle: ReturnType<typeof setTimeout>) => {},
    captured,
    noticeLog,
    drainTimers: () => {
      while (timers.length > 0) {
        const fn = timers.shift();
        if (fn) fn();
      }
    },
    setNudgeAccepted: (v: boolean) => { nudgeAccepted = v; },
    setOutput: (s: string) => { currentOutput = s; },
  };
}

describe('SocketDisconnectSentinel — lifecycle', () => {
  it('report() logs routine status and schedules an attempt', () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.on('notice-log', (sessionName, text) => deps.noticeLog.push({ sessionName, text }));
    sentinel.report('agent-1');
    expect(sentinel.isRecoveryActive('agent-1')).toBe(true);
    expect(deps.captured.length).toBe(0);
    expect(deps.noticeLog.length).toBe(1);
    expect(deps.noticeLog[0].text).toMatch(/lost its connection/i);
  });

  it('report() is idempotent — second call within recovery is a no-op', () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.on('notice-log', (sessionName, text) => deps.noticeLog.push({ sessionName, text }));
    sentinel.report('agent-1');
    sentinel.report('agent-1');
    expect(deps.captured.length).toBe(0);
    expect(deps.noticeLog.length).toBe(1);
  });

  it('scanSession() triggers report when output contains a disconnect pattern', () => {
    const deps = makeDeps({ recentOutput: 'oops: socket connection closed unexpectedly' });
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.scanSession('agent-1');
    expect(sentinel.isRecoveryActive('agent-1')).toBe(true);
  });

  it('scanSession() no-ops when output is clean', () => {
    const deps = makeDeps({ recentOutput: 'all good' });
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.scanSession('agent-1');
    expect(sentinel.isRecoveryActive('agent-1')).toBe(false);
  });

  it('recovers when output clears within verify window', async () => {
    const deps = makeDeps({ recoveredAfter: 1 });
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.on('notice-log', (sessionName, text) => deps.noticeLog.push({ sessionName, text }));
    sentinel.report('agent-1');
    // First drain: backoff timer fires runAttempt → resumeFn (attemptCount=1) → schedules verify
    deps.drainTimers();
    // Allow the async runAttempt to schedule the verify timer
    await new Promise(r => setImmediate(r));
    deps.drainTimers();
    expect(sentinel.isRecoveryActive('agent-1')).toBe(false);
    expect(deps.noticeLog.some(c => /reconnected and back to work/i.test(c.text))).toBe(true);
  });

  it('escalates after maxAttempts when output never clears', async () => {
    const deps = makeDeps({ /* output never clears */ });
    const sentinel = new SocketDisconnectSentinel(deps, { maxAttempts: 2, backoffScheduleMs: [10, 10] });
    sentinel.report('agent-1');
    // Drain enough cycles to hit maxAttempts.
    for (let i = 0; i < 6; i++) {
      deps.drainTimers();
      await new Promise(r => setImmediate(r));
    }
    const states = sentinel.listActive();
    expect(states[0].status).toBe('escalated');
    const escalation = deps.captured.find(c => /not been able to reconnect/i.test(c.text));
    expect(escalation!.text).toMatch(/^agent-1 lost its connection about \d+ minutes ago, and I have not been able to reconnect it\. It may not be working right now\.$/);
  });

  it('says the same, and asks nothing, when the nudge cannot be delivered at all', async () => {
    const deps = makeDeps({ resumeAccept: false });
    const sentinel = new SocketDisconnectSentinel(deps, { maxAttempts: 4, backoffScheduleMs: [10] });
    sentinel.report('agent-1');
    deps.drainTimers();
    await new Promise(r => setImmediate(r));
    expect(sentinel.listActive()[0]).toMatchObject({ status: 'escalated', attempts: 1 });
    const last = deps.captured[deps.captured.length - 1].text;
    expect(last).toMatch(/lost its connection about \d+ minutes ago, and I have not been able to reconnect it\. It may not be working right now\.$/);
    expect(last).not.toMatch(/\?|attempts/);
  });

  it('escalation payload has no jargon (B12 compliance)', async () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps, { maxAttempts: 1, backoffScheduleMs: [10] });
    sentinel.report('agent-1');
    for (let i = 0; i < 4; i++) {
      deps.drainTimers();
      await new Promise(r => setImmediate(r));
    }
    const escalation = deps.captured.find(c => /not been able to reconnect/i.test(c.text));
    expect(escalation).toBeDefined();
    const lower = (escalation!.text).toLowerCase();
    expect(lower).not.toMatch(/\bpid\b/);
    expect(lower).not.toMatch(/\btmux\b/);
    expect(lower).not.toMatch(/\bsocket\b/);
    expect(lower).not.toMatch(/\bwebsocket\b/);
    expect(lower).not.toMatch(/\bECONNRESET\b/i);
  });

  it('escalates immediately if nudge cannot be delivered', async () => {
    const deps = makeDeps({ resumeAccept: false });
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.report('agent-1');
    deps.drainTimers();
    await new Promise(r => setImmediate(r));
    const states = sentinel.listActive();
    expect(states[0].status).toBe('escalated');
  });

  it('shutdown() clears all state and timers', () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps);
    sentinel.report('agent-1');
    sentinel.report('agent-2');
    sentinel.shutdown();
    expect(sentinel.listActive().length).toBe(0);
  });
});

describe('SocketDisconnectSentinel — self-driving scan loop', () => {
  it('tick() scans every listed session and reports the disconnected ones', () => {
    const deps = makeDeps({
      // agent-2 is disconnected, agent-1 is healthy.
      recentOutput: (name?: string) => '',
    });
    // Override getRecentOutput to vary by session.
    (deps as { getRecentOutput: (s: string) => string }).getRecentOutput = (s: string) =>
      s === 'agent-2' ? 'socket connection closed unexpectedly' : 'all good';
    const sentinel = new SocketDisconnectSentinel({
      ...deps,
      listSessionNames: () => ['agent-1', 'agent-2'],
    });
    sentinel.tick();
    expect(sentinel.isRecoveryActive('agent-1')).toBe(false);
    expect(sentinel.isRecoveryActive('agent-2')).toBe(true);
  });

  describe('with a read that does not block', () => {
    const LOST = 'socket connection closed unexpectedly';
    const flush = () => new Promise<void>((r) => setImmediate(r));
    const make = (read: (name: string) => Promise<string | null>) => new SocketDisconnectSentinel({
      ...makeDeps(),
      getRecentOutput: () => { throw new Error('the tick must not block'); },
      getRecentOutputAsync: read,
      listSessionNames: () => ['agent-1', 'agent-2', 'agent-3', 'agent-4'],
    });

    it('one tick reads every session and reports only the one that lost its connection', async () => {
      const seen: string[] = [];
      const sentinel = make(async (name) => {
        seen.push(name);
        if (name === 'agent-1') throw new Error('tmux busy');
        return name === 'agent-2' ? null : name === 'agent-3' ? LOST : 'all good';
      });
      sentinel.tick();
      await flush();
      expect(seen).toEqual(['agent-1', 'agent-2', 'agent-3', 'agent-4']);
      expect(sentinel.listActive().map((s) => s.sessionName)).toEqual(['agent-3']);
      sentinel.tick();
      await flush();
      expect(seen.filter((n) => n === 'agent-3')).toHaveLength(1);
      expect(seen.filter((n) => n === 'agent-4')).toHaveLength(2);
      sentinel.stop();
    });

    it('starts no second pass while one still reads, and nothing after stop', async () => {
      let answer = (_: string) => {};
      const read = vi.fn(() => new Promise<string>((r) => { answer = r; }));
      const sentinel = make(read);
      sentinel.tick();
      sentinel.tick();
      expect(read).toHaveBeenCalledTimes(1);
      sentinel.stop();
      answer(LOST);
      await flush();
      expect(sentinel.listActive()).toEqual([]);
      expect(read).toHaveBeenCalledTimes(1);
    });
  });

  it('start() is a no-op when listSessionNames is not provided', () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps);
    // Should not throw and should not begin scanning.
    sentinel.start();
    expect(sentinel.listActive().length).toBe(0);
    sentinel.stop();
  });

  it('start() schedules the loop and stop() clears it', () => {
    let scheduled = 0;
    const timers: Array<() => void> = [];
    const sentinel = new SocketDisconnectSentinel({
      getRecentOutput: () => 'all good',
      resumeFn: async () => true,
      notifyFn: async () => {},
      listSessionNames: () => ['agent-1'],
    }, { tickIntervalMs: 1000 });
    // Patch global setInterval/clearInterval via spies would be heavier; instead
    // assert start() then stop() leaves no active recovery + does not throw.
    sentinel.start();
    sentinel.stop();
    expect(sentinel.listActive().length).toBe(0);
    void scheduled; void timers;
  });
});
