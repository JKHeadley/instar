/**
 * A "session is not alive" reading gets one recheck before anything acts on it.
 * Production waits 5 s; only __dev_timerMultiplier (tests) shortens it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { buildNeverSilent, neverSilentConfig } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import { localHour } from '../../src/orders/orderModel.js';
import { PresenceProxy, isStandbyAnswer, type PresenceProxyConfig } from '../../src/monitoring/PresenceProxy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('PresenceProxy liveness recheck delay', () => {
  let dir: string;
  let proxy: PresenceProxy | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'presence-recheck-'));
    vi.useFakeTimers();
  });

  afterEach(() => {
    proxy?.stop();
    proxy = undefined;
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/presence-proxy-recheck-delay.test.ts:cleanup' });
  });

  /** Times, from the user's message, at which the proxy read the session as dead. */
  async function livenessReads(timerMultiplier: number | undefined, runForMs: number): Promise<number[]> {
    const start = Date.now();
    const reads: number[] = [];
    const config: PresenceProxyConfig = {
      stateDir: dir,
      intelligence: { evaluate: async () => 'Working.' },
      agentName: 'TestAgent',
      captureSessionOutput: () => 'Reading a file',
      getSessionForTopic: () => 'test-session',
      isSessionAlive: () => { reads.push(Date.now() - start); return false; },
      sendMessage: async () => {},
      getAuthorizedUserIds: () => [123456],
      getProcessTree: () => [],
      ...(timerMultiplier === undefined ? {} : { __dev_timerMultiplier: timerMultiplier }),
    };
    proxy = new PresenceProxy(config);
    proxy.start();
    proxy.onMessageLogged({
      messageId: 1, channelId: '100', text: 'test', fromUser: true,
      timestamp: new Date(start).toISOString(), sessionName: 'test-session',
    });
    await vi.advanceTimersByTimeAsync(runForMs);
    return reads;
  }

  it('waits the full 5 seconds in production', async () => {
    // Tier 1 is due at 20 s, so the recheck is due at 25 s and not a moment earlier.
    const reads = await livenessReads(undefined, 24_999);
    expect(reads).toEqual([20_000]);
    await vi.advanceTimersByTimeAsync(1);
    expect(reads.slice(0, 2)).toEqual([20_000, 25_000]);
  });

  it('follows the test multiplier like the tier marks', async () => {
    expect((await livenessReads(0.01, 250)).slice(0, 2)).toEqual([200, 250]);
  });

  function watch(evaluate: (prompt: string) => Promise<string>, answered = () => false, overrides: Partial<PresenceProxyConfig> = {}) {
    const start = Date.now();
    const pane = { text: 'Old unrelated task.' };
    const sent: Array<{ at: number; text: string }> = [];
    const watcher = new PresenceProxy({
      stateDir: dir, agentName: 'Helper', intelligence: { evaluate },
      captureSessionOutput: () => pane.text,
      getSessionForTopic: () => 'test-session', isSessionAlive: () => true,
      getAuthorizedUserIds: () => [42], getProcessTree: () => [{ pid: 42, command: 'npm run build' }],
      hasAgentRespondedSince: answered,
      sendMessage: async (_topic, text) => { sent.push({ at: Date.now() - start, text }); },
      ...overrides,
    });
    proxy = watcher;
    watcher.start();
    const log = (text: string, fromUser: boolean, provenance: 'user' | 'agent' | 'automation') =>
      watcher.onMessageLogged({ messageId: 7, channelId: '100', text, fromUser, provenance,
        timestamp: new Date().toISOString(), sessionName: 'test-session' });
    const begin = () => {
      log('How did the checks go?', true, 'user');
      log('On it.', false, 'agent');
      pane.text += '\nThe first check started.';
    };
    return { pane, sent, log, begin, watcher };
  }

  it('ends the wait at a short answer four minutes after the question', async () => {
    const w = watch(async () => 'The first check started.');
    w.begin();
    await vi.advanceTimersByTimeAsync(240_000);
    w.log('Done.', false, 'agent');
    await vi.advanceTimersByTimeAsync(660_000);
    expect(w.sent.map(m => m.at)).toEqual([120_000]);
    expect(w.sent[0].text).toContain('The first check started.');
  });

  it('describes only new work once per mark even when the writer takes time', async () => {
    const changes = ['The first check started.', 'The build passed.', 'The tests finished.', 'The report was saved.'];
    const prompts: string[] = [];
    const w = watch(async prompt => {
      const change = changes[prompts.length];
      const word = ['working', 'Working.', 'Working: the session is still going.', '**working**'][prompts.length];
      prompts.push(prompt);
      await new Promise<void>(resolve => setTimeout(resolve, 700)); // fixed-wait-ok: simulated writer on a fake clock
      return `${word}\n${change}`;
    });
    w.begin();
    const marks = [120_000, 300_000, 600_000, 900_000];
    for (const [i, mark] of marks.entries()) {
      if (i) w.pane.text += '\n' + changes[i];
      await vi.advanceTimersByTimeAsync(mark - (marks[i - 1] ?? 0) + (i ? 0 : 700));
    }
    expect(w.sent.map(m => m.at)).toEqual(marks.map(m => m + 700));
    expect(w.sent.map(m => m.text.split(' — ').at(-1))).toEqual(changes);
    expect(prompts).toHaveLength(4);
    prompts.forEach((prompt, i) => {
      expect(prompt).toContain(changes[i]);
      expect(prompt).toContain('"How did the checks go?"');
      expect(prompt).not.toContain('Old unrelated task.');
      expect(prompt).not.toContain('npm run build');
    });
  });

  it('reads what is new after a full window has scrolled', async () => {
    const screen = (last: number) => [...Array.from({ length: 40 }, (_, i) => `Step ${last - 39 + i} of the list is done.`), '> ', 'esc to interrupt'].join('\n');
    const said = ['Ten more steps are done.', 'The list is nearly finished.'];
    const prompts: string[] = [];
    const w = watch(async prompt => 'Working: ' + said[prompts.push(prompt) - 1] + ' Nothing is blocked.');
    w.pane.text = screen(40);
    w.begin();
    w.pane.text = screen(50);
    await vi.advanceTimersByTimeAsync(120_000);
    w.pane.text = screen(110);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(w.sent.map(m => [m.at, m.text.split(' — ').at(-1)])).toEqual([[120_000, said[0]], [300_000, said[1]]]);
    expect(prompts[0]).toContain('Step 41 of');
    expect(prompts[0]).not.toContain('Step 40 of');
    expect(prompts[1]).toContain('Step 71 of');
    expect(prompts[1]).toContain('Step 110 of');
  });

  it('checks the reply log again when the writer returns', async () => {
    let answered = false;
    const w = watch(async () => {
      answered = true;
      return 'The first check started.';
    }, () => answered);
    w.begin();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(answered).toBe(true);
    expect(w.sent).toEqual([]);
  });

  it('ignores a letter and a timer even on a mapped conversation', async () => {
    const w = watch(async () => 'The first check started.');
    const letter = { messageId: 8, channelId: '100', text: 'A peer sent a handoff.', fromUser: true,
      timestamp: new Date().toISOString(), sessionName: 'test-session', rowOrigin: 'a2a' as const };
    proxy?.onMessageLogged(letter);
    expect(proxy?.getState(100)).toBeUndefined();
    w.log('A timer fired.', true, 'automation');
    await vi.advanceTimersByTimeAsync(900_000);
    expect(w.sent).toEqual([]);
  });

  it('says once when output is unreadable and resumes without repeating a sentence', async () => {
    const w = watch(async () => 'working\nThe missing } was added.');
    w.begin();
    w.pane.text = '';
    await vi.advanceTimersByTimeAsync(600_000);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toContain('can’t tell what has changed');
    w.pane.text = 'Old unrelated task.\nThe build finished.';
    await vi.advanceTimersByTimeAsync(600_000);
    expect(w.sent.map(m => m.at)).toEqual([120_000, 900_000]);
    expect(w.sent[1].text).toContain('The missing } was added.');
  });

  it('keeps a human wait across automated notices and the hourly boundary', async () => {
    const w = watch(async prompt => prompt.includes('The report is ready.') ? 'The report is ready.' : 'The first check started.');
    w.begin();
    w.log('The scheduled review has run.', false, 'automation');
    await vi.advanceTimersByTimeAsync(115 * 60_000);
    w.pane.text += '\nThe report is ready.';
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(proxy?.getState(100)?.tier3RecheckCount).toBe(9);
    expect(w.sent.map(m => m.at)).toEqual([120_000, 30 * 60_000, 60 * 60_000, 90 * 60_000, 120 * 60_000]);
  });

  it('distinguishes an opening receipt from a short result on the event path', () => {
    const w = watch(async () => 'NONE');
    for (const result of ['Done. I fixed the date on it.', 'Done.']) {
      w.begin();
      expect(w.watcher.getState(100)).toBeDefined();
      w.log(result, false, 'agent');
      expect(w.watcher.getState(100)).toBeUndefined();
    }
  });

  it('distinguishes the same receipt and results in the reply log', () => {
    const row = (text: string) => ({ provenance: 'agent', text });
    expect(isStandbyAnswer(row('On it.'))).toBe(false);
    expect(isStandbyAnswer(row('Done.'))).toBe(true);
    expect(isStandbyAnswer(row('Done. I fixed the date on it.'))).toBe(true);
  });

  for (const minutes of [0, 16]) {
    for (const answered of [false, true]) {
      it(`restores the right wait after ${minutes} minutes with ${answered ? 'a logged answer' : 'no answer'}`, async () => {
        const responses = vi.fn(() => false);
        const w = watch(async () => 'The check started.', responses);
        w.begin();
        await vi.advanceTimersByTimeAsync(minutes * 60_000 + 1000);
        if (!minutes) w.log('Did the second check pass?', true, 'user');
        w.watcher.stop();
        responses.mockClear().mockReturnValue(answered);
        w.watcher.start();
        expect(responses).toHaveBeenCalled();
        const restored = w.watcher.getState(100);
        if (answered) expect(restored).toBeUndefined();
        else expect(restored?.userMessageText).toBe(minutes ? 'How did the checks go?' : 'Did the second check pass?');
        const before = w.sent.length;
        await vi.advanceTimersByTimeAsync(5 * 60_000);
        if (answered) expect(w.sent).toHaveLength(before);
        else expect(w.watcher.getState(100)?.tier3FiredAt).toBeGreaterThan(0);
      });
    }
  }

  it('checks every half hour after minute thirty and counts failed calls across hours', async () => {
    const marks: number[] = [];
    const start = Date.now();
    const w = watch(async () => {
      marks.push((Date.now() - start) / 60_000);
      if (marks.length === 1) throw new Error('writer unavailable');
      return 'The check reached stage ' + marks.length + '.';
    });
    w.begin();
    for (let minute = 1; minute <= 90; minute++) {
      w.pane.text += '\nStage ' + minute;
      await vi.advanceTimersByTimeAsync(60_000);
    }
    expect(marks).toEqual([2, 5, 10, 15, 20, 25, 30, 60, 90]);
    expect(w.watcher.getState(100)?.modelCalls).toBe(9);
  });

  it('says "nothing new" every ninety minutes after three hours, also over a restart, and new work at once', async () => {
    vi.setSystemTime(new Date('2025-01-02T09:00:00Z'));
    const writer = vi.fn(async () => 'working\nThe first check started.');
    const overrides: Partial<PresenceProxyConfig> = { ownerHour: ms => new Date(ms).getUTCHours() };
    const w = watch(writer, undefined, overrides);
    w.begin();
    await vi.advanceTimersByTimeAsync(210 * 60_000);
    // No line at this look, but the look itself counts: stall triage is spaced by it.
    const look = w.watcher.getState(100);
    expect(look?.tier3FiredAt).toBe(Date.now());
    expect(look?.quietSince).toBe(Date.now() - 30 * 60_000);
    await vi.advanceTimersByTimeAsync(40 * 60_000);
    w.watcher.stop();
    w.watcher.start();
    await vi.advanceTimersByTimeAsync(50 * 60_000);
    const minutes = () => w.sent.map(m => Math.round(m.at / 60_000));
    expect(minutes().filter(m => m >= 30)).toEqual([30, 60, 90, 120, 150, 180, 270]);
    expect(w.sent.at(-1)?.text).toContain('Nothing new since 12:00.');
    writer.mockResolvedValue('working\nThe report was saved.');
    w.pane.text += '\nThe report was saved.';
    await vi.advanceTimersByTimeAsync(150 * 60_000);
    expect(minutes().slice(-2)).toEqual([330, 420]);
    expect(w.sent.at(-2)?.text).toContain('The report was saved.');
  });

  it('preserves an explicit recheck interval past thirty minutes', async () => {
    const w = watch(async () => 'NONE', undefined, { tier3RecheckDelayMs: 7 * 60_000 });
    w.begin();
    await vi.advanceTimersByTimeAsync(40 * 60_000);
    expect(w.watcher.getState(100)?.tier3RecheckCount).toBe(6);
  });

  it('leaves the voice to a registered unattended run even during writing', async () => {
    let registered = false;
    const w = watch(async () => {
      registered = true;
      return 'The check started.';
    }, undefined, { hasAutonomousRun: () => registered });
    w.begin();
    await vi.advanceTimersByTimeAsync(300_000);
    w.log('How far along is it?', true, 'user');
    await vi.advanceTimersByTimeAsync(300_000);
    expect(registered).toBe(true);
    expect(w.sent).toEqual([]);
  });

  it('keeps checking a night stall but speaks once at eight in the owner’s zone', async () => {
    vi.setSystemTime(new Date('2025-03-09T04:50:00Z')); // 20:50 before the spring clock change
    let idle = false;
    const w = watch(async prompt => prompt.includes('Second stage') ? 'The second stage began.' : 'The check started.', undefined, {
      ownerHour: ms => localHour(ms, 'America/Los_Angeles'),
      getProcessTree: () => idle ? [] : [{ pid: 42, command: 'build' }],
    });
    w.begin();
    await vi.advanceTimersByTimeAsync(89 * 60_000);
    w.pane.text += '\nSecond stage';
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(w.sent.map(m => m.at)).toEqual([120_000, 30 * 60_000, 60 * 60_000, 90 * 60_000]);
    idle = true;
    w.pane.text = '❯\nbypass permissions on';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(w.watcher.getState(100)?.tier3Assessment).toBe('stalled');
    await vi.advanceTimersByTimeAsync(490 * 60_000 - 1);
    expect(w.sent).toHaveLength(4);
    expect(w.watcher.isQuietNight(100)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(w.watcher.isQuietNight(100)).toBe(false);
    expect(w.sent.map(m => m.at)).toEqual([120_000, 30 * 60_000, 60 * 60_000, 90 * 60_000, 610 * 60_000]);
    expect(w.sent[4].text).toContain('stalled');
  });

  for (const outcome of ['an answer', 'a receipt only', 'no inbound']) {
    it(`checks durable history past 51 unrelated rows when restarting with ${outcome}`, async () => {
      const file = path.join(dir, 'history.jsonl');
      const w = watch(async () => 'NONE', undefined, {
        recoveryHistory: topic => ({ file, matches: row => row.topicId === topic }),
      });
      const timestamp = new Date().toISOString();
      w.begin();
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      w.watcher.stop();
      const rows = [
        ...(outcome === 'no inbound' ? [] : [{ topicId: 100, messageId: 7, fromUser: true, text: 'How did the checks go?', timestamp }]),
        { topicId: 100, fromUser: false, provenance: 'agent', text: outcome === 'an answer' ? 'Done.' : 'On it.' },
        ...Array.from({ length: 51 }, () => ({ topicId: 101, fromUser: false, text: 'Other work. '.repeat(140) })),
      ];
      fs.writeFileSync(file, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
      w.watcher.start();
      await vi.advanceTimersByTimeAsync(1);
      expect(!!w.watcher.getState(100)).toBe(outcome === 'a receipt only');
    });
  }

  it('reads a shared history once and yields to live replies before restoring older waits', async () => {
    const file = path.join(dir, 'shared.jsonl');
    const w = watch(async () => 'NONE', undefined, {
      recoveryHistory: topic => ({ file, matches: row => row.topicId === topic }),
    });
    const timestamp = new Date().toISOString();
    const rows = [100, 101, 102].map(topicId => ({ topicId, messageId: 7, fromUser: true, text: 'Ready?', timestamp }));
    for (const row of rows) w.watcher.onMessageLogged({ ...row, channelId: String(row.topicId), sessionName: 'test-session' });
    await vi.advanceTimersByTimeAsync(60_000);
    w.watcher.stop();
    fs.writeFileSync(file, [...rows, { topicId: 101, fromUser: false, provenance: 'agent', text: 'Done.' },
      { topicId: 103, fromUser: false, text: 'Other work. '.repeat(6000) }].map(row => JSON.stringify(row)).join('\n'));
    const opens = vi.spyOn(fs, 'openSync');
    syncBuiltinESMExports(); // The watcher imports fs as a namespace.
    try {
      w.watcher.start();
      expect(w.watcher.getState(102)).toBeUndefined();
      w.log('Done.', false, 'agent');
      await vi.advanceTimersByTimeAsync(1);
      expect(opens.mock.calls.filter(([name]) => name === file)).toHaveLength(1);
      expect(w.watcher.getActiveTopics()).toEqual([102]);
    } finally { opens.mockRestore(); syncBuiltinESMExports(); }
  });

  for (const answered of [false, true]) {
    it(`restarts across dawn ${answered ? 'with' : 'without'} an answer during downtime`, async () => {
      vi.setSystemTime(new Date('2025-01-02T04:10:00Z'));
      const w = watch(async () => 'The check began.', () => answered && new Date().getUTCHours() >= 8,
        { ownerHour: ms => new Date(ms).getUTCHours() });
      w.begin();
      await vi.advanceTimersByTimeAsync(180 * 60_000);
      w.watcher.stop();
      w.sent.length = 0;
      await vi.advanceTimersByTimeAsync(53 * 60_000);
      w.watcher.start();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(w.sent).toHaveLength(answered ? 0 : 1);
      if (answered) expect(w.watcher.getState(100)).toBeUndefined();
    });
  }

  it('keeps the ten minute mark when another triage owns minute five', async () => {
    let held = true;
    const w = watch(async () => 'The check began.', undefined, {
      acquireTriageMutex: () => true, isTriageMutexHeld: () => held ? 'nurse' : null,
    });
    w.begin();
    await vi.advanceTimersByTimeAsync(300_000);
    held = false;
    await vi.advanceTimersByTimeAsync(300_000);
    expect(w.watcher.getState(100)?.tier3FiredAt).toBe(Date.now());
  });

  it('limits calls while keeping fixed checks and reopening the next hour', async () => {
    vi.setSystemTime(new Date('2025-01-02T12:00:00Z'));
    const writer = vi.fn().mockResolvedValueOnce('The check began.').mockResolvedValue('The check finished.');
    const w = watch(writer, undefined, {
      llmRateLimit: { perTopicPerHour: 1, tier3MaxRechecks: 20, autoSilenceMinutes: 180 },
      getProcessTree: () => [{ pid: 42, command: 'vitest run' }],
      ownerHour: ms => new Date(ms).getUTCHours(),
    });
    w.begin();
    await vi.advanceTimersByTimeAsync(120_000);
    w.pane.text += '\nAnother step began.';
    await vi.advanceTimersByTimeAsync(480_000);
    expect(w.watcher.getState(100)?.tier3FiredAt).toBe(Date.now());
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(writer).toHaveBeenCalledTimes(1);
    expect(w.sent.at(-1)?.text).toContain('Nothing new since 12:25. The test run is still going.');
    w.pane.text += '\nThe check finished.';
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(writer).toHaveBeenCalledTimes(2);
    expect(w.sent.at(-1)?.text).toContain('The check finished.');
  });

  it('distinguishes a running program, a stall and missing evidence without another writer', async () => {
    const repair = vi.fn(async () => {});
    const writer = vi.fn(async () => 'The check began.');
    let processes: ReturnType<PresenceProxyConfig['getProcessTree']> = [{ pid: 42, command: 'build' }];
    const w = watch(writer, undefined, { getProcessTree: () => processes, triggerStallTriage: repair });
    w.begin();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(w.sent.slice(1).map(m => m.text.split(' — ').at(-1))).toEqual([
      expect.stringContaining('A program is still running.'), expect.stringContaining('A program is still running.'),
    ]);
    expect(w.sent[1].text.split(' — ').at(-1)).not.toBe(w.sent[2].text.split(' — ').at(-1));
    processes = [];
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(repair).toHaveBeenCalledTimes(1);
    expect(w.sent.at(-1)?.text).toContain('The work has stalled.');
    processes = null;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(w.sent.at(-1)?.text).toContain("I can't tell whether it's still moving.");
    expect(w.sent).toHaveLength(5);
    expect(writer).toHaveBeenCalledTimes(1);
  });

  it('reports the writer stall once and starts one confirmed repair across restarts', async () => {
    const start = Date.now();
    const repair = vi.fn(async () => {});
    const w = watch(async () => Date.now() - start >= 25 * 60_000 ? 'stalled\nNONE' : 'NONE', undefined, {
      getProcessTree: () => [], triggerStallTriage: repair,
    });
    w.begin();
    await vi.advanceTimersByTimeAsync(24 * 60_000);
    w.sent.length = 0;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(w.sent.map(m => m.text)).toEqual([expect.stringContaining('appears to have stalled')]);
    expect(repair).not.toHaveBeenCalled();
    w.watcher.stop();
    w.watcher.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(repair).toHaveBeenCalledTimes(1);
    expect(w.sent).toHaveLength(1);
    w.watcher.stop();
    w.watcher.start();
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(w.watcher.getState(100)?.tier3FiredAt).toBe(Date.now());
    expect(repair).toHaveBeenCalledTimes(1);
    expect(w.sent).toHaveLength(1);
  });

  for (const mark of [5, 10, 'retry'] as const) {
    const retry = mark === 'retry';
    const minute = retry ? 10 : mark;
    for (const first of ['standby', 'watcher']) {
      const title = retry ? `delivers one line on a minute ten retry with ${first} sending first`
        : `delivers one line at minute ${minute} with ${first} sending first`;
      it(title, async () => {
        const due = Date.now() + minute * 60_000;
        const delivered: string[] = [];
        const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)); // fixed-wait-ok: fake clock
        const writer = vi.fn(async () => {
          if (Date.now() >= due) await delay(700); // fixed-wait-ok: fake clock
          return Date.now() >= due ? 'The check is underway.' : 'The check began.';
        });
        const w = watch(writer, undefined, {
          getProcessTree: () => [],
          acquireProxyMutex: () => Date.now() >= due,
          sendMessage: async (_topic, text) => {
            await delay(900); // fixed-wait-ok: fake clock
            delivered.push('standby');
            ns.observeLogged('telegram', '100', { messageId: '8', fromUser: false, text, provenance: 'automation' });
          },
        });
        const ns = buildNeverSilent({
          stateDir: dir, logsDir: dir, config: () => neverSilentConfig(undefined),
          sessionForTelegramTopic: () => 'test-session', sessionForSlackChannel: () => null,
          sessionFacts: () => ({ framework: null, accountId: null, configHome: null, alive: true, startedAt: null }),
          capturePane: () => w.pane.text, isProtected: () => false,
          poolAccounts: () => [], loginCheck: () => null, observeLoginExpired: async () => {},
          repairStarted: () => false, swap: async () => ({ swapped: false }),
          profileFor: () => null, writeFramework: async () => false, respawnTopic: async () => false,
          readJevKey: () => null, refereeFor: () => null, sendSlackNotice: async () => null,
          reserveWaitingLine: (_platform, key) => w.watcher.reserveWaitingLine(Number(key)),
          telegramNoticeOutcome: async () => ({ state: 'not-sent' as const }),
          sendTelegramNotice: async () => {
            if (retry && Date.now() < due) return null;
            await delay(900); // fixed-wait-ok: fake clock
            delivered.push('watcher');
            return '9';
          },
        });
        ns.observeLogged('telegram', '100', { messageId: '7', fromUser: true, text: 'How did the checks go?' });
        w.log('How did the checks go?', true, 'user');
        if (mark === 10) {
          w.log('On it.', false, 'agent');
          ns.observeLogged('telegram', '100', { messageId: '8', fromUser: false, text: 'On it.', provenance: 'agent' });
        }
        w.pane.text += '\nThe check began.';
        await ns.watcher.waitingPass();
        const pending = () => ns.store.incidentsWithPending()[0]?.pending?.waiting?.conversation;
        if (retry) {
          await vi.advanceTimersByTimeAsync(300_000);
          await ns.watcher.waitingPass();
          expect(pending()?.attempts).toBe(1);
        }
        await vi.advanceTimersByTimeAsync(due - Date.now() + (first === 'standby' ? 750 : 0));
        expect(delivered).toEqual([]);
        const sweep = ns.watcher.waitingPass();
        await vi.advanceTimersByTimeAsync(2000);
        await sweep;
        expect(delivered).toEqual([first]);
        if (retry && first === 'standby') {
          expect(pending()?.attempts).toBe(1);
          expect(pending()?.nextAttemptAt).toBeGreaterThan(Date.now());
        }
        expect(writer).toHaveBeenCalledTimes(minute === 5 ? 2 : 3);
      });
    }
  }
});
