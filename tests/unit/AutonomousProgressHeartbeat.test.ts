/**
 * AutonomousProgressHeartbeat says once that an autonomous run has stopped, and nothing without news.
 * The component is real; sessions, history and the send are stand-ins, so no conversation is reached.
 */
import { describe, expect, it, vi } from 'vitest';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import {
  AutonomousProgressHeartbeat,
  type AutonomousHeartbeatConfig,
  type AutonomousHeartbeatDeps,
  type OutboundHistoryEntry,
  type RunMarkers,
} from '../../src/monitoring/AutonomousProgressHeartbeat.js';
import type { AutonomousHeartbeatRunState } from '../../src/monitoring/AutonomousHeartbeatRunStateStore.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { ReapNotifier } from '../../src/monitoring/ReapNotifier.js';
import { RUN_MOVE_UNFINISHED_NOTICE, RUN_STOPPED_NOTICE } from '../../src/messaging/userNotices.js';

const MIN = 60_000;
const TOPIC = 4242;
/** What the server used to pass; it must not bring the old messages back. */
const FORMER = { guaranteedReporting: true };
const FORMER_DEPS = { getSharedLastOutputAt: () => null, getFocusForTopic: () => null };

function setup(cfg: AutonomousHeartbeatConfig = { enabled: true, dryRun: false }, over: Partial<AutonomousHeartbeatDeps> = {}) {
  const at = { now: 1000 * MIN };
  const seen = { alive: true, paused: false, history: [] as OutboundHistoryEntry[], restarting: false,
    markers: { movedTo: null, moveSuspended: false, startedAtMs: 0, runId: 'run-1' } as RunMarkers };
  const sent: string[] = [];
  const written = new Map<string, AutonomousHeartbeatRunState>();
  const proxy = new ProxyCoordinator();
  const start = () => new AutonomousProgressHeartbeat({
    listActiveAutonomousRuns: () => [{ topicId: TOPIC, sessionName: 'demo-run', remainingSeconds: 3600, paused: seen.paused }],
    getRunMarkers: () => seen.markers,
    isSessionAlive: () => seen.alive,
    endedByPerson: () => false,
    getTopicHistory: () => seen.history,
    restartPending: () => seen.restarting,
    proxyCoordinator: proxy,
    runStateStore: { read: (id) => written.get(id) ?? null, write: (s) => { written.set(s.runId, { ...s }); }, retain: () => {} },
    sendMessage: async (_topic, text) => { sent.push(text); seen.history.push({ fromUser: false, at: at.now, text }); },
    now: () => at.now,
    ...FORMER_DEPS,
    ...over,
  }, { ...FORMER, ...cfg });
  let hb = start();
  return {
    sent, seen, at, proxy,
    status: () => hb.status(),
    restartServer: () => { hb = start(); },
    /** One look a minute, as in production. */
    minutes: async (n: number) => { for (let i = 0; i < n; i++) { await hb.tick(); at.now += MIN; } },
  };
}

describe('an autonomous run that works', () => {
  it('sends nothing, however long it says nothing itself', async () => {
    const s = setup();
    await s.minutes(300);
    expect(s.sent).toEqual([]);
  });

  /** The clock of the test starts at 9 in the morning. */
  const reminded = (over: Partial<AutonomousHeartbeatDeps> = {}) => {
    const notices: string[] = [];
    const s = setup(undefined, { localHour: (ms) => (9 + Math.floor((ms / MIN - 1000) / 60)) % 24, remindSession: (_name, text) => { notices.push(text); return true; }, ...over });
    s.seen.markers.startedAtMs = s.at.now;
    return { ...s, notices };
  };

  it('asks its own session once, after three quiet hours by day, to write to the person', async () => {
    const s = reminded();
    await s.minutes(180);
    expect(s.notices).toEqual([]);
    await s.minutes(60);
    expect(s.notices).toHaveLength(1);
    expect(s.notices[0]).toContain('what is done, what comes next');
    s.restartServer();
    await s.minutes(100);
    expect(s.notices).toHaveLength(1);
    expect(s.sent).toEqual([]);
  });

  it('never asks in the conversation of a helper session, and still asks in every other one', async () => {
    const helper = reminded({ getConfig: () => ({ helperTopics: { [TOPIC]: 'example-project' } }) });
    await helper.minutes(300);
    expect(helper.notices).toEqual([]);
    const other = reminded({ getConfig: () => ({ helperTopics: { 1: 'example-project' } }) });
    await other.minutes(240);
    expect(other.notices).toHaveLength(1);
  });

  it('does not ask when we wrote two hours ago, at night, or while the run is paused or its session is gone', async () => {
    const wrote = reminded();
    await wrote.minutes(60);
    wrote.seen.history.push({ fromUser: false, at: wrote.at.now, text: 'A made-up sentence.' });
    await wrote.minutes(120);
    const night = reminded({ localHour: () => 21 });
    await night.minutes(300);
    const paused = reminded();
    paused.seen.paused = true;
    await paused.minutes(300);
    const gone = reminded();
    gone.seen.alive = false;
    await gone.minutes(300);
    expect([wrote, night, paused, gone].map((s) => s.notices)).toEqual([[], [], [], []]);
  });
});

describe('an autonomous run whose session is gone', () => {
  it('is told once, after a restart had ten minutes, and not again hours later or after a server restart', async () => {
    const s = setup();
    s.seen.alive = false;
    await s.minutes(10);
    expect(s.sent).toEqual([]);
    await s.minutes(1);
    expect(s.sent).toEqual([RUN_STOPPED_NOTICE]);
    await s.minutes(200);
    s.restartServer();
    await s.minutes(200);
    expect(s.sent).toHaveLength(1);
  });

  it('and whose message the owner keeps quiet is not logged as said, and not tried again at every look', async () => {
    let tried = 0;
    const s = setup({}, { sendMessage: async () => { tried++; return { recorded: true, byOwner: true }; } });
    s.seen.alive = false;
    await s.minutes(60);
    expect(tried).toBe(1);
    expect(s.status().lastEmits).toEqual([]);
  });

  it('and whose message found no room among others is told ten minutes later, once', async () => {
    let tried = 0;
    const s = setup({}, { sendMessage: async () => ({ recorded: ++tried === 1 }) });
    s.seen.alive = false;
    await s.minutes(20);
    expect(tried).toBe(1);
    expect(s.status().lastEmits).toEqual([]);
    await s.minutes(60);
    expect(tried).toBe(2);
    expect(s.status().lastEmits).toHaveLength(1);
  });

  it('that stops in the night is told once, at eight in the morning, also after a server restart', async () => {
    // The clock of the test starts at 9 in the evening.
    const hour = (ms: number) => (21 + Math.floor((ms / MIN - 1000) / 60)) % 24;
    const s = setup(undefined, { localHour: hour });
    s.seen.alive = false;
    await s.minutes(300);
    s.restartServer();
    await s.minutes(359);
    expect(s.sent).toEqual([]);
    await s.minutes(2);
    expect(s.sent).toEqual([RUN_STOPPED_NOTICE]);
    await s.minutes(24 * 60);
    expect(s.sent).toHaveLength(1);
  });

  it('is told a second time only after it was alive in between', async () => {
    const s = setup();
    s.seen.alive = false;
    await s.minutes(60);
    s.seen.alive = true;
    await s.minutes(60);
    s.seen.alive = false;
    await s.minutes(60);
    expect(s.sent).toEqual([RUN_STOPPED_NOTICE, RUN_STOPPED_NOTICE]);
  });

  it('is not told while a restart is still being tried, but is told when that takes forty minutes', async () => {
    const s = setup();
    s.seen.alive = false;
    s.seen.restarting = true;
    await s.minutes(40);
    expect(s.sent).toEqual([]);
    await s.minutes(1);
    expect(s.sent).toEqual([RUN_STOPPED_NOTICE]);
  });

  it('is not told again when the conversation already heard that the session was ended', async () => {
    const s = setup();
    s.seen.alive = false;
    s.seen.history.push({ fromUser: false, at: s.at.now, text: "I had to stop here before I was finished, because I had got stuck. Write anything here and I'll carry on." });
    await s.minutes(200);
    expect(s.sent).toEqual([]);
  });

  it('waits until our last message is thirty minutes old; what the person writes does not count', async () => {
    const s = setup();
    s.seen.alive = false;
    s.seen.history.push({ fromUser: false, at: s.at.now, text: 'A made-up answer.' });
    await s.minutes(30);
    expect(s.sent).toEqual([]);
    s.seen.history.push({ fromUser: true, at: s.at.now, text: 'A made-up question.' });
    await s.minutes(1);
    expect(s.sent).toHaveLength(1);
  });

  it('is still told once when the history cannot be read', async () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    try {
      const s = setup(undefined, { getTopicHistory: () => { throw new Error('history-read-failed'); } });
      s.seen.alive = false;
      await s.minutes(100);
      expect(s.sent).toHaveLength(1);
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'AutonomousProgressHeartbeat.history', internalOnly: true }));
    } finally { report.mockRestore(); }
  });

  it('is told later when the first send fails', async () => {
    const texts: string[] = [];
    let works = false;
    const s = setup(undefined, { sendMessage: async (_topic, text) => { if (!works) throw new Error('no connection'); texts.push(text); } });
    s.seen.alive = false;
    await s.minutes(20);
    works = true;
    await s.minutes(20);
    expect(texts).toEqual([RUN_STOPPED_NOTICE]);
  });

  it('waits for another voice in the conversation, and gives the turn back', async () => {
    const s = setup();
    s.seen.alive = false;
    expect(s.proxy.tryAcquire(TOPIC, 'presence-proxy')).toBe(true);
    await s.minutes(20);
    expect(s.sent).toEqual([]);
    s.proxy.release(TOPIC, 'presence-proxy');
    await s.minutes(1);
    expect(s.sent).toHaveLength(1);
    expect(s.proxy.currentHolder(TOPIC)).toBeNull();
  });
});

describe('several runs that stop together', () => {
  const several = (count: number, over: Partial<AutonomousHeartbeatDeps> = {}) => {
    const together: number[][] = [];
    const topics = Array.from({ length: count }, (_, i) => TOPIC + i);
    const s = setup(undefined, {
      listActiveAutonomousRuns: () => topics.map((topicId) => ({ topicId, sessionName: `demo-${topicId}`, remainingSeconds: 3600 })),
      getRunMarkers: (topicId) => ({ movedTo: null, moveSuspended: false, startedAtMs: 0, runId: `run-${topicId}` }),
      getTopicHistory: () => [],
      tellTogether: async (ids) => { together.push(ids); },
      ...over,
    });
    s.seen.alive = false;
    return { ...s, topics, together };
  };

  it('four are ONE message for all of them, once, also after a server restart; three stay in their own conversations', async () => {
    const four = several(4);
    await four.minutes(60);
    four.restartServer();
    await four.minutes(60);
    expect(four.together).toEqual([four.topics]);
    expect(four.sent).toEqual([]);
    const three = several(3);
    await three.minutes(60);
    expect(three.together).toEqual([]);
    expect(three.sent).toHaveLength(3);
  });

  it('are not told again when the notifier of ended sessions has told them, also while its notice waits for the morning', async () => {
    const at = { now: 1000 * MIN };
    const waiting: string[] = [];
    const notifier = new ReapNotifier({ resolveTopic: (name) => Number(name.slice(5)), mainConversation: () => 1, send: async () => {}, enqueueNotice: (n) => { waiting.push(n.text); return true; }, now: () => at.now });
    const s = several(2, { toldAt: (id) => notifier.toldAt(id) });
    for (const id of s.topics) notifier.onReaped({ session: { name: `demo-${id}`, tmuxSession: `demo-${id}` }, reason: 'quota-shed', midWork: true });
    await s.minutes(5);
    at.now += 5 * MIN;
    await notifier.flush();
    await s.minutes(200);
    expect(waiting).toHaveLength(2);
    expect([s.together, s.sent]).toEqual([[], []]);
  });

  it.each([['one message for four', 4], ['the notice in one conversation', 1]])('%s that was neither put in line nor sent does not count as told', async (_name, count) => {
    const at = { now: 1000 * MIN };
    const down = { store: true };
    const heard: string[] = [];
    const say = async (text: string) => { if (down.store) throw new Error('no connection'); heard.push(text); };
    const notifier = new ReapNotifier({ resolveTopic: (name) => Number(name.slice(5)), mainConversation: () => 1, now: () => at.now,
      enqueueNotice: (n) => { if (down.store) return false; heard.push(n.text); return true; }, send: (_topic, text) => say(text) });
    const s = several(count, { toldAt: (id) => notifier.toldAt(id), tellTogether: (ids) => notifier.tellTogether(ids), sendMessage: (_topic, text) => say(text) });
    for (const id of s.topics) notifier.onReaped({ session: { name: `demo-${id}`, tmuxSession: `demo-${id}` }, reason: 'quota-shed', midWork: true });
    at.now += 5 * MIN;
    await notifier.flush();
    await s.minutes(60);
    expect(heard).toEqual([]);
    expect(s.topics.map((id) => notifier.toldAt(id))).toEqual(s.topics.map(() => null));
    down.store = false;
    await s.minutes(60);
    expect(heard).toHaveLength(1);
  });
});

describe('what is not a stop to tell', () => {
  it('a pause somebody asked for, a run another machine owns, a run that was ended, and a failed look', async () => {
    const paused = setup();
    paused.seen.alive = false;
    paused.seen.paused = true;
    await paused.minutes(100);
    const elsewhere = setup(undefined, { isLocalTopicOwner: () => false });
    elsewhere.seen.alive = false;
    await elsewhere.minutes(100);
    const ended = setup();
    ended.seen.alive = false;
    ended.seen.markers = { ...ended.seen.markers, stopped: true };
    await ended.minutes(100);
    const unread = setup(undefined, { isSessionAlive: () => { throw new Error('no answer'); } });
    await unread.minutes(100);
    expect([paused, elsewhere, ended, unread].map((s) => s.sent)).toEqual([[], [], [], []]);
  });

  it('a move to another computer that did not finish is told by its confirmed owner, once', async () => {
    const move = { movedTo: 'm_destination', moveSuspended: true, startedAtMs: 0, runId: 'run-1' };
    const owner = setup(undefined, { isLocalTopicOwner: () => true });
    owner.seen.markers = move;
    await owner.minutes(200);
    expect(owner.sent).toEqual([RUN_MOVE_UNFINISHED_NOTICE]);
    const unknown = setup(undefined, { isLocalTopicOwner: () => null });
    unknown.seen.markers = move;
    await unknown.minutes(200);
    expect(unknown.sent).toEqual([]);
  });
});

describe('the setting', () => {
  it('is on without a setting, and obeys a no and a dry run', async () => {
    const run = async (cfg: AutonomousHeartbeatConfig) => { const s = setup(cfg); s.seen.alive = false; await s.minutes(100); return s; };
    expect((await run({})).sent).toHaveLength(1);
    const off = await run({ enabled: false });
    expect(off.sent).toEqual([]);
    expect(off.status().enabled).toBe(false);
    const dry = await run({ dryRun: true });
    expect(dry.sent).toEqual([]);
    expect(dry.status().lastEmits).toMatchObject([{ topicId: TOPIC, dryRun: true }]);
  });

  it('is read at each look, without a restart', async () => {
    let live: AutonomousHeartbeatConfig = { enabled: false };
    const s = setup({}, { getConfig: () => live });
    s.seen.alive = false;
    await s.minutes(50);
    expect(s.sent).toEqual([]);
    live = {};
    await s.minutes(50);
    expect(s.sent).toHaveLength(1);
  });
});
