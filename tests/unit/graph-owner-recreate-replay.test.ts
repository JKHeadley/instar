import { describe, it, expect } from 'vitest';
import { replayGroups, logicalStepId, stepChange, type ReplayPorts, type StepOutcome, type ConversationRef, type PlacementHead } from '../../src/core/GraphOwnerRecreateReplay.js';
import type { RecreateEntry } from '../../src/core/GraphOwnerRecreatePlan.js';

const CHAT = '-1003742343280', PLAN = 'p'.repeat(64);
const entry = (n: number, topicId = 100 + n): RecreateEntry => ({ oldGroupId: `g${n}`, title: `Group ${n}`, conversation: { platform: 'telegram', chatId: CHAT, topicId, name: `Topic ${topicId}` } });
const key = (c: ConversationRef) => `${c.chatId}:${c.topicId}`;

/** A fake graph that behaves like the real one for these four steps. */
function fakeGraph(over: { unobserved?: Set<number>; preplaced?: Set<number>; refuse?: Record<string, string>; pendingForever?: Set<string>; moveAfterPlace?: Set<number> } = {}) {
  let clock = 0, inFlight = 0, maxSeen = 0, effortSeq = 0, eventSeq = 0;
  const heads = new Map<string, PlacementHead[]>(), submitted: Array<{ id: string; change: Record<string, unknown> }> = [];
  for (const t of over.preplaced ?? []) heads.set(`${CHAT}:${t}`, [{ eventId: `other-${t}`, byThisRun: false }]);
  const ports: ReplayPorts = {
    now: () => clock,
    sleep: async (ms) => { clock += ms; },
    observed: async (c) => !(over.unobserved ?? new Set()).has(c.topicId),
    placementHeads: async (c) => heads.get(key(c)) ?? [],
    poll: async () => ({ state: 'pending' }),
    async submit(id, change) {
      inFlight++; maxSeen = Math.max(maxSeen, inFlight); await Promise.resolve(); inFlight--;
      submitted.push({ id, change });
      if (over.pendingForever?.has(id)) return { state: 'pending' } as StepOutcome;
      if (over.refuse?.[id]) return { state: 'refused', code: over.refuse[id] } as StepOutcome;
      if (change.kind === 'create-effort') return { state: 'committed', createdEffortId: `effort-${++effortSeq}` };
      if (change.kind === 'set-primary-placement') {
        const c = change.subject as ConversationRef, ev = `place-${++eventSeq}`;
        heads.set(key(c), [{ eventId: ev, byThisRun: true }, ...((over.moveAfterPlace ?? new Set()).has(c.topicId) ? [{ eventId: 'owner-move', byThisRun: false }] : [])]);
        return { state: 'committed', placementEventId: ev };
      }
      return { state: 'committed' };
    },
  };
  return { ports, submitted, maxInFlight: () => maxSeen };
}

const base = (entries: RecreateEntry[], over: Partial<Parameters<typeof replayGroups>[0]> = {}) => ({
  planHash: PLAN, entries, lifetimeEndsAt: 24 * 3600_000, startMarginMs: 2 * 3600_000, noProgressMs: 30 * 60_000, maxInFlight: 4, ...over,
});

describe('graph-owner-groups-recreate replay engine', () => {
  it('re-creates each group in order: create, title, place, main, with logical step ids', async () => {
    const g = fakeGraph();
    const out = await replayGroups(base([entry(1)]), g.ports);
    expect(out).toEqual([{ oldGroupId: 'g1', state: 'recreated', effortId: 'effort-1' }]);
    expect(g.submitted.map(s => s.change.kind)).toEqual(['create-effort', 'set-effort-title', 'set-primary-placement', 'set-front-door']);
    expect(g.submitted.map(s => s.id)).toEqual(['create', 'title', 'place', 'main'].map(st => logicalStepId(PLAN, 'g1', st as never)));
    expect(g.submitted[3].change).toMatchObject({ effort: { kind: 'effort', id: 'effort-1' }, observedPlacementEventIds: ['place-1'] });
  });

  it('never runs more than maxInFlight groups at once', async () => {
    const g = fakeGraph();
    await replayGroups(base(Array.from({ length: 10 }, (_, i) => entry(i)), { maxInFlight: 3 }), g.ports);
    expect(g.maxInFlight()).toBeLessThanOrEqual(3);
  });

  it('a conversation already placed by someone else is skipped before anything is created (final)', async () => {
    const g = fakeGraph({ preplaced: new Set([101]) });
    expect(await replayGroups(base([entry(1)]), g.ports)).toEqual([{ oldGroupId: 'g1', state: 'skipped', reason: 'placement-by-other', transient: false, lastCommittedStep: null, effortId: null }]);
    expect(g.submitted).toHaveLength(0);
  });

  it('a newer owner move between the placement commit and the main step: partly made, reported with its last step', async () => {
    const g = fakeGraph({ moveAfterPlace: new Set([101]) });
    expect(await replayGroups(base([entry(1)]), g.ports)).toEqual([{ oldGroupId: 'g1', state: 'skipped', reason: 'placement-changed', transient: false, lastCommittedStep: 'title', effortId: 'effort-1' }]);
    expect(g.submitted.map(s => s.change.kind)).not.toContain('set-front-door');
  });

  it('an unobserved conversation is skipped as transient after the no-progress window, nothing created', async () => {
    const g = fakeGraph({ unobserved: new Set([101]) });
    expect(await replayGroups(base([entry(1)]), g.ports)).toMatchObject([{ state: 'skipped', reason: 'conversation-not-observed', transient: true, lastCommittedStep: null }]);
    expect(g.submitted).toHaveLength(0);
  });

  it('the start margin: no create once less than the margin remains', async () => {
    const g = fakeGraph();
    expect(await replayGroups(base([entry(1)], { lifetimeEndsAt: 3600_000 }), g.ports)).toMatchObject([{ state: 'skipped', reason: 'start-margin', transient: true }]);
    expect(g.submitted).toHaveLength(0);
  });

  it('a commit that stays pending gives up after the no-progress window (transient), reporting the last committed step', async () => {
    const g = fakeGraph({ pendingForever: new Set([logicalStepId(PLAN, 'g1', 'title')]) });
    expect(await replayGroups(base([entry(1)]), g.ports)).toMatchObject([{ state: 'skipped', reason: 'commit-pending', transient: true, lastCommittedStep: 'create', effortId: 'effort-1' }]);
  });

  it('a graph that cannot answer is waited for, never read as unplaced; still unanswered: transient graph-not-ready, nothing created', async () => {
    const g = fakeGraph();
    let answers = 0;
    const flaky = { ...g.ports, placementHeads: async (c: ConversationRef) => (++answers < 3 ? null : g.ports.placementHeads(c)) };
    expect(await replayGroups(base([entry(1)]), flaky)).toEqual([{ oldGroupId: 'g1', state: 'recreated', effortId: 'effort-1' }]);
    const g2 = fakeGraph();
    const never = { ...g2.ports, placementHeads: async () => null };
    expect(await replayGroups(base([entry(1)]), never)).toMatchObject([{ state: 'skipped', reason: 'graph-not-ready', transient: true, lastCommittedStep: null }]);
    expect(g2.submitted).toHaveLength(0);
  });

  it('every refusal is final, including an unknown code (never retried)', async () => {
    const g = fakeGraph({ refuse: { [logicalStepId(PLAN, 'g1', 'create')]: 'owner-revoked' } });
    expect(await replayGroups(base([entry(1)]), g.ports)).toMatchObject([{ state: 'skipped', reason: 'owner-revoked', transient: false }]);
  });

  it('a resume or continuation skips steps already committed, keeping the same ids', async () => {
    const g = fakeGraph();
    const prior = { [logicalStepId(PLAN, 'g1', 'create')]: { createdEffortId: 'effort-old' }, [logicalStepId(PLAN, 'g1', 'title')]: {} };
    expect(await replayGroups(base([entry(1)], { priorCommitted: prior }), g.ports)).toEqual([{ oldGroupId: 'g1', state: 'recreated', effortId: 'effort-old' }]);
    expect(g.submitted.map(s => s.change.kind)).toEqual(['set-primary-placement', 'set-front-door']);
    expect(g.submitted[0].change).toMatchObject({ parent: { kind: 'effort', id: 'effort-old' } });
  });

  it('builds only the four exact change shapes, and refuses out-of-order steps', () => {
    expect(stepChange('create', entry(1), {})).toEqual({ kind: 'create-effort', projectScope: [] });
    expect(() => stepChange('title', entry(1), {})).toThrow('recreate-step-out-of-order');
    expect(() => stepChange('main', entry(1), { effortId: 'e' })).toThrow('recreate-step-out-of-order');
  });
});
