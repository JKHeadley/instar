/** Project Momentum S11 dispatch cutover and rollback (docs/specs/project-momentum-s11-purpose-review.md §7, §Retirement step 3, Rollback). */
import { describe, it, expect } from 'vitest';
import { planCutover, runCutover, planRollback, runRollback, cutoverMode, closePolicy } from '../../src/core/PurposeCutover.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { PurposeWrite } from '../../src/core/PurposeReviewService.js';

const rec = (type: string, body: Record<string, unknown>, conversationKey = 'momentum:purpose'): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body } });
const daily = rec('purpose-slot', { slotId: 'daily-20261129', kind: 'daily', state: 'complete', scheduledAt: 100 });
const policy = rec('momentum-state', { kind: 'purpose-close-policy', policy: 'hold', at: 4, cardId: 'wc_x' }, 'momentum:agent');
const DISPATCH = '/agent/.instar/state/purpose-review';
const PROTO_VERDICTS = '/agent/.instar/state/handoffs/project-alignment';
const base = { dispatchDir: DISPATCH, observeDir: '/agent/.instar/state/purpose-review-observe', prototypeDir: '/agent/.instar/state/project-alignment', prototypeVerdictsDir: PROTO_VERDICTS, now: Date.parse('2026-11-30T05:00:00Z') };
// Amendment ask 4: the graduation evidence (7 daily reviews, all before `daily` at scheduledAt 100, 21 window checks, 30 compared pairs at 80% or more).
const slots = (kind: 'daily' | 'window', n: number) => Array.from({ length: n }, (_, i) => rec('purpose-slot', { slotId: `${kind}-2026111${i % 10}-${String(i).padStart(4, '0')}`, kind, state: 'complete', scheduledAt: 1 + i }));
const comparisons = (agree: number, disagree: number) => Array.from({ length: agree + disagree }, (_, i) => rec('purpose-outcome', { subjectType: 'prototype-comparison', subjectRef: `cmp/window-${i}`, slotId: `window-${i}`, leaseEpoch: 1, outcome: i < agree ? 'agree' : 'disagree', s11Verdict: 'aligned', at: 1 }, `telegram:${1000 + i}`));
const graduated = [...slots('daily', 6), ...slots('window', 21), ...comparisons(27, 3)];

describe('S11 cutover (§7)', () => {
  it('S11 case 88: refused before a completed daily slot; performed, the new folder exists before the key moves', async () => {
    expect(planCutover({ ...base, entries: [policy], configuredDir: null })).toEqual({ ok: false, reason: 'no-completed-daily-slot' });
    const order: string[] = []; const writes: PurposeWrite[] = []; const notes: string[] = [];
    const out = await runCutover({ ...base, entries: [...graduated, daily, policy], configuredDir: null }, {
      renderInto: async (dir, slot) => { order.push(`render:${dir}:${slot}`); return { outcome: 'published' }; },
      write: (r) => { order.push(`write:${String(r.body.kind)}`); writes.push(r); return { outcome: 'emitted' }; },
      setConfig: (p, v) => { order.push(`set:${p}=${String(v)}`); },
      cosNote: (r) => notes.push(r),
    });
    expect(out.ok).toBe(true);
    expect(order).toEqual([
      `render:${DISPATCH}:daily-20261129`, 'write:cutover',
      `set:projectMomentum.purposeReview.dir=${DISPATCH}`, 'set:projectMomentum.purposeReview.builtin.mode=dispatch',
    ]);
    expect(writes[0].body).toMatchObject({ kind: 'cutover', mode: 'builtin', lastDailySlot: 'daily-20261129' });
    expect(notes).toEqual([]);
  });

  it('a render that fails stops the cutover before the record or the config moves', async () => {
    const order: string[] = [];
    const out = await runCutover({ ...base, entries: [...graduated, daily, policy], configuredDir: null }, { renderInto: async () => ({ outcome: 'failed' }), write: () => { order.push('write'); return { outcome: 'emitted' }; }, setConfig: () => order.push('set'), cosNote: () => order.push('note') });
    expect(out.ok).toBe(false);
    expect(order).toEqual(['note']);
  });

  it('S11 case 90: a cutover on an agent whose dir points at another review is refused and stays in observe mode, with one note', async () => {
    const notes: string[] = []; const sets: string[] = [];
    const out = await runCutover({ ...base, entries: [...graduated, daily, policy], configuredDir: '/elsewhere/another-review' }, { renderInto: async () => ({ outcome: 'published' }), write: () => ({ outcome: 'emitted' }), setConfig: (p) => sets.push(p), cosNote: (r) => notes.push(r) });
    expect(out).toMatchObject({ ok: false, reason: 'dir-points-at-another-review' });
    expect(sets).toEqual([]);
    expect(notes).toEqual(['purpose-cutover-dir-points-at-another-review']);
    // The observe folder is another folder too: S8 is never pointed at S11's observe output.
    expect(planCutover({ ...base, entries: [...graduated, daily, policy], configuredDir: base.observeDir })).toMatchObject({ ok: false });
    // Echo's exception: the prototype folder the retirement itself replaces.
    expect(planCutover({ ...base, entries: [...graduated, daily, policy], configuredDir: base.prototypeDir }).ok).toBe(true);
  });

  it('F22: the cutover waits for the owner\'s answer on review-proposed closes', () => {
    expect(planCutover({ ...base, entries: [...graduated, daily], configuredDir: null })).toEqual({ ok: false, reason: 'close-policy-not-answered' });
    expect(closePolicy([policy])).toBe('hold');
  });

  it('S11 case 88 (rollback half): the record goes back to scripts, the reader back to the prototype folder, and Echo\'s steps are named for the owner session', () => {
    const cut = rec('momentum-state', { kind: 'cutover', mode: 'builtin', at: '2026-11-30T05:00:00.000Z', lastDailySlot: 'daily-20261129' }, 'momentum:agent');
    expect(cutoverMode([cut])).toBe('builtin');
    const sets: Array<[string, unknown]> = []; const writes: PurposeWrite[] = [];
    const { external } = runRollback({ entries: [daily, cut], prototypeDir: base.prototypeDir, archived: true, now: base.now + 1 }, { write: (r) => { writes.push(r); return { outcome: 'emitted' }; }, setConfig: (p, v) => sets.push([p, v]) });
    expect(writes[0].body).toMatchObject({ kind: 'cutover', mode: 'scripts' });
    expect(sets).toEqual([['projectMomentum.purposeReview.builtin.mode', 'observe'], ['projectMomentum.purposeReview.dir', base.prototypeDir]]);
    expect(external.map((e) => e.step).join(' ')).toMatch(/next-steps\.json from the built-in's confirmed purpose-deliverable records/);
    expect(planRollback({ entries: [], prototypeDir: null, archived: false, now: 1 }).external).toHaveLength(2);
    expect(planCutover({ ...base, entries: [...graduated, daily, policy, cut], configuredDir: DISPATCH })).toEqual({ ok: false, reason: 'already-cut-over' });
  });
});

describe('S11 cutover compensation', () => {
  it('a config write that fails after the record was written is undone: dir restored, mode observe, record back to scripts', async () => {
    const DIRX = '/agent/.instar/state/purpose-review';
    const entries = [
      ...slots('daily', 6), ...slots('window', 21),
      { origin: 'm', data: { recordType: 'purpose-slot', conversationKey: 'momentum:purpose', body: { slotId: 'daily-20261129', kind: 'daily', state: 'complete', scheduledAt: 1 } } },
      { origin: 'm', data: { recordType: 'momentum-state', conversationKey: 'momentum:agent', body: { kind: 'purpose-close-policy', policy: 'hold', at: 1, cardId: 'wc_x' } } },
    ] as never;
    const writes: Array<Record<string, unknown>> = []; const sets: string[] = []; const notes: string[] = [];
    const out = await runCutover({ entries, configuredDir: null, dispatchDir: DIRX, observeDir: '/o', prototypeDir: null, now: 1_000 }, {
      renderInto: async () => ({ outcome: 'published' }),
      write: (r) => { writes.push(r.body); return { outcome: 'emitted' }; },
      setConfig: (p, v) => { sets.push(`${p}=${String(v)}`); if (p.endsWith('builtin.mode') && v === 'dispatch') throw new Error('disk full'); },
      cosNote: (r) => notes.push(r),
    });
    expect(out).toMatchObject({ ok: false, reason: 'config-write-failed-compensated' });
    expect(writes.map((w) => w.mode)).toEqual(['builtin', 'scripts']);
    expect(sets).toContain('projectMomentum.purposeReview.dir=null');
    expect(sets.at(-1)).toBe('projectMomentum.purposeReview.builtin.mode=observe');
    expect(notes).toEqual(['purpose-cutover-compensated']);
  });
});

describe('S11 amendment ask 4: cutover waits for the graduation evidence', () => {
  const plan = (entries: MomentumUnionEntry[], over: Record<string, unknown> = {}) => planCutover({ ...base, entries: [...entries, policy], configuredDir: null, ...over });
  it('S11 case 137: refused below 7 daily reviews, below 21 window checks, below 30 compared pairs and below 80% agreement', () => {
    expect(plan([...slots('daily', 5), daily, ...slots('window', 21), ...comparisons(30, 0)])).toEqual({ ok: false, reason: 'graduation-daily-reviews' });
    expect(plan([...slots('daily', 6), daily, ...slots('window', 20), ...comparisons(30, 0)])).toEqual({ ok: false, reason: 'graduation-window-checks' });
    expect(plan([...slots('daily', 6), daily, ...slots('window', 21), ...comparisons(29, 0)])).toEqual({ ok: false, reason: 'comparison-too-few-pairs' });
    expect(plan([...slots('daily', 6), daily, ...slots('window', 21), ...comparisons(23, 7)])).toEqual({ ok: false, reason: 'comparison-below-threshold' });
    expect(plan([...slots('daily', 6), daily, ...slots('window', 21), ...comparisons(24, 6)]).ok).toBe(true); // exactly 80%
  });
  it('not-comparable rows never count as agreement', () => {
    const nc = Array.from({ length: 40 }, (_, i) => rec('purpose-outcome', { subjectType: 'prototype-comparison', subjectRef: `cmp/x-${i}`, slotId: `x-${i}`, leaseEpoch: 1, outcome: 'not-comparable:s11-couldnt-check', s11Verdict: 'couldnt-check', at: 1 }, `telegram:${2000 + i}`));
    expect(plan([...slots('daily', 6), daily, ...slots('window', 21), ...comparisons(20, 0), ...nc])).toEqual({ ok: false, reason: 'comparison-too-few-pairs' });
  });
  it('a prototype with no verdict folder configured refuses; an agent with no prototype needs only the slot counts', () => {
    expect(plan([...graduated, daily], { prototypeVerdictsDir: null })).toEqual({ ok: false, reason: 'comparison-not-configured' });
    expect(plan([...slots('daily', 6), daily, ...slots('window', 21)], { prototypeDir: null, prototypeVerdictsDir: null }).ok).toBe(true);
  });
  it('a refusal is one Chief of Staff note and nothing moves', async () => {
    const notes: string[] = []; const moved: string[] = [];
    const out = await runCutover({ ...base, entries: [daily, policy], configuredDir: null }, { renderInto: async () => { moved.push('render'); return { outcome: 'published' }; }, write: () => { moved.push('write'); return { outcome: 'emitted' }; }, setConfig: (p) => moved.push(p), cosNote: (r) => notes.push(r) });
    expect(out).toMatchObject({ ok: false, reason: 'graduation-daily-reviews' });
    expect(moved).toEqual([]);
    expect(notes).toEqual(['purpose-cutover-graduation-daily-reviews']);
  });
});
