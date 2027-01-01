/**
 * cos-measured-done-items at the loop (docs/specs/cos-measured-done-items.md §§2.1–2.3): the review, designation, notice,
 * receipt verification (check B), restore and report paths, on the real store schema. Tests 6, 14, 22, 23 and the
 * stripped / deterministic-check cases raised in review (Jobs and Projects c4baa692).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { chiefOfStaffRecordStoreSchema, buildRenewal, buildBindingPut, buildCheckEvent, doneItemCheckRef, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, boundProjects, type ChiefOfStaffLoopDeps, type EvidenceBundle } from '../../src/core/ChiefOfStaffLoop.js';
// @ts-expect-error — plain-JS console module
import { chiefOfStaffNeedRows } from '../../dashboard/console/needs-model.js';
import { REVIEW_WRITER as REVIEW_WRITER_NAME, type NoticeReceipt, type MeasuredProject, type RemeasureSender, type RemeasureState } from '../../src/core/ChiefOfStaffMeasuredItems.js';
import { remeasureSender } from '../../src/server/chiefOfStaffAgentItemRoute.js';

const CK = 'telegram:42';
const ROOT = 'telegram:1';
const REVIEWER = 'telegram:777';
const T0 = Date.parse('2026-12-21T08:00:00Z');
const ITEM = 'The retest passes on the M5 twice';
const COND = 'Two consecutive green retests on the M5';
const WHY = 'A test result anyone can read, not a choice for the owner';
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });

class FakeJournal {
  entries: UnionEntry[] = []; clock = 1; seq = 0;
  emit(origin: string) {
    return (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++this.clock, logical: 0, node: origin };
      const data = build(hlc, origin); if (!data) return { outcome: 'dropped' };
      const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return { outcome: 'dropped:schema' };
      this.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin }, origin }); return { outcome: 'emitted', seq: ++this.seq };
    };
  }
}

interface W { j: FakeJournal; now: number; receipts: Record<string, NoticeReceipt>; doneItems: Record<string, 'pass' | 'fail' | 'unknown'> }
const w0 = (): W => ({ j: new FakeJournal(), now: T0, receipts: {}, doneItems: { pr: 'pass' } });
const link = (ck: string, item: string, token: string) => `https://studio.example/restore?t=${token}`;
function loop(w: W, over: Partial<ChiefOfStaffLoopDeps> = {}): ChiefOfStaffLoop {
  const config = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS });
  const bundle = (): EvidenceBundle => ({ conversationKey: CK, items: [{ id: 'run', source: 'run', ageMs: 1000, value: 'none', unknown: false }], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: { ...w.doneItems }, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null, overdueCommitments: 0 });
  const deps: ChiefOfStaffLoopDeps = {
    now: () => w.now, machineId: 'm_a', enabled: () => true, holdsLease: () => true, config: () => config,
    journal: { emit: w.j.emit('m_a'), loadUnion: () => w.j.entries.slice(), readDashboard: async () => ({ complete: w.j.entries.slice(), recent: w.j.entries.slice() }), awaitDurable: async () => {} },
    verifyRenewal: () => true, gather: async () => bundle(),
    judge: async () => ({ verdict: 'moving', citedIds: ['run'], reason: 'r' }),
    protocol: { claim: async () => ({ outcome: 'started', runId: 'r' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true } as unknown as ChiefOfStaffLoopDeps['protocol'],
    mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 8,
    rootConversationKey: () => ROOT, restoreSecret: () => 'test-secret', restoreLink: link,
    noticeReceipt: (ref) => w.receipts[ref] ?? null,
    ...over,
  };
  return new ChiefOfStaffLoop(deps);
}
function bind(w: W, more: string[] = []) {
  w.j.emit('m_a')(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Agent Management', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'b', kind: 'judgment', text: ITEM }, ...more.map((id) => ({ id, kind: 'judgment', text: `Retest ${id} passes` }))], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - 3_600_000).toISOString() } as never));
}
const refOf = (w: W, ck = CK, id = 'b') => { const p = boundProjects(w.j.entries).find((x) => x.conversationKey === ck)!; const it = p.doneDefinition.find((i) => i.id === id)!; return doneItemCheckRef(p.goal, it.id, it.text); };
const project = (w: W) => boundProjects(w.j.entries).find((p) => p.conversationKey === CK)!;
const measured = (l: ChiefOfStaffLoop) => (l.projectDetail(CK) as { measured: MeasuredProject }).measured;
const itemB = (l: ChiefOfStaffLoop) => measured(l).items.find((i) => i.itemId === 'b')!;

async function designated(w: W, l: ChiefOfStaffLoop, restoreKey = 'none', id = 'b') {
  const c = await l.classifyItem({ conversationKey: CK, itemId: id, checkRef: refOf(w, CK, id), classification: 'technical', reason: 'A measurable retest', reviewerConversation: REVIEWER, session: 'echo-reviewer' });
  if (!c.ok) throw new Error(c.error);
  const rv = await l.measureReview({ conversationKey: CK, itemId: id, checkRef: refOf(w, CK, id), verdict: 'agree', condition: COND, restoreKey, reviewerConversation: REVIEWER, session: 'echo-reviewer' });
  if (!rv.ok) throw new Error(rv.error);
  const d = await l.designate({ conversationKey: CK, itemId: id, condition: COND, why: WHY, reviewKey: rv.reviewKey, restoreKey, session: 'echo-chief' });
  if (!d.ok) throw new Error(d.error);
  return { reviewKey: rv.reviewKey, assignmentId: d.assignmentId };
}
async function noticed(w: W, l: ChiefOfStaffLoop, assignmentId: string, ref = 'msg-1', receipt?: Partial<NoticeReceipt>) {
  const r = await l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId, messageRef: ref });
  if (!r.ok) throw new Error(r.error);
  const action = l.restoreAction(CK, 'b', assignmentId)!;
  w.receipts[ref] = { messageRef: ref, outbound: true, status: 'delivered', conversationKey: ROOT, text: `Moved to agents: ${ITEM}. Why: ${WHY}. Restore: ${action}`, ...receipt };
  await l.confirmNotices(project(w));
  return action;
}

describe('designate → notice → verified receipt (tests 14, 22, 23)', () => {
  it('the item moves only after a verified delivered notice, and the report route then accepts the current assignment', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    expect(itemB(l).state).toBe('owner-decision');
    expect(measured(l).noticesPending).toHaveLength(1);
    await noticed(w, l, assignmentId);
    expect(itemB(l).moved).toBe(true);
    expect(itemB(l).state).toBe('measuring');
    const stale = await l.agentItemReport({ conversationKey: CK, itemId: 'b', state: 'met', evidence: 'log', assignmentId: 'x', generation: 'none', nextCheckBy: undefined, session: 's' });
    expect(stale).toEqual({ ok: false, status: 409, error: 'stale-report' });
    const ok = await l.agentItemReport({ conversationKey: CK, itemId: 'b', state: 'met', evidence: 'two green runs', assignmentId, generation: 'none', nextCheckBy: undefined, session: 's' });
    expect(ok.ok).toBe(true);
    expect(itemB(l).state).toBe('evidence-met');
  });
  const misses: Array<[string, Partial<NoticeReceipt>]> = [
    ['queued only', { status: 'queued' }],
    ['retrying', { status: 'retrying' }],
    ['the wrong recipient', { conversationKey: 'telegram:999' }],
    ['another restore link', { text: `Moved to agents: ${ITEM}. Why: ${WHY}. Restore: LINK` }],
    ['no restore action', { text: `Moved to agents: ${ITEM}. Why: ${WHY}.` }],
  ];
  it.each(misses)('a receipt with %s keeps the item visible', async (_n, receipt) => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    const action = l.restoreAction(CK, 'b', assignmentId)!;
    if (receipt.text) receipt.text = receipt.text.replace('LINK', action.replace(/t=.*/, 't=wrong'));
    await noticed(w, l, assignmentId, 'msg-1', receipt);
    expect(itemB(l).moved).toBe(false);
    expect(itemB(l).state).toBe('owner-decision');
  });
  it('an inbound copy of the notice, or another outbound message with the same text and link, never confirms it', async () => {
    for (const bad of [{ outbound: false }, { messageRef: 'msg-other' }] as const) {
      const w = w0(); bind(w); const l = loop(w);
      const { assignmentId } = await designated(w, l);
      await noticed(w, l, assignmentId, 'msg-1', bad);
      expect(itemB(l).moved).toBe(false);
      expect(itemB(l).state).toBe('owner-decision');
    }
  });
  it('a receipt for a different message id never confirms this notice', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    await l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId, messageRef: 'msg-1' });
    w.receipts['msg-other'] = { status: 'delivered', conversationKey: ROOT, text: `${ITEM} ${WHY} ${l.restoreAction(CK, 'b', assignmentId)}` };
    await l.confirmNotices(project(w));
    expect(itemB(l).state).toBe('owner-decision');
  });
  it('without a receipt reader, a restore secret or a root, nothing moves', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    expect(itemB(l).moved).toBe(true);
    w.receipts = {}; // the receipt is gone (unreadable source): a restarted process re-checks it and keeps the item visible
    expect(itemB(loop(w)).moved).toBe(false);
    expect(itemB(loop(w, { restoreSecret: () => null })).moved).toBe(false);
    expect(itemB(loop(w, { rootConversationKey: () => null })).moved).toBe(false);
  });
});

describe('one plain message about several items (check B by the restore link)', () => {
  const IDS = ['b', 'c', 'd'];
  const three = async () => {
    const w = w0(); bind(w, ['c', 'd']); const l = loop(w);
    const ids: Record<string, string> = {}, links: Record<string, string> = {};
    for (const id of IDS) { ids[id] = (await designated(w, l, 'none', id)).assignmentId; links[id] = l.restoreAction(CK, id, ids[id])!; }
    const send = async (text: string, ref = 'msg-1') => {
      w.receipts[ref] = { messageRef: ref, outbound: true, status: 'delivered', conversationKey: ROOT, text };
      for (const id of IDS) await l.recordMoveNotice({ conversationKey: CK, itemId: id, assignmentId: ids[id], messageRef: ref });
      await l.confirmNotices(project(w));
    };
    const told = (from = l) => measured(from).items.filter((i) => i.moved).map((i) => i.itemId);
    return { w, l, links, send, told };
  };
  it('three complete links in one message tell about three items, also after a restart; a missing one is not told', async () => {
    const a = await three();
    await a.send(`Agents now check three tests themselves, because anyone can read the result. Take one back: first ${a.links.b}, second (${a.links.c}), third ${a.links.d}.`);
    expect(a.told()).toEqual(IDS);
    expect(a.told(loop(a.w))).toEqual(IDS);
    const b = await three();
    await b.send(`Agents now check these tests themselves. Take one back: [the first](${b.links.b}) or "${b.links.d}"!`);
    expect(b.told()).toEqual(['b', 'd']);
  });
  it('a part of a link, a longer one, one inside another address, or links without a word tell nothing', async () => {
    const a = await three();
    const bad = [(x: string) => x.slice(0, -1), (x: string) => `${x}0`, (x: string) => `${x}.0`, (x: string) => `${x}&x=1`, (x: string) => `${x}$more`, (x: string) => `${x})extra`, (x: string) => `see:${x}`, (x: string) => `https://other.example/?u=${x}`];
    for (const [n, change] of bad.entries()) await a.send(`Agents now check these tests themselves. Take one back: ${IDS.map((id) => change(a.links[id])).join(' ')}`, `msg-${n}`);
    await a.send(IDS.map((id) => a.links[id]).join('\n'), 'msg-bare');
    expect(a.told()).toEqual([]);
  });
  it('after a restore and a new designation only a message with the new link tells about the item', async () => {
    const a = await three();
    await a.send(`Agents now check this test themselves. Take it back: ${a.links.b}`);
    expect(a.told()).toEqual(['b']);
    expect((await a.l.restoreItem({ conversationKey: CK, itemId: 'b', token: a.links.b.split('t=')[1] })).ok).toBe(true);
    const again = await designated(a.w, a.l, itemB(a.l).restoreKey);
    const link = a.l.restoreAction(CK, 'b', again.assignmentId)!;
    expect(link).not.toBe(a.links.b);
    const tell = async (ref: string, text: string) => {
      a.w.receipts[ref] = { messageRef: ref, outbound: true, status: 'delivered', conversationKey: ROOT, text };
      expect((await a.l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId: again.assignmentId, messageRef: ref })).ok).toBe(true);
      await a.l.confirmNotices(project(a.w));
    };
    await tell('msg-2', `Agents now check this test themselves. Take it back: ${a.links.b}`);
    expect(a.told()).toEqual([]);
    await tell('msg-3', `Agents check this test again. Take it back: ${link}`);
    expect(a.told()).toEqual(['b']);
  });
});

describe('check A at the route (test 22)', () => {
  it('a review from the root or the project conversation is refused; dissent, mismatches and spent reviews fail', async () => {
    const w = w0(); bind(w); const l = loop(w);
    await l.classifyItem({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), classification: 'technical', reason: 'r', reviewerConversation: REVIEWER, session: 's' });
    for (const rc of [ROOT, CK]) expect(await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: rc, session: 's' })).toEqual({ ok: false, status: 403, error: 'review-not-distinct' });
    const dis = await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'dissent', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' });
    if (!dis.ok) throw new Error('x');
    expect(await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: dis.reviewKey, restoreKey: 'none', session: 'c' })).toMatchObject({ ok: false, error: 'review-mismatch' });
    const ag = await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' });
    if (!ag.ok) throw new Error('x');
    expect(await l.designate({ conversationKey: CK, itemId: 'b', condition: 'another condition', why: WHY, reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' })).toMatchObject({ ok: false, error: 'review-mismatch' });
    expect(await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: 'echo-reviewer', restoreKey: 'none', session: 'c' })).toMatchObject({ ok: false, error: 'review-not-found' });
    const first = await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' });
    expect(first.ok).toBe(true);
    // An identical retry returns the original id with no second write; a changed payload is refused.
    const before = w.j.entries.length;
    w.now += 60_000;
    const retry = await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' });
    expect(retry).toEqual({ ok: true, assignmentId: (first as { assignmentId: string }).assignmentId, retry: true });
    expect(w.j.entries.length).toBe(before);
    expect(await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: 'a different why', reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' })).toMatchObject({ ok: false, error: 'review-spent' });
  });
  it('concurrent designations citing one review: exactly one write', async () => {
    const w = w0(); bind(w); const l = loop(w);
    await l.classifyItem({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), classification: 'technical', reason: 'r', reviewerConversation: REVIEWER, session: 's' });
    const ag = await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' });
    if (!ag.ok) throw new Error('x');
    const [a, b] = await Promise.all([
      l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' }),
      l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: 'other why', reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' }),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(w.j.entries.filter((e) => e.data.event === 'item-measured')).toHaveLength(1);
  });
  it('a personal item is refused (409 personal-judgment)', async () => {
    const w = w0();
    w.j.emit('m_a')(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Agent Management', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'b', kind: 'judgment', text: ITEM, personal: true }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0).toISOString() } as never));
    const l = loop(w);
    const def = project(w).doneDefinition.find((i) => i.id === 'b') as Record<string, unknown>;
    const ag = await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' });
    if (!ag.ok) throw new Error('x');
    const r = await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: ag.reviewKey, restoreKey: 'none', session: 'c' });
    expect(def.personal).toBe(true); // the owner's mark survives the binding schema
    expect(r).toEqual({ ok: false, status: 409, error: 'personal-judgment' });
    expect(w.j.entries.filter((e) => e.data.event === 'item-measured')).toHaveLength(0);
  });
});

describe('restore (tests 6, 14, 23)', () => {
  it('a restore from the notice action before the receipt, and after it, both leave the item with the owner', async () => {
    for (const order of ['before', 'after'] as const) {
      const w = w0(); bind(w); const l = loop(w);
      const { assignmentId } = await designated(w, l);
      const token = l.restoreAction(CK, 'b', assignmentId)!.split('t=')[1];
      if (order === 'before') {
        expect((await l.restoreItem({ conversationKey: CK, itemId: 'b', token })).ok).toBe(true);
        // After a restore the designation is void: no notice is recorded for it, and a late receipt confirms nothing.
        expect(await l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId, messageRef: 'msg-1' })).toEqual({ ok: false, status: 409, error: 'stale-designation' });
        w.receipts['msg-1'] = { status: 'delivered', conversationKey: ROOT, text: `${ITEM} ${WHY} ${l.restoreAction(CK, 'b', assignmentId)}` };
      } else await noticed(w, l, assignmentId);
      if (order === 'after') expect((await l.restoreItem({ conversationKey: CK, itemId: 'b', token })).ok).toBe(true);
      await l.confirmNotices(project(w)); // a retried receipt after the restore
      expect(itemB(l).state).toBe('owner-decision');
    }
  });
  it('shares a short read across link checks and refreshes after two seconds', async () => {
    const w = w0(); bind(w);
    let reads = 0;
    const l = loop(w, { journal: {
      emit: w.j.emit('m_a'), loadUnion: () => { reads++; return w.j.entries.slice(); },
      readDashboard: async () => ({ complete: w.j.entries.slice(), recent: w.j.entries.slice() }), awaitDurable: async () => {},
    } });
    const { assignmentId } = await designated(w, l);
    const token = l.restoreAction(CK, 'b', assignmentId)!.split('t=')[1];
    reads = 0;
    w.now += 2_000;
    for (const ck of [CK, 'telegram:999']) {
      expect(l.restoreCheckFor(ck, 'b', '0'.repeat(32))).toBe(false);
      expect(await l.restoreItem({ conversationKey: ck, itemId: 'b', token: '0'.repeat(32) }))
        .toEqual({ ok: false, status: 403, error: 'bad-restore-token' });
    }
    expect(l.restoreCheckFor(CK, 'b', 'é'.repeat(32))).toBe(false);
    expect(l.restoreCheckFor(CK, 'b', token)).toBe(true);
    expect(reads).toBe(1);
    w.now += 2_000;
    expect(l.restoreCheckFor(CK, 'b', token)).toBe(true);
    expect(reads).toBe(2);
    const snapshot = w.j.entries;
    const remaining = snapshot.filter(e => e.data.event !== 'item-measured');
    expect(remaining.length).toBe(snapshot.length - 1);
    w.j.entries = remaining.slice();
    expect(project(w).conversationKey).toBe(CK);
    expect(l.restoreView(CK, 'b', token)).toBeNull();
    w.j.entries = snapshot;
    expect(l.restoreCheckFor(CK, 'b', token)).toBe(true);
    w.j.entries = remaining.slice();
    expect(await l.restoreItem({ conversationKey: CK, itemId: 'b', token }))
      .toEqual({ ok: false, status: 403, error: 'bad-restore-token' });
    expect(w.j.entries).toEqual(remaining);
  });
  it('a wrong token is refused and writes nothing; a delivered M1 still restores after a later retry fails', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    const a1 = await noticed(w, l, assignmentId, 'msg-1');
    await noticed(w, l, assignmentId, 'msg-2', { status: 'failed' });
    expect(await l.restoreItem({ conversationKey: CK, itemId: 'b', token: 'nope' })).toEqual({ ok: false, status: 403, error: 'bad-restore-token' });
    expect((await l.restoreItem({ conversationKey: CK, itemId: 'b', token: a1.split('t=')[1] })).ok).toBe(true);
    expect(itemB(l).state).toBe('owner-decision');
  });
});

describe('fails toward visible (Jobs and Projects c4baa692)', () => {
  it('a stripped record on the project: every item stays the owner\'s and the report route refuses', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    expect(itemB(l).moved).toBe(true);
    const h = project(w).binding.bindingHlc!;
    w.j.emit('m_b')(`lifecycle:${CK}:x`, (hlc) => ({ recordType: 'binding-lifecycle', conversationKey: CK, event: 'item-owner-decision', bindingHlc: h, by: 'owner-tap', at: new Date(T0).toISOString(), hlc }));
    expect(measured(l).stripped).toBe(true);
    expect(itemB(l).moved).toBe(false);
    expect(itemB(l).state).toBe('owner-decision');
    expect(await l.agentItemReport({ conversationKey: CK, itemId: 'b', state: 'met', evidence: 'x', assignmentId, generation: 'none', nextCheckBy: undefined, session: 's' })).toEqual({ ok: false, status: 409, error: 'item-not-technical' });
  });
  it('the project detail uses the newest check: complete only while the deterministic check passes', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    await l.agentItemReport({ conversationKey: CK, itemId: 'b', state: 'met', evidence: 'two green runs', assignmentId, generation: 'none', nextCheckBy: undefined, session: 's' });
    expect(measured(l).rule).toBeNull(); // no check recorded yet: unknown is not a pass
    await l.tick();
    expect(measured(l).rule).toBe('complete');
    w.doneItems = { pr: 'fail' }; w.now += 25 * 3_600_000;
    await l.tick();
    expect(measured(l).rule).toBeNull();
  });
});

describe('test 1: the real unmarked shapes stay protected without any owner tap (Chief ac12a2ef, Jobs and Projects 0a471634)', () => {
  // The four personal-decision projects as stored today (read through GET /chief-of-staff/projects): deterministic item
  // `a` passing, and unmarked judgment `b` with certify owner-confirms. Goals and texts are sanitized; the keys are test
  // fixtures, never product constants.
  const PERSONAL = [
    { ck: 'telegram:137342', a: 'The page is published', b: 'Pick the plan to keep' },
    { ck: 'telegram:128732', a: 'The import finished', b: 'Decide whether the result is good enough' },
    { ck: 'telegram:134088', a: 'The pull request merged', b: 'Choose which version to send' },
    { ck: 'telegram:136110', a: 'The check is green', b: 'Say whether this is what you wanted' },
  ];
  const bindP = (w: W, f: { ck: string; a: string; b: string }) => w.j.emit('m_a')(`binding:${f.ck}`, buildBindingPut({ conversationKey: f.ck, goal: `Project ${f.ck.slice(-3)}`, checkCadenceHours: 24, doneDefinition: [{ id: 'a', kind: 'deterministic', text: f.a }, { id: 'b', kind: 'judgment', text: f.b, certify: 'owner-confirms' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(T0 - 3_600_000).toISOString() } as never));
  const tryMove = async (w: W, l: ChiefOfStaffLoop, ck: string) => {
    const rv = await l.measureReview({ conversationKey: ck, itemId: 'b', checkRef: refOf(w, ck, 'b'), verdict: 'agree', condition: 'a plausible condition', restoreKey: 'none', reviewerConversation: REVIEWER, session: 'r' });
    if (!rv.ok) throw new Error(rv.error);
    return l.designate({ conversationKey: ck, itemId: 'b', condition: 'a plausible condition', why: 'looks technical', reviewKey: rv.reviewKey, restoreKey: 'none', session: 'c' });
  };
  // One world, observed the way the owner sees it: the recorded verdicts, the note with its Confirm action, the
  // project row of GET /chief-of-staff and the Needs You rows built from it (schema 1), and the wait-card sync input
  // that feeds the owner card (schema 2).
  const world = () => {
    const w = w0(); w.doneItems = { a: 'pass' };
    const notes: string[] = []; const actions: unknown[] = []; const synced: Array<{ projects: unknown; states: unknown }> = [];
    const l = loop(w, {
      sendNote: async (t, act) => { notes.push(t); actions.push(act); },
      waitCards: { sync: (inp) => { synced.push({ projects: inp.projects, states: [...inp.states.entries()].map(([k, s]) => [k, { lastVerdict: s.lastVerdict, waitKind: (s as { waitKind?: unknown }).waitKind ?? null }]) }); return {} as never; } },
    });
    return { w, l, notes, actions, synced };
  };
  const observe = async (x: ReturnType<typeof world>) => {
    const verdicts = x.w.j.entries.filter((e) => e.data.recordType === 'check-event').map((e) => [e.data.conversationKey, e.data.verdict]);
    const snap = await x.l.dashboardSnapshot();
    const rows = snap.projects.map((p: Record<string, unknown>) => ({ conversationKey: p.conversationKey, lastVerdict: p.lastVerdict, waitKind: p.waitKind ?? null }));
    const needs = chiefOfStaffNeedRows({ ok: true, data: { lease: { live: true }, projects: snap.projects } }, x.w.now).map((r: Record<string, unknown>) => ({ key: r.key, main: r.main, sub: r.sub, action: r.action, waitKind: r.waitKind ?? null }));
    // Each message marks its own Done, so the marks of two worlds differ.
    const actions = JSON.parse(JSON.stringify(x.actions).replace(/(cos:confirm-done:[^"]*)~[0-9a-f]{8}"/g, '$1"'));
    return { verdicts, notes: x.notes, actions, rows, needs, synced: x.synced.at(-1) ?? null };
  };

  it('classified personal and then challenged, every project keeps its confirm verdict, card and Needs You row unchanged', async () => {
    const control = world(); const challenged = world();
    for (const f of PERSONAL) { bindP(control.w, f); bindP(challenged.w, f); }
    for (const f of PERSONAL) {
      const l = challenged.l, ck = f.ck;
      expect((await l.classifyItem({ conversationKey: ck, itemId: 'b', classification: 'personal', reason: 'the owner\'s own choice', reviewerConversation: REVIEWER, session: 'r' })).ok).toBe(true);
      // A conflicting technical proposal from another distinct conversation does not lift the block.
      expect((await l.classifyItem({ conversationKey: ck, itemId: 'b', checkRef: refOf(challenged.w, ck, 'b'), classification: 'technical', reason: 'conflicting', reviewerConversation: 'telegram:888', session: 'r2' })).ok).toBe(true);
      expect(await tryMove(challenged.w, l, ck)).toEqual({ ok: false, status: 409, error: 'personal-judgment' });
      const m = (l.projectDetail(ck) as { measured: MeasuredProject }).measured;
      expect(m.items.map((i) => [i.itemId, i.classification, i.state, i.moved])).toEqual([['b', 'blocked', 'owner-decision', false]]);
    }
    expect(challenged.w.j.entries.filter((e) => e.data.event === 'item-measured')).toHaveLength(0);
    await control.l.tick(); await challenged.l.tick();
    const [c, x] = [await observe(control), await observe(challenged)];
    // The passing automatic check makes each project a confirm: waiting on the owner, with a Confirm done action.
    expect(c.verdicts.map((v) => v[1])).toEqual(['waiting-on-user', 'waiting-on-user', 'waiting-on-user', 'waiting-on-user']);
    expect(c.needs.filter((r) => String(r.key).startsWith('need:cos:waiting:') && r.waitKind === 'confirm')).toHaveLength(4);
    expect(c.rows.every((r) => r.lastVerdict === 'waiting-on-user' && r.waitKind === 'confirm')).toBe(true);
    expect(JSON.stringify(c.actions)).toContain('cos:confirm-done:telegram:137342');
    expect(c.synced).not.toBeNull();
    // And the challenged world is identical on every surface.
    expect(x).toEqual(c);
  });

  it('a previously unseen unmarked item with no classification, or an inconclusive one, is refused and keeps its confirm', async () => {
    const control = world(); const challenged = world();
    const f = { ck: 'telegram:5555', a: 'The build passes', b: 'Something nobody has looked at' };
    bindP(control.w, f); bindP(challenged.w, f);
    const l = challenged.l;
    expect(await tryMove(challenged.w, l, f.ck)).toEqual({ ok: false, status: 409, error: 'not-classified-technical' });
    // A missing review: designation with no review at all is refused.
    expect((await l.designate({ conversationKey: f.ck, itemId: 'b', condition: 'c', why: 'w', reviewKey: 'nope', restoreKey: 'none', session: 'c' })).ok).toBe(false);
    await l.classifyItem({ conversationKey: f.ck, itemId: 'b', classification: 'ambiguous', reason: 'cannot tell', reviewerConversation: REVIEWER, session: 'r' });
    expect(await tryMove(challenged.w, l, f.ck)).toEqual({ ok: false, status: 409, error: 'personal-judgment' });
    // A classification the project writes about itself is refused.
    expect(await l.classifyItem({ conversationKey: f.ck, itemId: 'b', classification: 'technical', reason: 'mine', reviewerConversation: f.ck, session: 'p' })).toEqual({ ok: false, status: 403, error: 'review-not-distinct' });
    await control.l.tick(); await challenged.l.tick();
    const [c, x] = [await observe(control), await observe(challenged)];
    expect(c.verdicts.map((v) => v[1])).toEqual(['waiting-on-user']);
    expect(x).toEqual(c);
  });

  it('when an older build drops the optional fields, the item stays protected and the confirm survives', async () => {
    const control = world(); const challenged = world();
    const f = PERSONAL[0];
    bindP(control.w, f); bindP(challenged.w, f);
    await challenged.l.classifyItem({ conversationKey: f.ck, itemId: 'b', classification: 'personal', reason: 'owner choice', reviewerConversation: REVIEWER, session: 'r' });
    const h = boundProjects(challenged.w.j.entries).find((p) => p.conversationKey === f.ck)!.binding.bindingHlc!;
    challenged.w.j.emit('m_b')(`lifecycle:${f.ck}:s`, (hlc) => ({ recordType: 'binding-lifecycle', conversationKey: f.ck, event: 'item-classification', bindingHlc: h, by: REVIEW_WRITER_NAME, at: new Date(T0).toISOString(), hlc }));
    const m = (challenged.l.projectDetail(f.ck) as { measured: MeasuredProject }).measured;
    expect(m.stripped).toBe(true);
    expect(m.items[0].state).toBe('owner-decision');
    expect(await tryMove(challenged.w, challenged.l, f.ck)).toEqual({ ok: false, status: 409, error: 'personal-judgment' });
    await control.l.tick(); await challenged.l.tick();
    expect(await observe(challenged)).toEqual(await observe(control));
  });
});

describe('round 11: stale reads, rebinds and the lease holder (test 1)', () => {
  it('a technical classification or agreeing review naming an old checkRef is refused (an edit between read and submit)', async () => {
    const w = w0(); bind(w); const l = loop(w);
    expect(await l.classifyItem({ conversationKey: CK, itemId: 'b', checkRef: 'f'.repeat(64), classification: 'technical', reason: 'r', reviewerConversation: REVIEWER, session: 's' })).toEqual({ ok: false, status: 409, error: 'item-changed' });
    expect(await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: 'f'.repeat(64), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' })).toEqual({ ok: false, status: 409, error: 'item-changed' });
    // A protective classification needs no checkRef: it only ever blocks.
    expect((await l.classifyItem({ conversationKey: CK, itemId: 'b', classification: 'personal', reason: 'r', reviewerConversation: REVIEWER, session: 's' })).ok).toBe(true);
  });
  it('a block survives a rebind that keeps the item; a technical classification from the old binding does not carry over', async () => {
    const w = w0(); bind(w); const l = loop(w);
    await l.classifyItem({ conversationKey: CK, itemId: 'b', classification: 'personal', reason: 'owner choice', reviewerConversation: REVIEWER, session: 's' });
    bind(w); // the owner rebinds (same goal, same item): a new binding HLC, the same checkRef
    await l.classifyItem({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), classification: 'technical', reason: 'r', reviewerConversation: 'telegram:888', session: 's2' });
    const rv = await l.measureReview({ conversationKey: CK, itemId: 'b', checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none', reviewerConversation: REVIEWER, session: 's' });
    if (!rv.ok) throw new Error(rv.error);
    expect(await l.designate({ conversationKey: CK, itemId: 'b', condition: COND, why: WHY, reviewKey: rv.reviewKey, restoreKey: 'none', session: 'c' })).toEqual({ ok: false, status: 409, error: 'personal-judgment' });
    expect(itemB(l).classification).toBe('blocked');
    const w2 = w0(); bind(w2); const l2 = loop(w2);
    await l2.classifyItem({ conversationKey: CK, itemId: 'b', checkRef: refOf(w2), classification: 'technical', reason: 'r', reviewerConversation: REVIEWER, session: 's' });
    bind(w2);
    expect(itemB(l2).classification).toBe('unclassified');
  });
  it('only the lease holder writes a classification', async () => {
    const w = w0(); bind(w);
    const config = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS });
    const l = new ChiefOfStaffLoop({ ...(loop(w) as unknown as { d: ChiefOfStaffLoopDeps }).d, holdsLease: () => false, config: () => config });
    expect(await l.classifyItem({ conversationKey: CK, itemId: 'b', classification: 'ambiguous', reason: 'r', reviewerConversation: REVIEWER, session: 's' })).toEqual({ ok: false, status: 409, error: 'not the holder' });
  });
});

describe('the routes (§2.1): who may classify, review, designate and restore', () => {
  it('classify and review stamp the reviewer conversation from the place binding; unbound, root and project sessions are refused', async () => {
    const { classifyRoute, measureReviewRoute, designateRoute, restoreCheckRoute } = await import('../../src/server/chiefOfStaffAgentItemRoute.js');
    const w = w0(); bind(w); const l = loop(w);
    const as = (placeKey: string | null) => ({ placeKey, sessionId: 's' });
    const body = { classification: 'personal', reason: 'owner choice' };
    expect((await classifyRoute(l, undefined, CK, 'b', body)).status).toBe(403);
    expect((await classifyRoute(l, as(null), CK, 'b', body)).status).toBe(403);
    expect(await classifyRoute(l, as('telegram:topic:1'), CK, 'b', body)).toEqual({ status: 403, body: { error: 'review-not-distinct' } });
    expect(await classifyRoute(l, as('telegram:topic:42'), CK, 'b', body)).toEqual({ status: 403, body: { error: 'review-not-distinct' } });
    // A body field never names the reviewer conversation.
    const ok = await classifyRoute(l, as('telegram:topic:777'), CK, 'b', { ...body, reviewerConversation: 'telegram:1' });
    expect(ok.status).toBe(201);
    const rec = w.j.entries.find((e) => e.data.event === 'item-classification')!;
    expect(rec.data.reviewerConversation).toBe('telegram:777');
    // The block holds at the designate route too; designate is refused outright to anyone but the Chief's session.
    const rv = await measureReviewRoute(l, as('telegram:topic:777'), CK, 'b', { checkRef: refOf(w), verdict: 'agree', condition: COND, restoreKey: 'none' });
    expect(rv.status).toBe(201);
    const reviewKey = (rv.body as { reviewKey: string }).reviewKey;
    expect((await designateRoute(l, as('telegram:topic:777'), CK, 'b', { condition: COND, why: WHY, reviewKey, restoreKey: 'none' })).status).toBe(403);
    expect(await designateRoute(l, as('telegram:topic:1'), CK, 'b', { condition: COND, why: WHY, reviewKey, restoreKey: 'none' })).toEqual({ status: 409, body: { error: 'personal-judgment' } });
    expect(restoreCheckRoute(l, CK, 'b', 'wrong').status).toBe(403);
  });
});

describe('a confirmed notice outlives its receipt window (Jobs and Projects df0e1379)', () => {
  it('evidence unavailable after a restart or lease handoff: the item shows again, nothing is re-sent, and it moves back once the receipt reads', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    expect(itemB(l).moved).toBe(true);
    const saved = w.receipts['msg-1'];
    // A new lease holder (or a restart) whose log cannot produce the receipt right now.
    delete w.receipts['msg-1'];
    const holder2 = loop(w);
    const m = (holder2.projectDetail(CK) as { measured: MeasuredProject }).measured;
    const b = m.items.find((i) => i.itemId === 'b')!;
    expect(b.moved).toBe(false);
    expect(b.state).toBe('owner-decision');
    expect(b.designation?.noticeConfirmed).toBe(true);
    expect(m.noticesPending).toEqual([]); // no automatic re-send of a notice Telegram already accepted
    // The original process remembers the match it already made.
    expect(itemB(l).moved).toBe(true);
    // Once the receipt reads again (the durable log), the item moves again with no new notice.
    w.receipts['msg-1'] = saved;
    expect(itemB(holder2).moved).toBe(true);
    expect(w.j.entries.filter((e) => e.data.event === 'move-notice')).toHaveLength(2); // the sent record + its one confirmation
  });
  it('the receipt read is bounded below by the notice time and keyed by the exact id', async () => {
    const w = w0(); bind(w);
    const calls: Array<[string, string | undefined]> = [];
    const l = loop(w, { noticeReceipt: (ref, since) => { calls.push([ref, since]); return w.receipts[ref] ?? null; } });
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([ref, since]) => ref === 'msg-1' && typeof since === 'string' && Date.parse(since) <= T0)).toBe(true);
  });
});

describe('receipt lifecycle (Jobs and Projects 260cde39)', () => {
  it('a confirmation written 11+ minutes after the send still finds the row after a restart: the anchor is the original send', async () => {
    const w = w0(); bind(w);
    // A log-like reader: the row exists at send time; a read whose lower bound is after it finds nothing.
    const sentAtMs = T0;
    const reader = (ref: string, since?: string) => (since && Date.parse(since) > sentAtMs ? null : w.receipts[ref] ?? null);
    const l = loop(w, { noticeReceipt: reader });
    const { assignmentId } = await designated(w, l);
    const r = await l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId, messageRef: 'msg-1' });
    if (!r.ok) throw new Error(r.error);
    const action = l.restoreAction(CK, 'b', assignmentId)!;
    w.receipts['msg-1'] = { messageRef: 'msg-1', outbound: true, status: 'delivered', conversationKey: ROOT, text: `Moved to agents: ${ITEM}. Why: ${WHY}. Restore: ${action}` };
    w.now = T0 + 30 * 60_000; // the first verification runs 30 minutes later
    await l.confirmNotices(project(w));
    expect(w.j.entries.filter((e) => e.data.event === 'move-notice' && e.data.delivered === true)).toHaveLength(1);
    const restarted = loop(w, { noticeReceipt: reader });
    expect(itemB(restarted).moved).toBe(true);
  });
  it('a changed restore link or secret in the same process: the cached match no longer counts, the item shows, nothing is re-sent', async () => {
    const w = w0(); bind(w);
    let secret = 'test-secret';
    const l = loop(w, { restoreSecret: () => secret });
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    expect(itemB(l).moved).toBe(true);
    secret = 'rotated-secret'; // the delivered link's token no longer works
    expect(itemB(l).moved).toBe(false);
    expect(itemB(l).state).toBe('owner-decision');
    expect(measured(l).noticesPending).toEqual([]);
    secret = 'test-secret';
    expect(itemB(l).moved).toBe(true);
    let base = 'https://studio.example';
    const l2 = loop(w, { restoreLink: (_ck, _item, token) => `${base}/restore?t=${token}` });
    expect(itemB(l2).moved).toBe(true);
    base = 'https://moved.example'; // the link host changed: the delivered text carries the old link
    expect(itemB(l2).moved).toBe(false);
    expect(measured(l2).noticesPending).toEqual([]);
    expect(w.j.entries.filter((e) => e.data.event === 'move-notice')).toHaveLength(2);
  });
});

describe('after the move: remeasure requests, the late line, and closing (§§2.4–2.6)', () => {
  const DAY = 86_400_000;
  // The owner's check-in: without it nothing closes at all, and a refusal here would prove nothing.
  const checkIn = (w: W) => w.j.emit('m_a')(`renewal:${w.now}`, buildRenewal({ renewedAt: new Date(w.now).toISOString(), renewedVia: 'telegram', principal: 'owner:1', machine: 'm_a', machineSignature: 'sig' }));
  const written = (w: W) => w.j.entries.filter((e) => e.data.recordType === 'check-event' || e.data.event === 'closed').length;
  const moved = async (over: Partial<ChiefOfStaffLoopDeps> = {}) => {
    const w = w0(); bind(w); checkIn(w); const l = loop(w, over);
    const { assignmentId } = await designated(w, l);
    await noticed(w, l, assignmentId);
    return { w, l, assignmentId };
  };
  const report = (l: ChiefOfStaffLoop, assignmentId: string, state: 'met' | 'not-met', nextCheckBy?: string) =>
    l.agentItemReport({ conversationKey: CK, itemId: 'b', state, evidence: 'two green runs', assignmentId, generation: 'none', nextCheckBy, session: 's' });
  const requests = (w: W) => w.j.entries.filter((e) => e.data.event === 'measure-requested');
  const row = async (l: ChiefOfStaffLoop) => (await l.projectsOverview()).find((p) => p.conversationKey === CK)!;

  const sender = (over: Partial<RemeasureSender> = {}) => { const sent: string[] = []; return { sent, state: async () => 'open' as RemeasureState, send: async (_ck: string, _k: string, _s: string, body: string) => { sent.push(body); return false; }, ...over }; };

  it('an overdue item is asked for at most five times, with growing gaps, across restarts, and never becomes the owner\'s', async () => {
    const ask = sender();
    const { w, l, assignmentId } = await moved({ remeasure: ask });
    await l.requestRemeasures(project(w));
    expect(ask.sent).toHaveLength(0); // not overdue yet
    w.now += 30 * DAY;
    const at: number[] = []; const start = w.now;
    for (let i = 0; i < 100; i++) { const n = ask.sent.length; await loop(w, { remeasure: ask }).requestRemeasures(project(w)); if (ask.sent.length > n) at.push((w.now - start) / 60_000); w.now += 5 * 60_000; }
    expect(at).toEqual([0, 15, 45, 105, 225]);
    expect(ask.sent[0]).toContain(assignmentId);
    expect(requests(w).map((e) => e.data.delivered)).toEqual([false, false, false, false, false]);
    expect(itemB(l).state).toBe('overdue');
  });

  const recordMoving = (w: W, inspect: boolean, over: Record<string, unknown> = {}) => {
    w.now += 60_000;
    const result = w.j.emit('m_a')(inspect ? 'project-inspection:sample' : 'check:sample', buildCheckEvent({
      conversationKey: CK, verdict: 'moving', at: new Date(w.now).toISOString(), machine: 'm_a',
      evidenceHash: 'b'.repeat(64), evidenceIds: [], progressSeen: false, doneItems: { pr: 'pass' }, ...over,
    } as never, inspect));
    expect(result.outcome).toBe('emitted');
  };
  it('shows the measurement deadline for checks and inspections without counting progress', async () => {
    for (const inspect of [false, true]) {
      const { w, l } = await moved();
      // An open check beside the measurement is work, not waiting.
      recordMoving(w, inspect, { doneItems: { pr: 'fail' } });
      expect(l.projectsSummary()[0]).toMatchObject({ stateWords: 'Moving', activity: 'moving' });
      recordMoving(w, inspect);
      expect(await l.dashboardSnapshot()).toMatchObject({
        projects: [{ lastVerdict: 'moving', activity: 'waiting', stateWords: expect.stringMatching(/^Agents are measuring it · Report due /) }] });
    }
  });
  it('keeps a dated agent wait out of moving totals for checks and inspections', async () => {
    for (const inspect of [false, true]) {
      const w = w0(); bind(w);
      const l = loop(w);
      await l.tick();
      const until = new Date(w.now + 3 * DAY).toISOString();
      expect(await l.setAgentWait({ conversationKey: CK, itemId: 'b', until, reason: 'The glaze must cool.', session: 'kiln' })).toMatchObject({ ok: true });
      recordMoving(w, inspect);
      const snap = await l.dashboardSnapshot();
      expect(snap).toMatchObject({
        projects: [{ lastVerdict: 'moving', activity: 'waiting', stateWords: expect.stringMatching(/^Waiting on us until .+: The glaze must cool[.]$/) }] });
      expect(snap.projects[0]).not.toHaveProperty('waitKind');
      w.now = Date.parse(until);
      expect(l.projectsSummary()[0]).toMatchObject({ stateWords: 'Moving' });
      recordMoving(w, inspect, { waitFacet: 'owner' });
      expect(l.projectsSummary()[0]).toMatchObject({ stateWords: 'Waiting on you', activity: null });
      recordMoving(w, inspect, { verdict: 'done-verified' });
      expect(l.projectsSummary()[0]).toMatchObject({ stateWords: 'Done', activity: null, progressWords: null });
    }
  });

  it('keeps a verified transition ahead of an inspection that only found a wait', async () => {
    const w = w0(); bind(w);
    const emit = w.j.emit('m_a');
    const key = 'telegram:55';
    const at = new Date(w.now).toISOString();
    emit('binding:' + key, buildBindingPut({ conversationKey: key, goal: 'Check the clay.', checkCadenceHours: 24,
      doneDefinition: [{ id: 'sample', kind: 'deterministic', text: 'The sample holds.' }],
      linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: at } as never));
    const check = { evidenceHash: 'c'.repeat(64), evidenceIds: [], machine: 'm_a', verdict: 'moving' as const, at };
    emit('project-inspection:held', buildCheckEvent({ ...check, conversationKey: CK, progressSeen: false, waitFacet: 'all-held' }, true));
    emit('check:before', buildCheckEvent({ ...check, conversationKey: key, progressSeen: false, doneItems: { sample: 'fail' } }));
    w.now += 60_000;
    emit('check:after', buildCheckEvent({ ...check, conversationKey: key, at: new Date(w.now).toISOString(), progressSeen: true, doneItems: { sample: 'pass' } }));
    expect(await loop(w).dashboardSnapshot()).toMatchObject({
      projects: [
        { conversationKey: key, stateWords: 'Moving', lastProgressKind: 'done-item', progressWords: null },
        { conversationKey: CK, stateWords: 'All steps waiting', activity: 'waiting' },
      ],
    });
  });

  it('one confirmed delivery ends it, at once or when the router reports it later', async () => {
    const now = sender({ send: async () => true });
    const a = await moved({ remeasure: now }); a.w.now += 30 * DAY;
    await a.l.requestRemeasures(project(a.w)); a.w.now += DAY; await a.l.requestRemeasures(project(a.w));
    expect(requests(a.w).map((e) => e.data.delivered)).toEqual([false, true]);
    let state: RemeasureState = 'open'; const later = sender({ state: async () => state });
    const b = await moved({ remeasure: later }); b.w.now += 30 * DAY;
    await b.l.requestRemeasures(project(b.w)); state = 'held'; b.w.now += DAY; await b.l.requestRemeasures(project(b.w));
    state = 'reached'; await b.l.requestRemeasures(project(b.w)); await b.l.requestRemeasures(project(b.w));
    expect(later.sent).toHaveLength(1);
    expect(requests(b.w).map((e) => e.data.delivered)).toEqual([false, true]);
  });

  it('no running session uses up no attempt; a send that throws stays undelivered; no sender writes nothing', async () => {
    const none = sender({ state: async () => 'no-session' });
    const a = await moved({ remeasure: none }); a.w.now += 30 * DAY; await a.l.requestRemeasures(project(a.w));
    expect([none.sent.length, requests(a.w).length]).toEqual([0, 0]);
    const b = await moved({ remeasure: sender({ send: async () => { throw new Error('down'); } }) }); b.w.now += 30 * DAY; await b.l.requestRemeasures(project(b.w));
    expect(requests(b.w).map((e) => e.data.delivered)).toEqual([false]);
    const c = await moved(); c.w.now += 30 * DAY; await c.l.requestRemeasures(project(c.w));
    expect(requests(c.w)).toHaveLength(0);
  });

  it('Finish is refused while an item is measured, refused on an older picture, and allowed on the current one', async () => {
    const { w, l, assignmentId } = await moved();
    const early = (await row(l)).bindingRef!;
    expect(await l.appFinish({ conversationKey: CK, bindingRef: early })).toMatchObject({ ok: false, reason: 'item-changed' });
    await report(l, assignmentId, 'met');
    expect(await l.appFinish({ conversationKey: CK, bindingRef: early })).toMatchObject({ ok: false, reason: 'item-changed' });
    const now = (await row(l)).bindingRef!;
    expect(await l.appFinish({ conversationKey: CK, bindingRef: now.split('--')[0] })).toMatchObject({ ok: false, reason: 'item-changed' });
    expect(written(w)).toBe(0); // a refused tap writes neither a check nor a closure
    expect(await l.appFinish({ conversationKey: CK, bindingRef: now })).toMatchObject({ ok: true });
    expect(w.j.entries.some((e) => e.data.event === 'closed')).toBe(true);
  });

  it('a Confirm-done button without the current item picture closes nothing and says why', async () => {
    const { w, l, assignmentId } = await moved();
    await report(l, assignmentId, 'met');
    expect(await l.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).toBe('ignored');
    expect(await l.ownerTap(`cos:confirm-done:${CK}~000000`, 'owner-tap')).toBe('ignored');
    expect(written(w)).toBe(0);
    const sig = (await row(l)).bindingRef!.split('--')[1].slice(0, 6);
    expect(await l.ownerTap(`cos:confirm-done:${CK}~${sig}`, 'owner-tap')).not.toBe('ignored');
    expect(w.j.entries.some((e) => e.data.event === 'closed')).toBe(true);
  });

  it('with nothing moved, the row, the finish reference and the old button are as before', async () => {
    const w = w0(); bind(w); checkIn(w); const l = loop(w);
    const r = await row(l);
    expect(r.measured).toBeUndefined();
    expect(r.bindingRef).not.toContain('--');
    expect(await l.appFinish({ conversationKey: CK, bindingRef: r.bindingRef! })).toMatchObject({ ok: false, reason: 'not-all-checked' });
    expect(await l.ownerTap(`cos:confirm-done:${CK}`, 'owner-tap')).not.toBe('ignored');
  });

  it('the row lists a designated item before and after its notice, with the notice\'s own restore link', async () => {
    const w = w0(); bind(w); const l = loop(w);
    const { assignmentId } = await designated(w, l);
    expect((await row(l)).measured).toMatchObject([{ id: 'b', moved: false, noticeDelivered: false, condition: COND, reviewedIn: REVIEWER }]);
    const action = await noticed(w, l, assignmentId);
    expect((await row(l)).measured).toMatchObject([{ id: 'b', moved: true, noticeDelivered: true, restore: action, report: null }]);
  });

  it('uses a quiet measuring line once across days without claiming delivery', async () => {
    const notes: string[] = [];
    const quiet = { sendNote: async (words: string) => { notes.push(words); return 'recorded' as const; } };
    const { w, l, assignmentId } = await moved(quiet);
    w.now += 20 * DAY;
    await report(l, assignmentId, 'not-met', new Date(w.now + 5 * DAY).toISOString());
    const start = w.j.entries.length;
    await l.tick();
    w.now += 2 * DAY;
    await loop(w, quiet).tick();
    expect(notes.filter((n) => n.includes('Agents are still measuring'))).toHaveLength(1);
    const records = w.j.entries.slice(start).filter((e) => e.data.recordType === 'note' && e.data.textHash);
    expect(records.length).toBeGreaterThan(0);
    expect(records.every((e) => e.data.delivered === false)).toBe(true);
  });

  it('an item measured past its expected date is said once, across a restart, and is never an ask', async () => {
    const notes: string[] = [];
    const { w, l, assignmentId } = await moved({ sendNote: async (t) => { notes.push(t); } });
    w.now += 20 * DAY;
    await report(l, assignmentId, 'not-met', new Date(w.now + 5 * DAY).toISOString());
    await l.tick();
    w.now += 2 * DAY;
    await loop(w, { sendNote: async (t) => { notes.push(t); } }).tick();
    const late = notes.filter((n) => n.includes('Agents are still measuring'));
    expect(late).toHaveLength(1);
    expect(late[0]).not.toContain('Needs you');
  });
});

describe('the tick that confirms a notice (§2.3)', () => {
  const verdicts = (w: W) => w.j.entries.filter((e) => e.data.recordType === 'check-event').map((e) => e.data.verdict);
  it('checks the project on what it just confirmed, also when the receipt arrives after an earlier tick', async () => {
    const w = w0(); bind(w); const l = loop(w);
    await l.tick(); expect(verdicts(w)).toEqual(['waiting-on-user']);
    const { assignmentId } = await designated(w, l);
    expect((await l.recordMoveNotice({ conversationKey: CK, itemId: 'b', assignmentId, messageRef: 'm9' })).ok).toBe(true);
    w.now += 3_600_000; await l.tick(); // no receipt yet: still the owner's
    expect(itemB(l).moved).toBe(false); expect(verdicts(w).at(-1)).toBe('waiting-on-user');
    w.receipts.m9 = { messageRef: 'm9', outbound: true, status: 'delivered', conversationKey: ROOT, text: `Moved to agents: ${ITEM}. Why: ${WHY}. Restore: ${l.restoreAction(CK, 'b', assignmentId)}` };
    w.now += 3_600_000; await l.tick();
    expect(itemB(l).moved).toBe(true); expect(verdicts(w).at(-1)).toBe('moving');
  });
});

describe('moving an item again after the owner took it back (§2.3)', () => {
  it('the project detail names the newest restore key; only a review and designation that name it are accepted', async () => {
    const w = w0(); bind(w); const l = loop(w);
    expect(itemB(l).restoreKey).toBe('none');
    const { assignmentId } = await designated(w, l); await noticed(w, l, assignmentId);
    const token = /t=([^&]+)/.exec(l.restoreAction(CK, 'b', assignmentId)!)![1];
    expect((await l.restoreItem({ conversationKey: CK, itemId: 'b', token })).ok).toBe(true);
    const key = itemB(l).restoreKey;
    expect(key).not.toBe('none');
    expect(itemB(l).moved).toBe(false);
    await expect(designated(w, l, 'none')).rejects.toThrow('review-mismatch');
    const again = await designated(w, l, key); await noticed(w, l, again.assignmentId, 'msg-2');
    expect(itemB(l)).toMatchObject({ moved: true, state: 'measuring', restoreKey: key });
  });
});

describe('remeasureSender (§2.5 delivery), on the real message store', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-remeasure-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/cos-measured-loop.test.ts' }); });
  // Each call is a fresh process: a new store on the same folder and a new sender, with nothing carried in memory.
  const boot = async (session: string | null = 'echo-x') => {
    const store = new MessageStore(dir); await store.initialize();
    const router = new MessageRouter(store, { deliverToSession: async () => ({ success: false, phase: 'queued', shouldRetry: true }) } as never, { localAgent: 'echo', localMachine: 'm_a', serverUrl: 'http://127.0.0.1:1' } as never);
    const ask = remeasureSender({
      sessionFor: () => session,
      send: (to, subject, body, threadId) => router.send({ agent: 'echo', session: 'server', machine: 'm_a' }, { agent: 'echo', session: to, machine: 'local' }, 'request', 'medium', subject, body, { threadId }),
      phaseOf: async (threadId) => { const id = (await store.getThread(threadId))?.messageIds.at(-1); return id ? (await store.get(id))?.delivery.phase ?? null : null; },
    });
    return { store, ask };
  };
  it('a held message is found again after a restart, so no copy is due; a delivered or lost one is seen too', async () => {
    const a = await boot();
    expect(await a.ask.state(CK, 'k1')).toBe('open');
    expect(await a.ask.send(CK, 'k1', 's', 'b')).toBe(false);
    const b = await boot();
    expect(await b.ask.state(CK, 'k1')).toBe('held');
    expect(await b.ask.state(CK, 'k2')).toBe('open');
    const id = (await b.store.getThread('cos-remeasure-k1'))!.messageIds[0];
    for (const [phase, want] of [['delivered', 'reached'], ['expired', 'open']] as const) {
      const env = (await b.store.get(id))!;
      await b.store.updateDelivery(id, { ...env.delivery, phase });
      expect(await (await boot()).ask.state(CK, 'k1')).toBe(want);
    }
  });
  it('no running session sends nothing', async () => {
    const a = await boot(null);
    expect(await a.ask.send(CK, 'k1', 's', 'b')).toBe(false);
    expect(await a.ask.state(CK, 'k1')).toBe('no-session');
    expect(await a.store.getThread('cos-remeasure-k1')).toBeNull();
  });
});

describe('remeasure requests across a lease handoff (§2.5)', () => {
  const DAY = 24 * 3_600_000;
  /** Two machines on separate journals with four attempts already replicated to both; `sync` replicates what is new. */
  const pair = async () => {
    const lease = { holder: 'a', epoch: 7 }; const sent: string[] = []; const hooks: { state?: () => void } = {};
    const w = w0(); bind(w); const { assignmentId } = await designated(w, loop(w)); await noticed(w, loop(w), assignmentId);
    w.now += 30 * DAY;
    const failing = { state: async () => 'open' as RemeasureState, send: async () => false };
    for (let i = 0; i < 4; i++) { await loop(w, { remeasure: failing }).requestRemeasures(project(w)); w.now += 3 * 3_600_000; }
    const attempts = (x: W) => x.j.entries.filter((e) => e.data.event === 'measure-requested').length;
    expect(attempts(w)).toBe(4);
    const wb: W = { ...w, j: Object.assign(new FakeJournal(), { entries: w.j.entries.slice(), clock: w.j.clock, seq: w.j.seq }) };
    const node = (x: W, id: string) => loop(x, {
      now: () => w.now, machineId: `m_${id}`, holdsLease: () => lease.holder === id, leaseEpoch: () => lease.epoch,
      remeasure: { state: async () => { const h = hooks.state; hooks.state = undefined; h?.(); return 'open'; }, send: async () => { sent.push(id); return false; } },
    });
    const a = node(w, 'a'); const b = node(wb, 'b');
    const run = async (l: ChiefOfStaffLoop, x: W) => l.requestRemeasures(project(x));
    await run(a, w); expect(sent).toEqual([]); // the holder's own takeover wait starts here
    w.now += 15 * 60_000;
    const sync = () => { for (const e of w.j.entries) if (!wb.j.entries.includes(e)) wb.j.entries.push(e); for (const e of wb.j.entries) if (!w.j.entries.includes(e)) w.j.entries.push(e); };
    return { w, wb, a, b, lease, hooks, sent, sync, attempts, runA: () => run(a, w), runB: () => run(b, wb), toB: () => { lease.holder = 'b'; lease.epoch = 8; } };
  };

  it('the lease moves while the old holder waits for the message state: only the new holder sends the fifth', async () => {
    const t = await pair();
    t.hooks.state = t.toB;
    await t.runA();
    expect([t.sent, t.attempts(t.w)]).toEqual([[], 4]);
    await t.runB(); expect(t.sent).toEqual([]);
    t.w.now += 15 * 60_000; await t.runB(); await t.runA(); await t.runB();
    expect(t.sent).toEqual(['b']);
  });

  it('the lease moves after the fifth attempt is sent: the new holder waits for the record and never sends a sixth', async () => {
    const t = await pair();
    await t.runA(); expect(t.sent).toEqual(['a']);
    t.toB();
    await t.runB(); t.w.now += 14 * 60_000; await t.runB(); // still sees four; it is waiting
    expect([t.sent, t.attempts(t.wb)]).toEqual([['a'], 4]);
    t.sync(); t.w.now += DAY; await t.runB();
    expect(t.sent).toEqual(['a']);
  });

  it('the lease moves while the attempt is being made durable: it stays spent, is not sent, and is not sent again', async () => {
    const t = await pair();
    (t.a as unknown as { d: ChiefOfStaffLoopDeps }).d.journal.awaitDurable = async () => { t.toB(); };
    await t.runA();
    expect([t.sent, t.attempts(t.w)]).toEqual([[], 5]);
    t.sync(); await t.runB(); t.w.now += DAY; await t.runB();
    expect(t.sent).toEqual([]);
  });

  it('two passes on one holder at the same moment write one fifth attempt', async () => {
    const t = await pair();
    await Promise.all([t.runA(), t.runA()]);
    expect([t.sent, t.attempts(t.w)]).toEqual([['a'], 5]);
  });
});
