/**
 * Needs-you adapter (b), piece 3 (docs/specs/needs-you-owner-source-adapters.md §6, §3, appendix):
 * the server-stamped question writer, the Chief of Staff question action, admission of Work Board approvals and
 * option questions, every §6 negative case, and one row per card for the same wait episode.
 * Real WorkBoardService, real Chief of Staff record builders, real composer.
 */
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, vQuestionWriter, sha256Hex, buildRecord, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { buildBindingPut, buildCheckEvent, buildLifecycleEvent, foldProjectCheckState, type ProjectCheckState, type CosVerdict } from '../../src/core/ChiefOfStaffStore.js';
import {
  ChiefOfStaffWaitCards, waitCardId, currentWaitRef, waitEpisodeId, waitKindOf, projectQuestionKeyPrefix, PENDING_DURABLE_MAX, PROJECT_QUESTION_SUPERSEDE_REASON, type WaitCardProject, type CurrentWait,
} from '../../src/core/ChiefOfStaffWaitCards.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import { cardJson } from '../../src/core/workBoardViews.js';
import { workBoardCandidate, createOwnerNeedsSourceProvider, OWNER_NEEDS_LEGACY } from '../../src/server/ownerNeedsSources.js';
import { projectQuestionRoute, projectQuestionReadRoute } from '../../src/server/chiefOfStaffQuestionRoute.js';
import { admitOwnerNeedsCard } from '../../src/core/OwnerNeedsCardAdmission.js';
import { createNeedsComposer, type NeedsSelfRead, type NeedItem } from '../../src/server/needsRoutes.js';
import { MEMORY_SESSION_ROUTES } from '../../src/server/memorySessionGuard.js';
import { boardJson } from '../../src/core/workBoardViews.js';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const AGENT: WorkPrincipal = { kind: 'agent' };
const CK = 'telegram:142440';
const OTHER_CK = 'telegram:999';
const VALID = { countDroppedField: () => {}, countJailReject: () => {} } as never;

/** A machine: real board over a shared journal array, real Chief of Staff records, a lease it may lose mid-call. */
function rig(opts: { board?: UnionEntry[]; cos?: UnionEntry[] } = {}) {
  let clock = Date.parse('2026-11-30T15:00:00Z');
  let logical = 0;
  const tick = () => ({ physical: clock, logical: logical++, node: 'm_a' } as HlcTimestamp);
  const board: UnionEntry[] = opts.board ?? [];
  const settings = resolveWorkBoardSettings({});
  const make = () => new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc = tick();
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, VALID)) return { outcome: 'dropped:invalid' };
      board.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: board.length, hlc };
    },
    loadUnion: () => board, now: () => clock, settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  let svc = make();
  if (opts.board) svc.rebuild();
  const cos: UnionEntry[] = opts.cos ?? [];
  const add = (build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null) => { const d = build(tick(), 'm_a'); if (!d) throw new Error('build'); cos.push({ data: d, origin: 'm_a' }); return d; };
  const project: WaitCardProject = { conversationKey: CK, title: 'Real question project', goal: 'Ship the thing', doneDefinition: [{ id: 'j1', kind: 'judgment', text: 'Justin likes it' }, { id: 'p1', kind: 'deterministic', text: 'PR merged' }] };
  if (!opts.cos) add(buildBindingPut({ conversationKey: CK, goal: project.goal, doneDefinition: project.doneDefinition as never, checkCadenceHours: 24, linked: {}, confirmedBy: 'owner', confirmedAt: new Date(clock).toISOString() }));
  const check = (verdict: CosVerdict, doneItems: Record<string, 'pass' | 'fail' | 'unknown'> = { p1: 'fail' }) => {
    clock += 60_000;
    return add(buildCheckEvent({ conversationKey: CK, verdict, evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(clock).toISOString(), note: 'Pick A or B.', doneItems }));
  };
  const lease = { holds: true, epoch: 7 };
  let wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => svc });
  const states = (): Map<string, ProjectCheckState> => new Map([[CK, foldProjectCheckState(cos, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(clock))]]);
  const sync = () => wc.sync({ union: cos, projects: [project], states: states() });
  /** The Chief of Staff's current wait, read fresh, by the loop's own rule (ChiefOfStaffLoop.currentWait). */
  const currentWait = (): CurrentWait => {
    const st = states().get(CK)!;
    if (st.lastVerdict !== 'waiting-on-user' || st.parked || st.breakerTripped) return null;
    const ref = currentWaitRef(cos, CK);
    return ref ? { ref, kind: waitKindOf(project.doneDefinition, st.lastDoneItems) } : null;
  };
  const durable: number[] = [];
  const ask = (body: Record<string, unknown>, ctx: Partial<{ holds: () => boolean; epoch: () => number; awaitDurable: (seq: number) => Promise<void> }> = {}) =>
    wc.askQuestion({ conversationKey: CK, text: 'Which option?', options: ['A', 'B'], idempotencyKey: 'idem-0001', expectedQuestionId: null, ...body } as never,
      { holds: ctx.holds ?? (() => lease.holds), epoch: ctx.epoch ?? (() => lease.epoch), currentWait, awaitDurable: ctx.awaitDurable ?? (async (seq) => { durable.push(seq); }) });
  const cardId = waitCardId(CK);
  const card = () => svc.view(cardId)!;
  /** A restart: the process loses every in-memory index and rebuilds from the durable journal. */
  const restart = () => { svc = make(); svc.rebuild(); wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => svc }); };
  return { get svc() { return svc; }, wc: () => wc, board, cos, add, check, sync, ask, currentWait, durable, cardId, card, lease, restart, project, advance: (ms: number) => { clock += ms; } };
}

/** An open answer wait with its card, and the episode the caller must name. */
function answerWait() {
  const t = rig();
  t.check('waiting-on-user');
  t.sync();
  const ref = t.card().card.mirror!.waitRef!;
  // The caller names the episode by its public id, read from GET .../question.
  return { t, waitRef: waitEpisodeId(ref), ref };
}

/** A real Chief of Staff loop over the rig's records and wait cards, holding the lease at epoch 7. */
function loopOver(t: ReturnType<typeof rig>, opts: { complete?: (() => UnionEntry[] | null) | null; live?: () => UnionEntry[] } = {}) {
  return new ChiefOfStaffLoop({
    now: () => Date.parse('2026-11-30T16:00:00Z'), machineId: 'm_a', enabled: () => true, holdsLease: () => true, leaseEpoch: () => 7, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
    journal: { emit: () => ({ outcome: 'emitted', seq: 1 }), loadUnion: opts.live ?? (() => t.cos), ...(opts.complete === null ? {} : { loadUnionComplete: opts.complete ?? (() => t.cos) }) },
    verifyRenewal: () => false, gather: async () => { throw new Error('n/a'); }, judge: async () => null,
    protocol: { claim: async () => ({ outcome: 'rejected', reason: 'n/a' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => false } as never,
    mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 0,
    waitCards: t.wc(), waitCardsDurable: async () => {},
  });
}

const YOURS = { title: 'Pick a date for the launch, with the whole long title kept exactly as written by the agent', need: 'Which date?', doneWhen: [{ id: 'd1', text: 'Chosen', certify: 'agent-may-certify' as const }], carrier: 'owner', outward: false, recommendation: 'Tuesday', whyYou: 'Only you know the calendar.' };

function sessionCard(t: ReturnType<typeof rig>, title = YOURS.title) {
  const r = t.svc.createCard(AGENT, { ...YOURS, title }); if (!r.ok) throw new Error(r.error);
  const session: WorkPrincipal = { kind: 'session', conversationKey: t.svc.view(r.cardId)!.card.conversationKey };
  return { cardId: r.cardId, session };
}
const askOwner = (options?: string[]) => ({ principal: 'owner', question: { text: 'Which date?', ...(options ? { options } : {}) } });

// ── 1. the stamped writer ──────────────────────────────────────────────────

describe('writer is stamped, never supplied (§6)', () => {
  it('the validator accepts exactly the three shapes, and waitRef only beside a project-session writer', () => {
    expect(vQuestionWriter({ via: 'bearer' })).toEqual({ via: 'bearer' });
    expect(vQuestionWriter({ via: 'session', conversationKey: 'abc' })).toEqual({ via: 'session', conversationKey: 'abc' });
    expect(vQuestionWriter({ via: 'project-session', conversationKey: CK })).toEqual({ via: 'project-session', conversationKey: CK });
    for (const bad of [{ via: 'bearer', conversationKey: 'x' }, { via: 'owner' }, { via: 'session' }, { via: 'session', conversationKey: 'x', extra: 1 }, { via: 'session', conversationKey: 'has space' }, 'bearer', null, []]) {
      expect(vQuestionWriter(bad), JSON.stringify(bad)).toBeNull();
    }
    const base = { recordType: 'waiting-on', cardId: 'wc_0123456789abcdef', by: { kind: 'agent' }, at: '2026-11-30T15:00:00Z', principal: { personKey: 'justin' }, question: { text: 'q', options: ['a'] } };
    const v = (extra: Record<string, unknown>) => workCardRecordStoreSchema.validate({ ...base, ...extra }, VALID);
    expect(v({ writer: { via: 'bearer' } })).toMatchObject({ writer: { via: 'bearer' } });
    expect(v({ writer: { via: 'robot' } })).toBeNull();
    expect(v({ writer: { via: 'session', conversationKey: 'k' }, waitRef: 'r' })).toBeNull();
    expect(v({ writer: { via: 'project-session', conversationKey: CK }, waitRef: 'check:1' })).toMatchObject({ waitRef: 'check:1' });
    expect(v({})).not.toHaveProperty('writer'); // a record from before the field: legacy
  });

  it('a session bound to the card is stamped with its binding; a bearer body carrying a forged writer is stamped bearer', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    const forged = { ...askOwner(['A', 'B']), writer: { via: 'project-session', conversationKey: CK }, waitRef: 'forged' };
    const r = t.svc.setWaitingOn(AGENT, cardId, forged as never);
    expect(r.ok).toBe(true);
    expect(t.svc.view(cardId)!.card.openQuestion).toMatchObject({ writer: { via: 'bearer' } });
    expect(t.svc.view(cardId)!.card.openQuestion).not.toHaveProperty('waitRef');
    const open = t.svc.view(cardId)!.card.openQuestion!.id;
    t.svc.setWaitingOn(session, cardId, { ...askOwner(['A', 'B']), supersedes: open, reason: 'clearer' });
    expect(t.svc.view(cardId)!.card.openQuestion!.writer).toEqual({ via: 'session', conversationKey: session.kind === 'session' ? session.conversationKey : '' });
  });

  it('a session that reached the card through its source conversation is stamped with its OWN binding', () => {
    const t = rig();
    const { cardId } = sessionCard(t);
    const ck = t.svc.view(cardId)!.card.conversationKey;
    t.svc.setWaitingOn({ kind: 'session', conversationKey: ck, binding: 'telegram:777' }, cardId, askOwner(['A', 'B']));
    expect(t.svc.view(cardId)!.card.openQuestion!.writer).toEqual({ via: 'session', conversationKey: 'telegram:777' });
  });

  it('only the in-process server writer may pass a project session, a record key or a fence', () => {
    const t = rig();
    const { cardId } = sessionCard(t);
    expect(t.svc.setWaitingOn(AGENT, cardId, askOwner(['A']), { projectSession: { conversationKey: CK, waitRef: 'x' } })).toMatchObject({ ok: false, error: 'record-key-not-allowed' });
    expect(t.svc.setWaitingOn(AGENT, cardId, askOwner(['A']), { fence: () => null })).toMatchObject({ ok: false, error: 'record-key-not-allowed' });
  });

  it('the record route keeps the session\'s own binding when it maps a source-bound session onto the card', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/server/workBoardRoutes.ts'), 'utf8');
    expect(src).toContain("p = { kind: 'session', conversationKey: v0.card.conversationKey, binding: p.conversationKey };");
  });
});

// ── 2. the Chief of Staff question action ──────────────────────────────────

describe('Chief of Staff question action (§6)', () => {
  it('puts the project\'s question on its wait card, stamped project-session and bound to the episode', async () => {
    const { t, waitRef, ref } = answerWait();
    expect(currentWaitRef(t.cos, CK)).toBe(ref);
    expect(t.wc().questionState(CK, t.currentWait())).toEqual({ waitEpisode: waitRef, waitKind: 'answer', openQuestion: null });
    const r = await t.ask({ expectedWaitEpisode: waitRef });
    expect(r).toMatchObject({ ok: true, replay: false });
    const q = t.card().card.openQuestion!;
    expect(q.id.startsWith(`${projectQuestionKeyPrefix(t.cardId, CK, 'idem-0001')}:`)).toBe(true);
    expect(t.durable).toHaveLength(1); // acknowledged only after the journal said the record is durable
    expect(q).toMatchObject({ text: 'Which option?', options: ['A', 'B'], principal: { personKey: 'justin' }, writer: { via: 'project-session', conversationKey: CK }, waitRef: ref });
    expect(t.card().status).toBe('waiting-on-person');
    expect(t.wc().questionState(CK, t.currentWait()).openQuestion).toEqual({ id: q.id, text: 'Which option?', options: ['A', 'B'], ownQuestion: true });
  });

  it('a non-holder refuses with "not the holder" and writes nothing', async () => {
    const { t, waitRef } = answerWait();
    t.lease.holds = false;
    const n = t.board.length;
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toMatchObject({ ok: false, status: 409, error: 'not the holder' });
    expect(t.board.length).toBe(n);
  });

  it('a cleared wait, a confirm wait and no card at all are refused', async () => {
    const { t, waitRef } = answerWait();
    t.check('moving'); t.sync();
    expect(t.card().card.mirror?.cleared).toBe(true);
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
    const c = rig();
    c.check('waiting-on-user', { p1: 'pass' }); c.sync(); // every automatic item passes: a confirm wait
    expect(c.card().card.mirror?.waitKind).toBe('confirm');
    expect(await c.ask({ expectedWaitEpisode: waitEpisodeId(c.card().card.mirror!.waitRef!) })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
    const none = rig();
    expect(await none.ask({ expectedWaitEpisode: '0123456789abcdef' })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
    expect(t.wc().questionState(CK, t.currentWait())).toMatchObject({ waitEpisode: null, waitKind: null });
  });

  it('an exact retry returns the original id and writes nothing; the same key with another body is refused', async () => {
    const { t, waitRef } = answerWait();
    const first = await t.ask({ expectedWaitEpisode: waitRef });
    const n = t.board.length;
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toEqual({ ok: true, questionId: (first as { questionId: string }).questionId, replay: true });
    expect(t.board.length).toBe(n);
    expect(await t.ask({ expectedWaitEpisode: waitRef, text: 'Another question?' })).toMatchObject({ ok: false, error: 'idempotency-key-reused' });
    expect(await t.ask({ expectedWaitEpisode: waitRef, options: ['A', 'C'] })).toMatchObject({ ok: false, error: 'idempotency-key-reused' });
    expect(t.board.length).toBe(n);
  });

  it('a stale expected question id is refused and names the current one; the right one supersedes with the fixed reason', async () => {
    const { t, waitRef } = answerWait();
    const first = await t.ask({ expectedWaitEpisode: waitRef }) as { questionId: string };
    expect(await t.ask({ expectedWaitEpisode: waitRef, idempotencyKey: 'idem-0002' })).toMatchObject({ ok: false, error: 'question-changed', detail: { currentQuestionId: first.questionId } });
    expect(await t.ask({ expectedWaitEpisode: waitRef, idempotencyKey: 'idem-0003', expectedQuestionId: 'wc:wc_0000000000000000:q:nope' })).toMatchObject({ ok: false, error: 'question-changed' });
    const second = await t.ask({ expectedWaitEpisode: waitRef, idempotencyKey: 'idem-0004', expectedQuestionId: first.questionId, text: 'Which one now?' });
    expect(second).toMatchObject({ ok: true });
    const qs = t.card().card.questions;
    expect(qs.find((q) => q.id === first.questionId)).toMatchObject({ state: 'replaced', reason: PROJECT_QUESTION_SUPERSEDE_REASON });
    expect(t.card().card.openQuestion?.text).toBe('Which one now?');
  });

  it('a stale expected episode is refused', async () => {
    const { t } = answerWait();
    expect(await t.ask({ expectedWaitEpisode: '0123456789abcdef' })).toMatchObject({ ok: false, error: 'wait-episode-changed' });
    expect(await t.ask({ expectedWaitEpisode: 'check:raw-ref' })).toMatchObject({ ok: false, error: 'expected-wait-required' });
  });

  it('restart after the append and before the acknowledgement: the retry returns the recorded original id', async () => {
    const { t, waitRef } = answerWait();
    const first = await t.ask({ expectedWaitEpisode: waitRef }) as { questionId: string };
    // The acknowledgement was lost; the process restarts and rebuilds every index from the durable journal.
    t.restart();
    const n = t.board.length;
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toEqual({ ok: true, questionId: first.questionId, replay: true });
    expect(t.board.length).toBe(n);
  });

  it('a takeover or an epoch change between the check and the append appends nothing (the fence runs at the append)', async () => {
    const { t, waitRef } = answerWait();
    const n = t.board.length;
    let calls = 0;
    // The lease is held at the route's check and lost by the time the append runs.
    expect(await t.ask({ expectedWaitEpisode: waitRef }, { holds: () => ++calls <= 2 })).toMatchObject({ ok: false, status: 409, error: 'not the holder' });
    expect(t.board.length).toBe(n);
    let e = 7;
    expect(await t.ask({ expectedWaitEpisode: waitRef }, { epoch: () => e++ })).toMatchObject({ ok: false, error: 'not the holder' });
    expect(t.board.length).toBe(n);
    expect(t.card().card.openQuestion).toBeNull();
    // An epoch that cannot be read refuses; it is never compared equal to itself.
    expect(await t.ask({ expectedWaitEpisode: waitRef }, { epoch: () => -1 })).toMatchObject({ ok: false, error: 'not the holder' });
    expect(await t.ask({ expectedWaitEpisode: waitRef }, { epoch: () => { throw new Error('lease file unreadable'); } })).toMatchObject({ ok: false, error: 'not the holder' });
    expect(t.board.length).toBe(n);
  });

  it('acknowledges only once durable; an unconfirmed append is a named retryable 503, and the retry returns the recorded id', async () => {
    const { t, waitRef } = answerWait();
    const r = await t.ask({ expectedWaitEpisode: waitRef }, { awaitDurable: async () => { throw new Error('fsync timed out'); } });
    expect(r).toMatchObject({ ok: false, status: 503, error: 'not-confirmed-durable' });
    const id = (r as { detail: { questionId: string } }).detail.questionId;
    // A retry while the record is still not on disk is not acknowledged from memory.
    expect(await t.ask({ expectedWaitEpisode: waitRef }, { awaitDurable: async () => { throw new Error('still not flushed'); } })).toMatchObject({ ok: false, status: 503, error: 'not-confirmed-durable', detail: { questionId: id } });
    // Once the journal confirms it, the same call returns the recorded id.
    const before = t.durable.length;
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toEqual({ ok: true, questionId: id, replay: true });
    expect(t.durable.length).toBe(before + 1);
  });

  it('an exact retry after the wait ended still returns the original id (replay before any wait check)', async () => {
    const { t, waitRef } = answerWait();
    const first = await t.ask({ expectedWaitEpisode: waitRef }) as { questionId: string };
    t.check('moving'); t.sync(); // the wait clears and the card closes before the caller hears back
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toEqual({ ok: true, questionId: first.questionId, replay: true });
    // The project is closed too: still the recorded id, through the real loop, not a 404.
    const binding = t.cos.find((e) => e.data.recordType === 'binding' || e.data.recordType === 'binding-put')!;
    t.add(buildLifecycleEvent(CK, 'closed', binding.data.hlc as HlcTimestamp, 'owner-tap', '2026-11-30T16:30:00.000Z'));
    const loop = loopOver(t);
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which option?', options: ['A', 'B'], idempotencyKey: 'idem-0001', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toEqual({ ok: true, questionId: first.questionId, replay: true });
  });

  it('the current Chief of Staff record decides, not a lagging card: a confirm or cleared verdict before the card syncs is refused', async () => {
    const { t, waitRef } = answerWait();
    t.check('waiting-on-user', { p1: 'pass' }); // now a confirm wait; the card still says answer until the next sync
    expect(t.card().card.mirror?.waitKind).toBe('answer');
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
    expect(t.wc().questionState(CK, t.currentWait())).toMatchObject({ waitEpisode: null, waitKind: null });
    const u = answerWait();
    u.t.check('moving'); // cleared, card not synced yet
    expect(await u.t.ask({ expectedWaitEpisode: u.waitRef })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
  });

  it('a split lease: the same key with two bodies on two holders becomes two questions with two ids, and the fold shows one', async () => {
    const a = answerWait();
    // A second holder with the same records up to now, on its own copy of the journal.
    const b = rig({ board: a.t.board.map((e) => ({ ...e })), cos: a.t.cos });
    const ra = await a.t.ask({ expectedWaitEpisode: a.waitRef, text: 'Pick A or B?' }) as { questionId: string };
    const rb = await b.ask({ expectedWaitEpisode: a.waitRef, text: 'Pick B or A?' }) as { questionId: string };
    expect(ra.questionId).not.toBe(rb.questionId);
    // The two copies replicate into each other.
    const onlyB = b.board.filter((e) => e.data.recordKey === rb.questionId);
    a.t.svc.apply(onlyB);
    const qs = a.t.card().card.questions.filter((q) => q.id === ra.questionId || q.id === rb.questionId);
    expect(qs).toHaveLength(2);
    expect(qs.filter((q) => q.state === 'open')).toHaveLength(1);
    expect(qs.find((q) => q.state === 'replaced')?.reason).toBeTruthy();
  });

  it('the lease fence in the fold: a question written under an older epoch never replaces the newer holder\'s, in either arrival order', async () => {
    for (const oldFirst of [true, false]) {
      const a = answerWait();
      const oldHolder = rig({ board: a.t.board.map((e) => ({ ...e })), cos: a.t.cos });
      oldHolder.lease.epoch = 7; a.t.lease.epoch = 8;
      if (!oldFirst) { oldHolder.advance(3_600_000); } // the old holder's clock runs ahead: its record sorts LATER
      const newQ = await a.t.ask({ expectedWaitEpisode: a.waitRef, idempotencyKey: 'idem-new-1', text: 'From the new holder?' }) as { questionId: string };
      const oldQ = await oldHolder.ask({ expectedWaitEpisode: a.waitRef, idempotencyKey: 'idem-old-1', text: 'From the old holder?' }) as { questionId: string };
      a.t.svc.apply(oldHolder.board.filter((e) => e.data.recordKey === oldQ.questionId));
      const card = a.t.card().card;
      expect(card.openQuestion?.id, `oldFirst=${oldFirst}`).toBe(newQ.questionId);
      // Sorting first, it is replaced by the newer one as usual; sorting LATER (clock ahead), the lease fence keeps it out.
      expect(card.questions.find((q) => q.id === oldQ.questionId)).toMatchObject({ state: 'replaced', ...(oldFirst ? {} : { reason: 'written under an older Chief of Staff lease' }) });
    }
  });

  it('the epoch fence holds after the newer question was answered: a late older-epoch question never reopens an ask', async () => {
    const a = answerWait();
    const oldHolder = rig({ board: a.t.board.map((e) => ({ ...e })), cos: a.t.cos });
    oldHolder.lease.epoch = 7; a.t.lease.epoch = 8;
    oldHolder.advance(3_600_000);
    const newQ = await a.t.ask({ expectedWaitEpisode: a.waitRef, idempotencyKey: 'idem-new-1', text: 'From the new holder?' }) as { questionId: string };
    expect(a.t.svc.tap({ kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true }, a.t.cardId, { action: 'answer', questionId: newQ.questionId, answer: 'A' } as never).ok).toBe(true);
    const oldQ = await oldHolder.ask({ expectedWaitEpisode: a.waitRef, idempotencyKey: 'idem-old-1', text: 'From the old holder?' }) as { questionId: string };
    a.t.svc.apply(oldHolder.board.filter((e) => e.data.recordKey === oldQ.questionId));
    expect(a.t.card().card.openQuestion).toBeNull();
    expect(a.t.card().card.questions.find((q) => q.id === oldQ.questionId)).toMatchObject({ state: 'replaced', replacedBy: newQ.questionId });
  });

  it('unconfirmed records are never evicted: past the bound the action refuses instead', async () => {
    const { t, waitRef } = answerWait();
    const pending = (t.wc() as unknown as { pendingDurable: Map<string, number> }).pendingDurable;
    for (let i = 0; i < PENDING_DURABLE_MAX; i++) pending.set(`wc:x:q:p${i}`, i);
    expect(await t.ask({ expectedWaitEpisode: waitRef })).toMatchObject({ ok: false, status: 503, error: 'too-many-unconfirmed' });
    expect(pending.size).toBe(PENDING_DURABLE_MAX);
    expect(t.card().card.openQuestion).toBeNull();
  });

  it('a close accepted but not yet flushed to disk counts: the live read is merged with the complete read', async () => {
    const { t, waitRef } = answerWait();
    const onDisk = [...t.cos];
    const binding = t.cos.find((e) => e.data.recordType === 'binding' || e.data.recordType === 'binding-put')!;
    t.add(buildLifecycleEvent(CK, 'closed', binding.data.hlc as HlcTimestamp, 'owner-tap', '2026-11-30T16:30:00.000Z')); // in the live read only
    const loop = loopOver(t, { complete: () => onDisk });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-8', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
  });

  it('the loop refuses with no complete reader at all, even when the live read shows an open answer wait', async () => {
    const { t, waitRef } = answerWait();
    const loop = loopOver(t, { complete: null });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-7', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toMatchObject({ ok: false, status: 409 });
    expect(t.card().card.openQuestion).toBeNull();
  });

  it('a close that only the complete read holds (missing from the live tail) refuses', async () => {
    const { t, waitRef } = answerWait();
    const tail = [...t.cos];
    const binding = t.cos.find((e) => e.data.recordType === 'binding' || e.data.recordType === 'binding-put')!;
    t.add(buildLifecycleEvent(CK, 'closed', binding.data.hlc as HlcTimestamp, 'owner-tap', '2026-11-30T16:30:00.000Z'));
    const loop = loopOver(t, { complete: () => t.cos, live: () => tail });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-6', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
  });

  it('the same request accepted under two lease epochs is two records; the older is fenced; a retry returns the newest', async () => {
    const a = answerWait();
    const oldHolder = rig({ board: a.t.board.map((e) => ({ ...e })), cos: a.t.cos });
    oldHolder.lease.epoch = 7; a.t.lease.epoch = 8;
    oldHolder.advance(3_600_000); // the old holder's clock is ahead
    const newQ = await a.t.ask({ expectedWaitEpisode: a.waitRef }) as { questionId: string };
    const oldQ = await oldHolder.ask({ expectedWaitEpisode: a.waitRef }) as { questionId: string };
    expect(oldQ.questionId).not.toBe(newQ.questionId);
    expect(newQ.questionId.endsWith(':e8')).toBe(true);
    a.t.svc.apply(oldHolder.board.filter((e) => e.data.recordKey === oldQ.questionId));
    expect(a.t.card().card.openQuestion?.id).toBe(newQ.questionId);
    expect(await a.t.ask({ expectedWaitEpisode: a.waitRef })).toEqual({ ok: true, questionId: newQ.questionId, replay: true });
  });

  it('the loop refuses when the Chief of Staff records cannot be read completely (a tail could miss a pause or a close)', async () => {
    const { t, waitRef } = answerWait();
    const loop = loopOver(t, { complete: () => null });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-9', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toMatchObject({ ok: false, status: 409 });
    expect(t.card().card.openQuestion).toBeNull();
    expect(loop.projectQuestionState(CK)).toEqual({ ok: false, status: 503, error: 'could-not-check' });
  });

  it('the loop reads the current wait fresh and writes through the real wait cards on the holder', async () => {
    const { t, waitRef } = answerWait();
    const loop = loopOver(t);
    expect(loop.projectQuestionState(CK)).toMatchObject({ ok: true, state: { waitEpisode: waitRef, waitKind: 'answer' } });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-1', expectedWaitEpisode: waitRef, expectedQuestionId: null })).toMatchObject({ ok: true, replay: false });
    t.check('waiting-on-user', { p1: 'pass' }); // confirm now, by the Chief of Staff's own record
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Which?', options: ['A', 'B'], idempotencyKey: 'idem-loop-2', expectedWaitEpisode: waitRef, expectedQuestionId: t.card().card.openQuestion!.id })).toMatchObject({ ok: false, error: 'no-open-answer-wait' });
  });

  it('text and options use the store\'s limits; a free-text call is refused', async () => {
    const { t, waitRef } = answerWait();
    expect(await t.ask({ expectedWaitEpisode: waitRef, options: [] })).toMatchObject({ ok: false, error: 'question-options-invalid' });
    expect(await t.ask({ expectedWaitEpisode: waitRef, options: ['A', ' '] })).toMatchObject({ ok: false, error: 'question-options-invalid' });
    expect(await t.ask({ expectedWaitEpisode: waitRef, text: 'x'.repeat(8001) })).toMatchObject({ ok: false, error: 'question-text-invalid' });
    expect(await t.ask({ expectedWaitEpisode: waitRef, idempotencyKey: 'short' })).toMatchObject({ ok: false, error: 'idempotency-key-required' });
    expect(await t.ask({ expectedWaitEpisode: waitRef, expectedQuestionId: undefined })).toMatchObject({ ok: false, error: 'expected-question-required' });
  });

  it('route: only a session whose binding names the project; an unbound caller, another binding or a claimed binding is refused', async () => {
    const calls: unknown[] = [];
    const loop = { projectQuestion: (i: unknown) => { calls.push(i); return { ok: true as const, questionId: 'wc:wc_0000000000000000:q:p1', replay: false }; },
      projectQuestionState: (k: string) => { calls.push(['read', k]); return { ok: true as const, state: { waitEpisode: 'aaaaaaaaaaaaaaaa', waitKind: 'answer', openQuestion: null } }; } };
    const body = { text: 'Q?', options: ['A'], idempotencyKey: 'idem-0001', expectedWaitEpisode: 'r', expectedQuestionId: null, writer: { via: 'project-session', conversationKey: CK }, conversationKey: CK };
    expect(await projectQuestionRoute(loop, null, CK, body)).toMatchObject({ status: 403, body: { error: 'project-session-required' } });
    expect(await projectQuestionRoute(loop, { placeKey: OTHER_CK }, CK, body)).toMatchObject({ status: 403 });
    expect(await projectQuestionRoute(loop, { placeKey: null }, CK, body)).toMatchObject({ status: 403 });
    expect(calls).toHaveLength(0);
    expect(await projectQuestionRoute(loop, { placeKey: CK }, CK, body)).toMatchObject({ status: 201, body: { ok: true } });
    expect(calls[0]).toEqual({ conversationKey: CK, text: 'Q?', options: ['A'], idempotencyKey: 'idem-0001', expectedWaitEpisode: 'r', expectedQuestionId: null });
    expect((await projectQuestionRoute(null, { placeKey: CK }, CK, body)).status).toBe(503);
    expect(MEMORY_SESSION_ROUTES.some((r) => r.method === 'POST' && r.pattern.test(`/chief-of-staff/projects/${CK}/question`))).toBe(true);
    expect(MEMORY_SESSION_ROUTES.some((r) => r.method === 'GET' && r.pattern.test(`/chief-of-staff/projects/${CK}/question`))).toBe(true);
    calls.length = 0;
    expect(projectQuestionReadRoute(loop, { placeKey: OTHER_CK }, CK)).toMatchObject({ status: 403 });
    expect(projectQuestionReadRoute(loop, null, CK)).toMatchObject({ status: 403 });
    expect(calls).toHaveLength(0);
    expect(projectQuestionReadRoute(loop, { placeKey: CK }, CK)).toEqual({ status: 200, body: { waitEpisode: 'aaaaaaaaaaaaaaaa', waitKind: 'answer', openQuestion: null } });
  });

  it('the loop refuses "not the holder" off the lease and never reaches the wait cards', async () => {
    const asked: unknown[] = [];
    const loop = new ChiefOfStaffLoop({
      now: () => Date.parse('2026-11-30T15:00:00Z'), machineId: 'm_b', enabled: () => true, holdsLease: () => false, leaseEpoch: () => 3, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      journal: { emit: () => ({ outcome: 'emitted', seq: 1 }), loadUnion: () => [] },
      verifyRenewal: () => false, gather: async () => { throw new Error('n/a'); }, judge: async () => null,
      protocol: { claim: async () => ({ outcome: 'rejected', reason: 'n/a' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => false } as never,
      mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 0,
      waitCards: { sync: () => ({ opened: [], edited: [], reopened: [], closed: [], skipped: [] }), askQuestion: async (i) => { asked.push(i); return { ok: true, questionId: 'x', replay: false }; }, questionState: () => { asked.push('read'); return { waitEpisode: null, waitKind: null, openQuestion: null }; } },
    });
    expect(await loop.projectQuestion({ conversationKey: CK, text: 'Q', options: ['A'], idempotencyKey: 'idem-0001', expectedWaitEpisode: 'r', expectedQuestionId: null })).toMatchObject({ ok: false, status: 409, error: 'not the holder' });
    expect(loop.projectQuestionState(CK)).toMatchObject({ ok: false, status: 409, error: 'not the holder' });
    expect(asked).toHaveLength(0);
  });

  it('server boot fences the action on the Chief of Staff lease epoch', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(src).toContain('holdsLease: () => cosLease.holdsLease(), leaseEpoch: () => cosLease.currentEpoch(),');
  });
});

// ── 3. admission (§6 "Admitted") and every negative case ─────────────────

const admitted = (c: ReturnType<typeof workBoardCandidate>) => (c ? admitOwnerNeedsCard(c) : null);

describe('adapter (b) admission', () => {
  it('a card needing the owner\'s approval is admitted with its material hash and the untruncated title', () => {
    const t = rig();
    const r = t.svc.createCard(AGENT, { ...YOURS, outward: true }); if (!r.ok) throw new Error(r.error);
    expect(t.svc.view(r.cardId)!.status).toBe('needs-approval');
    const c = t.svc.view(r.cardId)!.card;
    const cand = workBoardCandidate(t.svc, r.cardId)!;
    expect(cand).toMatchObject({
      presentation: 'work-card-approval', ownerAction: 'approve', responsibility: 'owner-required',
      actions: [{ kind: 'approval', requestId: `card:${r.cardId}:approve:${c.materialHash}` }],
      detail: { cardTitle: YOURS.title, titleHash: sha256Hex(YOURS.title), materialHash: c.materialHash, cardRead: `/work-board/cards/${r.cardId}` },
    });
    expect(admitted(cand)).toMatchObject({ disposition: 'show', action: { kind: 'approval' } });
  });

  it('an approval card edited after the row was built is not admitted with the old hash, and still an ask: kept as today', () => {
    const t = rig();
    const r = t.svc.createCard(AGENT, { ...YOURS, outward: true }); if (!r.ok) throw new Error(r.error);
    const cand = workBoardCandidate(t.svc, r.cardId)!;
    expect(t.svc.edit(AGENT, r.cardId, { need: 'Which date, again?' }).ok).toBe(true);
    // Not "resolved": the card still needs approval, so the composer keeps the row with its link (source-unavailable).
    expect(admitted(cand)).toMatchObject({ disposition: 'hold', reason: 'source-unavailable' });
    // Approved since the row was built: resolved, the row goes.
    const fresh = workBoardCandidate(t.svc, r.cardId)!;
    expect(t.svc.tap({ kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true }, r.cardId, { action: 'approve', materialHash: t.svc.view(r.cardId)!.card.materialHash } as never).ok).toBe(true);
    expect(admitted(fresh)).toMatchObject({ disposition: 'hold', reason: 'request-unavailable' });
  });

  it('an agent-internal card is never admitted, even when the board says it needs approval', () => {
    const t = rig();
    // Agent-carried, inward, written by the agent: the board's waiting lane shows it, but it is agent-internal (§6).
    const inward = t.svc.createCard(AGENT, { ...YOURS, carrier: 'agent' }); if (!inward.ok) throw new Error(inward.error);
    expect(t.svc.view(inward.cardId)!.status).toBe('needs-approval');
    expect(workBoardCandidate(t.svc, inward.cardId)).toBeNull();
    const r = t.svc.createCard(AGENT, { title: 'Internal cleanup', need: 'tidy', doneWhen: [{ id: 'd', text: 'z', certify: 'agent-may-certify' }], outward: false }); if (!r.ok) throw new Error(r.error);
    expect(t.svc.view(r.cardId)!.status).toBe('not-started');
    expect(workBoardCandidate(t.svc, r.cardId)).toBeNull();
  });

  it('an option question from a session bound to the card is admitted as an answer', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    t.svc.setWaitingOn(session, cardId, askOwner(['Tuesday', 'Wednesday']));
    const q = t.svc.view(cardId)!.card.openQuestion!;
    const cand = workBoardCandidate(t.svc, cardId)!;
    const titleHash = sha256Hex(YOURS.title);
    expect(cand).toMatchObject({
      presentation: 'work-card-question',
      actions: [{ kind: 'answer', cardId, questionId: q.id, options: ['Tuesday', 'Wednesday'], titleHash }],
      detail: { cardId, cardTitle: YOURS.title, titleHash, question: 'Which date?', cardRead: `/work-board/cards/${cardId}` },
    });
    expect(admitted(cand)).toMatchObject({ disposition: 'show', ownerAction: 'approve', action: { kind: 'answer' } });
  });

  it('negative cases stay as today (null candidate): bearer, forged writer, other conversation, free text, duplicate or blank options', () => {
    const cases: Array<[string, (t: ReturnType<typeof rig>, cardId: string, session: WorkPrincipal) => void]> = [
      ['bearer', (t, id) => { t.svc.setWaitingOn(AGENT, id, askOwner(['A', 'B'])); }],
      ['forged writer in a bearer body', (t, id) => { t.svc.setWaitingOn(AGENT, id, { ...askOwner(['A', 'B']), writer: { via: 'session', conversationKey: t.svc.view(id)!.card.conversationKey } } as never); }],
      ['a session bound to another conversation', (t, id) => { t.svc.setWaitingOn({ kind: 'session', conversationKey: t.svc.view(id)!.card.conversationKey, binding: 'telegram:777' }, id, askOwner(['A', 'B'])); }],
      ['free text', (t, id, s) => { t.svc.setWaitingOn(s, id, askOwner()); }],
      ['duplicate options', (t, id, s) => { t.svc.setWaitingOn(s, id, askOwner(['A', 'A '])); }],
      ['a blank option', (t, id, s) => { t.svc.setWaitingOn(s, id, askOwner(['A', '  '])); }],
      ['more options than a phone can show', (t, id, s) => { t.svc.setWaitingOn(s, id, askOwner(Array.from({ length: 13 }, (_, i) => `O${i}`))); }],
    ];
    for (const [name, write] of cases) {
      const t = rig();
      const { cardId, session } = sessionCard(t);
      write(t, cardId, session);
      expect(t.svc.view(cardId)!.card.openQuestion, name).not.toBeNull();
      expect(workBoardCandidate(t.svc, cardId), name).toBeNull();
    }
  });

  it('a question written before the writer field existed is legacy', () => {
    const t = rig();
    const { cardId } = sessionCard(t);
    const key = `wc:${cardId}:q:legacy0000000001`;
    const d = buildRecord('waiting-on', cardId, { principal: { personKey: 'justin' }, question: { text: 'Old?', options: ['A', 'B'] }, by: { kind: 'agent' }, at: '2026-11-30T15:00:00Z' }, key)({ physical: Date.parse('2026-11-30T15:01:00Z'), logical: 0, node: 'm_a' }, 'm_a')!;
    t.svc.apply([{ data: d, origin: 'm_a' }]);
    expect(t.svc.view(cardId)!.card.openQuestion).toMatchObject({ id: key, options: ['A', 'B'] });
    expect(t.svc.view(cardId)!.card.openQuestion).not.toHaveProperty('writer');
    expect(workBoardCandidate(t.svc, cardId)).toBeNull();
  });

  it('two questions on one card: only the newest is open and admitted; the replaced one no longer verifies', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    t.svc.setWaitingOn(session, cardId, askOwner(['A', 'B']));
    const old = workBoardCandidate(t.svc, cardId)!;
    const first = t.svc.view(cardId)!.card.openQuestion!.id;
    t.svc.setWaitingOn(session, cardId, { ...askOwner(['C', 'D']), supersedes: first, reason: 'newer' });
    expect(t.svc.view(cardId)!.card.questions.filter((q) => q.state === 'open')).toHaveLength(1);
    expect(workBoardCandidate(t.svc, cardId)!.actions[0]).toMatchObject({ options: ['C', 'D'] });
    // The replaced question's row is not admitted; the card still asks, so it is kept as today, never dropped.
    expect(admitted(old)).toMatchObject({ disposition: 'hold', reason: 'source-unavailable' });
  });

  it('a question answered since the row was built no longer verifies', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    t.svc.setWaitingOn(session, cardId, askOwner(['A', 'B']));
    const cand = workBoardCandidate(t.svc, cardId)!;
    const q = t.svc.view(cardId)!.card.openQuestion!;
    expect(t.svc.tap({ kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true }, cardId, { action: 'answer', questionId: q.id, answer: 'A' } as never).ok).toBe(true);
    expect(admitted(cand)).toMatchObject({ disposition: 'hold', reason: 'request-unavailable' });
  });

  it('Chief of Staff: an answer wait with no question stays as today; the project\'s own question is admitted', async () => {
    const { t, waitRef } = answerWait();
    expect(workBoardCandidate(t.svc, t.cardId)).toBeNull(); // the 142440 case today
    await t.ask({ expectedWaitEpisode: waitRef });
    const cand = workBoardCandidate(t.svc, t.cardId)!;
    expect(cand).toMatchObject({ presentation: 'work-card-question', actions: [{ kind: 'answer', cardId: t.cardId, options: ['A', 'B'] }] });
    expect(admitted(cand)).toMatchObject({ disposition: 'show' });
  });

  it('Chief of Staff: a question from an earlier episode is not admitted after the wait clears and returns', async () => {
    const { t, waitRef, ref } = answerWait();
    await t.ask({ expectedWaitEpisode: waitRef });
    t.check('moving'); t.sync();
    t.check('waiting-on-user'); t.sync(); // a new episode reopens the card
    const m = t.card().card.mirror!;
    expect(m.cleared).toBeUndefined();
    expect(m.waitRef).not.toBe(ref);
    expect(t.card().card.openQuestion?.waitRef).toBe(ref); // still open, but bound to the old episode
    expect(workBoardCandidate(t.svc, t.cardId)).toBeNull();
  });

  it('the provider: an agent-internal row is hidden, no board here keeps the row as today', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    t.svc.setWaitingOn(session, cardId, askOwner(['A', 'B']));
    const provider = createOwnerNeedsSourceProvider(null, () => t.svc);
    const item = { id: `need:work:${cardId}`, source: 'workBoard' } as never;
    const row = { key: `work:${cardId}`, board: { cardId, covers: [], serverOwned: false } };
    expect(provider(item, undefined, { row, rows: [] })).toMatchObject({ presentation: 'work-card-question' });
    expect(provider(item, undefined, { row: { ...row, ownerAction: false }, rows: [] })).toBeUndefined();
    expect(createOwnerNeedsSourceProvider(null, () => null)(item, undefined, { row, rows: [] })).toBe(OWNER_NEEDS_LEGACY);
    expect(createOwnerNeedsSourceProvider(null, () => { throw new Error('index unreadable'); })(item, undefined, { row, rows: [] })).toBe(OWNER_NEEDS_LEGACY);
  });

  it('a confirm wait card is never hidden, with or without an open question (needs-you-with-person-never-hidden)', () => {
    const provider = createOwnerNeedsSourceProvider(null, () => null);
    const item = { id: 'need:work:wc_ddb230fb7f79c504', source: 'workBoard' } as never;
    const cos = { row: { key: 'need:cos:waiting:telegram:142440', waitKind: 'confirm' }, source: 'chief-of-staff' };
    const board = { cardId: 'wc_ddb230fb7f79c504', serverOwned: true, covers: ['cos:waiting:telegram:142440'], waitKind: 'confirm', withPerson: true };
    expect(provider(item, undefined, { row: { key: 'need:work:wc_ddb230fb7f79c504', board }, rows: [cos] })).toBe(OWNER_NEEDS_LEGACY);
    expect(provider(item, undefined, { row: { key: 'need:work:wc_ddb230fb7f79c504', board: { ...board, hasQuestion: true } }, rows: [cos] })).toBe(OWNER_NEEDS_LEGACY);
    expect(provider({ id: 'need:cos:waiting:telegram:142440', source: 'chief-of-staff' } as never, undefined, { row: cos.row, rows: [cos] })).toBe(OWNER_NEEDS_LEGACY);
  });

  it('the console row carries hasQuestion from the card read, so the composer sees it', async () => {
    const { t, waitRef } = answerWait();
    await t.ask({ expectedWaitEpisode: waitRef });
    const { workBoardNeedRows } = await import(path.join(CONSOLE, 'work-model.js'));
    const body = boardJson(t.svc, { personKey: 'justin', isOwner: false, isAgent: true }, () => true, (k) => k, { softOpenCards: 30 });
    const rows = workBoardNeedRows({ ok: true, data: body });
    expect(rows.find((r: { cardId: string }) => r.cardId === t.cardId)).toMatchObject({ hasQuestion: true, waitEpisode: waitRef });
  });

  it('the card read serves the open wait episode as a public id, never the record ref', () => {
    const { t, waitRef, ref } = answerWait();
    const json = cardJson(t.svc, t.card(), { personKey: 'justin', isOwner: true, isAgent: false }, (k) => k);
    expect(json.waitEpisode).toBe(waitRef);
    expect(JSON.stringify(json)).not.toContain(ref);
  });
});

// ── 4. one row per card (§6), through the real composer ───────────────────

describe('one row per card, only for the same answer episode', () => {
  const NOW = Date.parse('2026-11-30T15:00:00Z');
  const reader = (over: Record<string, NeedsSelfRead>) => async (p: string): Promise<NeedsSelfRead> => over[p] ?? { status: 503, body: { error: 'off' } };
  const lanes = (cards: unknown[]) => ({ lanes: [{ lane: 'waiting-on-you', cards }, { lane: 'with-agent', cards: [] }, { lane: 'waiting-on-others', cards: [] }, { lane: 'done', cards: [], total: 0 }, { lane: 'archived', cards: [] }], waitingOnYou: cards.length, policy: 'every-agent-card', behind: null, settings: { softOpenCards: 30 } });
  const fixture = (cosEpisode: string | undefined, cardEpisode: string | undefined, cardWaitKind: 'answer' | 'confirm' = 'answer') => ({
    '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [] } },
    '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
    '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
    '/chief-of-staff': { status: 200, body: { lease: { live: true }, projects: [{ conversationKey: CK, title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'answer', ...(cosEpisode ? { waitEpisode: cosEpisode } : {}) }] } },
    '/work-board': { status: 200, body: lanes([{ id: 'wc_ddb230fb7f79c504', title: 'Real question project is waiting on you', needLine: 'Yours', lane: 'waiting-on-you', status: 'with-person', createdAt: new Date(NOW).toISOString(), covers: [`cos:waiting:${CK}`], serverOwned: true, waitKind: cardWaitKind, ...(cardEpisode ? { waitEpisode: cardEpisode } : {}) }]) },
  } as Record<string, NeedsSelfRead>);
  const compose = (over: Record<string, NeedsSelfRead>, contract: 'v1' | 'v2', provider = (() => ({ legacy: true as const }))) =>
    createNeedsComposer({ read: reader(over), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW, ownerCardCandidate: provider as never }).owner(undefined, contract);
  const ids = (b: { items: NeedItem[] }) => b.items.map((i) => i.id);
  const E = 'aaaaaaaaaaaaaaaa';

  it('the same episode: the Chief of Staff row is suppressed once its card survives (schema 2)', async () => {
    const b = await compose(fixture(E, E), 'v2');
    expect(ids(b)).toContain('need:work:wc_ddb230fb7f79c504');
    expect(ids(b)).not.toContain('need:cos:waiting:telegram:142440');
  });

  it('a different episode, or an episode missing on either side, keeps both rows as today', async () => {
    for (const [cos, card] of [[E, 'bbbbbbbbbbbbbbbb'], [undefined, E], [E, undefined]] as const) {
      const b = await compose(fixture(cos, card), 'v2');
      expect(ids(b), `${cos}/${card}`).toEqual(expect.arrayContaining(['need:work:wc_ddb230fb7f79c504', 'need:cos:waiting:telegram:142440']));
    }
  });

  it('a card that was hidden never stands in: the Chief of Staff row stays', async () => {
    const hideCards = (item: { source: string }) => (item.source === 'workBoard' ? undefined : { legacy: true as const });
    const b = await compose(fixture(E, E), 'v2', hideCards as never);
    expect(ids(b)).not.toContain('need:work:wc_ddb230fb7f79c504');
    expect(ids(b)).toContain('need:cos:waiting:telegram:142440');
  });

  it('schema 1 is unchanged by this pass', async () => {
    const b = await compose(fixture(E, E), 'v1');
    const before = await compose(fixture(undefined, undefined), 'v1');
    expect(b.items.length).toBe(before.items.length);
  });
});

// ── 5. the whole path: real board → console model → composer → provider (Codex review round 1) ──

describe('adapter (b) through the real board read and composer', () => {
  const NOW = Date.parse('2026-11-30T15:00:00Z');
  const base = {
    '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [] } },
    '/commitments?scope=mesh': { status: 200, body: { scope: 'mesh', commitments: [] } },
    '/pool': { status: 200, body: { machines: [], selfMachineId: 'm_self' } },
  } as Record<string, NeedsSelfRead>;
  const read = (svc: WorkBoardService, cos?: unknown) => async (p: string): Promise<NeedsSelfRead> => {
    if (p === '/chief-of-staff' && cos) return { status: 200, body: cos };
    if (p === '/work-board') return { status: 200, body: boardJson(svc, { personKey: 'justin', isOwner: false, isAgent: true }, () => true, (k) => k, { softOpenCards: 30 }) };
    return base[p] ?? { status: 503, body: { error: 'off' } };
  };
  const compose = (svc: WorkBoardService, contract: 'v1' | 'v2', cos?: unknown) => createNeedsComposer({ read: read(svc, cos), consoleDir: CONSOLE, agentName: () => 'Echo', machineId: () => 'm_self', now: () => NOW,
    ownerCardCandidate: createOwnerNeedsSourceProvider(null, () => svc) }).owner(undefined, contract);

  it('a forged writer in a bearer write stays as today on schema 1 and 2; a bound session\'s question and an approval are admitted in the appendix shape', async () => {
    const t = rig();
    const forged = sessionCard(t, 'Pick a venue for the launch');
    t.svc.setWaitingOn(AGENT, forged.cardId, { ...askOwner(['A', 'B']), writer: { via: 'session', conversationKey: t.svc.view(forged.cardId)!.card.conversationKey } } as never);
    const real = sessionCard(t);
    t.svc.setWaitingOn(real.session, real.cardId, askOwner(['Tuesday', 'Wednesday']));
    const appr = t.svc.createCard(AGENT, { ...YOURS, title: 'Send the launch note', outward: true }); if (!appr.ok) throw new Error(appr.error);
    const v1 = await compose(t.svc, 'v1');
    for (const id of [forged.cardId, real.cardId, appr.cardId]) expect(v1.items.map((i) => i.id), id).toContain(`need:work:${id}`);
    const v2 = await compose(t.svc, 'v2');
    const row = (id: string) => v2.items.find((i) => i.id === `need:work:${id}`) as Record<string, unknown> | undefined;
    expect(row(forged.cardId)).toMatchObject({ legacy: true, action: { kind: 'href', href: `#/work/board?card=${forged.cardId}` } });
    const q = t.svc.view(real.cardId)!.card;
    expect(row(real.cardId)).toMatchObject({ source: 'workBoard', presentation: 'work-card-question', title: 'Answer a question about your project',
      detail: { cardId: real.cardId, cardTitle: q.title, titleHash: sha256Hex(q.title), question: 'Which date?', cardRead: `/work-board/cards/${real.cardId}` },
      action: { kind: 'answer', cardId: real.cardId, questionId: q.openQuestion!.id, options: ['Tuesday', 'Wednesday'], titleHash: sha256Hex(q.title) } });
    const a = t.svc.view(appr.cardId)!.card;
    expect(row(appr.cardId)).toMatchObject({ presentation: 'work-card-approval', title: 'Approve a card before the agent starts',
      detail: { cardTitle: 'Send the launch note', materialHash: a.materialHash, cardRead: `/work-board/cards/${appr.cardId}` },
      action: { kind: 'approval', requestId: `card:${appr.cardId}:approve:${a.materialHash}` } });
    expect(row(real.cardId)).not.toHaveProperty('legacy');
  });

  it('an answer wait whose project asked a question, then turned confirm: never hidden; v1 shows it once as today, v2 keeps the card row', async () => {
    const { t, waitRef } = answerWait();
    await t.ask({ expectedWaitEpisode: waitRef });
    t.check('waiting-on-user', { p1: 'pass' }); t.sync(); // the wait is a confirm now; the project's question is still open
    expect(t.card().card.mirror?.waitKind).toBe('confirm');
    expect(t.card().card.openQuestion).not.toBeNull();
    const cos = { lease: { live: true }, projects: [{ conversationKey: CK, title: 'Real question project', lastVerdict: 'waiting-on-user', waitKind: 'confirm' }] };
    // v1 combines the Chief of Staff row with its own wait card, exactly as today: one row that opens the card.
    const v1 = await compose(t.svc, 'v1', cos);
    expect(v1.items.filter((i) => i.id === `need:cos:waiting:${CK}` || i.id === `need:work:${t.cardId}`)).toHaveLength(1);
    // v2: the card row stays; without a shared wait episode the Chief of Staff row stays beside it as today.
    const v2 = await compose(t.svc, 'v2', cos);
    expect(v2.items.map((i) => i.id)).toContain(`need:work:${t.cardId}`);
  });

  it('a question written on a newer machine and stored by an older one (fields dropped) is legacy after the upgrade', () => {
    const t = rig();
    const { cardId, session } = sessionCard(t);
    t.svc.setWaitingOn(session, cardId, askOwner(['A', 'B']));
    const written = t.board.find((e) => e.data.recordType === 'waiting-on')!;
    const { writer: _w, waitRef: _r, ...olderCopy } = written.data;
    // The older machine kept the record without the fields it did not know; this machine later reads that copy.
    const other = rig({ board: t.board.filter((e) => e !== written).map((e) => ({ ...e })).concat([{ data: olderCopy, origin: 'm_old' }]) });
    expect(other.svc.view(cardId)!.card.openQuestion).not.toHaveProperty('writer');
    expect(workBoardCandidate(other.svc, cardId)).toBeNull();
  });
});

describe('console strip: a card approval or answer it cannot sign opens the card, never a count (Codex round 1)', () => {
  it('draws such a row as a link to its card; other unsignable rows and mismatched cardRead are not', async () => {
    const { drawableStrictRows, cardPageFor } = await import(path.join(CONSOLE, 'needs-actions.js'));
    const id = 'wc_b473f0d3db7fa5ab';
    const approval = { id: `need:work:${id}`, source: 'workBoard', title: 'Approve a card before the agent starts', presentation: 'work-card-approval',
      detail: { cardTitle: 'EVO-001', titleHash: 'x', materialHash: 'a'.repeat(64), cardRead: `/work-board/cards/${id}` },
      action: { kind: 'approval', requestId: `card:${id}:approve:${'a'.repeat(64)}` } };
    const answer = { id: 'need:work:wc_ddb230fb7f79c504', source: 'workBoard', detail: { cardRead: '/work-board/cards/wc_ddb230fb7f79c504' },
      action: { kind: 'answer', cardId: 'wc_ddb230fb7f79c504', questionId: 'wc:wc_ddb230fb7f79c504:q:x', options: ['A', 'B'], titleHash: 'h' } };
    const trust = { id: 'need:trust:tr-1', source: 'trust-requests', action: { kind: 'approval', requestId: 'tr-1' } };
    const wrongRead = { ...answer, detail: { cardRead: '/work-board/cards/wc_0000000000000000' } };
    expect(cardPageFor(approval)).toBe(`#/work/board?card=${id}`);
    const drawn = drawableStrictRows([approval, answer, trust, wrongRead], {});
    expect(drawn.map((r: { id: string }) => r.id)).toEqual([approval.id, answer.id]);
    expect(drawn[0]).toMatchObject({ legacy: true, parser: 'legacy-v1', action: { kind: 'href', href: `#/work/board?card=${id}` }, title: approval.title });
    // A device that can sign keeps the in-place action.
    expect(drawableStrictRows([approval], { approval: () => 'completed' })[0]).toBe(approval);
  });
});

describe('the Work Board record route stamps the writer (HTTP, Codex round 2)', () => {
  it('a bearer body with a forged writer is stamped bearer; a bound session is stamped with its own binding', async () => {
    const express = (await import('express')).default;
    const request = (await import('supertest')).default;
    const { registerWorkBoardRoutes } = await import('../../src/server/workBoardRoutes.js');
    const t = rig();
    const { cardId } = sessionCard(t);
    const ck = t.svc.view(cardId)!.card.conversationKey;
    const mount = (caller: unknown) => {
      const deps = { enabled: () => true, svc: () => t.svc, controller: () => null, settings: () => resolveWorkBoardSettings({}), caller: () => caller,
        ownerPersonKey: () => 'justin', displayName: (k: string) => k, behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false,
        brokenAttachments: () => [], appendLine: async () => {}, when: (x: string) => x } as never;
      const app = express(); app.use(express.json()); const router = express.Router(); registerWorkBoardRoutes(router, deps); app.use(router); return app;
    };
    const forged = { kind: 'waiting-on', principal: 'owner', question: { text: 'Which date?', options: ['A', 'B'] }, writer: { via: 'session', conversationKey: ck }, waitRef: 'x', leaseEpoch: 99 };
    const r1 = await request(mount({ kind: 'bearer' })).post(`/work-board/cards/${cardId}/records`).send(forged);
    expect(r1.status).toBe(200);
    expect(t.svc.view(cardId)!.card.openQuestion).toMatchObject({ writer: { via: 'bearer' } });
    expect(t.svc.view(cardId)!.card.openQuestion).not.toHaveProperty('waitRef');
    expect(t.svc.view(cardId)!.card.openQuestion).not.toHaveProperty('leaseEpoch');
    expect(workBoardCandidate(t.svc, cardId)).toBeNull();
    const open = t.svc.view(cardId)!.card.openQuestion!.id;
    const r2 = await request(mount({ kind: 'session', conversationKey: ck, placeKey: `app:${ck}` })).post(`/work-board/cards/${cardId}/records`)
      .send({ kind: 'waiting-on', principal: 'owner', question: { text: 'Which date?', options: ['A', 'B'] }, supersedes: open, reason: 'clearer', writer: { via: 'bearer' } });
    expect(r2.status).toBe(200);
    expect(t.svc.view(cardId)!.card.openQuestion).toMatchObject({ writer: { via: 'session', conversationKey: ck } });
    expect(workBoardCandidate(t.svc, cardId)).toMatchObject({ presentation: 'work-card-question' });
  });
});
