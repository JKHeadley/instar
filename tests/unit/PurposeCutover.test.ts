/** Project Momentum S11 dispatch cutover and rollback (docs/specs/project-momentum-s11-purpose-review.md §7, §Retirement step 3, Rollback). */
import { describe, it, expect } from 'vitest';
import { planCutover, runCutover, planRollback, runRollback, cutoverMode, closePolicy } from '../../src/core/PurposeCutover.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { PurposeWrite } from '../../src/core/PurposeReviewService.js';

const rec = (type: string, body: Record<string, unknown>, conversationKey = 'momentum:purpose'): MomentumUnionEntry => ({ origin: 'm1', data: { recordType: type, writerRole: 'server', conversationKey, recordKey: `${type}:${Math.random()}`, op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body } });
const daily = rec('purpose-slot', { slotId: 'daily-20261129', kind: 'daily', state: 'complete', scheduledAt: 5 });
const policy = rec('momentum-state', { kind: 'purpose-close-policy', policy: 'hold', at: 4, cardId: 'wc_x' }, 'momentum:agent');
const DISPATCH = '/agent/.instar/state/purpose-review';
const base = { dispatchDir: DISPATCH, observeDir: '/agent/.instar/state/purpose-review-observe', prototypeDir: '/agent/.instar/state/project-alignment', now: Date.parse('2026-11-30T05:00:00Z') };

describe('S11 cutover (§7)', () => {
  it('S11 case 88: refused before a completed daily slot; performed, the new folder exists before the key moves', async () => {
    expect(planCutover({ ...base, entries: [policy], configuredDir: null })).toEqual({ ok: false, reason: 'no-completed-daily-slot' });
    const order: string[] = []; const writes: PurposeWrite[] = []; const notes: string[] = [];
    const out = await runCutover({ ...base, entries: [daily, policy], configuredDir: null }, {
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
    const out = await runCutover({ ...base, entries: [daily, policy], configuredDir: null }, { renderInto: async () => ({ outcome: 'failed' }), write: () => { order.push('write'); return { outcome: 'emitted' }; }, setConfig: () => order.push('set'), cosNote: () => order.push('note') });
    expect(out.ok).toBe(false);
    expect(order).toEqual(['note']);
  });

  it('S11 case 90: a cutover on an agent whose dir points at another review is refused and stays in observe mode, with one note', async () => {
    const notes: string[] = []; const sets: string[] = [];
    const out = await runCutover({ ...base, entries: [daily, policy], configuredDir: '/elsewhere/another-review' }, { renderInto: async () => ({ outcome: 'published' }), write: () => ({ outcome: 'emitted' }), setConfig: (p) => sets.push(p), cosNote: (r) => notes.push(r) });
    expect(out).toMatchObject({ ok: false, reason: 'dir-points-at-another-review' });
    expect(sets).toEqual([]);
    expect(notes).toEqual(['purpose-cutover-dir-points-at-another-review']);
    // The observe folder is another folder too: S8 is never pointed at S11's observe output.
    expect(planCutover({ ...base, entries: [daily, policy], configuredDir: base.observeDir })).toMatchObject({ ok: false });
    // Echo's exception: the prototype folder the retirement itself replaces.
    expect(planCutover({ ...base, entries: [daily, policy], configuredDir: base.prototypeDir }).ok).toBe(true);
  });

  it('F22: the cutover waits for the owner\'s answer on review-proposed closes', () => {
    expect(planCutover({ ...base, entries: [daily], configuredDir: null })).toEqual({ ok: false, reason: 'close-policy-not-answered' });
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
    expect(planCutover({ ...base, entries: [daily, policy, cut], configuredDir: DISPATCH })).toEqual({ ok: false, reason: 'already-cut-over' });
  });
});

describe('S11 cutover compensation', () => {
  it('a config write that fails after the record was written is undone: dir restored, mode observe, record back to scripts', async () => {
    const DIRX = '/agent/.instar/state/purpose-review';
    const entries = [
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
