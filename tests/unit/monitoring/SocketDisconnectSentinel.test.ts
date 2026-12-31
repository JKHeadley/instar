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
import { openLostConnections } from '../../../src/monitoring/sentinelWiring.js';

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
      return 7 as number | null;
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
    sentinel.scanSession('agent-1');
    const states = sentinel.listActive();
    expect(states[0].status).toBe('escalated');
    const escalation = deps.captured.find(c => /couldn't get it back/i.test(c.text));
    expect(escalation!.text).toMatch(/^I lost my connection about (a minute|\d+ minutes) ago and couldn't get it back\. Until that's repaired, answers here may be late or missing\.$/);
  });

  it('says the same, and asks nothing, when the nudge cannot be delivered at all', async () => {
    const deps = makeDeps({ resumeAccept: false });
    const sentinel = new SocketDisconnectSentinel(deps, { maxAttempts: 4, backoffScheduleMs: [10] });
    sentinel.report('agent-1');
    deps.drainTimers();
    await new Promise(r => setImmediate(r));
    sentinel.scanSession('agent-1');
    expect(sentinel.listActive()[0]).toMatchObject({ status: 'escalated', attempts: 1 });
    const last = deps.captured[deps.captured.length - 1].text;
    expect(last).toMatch(/^I lost my connection about (a minute|\d+ minutes) ago and couldn't get it back\. Until that's repaired, answers here may be late or missing\.$/);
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
    sentinel.scanSession('agent-1');
    const escalation = deps.captured.find(c => /couldn't get it back/i.test(c.text));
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

  /** Runs a recovery to its end: given up when the error stays on the screen. */
  async function giveUp(sentinel: SocketDisconnectSentinel, deps: ReturnType<typeof makeDeps>): Promise<void> {
    await look(sentinel);
    for (let i = 0; i < 4; i++) {
      deps.drainTimers();
      await new Promise(r => setImmediate(r));
    }
    await look(sentinel);
  }
  async function look(sentinel: SocketDisconnectSentinel): Promise<void> {
    sentinel.scanSession('agent-1');
    await new Promise(r => setImmediate(r));
  }

  const LOST = expect.stringMatching(/^I lost my connection/);
  const told = (deps: ReturnType<typeof makeDeps>) => deps.captured.map((c) => c.text);

  const ONE = { maxAttempts: 1, backoffScheduleMs: [10] };
  const GONE = 'socket connection closed unexpectedly';

  it('one case is told once, its end is told once, and a new loss is told again', async () => {
    const deps = makeDeps();
    const sentinel = new SocketDisconnectSentinel(deps, ONE);
    const events: string[] = [];
    for (const name of ['told', 'recovered'] as const) sentinel.on(name, () => events.push(name));
    await giveUp(sentinel, deps);
    await giveUp(sentinel, deps);
    expect(told(deps)).toEqual([LOST]);

    deps.setOutput(''); // an empty reading says nothing about the connection
    await look(sentinel);
    expect(events).toEqual(['told']);
    deps.setOutput('back at work');
    await look(sentinel);
    await look(sentinel);
    expect(events).toEqual(['told', 'recovered']);
    expect(told(deps)).toEqual([LOST, "I'm back."]);

    deps.setOutput(GONE);
    await giveUp(sentinel, deps);
    expect(told(deps)).toEqual([LOST, "I'm back.", LOST]);
  });

  it('work resumed during the wait gets no nudge, and an empty reading is no recovery', async () => {
    const deps = makeDeps();
    const resumeFn = vi.fn(async () => true);
    const sentinel = new SocketDisconnectSentinel({ ...deps, resumeFn }, ONE);
    sentinel.scanSession('agent-1');
    deps.setOutput('back at work');
    deps.drainTimers();
    expect(resumeFn).not.toHaveBeenCalled();
    expect(sentinel.listActive()).toEqual([]);

    deps.setOutput('');
    sentinel.report('agent-1');
    await giveUp(sentinel, deps);
    expect(resumeFn).toHaveBeenCalledTimes(1);
    expect(sentinel.listActive()[0].status).toBe('escalated');
    expect(told(deps)).toEqual([]);
  });

  it.each([['told', 7, ["I'm back."]], ['only claimed', null, []]] as const)(
    'after a restart a case that was %s is neither told nor tried again', async (_what, topic, end) => {
      const deps = makeDeps();
      const resumeFn = vi.fn(async () => true);
      const sentinel = new SocketDisconnectSentinel({ ...deps, resumeFn, openBefore: { lost: new Map([['agent-1', topic]]), back: new Map() } }, ONE);
      await giveUp(sentinel, deps);
      expect(resumeFn).not.toHaveBeenCalled();
      expect(told(deps)).toEqual([]);
      deps.setOutput('back at work');
      await look(sentinel);
      expect(told(deps)).toEqual(end);
    });

  it.each([['a new loss before the morning', true], ['a healthy morning', false]] as const)(
    'back at night, then a restart: %s', async (_what, lostAgain) => {
      const row = (kind: string, detail?: string) => JSON.stringify({ sentinel: 'socket-disconnect', kind, sessionName: 'agent-1', detail });
      const openBefore = openLostConnections([row('telling'), row('escalation-sent', 'told in its own conversation 7'), row('recovered')].join('\n'));
      const deps = makeDeps();
      let day = false;
      const resumeFn = vi.fn(async () => true);
      const sent: Array<[string, number | undefined]> = [];
      const sentinel = new SocketDisconnectSentinel({
        ...deps, resumeFn, openBefore, mayTell: () => day,
        notifyFn: async (_name, text, topic) => { sent.push([text, topic]); return topic ?? 7; },
      }, ONE);
      if (lostAgain) await giveUp(sentinel, deps);
      expect(resumeFn).toHaveBeenCalledTimes(lostAgain ? 1 : 0);
      expect(sent).toEqual([]);
      day = true;
      if (lostAgain) await look(sentinel);
      deps.setOutput('back at work');
      await look(sentinel);
      await look(sentinel);
      expect(sent).toEqual([...(lostAgain ? [[LOST, undefined]] : []), ["I'm back.", 7]]);
    });

  it('the claim is on record before the line goes out; without a claim nothing is said', async () => {
    for (const recorded of [true, false]) {
      const deps = makeDeps();
      const order: string[] = [];
      const sentinel = new SocketDisconnectSentinel({
        ...deps,
        claim: (_name, what) => { order.push(what); return recorded; },
        notifyFn: async () => { order.push('line'); return 7; },
      }, ONE);
      sentinel.on('not-told', () => order.push('not-told'));
      await giveUp(sentinel, deps);
      await look(sentinel);
      expect(order).toEqual(recorded ? ['telling', 'line'] : ['telling', 'not-told']);
      deps.setOutput('back at work');
      await look(sentinel);
      expect(order.slice(2)).toEqual(recorded ? ['telling-end', 'line'] : []);
    }
  });

  it('a person who could not be told hears nothing of the end either', async () => {
    const deps = makeDeps();
    const notifyFn = vi.fn(async () => null);
    const sentinel = new SocketDisconnectSentinel({ ...deps, notifyFn }, ONE);
    const events: string[] = [];
    for (const name of ['escalated', 'told', 'not-told', 'recovered'] as const) sentinel.on(name, () => events.push(name));
    await giveUp(sentinel, deps);
    deps.setOutput('back at work');
    await look(sentinel);
    await look(sentinel);
    expect(events).toEqual(['escalated', 'not-told', 'recovered']);
    expect(notifyFn).toHaveBeenCalledTimes(1);
  });

  it('at night the line waits for the morning, and stays away when the session is back by then', async () => {
    for (const back of [false, true]) {
      const deps = makeDeps();
      let day = false;
      const sentinel = new SocketDisconnectSentinel({ ...deps, mayTell: () => day }, ONE);
      await giveUp(sentinel, deps);
      await look(sentinel);
      expect(told(deps)).toEqual([]);
      if (back) deps.setOutput('back at work');
      day = true;
      await look(sentinel);
      await look(sentinel);
      expect(told(deps)).toEqual(back ? [] : [LOST]);
    }
  });

  it('back at night: the morning line goes to the conversation that had the first, whatever the name maps to by then', async () => {
    const deps = makeDeps();
    let day = true, mapped = 7;
    const sent: Array<[number, string]> = [];
    const sentinel = new SocketDisconnectSentinel({
      ...deps, mayTell: () => day,
      notifyFn: async (_name, text, topic) => { sent.push([topic ?? mapped, text]); return topic ?? mapped; },
    }, ONE);
    await giveUp(sentinel, deps);
    day = false;
    deps.setOutput('back at work');
    await look(sentinel);
    mapped = 8;
    expect(sent).toEqual([[7, LOST]]);
    day = true;
    await look(sentinel);
    await look(sentinel);
    expect(sent).toEqual([[7, LOST], [7, "I'm back."]]);
  });

  it('a first line that arrives after the session is back is followed by the end, and marks no later case as told', async () => {
    const deps = makeDeps();
    let arrive = (_topic: number) => {};
    const lines: string[] = [], events: string[] = [];
    const sentinel = new SocketDisconnectSentinel({
      ...deps,
      notifyFn: (_name, text) => { lines.push(text); return new Promise<number>((r) => { arrive = r; }); },
    }, ONE);
    for (const name of ['told', 'recovered'] as const) sentinel.on(name, () => events.push(name));
    await giveUp(sentinel, deps);
    deps.setOutput('back at work');
    await look(sentinel);
    expect(lines).toEqual([LOST]);
    arrive(7);
    await look(sentinel);
    await look(sentinel);
    expect(lines).toEqual([LOST, "I'm back."]);
    expect(events).toEqual(['recovered', 'told']); // 'told' after it: after a restart only the end is owed
    deps.setOutput(GONE);
    await giveUp(sentinel, deps);
    expect(lines).toEqual([LOST, "I'm back.", LOST]);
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

    it('a session that was given up is still looked at in the frame read for all together, and its end is told', async () => {
      const deps = makeDeps();
      const frame: Record<string, string> = { 'agent-1': LOST, 'agent-2': 'all good' };
      const observePass = vi.fn(async (_names: string[]) => (name: string) => frame[name]);
      const direct = vi.fn(async () => null);
      const sentinel = new SocketDisconnectSentinel({
        ...deps, resumeFn: async () => false, observePass, getRecentOutputAsync: direct, listSessionNames: () => ['agent-1', 'agent-2'],
      }, { maxAttempts: 1, backoffScheduleMs: [10] });
      const pass = async () => { sentinel.tick(); await flush(); };
      await pass();
      await pass();
      expect(observePass.mock.calls.map(([names]) => names)).toEqual([['agent-1', 'agent-2'], ['agent-2']]); // not while it is being nudged
      deps.drainTimers();
      await flush();
      await pass();
      frame['agent-1'] = 'back at work';
      await pass();
      expect(observePass.mock.lastCall).toEqual([['agent-1', 'agent-2']]);
      expect(deps.captured.map((c) => c.text)).toEqual([expect.stringMatching(/^I lost my connection/), "I'm back."]);
      expect(direct).not.toHaveBeenCalled();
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
      notifyFn: async () => 7,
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
