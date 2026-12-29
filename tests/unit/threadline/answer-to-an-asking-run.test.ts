/**
 * An answer belongs to the one-shot run that asked (S1585). The run is remembered when it asks on a
 * new conversation: while it works the answer waits, after its end the run goes on with it. A topic's
 * session that is a one-shot run gets nothing typed either.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ThreadlineRouter, type RelayMessageContext } from '../../../src/threadline/ThreadlineRouter.js';
import { TopicLinkageHandler } from '../../../src/threadline/TopicLinkageHandler.js';
import { createThreadlineTopicRespawn } from '../../../src/threadline/topicRespawnHook.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import type { MessageEnvelope } from '../../../src/messaging/types.js';

type Asking = ThreadlineRouter & {
  rememberAsker?(threadId: string, sessionName: string, peer: string, question: string): (() => void) | null;
  forgetAsker?(threadId: string): void;
};
interface Run { id: string; working: boolean; job?: boolean; transcript?: string }
const HOUR = 60 * 60 * 1000;
const NEW = 'thread-new';

let dir: string;
beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'asking-run-'))); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/answer-to-an-asking-run.test.ts' }); });

const message = (id: string, body = `text ${id}`, threadId = NEW, agent = 'peer-a'): MessageEnvelope => ({
  message: {
    id, threadId, body, subject: 'Garden plan', type: 'query', priority: 'medium', createdAt: new Date().toISOString(),
    from: { agent, session: 'relay', machine: 'relay' }, to: { agent: 'local', session: 'best', machine: 'local' },
  },
} as unknown as MessageEnvelope);
const from = (fp = 'peer-a', kind: 'verified' | 'plaintext-tofu' = 'verified'): RelayMessageContext => ({
  trust: { kind, senderFingerprint: fp } as RelayMessageContext['trust'], senderFingerprint: fp, senderName: fp, trustLevel: 'trusted',
});
const settle = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)); };

/** Sessions, records and started prompts outlive a router, as they outlive a server restart. */
function world(topic?: { handler: unknown; entry: Record<string, unknown> }) {
  const runs = new Map<string, Run>([['run-ask', { id: 'id-ask', working: true, transcript: 'uuid-ask' }]]);
  const entries = new Map<string, Record<string, unknown>>(topic ? [[NEW, topic.entry]] : []);
  const clock = { now: Date.parse('2026-01-05T10:00:00Z') };
  const at = (test: (e: Record<string, unknown>) => boolean) => [...entries].filter(([, e]) => test(e)).map(([threadId, entry]) => ({ threadId, entry, conversationState: 'open' }));
  let n = 0;
  let mostAtOnce = 0;
  const evaluate = vi.fn(async (q: { context: string; resumeSessionId?: string; sessionId?: string }) => {
    n += 1;
    runs.set(`run-${n}`, { id: `id-${n}`, working: true, transcript: q.resumeSessionId ?? q.sessionId });
    const transcripts = [...runs.values()].filter((r) => r.working).map((r) => r.transcript);
    mostAtOnce = Math.max(mostAtOnce, ...transcripts.map((t) => transcripts.filter((x) => x === t).length));
    return { approved: true, sessionId: `id-${n}`, tmuxSession: `run-${n}`, reason: 'ok' };
  });
  const deliverToSession = vi.fn(async () => ({ success: true, phase: 'delivered', shouldRetry: false }));
  const router = (): Asking => {
    const r: Asking = new ThreadlineRouter(
      { getThread: async () => null } as never, { evaluate, handleDenial: vi.fn() } as never,
      {
        get: (id: string) => entries.get(id) ?? null, save: (id: string, e: Record<string, unknown>) => { entries.set(id, e); },
        getBySessionName: (name: string) => at((e) => e.sessionName === name), getBySessionUuid: (uuid: string) => at((e) => e.uuid === uuid), listActive: () => [],
      } as never, {} as never, { localAgent: 'local', localMachine: 'here' },
      { deliverToSession, isOneShotRun: (name: string) => runs.get(name)?.working === true } as never, undefined, () => clock.now,
    );
    if (topic) r.setTopicLinkageHandler(topic.handler as never);
    r.keepHeldMessages({
      stateDir: dir, lookEveryMs: 3_600_000, askSenderNow: () => ({ admit: true }),
      runs: {
        running: (name: string) => (runs.get(name)?.working ? runs.get(name)!.id : null),
        transcript: (id: string) => { const run = [...runs.values()].find((x) => x.id === id); return run && !run.job ? run.transcript ?? null : null; },
      },
    } as never);
    return r;
  };
  const end = (r: Asking, name: string) => { const run = runs.get(name)!; run.working = false; r.onSessionComplete(name, run.transcript); };
  const starts = () => evaluate.mock.calls.map(([q]) => q);
  return { runs, entries, clock, evaluate, deliverToSession, router, end, starts, mostAtOnce: () => mostAtOnce };
}

describe('a run asks on a new conversation', () => {
  it('the answer waits while the run works and then resumes that run, once, although nothing else ever comes', async () => {
    const w = world(); const r = w.router();
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'when do the beans go out?');
    const answer = await r.handleInboundMessage(message('m1', 'after the last frost'), from());
    expect(answer).toMatchObject({ accepted: true, delivered: false, path: 'held' });
    expect(w.evaluate).not.toHaveBeenCalled();
    w.end(r, 'run-ask'); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0]).toMatchObject({ resumeSessionId: 'uuid-ask' });
    expect(w.starts()[0].context).toContain('after the last frost');
    await expect(answer.deliveryPending).resolves.toMatchObject({ delivered: true });
    await r.lookAtHeldMessages(); await settle();
    expect(w.starts()).toHaveLength(1);
  });

  it('an answer after the run has ended goes to the same run, not to a new session', async () => {
    const w = world(); const r = w.router();
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q');
    w.end(r, 'run-ask'); await settle();
    await r.handleInboundMessage(message('m1', 'after the last frost'), from()); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0]).toMatchObject({ resumeSessionId: 'uuid-ask' });
  });

  it('survives a restart of the server before the answer, and one between the answer and the end', async () => {
    const w = world();
    w.router().rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q');
    await w.router().handleInboundMessage(message('m1', 'kept twice'), from());
    w.runs.get('run-ask')!.working = false;
    const last = w.router();
    await last.lookAtHeldMessages(); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0]).toMatchObject({ resumeSessionId: 'uuid-ask' });
    expect(w.starts()[0].context).toContain('kept twice');
  });

  it('the same answer twice is carried once', async () => {
    const w = world(); const r = w.router();
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q');
    await r.handleInboundMessage(message('m1', 'only once'), from());
    await r.handleInboundMessage(message('m1', 'only once'), from());
    w.end(r, 'run-ask'); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0].context.split('only once')).toHaveLength(2);
  });

  it.each([['still works', true], ['has ended', false]])('a job is never resumed: a new session gets question and answer when the job %s', async (_name, working) => {
    const w = world(); const r = w.router();
    w.runs.get('run-ask')!.job = true;
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'when do the beans go out?');
    if (!working) { w.end(r, 'run-ask'); await settle(); }
    await r.handleInboundMessage(message('m1', 'after the last frost'), from());
    if (working) { await settle(); expect(w.starts()).toHaveLength(0); w.end(r, 'run-ask'); }
    await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0].resumeSessionId).toBeUndefined();
    expect(w.starts()[0].context).toMatch(/when do the beans go out\?[\s\S]*after the last frost|after the last frost[\s\S]*when do the beans go out\?/);
  });

  it.each([['another agent', from('peer-b'), 'peer-b'], ['an unproven sender', from('peer-a', 'plaintext-tofu'), 'peer-a']])('%s never wakes the run: a new session starts, as before', async (_name, sender, agent) => {
    const w = world(); const r = w.router();
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'the question stays private');
    await r.handleInboundMessage(message('m1', 'hello', NEW, agent), sender); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0].resumeSessionId).toBeUndefined();
    expect(w.starts()[0].context).not.toContain('the question stays private');
  });

  it('a later run with the same name is not taken for the one that asked', async () => {
    const w = world();
    w.router().rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q');
    const asked = { ...w.runs.get('run-ask')!, working: false };
    w.runs.set('run-ask', { id: 'id-other', working: true, transcript: 'uuid-other' });
    w.runs.set('ended', asked);
    await w.router().handleInboundMessage(message('m1', 'the answer'), from()); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0]).toMatchObject({ resumeSessionId: 'uuid-ask' });
  });

  it('a question that was not sent, one the run has read the answer to, and one of 24 hours ago are forgotten', async () => {
    for (const forget of ['failed', 'read', 'old']) {
      const w = world(); const r = w.router();
      const undo = r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q');
      expect(undo).toBeTypeOf('function');
      if (forget === 'failed') undo!();
      if (forget === 'read') r.forgetAsker!(NEW);
      if (forget === 'old') { w.clock.now += 24 * HOUR; await r.lookAtHeldMessages(); }
      expect(fs.readFileSync(path.join(dir, 'threadline', 'held-for-run.json'), 'utf8')).not.toContain('id-ask');
      await r.handleInboundMessage(message(`m-${forget}`), from()); await settle();
      expect(w.starts().map((q) => q.resumeSessionId)).toEqual([undefined]);
    }
  });

  it.each(['at a look', 'at a restart', 'at the end of the run, before any look'])('an answer that waits past the 24 hours keeps waiting, but the words of the question go %s', async (when) => {
    const w = world(); const r = w.router();
    const file = () => (fs.existsSync(path.join(dir, 'threadline', 'held-for-run.json')) ? fs.readFileSync(path.join(dir, 'threadline', 'held-for-run.json'), 'utf8') : '');
    w.runs.get('run-ask')!.job = true;
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'when do the beans go out?');
    w.clock.now += 23 * HOUR;
    expect(await r.handleInboundMessage(message('m1', 'after the last frost'), from())).toMatchObject({ path: 'held' });
    expect(file()).toContain('when do the beans go out?');
    w.clock.now += HOUR;
    const later = when === 'at a restart' ? w.router() : r;
    if (when === 'at a look') await later.lookAtHeldMessages();
    if (!when.startsWith('at the end')) {
      expect(file()).not.toContain('when do the beans go out?');
      expect(file()).toContain('after the last frost');
    }
    w.end(later, 'run-ask'); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0].context).toContain('after the last frost');
    expect(w.starts()[0].context).not.toContain('when do the beans go out?');
  });

  it('two sends overlap: one that failed takes back only itself, in whichever order they end', async () => {
    const asked = () => (JSON.parse(fs.readFileSync(path.join(dir, 'threadline', 'held-for-run.json'), 'utf8')) as { askers?: Array<{ question: string }> }).askers?.map((a) => a.question);
    const r = world().router();
    expect(r.rememberAsker).toBeTypeOf('function');
    const ask = (q: string) => r.rememberAsker?.(NEW, 'run-ask', 'peer-a', q) ?? (() => {});
    ask('sent');
    const slow = ask('slow'); ask('later');
    slow();
    expect(asked()).toEqual(['later']);
    const first = ask('first'); const second = ask('second');
    first(); second();
    expect(asked()).toEqual(['later']);
    const third = ask('third'); const fourth = ask('fourth');
    fourth();
    expect(asked()).toEqual(['third']);
    third();
    expect(asked()).toEqual(['later']);
  });

  it('a send that fails after the 24 hours of an earlier question does not bring that question back', async () => {
    const w = world(); const r = w.router();
    expect(r.rememberAsker).toBeTypeOf('function');
    w.runs.get('run-ask')!.job = true;
    r.rememberAsker!(NEW, 'run-ask', 'peer-a', 'the old question');
    w.clock.now += 24 * HOUR - 1;
    const failed = r.rememberAsker!(NEW, 'run-ask', 'peer-a', 'the new question')!;
    w.clock.now += 1;
    failed();
    expect(fs.readFileSync(path.join(dir, 'threadline', 'held-for-run.json'), 'utf8')).not.toMatch(/the (old|new) question/);
    await r.handleInboundMessage(message('m1', 'a late answer'), from()); await settle();
    expect(w.starts()).toHaveLength(1);
    expect(w.starts()[0].context).toContain('a late answer');
    expect(w.starts()[0].context).not.toMatch(/the (old|new) question/);
  });

  it('an interactive session, which reads its window, is not remembered', () => {
    const w = world(); const r = w.router();
    expect(r.rememberAsker).toBeTypeOf('function');
    expect(r.rememberAsker!(NEW, 'talking-session', 'peer-a', 'q')).toBeNull();
  });

  it('two agents asked on two conversations: the run gets both answers, one after the other, never twice at once', async () => {
    const w = world(); const r = w.router();
    r.rememberAsker?.(NEW, 'run-ask', 'peer-a', 'q1');
    r.rememberAsker?.('thread-two', 'run-ask', 'peer-b', 'q2');
    await r.handleInboundMessage(message('m1', 'answer of a'), from());
    await r.handleInboundMessage(message('m2', 'answer of b', 'thread-two', 'peer-b'), from('peer-b'));
    w.end(r, 'run-ask'); await settle();
    expect(w.starts()).toHaveLength(1);
    await r.lookAtHeldMessages(); await settle();
    expect(w.starts()).toHaveLength(1);
    w.end(r, 'run-1'); await settle();
    expect(w.starts().map((q) => q.resumeSessionId)).toEqual(['uuid-ask', 'uuid-ask']);
    expect(w.starts()[0].context).toContain('answer of a');
    expect(w.starts()[1].context).toContain('answer of b');
    expect(w.mostAtOnce()).toBe(1);
  });
});

describe('the session of a topic is a one-shot run', () => {
  const topicWorld = () => {
    const typed: string[] = [];
    const woken: Array<{ text: string }> = [];
    const state = { registered: 'run-ask' as string | null, alive: true };
    let w: ReturnType<typeof world>;
    const handler = new TopicLinkageHandler({
      localAgent: 'local',
      threadResumeMap: { get: () => null, save: () => {} },
      commitmentTracker: { findByThreadId: () => undefined, getActive: () => [] },
      topicResumeMap: { get: () => null },
      salienceGate: { evaluate: async () => ({ verdict: 'low-salience', reason: 'test' }) },
      getSessionForTopic: () => state.registered,
      isSessionAlive: () => state.alive,
      isOneShotRun: (name: string) => w.runs.get(name)?.working === true,
      injectIntoSession: async (name: string) => { typed.push(name); return true; },
      respawnTopicSession: async (a: { text: string }) => { woken.push(a); return { delivered: true, mode: 'respawn-inject', sessionName: 'topic-session' }; },
      sendTelegramToTopic: async () => {},
    } as never);
    w = world({ handler, entry: { uuid: '', sessionName: '', remoteAgent: 'peer-a', subject: 'Garden plan', state: 'active', messageCount: 1, pinned: false, originTopicId: 77 } });
    return { ...w, typed, woken, state };
  };

  it('nothing is typed into it; after its end the topic gets the answer, once', async () => {
    const w = topicWorld(); const r = w.router();
    const answer = await r.handleInboundMessage(message('m1', 'for the topic'), from());
    expect(w.typed).toEqual([]);
    expect(answer).toMatchObject({ accepted: true, delivered: false, path: 'held' });
    w.state.alive = false;
    w.end(r, 'run-ask'); await settle();
    expect(w.woken).toHaveLength(1);
    expect(w.woken[0].text).toContain('for the topic');
    expect(w.evaluate).not.toHaveBeenCalled();
    await r.lookAtHeldMessages(); await settle();
    expect(w.woken).toHaveLength(1);
  });

  it('a restart in between loses nothing', async () => {
    const w = topicWorld();
    await w.router().handleInboundMessage(message('m1', 'for the topic'), from());
    w.runs.get('run-ask')!.working = false; w.state.alive = false;
    await w.router().lookAtHeldMessages(); await settle();
    expect(w.woken.map((x) => x.text.includes('for the topic'))).toEqual([true]);
  });

  it('an interactive session of the topic gets the answer at once, as before', async () => {
    const w = topicWorld(); w.state.registered = 'talking-session';
    await w.router().handleInboundMessage(message('m1'), from());
    expect(w.typed).toEqual(['talking-session']);
  });

  it('the wake-up types nothing into it either', async () => {
    const injectConfirmed = vi.fn(async () => true);
    const wake = (oneShot: boolean) => createThreadlineTopicRespawn({
      spawning: { has: () => false, add: () => 1, clear: () => {}, waitUntilClear: async () => true },
      ownedElsewhere: () => false, registeredSession: () => 'run-ask', isSessionAlive: () => true, isOneShotRun: () => oneShot,
      injectConfirmed, leaseGate: () => ({ spawnLocally: true, reason: 'ok' }), classifyDeath: () => null,
      respawn: async () => {}, coldSpawn: async () => 's', log: () => {},
    } as never)({ topicId: 77, text: 'x' });
    expect(await wake(true)).toMatchObject({ delivered: false, reason: 'one-shot-run' });
    expect(injectConfirmed).not.toHaveBeenCalled();
    expect(await wake(false)).toMatchObject({ delivered: true });
  });
});
