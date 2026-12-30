/**
 * A session that takes a message and then goes quiet is restarted once for that message, and only when every fact
 * and the model say so.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionMonitor, type SessionMonitorDeps } from '../../src/monitoring/SessionMonitor.js';
import type { QuietSessionReads } from '../../src/monitoring/quietSession.js';
import type { SilenceVerdict } from '../../src/monitoring/neverSilent/ConversationSilenceJudge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = Date.parse('2031-05-06T10:00:00Z');
const MIN = 60_000;
const says = (silenceClass: SilenceVerdict['silenceClass'], confidence = 0.9): SilenceVerdict =>
  ({ silenceClass, confidence, route: 'test', evidence: '', truncated: false, actionsSinceMessage: 'unknown', calls: 1 });

describe('SessionMonitor: a session that went quiet with a message waiting', () => {
  let dir: string;
  let messages: Array<{ text: string; fromUser: boolean; timestamp: string }>;
  let screen: string;
  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-restart-'));
    messages = [{ text: 'How many boxes are in the blue shed?', fromUser: true, timestamp: new Date(T0).toISOString() }];
    screen = 'boxes counted\n';
  });
  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-monitor-quiet-restart.test.ts:afterEach' });
  });

  function world(reads: Partial<QuietSessionReads> = {}, deps: Partial<SessionMonitorDeps> = {}) {
    const quiet = {
      screen: vi.fn(async () => screen), isProtected: vi.fn(() => false), workState: vi.fn(async () => 'idle' as const),
      recordChangedAt: vi.fn(() => T0), judge: vi.fn(async () => says('gone-quiet')), restart: vi.fn(async () => true), ...reads,
    };
    const start = () => new SessionMonitor({
      getActiveTopicSessions: () => new Map([[7, 'shed']]), captureSessionOutput: () => screen, isSessionAlive: () => true,
      getTopicHistory: () => messages, sendToTopic: async () => undefined,
      quietSession: quiet as QuietSessionReads, quietStatePath: path.join(dir, 'state', 'quiet.json'), ...deps,
    });
    return { quiet, start };
  }
  const minutes = async (m: SessionMonitor, n: number) => {
    for (let i = 0; i < n; i++) { vi.setSystemTime(Date.now() + MIN); await m.poll(); }
  };

  it('is restarted once, after ten minutes, and not again for the same message, also after a server restart', async () => {
    const { quiet, start } = world();
    const m = start();
    await m.poll();
    await minutes(m, 10);
    expect(quiet.judge).not.toHaveBeenCalled();
    await minutes(m, 1);
    expect(quiet.restart).toHaveBeenCalledTimes(1);
    expect(quiet.restart).toHaveBeenCalledWith('shed', expect.any(Function));
    await minutes(m, 60);
    const again = start();
    await again.poll();
    await minutes(again, 60);
    expect(quiet.restart).toHaveBeenCalledTimes(1);
    expect(quiet.judge).toHaveBeenCalledTimes(1);
    messages.push({ text: 'And in the green one?', fromUser: true, timestamp: new Date(Date.now()).toISOString() });
    await minutes(again, 11);
    expect(quiet.restart).toHaveBeenCalledTimes(2);
  });

  it('a session that works for 33 minutes is left alone, whichever sign of work it gives', async () => {
    const working: Array<Partial<QuietSessionReads>> = [
      { workState: async () => 'working' }, { workState: async () => 'indeterminate' },
      { recordChangedAt: () => Date.now() - MIN }, { recordChangedAt: () => null },
    ];
    for (const reads of working) {
      vi.setSystemTime(T0);
      const { quiet, start } = world(reads);
      const m = start();
      await m.poll();
      await minutes(m, 33);
      expect(quiet.judge).not.toHaveBeenCalled();
      expect(quiet.restart).not.toHaveBeenCalled();
    }
    vi.setSystemTime(T0);
    const { quiet, start } = world();
    const m = start();
    await m.poll();
    for (let i = 0; i < 33; i++) { screen = `box ${i}\n`; await minutes(m, 1); }
    expect(quiet.judge).not.toHaveBeenCalled();
  });

  it('without a clear answer of the model nothing is restarted, and it is asked three times at most', async () => {
    const answers: Array<() => Promise<SilenceVerdict | null>> = [
      async () => says('gone-quiet', 0.79), async () => says('working-slow'), async () => says('other'),
    ];
    for (const judge of answers) {
      vi.setSystemTime(T0);
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const { quiet, start } = world({ judge: vi.fn(judge) });
      const m = start();
      await m.poll();
      await minutes(m, 120);
      expect(quiet.judge).toHaveBeenCalledTimes(3);
      expect(quiet.restart).not.toHaveBeenCalled();
    }
  });

  it('a model that cannot be reached uses up nothing: once it answers, the session is restarted', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let away: () => Promise<SilenceVerdict | null> = async () => null;
    const { quiet, start } = world({ judge: vi.fn(() => away()) });
    const m = start();
    await m.poll();
    await minutes(m, 40);
    away = async () => { throw new Error('away'); };
    await minutes(m, 40);
    away = async () => says('undetermined', 0);
    await minutes(m, 40);
    expect(quiet.restart).not.toHaveBeenCalled();
    expect(quiet.judge.mock.calls.length).toBeGreaterThan(3);
    expect(quiet.judge.mock.calls.length).toBeLessThan(13);
    away = async () => says('gone-quiet');
    await minutes(m, 11);
    expect(quiet.restart).toHaveBeenCalledTimes(1);
  });

  it('two quiet conversations: one question in one pass, and both get their restart', async () => {
    const { quiet, start } = world({}, { getActiveTopicSessions: () => new Map([[7, 'shed'], [8, 'barn']]) });
    const m = start();
    await m.poll();
    await minutes(m, 11);
    expect(quiet.judge).toHaveBeenCalledTimes(1);
    await minutes(m, 1);
    expect(quiet.judge).toHaveBeenCalledTimes(2);
    expect(quiet.restart.mock.calls.map(([name]) => name)).toEqual(['shed', 'barn']);
  });

  it('a refused restart is not the one restart, and the model is told each time by itself', async () => {
    const refused = vi.fn(async () => false);
    const { quiet, start } = world({ restart: refused, recordChangedAt: vi.fn(() => T0 + 2 * MIN) });
    const m = start();
    await m.poll();
    await minutes(m, 11);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(quiet.judge.mock.calls[0][3].join(' | ')).toContain('not changed for 11 minutes');
    expect(quiet.judge.mock.calls[0][3].join(' | ')).toContain('its own record 9 minutes ago');
    refused.mockResolvedValue(true);
    await minutes(m, 60);
    expect(refused).toHaveBeenCalledTimes(2);
  });

  it('a protected, stopped, moved or answered conversation and an open question are left alone', async () => {
    const cases: Array<[Partial<QuietSessionReads>, Partial<SessionMonitorDeps>]> = [
      [{ isProtected: () => true }, {}], [{}, { operatorStoppedSince: () => true }], [{}, { isTopicOwnedByPeer: () => true }],
      [{}, { hasAgentRepliedSince: () => true }],
      [{ screen: async () => 'Which shed?\n❯ 1. The blue one\n  2. The green one\nEnter to select · Esc to cancel' }, {}],
    ];
    for (const [reads, deps] of cases) {
      vi.setSystemTime(T0);
      const { quiet, start } = world(reads, deps);
      const m = start();
      await m.poll();
      await minutes(m, 40);
      expect(quiet.judge).not.toHaveBeenCalled();
      expect(quiet.restart).not.toHaveBeenCalled();
    }
  });

  it('what happens while the model reads still counts: a stop, or a screen that moves', async () => {
    let stopped = false;
    const stop = world({ judge: vi.fn(async () => { stopped = true; return says('gone-quiet'); }) }, { operatorStoppedSince: () => stopped });
    const a = stop.start();
    await a.poll();
    await minutes(a, 12);
    expect(stop.quiet.judge).toHaveBeenCalledTimes(1);
    expect(stop.quiet.restart).not.toHaveBeenCalled();
    vi.setSystemTime(T0);
    const move = world({ judge: vi.fn(async () => { screen = 'twelve boxes\n'; return says('gone-quiet'); }) });
    const b = move.start();
    await b.poll();
    await minutes(b, 12);
    expect(move.quiet.judge).toHaveBeenCalledTimes(1);
    expect(move.quiet.restart).not.toHaveBeenCalled();
  });

  it('a session that writes to its record again right before the restart is not ended', async () => {
    let wrote = T0;
    const asked: boolean[] = [];
    const { start } = world({
      recordChangedAt: () => wrote,
      restart: async (_name, stillWanted) => { asked.push(stillWanted()); wrote = Date.now(); asked.push(stillWanted()); return false; },
    });
    const m = start();
    await m.poll();
    await minutes(m, 11);
    expect(asked).toEqual([true, false]);
  });

  it('when the restart cannot be written down it is not done', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fs.writeFileSync(path.join(dir, 'state'), 'a file where the folder should be');
    const { quiet, start } = world();
    const m = start();
    await m.poll();
    await minutes(m, 30);
    expect(quiet.judge).toHaveBeenCalled();
    expect(quiet.restart).not.toHaveBeenCalled();
  });
});
