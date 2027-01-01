// safe-git-allow: test-tmpdir-cleanup — removes only the temporary board evidence folder.
/**
 * agent-withdraw-own-card: the agent takes a card it opened off the owner's list when no person has acted on it.
 *
 * The rule under test: nothing a person decided can be changed, hidden or imitated by an agent record.
 *   - READER: the store accepts exactly two agent taps (an archive carrying a non-empty reason, an unarchive naming a
 *     record); every other agent tap is rejected as before.
 *   - FOLD (every machine): an agent archive takes effect only on an agent-opened card, outward or carried by a person, that no person has
 *     written on, that is not server-owned and not phone-only. A person write before it leaves it inert; a person
 *     write after it overrides it. It is never a tap, a close, a lesson or "archived by" a person.
 *   - WRITER: the same rule, re-checked inside the journal append; 409 person-acted / not-agent-opened /
 *     not-withdrawable; `mixed-versions` until every peer runs the reader; restore with one call; a per-day count.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MachinePoolRegistry } from '../../src/core/MachinePoolRegistry.js';
import { MachineEvidenceStore } from '../../src/core/MachineEvidenceStore.js';
import type { CoherenceAdvert } from '../../src/core/machineCoherenceAdvert.js';
import { describe, it, expect, beforeEach } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, transcriptLineFor, agentArchivePeerReadiness, agentArchivePeersFrom, AGENT_ARCHIVE_ADVERT_MAX_AGE_MS, type WorkPrincipal, type PeerReadiness } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, buildRecord, foldCard, toFoldRecords, agentArchiveBar, mayPutAwayWork, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { cardJson } from '../../src/core/workBoardViews.js';
import { lessonsJson } from '../../src/server/workBoardRoutes.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };
const AGENT: WorkPrincipal = { kind: 'agent' };
const VIEWER = { personKey: 'justin', isOwner: true, isAgent: false };
const name = (k: string) => (k === 'justin' ? 'Justin' : k);
const ctx = { countDroppedField: () => {}, countJailReject: () => {} } as never;
const READY = (): PeerReadiness => ({ ok: true });

function makeService(hooks: { beforeBuild?: (key: string) => void } = {}) {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-12-11T10:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const svc: WorkBoardService = new WorkBoardService({
    machineId: 'm_a',
    emit: (key, build) => {
      hooks.beforeBuild?.(key);
      const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, ctx)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal,
    now: () => clock,
    settings: () => settings,
    ownerPersonKey: () => 'justin',
    detectCredential: (t) => (/sk-ant-[A-Za-z0-9]{10,}/.test(t) ? 'anthropic-api-key' : null),
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: name,
  });
  /** A record replicated from another machine (m_b), applied through the same index a peer's stream feeds. */
  const replicate = (recordType: 'tap' | 'claimed-done', cardId: string, fields: Record<string, unknown>) => {
    const hlc: HlcTimestamp = { physical: clock, logical: logical++, node: 'm_b' };
    const data = buildRecord(recordType, cardId, { ...fields, at: new Date(clock).toISOString() })(hlc, 'm_b')!;
    journal.push({ data, origin: 'm_b' });
    svc.apply([{ data, origin: 'm_b' }]);
    return data;
  };
  return { svc, journal, replicate, advance: (ms: number) => { clock += ms; } };
}

/** An outward ask the agent opens for the owner (the Needs-you kind). */
const ask = { title: 'Approve the venue booking', need: 'Book the Hall', doneWhen: [{ id: 'd1', text: 'Booked', certify: 'agent-may-certify' }], outward: true, recommendation: 'Book it', whyYou: 'It spends money' };

describe('reader: the store accepts only the two agent taps, in their exact shape', () => {
  const base = { recordType: 'tap', cardId: 'wc_0123456789abcdef', at: '2026-12-11T10:00:00.000Z', by: { kind: 'agent' } };
  it('accepts an agent archive with a non-empty reason, and keeps the caller label', () => {
    const v = workCardRecordStoreSchema.validate({ ...base, action: 'archive', reason: 'The work is done', writerBinding: 'echo-momentum' }, ctx);
    expect(v).toMatchObject({ action: 'archive', reason: 'The work is done', writerBinding: 'echo-momentum', by: { kind: 'agent' } });
  });
  it('rejects an agent archive without a reason, with a blank reason, or carrying a person close', () => {
    expect(workCardRecordStoreSchema.validate({ ...base, action: 'archive' }, ctx)).toBeNull();
    expect(workCardRecordStoreSchema.validate({ ...base, action: 'archive', reason: '   ' }, ctx)).toBeNull();
    expect(workCardRecordStoreSchema.validate({ ...base, action: 'archive', reason: 'x', closeAs: 'done', note: 'did it' }, ctx)).toBeNull();
  });
  it('rejects every other agent tap (approve, hold, confirm-done, redact, withdraw-approval) exactly as before', () => {
    for (const action of ['approve', 'hold', 'confirm-done', 'redact', 'withdraw-approval', 'retry', 'answer']) {
      expect(workCardRecordStoreSchema.validate({ ...base, action, reason: 'x', materialHash: 'a'.repeat(64) }, ctx)).toBeNull();
    }
    expect(workCardRecordStoreSchema.validate({ ...base, by: { kind: 'system' }, action: 'archive', reason: 'x' }, ctx)).toBeNull();
  });
  it('accepts an agent unarchive only with the record it names', () => {
    expect(workCardRecordStoreSchema.validate({ ...base, action: 'unarchive' }, ctx)).toBeNull();
    expect(workCardRecordStoreSchema.validate({ ...base, action: 'unarchive', names: 'wc:wc_0123456789abcdef:t:00ff' }, ctx)).toMatchObject({ action: 'unarchive' });
  });
});

describe('fold: a replicated agent archive never touches what a person decided', () => {
  let t: ReturnType<typeof makeService>;
  let id: string;
  beforeEach(() => { t = makeService(); const r = t.svc.createCard(AGENT, ask); if (!r.ok) throw new Error('create'); id = r.cardId; });

  it('an untouched agent-opened outward card leaves Needs you on an agent archive, the record kept', () => {
    expect(t.svc.ownerWaitingState(t.svc.view(id)!)).toBe('owner');
    t.replicate('tap', id, { action: 'archive', reason: 'The work is done', by: { kind: 'agent' } });
    const v = t.svc.view(id)!;
    expect(v.status).toBe('archived');
    expect(t.svc.ownerWaitingState(v)).toBe('nobody');
    expect(v.card.agentWithdrawal).toMatchObject({ reason: 'The work is done', state: 'standing' });
    expect(t.svc.recordsOf(id).some((r) => r.d.action === 'archive')).toBe(true);
  });
  it('a replicated agent archive AFTER a person approve is rejected: the approved card stays approved and visible', () => {
    const hash = t.svc.view(id)!.card.materialHash;
    expect(t.svc.tap(OWNER, id, { action: 'approve', materialHash: hash }).ok).toBe(true);
    const before = t.svc.view(id)!.status;
    t.replicate('tap', id, { action: 'archive', reason: 'faulty route', by: { kind: 'agent' } });
    const v = t.svc.view(id)!;
    expect(v.card.agentWithdrawals[0]).toMatchObject({ state: 'rejected', rejectedBecause: 'person-acted' });
    expect(v.card.archives).toEqual([]);
    expect(v.card.approvalValid).toBe(true);
    expect(v.card.unknown).toEqual([]); // inert, not "unreadable": it cannot stall an approved card either
    expect(v.status).toBe(before);
  });
  it('a person tap AFTER an agent archive makes the card follow the person: the withdrawal stops hiding it', () => {
    t.replicate('tap', id, { action: 'archive', reason: 'no longer needed', by: { kind: 'agent' } });
    expect(t.svc.view(id)!.status).toBe('archived');
    t.advance(1000);
    const hash = t.svc.view(id)!.card.materialHash;
    expect(t.svc.tap(OWNER, id, { action: 'approve', materialHash: hash }).ok).toBe(true);
    const v = t.svc.view(id)!;
    expect(v.card.agentWithdrawals[0].state).toBe('overridden');
    expect(v.card.agentWithdrawal).toBeNull();
    expect(v.card.archives).toEqual([]);
    expect(v.status).not.toBe('archived');
    expect(v.card.approvalValid).toBe(true);
  });
  it('a person edit or a person hold after the agent archive also overrides it', () => {
    t.replicate('tap', id, { action: 'archive', reason: 'done', by: { kind: 'agent' } });
    expect(t.svc.tap(OWNER, id, { action: 'hold' }).ok).toBe(true);
    const v = t.svc.view(id)!;
    expect(v.card.agentWithdrawal).toBeNull();
    expect(v.status).toBe('held');
  });
  it('the agent archive is never rendered or counted as a person\'s decision', () => {
    t.replicate('tap', id, { action: 'archive', reason: 'The work is done', by: { kind: 'agent' } });
    const v = t.svc.view(id)!;
    expect(v.card.taps).toEqual([]);
    expect(v.card.closeout).toBeNull();
    expect(v.card.approvedBy).toBeNull();
    expect(t.svc.dismissalLessons()).toEqual([]);
    expect(lessonsJson(t.svc, name, 10)).toEqual([]);
    const j = cardJson(t.svc, v, VIEWER, name);
    expect(j.closeout).toBeNull();
    expect(j.taps).toEqual([]);
    expect(j.agentWithdrawal).toMatchObject({ reason: 'The work is done', words: 'Withdrawn by the agent: The work is done' });
    const rec = t.svc.recordsOf(id).find((r) => r.d.action === 'archive')!;
    const line = transcriptLineFor('tap', rec.d, { name, when: (iso) => iso });
    expect(line).toMatch(/^Work board: withdrawn by the agent: "The work is done"/);
    expect(line).not.toContain('archived by');
  });
  it('an agent archive on a person-created card is rejected (not-agent-opened)', () => {
    const o = t.svc.createCard(OWNER, { ...ask, title: 'Owner card' }); if (!o.ok) throw new Error('create');
    t.replicate('tap', o.cardId, { action: 'archive', reason: 'x', by: { kind: 'agent' } });
    const v = t.svc.view(o.cardId)!;
    expect(v.card.agentWithdrawals[0]).toMatchObject({ state: 'rejected', rejectedBecause: 'not-agent-opened' });
    expect(v.card.archives).toEqual([]);
  });
  it('an agent archive on the agent\'s own inward card stands only while no work is recorded on it; a server-owned (cos:) card is never withdrawable', () => {
    const inward = t.svc.createCard(AGENT, { ...ask, title: 'Inward', outward: false }); if (!inward.ok) throw new Error('create');
    t.replicate('tap', inward.cardId, { action: 'archive', reason: 'x', by: { kind: 'agent' } });
    expect(t.svc.view(inward.cardId)!.card.agentWithdrawals[0]).toMatchObject({ state: 'standing' });
    const f = { created: true, createdBy: { kind: 'agent' as const }, requester: null, outward: false, carrier: 'agent' as const, covers: [] as string[], redacted: null, evidence: [], claims: [] };
    expect(agentArchiveBar(f, false, false)).toBeNull();
    expect(agentArchiveBar({ ...f, evidence: [{}] as never }, false, false)).toBe('not-withdrawable');
    expect(agentArchiveBar({ ...f, claims: [{}] as never }, false, false)).toBe('not-withdrawable');
    expect(agentArchiveBar({ ...f, outward: true, covers: ['cos:waiting:x'] }, false, false)).toBe('not-withdrawable');
  });
  it('the peer gate read from the registry: alone is ready; a mesh identity without a registry, or a throw, is refused; this machine is not its own peer', () => {
    const now = Date.parse('2026-12-11T10:00:00Z'); const at = new Date(now - 60_000).toISOString();
    const cap = (machineId: string, agentArchiveReader?: boolean) => ({ machineId, seamlessnessFlags: { agentArchiveReader }, seamlessnessFlagsReceivedAt: at });
    expect(agentArchivePeersFrom(null, null, now)).toEqual({ ok: true });
    expect(agentArchivePeersFrom(null, 'm_a', now)).toEqual({ ok: false, reason: 'peers-unreadable' });
    expect(agentArchivePeersFrom({ getCapacities: () => { throw new Error('x'); } }, 'm_a', now)).toEqual({ ok: false, reason: 'peers-unreadable' });
    expect(agentArchivePeersFrom({ getCapacities: () => [cap('m_a'), cap('m_b', true)] }, 'm_a', now)).toEqual({ ok: true });
    expect(agentArchivePeersFrom({ getCapacities: () => [cap('m_b')] }, 'm_a', now)).toMatchObject({ ok: false, reason: 'peer-without-reader', machines: ['m_b'] });
  });
  it('an agent archive on a phone-only card never takes effect', () => {
    const recs = toFoldRecords(t.journal);
    const hlc: HlcTimestamp = { physical: Date.parse('2026-12-11T11:00:00Z'), logical: 0, node: 'm_b' };
    const data = buildRecord('tap', id, { action: 'archive', reason: 'x', by: { kind: 'agent' }, at: '2026-12-11T11:00:00.000Z' })(hlc, 'm_b')!;
    const all = [...recs, ...toFoldRecords([{ data, origin: 'm_b' }])];
    expect(foldCard(id, all, [], { phoneOnly: true }).archives).toEqual([]);
    expect(foldCard(id, all, []).archives.length).toBe(1);
  });
  it('an agent unarchive naming a PERSON\'s archive does nothing: the card stays as the person left it', () => {
    const tap = t.svc.tap(OWNER, id, { action: 'archive', closeAs: 'not-important', note: 'Skip it' });
    if (!tap.ok) throw new Error('tap');
    t.replicate('tap', id, { action: 'unarchive', names: tap.recordId, by: { kind: 'agent' } });
    const v = t.svc.view(id)!;
    expect(v.status).toBe('archived');
    expect(v.card.closeout).toMatchObject({ as: 'not-important', note: 'Skip it' });
  });
});

describe('writer: withdraw, its refusals, and the person-tap-wins ordering', () => {
  let t: ReturnType<typeof makeService>;
  let id: string;
  beforeEach(() => { t = makeService(); const r = t.svc.createCard(AGENT, ask); if (!r.ok) throw new Error('create'); id = r.cardId; });
  const withdraw = (reason: unknown = 'The work is done', peers = READY) => t.svc.agentWithdraw(AGENT, id, { reason, writerBinding: 'echo-momentum' }, { phoneOnly: false, peers });

  it('succeeds on an agent-opened outward card with no taps; the card leaves Needs you; reason and caller label are stored', () => {
    const r = withdraw();
    expect(r.ok).toBe(true);
    const v = t.svc.view(id)!;
    expect(v.status).toBe('archived');
    expect(t.svc.ownerWaitingState(v)).toBe('nobody');
    expect(t.svc.waitingOnOwnerCount()).toBe(0);
    const rec = t.svc.recordsOf(id).find((x) => x.d.action === 'archive')!;
    expect(rec.d).toMatchObject({ reason: 'The work is done', writerBinding: 'echo-momentum', by: { kind: 'agent' } });
    expect(v.card.agentWithdrawal).toMatchObject({ reason: 'The work is done', writerBinding: 'echo-momentum' });
    expect(t.svc.view(id)!.card.created).toBe(true); // the record and the card are kept
  });
  it('is refused without a reason, with a blank reason, or over the cap', () => {
    expect(withdraw(null)).toMatchObject({ ok: false, status: 400, error: 'reason-required' });
    expect(withdraw('   ')).toMatchObject({ ok: false, status: 400, error: 'reason-required' });
    expect(withdraw('x'.repeat(501))).toMatchObject({ ok: false, status: 413, error: 'over-limit' });
    expect(t.svc.view(id)!.card.archives).toEqual([]);
  });
  it('is refused 409 person-acted after a person approve, a hold, a person archive or a closeout', () => {
    const hash = t.svc.view(id)!.card.materialHash;
    expect(t.svc.tap(OWNER, id, { action: 'approve', materialHash: hash }).ok).toBe(true);
    expect(withdraw()).toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    const taps: Array<Record<string, string>> = [{ action: 'hold' }, { action: 'archive' }, { action: 'archive', closeAs: 'not-important', note: 'Not now' }];
    for (const tap of taps) {
      const c = t.svc.createCard(AGENT, { ...ask, title: `Card ${tap.action} ${tap.closeAs ?? ''}` }); if (!c.ok) throw new Error('create');
      expect(t.svc.tap(OWNER, c.cardId, tap).ok).toBe(true);
      expect(t.svc.agentWithdraw(AGENT, c.cardId, { reason: 'done' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    }
  });
  it('is refused 409 not-agent-opened for a card a person opened', () => {
    const o = t.svc.createCard(OWNER, { ...ask, title: 'Owner card' }); if (!o.ok) throw new Error('create');
    expect(t.svc.agentWithdraw(AGENT, o.cardId, { reason: 'done' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, status: 409, error: 'not-agent-opened' });
  });
  it('takes back the agent\'s own inward card that waits for an approval and never started, and one call puts it back', () => {
    const c = t.svc.createCard(AGENT, { ...ask, title: 'Inward', outward: false }); if (!c.ok) throw new Error('create');
    expect(t.svc.view(c.cardId)!.status).toBe('needs-approval');
    expect(t.svc.agentWithdraw(AGENT, c.cardId, { reason: 'No longer needed' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: true });
    expect(t.svc.view(c.cardId)!).toMatchObject({ status: 'archived', card: { created: true, done: false, agentWithdrawal: { reason: 'No longer needed' } } });
    expect(t.svc.agentRestore(AGENT, c.cardId, {}, { peers: READY }).ok).toBe(true);
    expect(t.svc.view(c.cardId)!.status).toBe('needs-approval');
  });
  it('is refused 409 for such a card once it was handed over, has evidence or was touched by a person, and for a phone-only card', () => {
    const inward = (title: string) => { const c = t.svc.createCard(AGENT, { ...ask, title, outward: false }); if (!c.ok) throw new Error('create'); return c.cardId; };
    const back = (cardId: string) => t.svc.agentWithdraw(AGENT, cardId, { reason: 'done' }, { phoneOnly: false, peers: READY });
    const handed = inward('Handed over');
    expect(t.svc.writeSystem('dispatching', handed, { for: t.svc.recordsOf(handed)[0].id, attempt: 1 }).ok).toBe(true);
    const worked = inward('Worked on');
    expect(t.svc.addEvidence(AGENT, worked, { itemId: 'd1', text: 'Half of it is there' }).ok).toBe(true);
    for (const cardId of [handed, worked]) {
      expect(t.svc.view(cardId)!.status).toBe('needs-approval');
      expect(back(cardId)).toMatchObject({ ok: false, status: 409, error: 'not-withdrawable' });
    }
    const touched = inward('Touched');
    expect(t.svc.tap(OWNER, touched, { action: 'hold' }).ok).toBe(true);
    expect(back(touched)).toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: true, peers: READY })).toMatchObject({ ok: false, status: 409, error: 'not-withdrawable' });
  });
  it('takes back an inward card the owner carries (a question the agent put on the list); an owner act after it still wins', () => {
    const c = t.svc.createCard(AGENT, { ...ask, title: 'Who decides until it is back?', carrier: 'owner', outward: false }); if (!c.ok) throw new Error('create');
    const other = t.svc.createCard(AGENT, { ...ask, title: 'Second question', carrier: 'owner', outward: false }); if (!other.ok) throw new Error('create');
    const waiting = t.svc.waitingOnOwnerCount();
    expect(t.svc.agentWithdraw(AGENT, c.cardId, { reason: 'It came back; nothing to decide' }, { phoneOnly: false, peers: READY }).ok).toBe(true);
    expect(t.svc.waitingOnOwnerCount()).toBe(waiting - 1);
    expect(t.svc.view(c.cardId)!.card).toMatchObject({ created: true, done: false, agentWithdrawal: { reason: 'It came back; nothing to decide' } });
    expect(t.svc.tap(OWNER, c.cardId, { action: 'hold' }).ok).toBe(true);
    expect(t.svc.view(c.cardId)!.card.agentWithdrawals[0]).toMatchObject({ state: 'overridden' });
    expect(t.svc.tap(OWNER, other.cardId, { action: 'hold' }).ok).toBe(true);
    expect(t.svc.agentWithdraw(AGENT, other.cardId, { reason: 'x' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, error: 'person-acted' });
  });
  it('a person or a scoped session cannot use it; the server writer cannot either', () => {
    expect(t.svc.agentWithdraw(OWNER, id, { reason: 'done' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, status: 403 });
    expect(t.svc.agentWithdraw({ kind: 'session', conversationKey: 'x' }, id, { reason: 'done' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, status: 403 });
    expect(t.svc.agentWithdraw({ kind: 'agent', server: true }, id, { reason: 'done' }, { phoneOnly: false, peers: READY })).toMatchObject({ ok: false, status: 403 });
  });
  it('a person tap that lands first wins: one replicated inside the append is seen by the fence, and nothing is written', () => {
    let injected = true; // armed only for the withdrawal's append, below
    let cid = '';
    const r0 = makeService({ beforeBuild: () => {
      if (injected) return; injected = true;
      const v = r0.svc.view(cid)!;
      r0.replicate('tap', cid, { action: 'approve', materialHash: v.card.materialHash, by: { kind: 'person', personKey: 'justin', proof: 'presence', isOwner: true } });
    } });
    const c = r0.svc.createCard(AGENT, ask); if (!c.ok) throw new Error('create');
    cid = c.cardId;
    injected = false;
    const r = r0.svc.agentWithdraw(AGENT, cid, { reason: 'done' }, { phoneOnly: false, peers: READY });
    expect(r).toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    expect(r0.svc.recordsOf(cid).some((x) => x.d.action === 'archive')).toBe(false);
    expect(r0.svc.view(cid)!.card.approvalValid).toBe(true);
  });
  it('a person tap that lands after the withdrawal (from another machine) wins on this machine too', () => {
    expect(withdraw().ok).toBe(true);
    t.advance(1000);
    t.replicate('tap', id, { action: 'approve', materialHash: t.svc.view(id)!.card.materialHash, by: { kind: 'person', personKey: 'justin', proof: 'presence', isOwner: true } });
    const v = t.svc.view(id)!;
    expect(v.card.agentWithdrawal).toBeNull();
    expect(v.status).not.toBe('archived');
  });
});

describe('putting away started inward work', () => {
  const input = { reason: 'The planting record has the remaining checks.', destination: 'Orchard plan, section three' };
  const options = { phoneOnly: false, peers: READY };
  function started() {
    const t = makeService();
    const made = t.svc.createCard(AGENT, { ...ask, title: 'Check the soil', outward: false });
    if (!made.ok) throw new Error('create');
    const id = made.cardId;
    expect(t.svc.addEvidence(AGENT, id, { itemId: 'd1', text: 'Sample taken' }).ok).toBe(true);
    return { ...t, id };
  }

  function protectedCard(svc: WorkBoardService, id: string, withPlace = true) {
    const count = svc.totalRecords();
    expect(svc.agentWithdraw(AGENT, id, withPlace ? input : { reason: input.reason }, options))
      .toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    expect(svc.totalRecords()).toBe(count);
    expect(svc.view(id)!.card.agentWithdrawal).toBeNull();
  }

  function link(svc: WorkBoardService, id: string, who: WorkPrincipal) {
    const other = svc.createCard(AGENT, { ...ask, title: 'Collect soil samples', outward: false });
    if (!other.ok) throw new Error('create');
    expect(svc.setBlock(who, id, other.cardId, true).ok).toBe(true);
  }

  it('respects a person handing started work to the agent', () => {
    const { svc, id } = started();
    expect(svc.passOwner(OWNER, id, null, 'agent', () => false).ok).toBe(true);
    protectedCard(svc, id);
  });

  it('respects a dependency a person added to started work', () => {
    const { svc, id } = started();
    link(svc, id, OWNER);
    protectedCard(svc, id);
  });

  it('protects a person assigned by the agent', () => {
    const { svc, id } = started();
    expect(svc.passOwner(AGENT, id, null, 'owner', () => false).ok).toBe(true);
    protectedCard(svc, id);
  });

  it('respects a handover on a card that never started', () => {
    const { svc } = makeService();
    const made = svc.createCard(AGENT, { ...ask, title: 'Mark the orchard', outward: false });
    if (!made.ok) throw new Error('create');
    expect(svc.passOwner(OWNER, made.cardId, null, 'owner', () => false).ok).toBe(true);
    protectedCard(svc, made.cardId, false);
  });

  it('allows agent ownership and agent links on its own started work', () => {
    const { svc, id } = started();
    expect(svc.passOwner(AGENT, id, null, 'agent', () => false).ok).toBe(true);
    link(svc, id, AGENT);
    expect(svc.agentWithdraw(AGENT, id, input, options).ok).toBe(true);
  });

  it('retains evidence through replay and restore without finishing or picking up the card', () => {
    const { svc, id, replicate } = started();
    const card = svc.view(id)!.card;
    replicate('claimed-done', id, { materialHash: card.materialHash, evidenceIds: [card.evidence[0].id], reopens: [], by: { kind: 'agent' } });
    expect(svc.agentWithdraw(AGENT, id, { reason: input.reason }, options)).toMatchObject({ status: 409 });
    expect(svc.agentWithdraw(AGENT, id, input, options)).toMatchObject({ ok: true });
    svc.rebuild();
    const v = svc.view(id)!;
    expect(v).toMatchObject({ status: 'archived', card: { workable: false, done: false, approvedBy: null,
      agentWithdrawal: { destination: input.destination }, evidence: [{ text: 'Sample taken' }] } });
    expect(v.pickups.filter(p => p.status === 'pending')).toEqual([]);
    expect(cardJson(svc, v, VIEWER, name)).toMatchObject({ needLine: expect.stringContaining(input.destination), closeout: null, claims: [{ counts: false }] });
    expect(svc.agentRestore(AGENT, id, {}, { peers: READY }).ok).toBe(true);
    expect(svc.view(id)!.card).toMatchObject({ archives: [], evidence: [{ text: 'Sample taken' }],
      agentWithdrawals: [{ state: 'restored', destination: input.destination }] });
  });

  it('preserves an approval replicated after filing and refuses a second filing', () => {
    const { svc, id, replicate, advance } = started();
    expect(svc.agentWithdraw(AGENT, id, input, options).ok).toBe(true);
    advance(1000);
    replicate('tap', id, { action: 'approve', materialHash: svc.view(id)!.card.materialHash,
      by: { kind: 'person', personKey: 'gardener', proof: 'presence', isOwner: true } });
    expect(svc.view(id)!.card).toMatchObject({ approvalValid: true, agentWithdrawal: null, archives: [],
      agentWithdrawals: [{ state: 'overridden' }] });
    expect(svc.agentWithdraw(AGENT, id, input, options)).toMatchObject({ error: 'person-acted' });
  });

  it('takes a card as the place only while that card still holds the work', () => {
    const { svc, id } = started();
    const other = (title: string) => {
      const made = svc.createCard(AGENT, { ...ask, title, outward: false });
      if (!made.ok) throw new Error('create');
      expect(svc.addEvidence(AGENT, made.cardId, { itemId: 'd1', text: 'Sample taken' }).ok).toBe(true);
      return made.cardId;
    };
    const twin = other('Check the soil again');
    const before = svc.recordsOf(id).length;
    const refused = { ok: false, status: 409, error: 'destination-not-standing' };
    expect(svc.agentWithdraw(AGENT, id, { ...input, destination: 'wc_0123456789abcdef' }, options)).toMatchObject(refused);
    expect(svc.recordsOf(id)).toHaveLength(before);
    expect(svc.agentWithdraw(AGENT, id, { ...input, destination: twin }, options).ok).toBe(true);
    expect(cardJson(svc, svc.view(id)!, VIEWER, name)).toMatchObject({ needLine: 'The agent put this card away. Open the card that records the work.' });
    // Two cards never put each other away.
    expect(svc.agentWithdraw(AGENT, twin, { ...input, destination: id }, options)).toMatchObject(refused);
    // A finished card is the proof of the work.
    const proof = svc.createCard(AGENT, ask);
    if (!proof.ok) throw new Error('create');
    expect(svc.tap(OWNER, proof.cardId, { action: 'approve', materialHash: svc.view(proof.cardId)!.card.materialHash }).ok).toBe(true);
    expect(svc.addEvidence(AGENT, proof.cardId, { itemId: 'd1', text: 'Booked' }).ok).toBe(true);
    expect(svc.claimDone(AGENT, proof.cardId).ok).toBe(true);
    expect(svc.view(proof.cardId)!.card.done).toBe(true);
    expect(svc.agentWithdraw(AGENT, twin, { ...input, destination: proof.cardId }, options).ok).toBe(true);
  });

  it('does not turn a destination into authority over outward, held, private or person work', () => {
    const { svc, id } = started();
    const outward = svc.createCard(AGENT, ask);
    if (!outward.ok) throw new Error('create');
    expect(svc.agentWithdraw(AGENT, outward.cardId, input, options)).toMatchObject({ error: 'not-withdrawable' });
    expect(svc.agentWithdraw(AGENT, id, input, { ...options, phoneOnly: true })).toMatchObject({ error: 'not-withdrawable' });
    const card = svc.view(id)!.card;
    expect(agentArchiveBar({ ...card, requester: { personKey: 'gardener' } as never }, false, false, input.destination)).toBe('not-agent-opened');
    expect(agentArchiveBar({ ...card, redacted: {} as never }, false, false, input.destination)).toBe('not-withdrawable');
    expect(agentArchiveBar({ ...card, covers: ['cos:waiting:soil'] }, false, false, input.destination)).toBe('not-withdrawable');
    expect(svc.tap(OWNER, id, { action: 'hold' }).ok).toBe(true);
    expect(svc.agentWithdraw(AGENT, id, input, options)).toMatchObject({ error: 'person-acted' });
    expect(svc.view(id)!.card.archives).toEqual([]);
  });

  it('honours a pickup hold and keeps invalid archive context inert', () => {
    const { svc, id, replicate } = started();
    const card = svc.view(id)!.card;
    expect(typeof mayPutAwayWork).toBe('function');
    expect(mayPutAwayWork(card)).toBe(true);
    expect(mayPutAwayWork({ ...card, pickupHeld: true })).toBe(false);
    expect(mayPutAwayWork({ ...card, approvedBy: { source: 'bound-policy' } as never })).toBe(false);
    replicate('tap', id, { action: 'archive', reason: input.reason, destination: ' ', by: { kind: 'agent' } });
    expect(svc.view(id)!.card).toMatchObject({ unknown: [], archives: [], agentWithdrawals: [{ state: 'rejected' }] });
  });

  it('requires the destination reader report independently of the ordinary archive reader', () => {
    const now = Date.now();
    const flags = { agentArchiveReader: true, agentDestinationReader: false };
    const peer = { machineId: 'oak', seamlessnessFlags: flags, seamlessnessFlagsReceivedAt: new Date(now).toISOString() };
    const reg = { getCapacities: () => [peer] };
    expect(agentArchivePeersFrom(reg, 'elm', now)).toEqual({ ok: true });
    expect(agentArchivePeersFrom(reg, 'elm', now, true)).toMatchObject({ reason: 'peer-without-reader' });
    flags.agentDestinationReader = true;
    peer.seamlessnessFlagsReceivedAt = new Date(now - 8 * 86_400_000).toISOString();
    expect(agentArchivePeersFrom(reg, 'elm', now, true)).toEqual({ ok: true });
    expect(agentArchivePeersFrom({ getCapacities: () => [{ machineId: 'oak' }], lastReportedVersion: () => '1.3.2216' },
      'elm', now, true)).toMatchObject({ reason: 'peer-advert-unknown' });
  });
});

describe('writer: the reader capability gate', () => {
  let t: ReturnType<typeof makeService>;
  let id: string;
  beforeEach(() => { t = makeService(); const r = t.svc.createCard(AGENT, ask); if (!r.ok) throw new Error('create'); id = r.cardId; });
  const NOW = Date.parse('2026-12-11T10:00:00Z');
  const fresh = new Date(NOW - 60_000).toISOString();
  type Row = { machineId: string; advertised: boolean | undefined; reportedAt: string | undefined };
  const peersOf = (rows: Row[]) => () => agentArchivePeerReadiness(rows, NOW);

  it('refuses mixed-versions when one peer does not advertise the reader, and writes nothing', () => {
    const n = t.journal.length;
    const r = t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: peersOf([{ machineId: 'm_b', advertised: true, reportedAt: fresh }, { machineId: 'm_c', advertised: false, reportedAt: fresh }]) });
    expect(r).toMatchObject({ ok: false, status: 409, error: 'mixed-versions', detail: { reason: 'peer-without-reader', machines: ['m_c'] } });
    expect(t.journal.length).toBe(n);
  });
  it('refuses mixed-versions when a peer\'s report is unknown (no flags, no report time) or unreadable', () => {
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: peersOf([{ machineId: 'm_b', advertised: undefined, reportedAt: undefined }]) })).toMatchObject({ ok: false, error: 'mixed-versions', detail: { reason: 'peer-advert-unknown' } });
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: peersOf([{ machineId: 'm_b', advertised: true, reportedAt: undefined }]) })).toMatchObject({ ok: false, error: 'mixed-versions', detail: { reason: 'peer-advert-unknown' } });
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: peersOf([{ machineId: 'm_b', advertised: true, reportedAt: 'not a time' }]) })).toMatchObject({ ok: false, error: 'mixed-versions', detail: { reason: 'peer-advert-unknown' } });
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: () => ({ ok: false, reason: 'peers-unreadable' }) })).toMatchObject({ ok: false, error: 'mixed-versions' });
    expect(t.svc.view(id)!.card.archives).toEqual([]);
  });
  const day = 86_400_000;
  const ago = (ms: number) => new Date(NOW - ms).toISOString();
  it('lets an agent withdraw and restore while a capable computer sleeps', () => {
    const peers = peersOf([{ machineId: 'm_b', advertised: true, reportedAt: ago(3_600_000) },
      { machineId: 'm_c', advertised: true, reportedAt: ago(8 * day) }]);
    expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers }).ok).toBe(true);
    expect(t.svc.agentRestore(AGENT, id, { writerBinding: 'echo-momentum' }, { peers }).ok).toBe(true);
  });
  it('counts a report without the reader for exactly seven days and checks the next report immediately', () => {
    expect(AGENT_ARCHIVE_ADVERT_MAX_AGE_MS).toBe(7 * day);
    const peer = { machineId: 'm_b', seamlessnessFlags: {}, seamlessnessFlagsReceivedAt: ago(7 * day) };
    const read = () => agentArchivePeersFrom({ getCapacities: () => [peer] }, 'm_a', NOW);
    expect(read()).toMatchObject({ ok: false, reason: 'peer-without-reader' });
    peer.seamlessnessFlagsReceivedAt = ago(7 * day + 1);
    expect(read()).toEqual({ ok: true });
    peer.seamlessnessFlagsReceivedAt = fresh;
    expect(read()).toMatchObject({ ok: false, reason: 'peer-without-reader' });
  });
  it('uses the paired version on disk after a restart only in the absence of a report', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-peer-'));
    try {
      let pairing = 'first';
      const start = () => new MachinePoolRegistry({
        listMachines: () => [{ machineId: 'm_b' }], selfMachineId: () => 'm_a',
        clockSkewToleranceMs: 300_000, failoverThresholdMs: 900_000, now: () => NOW, monoNow: () => NOW,
        evidenceStore: new MachineEvidenceStore(dir, () => NOW), pairingOf: () => pairing,
      });
      const peers = () => agentArchivePeersFrom(start(), 'm_a', NOW);
      const beat = { machineId: 'm_b', selfReportedLastSeen: new Date(NOW).toISOString() };
      const report = (version: string) => start().recordHeartbeat({ ...beat, coherenceAdvert: { instarVersion: version } as CoherenceAdvert });
      expect(peers()).toMatchObject({ ok: false, reason: 'peer-advert-unknown' });
      report('1.3.2215');
      expect(peers()).toMatchObject({ ok: false, reason: 'peer-advert-unknown' });
      report('1.3.2216');
      expect(t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers }).ok).toBe(true);
      expect(t.svc.agentRestore(AGENT, id, { writerBinding: 'echo-momentum' }, { peers }).ok).toBe(true);
      const live = start();
      live.recordHeartbeat({ ...beat, coherenceAdvert: { instarVersion: '1.3.2216' } as CoherenceAdvert,
        seamlessnessFlags: { agentArchiveReader: false } as NonNullable<Parameters<MachinePoolRegistry['recordHeartbeat']>[0]['seamlessnessFlags']> });
      expect(live.lastReportedVersion('m_b')).toBe('1.3.2216');
      expect(agentArchivePeersFrom(live, 'm_a', NOW)).toMatchObject({ ok: false, reason: 'peer-without-reader' });
      pairing = 'replacement';
      expect(peers()).toMatchObject({ ok: false, reason: 'peer-advert-unknown' });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  it('succeeds when every other machine advertises the reader in a fresh report', () => {
    const r = t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: peersOf([{ machineId: 'm_b', advertised: true, reportedAt: fresh }, { machineId: 'm_c', advertised: true, reportedAt: new Date(NOW).toISOString() }]) });
    expect(r.ok).toBe(true);
  });
  it('no other machine (one machine) is ready', () => {
    expect(agentArchivePeerReadiness([], NOW)).toEqual({ ok: true });
  });
});

describe('restore with one call, and the per-day count', () => {
  let t: ReturnType<typeof makeService>;
  let id: string;
  beforeEach(() => { t = makeService(); const r = t.svc.createCard(AGENT, ask); if (!r.ok) throw new Error('create'); id = r.cardId; });

  it('a restore after a withdrawal brings the card back exactly as before', () => {
    const before = t.svc.view(id)!;
    const beforeState = { status: before.status, waiting: t.svc.ownerWaitingState(before), lane: t.svc.lane(before, { isOwner: true, personKey: 'justin' }) };
    const w = t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: READY }); if (!w.ok) throw new Error('withdraw');
    const r = t.svc.agentRestore(AGENT, id, { writerBinding: 'echo-momentum' }, { peers: READY });
    expect(r).toMatchObject({ ok: true, restored: w.recordId });
    const after = t.svc.view(id)!;
    expect({ status: after.status, waiting: t.svc.ownerWaitingState(after), lane: t.svc.lane(after, { isOwner: true, personKey: 'justin' }) }).toEqual(beforeState);
    expect(after.card.agentWithdrawals[0]).toMatchObject({ state: 'restored' });
    const rec = t.svc.recordsOf(id).find((x) => x.d.action === 'unarchive')!;
    expect(transcriptLineFor('tap', rec.d, { name, when: (iso) => iso })).toMatch(/^Work board: the agent put this card back/);
  });
  it('a restore is refused for a card a person archived, and for a card with nothing withdrawn', () => {
    expect(t.svc.agentRestore(AGENT, id, {}, { peers: READY })).toMatchObject({ ok: false, status: 409, error: 'not-agent-withdrawn' });
    expect(t.svc.tap(OWNER, id, { action: 'archive', closeAs: 'done', note: 'Booked' }).ok).toBe(true);
    expect(t.svc.agentRestore(AGENT, id, {}, { peers: READY })).toMatchObject({ ok: false, status: 409, error: 'person-acted' });
    expect(t.svc.view(id)!.card.closeout).toMatchObject({ as: 'done' });
  });
  it('a restore naming another record is refused, and a restore waits for the reader gate too', () => {
    const w = t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: READY }); if (!w.ok) throw new Error('withdraw');
    expect(t.svc.agentRestore(AGENT, id, { names: `wc:${id}:t:00ff` }, { peers: READY })).toMatchObject({ ok: false, error: 'not-agent-withdrawn' });
    expect(t.svc.agentRestore(AGENT, id, {}, { peers: () => ({ ok: false, reason: 'peer-without-reader', machines: ['m_b'] }) })).toMatchObject({ ok: false, error: 'mixed-versions' });
    expect(t.svc.view(id)!.status).toBe('archived');
  });
  it('agentWithdrawalsByDay counts the withdrawals per day over 14 days, zeros included; a rejected one is not counted', () => {
    const w = t.svc.agentWithdraw(AGENT, id, { reason: 'done' }, { phoneOnly: false, peers: READY }); if (!w.ok) throw new Error('withdraw');
    const o = t.svc.createCard(OWNER, { ...ask, title: 'Owner card' }); if (!o.ok) throw new Error('create');
    t.replicate('tap', o.cardId, { action: 'archive', reason: 'x', by: { kind: 'agent' } }); // rejected: not agent-opened
    const counts = t.svc.agentWithdrawalsByDay(14);
    expect(Object.keys(counts)).toHaveLength(14);
    expect(counts['2026-12-11']).toBe(1);
    expect(counts['2026-11-28']).toBe(0);
  });
});
