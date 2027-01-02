/**
 * Unit tests for the topic-intent capture loop (rung 0) — Tier 1.
 *
 * Covers:
 *   - The pre-filter state-detector (isSubstantiveTurn) + its canary.
 *   - createQueuedIntelligence transport (routes through the queue's background
 *     lane, delegates to the injected provider — never a raw client).
 *   - captureTurn: substantive → ingest invoked + counters; trivial → skipped;
 *     shed; rate ceiling; degrade-never-throws.
 *   - createLlmExtractFn onDegrade observability hook.
 *   - Spec §7/§9 acceptance: agent-only refs never reach tentative; one
 *     contradiction demotes an authoritative ref below tier in one turn.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  TopicIntentStore,
  buildEvent,
  projectConfidence,
} from '../../src/core/TopicIntent.js';
import {
  TopicIntentExtractor,
  createLlmExtractFn,
  type ExtractFn,
  type SignalProposal,
} from '../../src/core/TopicIntentExtractor.js';
import {
  isSubstantiveTurn,
  runPreFilterCanary,
  createQueuedIntelligence,
  captureTurn,
  captureTick,
  createCaptureLoop,
  TOPIC_INTENT_CAPTURE_COST_CENTS,
  MAX_PROMPT_REFS,
  selectPromptRefs,
  type CaptureLoopDeps,
} from '../../src/core/TopicIntentCapture.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { LlmQueueAdmissionError } from '../../src/monitoring/LlmQueue.js';
import { buildContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { wireLayerCapture } from '../../src/monitoring/contextLayers/layerCaptureWiring.js';

let tempDir: string;
let store: TopicIntentStore;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-intent-capture-test-'));
  store = new TopicIntentStore(tempDir);
});
afterEach(() => {
  try { SafeFsExecutor.safeRmSync(tempDir, { recursive: true, force: true, operation: 'tests/unit/TopicIntentCapture.test.ts' }); } catch { /* best */ }
});

/** An extractor whose extractFn returns a fixed proposal set (and counts calls). */
function makeExtractor(proposals: SignalProposal[] | (() => Promise<never>)): { extractor: TopicIntentExtractor; calls: () => number } {
  let calls = 0;
  const fn: ExtractFn = async () => {
    calls++;
    if (typeof proposals === 'function') return proposals();
    return proposals;
  };
  return { extractor: new TopicIntentExtractor(store, fn), calls: () => calls };
}

function baseDeps(extractor: TopicIntentExtractor, over: Partial<CaptureLoopDeps> = {}): CaptureLoopDeps {
  return { extractor, store, topicMemory: null, ...over };
}

describe('isSubstantiveTurn (pre-filter state-detector)', () => {
  it('skips empty / whitespace-only turns', () => {
    expect(isSubstantiveTurn('', true)).toBe(false);
    expect(isSubstantiveTurn('   ', true)).toBe(false);
    expect(isSubstantiveTurn(undefined, true)).toBe(false);
    expect(isSubstantiveTurn(null, true)).toBe(false);
  });

  it('skips whole-message bare acks (either side)', () => {
    for (const ack of ['ok', 'okay', 'yep', 'thanks!', 'thank you', 'ty', 'got it', '👍', 'sure', 'done']) {
      expect(isSubstantiveTurn(ack, true)).toBe(false);
    }
  });

  it('FAILS OPEN: an ack-prefixed substantive turn passes', () => {
    expect(isSubstantiveTurn('ok but actually I think we should switch to Path B', true)).toBe(true);
  });

  it('skips agent sentinel / heartbeat / proxy lines (agent turns only)', () => {
    expect(isSubstantiveTurn('🔭 echo is actively working on something. Your message has been delivered to the session.', false)).toBe(false);
    expect(isSubstantiveTurn('⏳ resumed 2 watchers on this topic.', false)).toBe(false);
  });

  it('does NOT treat a user message that resembles a sentinel phrase as a sentinel', () => {
    // Same text, but fromUser=true → not matched by the agent-only sentinel rule.
    expect(isSubstantiveTurn('your message has been delivered to the session, right?', true)).toBe(true);
  });

  it('passes genuine facts/decisions', () => {
    expect(isSubstantiveTurn("Let's use Postgres, not SQLite — we need concurrent writes.", true)).toBe(true);
  });
});

describe('pre-filter canary', () => {
  it('classifies every known sample correctly', () => {
    const result = runPreFilterCanary();
    expect(result.ok).toBe(true);
    expect(result.failures).toEqual([]);
  });
});

describe('createQueuedIntelligence (transport: queue + subscription provider)', () => {
  it('routes the call through the queue background lane and delegates to the injected provider', async () => {
    const seen: { lane?: string; cost?: number } = {};
    let delegated = false;
    const provider: IntelligenceProvider = {
      async evaluate() { delegated = true; return 'RESULT'; },
    };
    const enqueue = async (lane: 'interactive' | 'background', fn: (s: AbortSignal) => Promise<string>, cost?: number) => {
      seen.lane = lane; seen.cost = cost;
      return fn(new AbortController().signal);
    };
    const queued = createQueuedIntelligence(provider, enqueue);
    const out = await queued.evaluate('prompt');
    expect(out).toBe('RESULT');
    expect(delegated).toBe(true);            // delegates to the subscription provider, not a raw client
    expect(seen.lane).toBe('background');     // capture yields to interactive work
    expect(seen.cost).toBe(TOPIC_INTENT_CAPTURE_COST_CENTS);
  });

  it('asks the provider at each call whether its subscription can answer, not only once when the server starts', () => {
    const provider: { singleSubscription?: boolean } & IntelligenceProvider = { singleSubscription: false, async evaluate() { return 'x'; } };
    const queued = createQueuedIntelligence(provider, async (_lane, fn) => fn(new AbortController().signal));
    expect(queued.singleSubscription).toBe(false);
    provider.singleSubscription = true; // a login became readable again
    expect(queued.singleSubscription).toBe(true);
  });

  it('propagates a queue cap-breach throw (so the extractor can degrade)', async () => {
    const provider: IntelligenceProvider = { async evaluate() { return 'x'; } };
    const enqueue = async () => { throw new Error('LLM daily spend cap exceeded'); };
    const queued = createQueuedIntelligence(provider, enqueue);
    await expect(queued.evaluate('p')).rejects.toThrow(/cap exceeded/);
  });
});

describe('createLlmExtractFn onDegrade observability', () => {
  const input = {
    topicId: 7, arcId: 'arc-7',
    message: { id: 'm1', text: 'hi', fromUser: true, turn: 1, at: '2026-01-01T00:00:00.000Z' },
    existingRefs: [],
  };

  it('fires no-intelligence when no provider is configured (and still returns [])', async () => {
    const seen: Array<[string, number]> = [];
    const out = await createLlmExtractFn(undefined, (r, t) => seen.push([r, t]))(input);
    expect(out).toEqual([]);
    expect(seen).toEqual([['no-intelligence', 7]]);
  });

  it('fires error when the provider throws (and still returns [])', async () => {
    const seen: Array<[string, number]> = [];
    const provider: IntelligenceProvider = { async evaluate() { throw new Error('boom'); } };
    const out = await createLlmExtractFn(provider, (r, t) => seen.push([r, t]))(input);
    expect(out).toEqual([]);
    expect(seen).toEqual([['error', 7]]);
  });
});

describe('captureTurn', () => {
  const TOPIC = 4242;

  function entry(over: Record<string, unknown> = {}) {
    return { messageId: 'srv-1', topicId: TOPIC, text: 'we will ship rung 0 first', fromUser: true, ...over };
  }

  it('no-topic → returns no-topic, no store write', async () => {
    const { extractor, calls } = makeExtractor([]);
    const out = await captureTurn(baseDeps(extractor), entry({ topicId: undefined }));
    expect(out.status).toBe('no-topic');
    expect(calls()).toBe(0);
  });

  it('trivial turn → skipped-prefilter, extractor never called, counter ticks', async () => {
    const { extractor, calls } = makeExtractor([]);
    const out = await captureTurn(baseDeps(extractor), entry({ text: 'ok' }));
    expect(out.status).toBe('skipped-prefilter');
    expect(calls()).toBe(0);
    expect(store.read(TOPIC).telemetry.capture!.prefilter_skipped).toBe(1);
    expect(store.read(TOPIC).telemetry.capture!.turns_seen).toBe(1);
    expect(store.read(TOPIC).turn).toBe(1);
  });

  it('automation-provenance turn → skipped-automation, extractor never called, counter ticks', async () => {
    const { extractor, calls } = makeExtractor([
      { kind: 'new-ref', refId: null, propositionText: 'worktree scan found unmerged branches', refKind: 'fact' },
    ]);
    const out = await captureTurn(baseDeps(extractor), entry({
      fromUser: false,
      provenance: 'automation',
      text: '⚠️ Worktree activity detected after session "job-x" completed:\n\nUNMERGED WORK:\n  Branch: fix/codex-session-reliability',
    }));
    expect(out.status).toBe('skipped-automation');
    expect(calls()).toBe(0);
    const cap = store.read(TOPIC).telemetry.capture!;
    expect(cap.prefilter_skipped).toBe(1);
    expect(cap.turns_seen).toBe(1);
    expect(cap.extractions_attempted).toBe(0);
    expect(store.getRefsAtOrAbove(TOPIC, 'observation').length).toBe(0);
  });

  it.each([
    ['agent', { fromUser: false, provenance: 'agent' }],
    ['user', { fromUser: true, provenance: 'user' }],
    ['unstamped (legacy)', { fromUser: false }],
  ])('%s-provenance substantive turn is still captured', async (_label, over) => {
    const { extractor, calls } = makeExtractor([]);
    const out = await captureTurn(baseDeps(extractor), entry(over));
    expect(out.status).toBe('captured');
    expect(calls()).toBe(1);
  });

  it('substantive turn → ingest invoked, ref created, funnel counters move', async () => {
    const { extractor, calls } = makeExtractor([
      { kind: 'new-ref', refId: null, propositionText: 'ship rung 0 first', refKind: 'decision' },
    ]);
    const out = await captureTurn(baseDeps(extractor), entry());
    expect(out.status).toBe('captured');
    expect(calls()).toBe(1);
    expect(out.createdRefs).toBe(1);
    const cap = store.read(TOPIC).telemetry.capture!;
    expect(cap.extractions_attempted).toBe(1);
    expect(cap.extractions_emitted).toBe(1);
    expect(cap.refs_created).toBe(1);
    expect(cap.last_capture_at).toBeTruthy();
    // The ref is actually in the store (the cabinet filled).
    expect(store.getRefsAtOrAbove(TOPIC, 'observation').length).toBe(1);
  });

  it('load-shedding → skipped-shed, extractor not called', async () => {
    const { extractor, calls } = makeExtractor([]);
    const out = await captureTurn(baseDeps(extractor, { shouldShed: () => true }), entry());
    expect(out.status).toBe('skipped-shed');
    expect(calls()).toBe(0);
    expect(store.read(TOPIC).telemetry.capture!.degraded_shed).toBe(1);
  });

  it('per-topic rate ceiling → skipped-rate once the window is full', async () => {
    const { extractor } = makeExtractor([]);
    const deps = baseDeps(extractor, { rateCeiling: { maxPerWindow: 2, windowMs: 60_000 } });
    const loop = createCaptureLoop(deps); // owns the rate state across calls
    expect((await loop(entry({ messageId: 'a' }))).status).toBe('captured');
    expect((await loop(entry({ messageId: 'b' }))).status).toBe('captured');
    const third = await loop(entry({ messageId: 'c' }));
    expect(third.status).toBe('skipped-rate');
    expect(store.read(TOPIC).telemetry.capture!.rate_limited).toBe(1);
  });

  it('NEVER throws into the caller — a throwing extractor degrades to a counter tick', async () => {
    const { extractor } = makeExtractor(async () => { throw new Error('provider exploded'); });
    const out = await captureTurn(baseDeps(extractor), entry());
    expect(out.status).toBe('degraded');
    expect(store.read(TOPIC).telemetry.capture!.degraded_cap_or_error).toBe(1);
  });

  it('feeds the rolling summary into the extractor input (broader context)', async () => {
    let sawSummary: string | undefined;
    const fn: ExtractFn = async (input) => { sawSummary = input.rollingSummary; return []; };
    const extractor = new TopicIntentExtractor(store, fn);
    const deps = baseDeps(extractor, { topicMemory: { getTopicSummary: () => ({ summary: 'we are building the capture loop' }) } });
    await captureTurn(deps, entry());
    expect(sawSummary).toBe('we are building the capture loop');
  });

  it('converges concurrent pre-anchor captures on the earliest valid user turn', async () => {
    const fn: ExtractFn = async (input) => {
      if (input.message.id === 'first') await new Promise(resolve => setTimeout(resolve, 25));
      return {
        signals: [],
        awareness: {
          topic: { goal: input.message.text, trend: 'Evolving in arrival order', themes: ['ordering'] },
          recentArc: { goal: input.message.text, trend: 'Evolving in arrival order', themes: ['arc'] },
          currentWork: { goal: input.message.text, trend: 'Evolving in arrival order', themes: ['work'] },
          arcTransition: { kind: 'continue' },
        },
      };
    };
    const loop = createCaptureLoop(baseDeps(new TopicIntentExtractor(store, fn)));

    const first = loop(entry({ messageId: 'first', text: 'First user goal' }));
    const second = loop(entry({ messageId: 'second', text: 'Second evolving view' }));
    await Promise.all([first, second]);

    const awareness = store.read(TOPIC).awareness!;
    expect(awareness.anchor.goal).toBe('First user goal');
    expect(awareness.topic.goal).toBe('Second evolving view');
    expect(awareness.turnAtUpdate).toBe(2);
    expect(store.read(TOPIC).telemetry.capture?.awareness_anchor_corrections).toBe(1);
  });
});

describe('spec acceptance §7/§9 (confidence boundaries)', () => {
  it('§7: agent-only evidence never reaches the tentative tier', () => {
    // Max agent-only accumulation: extract-agent (+0.10 cap) + many agent-reref (+0.05 cap) = 0.15.
    const T0 = Date.parse('2026-01-01T00:00:00.000Z');
    const events = [buildEvent('ref-a', 'extract-agent', 'm0', { at: new Date(T0).toISOString() })];
    for (let i = 0; i < 50; i++) {
      events.push(buildEvent('ref-a', 'agent-reref', `m${i}`, { at: new Date(T0 + i * 1000).toISOString() }));
    }
    const proj = projectConfidence(events, new Date(T0).toISOString(), T0 + 60_000);
    expect(proj.tier).toBe('observation');   // strictly below tentative (0.3)
    expect(proj.confidence).toBeLessThan(0.3);
  });

  it('§9: one recent contradiction demotes an authoritative ref below tier in one turn', () => {
    const T0 = Date.parse('2026-01-01T00:00:00.000Z');
    // Build to authoritative with user-authored evidence: 0.40 + 0.30 + 0.10 = 0.80.
    const events = [
      buildEvent('ref-x', 'extract-user', 'm1', { at: new Date(T0).toISOString() }),
      buildEvent('ref-x', 'user-affirm', 'm2', { at: new Date(T0 + 1000).toISOString() }),
      buildEvent('ref-x', 'user-reref', 'm3', { at: new Date(T0 + 2000).toISOString() }),
    ];
    const before = projectConfidence(events, new Date(T0 + 2000).toISOString(), T0 + 3000);
    expect(before.tier).toBe('authoritative');
    // One new contradiction (-0.60) on a distinct message → 0.80 - 0.60 = 0.20 → observation.
    events.push(buildEvent('ref-x', 'contradiction', 'm4', { at: new Date(T0 + 3000).toISOString() }));
    const after = projectConfidence(events, new Date(T0 + 2000).toISOString(), T0 + 3000);
    expect(after.tier).not.toBe('authoritative');
    expect(after.confidence).toBeLessThan(0.3);
  });
});

describe('bounded refs in the extraction prompt', () => {
  const TOPIC = 5151;

  function seedRefs(count: number): void {
    for (let i = 0; i < count; i++) {
      const refId = `ref-seed-${String(i).padStart(4, '0')}`;
      const at = new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
      store.appendEvidence(TOPIC, refId, buildEvent(refId, 'extract-agent', `m-${i}`, { at }), {
        text: `proposition ${i}`, kind: 'fact', arcId: 'arc-1', sourceTurn: i,
      });
    }
  }

  it('offers at most MAX_PROMPT_REFS refs to the extractor on a large topic', async () => {
    seedRefs(MAX_PROMPT_REFS + 60);
    expect(store.getRefsAtOrAbove(TOPIC, 'observation').length).toBe(MAX_PROMPT_REFS + 60);
    let seen = -1;
    const extractor = new TopicIntentExtractor(store, async input => { seen = input.existingRefs.length; return []; });
    const out = await captureTurn(baseDeps(extractor), {
      messageId: 'srv-bound', topicId: TOPIC, text: 'we decided to keep the cap small', fromUser: true,
    });
    expect(out.status).toBe('captured');
    expect(seen).toBe(MAX_PROMPT_REFS);
    // Nothing is dropped from the store — only the prompt is bounded.
    expect(store.getRefsAtOrAbove(TOPIC, 'observation').length).toBe(MAX_PROMPT_REFS + 60);
  });

  it('passes every ref through unchanged when under the cap', async () => {
    seedRefs(5);
    let seen = -1;
    const extractor = new TopicIntentExtractor(store, async input => { seen = input.existingRefs.length; return []; });
    await captureTurn(baseDeps(extractor), {
      messageId: 'srv-small', topicId: TOPIC, text: 'we decided to keep the cap small', fromUser: true,
    });
    expect(seen).toBe(5);
  });

  it('selectPromptRefs ranks by tier, then most recent reinforcement, deterministically', () => {
    const mk = (refId: string, tier: 'observation' | 'tentative' | 'authoritative', at: string) => ({
      refId, arcId: 'a', topicId: 1, kind: 'fact' as const, text: refId, confidence: 0,
      evidence: [], lastReinforcedAt: at, status: 'active' as never, createdAt: at, updatedAt: at,
      projection: { confidence: 0, tier, authorityClampApplied: false, decayApplied: 0, evidenceCount: 1, userAuthoredEpisodes: 0 },
    });
    const refs = [
      mk('old-obs', 'observation', '2026-01-01T00:00:00Z'),
      mk('new-obs', 'observation', '2026-03-01T00:00:00Z'),
      mk('auth', 'authoritative', '2025-01-01T00:00:00Z'),
      mk('tent-b', 'tentative', '2026-02-01T00:00:00Z'),
      mk('tent-a', 'tentative', '2026-02-01T00:00:00Z'),
    ];
    expect(selectPromptRefs(refs, 4).map(r => r.refId)).toEqual(['auth', 'tent-a', 'tent-b', 'new-obs']);
    expect(selectPromptRefs(refs, 10)).toBe(refs);
    expect(selectPromptRefs(refs, 0)).toEqual([]);
  });
});

describe('refusal accounting through real layer wiring', () => {
  const NOW = Date.UTC(2025, 4, 12, 9, 0, 0);

  function wired(extractor: TopicIntentExtractor, over: Partial<CaptureLoopDeps> = {}) {
    const layersDir = path.join(tempDir, 'layers');
    fs.mkdirSync(layersDir, { recursive: true });
    const layers = buildContextLayers({ stateDir: layersDir, now: () => NOW });
    const wiring = wireLayerCapture({
      layers,
      store,
      sessions: { listRunningSessions: () => [], checkSessionWorkState: async () => 'idle' },
      machine: 'bench',
      projectDir: tempDir,
    });
    const deps: CaptureLoopDeps = {
      extractor,
      store,
      topicMemory: null,
      ...wiring.captureDeps,
      now: () => NOW,
      ...over,
    };
    return { layers, deps };
  }

  it('captureTick with a queue admission error carries its code word and records refused 1, calls 0', async () => {
    const provider: IntelligenceProvider = {
      async evaluate() { throw new LlmQueueAdmissionError('daily-spend-cap', 'daily cap reached'); },
    };
    const extractor = new TopicIntentExtractor(store, createLlmExtractFn(provider));
    const { layers, deps } = wired(extractor);

    const outcome = await captureTick(deps, 6101, '[transcript-growth tick: 1 of 1 recent tool results sampled]\nchecked workshop tiles');

    expect(outcome.status).toBe('captured');
    expect(outcome.refusedKind).toBe('daily-spend-cap');
    expect(layers.spend.byDay(7)[0].tick).toMatchObject({
      attempts: 1,
      calls: 0,
      refused: 1,
      refusedByKind: { 'daily-spend-cap': 1 },
      deferred: 0,
      errors: 0,
    });
  });

  it('captureTurn with no provider carries no-provider and records refused 1, calls 0', async () => {
    const extractor = new TopicIntentExtractor(store, createLlmExtractFn(undefined));
    const { layers, deps } = wired(extractor);

    const outcome = await captureTurn(deps, {
      messageId: 'turn-no-prov',
      topicId: 6102,
      text: 'We chose cedar shingles for the north wall.',
      fromUser: true,
      timestamp: NOW,
    });

    expect(outcome.status).toBe('captured');
    expect(outcome.refusedKind).toBe('no-provider');
    expect(layers.spend.byDay(7)[0].turn).toMatchObject({
      attempts: 1,
      calls: 0,
      refused: 1,
      refusedByKind: { 'no-provider': 1 },
      deferred: 0,
      errors: 0,
    });
  });

  it('an ordinary answer that changes no note counts as a call, not a refusal', async () => {
    const provider: IntelligenceProvider = { async evaluate() { return '[]'; } };
    const extractor = new TopicIntentExtractor(store, createLlmExtractFn(provider));
    const { layers, deps } = wired(extractor);

    const turnOut = await captureTurn(deps, {
      messageId: 'turn-noop',
      topicId: 6103,
      text: 'We finished stacking the spare planks in the shed.',
      fromUser: true,
      timestamp: NOW,
    });
    const tickOut = await captureTick(deps, 6103, '[transcript-growth tick: 1 of 1 recent tool results sampled]\nstacked planks');

    expect(turnOut.status).toBe('captured');
    expect(turnOut.refusedKind).toBeUndefined();
    expect(tickOut.status).toBe('captured');
    expect(tickOut.refusedKind).toBeUndefined();
    expect(layers.spend.byDay(7)[0].turn).toMatchObject({ attempts: 1, calls: 1, updated: 0, refused: 0, refusedByKind: {} });
    expect(layers.spend.byDay(7)[0].tick).toMatchObject({ attempts: 1, calls: 1, updated: 0, refused: 0, refusedByKind: {} });
  });

  it('a deferred attempt counts under deferred only, and a degraded one under errors only', async () => {
    const extractor = new TopicIntentExtractor(store, async () => { throw new Error('unexpected failure'); });
    const { layers, deps } = wired(extractor);

    const budgetOut = await captureTurn(
      { ...deps, layerBudget: { admit: () => ({ ok: false, reason: 'topic-ceiling' }) } },
      { messageId: 'turn-budget', topicId: 6104, text: 'Let us inspect the south gable next.', fromUser: true, timestamp: NOW },
    );
    const shedOut = await captureTick({ ...deps, shouldShed: () => true }, 6104, 'shed digest');
    const degradedOut = await captureTurn(deps, {
      messageId: 'turn-err',
      topicId: 6104,
      text: 'Replace the rusted hinge on the side door.',
      fromUser: true,
      timestamp: NOW,
    });

    expect(budgetOut.status).toBe('deferred-budget');
    expect(budgetOut.refusedKind).toBeUndefined();
    expect(shedOut.status).toBe('skipped-shed');
    expect(shedOut.refusedKind).toBeUndefined();
    expect(degradedOut.status).toBe('degraded');
    expect(degradedOut.refusedKind).toBeUndefined();
    expect(layers.spend.byDay(7)[0].turn).toMatchObject({ attempts: 2, calls: 0, deferred: 1, refused: 0, refusedByKind: {}, errors: 1 });
    expect(layers.spend.byDay(7)[0].tick).toMatchObject({ attempts: 1, calls: 0, deferred: 1, refused: 0, refusedByKind: {}, errors: 0 });
  });
});
