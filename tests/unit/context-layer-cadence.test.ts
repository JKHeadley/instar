// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * Unit — the topic-intent layer's brakes, ticks, projection and freshness
 * (context-budget-layered-summaries §6 H1/H2, §6.3, §6.4, §3.2 item 7).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TopicLayerBudget, tickDue, tickInterval, buildTickDigest, readTranscriptTail, TICK_MAX_CHARS, DEFAULT_TICK_BASE_MS } from '../../src/monitoring/contextLayers/layerCadence.js';
import { projectAwareness, phasePresent, layerFreshness } from '../../src/monitoring/contextLayers/layerProjection.js';
import { wireLayerCapture } from '../../src/monitoring/contextLayers/layerCaptureWiring.js';
import { LayerTicker, dropLockWindows, DEFAULT_SILENCE_MS, type LayerSilenceEvent } from '../../src/monitoring/contextLayers/layerTicker.js';
import { LayerStore } from '../../src/monitoring/contextLayers/LayerStore.js';
import { renderTopicIntentBriefing } from '../../src/core/TopicIntentBriefing.js';
import { phaseBoundaryFrom } from '../../src/monitoring/contextLayers/h3Builder.js';
import type { TopicAwarenessState } from '../../src/core/TopicAwareness.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { captureTurn } from '../../src/core/TopicIntentCapture.js';
import { FeatureEvidenceLog, featureEvidence, type FeatureEvidenceRow } from '../../src/monitoring/FeatureEvidenceLog.js';
import { buildContextLayers, CONTEXT_LAYERS_FEATURE_ID } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { TopicIntentStore } from '../../src/core/TopicIntent.js';
import { TopicIntentExtractor, createLlmExtractFn } from '../../src/core/TopicIntentExtractor.js';
import { LlmQueueAdmissionError } from '../../src/monitoring/LlmQueue.js';

const OP = 'tests/unit/context-layer-cadence.test.ts';
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'clc-')); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP }); });

const layer = (goal: string) => ({ goal, trend: 't', themes: ['a'], updatedAt: '2026-11-10T10:00:00.000Z', sourceMessageId: '7', sourceSpeaker: 'user' as const, sourceTurn: 3 });
function awareness(turnAtUpdate: number, arcStartedTurn: number, boundaryKind: 'initial' | 'explicit' | 'implicit' = 'explicit', currentWorkSource = '7'): TopicAwarenessState {
  return {
    version: 1,
    anchor: { goal: 'ship', capturedAt: '2026-11-10T09:00:00.000Z', sourceMessageId: '1', sourceTurn: 1 },
    topic: layer('whole topic'),
    arcs: [{ arcId: 'arc-1', sequence: 1, status: 'active', startedAt: '2026-11-10T09:00:00.000Z', startedTurn: arcStartedTurn, boundaryKind, boundaryMessageId: '1', layer: layer('phase goal') }],
    currentArcId: 'arc-1',
    currentWork: { ...layer('current work goal'), sourceMessageId: currentWorkSource },
    recentArcEvents: [], archivedArcCount: 0,
    updatedAt: '2026-11-10T10:00:00.000Z', turnAtUpdate,
  } as TopicAwarenessState;
}

describe('TopicLayerBudget', () => {
  it('admits within the per-topic ceiling, then defers and counts', () => {
    const b = new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 100, componentDailyInputTokens: 1000 }), now: () => 0 });
    expect(b.admit('t', 60)).toEqual({ ok: true });
    expect(b.admit('t', 60)).toEqual({ ok: false, reason: 'topic-ceiling' });
    expect(b.admit('u', 60)).toEqual({ ok: true });
    expect(b.status().deferred.topic).toBe(1);
    expect(b.status().topics.find((x) => x.topicKey === 't')).toMatchObject({ inputTokens24h: 60, deferred: 1 });
  });

  it('the component ceiling holds across topics, and the window rolls after 24 h', () => {
    let t = 0;
    const b = new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 1000, componentDailyInputTokens: 100 }), now: () => t });
    expect(b.admit('a', 60).ok).toBe(true);
    expect(b.admit('b', 60)).toEqual({ ok: false, reason: 'component-ceiling' });
    t = 86_400_001;
    expect(b.admit('b', 60).ok).toBe(true);
  });

  it('the ordinary ceilings carry a full day of notes for 25 conversations and still stop a runaway', () => {
    let t = 0;
    const b = new TopicLayerBudget({ now: () => t });
    let refused = 0;
    for (let round = 0; round < 48; round++, t += 30 * 60_000)
      for (let topic = 0; topic < 25; topic++) if (!b.admit(String(topic), 18_000).ok) refused++;
    expect(refused).toBe(0);
    const loop = new TopicLayerBudget({ now: () => 0 });
    let admitted = 0;
    while (admitted < 1_000 && loop.admit('loop', 18_000).ok) admitted++;
    expect(admitted).toBeLessThan(300);
  });
});

describe('tick policy', () => {
  it('skips mid-turn, without growth, and inside the interval; the interval grows with recent updates', () => {
    const s = { lastTickAt: 0, lastSize: 100, recentUpdates: [] as number[] };
    const base = DEFAULT_TICK_BASE_MS;
    expect(tickDue(s, { now: base + 1, size: 200, midTurn: true })).toEqual({ due: false, reason: 'mid-turn' });
    expect(tickDue(s, { now: base + 1, size: 100, midTurn: false })).toEqual({ due: false, reason: 'not-grown' });
    expect(tickDue(s, { now: base - 1, size: 200, midTurn: false })).toEqual({ due: false, reason: 'interval' });
    expect(tickDue(s, { now: base + 1, size: 200, midTurn: false })).toEqual({ due: true });
    const busy = { ...s, recentUpdates: [base, base, base] };
    expect(tickDue(busy, { now: base + 1, size: 200, midTurn: false })).toEqual({ due: false, reason: 'interval' });
    expect(tickInterval(base, 0)).toBe(base);
    expect(tickInterval(base, 2)).toBe(Math.round(base * 2.25));
    expect(tickInterval(base, 50)).toBe(base * 6);
  });
});

describe('buildTickDigest', () => {
  const call = (name: string) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input: {} }] } });
  const result = (text: string) => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: text }] } });

  it('keeps the last K tool names, edges of each result, scrubbed, and discloses the sample', () => {
    const lines: string[] = [];
    for (let i = 0; i < 20; i++) { lines.push(call(`Tool${i}`)); lines.push(result(`start-${i} ${'x'.repeat(3000)} end-${i}`)); }
    lines.push(result(`leaked ghp_${'a'.repeat(36)} here`));
    const d = buildTickDigest(lines)!;
    expect(d.toolNames).toHaveLength(12);
    expect(d.toolNames[11]).toBe('Tool19');
    expect(d.text).toMatch(/^\[transcript-growth tick: \d+ of 21 recent tool results sampled, newest first; last tools: /);
    expect(d.text).not.toContain('a'.repeat(36));
    expect(d.text.length).toBeLessThanOrEqual(TICK_MAX_CHARS);
    expect(d.text).toContain('end-19');
    expect(d.text).not.toContain('x'.repeat(1200));
    expect(d.sampled).toBeGreaterThan(0);
    // The disclosure counts exactly the results carried.
    expect((d.text.match(/--- result \d+ \(newest first\) ---/g) ?? []).length).toBe(d.sampled);
    expect(d.text).toMatch(new RegExp(`^\\[transcript-growth tick: ${d.sampled} of`));
  });

  it('scrubs the WHOLE result before cutting it, so a secret straddling a cut leaves no fragment; live values too', () => {
    const tokenAt480 = 'p'.repeat(479) + ` ghp_${'c'.repeat(36)} ` + 'q'.repeat(2000);
    const pem = '-----BEGIN RSA PRIVATE KEY-----\n' + 'K'.repeat(1500) + '\n-----END RSA PRIVATE KEY-----';
    const lines = [result(tokenAt480), result(pem), result('the token LIVEVALUE-0123456789abc leaked')];
    const d = buildTickDigest(lines, { liveSecrets: ['LIVEVALUE-0123456789abc'] })!;
    expect(d.text).not.toMatch(/ghp_c{4,}/);
    expect(d.text).not.toContain('KKKKKKKKKK');
    expect(d.text).not.toContain('LIVEVALUE-0123456789abc');
  });

  it('carries the last sentences of the agent only when asked, scrubbed, and inside the same cap', () => {
    const says = (text: string, isSidechain = false) => JSON.stringify({ type: 'assistant', isSidechain, message: { content: [{ type: 'text', text }] } });
    const lines = [says('oldest, left out'), says('Pruned row one.'), says(`Key ghp_${'e'.repeat(36)} noted.`), says('a helper wrote this', true), says('Row three waits for the ladder.')];
    for (let i = 0; i < 12; i++) lines.push(call('Bash'), result(`${i} ${'y'.repeat(900)}`));
    expect(buildTickDigest(lines)!.text).toMatch(/^\[transcript-growth tick/);
    const d = buildTickDigest(lines, { ownWords: true })!;
    expect(d.text).toMatch(/^\[what the agent itself wrote last, oldest first\]\n- Pruned row one\.\n- Key .*noted\.\n- Row three waits for the ladder\.\n\[transcript-growth tick: /);
    expect(d.text).not.toMatch(/e{36}|left out|a helper/);
    expect(d.text.length).toBeLessThanOrEqual(TICK_MAX_CHARS);
    expect((d.text.match(/--- result /g) ?? []).length).toBe(d.sampled);
    const codex = buildTickDigest([responseItem('message', { role: 'assistant', content: [{ type: 'output_text', text: 'Painted the shed.' }] }), responseItem('message', { role: 'user', content: [{ type: 'input_text', text: 'not mine' }] }), responseItem('function_call_output', { output: 'done' })], { ownWords: true })!;
    expect(codex.text).toContain('- Painted the shed.\n[transcript');
    expect(codex.text).not.toContain('not mine');
  });

  it('returns null when the tail has no tool activity, and skips torn lines', () => {
    expect(buildTickDigest(['{"type":"user","message":{"content":"hi"}}', '{torn'])).toBeNull();
  });

  it('reads whole lines from a transcript tail', () => {
    const f = path.join(tmp(), 't.jsonl');
    fs.writeFileSync(f, ['a'.repeat(50), 'b', 'c'].join('\n') + '\n');
    expect(readTranscriptTail(f, 10)!.lines).toEqual(['b', 'c']);
    expect(readTranscriptTail(path.join(tmp(), 'missing'), 10)).toBeNull();
  });
});

describe('projection into the layer store', () => {
  const ctx = { machine: 'm1', model: null, sessionId: null, lastMessageId: 42, origin: 'message' as const };

  it('writes H1 always and H2 only once a phase exists (§6.3); the record carries author and as-of', () => {
    const store = new LayerStore({ stateDir: tmp(), liveSecrets: () => [] });
    expect(phasePresent(awareness(3, 2))).toBe(false);
    expect(phasePresent(awareness(9, 1, 'initial'))).toBe(true);
    expect(phasePresent(awareness(2, 1, 'initial'))).toBe(false);
    expect(projectAwareness(store, '141133', awareness(3, 2), ctx)).toEqual({ h1: 'written', h2: 'absent' });
    expect(store.read('141133', 'h2', 'current')?.status).toBe('absent');
    const h1 = store.read('141133', 'h1', 'current')!;
    expect(h1.data.goal).toBe('current work goal');
    expect(h1.author).toEqual({ sessionId: null, machine: 'm1', model: null, kind: 'derived' });
    expect(h1.asOf).toEqual({ at: Date.parse('2026-11-10T10:00:00.000Z'), lastMessageId: 42 });
    expect(projectAwareness(store, '141133', awareness(6, 2), ctx)).toEqual({ h1: 'written', h2: 'written' });
    expect(store.read('141133', 'h2', 'current')!.data.goal).toBe('phase goal');
    // The phase ends (a fresh arc) → H2 is removed, so the packet can say there is none.
    const h2Written = store.read('141133', 'h2', 'current')!.writtenAt;
    // Unchanged phase: not rewritten (§6 "every arc change").
    projectAwareness(store, '141133', awareness(7, 2), ctx);
    expect(store.read('141133', 'h2', 'current')!.writtenAt).toBe(h2Written);
    expect(projectAwareness(store, '141133', awareness(7, 7), ctx).h2).toBe('absent');
    expect(store.read('141133', 'h2', 'current')).toMatchObject({ status: 'absent', data: { present: false } });
  });

  it('a layer that ends with an app message is brought up to a later Telegram message, never back to an earlier one', () => {
    const store = new LayerStore({ stateDir: tmp(), liveSecrets: () => [] });
    const work = (source: string, updatedAt: string) => { const a = awareness(3, 2, 'explicit', source); return { ...a, currentWork: { ...a.currentWork, updatedAt } } as TopicAwarenessState; };
    let known = work('43', '2026-11-10T10:05:00.000Z');
    const capture = wireLayerCapture({ layers: { store } as never, store: { read: () => ({ awareness: known }) } as never, machine: 'desk', projectDir: tmp(), sessions: { listRunningSessions: () => [], checkSessionWorkState: async () => 'idle' } as never });
    projectAwareness(store, '98', work('4600000000000000', '2026-11-10T10:00:00.000Z'), { ...ctx, lastMessageId: 4_600_000_000_000_000 });
    expect(capture.reproject(98)).toBe('reprojected');
    expect(store.read('98', 'h1', 'current')!.asOf.lastMessageId).toBe(43);
    known = work('4600000000000000', '2026-11-10T10:00:00.000Z');
    expect(capture.reproject(98)).toBe('awareness-behind');
  });

  it('the first arc is shown but marks no boundary, and a real change of subject after it is written even with the same words', () => {
    const store = new LayerStore({ stateDir: tmp(), liveSecrets: () => [] });
    const boundary = () => phaseBoundaryFrom(store, 't');
    expect(projectAwareness(store, 't', awareness(9, 1, 'initial'), ctx).h2).toBe('written');
    expect(store.read('t', 'h2', 'current')).toMatchObject({ status: 'initial', data: { goal: 'phase goal' } });
    expect(boundary()).toBeNull(); // else the whole conversation would be kept whole and nothing could be shortened
    projectAwareness(store, 't', awareness(9, 1), ctx);
    expect(store.read('t', 'h2', 'current')!.status).toBe('live');
    expect(boundary()).not.toBeNull();
  });

  it('a tick-derived H1 is tagged origin tool and discloses the sample', () => {
    const store = new LayerStore({ stateDir: tmp(), liveSecrets: () => [] });
    projectAwareness(store, 't', awareness(3, 2), { ...ctx, lastMessageId: null, origin: 'tool', sampled: 4 });
    const h1 = store.read('t', 'h1', 'current')!;
    expect(h1.data).toMatchObject({ origin: 'tool', disclosure: '4 results sampled' });
    expect(h1.status).toBe('tool');
  });

  it('freshness: n messages behind against TopicMemory; unknown never reads as fresh', () => {
    const rec = { asOf: { at: Date.parse('2026-11-10T10:00:00.000Z'), lastMessageId: 42 } };
    expect(layerFreshness(rec, () => ({ total: 5, fromUser: 2 }))).toMatchObject({ messagesBehind: 5, userTurnsBehind: 2, stale: false, line: 'as of 2026-11-10T10:00:00.000Z, 5 messages behind' });
    expect(layerFreshness(rec, () => ({ total: 9, fromUser: 3 })).stale).toBe(true);
    expect(layerFreshness(rec, () => null)).toMatchObject({ stale: 'unknown', line: 'as of 2026-11-10T10:00:00.000Z, stale: unknown' });
    expect(layerFreshness({ asOf: { at: 0, lastMessageId: null } }, () => ({ total: 0, fromUser: 0 })).stale).toBe('unknown');
    expect(layerFreshness(rec, () => { throw new Error('db'); }).stale).toBe('unknown');
  });
});

describe('LayerTicker', () => {
  function transcript(dir: string, n: number): string {
    const f = path.join(dir, 's.jsonl');
    const lines: string[] = [];
    for (let i = 0; i < n; i++) {
      lines.push(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }));
      lines.push(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: `out ${i}` }] } }));
    }
    fs.writeFileSync(f, lines.join('\n') + '\n');
    return f;
  }

  it('baselines on first sight, ticks on growth past the interval, never mid-turn, and defers over budget without losing the growth', async () => {
    const d = tmp();
    const f = transcript(d, 3);
    let now = 0;
    let midTurn = false;
    const fed: string[] = [];
    const budget = new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 1_000_000, componentDailyInputTokens: 1_000_000 }), now: () => now });
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 141133, sessionKey: 's1', transcriptPath: f, tmuxSession: 'tm' }],
      midTurn: () => midTurn, budget, now: () => now, baseMs: 1000,
      ingest: async (_s, dg) => { fed.push(dg.text); return 'updated' as const; },
    });
    await ticker.pass();
    expect(ticker.status().skipped.notGrown).toBe(1);
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'new output' }] } }) + '\n');
    now = 2000; midTurn = true;
    await ticker.pass();
    expect(ticker.status().skipped.midTurn).toBe(1);
    midTurn = false;
    await ticker.pass();
    expect(ticker.status().ticks).toBe(1);
    expect(fed[0]).toContain('new output');
    // Over budget: deferred, and the same growth is retried later.
    const tight = new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 1, componentDailyInputTokens: 1 }), now: () => now });
    const t2 = new LayerTicker({ sessions: () => [{ topicId: 1, sessionKey: 's2', transcriptPath: f, tmuxSession: 'tm' }], midTurn: () => false, budget: tight, now: () => now, baseMs: 1, ingest: async () => 'updated' as const });
    await t2.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'more' }] } }) + '\n');
    now += 10;
    await t2.pass();
    expect(t2.status().skipped.budget).toBe(1);
    await t2.pass();
    expect(t2.status().skipped.budget).toBe(2); // still due: the size was not advanced
  });

  it('an agent that is never idle is ticked once its last tick is three intervals old', async () => {
    const f = transcript(tmp(), 1);
    let now = 0;
    const ticker = new LayerTicker({ sessions: () => [{ topicId: 1, sessionKey: 'busy', transcriptPath: f, tmuxSession: 'tm' }], midTurn: () => true, budget: new TopicLayerBudget(), now: () => now, baseMs: 100, ingest: async () => 'no-update' as const });
    await ticker.pass();
    const grow = () => fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'plums sorted' }] } }) + '\n');
    const ticksAt = async (t: number) => { grow(); now = t; await ticker.pass(); return ticker.status().ticks; };
    expect([await ticksAt(299), await ticksAt(300), await ticksAt(599), await ticksAt(600)]).toEqual([0, 1, 1, 2]);
    expect(ticker.status().skipped.midTurn).toBe(2);
  });

  it("every tick carries the agent's own last sentences, so the note names the work", async () => {
    const f = transcript(tmp(), 1);
    let now = 0;
    const fed: string[] = [];
    const ticker = new LayerTicker({ sessions: () => [{ topicId: 1, sessionKey: 'said', transcriptPath: f, tmuxSession: 'tm' }], midTurn: () => false, budget: new TopicLayerBudget(), now: () => now, baseMs: 1, ingest: async (_s, dg) => { fed.push(dg.text); return 'updated' as const; } });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Mending the greenhouse door.' }] } }) + '\n');
    now = 10;
    await ticker.pass();
    expect(fed.join()).toContain('- Mending the greenhouse door.');
  });

  it('a shed or failed tick does not consume the growth: the next due pass retries it', async () => {
    const d = tmp();
    const f = transcript(d, 1);
    let now = 0;
    const outcomes: Array<'shed' | 'failed' | 'updated'> = ['shed', 'failed', 'updated'];
    const ticker = new LayerTicker({ sessions: () => [{ topicId: 1, sessionKey: 'k', transcriptPath: f, tmuxSession: 'tm' }], midTurn: async () => false, budget: new TopicLayerBudget(), now: () => now, baseMs: 1, ingest: async () => outcomes.shift()! });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'g' }] } }) + '\n');
    for (const t of [10, 20, 30]) { now = t; await ticker.pass(); }
    expect(ticker.status()).toMatchObject({ ticks: 1, updated: 1, failed: 1, skipped: expect.objectContaining({ shed: 1 }) });
  });

  it('an ingest failure is counted, and a vanished session is forgotten', async () => {
    const d = tmp();
    const f = transcript(d, 1);
    let now = 0;
    let list = [{ topicId: 1, sessionKey: 'gone', transcriptPath: f, tmuxSession: 'tm' }];
    const ticker = new LayerTicker({ sessions: () => list, midTurn: () => false, budget: new TopicLayerBudget(), now: () => now, baseMs: 1, ingest: async () => { throw new Error('x'); } });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'z' }] } }) + '\n');
    now = 10;
    await ticker.pass();
    expect(ticker.status().failed).toBe(1);
    list = [];
    await ticker.pass();
    expect(ticker.status().passes).toBe(3);
  });

  it('an exhausted allowance records one error after an hour and one held row when notes resume', async () => {
    const f = transcript(tmp(), 1);
    const start = Date.UTC(2025, 3, 14, 8, 0, 0);
    let now = start;
    const events: LayerSilenceEvent[] = [];
    const budget = new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 20_000, componentDailyInputTokens: 40_000 }), now: () => now });
    expect(budget.admit('501', 16_500)).toEqual({ ok: true });
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 501, sessionKey: 'maple', transcriptPath: f, tmuxSession: 'maple-pane' }],
      midTurn: () => false, budget, now: () => now, baseMs: 60_000,
      onSilence: (e) => events.push(e),
      ingest: async () => 'updated' as const,
    });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'pruned branches' }] } }) + '\n');
    now = start + 180_000;
    await ticker.pass();
    expect(ticker.status()).toMatchObject({ ticks: 1, updated: 1, lastNoteAt: start + 180_000, silentSince: null });
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'watered beds' }] } }) + '\n');
    const exhaustedAt = start + 450_000;
    now = exhaustedAt;
    await ticker.pass();
    expect(ticker.status().skipped.budget).toBe(1);
    expect(events).toEqual([]);
    now = exhaustedAt + DEFAULT_SILENCE_MS;
    await ticker.pass();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: 'started', evidenceKind: 'error', line: expect.stringContaining('no call was answered'), since: exhaustedAt, lastNoteAt: start + 180_000 });
    expect(ticker.status().silentSince).toBe(exhaustedAt);
    now = exhaustedAt + 86_400_001;
    await ticker.pass();
    expect(ticker.status()).toMatchObject({ updated: 2, silentSince: null });
    expect(events[1].evidenceKind).toBe('held');
    expect(events.map((e) => e.kind)).toEqual(['started', 'ended']);
  });

  it('an hour of plain talk with nothing to read is held, and one failed attempt makes it an error', async () => {
    for (const fails of [false, true]) {
      const f = path.join(tmp(), 'talk.jsonl');
      const say = (text: string) => fs.appendFileSync(f, JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } }) + '\n');
      say('good morning');
      let now = Date.UTC(2025, 3, 14, 8, 0, 0);
      const events: LayerSilenceEvent[] = [];
      const ticker = new LayerTicker({
        sessions: () => [{ topicId: 507, sessionKey: 'hazel', transcriptPath: f, tmuxSession: 'hazel-pane' }],
        midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
        onSilence: (e) => events.push(e),
        ingest: async () => 'failed' as const,
      });
      await ticker.pass();
      for (const mins of [10, 40, 70]) {
        now = Date.UTC(2025, 3, 14, 8, mins, 0);
        say('the weather at minute ' + mins);
        if (fails && mins === 40) fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'swept path' }] } }) + '\n');
        await ticker.pass();
      }
      expect(events).toHaveLength(1);
      expect(events[0].evidenceKind).toBe(fails ? 'error' : 'held');
      expect(events[0].line).toContain(fails ? 'no call was answered, 2 attempts refused' : 'there was nothing to read');
    }
  });

  it('a quiet night without transcript growth emits no silence line', async () => {
    const f = transcript(tmp(), 1);
    const start = Date.UTC(2025, 3, 14, 22, 0, 0);
    let now = start;
    const events: LayerSilenceEvent[] = [];
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 502, sessionKey: 'willow', transcriptPath: f, tmuxSession: 'willow-pane' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
      onSilence: (e) => events.push(e),
      ingest: async () => 'updated' as const,
    });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'locked shed' }] } }) + '\n');
    now = start + 10 * 60_000;
    await ticker.pass();
    expect(ticker.status().updated).toBe(1);
    for (let h = 1; h <= 8; h++) {
      now = start + h * 3_600_000;
      await ticker.pass();
    }
    expect(events).toEqual([]);
    expect(ticker.status().silentSince).toBeNull();
  });

  it('a restricted conversation is never named in the silence line', async () => {
    const f = transcript(tmp(), 1);
    const start = Date.UTC(2025, 3, 14, 10, 0, 0);
    let now = start;
    let outcome: 'failed' | 'updated' = 'failed';
    const events: LayerSilenceEvent[] = [];
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 91234, sessionKey: 'hidden-room-key', transcriptPath: f, tmuxSession: 'hidden-room-chat' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
      onSilence: (e) => events.push(e),
      ingest: async () => outcome,
    });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'sorted seeds' }] } }) + '\n');
    now = start + 10 * 60_000;
    await ticker.pass();
    now = start + 70 * 60_000;
    await ticker.pass();
    outcome = 'updated';
    now = start + 80 * 60_000;
    await ticker.pass();
    expect(events.map((e) => e.kind)).toEqual(['started', 'ended']);
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('91234');
    expect(serialized).not.toContain('hidden-room-key');
    expect(serialized).not.toContain('hidden-room-chat');
    expect(serialized).not.toContain(path.basename(f));
  });

  it('two hours of silence emit one line, not two, and one line when notes resume', async () => {
    const f = transcript(tmp(), 1);
    const start = Date.UTC(2025, 3, 14, 11, 0, 0);
    let now = start;
    let outcome: 'failed' | 'updated' = 'failed';
    const events: LayerSilenceEvent[] = [];
    const ticker = new LayerTicker({
      sessions: () => [{ topicId: 504, sessionKey: 'alder', transcriptPath: f, tmuxSession: 'alder-pane' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
      onSilence: (e) => events.push(e),
      ingest: async () => outcome,
    });
    await ticker.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'stacked wood' }] } }) + '\n');
    now = start + 10 * 60_000;
    await ticker.pass();
    for (const mins of [70, 100, 130, 160]) {
      now = start + mins * 60_000;
      await ticker.pass();
    }
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('started');
    outcome = 'updated';
    now = start + 190 * 60_000;
    await ticker.pass();
    expect(events.map((e) => e.kind)).toEqual(['started', 'ended']);
    expect(ticker.status().silentSince).toBeNull();
  });

  it('a restart in the middle emits no false silence and never counts from epoch zero', async () => {
    const f = transcript(tmp(), 1);
    const start = Date.UTC(2025, 3, 14, 8, 0, 0);
    let now = start;
    let outcome: 'updated' | 'failed' = 'updated';
    const firstEvents: LayerSilenceEvent[] = [];
    const first = new LayerTicker({
      sessions: () => [{ topicId: 505, sessionKey: 'cedar', transcriptPath: f, tmuxSession: 'cedar-pane' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
      onSilence: (e) => firstEvents.push(e),
      ingest: async () => outcome,
    });
    await first.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'initial note' }] } }) + '\n');
    now = start + 5 * 60_000;
    await first.pass();
    const noteAt = first.status().lastNoteAt!;
    expect(noteAt).toBe(start + 5 * 60_000);
    outcome = 'failed';
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'before restart' }] } }) + '\n');
    now = start + 45 * 60_000;
    await first.pass();
    expect(firstEvents).toEqual([]);
    const secondEvents: LayerSilenceEvent[] = [];
    const second = new LayerTicker({
      sessions: () => [{ topicId: 505, sessionKey: 'cedar', transcriptPath: f, tmuxSession: 'cedar-pane' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => now }), now: () => now, baseMs: 60_000,
      initialLastNoteAt: noteAt,
      onSilence: (e) => secondEvents.push(e),
      ingest: async () => 'failed' as const,
    });
    now = start + 46 * 60_000;
    await second.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'after restart' }] } }) + '\n');
    const growAt = start + 50 * 60_000;
    now = growAt;
    await second.pass();
    now = start + 70 * 60_000;
    await second.pass();
    expect(secondEvents).toEqual([]);
    expect(second.status().silentSince).toBeNull();
    now = growAt + DEFAULT_SILENCE_MS;
    await second.pass();
    expect(secondEvents).toHaveLength(1);
    expect(secondEvents[0]).toMatchObject({ kind: 'started', since: growAt, lastNoteAt: noteAt });
    const coldEvents: LayerSilenceEvent[] = [];
    let coldNow = start;
    const cold = new LayerTicker({
      sessions: () => [{ topicId: 506, sessionKey: 'larch', transcriptPath: f, tmuxSession: 'larch-pane' }],
      midTurn: () => false, budget: new TopicLayerBudget({ now: () => coldNow }), now: () => coldNow, baseMs: 60_000,
      initialLastNoteAt: null,
      onSilence: (e) => coldEvents.push(e),
      ingest: async () => 'failed' as const,
    });
    await cold.pass();
    fs.appendFileSync(f, JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', content: 'cold start' }] } }) + '\n');
    coldNow = start + 5 * 60_000;
    await cold.pass();
    coldNow = start + 30 * 60_000;
    await cold.pass();
    expect(coldEvents).toEqual([]);
    expect(cold.status().silentSince).toBeNull();
  });
});

describe('briefing freshness stamp', () => {
  it('renders the stamp on the CURRENT WORK block, flagging stale and unknown', () => {
    const file = { awareness: awareness(5, 1), turn: 5, pending: { outstanding: false } };
    const store = { read: () => file, getRefsAtOrAbove: () => [] } as never;
    expect(renderTopicIntentBriefing(store, 1, { freshness: { line: 'as of X, 1 messages behind', stale: false } }).text).toContain('    as of X, 1 messages behind\n');
    expect(renderTopicIntentBriefing(store, 1, { freshness: { line: 'as of X, 9 messages behind', stale: true } }).text).toContain('STALE: behind its freshness target');
    expect(renderTopicIntentBriefing(store, 1, { freshness: { line: 'as of X, stale: unknown', stale: 'unknown' } }).text).toContain('freshness unknown');
    expect(renderTopicIntentBriefing(store, 1).text).not.toContain('as of');
  });
});

const responseItem = (type: string, fields: Record<string, unknown>) =>
  JSON.stringify({ type: 'response_item', payload: { type, ...fields } });

describe('running notes from Codex tools', () => {
  it('samples only tool names and results, newest first, through a Claude lock window', () => {
    const lines = [
      responseItem('message', { content: [{ text: 'private message' }] }),
      responseItem('reasoning', { output: 'private reasoning' }),
      responseItem('function_call', { name: 'inspect', arguments: 'private arguments' }),
      responseItem('function_call_output', { output: 'older answer' }),
      responseItem('custom_tool_call', { name: 'paint', input: 'private input' }),
      responseItem('custom_tool_call_output', { output: [{ type: 'input_text', text: 'newest answer' }, { text: 'second part' }] }),
    ];
    const allowed = dropLockWindows(lines, [{ fromEntry: 'old-entry', toEntry: 'later-entry' }]);
    expect(allowed).toEqual(lines);
    const d = buildTickDigest(allowed);
    expect(d).toMatchObject({ sampled: 2, seen: 2, toolNames: ['inspect', 'paint'] });
    expect(d!.text).toMatch(/newest answer[\s\S]*second part[\s\S]*older answer/);
    expect(d!.text).not.toContain('private');
    expect(buildTickDigest(lines.slice(0, 2))).toBeNull();
  });

  it('cleans the complete Codex result before taking either edge, even across text blocks', () => {
    const value = 'INVENTED-LIVE-0123456789abcdef';
    const d = buildTickDigest([
      responseItem('custom_tool_call_output', { output: [{ text: 'p'.repeat(485) + value.slice(0, 13) }, { text: value.slice(13) + 'q'.repeat(1700) }] }),
      responseItem('function_call_output', { output: 'start ' + 'x'.repeat(1800) + ' ghp_' + 'b'.repeat(36) + ' ' + 'z'.repeat(480) }),
    ], { liveSecrets: [value] });
    expect(d?.sampled).toBe(2);
    expect(d!.text).not.toMatch(/INVENTED|0123456789|b{8}/);
    expect(d!.text).toContain('start');
  });
});

describe('running notes use the live Codex session', () => {
  const id = '019cf121-1111-7000-8888-111111111111';
  const file = (home: string, key = id) => {
    const dir = path.join(home, 'sessions', '2026', '12', '02');
    fs.mkdirSync(dir, { recursive: true });
    const p = path.join(dir, 'rollout-2026-12-02T00-00-00-' + key + '.jsonl');
    fs.writeFileSync(p, '');
    return p;
  };
  const wiring = (pick: (account: string) => string | null, framework = 'codex-cli') => {
    const session = { tmuxSession: 'orchard', telegramTopicId: 98, claudeSessionId: id, framework, subscriptionAccountId: 'day' };
    const home = tmp();
    const capture = wireLayerCapture({
      layers: {} as never, store: {} as never, machine: 'desk', projectDir: home,
      sessions: {
        listRunningSessions: () => [session], checkSessionWorkState: async () => 'idle',
        getCodexMoveRollout: (s) => { expect(s).toBe(session); return pick(session.subscriptionAccountId); },
        configHomeForSession: () => home,
      },
    });
    return { capture, session };
  };
  it('ticks a running Codex session from its own home and switches homes with the account', () => {
    const first = file(tmp()); const next = file(tmp());
    const { capture, session } = wiring((account) => account === 'day' ? first : next);
    expect(capture.tickSessions()).toMatchObject([{ topicId: 98, transcriptPath: first, sessionKey: id }]);
    session.subscriptionAccountId = 'night';
    expect(capture.tickSessions()).toMatchObject([{ transcriptPath: next }]);
  });
  it('counts missing and mismatched rollouts without taking a neighbour or a symlink', () => {
    const other = file(tmp(), 'other');
    const target = file(tmp());
    const link = path.join(path.dirname(other), 'rollout-copy-' + id + '.jsonl');
    fs.symlinkSync(target, link);
    let answer: string | null = null;
    const { capture } = wiring(() => answer);
    for (answer of [null, other, link]) expect(capture.tickSessions()).toEqual([]);
    expect(capture.counts.codexSkipped).toBe(3);
    answer = target;
    expect(capture.tickSessions()).toMatchObject([{ transcriptPath: target }]);
  });
  it('keeps resolving Claude transcripts without looking for a rollout', () => {
    const { capture } = wiring(() => { throw new Error('unexpected Codex lookup'); }, 'claude-code');
    expect(capture.tickSessions()[0].transcriptPath).toContain(id + '.jsonl');
  });
});

it('cleans escaped lines inside JSON strings before sampling Codex output', () => {
  const live = 'orchard-first-line\norchard-second-line';
  const token = 'ghp_' + 'd'.repeat(36);
  const wrapped = (o: unknown) => responseItem('function_call_output', { output: JSON.stringify(o) });
  const digest = buildTickDigest([
    wrapped({ output: 'first\n' + token + '\n' + live }),
    wrapped([{ text: 'second\n' + token + '\n' + live }]),
    responseItem('custom_tool_call_output', { output: '[still plain text' }),
  ], { liveSecrets: [live] });
  expect(digest?.sampled).toBe(3);
  expect(digest!.text).toMatch(/still plain text[\s\S]*second[\s\S]*first/);
  expect(digest!.text).not.toMatch(/orchard-|d{8}/);
});

it('a Codex session with only its resident helper reaches the extractor through startTicker, also when other builds used up the shared allowance', async () => {
  const home = tmp();
  const dir = path.join(home, 'sessions', '2026', '12', '03');
  fs.mkdirSync(dir, { recursive: true });
  const id = '019cf121-1111-7000-8888-111111111112';
  const rollout = path.join(dir, 'rollout-2026-12-03T00-00-00-' + id + '.jsonl');
  fs.writeFileSync(rollout, '');
  const fed: string[] = [];
  const store = { read: () => ({}), getRefsAtOrAbove: () => [], arcIdFor: () => 'garden', bumpCaptureCounters() {} };
  const capture = wireLayerCapture({
    machine: 'desk', projectDir: home, store: store as never,
    layers: { budget: new TopicLayerBudget({ limits: () => ({ perTopicDailyInputTokens: 0, componentDailyInputTokens: 0 }) }), attachTicker() {}, spend: { recordAttempt() {} } } as never,
    sessions: {
      listRunningSessions: () => [{ tmuxSession: 'garden', framework: 'codex-cli', claudeSessionId: id, telegramTopicId: 67 }],
      getCodexMoveRollout: () => rollout,
      checkSessionWorkState: async (_name, opts) => opts?.residentHelpersIdle ? 'idle' : 'working',
    },
  });
  const extractor = { ingest: async (input: { message: { text: string } }) => { fed.push(input.message.text); return { awarenessUpdated: false }; } };
  // Due, but not yet overdue: the idle probe must be the one that lets the tick through.
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
  const live = capture.startTicker({ store, extractor } as never, { baseMs: 1000 });
  try {
    await live.ticker.pass();
    fs.appendFileSync(rollout, responseItem('custom_tool_call_output', { output: 'seedlings counted' }) + '\n');
    clock.mockReturnValue(1_001_500);
    await live.ticker.pass();
    expect(fed).toHaveLength(1);
    expect(fed[0]).toContain('seedlings counted');
    expect(live.ticker.status()).toMatchObject({ ticks: 1, codexSkipped: 0 });
  } finally { live.stop(); clock.mockRestore(); }
});

it('a refused tick through startTicker returns failed without consuming growth, and retries on the next due pass', async () => {
  const home = tmp();
  const stateDir = tmp();
  const intentDir = tmp();
  const dir = path.join(home, 'sessions', '2025', '05', '12');
  fs.mkdirSync(dir, { recursive: true });
  const id = '019cf121-2222-7000-8888-222222222221';
  const rollout = path.join(dir, 'rollout-2025-05-12T00-00-00-' + id + '.jsonl');
  fs.writeFileSync(rollout, '');
  let now = Date.UTC(2025, 4, 12, 9, 0, 0);
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  const layers = buildContextLayers({ stateDir, now: () => now });
  const intentStore = new TopicIntentStore(intentDir);
  let calls = 0;
  const extractor = new TopicIntentExtractor(intentStore, createLlmExtractFn({
    async evaluate() {
      calls++;
      if (calls === 1) throw new LlmQueueAdmissionError('component-budget', 'component ceiling reached', 'budget');
      return '[]';
    },
  }));
  const capture = wireLayerCapture({
    machine: 'bench',
    projectDir: home,
    store: intentStore,
    layers,
    sessions: {
      listRunningSessions: () => [{ tmuxSession: 'orchard-tick', framework: 'codex-cli', claudeSessionId: id, telegramTopicId: 6105 }],
      getCodexMoveRollout: () => rollout,
      checkSessionWorkState: async () => 'idle',
    },
  });
  const live = capture.startTicker({ store: intentStore, extractor, now: () => now }, { baseMs: 1_000 });
  try {
    await live.ticker.pass();
    fs.appendFileSync(rollout, responseItem('custom_tool_call_output', { output: 'checked roof ridge' }) + '\n');
    now += 1_500;
    await live.ticker.pass();
    expect(calls).toBe(1);
    expect(live.ticker.status()).toMatchObject({ ticks: 0, failed: 1 });
    expect(layers.spend.byDay(7)[0].tick).toMatchObject({
      attempts: 1,
      calls: 0,
      refused: 1,
      refusedByKind: { 'component-budget': 1 },
    });
    // No new transcript bytes: the unconsumed growth retries once the interval passes.
    now += 1_500;
    await live.ticker.pass();
    expect(calls).toBe(2);
    expect(live.ticker.status()).toMatchObject({ ticks: 1, failed: 1 });
    expect(layers.spend.byDay(7)[0].tick).toMatchObject({
      attempts: 2,
      calls: 1,
      refused: 1,
      refusedByKind: { 'component-budget': 1 },
    });
  } finally {
    live.stop();
    clock.mockRestore();
  }
});

async function silenceRows(refuseTurn: boolean) {
  const home = tmp();
  const dir = path.join(home, 'sessions', '2025', '05', '12');
  fs.mkdirSync(dir, { recursive: true });
  const id = '019cf121-3333-7000-8888-333333333331';
  const rollout = path.join(dir, 'rollout-2025-05-12T00-00-00-' + id + '.jsonl');
  fs.writeFileSync(rollout, '');
  let now = Date.UTC(2025, 4, 12, 9);
  const log = new FeatureEvidenceLog({ projectDir: home, machine: 'bench', instarVersion: 'test', now: () => now });
  const store = new TopicIntentStore(tmp());
  const layers = buildContextLayers({ stateDir: tmp(), now: () => now });
  const capture = wireLayerCapture({
    machine: 'bench', projectDir: home, layers, store,
    sessions: {
      listRunningSessions: () => [{ tmuxSession: 'private-orchard', framework: 'codex-cli', claudeSessionId: id, telegramTopicId: 72 }],
      getCodexMoveRollout: () => rollout,
      checkSessionWorkState: async () => 'idle',
    },
  });
  const extractor = new TopicIntentExtractor(store, createLlmExtractFn({ async evaluate() { return '[]'; } }));
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  const sink = vi.spyOn(featureEvidence, 'record').mockImplementation(log.record.bind(log));
  const live = capture.startTicker({ store, extractor, now: () => now }, { baseMs: 1_000 });
  try {
    await live.ticker.pass();
    for (let i = 0; i < 3; i++) {
      now += i === 0 ? 2_000 : 30 * 60_000;
      fs.appendFileSync(rollout, responseItem('custom_tool_call_output', { output: 'inspected row ' + i }) + '\n');
      await live.ticker.pass();
      if (i === 0) {
        await captureTurn({
          store, ...capture.captureDeps, now: () => now,
          extractor: refuseTurn ? new TopicIntentExtractor(store, createLlmExtractFn(undefined)) : extractor,
        }, { topicId: 72, messageId: '17', fromUser: true, timestamp: now, text: 'We chose to plant pears along the fence.' });
      }
    }
    live.ticker.noteTopicUpdate(72);
    if (!fs.existsSync(log.filePath)) return [];
    return fs.readFileSync(log.filePath, 'utf8').trim().split('\n')
      .map((line): FeatureEvidenceRow => JSON.parse(line))
      .filter((row) => row.featureId === CONTEXT_LAYERS_FEATURE_ID && row.context?.silence);
  } finally {
    live.stop();
    sink.mockRestore();
    clock.mockRestore();
  }
}

it('records held evidence when every tick and turn was answered without a change', async () => {
  const rows = await silenceRows(false);
  expect(rows.map((row) => row.kind)).toEqual(['held', 'held']);
  expect(rows[0].reason).toContain('4 calls answered without a change');
  expect(rows[1].context?.silence).toBe('ended');
  expect(JSON.stringify(rows)).not.toContain('private-orchard');
});

it('records error evidence for a refused turn among answered ticks and held evidence on recovery', async () => {
  const rows = await silenceRows(true);
  expect(rows.map((row) => row.kind)).toEqual(['error', 'held']);
  expect(rows[0].reason).toContain('3 calls answered without a change');
  expect(rows[0].reason).toContain('1 attempt refused');
  expect(rows[1].context?.silence).toBe('ended');
});
