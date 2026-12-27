import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { setTopicNameResolver } from '../../src/messaging/shared/topicRef.js';
import { BUNDLE_WINDOW_MS, ReapNotifier, plainEnglishReason, type ReapEvent, type ReapNotifierDeps, type ReapNotifierOptions } from '../../src/monitoring/ReapNotifier.js';

const MAIN = 999;

/** A closing in the middle of work; `over` changes one thing at a time. */
function closing(topic: number | null, over: Partial<ReapEvent> = {}): ReapEvent {
  const name = topic == null ? 'loose' : `s-${topic}`;
  return { session: { name, tmuxSession: name }, reason: 'reaped-idle', disposition: 'terminal', origin: 'autonomous', midWork: true, ...over };
}

function make(over: Partial<ReapNotifierDeps> = {}, opts?: Partial<ReapNotifierOptions>) {
  const rows: Array<{ topic_id: number; text: string; next_attempt_at: string; delivery_id: string }> = [];
  const direct: Array<{ topicId: number; text: string }> = [];
  const records: Array<{ noticeId: string; topicId: number | null; outcome: string; detail?: string }> = [];
  const degraded: string[] = [];
  const n = new ReapNotifier({
    resolveTopic: (tmux) => (tmux.startsWith('s-') ? Number(tmux.slice(2)) : null),
    mainConversation: () => MAIN,
    linkFor: (id) => `https://example.test/${id}`,
    send: (topicId, text) => { direct.push({ topicId, text }); },
    enqueueNotice: (input) => { rows.push(input); return true; },
    recordNotify: (e) => { records.push(e); },
    reportDegradation: (reason) => { degraded.push(reason); },
    ...over,
  }, opts);
  return { n, rows, direct, records, degraded };
}

describe('ReapNotifier: which closing is told', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('work stopped before it was finished, with no restart in line: one notice in its own conversation', async () => {
    const { n, rows, records } = make();
    n.onReaped(closing(42));
    await n.flush();
    expect(rows).toHaveLength(1);
    expect(rows[0].topic_id).toBe(42);
    expect(rows[0].text).toBe("I had to stop here before I was finished, because nothing had moved here for a long time. I won't start again by myself. Write anything here and I'll carry on.");
    expect(records.map((r) => r.outcome)).toEqual(['enqueued']);
  });

  it('a restart with 37 dead sessions brings no message; each closing is recorded as quiet', async () => {
    const { n, rows, direct, records } = make();
    for (let i = 1; i <= 37; i++) n.onReaped(closing(i, { reason: 'boot-purge-dead', midWork: false }));
    await n.flush();
    expect([rows, direct]).toEqual([[], []]);
    expect(records).toHaveLength(37);
    expect(new Set(records.map((r) => r.outcome))).toEqual(new Set(['quiet-recorded']));
  });

  it.each<[string, Partial<ReapEvent>, Partial<ReapNotifierDeps>]>([
    ['an idle session', { midWork: false }, {}],
    ['a session at its age limit that was idle', { reason: 'age-limit', midWork: false }, {}],
    ['a scheduled job', { session: { name: 'job', tmuxSession: 's-42', jobSlug: 'nightly' } }, {}],
    ['a run that goes on by itself', { reason: 'age-limit' }, { autonomousRunActiveFor: () => ({ active: true, remainingSeconds: 60 }) }],
    ['a session whose restart is in line', {}, { resumeQueuedFor: () => true }],
  ])('%s is recorded as quiet and never put in line', async (_name, event, deps) => {
    const { n, rows, records } = make(deps);
    n.onReaped(closing(42, event));
    await n.flush();
    expect(rows).toEqual([]);
    expect(records.map((r) => [r.topicId, r.outcome])).toEqual([[42, 'quiet-recorded']]);
  });

  it('a restart that has already happened when the window ends is still not told', async () => {
    let inLine = true;
    const { n, rows } = make({ resumeQueuedFor: () => inLine });
    n.onReaped(closing(42));
    inLine = false; // the queue has started the session again and no longer lists it
    await n.flush();
    expect(rows).toEqual([]);
  });

  it('a conversation closed in the middle of a task because another machine takes it over is not told', async () => {
    const { n, rows, records } = make({ workGoesOn: (topicId) => topicId === 42 });
    n.onReaped(closing(42, { reason: 'topic 42 transferring to m_other — drain bound reached, closing mid-task' }));
    n.onReaped(closing(43));
    await n.flush();
    expect(rows.map((r) => r.topic_id)).toEqual([43]);
    expect(records.filter((r) => r.outcome === 'quiet-recorded').map((r) => [r.topicId, r.detail]))
      .toEqual([[42, 'quiet on purpose: the work goes on, here or on another machine']]);
  });

  it('a conversation that runs again when the window ends is not told', async () => {
    let running = false;
    const { n, rows } = make({ workGoesOn: () => running });
    n.onReaped(closing(42));
    running = true;
    await vi.advanceTimersByTimeAsync(BUNDLE_WINDOW_MS);
    expect(rows).toEqual([]);
  });

  it('only an age-limit closing is carried on by an active run', async () => {
    const { n, rows } = make({ autonomousRunActiveFor: () => ({ active: true }) });
    n.onReaped(closing(42, { reason: 'watchdog-stuck' }));
    await n.flush();
    expect(rows).toHaveLength(1);
  });

  it('a failed read leads to the notice, never to silence', async () => {
    const boom = () => { throw new Error('unreadable'); };
    const { n, rows } = make({ autonomousRunActiveFor: boom, resumeQueuedFor: boom, quietHoursEndAt: boom, workGoesOn: boom });
    n.onReaped(closing(42, { reason: 'age-limit' }));
    await n.flush();
    expect(rows).toHaveLength(1);
  });

  it.each([
    ['a kill-to-respawn', { disposition: 'recovery-bounce' as const }, undefined],
    ['an operator kill', { origin: 'operator' as const }, undefined],
    ['the switch off', {}, { enabled: false }],
  ])('%s leaves nothing at all', async (_name, event, opts) => {
    const { n, rows, records } = make({}, opts);
    n.onReaped(closing(42, event));
    await n.flush();
    expect([rows, records]).toEqual([[], []]);
  });
});

describe('ReapNotifier: how many messages, and where', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('three in one window stay in their own conversations', async () => {
    const { n, rows } = make();
    for (const t of [11, 12, 13]) n.onReaped(closing(t));
    await n.flush();
    expect(rows.map((r) => r.topic_id)).toEqual([11, 12, 13]);
  });

  it('four in one window become ONE message in the main conversation, naming each', async () => {
    const { n, rows } = make();
    for (const t of [11, 12, 13, 14]) n.onReaped(closing(t));
    await n.flush();
    expect(rows).toHaveLength(1);
    expect(rows[0].topic_id).toBe(MAIN);
    expect(rows[0].text).toContain('in 4 conversations');
    for (const t of [11, 12, 13, 14]) expect(rows[0].text).toContain(`topic ${t}`);
    setTopicNameResolver((id) => `🚚 Work [${id}]`);
    for (const t of [11, 12, 13, 14]) n.onReaped(closing(t));
    await n.flush();
    setTopicNameResolver(null);
    expect(rows[1].text.split('\n')).toContain('• [🚚 Work 11](https://example.test/11)');
  });

  it('four closings of which two run again are two separate notices', async () => {
    const { n, rows } = make({ workGoesOn: (topicId) => topicId > 12 });
    for (const t of [11, 12, 13, 14]) n.onReaped(closing(t));
    await n.flush();
    expect(rows.map((r) => r.topic_id)).toEqual([11, 12]);
  });

  it('a very large number is counted, not listed', async () => {
    const { n, rows } = make();
    for (let t = 1; t <= 60; t++) n.onReaped(closing(t));
    await n.flush();
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain('in 60 conversations');
    expect(rows[0].text).toContain('and 50 more');
  });

  it('several closings of one conversation are one notice', async () => {
    const { n, rows } = make();
    for (let i = 0; i < 5; i++) n.onReaped(closing(42));
    await n.flush();
    expect(rows.map((r) => r.topic_id)).toEqual([42]);
  });

  it('interrupted work without a conversation is shown to agents, not to a person', async () => {
    const tellAgents = vi.fn();
    const { n, rows, direct, records } = make({ tellAgents });
    n.onReaped(closing(null));
    await n.flush();
    expect([rows, direct]).toEqual([[], []]);
    expect(tellAgents.mock.calls).toEqual([['loose', 'reaped-idle']]);
    expect(records.map((r) => r.outcome)).toEqual(['no-topic']);
  });

  it('tells by itself when the window ends, counted from the first closing', async () => {
    const { n, rows } = make();
    n.onReaped(closing(11));
    await vi.advanceTimersByTimeAsync(BUNDLE_WINDOW_MS - 1);
    n.onReaped(closing(12));
    expect(rows).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(rows.map((r) => r.topic_id)).toEqual([11, 12]);
  });

  it('inside quiet hours a notice waits for their end', async () => {
    const end = Date.now() + 4 * 3600_000;
    const { n, rows } = make({ quietHoursEndAt: () => end });
    n.onReaped(closing(42));
    await n.flush();
    expect(rows[0].next_attempt_at).toBe(new Date(end).toISOString());
  });
});

describe('ReapNotifier: the text and the degraded paths', () => {
  it('names no session and no reason code', async () => {
    const { n, rows } = make();
    n.onReaped(closing(42, { session: { name: 'internal-name', tmuxSession: 's-42' }, reason: 'some-new-code' }));
    await n.flush();
    expect(rows[0].text).not.toContain('internal-name');
    expect(rows[0].text).not.toContain('some-new-code');
    expect(plainEnglishReason('some-new-code')).toBe('');
    expect(plainEnglishReason('quota-shed')).toBe(', because I had nearly reached my usage limit');
  });

  it.each([
    ['refuses', () => false],
    ['throws', () => { throw new Error('db locked'); }],
  ])('a store that %s leads to one direct send, recorded and reported', async (_name, enqueueNotice) => {
    const { n, direct, records, degraded } = make({ enqueueNotice });
    n.onReaped(closing(42));
    await n.flush();
    expect(direct.map((d) => d.topicId)).toEqual([42]);
    expect(records.map((r) => r.outcome)).toEqual(['enqueue-failed']);
    expect(degraded).toHaveLength(1);
  });

  it('drainEnabled:false sends directly', async () => {
    const { n, rows, direct } = make({}, { drainEnabled: false });
    n.onReaped(closing(42));
    await n.flush();
    expect(rows).toEqual([]);
    expect(direct.map((d) => d.topicId)).toEqual([42]);
  });
});
