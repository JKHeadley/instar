// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * Integration — the topic-intent layer on its real paths
 * (context-budget-layered-summaries §6 H1/H2, §6.4): a real TopicMemory, a
 * real TopicIntentStore, the real capture loop wired through
 * `wireLayerCapture` into a real layer store. A captured turn writes H1 with
 * its as-of; the briefing route serves the freshness stamp, which moves as
 * messages arrive; the budget defers (counted) instead of skipping silently;
 * a transcript-growth tick reaches the extractor with a bounded digest and
 * writes a tool-origin H1.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { TopicIntentStore } from '../../src/core/TopicIntent.js';
import { createCaptureLoop } from '../../src/core/TopicIntentCapture.js';
import { TopicIntentExtractor, buildExtractorPrompt, type ExtractorInput } from '../../src/core/TopicIntentExtractor.js';
import { createTopicIntentRoutes } from '../../src/server/topicIntentRoutes.js';
import { buildContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { wireLayerCapture } from '../../src/monitoring/contextLayers/layerCaptureWiring.js';
import { WORK_ONLY_NOTE } from '../../src/monitoring/contextLayers/layerProjection.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/integration/context-layer-topic-intent.test.ts';
const T = 141133;
const dirs: string[] = [];
const mems: TopicMemory[] = [];
afterEach(() => {
  for (const m of mems.splice(0)) { try { m.close(); } catch { /* best-effort */ } }
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP });
});

/** An extractor stand-in that applies a real awareness update from the message text. */
function fakeExtractor(store: TopicIntentStore, seen: ExtractorInput[]) {
  return {
    async ingest(input: ExtractorInput) {
      seen.push(input);
      const layer = (g: string) => ({ goal: g, trend: 'steady', themes: ['build'] });
      store.updateAwareness(input.topicId, { topic: layer('topic goal'), recentArc: layer('phase goal'), currentWork: layer(`working: ${input.message.text.slice(0, 40)}`) }, {
        messageId: input.message.id, messageText: input.message.text, fromUser: input.message.fromUser, at: input.message.at, turn: input.message.turn,
      });
      return { emitted: [], createdRefs: [], awarenessInvalid: false, awarenessUpdated: true };
    },
  };
}

async function rig(limits?: { perTopicDailyInputTokens: number; componentDailyInputTokens: number }) {
  const sd = fs.mkdtempSync(path.join(os.tmpdir(), 'cl-ti-')); dirs.push(sd);
  const memory = new TopicMemory(sd);
  await memory.open();
  mems.push(memory);
  const store = new TopicIntentStore(sd);
  const layers = buildContextLayers({ stateDir: sd });
  if (limits) (layers.budget as unknown as { o: { limits: () => typeof limits } }).o.limits = () => limits;
  const sessions = { listRunningSessions: () => [], checkSessionWorkState: async () => 'idle' as const };
  const wiring = wireLayerCapture({ layers, store, sessions, machine: 'm_it', projectDir: sd });
  const seen: ExtractorInput[] = [];
  const extractor = fakeExtractor(store, seen) as never;
  const loop = createCaptureLoop({ extractor, store, topicMemory: memory, ...wiring.captureDeps });
  const app = express();
  app.use(createTopicIntentRoutes({ topicIntentStore: store, layerFreshness: (id) => layers.h1Freshness(id, memory) }));
  let id = 100;
  const say = async (text: string, fromUser = true) => {
    id++;
    memory.insertMessage({ messageId: id, topicId: T, text, fromUser, timestamp: new Date(Date.now() + id).toISOString(), sessionName: null });
    return loop({ messageId: id, topicId: T, text, fromUser, timestamp: Date.now() });
  };
  return { sd, memory, store, layers, wiring, seen, extractor, app, say, lastId: () => id };
}

describe('topic-intent layer → layer store', () => {
  it('a captured turn writes H1 with author and as-of; the briefing carries a freshness stamp that moves with new messages', async () => {
    const r = await rig();
    const out = await r.say('Please build the layer store and wire the ticker next');
    expect(out.status).toBe('captured');
    const h1 = r.layers.store.read(String(T), 'h1', 'current')!;
    expect(h1.data.goal).toMatch(/^working: Please build the layer store/);
    expect(h1.asOf.lastMessageId).toBe(r.lastId());
    expect(h1.author.machine).toBe('m_it');
    let b = await request(r.app).get(`/topic-intent/${T}/briefing`);
    expect(b.text).toMatch(/as of \S+, 0 messages behind/);
    // Two more rows land without a capture (e.g. automation) → the stamp moves.
    r.memory.insertMessage({ messageId: 900, topicId: T, text: 'job notice', fromUser: false, timestamp: new Date(Date.now() + 5000).toISOString(), sessionName: null });
    r.memory.insertMessage({ messageId: 901, topicId: T, text: 'another notice', fromUser: false, timestamp: new Date(Date.now() + 6000).toISOString(), sessionName: null });
    b = await request(r.app).get(`/topic-intent/${T}/briefing`);
    expect(b.text).toMatch(/as of \S+, 2 messages behind/);
    expect(r.wiring.counts.projected).toBe(1);
  });

  it('over the per-topic ceiling a turn is deferred and counted, never silently skipped', async () => {
    const r = await rig({ perTopicDailyInputTokens: 1, componentDailyInputTokens: 1_000_000 });
    const out = await r.say('This substantive turn should be deferred by the budget brake');
    expect(out.status).toBe('deferred-budget');
    expect(r.seen).toHaveLength(0);
    expect(r.store.read(T).telemetry.capture?.budget_deferred).toBe(1);
    expect(r.layers.status().budget.deferred.topic).toBe(1);
  });

  it('a transcript-growth tick feeds a bounded, scrubbed digest and writes a tool-origin H1', async () => {
    const r = await rig();
    await r.say('Start the long tool-heavy refactor of the archive');
    const transcript = path.join(r.sd, 'session.jsonl');
    const line = (o: unknown) => JSON.stringify(o);
    fs.writeFileSync(transcript, line({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }) + '\n');
    const sessions = {
      listRunningSessions: () => [{ tmuxSession: 'tm', telegramTopicId: T, claudeSessionId: 'sid-1', framework: 'claude-code', cwd: r.sd }],
      checkSessionWorkState: async () => 'idle' as const,
    };
    const wiring = wireLayerCapture({ layers: r.layers, store: r.store, sessions, machine: 'm_it', projectDir: r.sd });
    const { ticker, stop } = wiring.startTicker({ extractor: r.extractor, store: r.store, topicMemory: r.memory }, { intervalMs: 3_600_000, baseMs: 0 });
    try {
      // Point the ticker at our transcript (the production resolver derives a path from the session id).
      (ticker as unknown as { d: { sessions: () => unknown[] } }).d.sessions = () => [{ topicId: T, sessionKey: 'sid-1', transcriptPath: transcript, tmuxSession: 'tm' }];
      await ticker.pass(); // baseline
      fs.appendFileSync(transcript, line({ type: 'user', message: { content: [{ type: 'tool_result', content: `compiled 12 files; key ghp_${'b'.repeat(36)}` }] } }) + '\n');
      await new Promise((res) => setTimeout(res, 5));
      await ticker.pass();
      expect(ticker.status().ticks).toBe(1);
      const tickInput = r.seen[r.seen.length - 1];
      expect(tickInput.message.fromUser).toBe(false);
      expect(tickInput.message.text).toMatch(/^\[transcript-growth tick: 1 of 1 recent tool results sampled, newest first; last tools: Bash\]/);
      expect(tickInput.message.text).not.toContain('b'.repeat(36));
      const h1 = r.layers.store.read(String(T), 'h1', 'current')!;
      expect(h1.data).toMatchObject({ origin: 'tool', disclosure: '1 results sampled' });
      expect(h1.status).toBe('tool');
      expect(r.store.read(T).telemetry.capture?.layer_ticks).toBe(1);
      expect(r.layers.status().ticker?.ticks).toBe(1);
    } finally { stop(); }
  });
});

describe('recent work without an owner message', () => {
  /** The real extractor over the rig's store and wiring; the model's answers can be held back one by one. */
  async function noteRig() {
    const r = await rig();
    const prompts: string[] = [];
    const held = new Map<string, Promise<void>>();
    const layer = (goal: string) => ({ goal, trend: 'steady', themes: ['orchard'] });
    const extractor = new TopicIntentExtractor(r.store, async (input) => {
      prompts.push(buildExtractorPrompt(input).userPrompt);
      await held.get(input.message.id);
      return { signals: [], awareness: { topic: layer(`topic of ${input.message.id}`), recentArc: layer('arc'), currentWork: layer(`work of ${input.message.id}`) } };
    });
    const loop = createCaptureLoop({ extractor, store: r.store, topicMemory: r.memory, ...r.wiring.captureDeps });
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 28, 9, minute)).toISOString();
    const say = (messageId: number, fromUser: boolean, minute: number, text = 'Pruned the third row of the orchard and wrote it down') => {
      r.memory.insertMessage({ messageId, topicId: T, text, fromUser, timestamp: at(minute), sessionName: null });
      return loop({ messageId, topicId: T, text, fromUser, timestamp: at(minute) });
    };
    const h1 = () => r.layers.store.read(String(T), 'h1', 'current');
    return { ...r, extractor, prompts, held, say, h1, at };
  }

  it('an agent message leaves its current work as H1, marked work-only, and starts no purpose', async () => {
    const r = await noteRig();
    await r.say(1, false, 1);
    expect(r.h1()).toMatchObject({ status: 'live', data: { goal: 'work of 1', basis: 'work-only', disclosure: WORK_ONLY_NOTE }, asOf: { lastMessageId: 1 } });
    expect(r.store.read(T).awareness).toBeUndefined();
    expect(r.layers.store.read(String(T), 'h2', 'current')).toBeNull();
    await r.say(2, false, 2);
    // An agent message can create refs, and refs reach the owner's prompt: it does not see the note either.
    expect(r.prompts[1]).not.toMatch(/work of 1|topic of 1/);
    const day = r.layers.spend.byDay(1)[0].turn;
    expect([day.calls, day.updated, day.notes]).toEqual([2, 0, 2]);
  });

  it('a tick alone writes it too, with its sample named', async () => {
    const r = await noteRig();
    const transcript = path.join(r.sd, 'tick.jsonl');
    const line = (content: unknown, type: string) => JSON.stringify({ type, message: { content: [content] } }) + '\n';
    fs.writeFileSync(transcript, line({ type: 'text', text: 'Now pruning the plum trees.' }, 'assistant') + line({ type: 'tool_use', name: 'Bash' }, 'assistant'));
    const { ticker, stop } = r.wiring.startTicker({ extractor: r.extractor, store: r.store, topicMemory: r.memory }, { intervalMs: 3_600_000, baseMs: 0 });
    try {
      (ticker as unknown as { d: { sessions: () => unknown[] } }).d.sessions = () => [{ topicId: T, sessionKey: 'sid-2', transcriptPath: transcript, tmuxSession: 'tm' }];
      await ticker.pass();
      fs.appendFileSync(transcript, line({ type: 'tool_result', content: 'pruned 12 trees' }, 'user'));
      await ticker.pass();
    } finally { stop(); }
    expect(ticker.status().updated).toBe(1);
    expect(r.prompts[0]).toContain('- Now pruning the plum trees.');
    expect(r.prompts[0]).toContain('In currentWork name the work itself');
    expect(r.h1()).toMatchObject({ status: 'tool', data: { basis: 'work-only', disclosure: `1 results sampled. ${WORK_ONLY_NOTE}` }, asOf: { lastMessageId: null } });
  });

  it('the owner\'s first message sets the purpose without ever being shown the note, and takes H1 over', async () => {
    const r = await noteRig();
    await r.say(1, false, 1);
    await r.say(2, true, 2, 'Continue with the plan for the greenhouse');
    expect(r.prompts[1]).toContain('(no awareness projection yet)');
    expect(r.prompts[1]).not.toContain('work of 1');
    expect(r.prompts[1]).not.toContain('name the work itself');
    // The prompt itself keeps it out, also for a caller that passes it in: only an update that makes no refs gets it.
    const input = (fromUser: boolean, awarenessOnly = true) => buildExtractorPrompt({ awarenessOnly, topicId: T, arcId: 'a', existingRefs: [], existingWorkNote: { goal: 'misleading note', trend: 't', themes: ['x'] } as never, message: { id: '9', text: 'continue', fromUser, turn: 1, at: r.at(3) } }).userPrompt;
    expect(input(true)).not.toContain('misleading note');
    expect(input(false)).toContain('misleading note');
    expect(input(false, false)).not.toContain('misleading note');
    const file = r.store.read(T);
    expect(file.awareness?.anchor.goal).toBe('topic of 2');
    expect(file.workNote).toBeUndefined();
    expect(r.h1()?.data).toMatchObject({ goal: 'work of 2' });
    expect(r.h1()?.data.basis).toBeUndefined();
  });

  it('a reply that finishes before its owner message stays the recent work; an update between the two does not replace it', async () => {
    const r = await noteRig();
    let release = () => {};
    r.held.set('1', new Promise<void>((done) => { release = done; }));
    const owner = r.say(1, true, 1, 'Please plan the greenhouse from scratch');
    while (r.prompts.length === 0) await new Promise((done) => setImmediate(done));
    await r.say(3, false, 3);
    release();
    await owner;
    const a = r.store.read(T).awareness!;
    expect([a.anchor.goal, a.topic.goal, a.currentWork.goal, a.updatedAt]).toEqual(['topic of 1', 'topic of 1', 'work of 3', r.at(3)]);
    expect(r.h1()).toMatchObject({ data: { goal: 'work of 3' }, asOf: { at: Date.parse(r.at(3)) } });
    await r.say(2, false, 2);
    expect(r.store.read(T).awareness?.currentWork.goal).toBe('work of 3');
  });

  it('an older note never replaces a newer one, and a lost write is repaired', async () => {
    const r = await noteRig();
    await r.say(3, false, 3);
    await r.say(2, false, 2);
    expect(r.h1()?.data.goal).toBe('work of 3');
    expect(r.wiring.reproject(T)).toBe('awareness-behind');
    const real = r.layers.store.writeDerived.bind(r.layers.store);
    r.layers.store.writeDerived = (() => ({ written: false, reason: 'write-failed' })) as never;
    await r.say(4, false, 4);
    r.layers.store.writeDerived = real;
    expect(r.h1()?.data.goal).toBe('work of 3');
    expect(r.wiring.reproject(T)).toBe('reprojected');
    expect(r.h1()?.data.goal).toBe('work of 4');
    // The same when the write that hands over to the owner's message is the lost one.
    r.layers.store.writeDerived = (() => ({ written: false, reason: 'write-failed' })) as never;
    await r.say(5, true, 5, 'Please plan the greenhouse from scratch');
    r.layers.store.writeDerived = real;
    expect(r.h1()?.data.basis).toBe('work-only');
    expect(r.wiring.reproject(T)).toBe('reprojected');
    expect(r.h1()?.data).toMatchObject({ goal: 'work of 5' });
    expect(r.h1()?.data.basis).toBeUndefined();
  });

  it('repairs by turn before time, as notes replace each other, and a repeated message changes nothing', async () => {
    const r = await noteRig();
    await r.say(4, false, 4);
    const real = r.layers.store.writeDerived.bind(r.layers.store);
    r.layers.store.writeDerived = (() => ({ written: false, reason: 'write-failed' })) as never;
    const early = { id: '7', text: 'x', fromUser: false, turn: 9, at: r.at(1) };
    const send = () => r.extractor.ingest({ topicId: T, arcId: 'a', existingRefs: [], message: early });
    expect((await send()).workNoteUpdated).toBe(true);
    expect((await send()).workNoteUpdated).toBe(false); // the same message again changes nothing
    r.layers.store.writeDerived = real;
    expect(r.wiring.reproject(T)).toBe('reprojected');
    expect(r.h1()?.data.goal).toBe('work of 7');
    expect(r.wiring.reproject(T)).toBe('awareness-behind');
  });
});
