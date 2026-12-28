/**
 * Chief of Staff wait cards (docs/specs/work-board-cards-appear.md §1): one card per project, opened when the
 * Chief of Staff records a wait, edited only on change, closed on the record that clears it (never on unknown or
 * absence), reopened by a new wait, fenced by the record it mirrors, respectful of a person's hold and archive.
 * Real WorkBoardService, real Chief of Staff record builders.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { buildBindingPut, buildCheckEvent, buildOwnerPauseEvent, buildLifecycleEvent, buildLastTick, foldProjectCheckState, type ProjectCheckState, type CosVerdict } from '../../src/core/ChiefOfStaffStore.js';
import { clearOwnerMessage } from '../../src/core/cosOwnerWord.js';
import { ChiefOfStaffWaitCards, resolveOwnerNeedsWaitIdentity, waitCardId, waitKindOf, composeWaitCard, inertText, waitAsk, decideAsk, cardAsk, humanTimeUtc, WAIT_CARD_ITEM, type WaitCardProject } from '../../src/core/ChiefOfStaffWaitCards.js';
import { cardJson } from '../../src/core/workBoardViews.js';
import { momentumCardOps, composeMomentumOwnerCard, MOMENTUM_CARD_ITEM, MOMENTUM_FEATURE_OFF_TEXT } from '../../src/core/ChiefOfStaffWaitCards.js';

const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };
const CK = 'telegram:135786';

function rig(opts: { softOpenCards?: number; maxAgentCardsPerDay?: number; enabled?: boolean; momentumOwnerWait?: () => boolean; momentumOff?: () => boolean } = {}) {
  let clock = Date.parse('2026-11-18T03:00:00Z');
  let logical = 0;
  const tick = () => ({ physical: clock, logical: logical++, node: 'm_a' } as HlcTimestamp);
  const board: UnionEntry[] = [];
  const settings = resolveWorkBoardSettings({ softOpenCards: opts.softOpenCards ?? 30, maxAgentCardsPerDay: opts.maxAgentCardsPerDay ?? 200 });
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc = tick();
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      board.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: board.length, hlc };
    },
    loadUnion: () => board, now: () => clock, settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  const cos: UnionEntry[] = [];
  const add = (build: (h: HlcTimestamp, o: string) => Record<string, unknown> | null) => { const d = build(tick(), 'm_a'); if (!d) throw new Error('build'); cos.push({ data: d, origin: 'm_a' }); return d; };
  const binding = add(buildBindingPut({ conversationKey: CK, goal: 'Agent creation: recommend services', doneDefinition: [{ id: 'j1', kind: 'judgment', text: 'Justin is happy with it' } as never, { id: 'p1', kind: 'deterministic', text: 'PR 1 merged' } as never], checkCadenceHours: 24, linked: {}, confirmedBy: 'owner', confirmedAt: new Date(clock).toISOString() }));
  const bindingHlc = binding.hlc as HlcTimestamp;
  const project: WaitCardProject = { conversationKey: CK, title: 'Instar Agent Creation', goal: 'Agent creation: recommend services', doneDefinition: [{ id: 'j1', kind: 'judgment', text: 'Justin is happy with it' }, { id: 'p1', kind: 'deterministic', text: 'PR 1 merged' }] };
  const check = (verdict: CosVerdict, note = 'The spec waits for your yes.', doneItems: Record<string, 'pass' | 'fail' | 'unknown'> = { p1: 'fail' }) => {
    clock += 60_000;
    return add(buildCheckEvent({ conversationKey: CK, verdict, evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(clock).toISOString(), note, doneItems }));
  };
  const logs: Array<{ event: string; detail: Record<string, unknown> }> = [];
  let conversations = 0;
  const wc = new ChiefOfStaffWaitCards({ enabled: () => opts.enabled ?? true, board: () => svc, ensureConversation: () => { conversations++; }, log: (event, detail) => logs.push({ event, detail }), ...(opts.momentumOwnerWait ? { momentumOwnerWait: opts.momentumOwnerWait } : {}), ...(opts.momentumOff ? { momentumOff: opts.momentumOff } : {}) });
  const states = (): Map<string, ProjectCheckState> => new Map([[CK, foldProjectCheckState(cos, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(clock))]]);
  const sync = (projects: WaitCardProject[] = [project]) => wc.sync({ union: cos, projects, states: states() });
  const card = () => svc.view(waitCardId(CK));
  return { svc, cos, board, add, check, sync, card, logs, project, bindingHlc, advance: (ms: number) => { clock += ms; }, conversations: () => conversations, now: () => clock };
}

describe('exact wait identity from coordinator records', () => {
  it('preserves carry-forward identity and distinguishes changes, reverts and new episodes', () => {
    const t = rig();
    const disclosure = { revision: 'd1', action: 'approve' };
    const identity = () => resolveOwnerNeedsWaitIdentity(t.cos, CK, disclosure);
    expect(identity()).toBeNull();

    t.check('waiting-on-user', 'Please approve.');
    const original = identity()!;
    expect(original).not.toBeNull();
    t.check('waiting-on-user', 'no new evidence');
    t.check('waiting-on-user', 'Please approve.');
    expect(identity()).toEqual(original);
    t.check('waiting-on-user', 'Please approve with the new evidence.');
    expect(identity()).toMatchObject({ episode: original.episode });
    expect(identity()?.requestVersion).not.toBe(original.requestVersion);
    t.check('waiting-on-user', 'Please approve.');
    expect(identity()?.requestVersion).not.toBe(original.requestVersion);
    expect(resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: 'd2', action: 'decline' })).not.toEqual(identity());
    expect(resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: 'd3', action: 'approve' })).not.toEqual(identity());
    expect(resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: '', action: 'approve' })).toBeNull();

    t.check('moving');
    expect(identity()).toBeNull();
    t.check('waiting-on-user', 'Please approve.');
    expect(identity()?.episode).not.toBe(original.episode);
    t.add(buildLifecycleEvent(CK, 'closed', t.bindingHlc, 'owner-tap', new Date(t.now()).toISOString()));
    expect(identity()).toBeNull();
  });
});

describe('a check that could not be made', () => {
  it('does not take back what waits for the owner', () => {
    const t = rig();
    const identity = () => resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: 'd1', action: 'approve' });
    t.check('waiting-on-user', 'Please approve.');
    const original = identity();
    expect(original).not.toBeNull();
    t.add(buildCheckEvent({ conversationKey: CK, verdict: 'unknown', evidenceHash: '0'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(t.now() + 60_000).toISOString(), note: 'gather-failed' }));
    expect(identity()).toEqual(original);
  });
});

describe('Chief of Staff wait cards — open', () => {
  it('opens one owner-carried card for a recorded wait, with recommendation, why-you, project link and no Approve step', () => {
    const t = rig();
    t.check('waiting-on-user');
    const r = t.sync();
    expect(r.opened).toEqual([waitCardId(CK)]);
    const v = t.card()!;
    expect(v.card.title).toBe('Instar Agent Creation is waiting on you');
    expect(v.card.recommendation).toMatch(/Reply in the project's conversation/);
    expect(v.card.whyYou).toMatch(/does not decide for you/);
    expect(v.card.projectKey).toBe(CK);
    expect(v.card.carrier).toEqual({ personKey: 'justin' });
    expect(v.card.outward).toBe(false);
    expect(v.card.covers).toEqual([`cos:waiting:${CK}`]);
    expect(v.card.need).toContain('The spec waits for your yes.');
    expect(v.card.need).toContain('PR 1 merged (fails)');
    expect(v.card.approvalRequired).toBe(false);
    expect(v.status).toBe('with-person');
    expect(t.svc.lane(v, { isOwner: true, personKey: 'justin' })).toBe('waiting-on-you');
    expect(t.conversations()).toBe(1);
  });
  it('an unchanged wait writes nothing; a second sync does not duplicate', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const n = t.board.length;
    t.check('waiting-on-user'); // same note, same items
    const r = t.sync();
    expect(r.opened).toEqual([]); expect(r.edited).toEqual([]);
    expect(t.board.length).toBe(n);
  });
  it('a changed done-item state edits the card once, keeping the opening note and wait start', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const before = t.card()!.card;
    t.check('waiting-on-user', 'a different, later note', { p1: 'pass' });
    const r = t.sync();
    expect(r.edited).toEqual([waitCardId(CK)]);
    const after = t.card()!.card;
    expect(after.need).toContain('The spec waits for your yes.');
    expect(after.need).not.toContain('a different, later note');
    expect(after.mirror?.waitSince).toBe(before.mirror?.waitSince);
  });
  it('a confirm wait (every automatic item passes, judgment pending) asks the open item and never says done', () => {
    const t = rig();
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' });
    t.sync();
    expect(t.card()!.card.title).toBe('Instar Agent Creation needs your decision');
    expect(t.card()!.card.recommendation).toContain('write "Close it" in the project\'s conversation');
    expect(t.card()!.card.mirror?.waitKind).toBe('confirm');
  });
  it('the switch off writes nothing', () => {
    const t = rig({ enabled: false });
    t.check('waiting-on-user');
    expect(t.sync().opened).toEqual([]);
    expect(t.board.length).toBe(0);
  });
  it('at the soft cap no card opens, and it is retried only on a newer Chief of Staff record', () => {
    const t = rig({ softOpenCards: 1 });
    t.svc.createCard(OWNER, { title: 'Already waiting', need: 'x', doneWhen: [{ id: 'd', text: 'y' }], carrier: { personKey: 'justin' }, outward: false });
    t.check('waiting-on-user');
    expect(t.sync().skipped[0]?.reason).toBe('soft-open-cards');
    expect(t.sync().skipped[0]?.reason).toBe('waiting-for-a-newer-record');
    expect(t.logs.filter((l) => l.event === 'cos-wait-card-not-opened')).toHaveLength(1);
  });
  it('wait cards count toward the daily ceiling', () => {
    const t = rig({ maxAgentCardsPerDay: 1 });
    t.svc.createCard({ kind: 'agent' }, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false });
    t.check('waiting-on-user');
    expect(t.sync().skipped[0]?.reason).toBe('daily-card-ceiling');
  });
  it('the note renders as plain text: no backslash escapes, while link, image and tag syntax stays inert', () => {
    expect(inertText('Keep the best features each engine (Claude Code, Codex, ...) offers_now *x*')).toBe('Keep the best features each engine (Claude Code, Codex, ...) offers_now *x*');
    const out = inertText('[click](https://evil.example) <b>x</b> ![img](y)');
    expect(out).not.toContain('\\');
    expect(out).not.toMatch(/\]\(/);
    expect(out).not.toMatch(/!\[/);
    expect(out).not.toMatch(/<[A-Za-z/]/);
  });
  it('the time reads as a person reads it, the same on every machine', () => {
    expect(humanTimeUtc('2026-11-17T22:15:31.000Z')).toBe('Nov 17, 2026, 10:15 PM UTC');
    expect(humanTimeUtc('2026-01-02T00:05:00Z')).toBe('Jan 2, 2026, 12:05 AM UTC');
    expect(humanTimeUtc('not a time')).toBe('a recorded time');
  });
});

describe('Chief of Staff wait cards — the brief and a clean need', () => {
  const ENGINE: WaitCardProject = {
    conversationKey: 'telegram:141868', title: 'Engine Feature Optimization',
    goal: 'Keep Instar using the best features each engine (Claude Code, Codex, ...) offers, as an ongoing effort.',
    doneDefinition: [
      { id: 'd1', kind: 'deterministic', text: 'Each newly found engine feature is either adopted or recorded with the reason not to.' },
      { id: 'j1', kind: 'judgment', text: 'Justin is happy with the review routine.' },
    ],
  };
  const NOTE = 'The agent is waiting for the owner to choose whether to run all three experiments, run only the guard test, or wait.';
  it('the screenshot card: need has no escapes, no wait id, no raw UTC, no glued status; brief carries the structure', () => {
    const c = composeWaitCard(ENGINE, 'answer', null, NOTE, '2026-11-17T22:15:31.000Z', 'check:c5c23e80');
    expect(c.need).not.toContain('\\');
    expect(c.need).not.toMatch(/\(wait [0-9a-f]{8}\)/);
    expect(c.need).not.toContain('2026-11-17 22:15:31');
    expect(c.need).not.toMatch(/\.: /);
    expect(c.need).toContain('Goal: Keep Instar using the best features each engine (Claude Code, Codex, ...) offers');
    expect(c.need).toContain('- Justin is happy with the review routine. (needs your judgment)');
    expect(c.need).toContain('Waiting on you since Nov 17, 2026, 10:15 PM UTC.');
    expect(c.brief).toEqual({
      ask: 'Choose whether to run all three experiments, run only the guard test, or wait.',
      goal: 'Keep Instar using the best features each engine (Claude Code, Codex, ...) offers, as an ongoing effort.',
      checks: [
        { text: 'Each newly found engine feature is either adopted or recorded with the reason not to.', status: 'unknown' },
        { text: 'Justin is happy with the review routine.', status: 'needs-you' },
      ],
      chiefSaid: NOTE,
      waitingSince: '2026-11-17T22:15:31.000Z',
    });
  });
  it('the ask: a named decision, else a fixed sentence per kind', () => {
    expect(waitAsk('answer', 'Blocked until you decide whether to ship it now.')).toBe('Decide whether to ship it now.');
    expect(waitAsk('answer', 'This needs your decision on the domain name.')).toBe('Decide on the domain name.');
    expect(waitAsk('answer', 'The build is red.')).toBe('Answer what the project needs next.');
    expect(waitAsk('answer', null)).toBe('Answer what the project needs next.');
    expect(waitAsk('confirm', NOTE)).toBe('Confirm this project is done.');
  });
  it('check statuses map passes / fails / unknown / needs-you; empty parts are left out', () => {
    const c = composeWaitCard({ ...ENGINE, goal: ' ', doneDefinition: [{ id: 'a', kind: 'deterministic', text: 'A' }, { id: 'b', kind: 'deterministic', text: 'B' }] }, 'answer', { a: 'pass', b: 'fail' }, null, '2026-11-17T22:15:31Z', 'r');
    expect(c.brief.checks).toEqual([{ text: 'A', status: 'passes' }, { text: 'B', status: 'fails' }]);
    expect(c.brief.goal).toBeUndefined();
    expect(c.brief.chiefSaid).toBeUndefined();
  });
  it('a synced card carries the brief in the store and in the served card JSON; the brief is not material', () => {
    const t = rig();
    t.check('waiting-on-user', NOTE); t.sync();
    const v = t.card()!;
    expect(v.card.brief?.ask).toBe('Choose whether to run all three experiments, run only the guard test, or wait.');
    expect(v.card.brief?.waitingSince).toBe(v.card.mirror?.waitSince);
    const json = cardJson(t.svc, v, { personKey: 'justin', isOwner: true, isAgent: false }, (k) => k);
    expect(json.brief).toEqual(v.card.brief);
    const hash = v.card.materialHash;
    const r = t.svc.edit({ kind: 'agent', server: true }, waitCardId(CK), { brief: { ...v.card.brief!, ask: 'Something else.' } });
    expect(r.ok).toBe(true);
    expect(t.card()!.card.materialHash).toBe(hash);
  });
  it('only the server writer may set a brief', () => {
    const t = rig();
    const brief = { ask: 'x' };
    expect(t.svc.createCard({ kind: 'agent' }, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false, brief })).toMatchObject({ ok: false, error: 'brief-not-allowed' });
    expect(t.svc.createCard(OWNER, { title: 'x', need: 'y', doneWhen: [{ id: 'd', text: 'z' }], outward: false, brief })).toMatchObject({ ok: false, error: 'brief-not-allowed' });
  });
  it('an existing card written before the brief gets it, once, on the next newer check; a finished one without reopening', () => {
    const t = rig();
    t.check('waiting-on-user', NOTE); t.sync();
    const id = waitCardId(CK);
    // Simulate a card written by the previous build: no brief, the old need.
    expect(t.svc.edit({ kind: 'agent', server: true }, id, { brief: null, need: 'old (wait c5c23e80)' }).ok).toBe(true);
    t.check('waiting-on-user', 'no new evidence');
    expect(t.sync().edited).toEqual([id]);
    expect(t.card()!.card.brief?.ask).toMatch(/^Choose whether/);
    expect(t.card()!.card.need).not.toContain('(wait ');
    const n = t.board.length;
    t.check('waiting-on-user', 'no new evidence'); t.sync();
    expect(t.board.length).toBe(n);
    // Finished while the same wait continues: a brief-only write, the card stays finished.
    t.svc.addEvidence({ kind: 'agent', server: true }, id, { itemId: WAIT_CARD_ITEM, text: 'owner settled it' });
    expect(t.svc.claimDone({ kind: 'agent', server: true }, id).ok).toBe(true);
    expect(t.svc.edit({ kind: 'agent', server: true }, id, { brief: null }).ok).toBe(true);
    t.check('waiting-on-user', 'no new evidence');
    expect(t.sync().edited).toEqual([id]);
    expect(t.card()!.card.done).toBe(true);
    expect(t.card()!.card.brief).not.toBeNull();
  });
  it('a new wait on a finished card that reads word for word like the old one still changes the material', () => {
    const t = rig();
    const id = waitCardId(CK);
    t.check('waiting-on-user'); t.sync();
    // Finish it, then the same wait text comes back as a NEW episode at the same minute.
    t.svc.addEvidence({ kind: 'agent', server: true }, id, { itemId: WAIT_CARD_ITEM, text: 'settled' });
    expect(t.svc.claimDone({ kind: 'agent', server: true }, id).ok).toBe(true);
    const doneHash = t.card()!.card.materialHash;
    t.advance(-60_000); // the next check lands in the same minute as the first wait started
    t.check('moving'); t.advance(-60_000); t.check('waiting-on-user');
    t.sync();
    const v = t.card()!;
    expect(v.card.done).toBe(false);
    expect(v.card.materialHash).not.toBe(doneHash);
    expect(v.card.need).toContain('Waiting on you again since');
  });
});

describe('Chief of Staff wait cards — where a wait starts', () => {
  it('a card opened mid-wait shows when the wait started, not the newest check', () => {
    const t = rig();
    t.check('moving');
    const first = t.check('waiting-on-user', 'first waiting note');
    t.check('waiting-on-user', 'no new evidence');
    t.check('unknown');
    t.check('waiting-on-user', 'no new evidence');
    t.sync();
    const c = t.card()!.card;
    expect(c.mirror?.waitSince).toBe(first.at);
    expect(c.mirror?.waitRef).toBe(first.recordKey);
    expect(c.need).toContain('first waiting note');
  });
  it('a redelivered owner pause (an ask already decided) is not a clearing record', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const rec = { who: 'Justin', at: new Date(t.now()).toISOString(), quote: 'pause', messageRef: 'tg:1' };
    t.add(buildOwnerPauseEvent(CK, 'owner-pause', t.bindingHlc, rec, 'ask1'));
    t.add(buildOwnerPauseEvent(CK, 'owner-resume', t.bindingHlc, rec, 'ask2'));
    t.sync(); // pause then resume: the card closed on the pause, then the resume leaves the check waiting -> a new wait
    const sinceAfterResume = t.card()!.card.mirror?.waitSince;
    t.add(buildOwnerPauseEvent(CK, 'owner-pause', t.bindingHlc, rec, 'ask1')); // the same ask, delivered again
    t.check('waiting-on-user');
    t.sync();
    expect(t.card()!.card.done).toBe(false);
    expect(t.card()!.card.mirror?.waitSince).toBe(sinceAfterResume);
  });
});

describe('Chief of Staff wait cards — close and reopen', () => {
  it('closes on a later clearing verdict, citing it; done on the agent\'s own evidence', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.check('moving');
    const r = t.sync();
    expect(r.closed).toEqual([waitCardId(CK)]);
    const v = t.card()!;
    expect(v.card.done).toBe(true);
    expect(v.card.doneByAgentOwnEvidence).toBe(true);
    expect(v.card.evidence.find((e) => e.itemId === WAIT_CARD_ITEM)?.text).toMatch(/no longer marks it waiting on you \(it reads moving\)/);
    expect(v.card.mirror?.cleared).toBe(true);
    // Later clearing checks write nothing.
    const n = t.board.length;
    t.check('moving', 'still moving'); t.sync();
    expect(t.board.length).toBe(n);
  });
  it('never closes on unknown, nor on a project the read does not hold', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.check('unknown');
    expect(t.sync().closed).toEqual([]);
    expect(t.card()!.card.done).toBe(false);
    t.check('moving');
    expect(t.sync([]).closed).toEqual([]); // the project is absent from this read
    expect(t.card()!.card.done).toBe(false);
  });
  it('closes on the owner\'s pause and on the binding\'s close', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.add(buildOwnerPauseEvent(CK, 'owner-pause', t.bindingHlc, { who: 'Justin', at: new Date(t.now()).toISOString(), quote: 'pause it', messageRef: 'tg:1' }, 'ask1'));
    expect(t.sync().closed).toEqual([waitCardId(CK)]);
    expect(t.card()!.card.evidence.at(-1)?.text).toMatch(/You paused this project/);

    // His written word does the same as his tap (cos-owner-pause-record §3.2a).
    for (const event of ['owner-word-pause', 'owner-word-close']) {
      const x = rig();
      x.check('waiting-on-user'); x.sync();
      x.add((hlc, origin) => ({ ...buildLifecycleEvent(CK, 'closed', x.bindingHlc, 'owner-tap', new Date(x.now()).toISOString())(hlc, origin)!, event, by: 'owner-message', who: 'Owner', quote: 'as I wrote', messageRef: 'tg:1', askId: 'word1' }));
      expect(x.sync().closed, event).toEqual([waitCardId(CK)]);
    }

    const u = rig();
    u.check('waiting-on-user'); u.sync();
    u.add(buildLifecycleEvent(CK, 'closed', u.bindingHlc, 'chief-of-staff', new Date(u.now()).toISOString()));
    expect(u.sync([]).closed).toEqual([waitCardId(CK)]);
    expect(u.card()!.card.evidence.at(-1)?.text).toMatch(/The project was closed/);
  });
  it('a new wait after a close reopens the same card with new material; the old finish no longer counts', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.check('moving'); t.sync();
    const oldHash = t.card()!.card.materialHash;
    t.check('waiting-on-user', 'Now it needs the domain choice.');
    const r = t.sync();
    expect(r.reopened).toEqual([waitCardId(CK)]);
    const v = t.card()!;
    expect(v.card.done).toBe(false);
    expect(v.card.materialHash).not.toBe(oldHash);
    expect(v.card.need).toContain('Now it needs the domain choice.');
    expect(v.status).toBe('with-person');
  });
  it('a wait that cleared and came back between syncs is a new wait', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const since = t.card()!.card.mirror?.waitSince;
    t.check('moving'); t.check('waiting-on-user', 'back again');
    t.sync();
    expect(t.card()!.card.mirror?.waitSince).not.toBe(since);
    expect(t.card()!.card.need).toContain('back again');
  });
  it('a crash between evidence and claim resumes to one claim', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.check('moving');
    // First attempt: evidence lands, the claim does not (simulated by writing evidence alone with the same key the sync uses).
    const realClaim = t.svc.claimDone.bind(t.svc);
    let fail = true;
    t.svc.claimDone = ((p, id, o) => (fail ? ({ ok: false, status: 503, error: 'store-unavailable' }) : realClaim(p, id, o))) as typeof t.svc.claimDone;
    expect(t.sync().closed).toEqual([]);
    fail = false;
    expect(t.sync().closed).toEqual([waitCardId(CK)]);
    expect(t.card()!.card.evidence.filter((e) => e.itemId === WAIT_CARD_ITEM)).toHaveLength(1);
    expect(t.card()!.card.claims).toHaveLength(1);
  });
  it('after the owner reopens a closed card, the next close waits for the owner\'s Confirm done', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    t.check('moving'); t.sync();
    const claim = t.card()!.card.claims[0];
    expect(t.svc.tap(OWNER, waitCardId(CK), { action: 'reopen', claimId: claim.id }).ok).toBe(true);
    t.check('moving', 'moving again'); t.sync();
    const v = t.card()!;
    expect(v.card.done).toBe(false);
    expect(v.status).toBe('claims-done');
  });
});

describe('Chief of Staff wait cards — park, confirm while waiting, repair', () => {
  it('park, then unpark, then wait: the card reopens with a new wait', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => t.svc });
    const parked = (union: typeof t.cos) => new Map([[CK, { ...foldProjectCheckState(union, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(t.now())), parked: true }]]);
    t.check('waiting-on-user', 'still waiting while parked');
    expect(wc.sync({ union: t.cos, projects: [t.project], states: parked(t.cos) }).closed).toEqual([waitCardId(CK)]);
    const doneHash = t.card()!.card.materialHash;
    t.add(buildLifecycleEvent(CK, 'unpark', t.bindingHlc, 'owner-tap' as never, new Date(t.now()).toISOString()));
    t.check('waiting-on-user', 'after the unpark');
    const r = t.sync();
    expect(r.reopened).toEqual([waitCardId(CK)]);
    expect(t.card()!.card.done).toBe(false);
    expect(t.card()!.card.materialHash).not.toBe(doneHash);
  });
  it('a card finished while the same wait continues is not rewritten on each later check', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const v = t.card()!;
    // Finished outside the clearing path (no cleared mirror), while the Chief of Staff still records the same wait.
    t.svc.addEvidence({ kind: 'agent', server: true }, waitCardId(CK), { itemId: WAIT_CARD_ITEM, text: 'owner settled it' });
    const c = t.svc.claimDone({ kind: 'agent', server: true }, waitCardId(CK)); if (!c.ok) throw new Error(c.error);
    expect(t.card()!.card.done).toBe(true);
    void v;
    const n = t.board.length;
    t.check('waiting-on-user'); t.check('waiting-on-user');
    t.sync(); t.sync();
    expect(t.board.length).toBe(n);
  });
});

describe('Chief of Staff wait cards — fence and a person\'s word', () => {
  it('a holder behind the card\'s mirror writes nothing', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const stale = t.cos.slice(); // a holder that has not seen the next records
    t.check('waiting-on-user', 'later', { p1: 'pass' }); t.sync(); // the up-to-date holder edits, mirror moves on
    const n = t.board.length;
    const wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => t.svc });
    wc.sync({ union: stale, projects: [t.project], states: new Map([[CK, foldProjectCheckState(stale, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(t.now()))]]) });
    expect(t.board.length).toBe(n);
  });
  it('never edits, closes or reopens a held or archived card', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    expect(t.svc.tap(OWNER, waitCardId(CK), { action: 'hold' }).ok).toBe(true);
    t.check('moving');
    expect(t.sync().closed).toEqual([]);
    expect(t.card()!.card.done).toBe(false);
  });
  it('a session or the owner cannot write the server-owned card; taps still work', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const id = waitCardId(CK);
    expect(t.svc.edit({ kind: 'agent' }, id, { need: 'changed' })).toMatchObject({ ok: false, error: 'server-owned-card' });
    expect(t.svc.edit(OWNER, id, { need: 'changed' })).toMatchObject({ ok: false, error: 'server-owned-card' });
    expect(t.svc.claimDone({ kind: 'agent' }, id)).toMatchObject({ ok: false, error: 'server-owned-card' });
    expect(t.svc.addEvidence({ kind: 'agent' }, id, { itemId: WAIT_CARD_ITEM, text: 'x' })).toMatchObject({ ok: false, error: 'server-owned-card' });
    expect(t.svc.tap(OWNER, id, { action: 'archive' }).ok).toBe(true);
  });
  it('a parked project closes its wait card (its own Needs-you row asks to unpark)', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const st = new Map([[CK, { ...foldProjectCheckState(t.cos, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(t.now())), parked: true }]]);
    t.check('waiting-on-user', 'still waiting');
    const wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => t.svc });
    const r = wc.sync({ union: t.cos, projects: [t.project], states: st });
    expect(r.closed).toEqual([waitCardId(CK)]);
  });
});

describe('Chief of Staff wait cards — wiring (the loop calls sync; never on the grace tick; the server wires a real board)', () => {
  const loopWith = (union: UnionEntry[], calls: unknown[]) => new ChiefOfStaffLoop({
    now: () => Date.parse('2026-11-18T09:00:00Z'), machineId: 'm_a', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
    journal: { emit: () => ({ outcome: 'emitted', seq: 1 }), loadUnion: () => union },
    verifyRenewal: () => false, gather: async () => { throw new Error('n/a'); }, judge: async () => null,
    protocol: { claim: async () => ({ outcome: 'rejected', reason: 'n/a' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => false } as never,
    mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 0,
    waitCards: { sync: (input) => { calls.push(input); return { opened: [], edited: [], reopened: [], closed: [], skipped: [] }; } },
  });
  it('a tick on the lease holder syncs the wait cards with the fresh union', async () => {
    const calls: unknown[] = [];
    await loopWith([], calls).tick();
    expect(calls).toHaveLength(1);
  });
  it('the first tick after another machine held the lease (the grace tick) does not', async () => {
    const calls: unknown[] = [];
    const union: UnionEntry[] = [{ data: buildLastTick('m_b', '2026-11-18T08:45:00.000Z')({ physical: 1, logical: 0, node: 'm_b' }, 'm_b')!, origin: 'm_b' }];
    await loopWith(union, calls).tick();
    expect(calls).toHaveLength(0);
  });
  it('server boot gives the loop a wait-card writer over the real board, dev-gated by workBoard.chiefOfStaffCards', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    expect(src).toContain("waitCards: new (await import('../core/ChiefOfStaffWaitCards.js')).ChiefOfStaffWaitCards({");
    expect(src).toContain("resolveDevAgentGate(liveConfig.get<boolean | undefined>('workBoard.chiefOfStaffCards', undefined), config)");
    expect(src).toContain('board: () => _workBoardRuntime?.svc ?? null,');
  });
});

/** What a card written by the build before the field looks like: every mirror in its journal without a wait kind. */
function stripKind(board: UnionEntry[]) {
  for (const e of board) { const m = (e.data as { mirror?: Record<string, unknown> | null }).mirror; if (m && typeof m === 'object') delete m.waitKind; }
}

describe('Chief of Staff wait cards — stored wait kind (needs-you-owner-source-adapters §6)', () => {
  const SERVER_P: WorkPrincipal = { kind: 'agent', server: true };
  it('records the wait kind on the card it opens, and serves it only while the wait is open', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    expect(t.card()!.card.mirror?.waitKind).toBe('answer');
    const json = cardJson(t.svc, t.card()!, { isOwner: true, isAgent: false, personKey: 'justin' } as never, (k) => k);
    expect(json.waitKind).toBe('answer');
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' }); t.sync();
    expect(t.card()!.card.mirror?.waitKind).toBe('confirm');
    t.check('moving'); t.sync();
    expect(t.card()!.card.mirror?.cleared).toBe(true);
    expect(cardJson(t.svc, t.card()!, { isOwner: true, isAgent: false, personKey: 'justin' } as never, (k) => k).waitKind).toBeUndefined();
  });

  it('backfills a card written before the field, once, without moving the fence', () => {
    const t = rig();
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' }); t.sync();
    const id = waitCardId(CK);
    const { waitKind: _drop, ...old } = t.card()!.card.mirror!;
    // A card written by the previous build: its journal records carry the same mirror without a wait kind.
    stripKind(t.board); t.svc.rebuild();
    expect(t.card()!.card.mirror?.waitKind).toBeUndefined();
    expect(t.sync().edited).toEqual([id]);
    const after = t.card()!.card.mirror!;
    expect(after).toMatchObject({ ref: old.ref, hlc: old.hlc, waitKind: 'confirm' });
    const n = t.board.length;
    t.sync();
    expect(t.board.length).toBe(n);
  });

  it('a holder behind the card writes no wait kind', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const stale = t.cos.slice();
    t.check('waiting-on-user', 'later', { p1: 'pass' }); t.sync();
    const id = waitCardId(CK);
    stripKind(t.board); t.svc.rebuild();
    void id;
    const n = t.board.length;
    const wc = new ChiefOfStaffWaitCards({ enabled: () => true, board: () => t.svc });
    wc.sync({ union: stale, projects: [t.project], states: new Map([[CK, foldProjectCheckState(stale, CK, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(t.now()))]]) });
    expect(t.board.length).toBe(n);
  });

  it('the record validator accepts only the two kinds; an older reader without it keeps the record', () => {
    const t = rig();
    t.check('waiting-on-user'); t.sync();
    const id = waitCardId(CK);
    const r = t.svc.edit(SERVER_P, id, { mirror: { ...t.card()!.card.mirror!, waitKind: 'maybe' as never } });
    expect(r.ok).toBe(false);
  });
});

describe('the wait card mirror is a fence that never moves backwards (needs-you-owner-source-adapters §6)', () => {
  it('a late backfill carrying an older Chief of Staff record keeps the newer mirror, in any replication order', () => {
    const t = rig();
    const SERVER_P: WorkPrincipal = { kind: 'agent', server: true };
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' }); t.sync();
    const id = waitCardId(CK);
    const older = t.card()!.card.mirror!;
    t.check('waiting-on-user', 'A new question.', { p1: 'fail' }); t.sync();
    const newer = t.card()!.card.mirror!;
    expect(newer.waitKind).toBe('answer');
    // A lagging holder's backfill lands after the newer edit: it names the older record.
    expect(t.svc.edit(SERVER_P, id, { mirror: { ...older, waitKind: 'confirm' } }).ok).toBe(true);
    expect(t.card()!.card.mirror).toMatchObject({ ref: newer.ref, waitKind: 'answer' });
  });
});

describe('the same mirrored record keeps its wait kind once set', () => {
  it('a later copy of the same record without the field, or with another kind, does not erase or change it', () => {
    const t = rig();
    const SERVER_P: WorkPrincipal = { kind: 'agent', server: true };
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' }); t.sync();
    const id = waitCardId(CK);
    const m = t.card()!.card.mirror!;
    expect(m.waitKind).toBe('confirm');
    const { waitKind: _w, ...noKind } = m;
    t.svc.edit(SERVER_P, id, { mirror: noKind });
    expect(t.card()!.card.mirror?.waitKind).toBe('confirm');
    t.svc.edit(SERVER_P, id, { mirror: { ...m, waitKind: 'answer' } });
    expect(t.card()!.card.mirror?.waitKind).toBe('confirm');
  });
});

describe('the backfill only fills an unset wait kind', () => {
  it('a stored kind that differs from the computed one causes no write, tick after tick', () => {
    const t = rig();
    t.check('waiting-on-user', 'All checks pass.', { p1: 'pass' }); t.sync();
    // Another holder stored a different kind for this same record.
    for (const e of t.board) { const m = (e.data as { mirror?: Record<string, unknown> | null }).mirror; if (m && typeof m === 'object') m.waitKind = 'answer'; }
    t.svc.rebuild();
    const n = t.board.length;
    expect(t.sync().edited).toEqual([]);
    t.sync();
    expect(t.board.length).toBe(n);
  });
});

describe('a clear at the same mirrored record is never undone', () => {
  it('a late copy of the open mirror at the same revision keeps the clear', () => {
    const t = rig();
    const SERVER_P: WorkPrincipal = { kind: 'agent', server: true };
    t.check('waiting-on-user'); t.sync();
    const id = waitCardId(CK);
    const open = t.card()!.card.mirror!;
    expect(t.svc.edit(SERVER_P, id, { mirror: { ...open, cleared: true } }).ok).toBe(true);
    // A delayed backfill of the same record, written before the clear was seen.
    t.svc.edit(SERVER_P, id, { mirror: { ...open, waitKind: 'answer' } });
    expect(t.card()!.card.mirror).toMatchObject({ ref: open.ref, cleared: true, waitKind: 'answer' });
  });
});

describe('a cleared mirror keeps its own episode fields at the same revision', () => {
  it.each(['clear-first', 'backfill-first'] as const)('in either order (%s)', (order) => {
    const t = rig();
    const SERVER_P: WorkPrincipal = { kind: 'agent', server: true };
    t.check('waiting-on-user'); t.sync();
    const id = waitCardId(CK);
    const open = t.card()!.card.mirror!;
    const { waitKind: _w, ...openNoKind } = open;
    const cleared = { ...openNoKind, cleared: true, waitRef: 'ref-of-the-clear', waitSince: '2026-11-18T03:00:00.000Z' };
    const stale = { ...openNoKind, waitRef: 'ref-of-a-lagging-holder', waitKind: 'answer' as const };
    stripKind(t.board); t.svc.rebuild();
    for (const m of order === 'clear-first' ? [cleared, stale] : [stale, cleared]) t.svc.edit(SERVER_P, id, { mirror: m });
    const got = t.card()!.card.mirror!;
    expect(got).toMatchObject({ ref: open.ref, cleared: true, waitKind: 'answer' });
    if (order === 'clear-first') expect(got.waitRef).toBe('ref-of-the-clear');
  });
});

describe('a project whose done list has only judgment items waits for an answer, never a confirm', () => {
  // Design Standards ruling 2026-11-30: with no automatic item there is no evidence the work is done, so the wait may
  // be a real question; a real question must stay an answer wait, not a confirm.
  const J = { id: 'j1', kind: 'judgment' };
  const D = { id: 'd1', kind: 'deterministic' };
  it('judgment only: answer, whatever the recorded items say', () => {
    expect(waitKindOf([J], null)).toBe('answer');
    expect(waitKindOf([J], {})).toBe('answer');
    expect(waitKindOf([J, { id: 'j2', kind: 'judgment' }], { j1: 'pass' })).toBe('answer');
  });
  it('automatic items all passing with a judgment item left: confirm; otherwise answer', () => {
    expect(waitKindOf([J, D], { d1: 'pass' })).toBe('confirm');
    expect(waitKindOf([J, D], { d1: 'fail' })).toBe('answer');
    expect(waitKindOf([J, D], null)).toBe('answer');
    expect(waitKindOf([D], { d1: 'pass' })).toBe('answer');
    expect(waitKindOf([], null)).toBe('answer');
  });
});

describe('Chief of Staff wait cards — a Project Momentum wait facet never clears a card (s12 §1)', () => {
  it('a moving check that carries a facet leaves the card open; a plain moving check closes it', () => {
    const t = rig();
    t.check('waiting-on-user');
    expect(t.sync().opened).toEqual([waitCardId(CK)]);
    t.advance(60_000);
    t.add(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(t.now()).toISOString(), note: 'all steps waiting', doneItems: { p1: 'fail' }, waitFacet: 'all-held' }));
    expect(t.sync().closed).toEqual([]);
    expect(t.card()!.card.done).toBeFalsy();
    t.check('moving', 'PR 1 opened');
    expect(t.sync().closed).toEqual([waitCardId(CK)]);
  });
  it('the wait identity carries across a facet check (the owner wait is still owed)', () => {
    const t = rig();
    t.check('waiting-on-user', 'Please approve.');
    const before = resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: 'd1', action: 'approve' });
    t.advance(60_000);
    t.add(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(t.now()).toISOString(), note: 'all steps waiting', waitFacet: 'all-held' }));
    t.check('waiting-on-user', 'Please approve.');
    expect(resolveOwnerNeedsWaitIdentity(t.cos, CK, { revision: 'd1', action: 'approve' })?.episode).toBe(before?.episode);
  });
});

describe('Chief of Staff wait cards — S12b admission: a legacy answer card closes once when Momentum owns the wait (s12 §2b)', () => {
  it('feature off (no Momentum owner wait): the legacy card opens and stays as before', () => {
    const t = rig({ momentumOwnerWait: () => false });
    t.check('waiting-on-user');
    expect(t.sync().opened).toEqual([waitCardId(CK)]);
    t.check('waiting-on-user');
    expect(t.sync().closed).toEqual([]);
  });
  it('a legacy answer card already open when Momentum takes the owner wait is closed on the next record, once', () => {
    let owned = false;
    const t = rig({ momentumOwnerWait: () => owned });
    t.check('waiting-on-user');
    expect(t.sync().opened).toEqual([waitCardId(CK)]);
    owned = true; t.advance(60_000);
    t.add(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(t.now()).toISOString(), note: 'waiting on you', doneItems: { p1: 'fail' }, waitFacet: 'owner' }));
    expect(t.sync().closed).toEqual([waitCardId(CK)]);
    const ev = t.card()!.card.evidence.find((e) => e.itemId === WAIT_CARD_ITEM);
    expect(ev?.text).toMatch(/Project Momentum now tracks this wait/);
    t.advance(60_000);
    t.add(buildCheckEvent({ conversationKey: CK, verdict: 'moving', evidenceHash: 'x'.repeat(64), evidenceIds: [], progressSeen: false, machine: 'm_a', at: new Date(t.now()).toISOString(), note: 'waiting on you', doneItems: { p1: 'fail' }, waitFacet: 'owner' }));
    expect(t.sync().closed).toEqual([]); // once
    expect(t.sync().opened).toEqual([]);
  });
  it('a throwing Momentum read leaves the legacy card as it was', () => {
    const t = rig({ momentumOwnerWait: () => { throw new Error('union'); } });
    t.check('waiting-on-user');
    expect(t.sync().opened).toEqual([waitCardId(CK)]);
  });
});

describe('Momentum owner cards on the real Work Board (s12 §2b)', () => {
  const BOARD_ID = 'wc_0123456789abcdef';
  it('opens an owner-carried card whose need is the one instruction line (inert, scrubbed), asks the Done question, and reads the Done tap', () => {
    const t = rig();
    const ops = momentumCardOps(() => t.svc, (x) => x.replace(/sk-[A-Za-z0-9]+/g, '[REDACTED]'));
    const r = ops.open({ boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'Windows app', instruction: 'Plug the Windows PC in and press the power button ![x](http://evil) sk-abc123' });
    expect(r).toEqual({ ok: true });
    const v = t.svc.view(BOARD_ID)!;
    expect(v.card.need).not.toMatch(/sk-abc123/);
    expect(v.card.need).not.toContain('](');
    expect(v.card.need).not.toMatch(/dashboard/i);
    expect(v.card.title).toBe('Windows app needs one step from you');
    expect(v.card.openQuestion?.text).toMatch(/Tap Done/);
    expect(ops.isOpen(BOARD_ID)).toBe(true);
    expect(ops.doneTaps(BOARD_ID)).toEqual([]);
    expect(t.svc.tap(OWNER, BOARD_ID, { action: 'answer', questionId: v.card.openQuestion!.id, answer: 'Done' }).ok).toBe(true);
    expect(ops.doneTaps(BOARD_ID)).toHaveLength(1);
    // An unresolved look: the card stays open and asks again.
    expect(ops.notDoneYet(BOARD_ID)).toEqual({ ok: true });
    expect(t.svc.view(BOARD_ID)!.card.openQuestion?.text).toMatch(/does not read as done yet/);
  });
  it('reuses a partially created card on retry and leaves an answered question alone', () => {
    const t = rig();
    const ops = momentumCardOps(() => t.svc);
    const waiting = vi.spyOn(t.svc, 'setWaitingOn').mockImplementationOnce(() => { throw new Error('interrupted question write'); });
    const input = { boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'P', instruction: 'Sign the paper form' };
    expect(() => ops.open(input)).toThrow('interrupted question write');
    expect(t.svc.view(BOARD_ID)?.card.created).toBeTruthy();
    expect(ops.open(input)).toEqual({ ok: true });
    const questionId = t.svc.view(BOARD_ID)?.card.openQuestion?.id;
    expect(questionId).toBeTruthy();
    expect(t.svc.tap(OWNER, BOARD_ID, { action: 'answer', questionId: questionId!, answer: 'Done' }).ok).toBe(true);
    expect(ops.open(input)).toEqual({ ok: true });
    expect(waiting).toHaveBeenCalledTimes(2);
  });

  it('closes on the agent\'s own evidence, idempotently per tag', () => {
    const t = rig();
    const ops = momentumCardOps(() => t.svc);
    expect(ops.open({ boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'P', instruction: 'Sign the paper form' }).ok).toBe(true);
    expect(ops.close(BOARD_ID, 'The step reads as done.', 'tag-1')).toEqual({ ok: true });
    expect(ops.isOpen(BOARD_ID)).toBe(false);
    expect(ops.close(BOARD_ID, 'The step reads as done.', 'tag-1')).toEqual({ ok: true });
    expect(t.svc.view(BOARD_ID)!.card.evidence.filter((e) => e.itemId === MOMENTUM_CARD_ITEM)).toHaveLength(1);
  });
  it('no board: refused, never thrown', () => {
    const ops = momentumCardOps(() => null);
    expect(ops.open({ boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'P', instruction: 'x' })).toEqual({ ok: false, error: 'board-unavailable' });
    expect(ops.doneTaps(BOARD_ID)).toEqual([]);
    expect(ops.isOpen(BOARD_ID)).toBe(false);
  });
  it('the card text never carries a dashboard hand-off or the objective', () => {
    const c = composeMomentumOwnerCard('Proj', 'Tap approve on your phone');
    for (const v of [c.title, c.need, c.recommendation, c.whyYou]) expect(v).not.toMatch(/dashboard/i);
    expect(c.need).toBe('Tap approve on your phone');
  });
});

describe('Momentum owner cards when Project Momentum is switched off (s12 Rollback, S3)', () => {
  const BOARD_ID = 'wc_00000000000000aa';
  it('the sync closes every open Momentum card once, with the feature-off text, even when the Chief of Staff cards are off', () => {
    let off = false;
    const t = rig({ enabled: false, momentumOff: () => off });
    const ops = momentumCardOps(() => t.svc);
    expect(ops.open({ boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'P', instruction: 'Sign the paper form' }).ok).toBe(true);
    expect(t.sync().closed).toEqual([]); // Momentum on: untouched
    off = true;
    expect(t.sync().closed).toEqual([BOARD_ID]);
    expect(ops.isOpen(BOARD_ID)).toBe(false);
    expect(ops.closedHow(BOARD_ID)).toBe('feature-off');
    expect(t.svc.view(BOARD_ID)!.card.evidence.find((e) => e.itemId === MOMENTUM_CARD_ITEM)?.text).toBe(MOMENTUM_FEATURE_OFF_TEXT);
    expect(t.sync().closed).toEqual([]); // once
  });
  it('a card a person archived is left as it is; with no Momentum card on the board the sweep writes nothing', () => {
    const t = rig({ momentumOff: () => true });
    const before = t.board.length;
    t.sync();
    expect(t.board.length).toBe(before);
    const ops = momentumCardOps(() => t.svc);
    expect(ops.open({ boardCardId: BOARD_ID, conversationKey: CK, projectTitle: 'P', instruction: 'Sign the paper form' }).ok).toBe(true);
    expect(t.svc.tap(OWNER, BOARD_ID, { action: 'archive' }).ok).toBe(true);
    expect(t.sync().closed).toEqual([]);
    expect(ops.closedHow(BOARD_ID)).toBe('person');
  });
});

describe('the feature-off sweep remembers one clean sweep', () => {
  it('with no Momentum card the board is scanned once, not on every sync; Momentum back on resets it', () => {
    let off = true;
    const t = rig({ momentumOff: () => off });
    const orig = t.svc.entries.bind(t.svc);
    let scans = 0;
    (t.svc as unknown as { entries: () => unknown }).entries = () => { scans++; return orig(); };
    t.sync(); t.sync(); t.sync();
    expect(scans).toBe(1);
    off = false; t.sync();
    off = true; t.sync();
    expect(scans).toBe(2);
  });
});

describe('merged pull requests alone never make a project look done', () => {
  const app: WaitCardProject = { conversationKey: CK, title: 'Instar App', goal: 'App and dashboard improve together.', doneDefinition: [
    { id: 'pr', kind: 'deterministic', text: 'The notification fixes are merged.' }, { id: 'j', kind: 'judgment', text: 'The app and dashboard feel finished for now.' }] };
  const card = (q: WaitCardProject) => composeWaitCard(q, waitKindOf(q.doneDefinition, { pr: 'pass' }, null), { pr: 'pass' }, null, '2026-11-16T16:36:54Z', 'r');
  it('the card asks the item that is still open and names a place to act that exists', () => {
    const c = card(app);
    expect([c.title, c.brief.ask]).toEqual(['Instar App needs your decision', 'Last open point of Instar App: “The app and dashboard feel finished for now”. Is that true?']);
    expect(c.recommendation).toBe('If every item is done, write "Close it" in the project\'s conversation. That closes the project. Otherwise, say there what is missing.');
    // The words it names are the owner's plain order to close, in that conversation.
    expect(clearOwnerMessage(/"(.+)"/.exec(c.recommendation)![1], [app.title])).toBe('close');
    expect(JSON.stringify(c)).not.toMatch(/looks done|Confirm this project is done|Confirm done/);
  });
  it('an item about the owner is asked of the owner; a plain fact, or a statement of someone else, is quoted', () => {
    const ask = (text: string, name: string | null = 'Ada') => cardAsk([{ text }], name);
    expect(ask('Ada finds the weekly report useful.')).toBe('Do you find the weekly report useful?');
    expect(ask('Ada confirms that the grouping works as she wants.')).toBe('Is this true? “The grouping works as you want.”');
    expect(ask('Ada confirms that the users get what they want.')).toBe('Is this true? “The users get what they want.”');
    expect(ask('Ada likes the way users get what they want.')).toBe('Do you like the way users get what they want?');
    expect(ask('The owner likes the new layout')).toBe('Do you like the new layout?');
    expect(ask('No machine shows leftover sessions for a week.')).toBe('Is this true? “No machine shows leftover sessions for a week.”');
    expect(ask('The user finds sign-up easy.')).toBe('Is this true? “The user finds sign-up easy.”');
    expect(ask('Bob confirms the tests pass.')).toBe('Is this true? “Bob confirms the tests pass.”');
    expect(ask('Ada finds the weekly report useful.', null)).toBe('Is this true? “Ada finds the weekly report useful.”');
    expect(ask('A.a finds it useful.', 'A.a')).toBe('Do you find it useful?'); expect(ask('Aba finds it useful.', 'A.a')).toMatch(/^Is this true/);
    expect(cardAsk([{ text: `Ada finds ${'x'.repeat(900)}` }, { text: 'y' }], 'Ada').length).toBeLessThanOrEqual(300);
  });
  it('a title over its limit does not bring the claim back', () => {
    expect(card({ ...app, title: 'x'.repeat(400) }).title).toBe('A project needs your decision');
  });
});

describe('a project whose items agents measure (cos-measured-done-items §2.5)', () => {
  const p: WaitCardProject = { conversationKey: CK, title: 'Quiet Machines', goal: 'Tidy machines', doneDefinition: [
    { id: 'pr', kind: 'deterministic', text: 'PR merged' }, { id: 'a', kind: 'judgment', text: 'I like the layout.' }, { id: 'b', kind: 'judgment', text: 'Seven clean days' }, { id: 'c', kind: 'judgment', text: 'The name is right' }] };
  const pass = { pr: 'pass' as const };
  const card = (measured: WaitCardProject['measured']) => { const q = { ...p, measured }; const kind = waitKindOf(q.doneDefinition, pass, measured); return { kind, ...composeWaitCard(q, kind, pass, null, '2026-12-20T00:00:00Z', 'r') }; };
  it('an item left to decide makes it a decision that is never called done, and names only the owner\'s items', () => {
    const c = card({ decide: ['a', 'c'], measuring: ['b'], met: {} });
    expect([c.kind, c.title, c.brief.ask]).toEqual(['answer', 'Quiet Machines needs your decision', 'Is this true? “I like the layout.” (and 1 more)']);
    expect(c.need).toContain('- Seven clean days (being measured by agents)');
    expect(c.brief.checks!.map((x) => x.status)).toEqual(['passes', 'needs-you', 'unknown', 'needs-you']);
    expect(JSON.stringify(c)).not.toMatch(/looks done|every automatic check/i);
    // Agents still measure an item, so the card does not offer to close the project.
    expect(c.recommendation).toBe('In the project\'s conversation, say which items marked as needing your judgment are done and what is missing. Your reply leaves the project open.');
  });
  it('with nothing left to decide or measure it asks for the OK and shows the evidence', () => {
    const c = card({ decide: [], measuring: [], met: { b: 'Days 1 to 7 <b>clean</b>' } });
    expect([c.kind, c.title]).toEqual(['confirm', 'Quiet Machines looks done and needs your OK']);
    expect(c.recommendation).toBe('If every item is done, write "Close it" in the project\'s conversation. That closes the project. Otherwise, say there what is missing.');
    expect(c.need).toContain('- Seven clean days (measured by agents: Days 1 to 7');
    expect(c.need).not.toContain('<b>');
    expect(c.brief.checks!.map((x) => x.status)).toEqual(['passes', 'needs-you', 'passes', 'needs-you']);
  });
  it('a long item keeps the ask within its limit; nothing moved leaves every text as it was', () => {
    const long = decideAsk([{ text: 'x'.repeat(900) }, { text: 'y' }]);
    expect(long.length).toBeLessThanOrEqual(300); expect(long.endsWith('… (and 1 more).')).toBe(true);
    const asked = cardAsk([{ text: 'x'.repeat(900) }, { text: 'y' }]);
    expect(asked.length).toBeLessThanOrEqual(300); expect(asked.endsWith('….” (and 1 more)')).toBe(true);
    const { kind: k1, ...before } = card(undefined); const { kind: k2, ...none } = card(null);
    expect([k1, k2]).toEqual(['confirm', 'confirm']); expect(none).toEqual(before);
    expect(before).toEqual(composeWaitCard(p, 'confirm', pass, null, '2026-12-20T00:00:00Z', 'r'));
  });
});
