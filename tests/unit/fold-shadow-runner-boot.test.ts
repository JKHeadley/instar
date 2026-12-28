/**
 * Unit — the shadow runner's trigger wiring (context-budget-layered-summaries
 * §16 Phase 2; slice P2-4b). A rest after a topic session's `Stop` event triggers one run;
 * the handoff turn's own `Stop` is routed to the waiting runner (never a second
 * fold); one fold per machine at a time; switch off ⇒ nothing; a non-topic or
 * non-Claude session ⇒ nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { projectNativeHookEvent } from '../../src/monitoring/NativeHookEvents.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Estimate = { status: string; reason?: string; savingPerTurn?: number; expectedRemainingTurns?: number };
let estimate: ((s: unknown, jsonl: string | null) => Estimate) | null = null;
const runs: Array<{ topicKey: string }> = [];
let release: (() => void) | null = null;
let awaitedReply: string | null | undefined;

vi.mock('../../src/monitoring/foldShadowRunner.js', () => ({
  runShadowFoldOnStop: async (deps: { estimate: typeof estimate; session: { awaitTurnEnd: (s: unknown, ms: number, tick: () => void) => Promise<string | null> } }, s: { topicKey: string }) => {
    estimate = deps.estimate;
    runs.push({ topicKey: s.topicKey });
    awaitedReply = await deps.session.awaitTurnEnd(s, 60_000, () => undefined);
    await new Promise<void>((r) => { release = r; });
    return null;
  },
}));

import { startShadowFoldRunner, RUNNER_REST_MS, type ShadowRunnerBootDeps } from '../../src/monitoring/foldShadowRunnerBoot.js';

function harness(o: { enabled?: boolean; transcript?: string; restMs?: number; sessionsThrow?: () => boolean } = {}) {
  let cb: ((p: Record<string, unknown>) => void) | null = null;
  const sessions = [
    { id: 'live-a', tmuxSession: 'echo-1', telegramTopicId: 1, claudeSessionId: 'c-a', framework: 'claude-code' },
    { id: 'live-b', tmuxSession: 'echo-2', telegramTopicId: 2, claudeSessionId: 'c-b', framework: 'claude-code' },
    { id: 'codex-c', tmuxSession: 'echo-3', telegramTopicId: 3, claudeSessionId: 'c-c', framework: 'codex-cli' },
    { id: 'job-d', tmuxSession: 'job-4', claudeSessionId: 'c-d', framework: 'claude-code' },
  ];
  const d = {
    stateDir: '/tmp/none', enabled: () => o.enabled ?? true, sessions: () => { if (o.sessionsThrow?.()) throw new RangeError('no free file handle'); return sessions; }, transcriptPath: () => o.transcript ?? null, restMs: o.restMs ?? 0,
    onStop: (f: (p: Record<string, unknown>) => void) => { cb = f; return () => { cb = null; }; },
    // The ledger of a busy agent: it has not read this conversation for a while.
    base: { packetTokens: () => 2_000, ledger: { liveContextTokens: () => 9_000, lagging: () => true, turnsLastHour: () => 0 } } as unknown as ShadowRunnerBootDeps['base'],
  } as unknown as ShadowRunnerBootDeps;
  const h = startShadowFoldRunner(d);
  return { h, stop: (iid: string, msg?: string) => cb?.({ instar_session_id: iid, ...(msg ? { last_assistant_message: msg } : {}) }), unsubscribed: () => cb === null };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { runs.length = 0; release = null; awaitedReply = undefined; });

describe('startShadowFoldRunner', () => {
  it('a topic session\'s Stop runs one fold; its own next Stop is the handoff reply, never a second fold', async () => {
    const { h, stop } = harness();
    stop('live-a');
    await tick();
    expect(runs).toEqual([{ topicKey: '1' }]);
    expect(h.status().inFlight).toBe('1');
    stop('live-a', '{"schema":"fold-handoff/1"}'); // the handoff turn ends
    await tick();
    expect(awaitedReply).toBe('{"schema":"fold-handoff/1"}');
    expect(runs).toHaveLength(1);
  });

  it('one fold per machine at a time: another topic\'s Stop while one runs is ignored, never queued', async () => {
    const { h, stop } = harness();
    stop('live-a');
    await tick();
    stop('live-b');
    await tick();
    expect(runs).toEqual([{ topicKey: '1' }]);
    stop('live-a', 'reply'); await tick();
    release!(); await tick(); await tick();
    expect(h.status().inFlight).toBeNull();
    stop('live-b'); await tick();
    expect(runs.map((r) => r.topicKey)).toEqual(['1', '2']);
  });

  it('switch off, a Codex session, a job without a topic, or an unknown session ⇒ nothing', async () => {
    const off = harness({ enabled: false });
    off.stop('live-a'); await tick();
    const on = harness();
    on.stop('codex-c'); on.stop('job-d'); on.stop('nobody'); on.stop(''); await tick();
    expect(runs).toEqual([]);
  });

  it('stop() unsubscribes and releases a waiting runner', async () => {
    const { h, stop, unsubscribed } = harness();
    stop('live-a'); await tick();
    h.stop();
    await tick();
    expect(awaitedReply).toBeNull();
    expect(unsubscribed()).toBe(true);
  });
});

describe('the handoff as the real turn end delivers it', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const x of dirs.splice(0)) SafeFsExecutor.safeRmSync(x, { recursive: true, force: true, operation: 'tests/unit/fold-shadow-runner-boot.test.ts' }); });
  const answer = JSON.stringify({ schema: 'fold-handoff/1', finished: [], stillNeeded: [{ text: 'Keep the blue boat ready. '.repeat(40), origin: 'user' }], openThreads: [], nextStep: 'Paint it.', background: 'none', decisions: [] });
  const entry = (text: string, at = Date.now()) => `${JSON.stringify({ type: 'assistant', timestamp: new Date(at).toISOString(), message: { content: [{ type: 'text', text }] } })}\n`;
  const file = () => { const x = fs.mkdtempSync(path.join(os.tmpdir(), 'fold-reply-')); dirs.push(x); const f = path.join(x, 't.jsonl'); fs.writeFileSync(f, ''); return f; };
  /** What the server's hook route makes of a Stop event. */
  const delivered = (text: string) => projectNativeHookEvent({ hook_event_name: 'Stop', session_id: 'c-a', last_assistant_message: text }, { instarSessionId: 'live-a' }).event!.last_assistant_message as string;

  it('the event carries only the end of the answer; the runner gets the whole answer from the transcript', async () => {
    const f = file();
    const { stop } = harness({ transcript: f });
    stop('live-a'); await tick();
    fs.appendFileSync(f, entry(answer, Date.now() - 3_600_000).replace('blue boat', 'old boat')); // an earlier fold's answer never counts
    fs.appendFileSync(f, entry(answer));
    fs.appendFileSync(f, entry('The note is written.'));
    expect(delivered(answer).length).toBe(200);
    stop('live-a', delivered(answer));
    await vi.waitFor(() => expect(awaitedReply).toBe(answer));
  });

  it('an answer that reaches the transcript a moment after the turn end is still read', async () => {
    const f = file();
    const { stop } = harness({ transcript: f });
    stop('live-a'); await tick();
    stop('live-a', delivered(answer));
    await tick(); await tick();
    fs.appendFileSync(f, entry(answer));
    await vi.waitFor(() => expect(awaitedReply).toBe(answer), { timeout: 10_000 });
  }, 20_000);

  it('no handoff in the transcript: the event text goes to the parser, which refuses it', async () => {
    const f = file();
    const { stop } = harness({ transcript: f });
    stop('live-a'); await tick();
    fs.appendFileSync(f, entry('I would rather not.'));
    stop('live-a', 'I would rather not.');
    await vi.waitFor(() => expect(awaitedReply).toBe('I would rather not.'), { timeout: 10_000 });
  }, 20_000);
});

describe('size and pace of the conversation, from its own transcript', () => {
  const now = Date.now();
  const usage = (read: number) => ({ input_tokens: 3, cache_read_input_tokens: read - 1_003, cache_creation_input_tokens: 1_000, output_tokens: 500 });
  const answer = (id: string, read: number, minutesAgo = 1, more: object = {}) => JSON.stringify({ type: 'assistant', requestId: id, timestamp: new Date(now - minutesAgo * 60_000).toISOString(), message: { usage: usage(read) }, ...more });
  const compacted = JSON.stringify({ type: 'system', subtype: 'compact_boundary' });
  const estimateOf = async (lines: string[] | null) => {
    const { h, stop } = harness();
    stop('live-a'); await tick();
    const e = estimate!({ topicKey: '1', claudeSessionId: 'c-a' }, lines && lines.join('\n'));
    h.stop();
    return e;
  };

  it('the newest answer gives the size, also while the token ledger is behind; an answer in two rows counts once, one of two hours ago does not', async () => {
    const e = await estimateOf([answer('r0', 90_000, 120), answer('r1', 100_000, 30), answer('r1', 100_000, 30), answer('r2', 202_000)]);
    expect(e).toMatchObject({ status: 'ok', savingPerTurn: 20_000, expectedRemainingTurns: 2 });
  });

  it('after a compaction only a later answer counts', async () => {
    expect(await estimateOf([answer('r1', 300_000), compacted])).toEqual({ status: 'unknown', reason: 'size-unknown' });
    expect(await estimateOf([answer('r1', 300_000), compacted, answer('r2', 52_000)])).toMatchObject({ status: 'ok', savingPerTurn: 5_000 });
  });

  it('a helper\'s answer, a notice without tokens and a torn line are not the size', async () => {
    const e = await estimateOf([answer('r1', 202_000), answer('r2', 30_000, 1, { isSidechain: true }), answer('r3', 0, 1, { message: { usage: { input_tokens: 0 } } }), '{"type":"assistant","message":{"usage"']);
    expect(e).toMatchObject({ status: 'ok', savingPerTurn: 20_000, expectedRemainingTurns: 1 });
  });

  it('no answer with a size, or no transcript, is unknown', async () => {
    expect(await estimateOf(['{"type":"user"}'])).toEqual({ status: 'unknown', reason: 'size-unknown' });
    expect(await estimateOf(null)).toEqual({ status: 'unknown', reason: 'no-transcript' });
  });
});

describe('the rest before the runner looks', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('looks 75 seconds after the last turn end; each new turn end starts the rest anew', async () => {
    vi.useFakeTimers();
    const { stop } = harness({ restMs: RUNNER_REST_MS });
    stop('live-a');
    await vi.advanceTimersByTimeAsync(60_000);
    stop('live-a');
    await vi.advanceTimersByTimeAsync(74_000);
    expect(runs).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(RUNNER_REST_MS).toBe(75_000);
    expect(runs).toEqual([{ topicKey: '1' }]);
  });

  it('stop() ends a rest that is under way', async () => {
    vi.useFakeTimers();
    const { h, stop } = harness({ restMs: RUNNER_REST_MS });
    stop('live-a');
    h.stop();
    await vi.advanceTimersByTimeAsync(80_000);
    expect(runs).toEqual([]);
  });

  it('an error when the rest is over is one warning, and the next turn end is looked at again', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let broken = true;
    const { stop } = harness({ restMs: RUNNER_REST_MS, sessionsThrow: () => broken });
    stop('live-a');
    await vi.advanceTimersByTimeAsync(75_000);
    expect(warn.mock.calls).toEqual([['[fold-shadow] Stop trigger failed: RangeError']]);
    expect(runs).toEqual([]);
    broken = false;
    stop('live-a');
    await vi.advanceTimersByTimeAsync(75_000);
    expect(runs).toEqual([{ topicKey: '1' }]);
    warn.mockRestore();
  });
});
