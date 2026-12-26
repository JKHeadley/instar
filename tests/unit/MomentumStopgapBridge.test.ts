import { describe, it, expect } from 'vitest';
import { enrolledKeys, coverage, overdueRunnable, planWakeRequest, latestHeartbeatAt, wakeKeyMarker, readWakeKey } from '../../src/core/MomentumStopgapBridge.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const T0 = 1_800_000_000_000;
const MIN = 60_000;
let t = 0;
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', conversationKey = KEY, physical = T0 - 10 * MIN + ++t): MomentumUnionEntry => ({ origin: 'm1', data: { recordType, writerRole, conversationKey, body, recordKey: `${recordType}:${t}`, hlc: { physical, logical: 0, node: 'm1' }, op: 'put' } });
const node = () => rec('milestone-node', { conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] });
const fresh = (body: Record<string, unknown>) => rec('momentum-freshness', { conversationKey: KEY, at: T0, lastTurnEndAt: T0 - 5 * MIN, verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: T0 - 2 * MIN, ...body }, 'server');
const ctx = { now: T0, intervalMs: 3 * MIN, turnState: 'idle' as const, startedAt: T0 - 120 * MIN };

describe('MomentumStopgapBridge', () => {
  it('enrolled = projects with a tree; agent-wide keys never count', () => {
    expect(enrolledKeys([node(), rec('momentum-state', { kind: 'heartbeat' }, 'server', 'momentum:agent')], T0)).toEqual([KEY]);
    expect(enrolledKeys([], T0)).toEqual([]);
  });

  it('coverage reports heartbeat age and overdue assessments in server milliseconds', () => {
    const c = coverage([node(), fresh({}), rec('momentum-state', { kind: 'heartbeat' }, 'server', 'momentum:agent', T0 - 4 * MIN)], T0);
    expect(c.heartbeatAgeMs).toBe(4 * MIN);
    expect(c.heartbeatPassComplete).toBe(false);
    expect(c.projects).toEqual([{ key: KEY, nextAssessmentAt: T0 - 2 * MIN, overdueMs: 2 * MIN }]);
    expect(latestHeartbeatAt([])).toBeNull();
  });

  it('a request near the open episode uses it; already-woken matches it too', () => {
    const ep = rec('stop-record', { conversationKey: KEY, episodeKey: `${KEY}@1`, idleStartMs: T0 - 10 * MIN, turnEnds: 1, lastTurnEndMs: T0 - 10 * MIN, stalledNodes: ['n1'], closedAtMs: null }, 'server');
    expect(planWakeRequest([node(), ep], KEY, { idleStartMs: T0 - 9 * MIN }, ctx).action).toBe('use-episode');
    expect(planWakeRequest([node(), ep], KEY, { idleStartMs: T0 - 9 * MIN, alreadyWoken: true }, ctx).action).toBe('already-woken');
  });

  it('an episode extended by later stalled turns still matches a later stopgap start (no second episode)', () => {
    const ep = rec('stop-record', { conversationKey: KEY, episodeKey: `${KEY}@1`, idleStartMs: T0 - 40 * MIN, turnEnds: 3, lastTurnEndMs: T0 - 20 * MIN, stalledNodes: ['n1'], closedAtMs: null }, 'server');
    expect(planWakeRequest([node(), fresh({}), ep], KEY, { idleStartMs: T0 - 20 * MIN }, ctx)).toMatchObject({ action: 'use-episode', episode: { episodeKey: `${KEY}@1` } });
    expect(planWakeRequest([node(), fresh({}), ep], KEY, { idleStartMs: T0 - 20 * MIN }, { ...ctx, turnState: 'unknown' as const }).action).toBe('use-episode');
  });

  it('with no open episode, one opens only when the stall rule holds', () => {
    expect(planWakeRequest([node(), fresh({})], KEY, { idleStartMs: T0 - 20 * MIN }, ctx)).toMatchObject({ action: 'open-episode', episode: { stalledNodes: ['n1'] } });
    expect(planWakeRequest([node(), fresh({ verdict: 'moving' })], KEY, { idleStartMs: T0 - 20 * MIN }, ctx)).toEqual({ action: 'refused', reason: 'not-stalled' });
    expect(planWakeRequest([node()], KEY, { idleStartMs: T0 - 20 * MIN }, ctx)).toEqual({ action: 'refused', reason: 'not-stalled' });
    expect(planWakeRequest([node(), fresh({})], KEY, { idleStartMs: T0 - 20 * MIN }, { ...ctx, turnState: 'running' as const })).toEqual({ action: 'refused', reason: 'turn-running' });
    expect(planWakeRequest([node(), fresh({})], KEY, { idleStartMs: T0 - 20 * MIN }, { ...ctx, turnState: 'unknown' as const })).toEqual({ action: 'refused', reason: 'turn-state-unknown' });
    expect(planWakeRequest([node(), fresh({ verdict: 'drifting' })], KEY, { idleStartMs: T0 - 20 * MIN }, ctx).action).toBe('open-episode');
    expect(planWakeRequest([fresh({})], KEY, { idleStartMs: T0 - 20 * MIN }, ctx)).toEqual({ action: 'refused', reason: 'not-enrolled' });
    expect(planWakeRequest([node()], KEY, { idleStartMs: 'x' }, ctx)).toEqual({ action: 'refused', reason: 'bad-request' });
  });

  it('a fresh idle look counts only past four intervals overdue: exactly twelve minutes is not yet, one millisecond more is', () => {
    const ask = (overdueMs: number, extra: MomentumUnionEntry[] = [], req: Record<string, unknown> = { staleIdle: true }) =>
      planWakeRequest([node(), fresh({ verdict: 'progress', stalledNodes: [], nextAssessmentAt: T0 - overdueMs }), ...extra], KEY, { idleStartMs: T0 - 20 * MIN, ...req }, ctx);
    expect(ask(12 * MIN)).toEqual({ action: 'refused', reason: 'not-stalled' });
    expect(ask(12 * MIN + 1)).toMatchObject({ action: 'deliver', isOpen: false, attempt: 1, episode: { stalledNodes: ['n1'], idleStartMs: T0 - 20 * MIN } });
    expect(ask(12 * MIN + 1, [], {})).toEqual({ action: 'refused', reason: 'not-stalled' });
    expect(ask(12 * MIN + 1, [], { staleIdle: true, alreadyWoken: true })).toEqual({ action: 'refused', reason: 'not-stalled' });
    expect(ask(12 * MIN + 1, [], { staleIdle: 'yes' })).toEqual({ action: 'refused', reason: 'not-stalled' });
  });

  it('an attempt that never went out is made again; one with an unknown outcome counts; both only after their time', () => {
    const at = (state: string, body: Record<string, unknown>) => planWakeRequest([node(), fresh({ verdict: 'progress', stalledNodes: [], nextAssessmentAt: T0 - 20 * MIN }),
      rec('stop-record', { conversationKey: KEY, episodeKey: `${KEY}@1`, idleStartMs: T0 - 40 * MIN, turnEnds: 1, lastTurnEndMs: T0 - 40 * MIN, stalledNodes: ['n1'], closedAtMs: null }, 'server'),
      rec('wake-intent', { conversationKey: KEY, id: 'w', episodeKey: `${KEY}@1`, attempt: 2, mintedAt: T0 - 5 * MIN, checkBackAt: T0 - 1, state, reason: 'stopgap-direct', ...body }, 'server')], KEY, { idleStartMs: T0 - 20 * MIN, staleIdle: true }, ctx);
    expect(at('declined', { refusedAt: 0 })).toMatchObject({ action: 'deliver', attempt: 2, isOpen: true });
    expect(at('declined', { refusedAt: 0, attempt: 6 })).toMatchObject({ action: 'deliver', attempt: 6 });
    expect(at('declined', { refusedAt: T0 - 5 * MIN })).toEqual({ action: 'refused', reason: 'wake-refused' });
    expect(at('minted', {})).toMatchObject({ action: 'deliver', attempt: 3 });
    expect(at('minted', { checkBackAt: T0 + 1 })).toEqual({ action: 'refused', reason: 'already-sent' });
    expect(at('minted', { attempt: 6 })).toEqual({ action: 'refused', reason: 'attempts-spent' });
    expect(at('sent', {})).toMatchObject({ action: 'deliver', attempt: 3 });
    expect(at('sent', { reason: null })).toEqual({ action: 'refused', reason: 'already-sent' });
  });

  it('a wait recorded after the look froze still holds the step: nothing is overdue work', () => {
    const wait = rec('momentum-wait', { conversationKey: KEY, waitId: 'w1', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '7' }], reviewDeadline: new Date(T0 + 600 * MIN).toISOString() });
    const frozen = fresh({ verdict: 'progress', stalledNodes: [], nextAssessmentAt: T0 - 60 * MIN });
    expect(overdueRunnable([node(), frozen], KEY, T0, 3 * MIN, ctx.startedAt)).toEqual(['n1']);
    expect(overdueRunnable([node(), frozen, wait], KEY, T0, 3 * MIN, ctx.startedAt)).toEqual([]);
    expect(planWakeRequest([node(), frozen, wait], KEY, { idleStartMs: T0 - 20 * MIN, staleIdle: true }, ctx)).toEqual({ action: 'refused', reason: 'not-stalled' });
  });

  describe('a missing heartbeat counts beside an overdue look', () => {
    const enrolled = (ago: number, key = KEY) => ({ origin: 'm1', data: { ...node().data, conversationKey: key, body: { ...(node().data.body as Record<string, unknown>), conversationKey: key }, hlc: { physical: T0 - ago * MIN, logical: 0, node: 'm1' } } }) as MomentumUnionEntry;
    const beat = (agoMs: number, passComplete = true) => rec('momentum-state', { kind: 'heartbeat', passComplete }, 'server', 'momentum:agent', T0 - agoMs);
    /** The last look `ago` minutes ago; its next one `next` minutes from now (null: none planned). */
    const look = (ago: number, next: number | null, key = KEY) => { const e = fresh({ verdict: next === null ? 'idle' : 'progress', stalledNodes: [], at: T0 - ago * MIN, nextAssessmentAt: next === null ? null : T0 + next * MIN }); e.data.conversationKey = key; return e; };
    const open = (entries: MomentumUnionEntry[], startedMinAgo = 120, key = KEY) => overdueRunnable(entries, key, T0, 3 * MIN, T0 - startedMinAgo * MIN).length > 0;

    it('exactly thirty minutes is not missing, one millisecond more is, although the next look is still ahead', () => {
      expect(open([enrolled(90), look(31, 29), beat(30 * MIN)])).toBe(false);
      expect(open([enrolled(90), look(31, 29), beat(30 * MIN + 1)])).toBe(true);
    });
    it('a look that is still fresh enough for the ordinary wake wins', () => {
      expect(open([enrolled(90), look(15, 45), beat(40 * MIN)])).toBe(false);
      expect(open([enrolled(90), look(16, 44), beat(40 * MIN)])).toBe(true);
    });
    it('no heartbeat ever: only a project enrolled for longer than thirty minutes', () => {
      expect(open([enrolled(25), look(20, 40)])).toBe(false);
      expect(open([enrolled(31), look(20, 40)])).toBe(true);
    });
    it('a last look that planned no next one stays protected; a project never looked at does not', () => {
      expect(open([enrolled(90), look(60, null), beat(40 * MIN)])).toBe(false);
      expect(open([enrolled(90), beat(40 * MIN)])).toBe(true);
      expect(open([enrolled(10), beat(40 * MIN)])).toBe(false);
    });
    it('after a pause of the server none of five idle projects counts at once; a completed pass or four intervals end that', () => {
      const keys = ['telegram:1', 'telegram:2', 'telegram:3', 'telegram:4', 'telegram:5'];
      const rows = keys.flatMap((k) => [enrolled(300, k), look(45, -40, k)]);
      const count = (extra: MomentumUnionEntry[], startedMinAgo: number) => keys.filter((k) => open([...rows, ...extra], startedMinAgo, k)).length;
      expect(count([beat(43 * MIN)], 1)).toBe(0);
      expect(count([beat(43 * MIN)], 11)).toBe(0);
      expect(count([beat(43 * MIN)], 12)).toBe(5); // the first pass never answered
      expect(count([beat(1 * MIN, false)], 4)).toBe(0); // it ended, but skipped projects it couldn't read
      expect(count([beat(1 * MIN)], 4)).toBe(5); // it completed and looked at none of them
      expect(keys.filter((k) => open([...rows, look(1, 5, k), beat(1 * MIN)], 4, k))).toEqual([]); // it looked
    });
  });

  it('wake key marker round-trips', () => {
    expect(readWakeKey(`hello ${wakeKeyMarker(`${KEY}@5`)} there`)).toBe(`${KEY}@5`);
    expect(readWakeKey('nothing')).toBeNull();
  });
});
