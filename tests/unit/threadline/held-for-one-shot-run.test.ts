/**
 * A message for a conversation whose session is a one-shot run (S1550). Such a run never reads what
 * is typed into its window, so nothing is typed: the message waits until the run has ended, then the
 * conversation is started once with everything that waited. "Queued" is not reported as delivered.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ThreadlineRouter, type RelayMessageContext, type ThreadlineHandleResult } from '../../../src/threadline/ThreadlineRouter.js';
import { outcomeFromRouterResult } from '../../../src/threadline/InboundIdLedger.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import type { MessageEnvelope } from '../../../src/messaging/types.js';

interface Holding {
  keepHeldMessages?(o: Record<string, unknown>): void;
  lookAtHeldMessages?(): Promise<void>;
  holdsMessagesFor?(threadId: string): boolean;
}
type Router = ThreadlineRouter & Holding;
const THREAD = 'thread-blue';
const HOUR = 60 * 60 * 1000;

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'held-run-')); });
afterEach(() => {
  vi.useRealTimers();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/held-for-one-shot-run.test.ts' });
});

const message = (id: string, body = `text ${id}`): MessageEnvelope => ({
  message: {
    id, threadId: THREAD, body, subject: 'Garden plan', type: 'query', priority: 'medium',
    from: { agent: 'peer-a', session: 'relay', machine: 'relay' }, to: { agent: 'local', session: 'best', machine: 'local' },
    createdAt: new Date().toISOString(),
  },
} as unknown as MessageEnvelope);

const from = (over: Partial<RelayMessageContext> = {}): RelayMessageContext => ({
  trust: { kind: 'verified', senderFingerprint: 'peer-a' }, senderFingerprint: 'peer-a', senderName: 'Peer A', trustLevel: 'trusted', ...over,
});

/** One "world": sessions, records and the started prompts outlive a router, as they outlive a server restart. */
function world() {
  const entries = new Map<string, Record<string, unknown>>([[THREAD, {
    uuid: 'uuid-1', sessionName: 'run-0', remoteAgent: 'peer-a', subject: 'Garden plan', state: 'active', messageCount: 1, pinned: false,
  }]]);
  const oneShot = new Set(['run-0']);
  const clock = { now: Date.parse('2026-01-05T10:00:00Z') };
  const map = {
    get: (id: string) => entries.get(id) ?? null,
    save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
    getBySessionName: (name: string) => [...entries].filter(([, e]) => e.sessionName === name).map(([threadId, entry]) => ({ threadId, entry, conversationState: 'open' })),
    getBySessionUuid: () => [], listActive: () => [],
  };
  let n = 0;
  const evaluate = vi.fn(async (_request: { context: string }) => {
    n += 1;
    oneShot.add(`run-${n}`);
    return { approved: true, sessionId: `id-${n}`, tmuxSession: `run-${n}`, reason: 'ok' } as Record<string, unknown>;
  });
  const handleDenial = vi.fn();
  const deliverToSession = vi.fn(async (_session: string, _envelope: MessageEnvelope): Promise<Record<string, unknown>> => ({ success: true, phase: 'delivered', shouldRetry: false }));
  const problems: unknown[] = [];
  const windowGone = { value: false };
  const router = (): Router => {
    const r: Router = new ThreadlineRouter(
      { getThread: async () => null } as never, { evaluate, handleDenial } as never, map as never, {} as never,
      { localAgent: 'local', localMachine: 'here' },
      { deliverToSession, isOneShotRun: (name: string) => oneShot.has(name) } as never, undefined, () => clock.now,
    );
    r.keepHeldMessages?.({ stateDir: dir, isWindowGone: () => windowGone.value, onProblem: (p: unknown) => problems.push(p), lookEveryMs: 3_600_000 });
    return r;
  };
  const end = (r: Router, name: string, uuid = 'uuid-1') => { oneShot.delete(name); r.onSessionComplete(name, uuid); };
  const prompts = () => evaluate.mock.calls.map(([q]) => q.context);
  return { entries, oneShot, clock, evaluate, handleDenial, deliverToSession, problems, windowGone, router, end, prompts };
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const expectHeld = (r: ThreadlineHandleResult) => {
  expect(r).toMatchObject({ handled: true, accepted: true, delivered: false, queued: true, sessionName: 'run-0', path: 'held' });
};

describe('a one-shot run is working', () => {
  it('nothing is typed, the answer is not "delivered", and after its end the conversation starts once with the text', async () => {
    const w = world(); const r = w.router();
    const answer = await r.handleInboundMessage(message('m1', 'please water the beans'), from());
    expect(w.deliverToSession).not.toHaveBeenCalled();
    expect(w.evaluate).not.toHaveBeenCalled();
    expectHeld(answer);
    expect(outcomeFromRouterResult(answer)).toEqual({ kind: 'handed-off', path: 'held' });

    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.evaluate.mock.calls[0][0]).toMatchObject({ resumeSessionId: 'uuid-1' });
    expect(w.prompts()[0]).toContain('please water the beans');
    await expect(answer.deliveryPending).resolves.toEqual({ delivered: true, reason: 'started-after-run' });
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(r.holdsMessagesFor?.(THREAD)).toBe(false);
  });

  it('three messages go out together in one start, in their order', async () => {
    const w = world(); const r = w.router();
    for (const id of ['m1', 'm2', 'm3']) expectHeld(await r.handleInboundMessage(message(id), from()));
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    const at = ['text m1', 'text m2', 'text m3'].map((t) => w.prompts()[0].indexOf(t));
    expect(at[0]).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('a server restart between the message and the end of the run loses nothing', async () => {
    const w = world();
    await w.router().handleInboundMessage(message('m1', 'survives the restart'), from());
    const after = w.router();
    await after.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).not.toHaveBeenCalled();
    w.oneShot.delete('run-0');
    await after.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.prompts()[0]).toContain('survives the restart');
  });

  it('a repeat of the same message while it waits starts nothing and is carried once', async () => {
    const w = world(); const r = w.router();
    const first = await r.handleInboundMessage(message('m1', 'only once'), from());
    const again = await r.handleInboundMessage(message('m1', 'only once'), from());
    expectHeld(first); expectHeld(again);
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.prompts()[0].split('only once')).toHaveLength(2);
    await expect(again.deliveryPending).resolves.toMatchObject({ delivered: true });
  });

  it('the run ends while the message is being written down: it still starts, once', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.oneShot.delete('run-0'); // over, and nobody has said so yet
    expectHeld(await r.handleInboundMessage(message('m2'), from()));
    await settle();
    r.onSessionComplete('run-0', 'uuid-1'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.prompts()[0]).toMatch(/text m1[\s\S]*text m2/);
  });

  it('an error in the start that follows at once is caught, and the next look starts the message', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.oneShot.delete('run-0');
    w.evaluate.mockRejectedValueOnce(new Error('no answer from the start'));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      await r.handleInboundMessage(message('m2'), from());
      await settle();
      await new Promise((resolve) => setTimeout(resolve, 20));
    } finally { process.off('unhandledRejection', unhandled); }
    expect(unhandled).not.toHaveBeenCalled();
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(2);
    expect(w.prompts()[1]).toMatch(/text m1[\s\S]*text m2/);
  });

  it('an injection that would fail cannot lead to a start beside the run', async () => {
    const w = world(); const r = w.router();
    w.deliverToSession.mockRejectedValue(new Error('no terminal'));
    expectHeld(await r.handleInboundMessage(message('m1'), from()));
    expect(w.evaluate).not.toHaveBeenCalled();
  });
});

describe('the start is refused or cut off', () => {
  it('a refused start keeps the messages in the hold only, and the next look starts them', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.evaluate.mockResolvedValueOnce({ approved: false, reason: 'Cooldown: 20s remaining' });
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.evaluate.mock.calls[0][0]).toMatchObject({ keptByCaller: true });
    expect(w.handleDenial).not.toHaveBeenCalled();
    expect(r.holdsMessagesFor?.(THREAD)).toBe(true);
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(2);
    expect(w.prompts()[1]).toContain('text m1');
    expect(r.holdsMessagesFor?.(THREAD)).toBe(false);
  });

  it('a server that stopped right after the start does not start the same messages again', async () => {
    const w = world(); const r = w.router();
    expectHeld(await r.handleInboundMessage(message('m1'), from()));
    const file = path.join(dir, 'threadline', 'held-for-run.json');
    let atTheStart = '';
    const start = w.evaluate.getMockImplementation()!;
    w.evaluate.mockImplementation((q) => { atTheStart = fs.readFileSync(file, 'utf8'); return start(q); });
    w.end(r, 'run-0'); await settle();
    fs.writeFileSync(file, atTheStart); // the removal never reached the disk
    const after = w.router();
    expect(after.holdsMessagesFor?.(THREAD)).toBe(true);
    await after.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(after.holdsMessagesFor?.(THREAD)).toBe(false);
  });
});

describe('a message that arrives while the held ones are being started', () => {
  it.each([['approved', 1], ['refused', 0]] as const)('is not lost when that start is %s', async (_what, runs) => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    const start = w.evaluate.getMockImplementation()!;
    let go = (): void => {};
    w.evaluate.mockImplementationOnce(async (q) => {
      await new Promise<void>((resolve) => { go = resolve; });
      return runs === 1 ? start(q) : { approved: false, reason: 'Cooldown: 20s remaining' };
    });
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1); // under way

    const late = [r.handleInboundMessage(message('m2'), from()), r.handleInboundMessage(message('m3'), from())];
    await settle();
    go();
    for (const answer of await Promise.all(late)) expect(answer).toMatchObject({ accepted: true, delivered: false, queued: true, path: 'held' });
    if (runs === 1) {
      await settle();
      expect(w.evaluate).toHaveBeenCalledTimes(1); // nothing beside the new run
      w.end(r, 'run-1');
    }
    await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(2);
    expect(w.prompts()[1]).toMatch(/text m2[\s\S]*text m3/);
    expect(w.prompts()[1].includes('text m1')).toBe(runs === 0);
    expect(r.holdsMessagesFor?.(THREAD)).toBe(false);
  });
});

describe('the end of the run is never reported', () => {
  it('its window is gone at two looks in a row: the messages start', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.windowGone.value = true;
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).not.toHaveBeenCalled(); // one failed question proves nothing
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
  });

  it('after 24 hours the wait ends: nothing is typed or started, and it is reported once', async () => {
    const w = world(); const r = w.router();
    const answer = await r.handleInboundMessage(message('m1'), from());
    w.clock.now += 24 * HOUR - 1;
    await r.lookAtHeldMessages?.();
    expect(w.problems).toEqual([]);
    w.clock.now += 1;
    await r.lookAtHeldMessages?.(); await r.lookAtHeldMessages?.(); await settle();
    expect(w.problems).toEqual([{ kind: 'too-long', messages: 1 }]);
    expect(w.deliverToSession).not.toHaveBeenCalled();
    expect(w.evaluate).not.toHaveBeenCalled();
    await expect(answer.deliveryPending).resolves.toEqual({ delivered: false, reason: 'held-too-long' });
  });
});

describe('messages of different age', () => {
  it('only the one that waited 24 hours stops waiting; a younger one still starts', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.clock.now += 24 * HOUR - 60_000;
    await r.handleInboundMessage(message('m2'), from());
    w.clock.now += 60_000;
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.problems).toEqual([{ kind: 'too-long', messages: 1 }]);
    expect(r.holdsMessagesFor?.(THREAD)).toBe(true);
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.prompts()[0]).toContain('text m2');
    expect(w.prompts()[0]).not.toContain('text m1');
  });

  it('a message that turns 24 hours old while it is being started takes no younger one with it', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    w.clock.now += 24 * HOUR - 1;
    await r.handleInboundMessage(message('m2'), from({ trustLevel: 'untrusted' })); // never shares a start with m1
    const start = w.evaluate.getMockImplementation()!;
    let go = (): void => {};
    w.evaluate.mockImplementationOnce(async (q) => { await new Promise<void>((resolve) => { go = resolve; }); return start(q); });
    w.end(r, 'run-0'); await settle();
    w.clock.now += 1;
    await r.lookAtHeldMessages?.();
    go(); await settle();
    expect(w.problems).toEqual([]);
    expect(r.holdsMessagesFor?.(THREAD)).toBe(true);
    w.end(r, 'run-1'); await settle();
    expect(w.prompts()[1]).toContain('text m2');
  });
});

describe('a look over two conversations', () => {
  it('goes by what waits now, not by what waited before the first start', async () => {
    const w = world(); const r = w.router();
    const other = (id: string): MessageEnvelope => { const m = message(id); m.message.threadId = 'thread-green'; return m; };
    w.entries.set('thread-green', { ...w.entries.get(THREAD)!, uuid: 'uuid-2', sessionName: 'green-0' });
    w.oneShot.add('green-0');
    await r.handleInboundMessage(message('m1'), from());
    await r.handleInboundMessage(other('b1'), from());
    w.clock.now += 24 * HOUR - 1;
    const start = w.evaluate.getMockImplementation()!;
    let go = (): void => {};
    w.evaluate.mockImplementationOnce(async (q) => { await new Promise<void>((resolve) => { go = resolve; }); return start(q); });
    w.oneShot.delete('run-0');
    const look = r.lookAtHeldMessages?.(); await settle(); // stands at the start of the first one

    w.end(r, 'green-0', 'uuid-2'); await settle(); // b1 goes out, and b2 lines up behind its run
    const late = await r.handleInboundMessage(other('b2'), from());
    w.clock.now += 1;
    go(); await look; await settle();
    expect(late).toMatchObject({ path: 'held', sessionName: 'run-1' });
    expect(w.problems).toEqual([]);
    expect(w.evaluate).toHaveBeenCalledTimes(2);
    expect(r.holdsMessagesFor?.('thread-green')).toBe(true);
    w.end(r, 'run-1', 'uuid-2'); await settle();
    expect(w.prompts()[2]).toContain('text b2');
  });
});

describe('who speaks stays with each message', () => {
  it('a less trusted message never shares the frame of a trusted one: it waits for the next run', async () => {
    const w = world(); const r = w.router();
    const lower = from({ trust: { kind: 'plaintext-tofu', senderFingerprint: 'peer-a' }, trustLevel: 'untrusted' });
    await r.handleInboundMessage(message('m1'), from());
    await r.handleInboundMessage(message('m2'), lower);
    w.end(r, 'run-0'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(w.prompts()[0]).toContain('text m1');
    expect(w.prompts()[0]).not.toContain('text m2');
    expect(r.holdsMessagesFor?.(THREAD)).toBe(true);
    w.end(r, 'run-1'); await settle();
    expect(w.evaluate).toHaveBeenCalledTimes(2);
    expect(w.prompts()[1]).toContain('text m2');
    expect(w.prompts()[1]).toMatch(/untrusted/i);
  });
});

describe('the conversation has an interactive session by now', () => {
  const lower = from({ trust: { kind: 'plaintext-tofu', senderFingerprint: 'peer-a' }, trustLevel: 'untrusted' });
  const nowIn = (w: ReturnType<typeof world>, name: string) => { w.entries.set(THREAD, { ...w.entries.get(THREAD)!, sessionName: name }); };

  it('messages of different trust go into it one after the other, and nothing is started beside it', async () => {
    const w = world(); const r = w.router();
    await r.handleInboundMessage(message('m1'), from());
    await r.handleInboundMessage(message('m2'), lower);
    nowIn(w, 'window-x');
    w.end(r, 'run-0'); await settle();
    await r.lookAtHeldMessages?.(); await settle();
    expect(w.deliverToSession.mock.calls.map(([session]) => session)).toEqual(['window-x', 'window-x']);
    expect(w.deliverToSession.mock.calls.map(([, e]) => /text m\d/.exec(e.message.body)?.[0])).toEqual(['text m1', 'text m2']);
    expect(w.evaluate).not.toHaveBeenCalled();
    expect(r.holdsMessagesFor?.(THREAD)).toBe(false);
  });

  it('a stop of the server between the mark and the typing loses nothing: the message goes out after it', async () => {
    const w = world(); const r = w.router();
    expectHeld(await r.handleInboundMessage(message('m1'), from()));
    nowIn(w, 'window-x');
    const file = path.join(dir, 'threadline', 'held-for-run.json');
    let atTheMark = '';
    w.deliverToSession.mockImplementationOnce(async () => { atTheMark = fs.readFileSync(file, 'utf8'); return { success: true, phase: 'delivered', shouldRetry: false }; });
    w.end(r, 'run-0'); await settle();
    w.deliverToSession.mockClear(); // that typing never happened: the server had stopped before it
    fs.writeFileSync(file, atTheMark);
    const after = w.router();
    await after.lookAtHeldMessages?.(); await settle();
    expect(w.deliverToSession).toHaveBeenCalledTimes(1);
    expect(w.deliverToSession.mock.calls[0][1].message.body).toContain('text m1');
  });
});

describe('an interactive session', () => {
  it('gets the message at once, as before', async () => {
    const w = world(); const r = w.router();
    w.oneShot.clear();
    const answer = await r.handleInboundMessage(message('m1'), from());
    expect(w.deliverToSession).toHaveBeenCalledTimes(1);
    expect(answer).toMatchObject({ accepted: true, delivered: true, injected: true, path: 'live' });
  });

  it('that only queued the text is not reported as delivered, and nobody sends it a second time', async () => {
    const w = world(); const r = w.router();
    w.oneShot.clear();
    w.deliverToSession.mockResolvedValue({ success: true, phase: 'delivered', shouldRetry: false, queuedNotTyped: true });
    const answer = await r.handleInboundMessage(message('m1'), from());
    expect(answer).toMatchObject({ handled: true, accepted: true, delivered: false, queued: true, injected: false, path: 'live' });
    expect(w.evaluate).not.toHaveBeenCalled();
    expect(r.holdsMessagesFor?.(THREAD) ?? false).toBe(false);
  });

  it('whose injection fails is resumed, as before', async () => {
    const w = world(); const r = w.router();
    w.oneShot.clear();
    w.deliverToSession.mockResolvedValue({ success: false, phase: 'queued', failureReason: 'Session not alive', shouldRetry: true });
    expect(await r.handleInboundMessage(message('m1'), from())).toMatchObject({ delivered: true, resumed: true, path: 'cold' });
  });
});

describe('the regular look', () => {
  it('runs only while something is held', async () => {
    vi.useFakeTimers();
    const w = world(); const r = w.router();
    expect(vi.getTimerCount()).toBe(0);
    await r.handleInboundMessage(message('m1'), from());
    expect(vi.getTimerCount()).toBe(1);
    w.oneShot.delete('run-0');
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(w.evaluate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
