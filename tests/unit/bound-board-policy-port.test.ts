/**
 * Bound board-policy approval: the Work Board port over a real WorkBoardService
 * (docs/specs/bound-board-policy-approval.md rows 1, 3, 4, 5, 9, 11). Both sides of each boundary:
 * the card lists exactly the waiting inward agent cards; a changed card makes the request stale; the
 * applied record starts exactly the shown cards and later inward cards; a void, a strict write and a
 * changed base each stop it; a caller can never set the marker itself.
 */
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { createBoundPolicyPort, BOUND_TTL_MAX_MINUTES } from '../../src/core/trustJourney/boundBoardPolicyPort.js';

const AGENT: WorkPrincipal = { kind: 'agent' };
const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };

function rig(opts: { durable?: (seq: number) => Promise<void>; owner?: string | null } = {}) {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-12-03T08:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => settings,
    ownerPersonKey: () => (opts.owner === undefined ? 'justin' : opts.owner),
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
    ...(opts.durable ? { awaitDurable: opts.durable } : {}),
  });
  svc.rebuild();
  const port = createBoundPolicyPort(() => svc, () => clock);
  const card = (extra: Record<string, unknown> = {}) => {
    clock += 1000;
    const r = svc.createCard(AGENT, { title: 'Tidy the release notes', need: 'Rewrite in plain words', doneWhen: [{ id: 'd1', text: 'Rewritten', certify: 'agent-may-certify' }], outward: false, ...extra });
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.cardId;
  };
  const workable = (id: string) => svc.view(id)?.card.workable ?? null;
  return { svc, port, card, workable, journal, tick: (ms = 1000) => { clock += ms; } };
}

const FACTS = { countWhenAsked: 0, record: { approvedUnchanged: 0, changed: 0, declined: 0 }, ttlMinutes: 120 };

describe('build: the card names exactly the waiting inward agent cards', () => {
  it('lists the inward agent cards, leaves outward ones out', () => {
    const t = rig();
    const a = t.card(); const b = t.card(); t.card({ outward: true });
    const r = t.port.build(FACTS);
    if (!r.ok) throw new Error(r.message);
    expect(r.change.count).toBe(2);
    expect(r.change.cohort.map((e) => e.split(':')[0]).sort()).toEqual([a, b].sort());
    expect(r.change.cardText).toContain('2');
    expect(r.change.basePolicyRecordId).toBe('none');
  });
  it('with no card waiting: a card that comes before the tap makes it stale; approved, new inward cards start and outward ones still ask', async () => {
    const t = rig();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    expect(r.change).toMatchObject({ count: 0, cohort: [] });
    expect(t.port.check(r.change)).toEqual({ ok: true });
    t.card();
    expect(t.port.check(r.change)).toMatchObject({ ok: false, stale: true });

    const u = rig();
    const q = u.port.build(FACTS); if (!q.ok) throw new Error(q.message);
    u.tick();
    expect(await u.port.apply(q.change, { requestId: 'r1', consumptionId: 'c1' })).toEqual({ ok: true, detail: 'new agent-only cards may start' });
    expect(u.workable(u.card())).toBe(true);
    expect(u.workable(u.card({ outward: true }))).toBe(false);
  });
  it('evidence from before the board-wide approval does not close a card it releases', async () => {
    const t = rig(); const id = t.card({ recommendation: 'Keep them short.', whyYou: 'You know the readers.' });
    expect(t.svc.addEvidence(AGENT, id, { itemId: 'd1', text: 'read the old notes' }).ok).toBe(true);
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    t.tick();
    expect((await t.port.apply(r.change, { requestId: 'r1', consumptionId: 'c1' })).ok).toBe(true);
    expect(t.workable(id)).toBe(true);
    expect(t.svc.claimDone(AGENT, id)).toMatchObject({ ok: false, error: 'result-not-recorded' });
    expect(t.svc.addEvidence(AGENT, id, { itemId: 'd1', text: 'rewrote the notes' }).ok).toBe(true);
    expect(t.svc.claimDone(AGENT, id).ok).toBe(true);
  });
  it('clamps the window to the ceiling', () => {
    const t = rig(); t.card();
    expect(t.port.build({ ...FACTS, ttlMinutes: 99_999 }).ok).toBe(true);
    expect(t.port.ttlMs()).toBe(BOUND_TTL_MAX_MINUTES * 60_000);
  });
  it('refuses when the board is off', () => {
    const port = createBoundPolicyPort(() => null);
    expect(port.build(FACTS)).toMatchObject({ ok: false, reason: 'board-off' });
  });
});

describe('check: a changed list makes the request stale', () => {
  it('is fresh until a card is added or edited, then stale', () => {
    const t = rig(); const a = t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    expect(t.port.check(r.change)).toEqual({ ok: true });
    t.card();
    expect(t.port.check(r.change)).toMatchObject({ ok: false, stale: true });
    const r2 = t.port.rebuild(); if (!r2) throw new Error('rebuild');
    expect(r2.count).toBe(2);
    t.tick();
    expect(t.svc.edit(AGENT, a, { title: 'Something else entirely' }).ok).toBe(true);
    expect(t.port.check(r2)).toMatchObject({ ok: false, stale: true });
  });
  it('a tampered list is refused as not matching, not as stale', () => {
    const t = rig(); t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    expect(t.port.check({ ...r.change, cohortDigest: '0'.repeat(64) })).toMatchObject({ ok: false, stale: false });
  });
});

describe('apply: exactly the shown cards start, and later inward cards', () => {
  it('starts the shown cards, then a later inward card, never a later outward one', async () => {
    const t = rig(); const a = t.card();
    expect(t.workable(a)).toBe(false);
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    const out = await t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    expect(out.ok).toBe(true);
    expect(t.workable(a)).toBe(true);
    expect(t.port.hasBound('c:1')).toBe(true);
    const later = t.card();
    expect(t.workable(later)).toBe(true);
    const outward = t.card({ outward: true });
    expect(t.workable(outward)).toBe(false);
  });
  it('waits for the durable write before any local effect, and a failed durable write changes nothing', async () => {
    let release!: () => void;
    const t = rig({ durable: () => new Promise<void>((res) => { release = res; }) });
    const a = t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    const p = t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    await Promise.resolve();
    expect(t.workable(a)).toBe(false);
    release();
    expect((await p).ok).toBe(true);
    expect(t.workable(a)).toBe(true);
    const f = rig({ durable: async () => { throw new Error('disk'); } });
    const fa = f.card();
    const fr = f.port.build(FACTS); if (!fr.ok) throw new Error(fr.message);
    // Queued but not confirmed durable: not a failure, an unknown that recovery settles.
    expect(await f.port.apply(fr.change, { requestId: 'tr-2', consumptionId: 'c:2' })).toMatchObject({ ok: false, uncertain: true });
    expect(f.workable(fa)).toBe(false);
  });
  it('refuses when the owner is not known here', async () => {
    const t = rig({ owner: null }); t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    expect((await t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' })).ok).toBe(false);
  });
});

describe('taking it back', () => {
  it('a void stops it, and so does writing the strict setting (which reports the superseded approval)', async () => {
    const t = rig(); const a = t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    await t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    expect(t.workable(a)).toBe(true);
    t.tick();
    const s = t.svc.setPolicy(OWNER, 'every-agent-card');
    if (!s.ok) throw new Error(JSON.stringify(s));
    expect(s.supersededBound?.requestId).toBe('tr-1');
    expect(t.workable(a)).toBe(false);

    const v = rig(); const va = v.card();
    const vr = v.port.build(FACTS); if (!vr.ok) throw new Error(vr.message);
    await v.port.apply(vr.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    expect(await v.port.voidConsumption('c:1')).toBe(true);
    expect(v.workable(va)).toBe(false);
  });
  it('after a cancelled approval a fresh card can be built and approved (a voided approval reads as a strict base)', async () => {
    const t = rig(); const a = t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    await t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    t.tick();
    expect(await t.port.voidConsumption('c:1')).toBe(true);
    expect(t.workable(a)).toBe(false);
    const again = t.port.build(FACTS);
    if (!again.ok) throw new Error(again.message);
    expect(again.change.basePolicyRecordId).toBe('wb-policy:bound:c:1');
    t.tick();
    expect((await t.port.apply(again.change, { requestId: 'tr-2', consumptionId: 'c:2' })).ok).toBe(true);
    expect(t.workable(a)).toBe(true);
  });
  it('a saved approval that a newer setting superseded is not reported in force', async () => {
    const t = rig(); t.card();
    const r = t.port.build(FACTS); if (!r.ok) throw new Error(r.message);
    await t.port.apply(r.change, { requestId: 'tr-1', consumptionId: 'c:1' });
    expect(t.port.inForce('c:1')).toBe(true);
    t.tick();
    expect(t.svc.setPolicy(OWNER, 'every-agent-card').ok).toBe(true);
    expect(t.port.hasBound('c:1')).toBe(true);
    expect(t.port.inForce('c:1')).toBe(false);
  });
  it('a caller cannot set the marker or the bound fields on a card', () => {
    const t = rig();
    for (const f of [{ seenPolicy: 'wb-policy:bound:c:1' }, { bound: {} }, { voids: 'c:1' }]) {
      const r = t.svc.createCard(AGENT, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z', certify: 'agent-may-certify' }], ...f });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe('server-only-field');
    }
  });
});
