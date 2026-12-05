import { describe, it, expect } from 'vitest';
import { assessTurn, episodeKey, sameEpisode, nextEpisode, wakeIntentId, mintWake, checkBack, acceptWake, type TurnEnd } from '../../src/core/MomentumStall.js';

const KEY = 'telegram:150870';
const T = Date.parse('2026-11-29T03:00:00Z');
const MIN = 60_000;
const turn = (at = T): TurnEnd => ({ conversationKey: KEY, tmuxSession: 's', at, framework: 'claude-code' });

describe('assessTurn', () => {
  it('progress needs a linked output newer than the previous turn end', () => {
    expect(assessTurn([{ nodeId: 'a', runnable: true, coveredByWait: false, linkedOutputsAt: [T - MIN] }], T - 2 * MIN, [])).toMatchObject({ verdict: 'progress', stalledNodes: [], scheduleNext: true });
    expect(assessTurn([{ nodeId: 'a', runnable: true, coveredByWait: false, linkedOutputsAt: [T - 3 * MIN] }], T - 2 * MIN, [])).toMatchObject({ verdict: 'stalled', stalledNodes: ['a'] });
  });
  it('unlinked activity is drifting, never progress', () => {
    expect(assessTurn([{ nodeId: 'a', runnable: true, coveredByWait: false, linkedOutputsAt: [] }], T - 2 * MIN, [T - MIN]).verdict).toBe('drifting');
  });
  it('a covered or non-runnable node is not a stall; nothing open is idle with no next assessment', () => {
    expect(assessTurn([{ nodeId: 'a', runnable: true, coveredByWait: true, linkedOutputsAt: [] }], T, [])).toEqual({ verdict: 'idle', stalledNodes: [], scheduleNext: false });
    expect(assessTurn([{ nodeId: 'a', runnable: false, coveredByWait: false, linkedOutputsAt: [] }], T, []).verdict).toBe('idle');
  });
  it('unreadable progress sources are couldn’t-check, never stalled, and still schedule a next look', () => {
    expect(assessTurn(null, T, [])).toEqual({ verdict: 'couldnt-check', stalledNodes: [], scheduleNext: true });
  });
});

describe('stop episodes', () => {
  it('the episode key is shared by the server and the stopgap within one interval', () => {
    const k = episodeKey(KEY, T);
    expect(sameEpisode(k, episodeKey(KEY, T + 2 * MIN), 3 * MIN)).toBe(true);
    expect(sameEpisode(k, episodeKey(KEY, T + 10 * MIN), 3 * MIN)).toBe(false);
    expect(sameEpisode(k, episodeKey('telegram:1', T), 3 * MIN)).toBe(false);
  });
  it('a stalled turn opens an episode, the next extends it, progress closes it', () => {
    const a = { verdict: 'stalled' as const, stalledNodes: ['a'], scheduleNext: true };
    const e1 = nextEpisode(null, turn(), a)!;
    expect(e1).toMatchObject({ turnEnds: 1, idleStartMs: T, closedAtMs: null });
    const e2 = nextEpisode(e1, turn(T + MIN), { ...a, stalledNodes: ['b'] })!;
    expect(e2).toMatchObject({ turnEnds: 2, episodeKey: e1.episodeKey, stalledNodes: ['a', 'b'] });
    const closed = nextEpisode(e2, turn(T + 2 * MIN), { verdict: 'progress', stalledNodes: [], scheduleNext: true })!;
    expect(closed.closedAtMs).toBe(T + 2 * MIN);
    expect(nextEpisode(null, turn(), { verdict: 'progress', stalledNodes: [], scheduleNext: true })).toBeNull();
  });
});

describe('wakes', () => {
  it('a wake id is stable per episode and attempt', () => {
    expect(wakeIntentId('e', 1)).toBe(wakeIntentId('e', 1));
    expect(wakeIntentId('e', 1)).not.toBe(wakeIntentId('e', 2));
  });
  it('the check-back is due one interval after the wake: no turn means lost', () => {
    const ep = nextEpisode(null, turn(), { verdict: 'stalled', stalledNodes: ['a'], scheduleNext: true })!;
    const w = { ...mintWake(ep, 1, T, 3 * MIN), state: 'sent' as const };
    expect(checkBack(w, T + MIN, false).due).toBe(false);
    expect(checkBack(w, T + 3 * MIN, false)).toEqual({ due: true, next: 'lost' });
    expect(checkBack(w, T + 3 * MIN, true)).toEqual({ due: true, next: 'turn-started' });
  });
  it('the receiver accepts one wake per episode, and only for a paused-free, idle, runnable project', () => {
    const base = { wakeId: 'w1', episodeKey: 'e1', seenWakeIds: new Set<string>(), seenEpisodes: new Set<string>(), runnable: true, ownerPaused: false, turnRunning: false };
    expect(acceptWake(base)).toEqual({ accept: true, why: 'ok' });
    expect(acceptWake({ ...base, seenWakeIds: new Set(['w1']) }).why).toBe('duplicate-wake');
    expect(acceptWake({ ...base, seenEpisodes: new Set(['e1']) }).why).toBe('episode-already-woken');
    expect(acceptWake({ ...base, ownerPaused: true }).why).toBe('owner-paused');
    expect(acceptWake({ ...base, runnable: false }).why).toBe('nothing-runnable');
    expect(acceptWake({ ...base, turnRunning: true }).why).toBe('turn-running');
  });

  it('couldn’t-check leaves an episode unchanged; a retried event is not counted twice', () => {
    const turn = { conversationKey: 'k', tmuxSession: 's', at: 5, framework: 'claude-code', eventId: 'e1' };
    const ep = nextEpisode(null, turn, { verdict: 'stalled', stalledNodes: ['n'], scheduleNext: true })!;
    expect(nextEpisode(ep, { ...turn, at: 6, eventId: 'e2' }, { verdict: 'couldnt-check', stalledNodes: [], scheduleNext: true })).toBeNull();
    expect(nextEpisode(ep, turn, { verdict: 'stalled', stalledNodes: ['n'], scheduleNext: true })).toBeNull();
    expect(nextEpisode(ep, { ...turn, eventId: 'e2' }, { verdict: 'stalled', stalledNodes: ['n'], scheduleNext: true })!.turnEnds).toBe(2);
  });
});
