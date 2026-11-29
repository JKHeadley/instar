import { describe, it, expect } from 'vitest';
import { enrolledKeys, coverage, planWakeRequest, latestHeartbeatAt, wakeKeyMarker, readWakeKey } from '../../src/core/MomentumStopgapBridge.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const T0 = 1_800_000_000_000;
const MIN = 60_000;
let t = 0;
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', conversationKey = KEY, physical = T0 - 10 * MIN + ++t): MomentumUnionEntry => ({ origin: 'm1', data: { recordType, writerRole, conversationKey, body, recordKey: `${recordType}:${t}`, hlc: { physical, logical: 0, node: 'm1' }, op: 'put' } });
const node = () => rec('milestone-node', { conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] });
const fresh = (body: Record<string, unknown>) => rec('momentum-freshness', { conversationKey: KEY, at: T0, lastTurnEndAt: T0 - 5 * MIN, verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: T0 - 2 * MIN, ...body }, 'server');
const ctx = { now: T0, intervalMs: 3 * MIN, turnState: 'idle' as const };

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

  it('wake key marker round-trips', () => {
    expect(readWakeKey(`hello ${wakeKeyMarker(`${KEY}@5`)} there`)).toBe(`${KEY}@5`);
    expect(readWakeKey('nothing')).toBeNull();
  });
});
