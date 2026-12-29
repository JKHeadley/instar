import { afterEach, expect, it, vi } from 'vitest';
import { MessagingToneGate, resolveToneGateOperatorConfig } from '../../src/core/MessagingToneGate.js';
import { featureEvidence } from '../../src/monitoring/FeatureEvidenceLog.js';
import type { IntelligenceOptions } from '../../src/core/types.js';

const pass = JSON.stringify({ pass: true, rule: '', issue: '', suggestion: '' });
const hold = JSON.stringify({ pass: false, rule: 'B15_CONTEXT_DEATH_STOP', issue: 'Stopped', suggestion: 'Continue' });
const ctx = { channel: 'telegram' };
const draft = 'The tulips opened today.';
const live = () => resolveToneGateOperatorConfig({ developmentAgent: true });
afterEach(() => vi.useRealTimers());

it('selects the stronger check only for development or explicit opt-in and honors rollback', async () => {
  let config = {};
  const tiers: unknown[] = [];
  const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (_, o) => {
    tiers.push(o?.model); return pass;
  } }, () => resolveToneGateOperatorConfig(config));
  for (config of [{}, { developmentAgent: true }, { developmentAgent: true, toneGate: { strongCheck: { enabled: false } } },
    { toneGate: { strongCheck: { enabled: true } } }]) await gate.review(draft, ctx);
  expect(tiers).toEqual(['fast', 'balanced', 'fast', 'balanced']);
});

it('keeps a timely refusal without asking another model', async () => {
  const calls: IntelligenceOptions[] = [];
  const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (_, o) => {
    calls.push(o!); return hold;
  } }, live);
  expect((await gate.review(draft, ctx)).pass).toBe(false);
  expect(calls.map(c => c.model)).toEqual(['balanced']);
});

it('falls back at ten seconds and ignores a late stronger answer and its decision reference', async () => {
  vi.useFakeTimers();
  let finishStrong!: () => void;
  let finishFallback!: () => void;
  const strongReady = new Promise<void>(resolve => { finishStrong = resolve; });
  const fallbackReady = new Promise<void>(resolve => { finishFallback = resolve; });
  const calls: IntelligenceOptions[] = [];
  const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (_, o) => {
    calls.push(o!);
    if (o?.model === 'balanced') {
      await strongReady;
      o.provenance?.onCorrelationId?.('late');
      return pass;
    }
    o?.provenance?.onCorrelationId?.('fallback');
    await fallbackReady;
    return hold;
  } }, live);
  const pending = gate.review(draft, ctx);
  await vi.advanceTimersByTimeAsync(9999);
  expect(calls.map(c => c.model)).toEqual(['balanced']);
  await vi.advanceTimersByTimeAsync(1);
  expect(calls.map(c => c.model)).toEqual(['balanced','fast']);
  expect(calls[0].signal?.aborted).toBe(true);
  expect(calls[0].signal?.reason).toMatchObject({ name: 'TimeoutError' });
  finishStrong();
  await vi.advanceTimersByTimeAsync(0);
  finishFallback();
  expect(await pending).toMatchObject({ pass: false, decisionRef: 'fallback' });
});

it('reserves half a shorter deadline for the light check when the stronger one is silent', async () => {
  vi.useFakeTimers();
  const calls: string[] = [];
  const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (_, o) => {
    calls.push(o!.model!);
    return o?.model === 'balanced' ? new Promise<string>(() => {}) : pass;
  } }, live);
  const pending = gate.review(draft, { ...ctx, deadlineAt: Date.now()+1000 });
  await vi.advanceTimersByTimeAsync(500);
  expect(calls).toEqual(['balanced','fast']);
  expect((await pending).pass).toBe(true);
});

it('handles empty, invalid and rejected stronger calls with the same fallback and holds on invalid answers from both', async () => {
  for (const first of ['', 'invalid', 'throw']) {
    const calls: string[] = [];
    const gate = new MessagingToneGate({singleSubscription:true, evaluate: async (_, o) => {
      calls.push(o!.model!);
      if (o?.model === 'fast') return 'invalid';
      if (first === 'throw') throw new Error('unavailable');
      return first;
    } }, live);
    expect((await gate.review(draft,ctx)).pass).toBe(false);
    expect(calls).toEqual(['balanced','fast']);
  }
});

it('asks fast directly when the provider offers no single subscription', async () => {
  const calls: IntelligenceOptions[] = [];
  const gate = new MessagingToneGate({ evaluate: async (_, opts) => {
    calls.push(opts!); return pass;
  } }, live);
  expect((await gate.review(draft, ctx)).pass).toBe(true);
  expect(calls.map(o => o.model)).toEqual(['fast']);
  expect(calls[0]).not.toHaveProperty('singleSubscription');
});

it('uses the original fast options after a usage limit and accepts the resulting refusal', async () => {
  const calls: IntelligenceOptions[] = [];
  const provider = { singleSubscription: true, evaluate: async (_: string, o?: IntelligenceOptions) => {
    calls.push(o!);
    if (o?.singleSubscription) throw new Error('usage limit');
    return hold;
  } };
  const result = await new MessagingToneGate(provider, live).review(draft, ctx);
  expect(result.rule).toBe('B15_CONTEXT_DEATH_STOP');
  expect(calls.map(o => o.model)).toEqual(['balanced', 'fast']);
  await new MessagingToneGate(provider, { ...live(), strongCheck: { enabled: false } }).review(draft, ctx);
  const { provenance: first, ...fallback } = calls[1];
  const { provenance: second, ...normal } = calls[2];
  expect(fallback).toStrictEqual(normal);
  expect(first?.promptId).toEqual(second?.promptId);
});

it('says in its evidence when the light model stood in, without naming a login', async () => {
  const rows: Array<Record<string, unknown>> = [];
  const spy = vi.spyOn(featureEvidence, 'record').mockImplementation((_, row) => { rows.push({ ...row }); return null; });
  try {
    for (const fastPaused of [true, undefined]) {
      const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (_, o) => {
        o?.onModel?.({ model: 'any', accountId: 'oak', ...(fastPaused ? { fastPaused } : {}) });
        return pass;
      } }, live);
      expect((await gate.review(draft, ctx)).pass).toBe(true);
    }
  } finally { spy.mockRestore(); }
  expect(rows.map((r) => r.reason)).toEqual(['fast-paused', 'balanced']);
  expect(JSON.stringify(rows)).not.toContain('oak');
});
