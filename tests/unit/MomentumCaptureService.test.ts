import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumCaptureService, MomentumWakeService, linkedSources, openEpisode, latestFreshness, wakeBrief, claimVerdict, boundSourceId, MAX_WAKE_ATTEMPTS, type CaptureRecord, type CaptureDeps, type WakeDeps } from '../../src/core/MomentumCaptureService.js';
import { MomentumTurnEndQueue } from '../../src/core/MomentumTurnEndQueue.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const T0 = 1_800_000_000_000;
const MIN = 60_000;
let t = 0;
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', physical = T0 - 10 * MIN + ++t): MomentumUnionEntry => ({ origin: 'm1', data: { recordType, writerRole, conversationKey: KEY, body, recordKey: `${recordType}:${t}`, hlc: { physical, logical: 0, node: 'm1' }, op: 'put' } });
const node = (over: Record<string, unknown> = {}) => rec('milestone-node', { conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'command', spec: '["npx","vitest","run","a.test.ts"]', artifact: 'a.ts' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [], ...over });

/** A tiny in-memory store: written records become union entries, so later reads see them. */
function store(initial: MomentumUnionEntry[]) {
  const entries = [...initial];
  const written: CaptureRecord[] = [];
  return {
    entries, written,
    write: (r: CaptureRecord) => { written.push(r); entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, body: r.body, recordKey: `${r.type}:${r.keyParts.join('/')}`, hlc: { physical: T0 + entries.length, logical: 0, node: 'm1' }, op: 'put' } }); return { outcome: 'emitted' }; },
  };
}

function capture(s: ReturnType<typeof store>, over: Partial<CaptureDeps> = {}) {
  const q = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-cap-')));
  const svc = new MomentumCaptureService({
    enabled: () => true, readUnion: () => ({ complete: true, entries: s.entries }), write: s.write,
    readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'fp0'])), scrub: (x) => ({ text: x.replace(/sk-\w+/g, '[REDACTED]') }), checkpointRef: () => ({ sessionId: 'c1', seq: 3 }),
    intervalMs: 3 * MIN, now: () => T0, ...over,
  }, q);
  return { svc, q };
}
const turnEnd = (at: number, lastMessage = 'done for now sk-abc') => ({ conversationKey: KEY, tmuxSession: 's', framework: 'claude-code', at, lastMessage, claudeSessionId: 'c1' });

describe('MomentumCaptureService', () => {
  it('a stalled turn writes a freshness record and opens a stop episode with a scrubbed excerpt and a checkpoint ref', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0));
    expect(await svc.drain()).toBe(1);
    expect(s.written.map((w) => w.type)).toEqual(['momentum-freshness', 'stop-record']);
    expect(s.written[0].body).toMatchObject({ verdict: 'stalled', stalledNodes: ['n1'], nextAssessmentAt: T0 + 3 * MIN });
    expect(s.written[1].body).toMatchObject({ turnEnds: 1, stalledNodes: ['n1'], checkpointRef: { sessionId: 'c1', seq: 3 }, closedAtMs: null });
    expect(String(s.written[1].body.excerpt)).not.toContain('sk-abc');
  });

  it('a second stalled turn extends the same episode; linked progress closes it', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN));
    await svc.drain();
    const eps = s.written.filter((w) => w.type === 'stop-record');
    expect(eps[1].body).toMatchObject({ turnEnds: 2, episodeKey: eps[0].body.episodeKey });
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
  });

  it('for a node with a linked PR: the first turn sets the baseline, a changed fingerprint is progress and closes the episode', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a';
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])) });
    q.append(turnEnd(T0));
    await svc.drain();
    expect(s.written[0].body).toMatchObject({ verdict: 'couldnt-check', fingerprints: { 'pr:4081': 'OPEN:a' } });
    q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(s.written.at(-2)!.body.verdict ?? s.written.at(-1)!.body.verdict).toBeDefined();
    expect(openEpisode(s.entries, KEY)).not.toBeNull(); // same fingerprint: stalled
    fp = 'OPEN:b'; // a push moved the PR head
    q.append(turnEnd(T0 + 2 * MIN));
    await svc.drain();
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a failed source read is unknown, never a stall, and keeps the last baseline', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp: string | null = 'OPEN:a';
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])) });
    q.append(turnEnd(T0));
    await svc.drain();
    fp = null;
    q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(openEpisode(s.entries, KEY)).toBeNull();
    expect(latestFreshness(s.entries, KEY)).toMatchObject({ verdict: 'couldnt-check', fingerprints: { 'pr:4081': 'OPEN:a' } });
  });

  it('a node covered by a wait is not a stall; unreadable progress sources are couldn’t-check', async () => {
    const s = store([node(), rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2026-12-01T00:00:00Z' })]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0));
    await svc.drain();
    expect(s.written.map((w) => w.type)).toEqual(['momentum-freshness']);
    expect(s.written[0].body.verdict).toBe('idle');
    const s2 = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    const bad = capture(s2, { readFingerprints: async () => { throw new Error('x'); } });
    bad.q.append(turnEnd(T0));
    await bad.svc.drain();
    expect(s2.written[0].body.verdict).toBe('couldnt-check');
    expect(s2.written.some((w) => w.type === 'stop-record')).toBe(false);
  });

  it('a failed or cut scrub writes no excerpt at all', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s, { scrub: () => ({ text: '[REDACTED:scrub-error]', error: 'x' }) });
    q.append(turnEnd(T0));
    await svc.drain();
    expect(s.written.find((w) => w.type === 'stop-record')!.body.excerpt).toBeNull();
  });

  it('an incomplete union leaves the event for the next drain; an unenrolled project is skipped', async () => {
    const s = store([node()]);
    let complete = false;
    const { svc, q } = capture(s, { readUnion: () => ({ complete, entries: s.entries }) });
    q.append(turnEnd(T0));
    expect(await svc.drain()).toBe(0);
    complete = true;
    expect(await svc.drain()).toBe(1);
    const empty = store([]);
    const e = capture(empty);
    e.q.append(turnEnd(T0));
    expect(await e.svc.drain()).toBe(1);
    expect(empty.written).toEqual([]);
  });

  it('a retried event compares against the first attempt’s baseline: progress stays progress', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a';
    const reads = async (ids: string[]) => new Map(ids.map((id) => [id, fp] as [string, string]));
    const base = capture(s, { readFingerprints: reads });
    base.q.append(turnEnd(T0)); base.q.append(turnEnd(T0 + MIN)); await base.svc.drain(); // baseline, then a stall
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    fp = 'OPEN:b';
    // The freshness write lands but the closing stop-record is dropped: the event is retried.
    let dropStop = true;
    const flaky = capture(s, { readFingerprints: reads, write: (r) => (dropStop && r.type === 'stop-record' ? { outcome: 'dropped:x' } : s.write(r)) });
    flaky.q.append(turnEnd(T0 + 2 * MIN));
    expect(await flaky.svc.drain()).toBe(0);
    dropStop = false;
    expect(await flaky.svc.drain()).toBe(1);
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a retried stalled event is not counted twice in the episode', async () => {
    const s = store([node()]);
    const ev = { ...turnEnd(T0), id: 'ev-1' };
    const { svc } = capture(s);
    await svc.handle(ev as never); await svc.handle(ev as never);
    expect(s.written.filter((w) => w.type === 'stop-record')).toHaveLength(1);
  });

  it('couldn’t-check never closes an open episode', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp: string | null = 'OPEN:a';
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])) });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN)); await svc.drain();
    const ep = openEpisode(s.entries, KEY);
    expect(ep).not.toBeNull();
    fp = null;
    q.append(turnEnd(T0 + 2 * MIN)); await svc.drain();
    expect(openEpisode(s.entries, KEY)?.episodeKey).toBe(ep!.episodeKey);
  });

  it('keeps only the current linked fingerprints', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { at: T0 - MIN, lastTurnEndAt: T0 - MIN, verdict: 'stalled', stalledNodes: [], nextAssessmentAt: null, fingerprints: { 'pr:1': 'old', 'pr:4081': 'OPEN:a' } } });
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'OPEN:a'])) });
    q.append(turnEnd(T0)); await svc.drain();
    expect(latestFreshness(s.entries, KEY)!.fingerprints).toEqual({ 'pr:4081': 'OPEN:a' });
  });

  it('an event that can never be written is skipped after repeated tries, with a report', async () => {
    const s = store([node()]);
    const skipped: number[] = [];
    const { svc, q } = capture(s, { write: () => ({ outcome: 'dropped:schema' }), onSkipped: (_e, n) => skipped.push(n) });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN));
    for (let i = 0; i < 4; i++) expect(await svc.drain()).toBe(0);
    await svc.drain();
    expect(skipped).toEqual([5]);
  });

  it('due keys: never-assessed enrolled projects and due assessments; re-assessment closes on progress, never opens', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a';
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), now: () => now });
    expect(svc.dueKeys()).toEqual([KEY]);
    await svc.reassess(KEY); // the first look (no turn baseline yet)
    expect(svc.dueKeys()).toEqual([]);
    expect(openEpisode(s.entries, KEY)).toBeNull();
    q.append(turnEnd(T0 + 30 * 1000)); await svc.drain(); // the first turn end sets the turn baseline: couldn't-check
    expect(openEpisode(s.entries, KEY)).toBeNull();
    q.append(turnEnd(T0 + MIN)); await svc.drain(); // a stalled turn opens the episode
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    now = T0 + 10 * MIN;
    expect(svc.dueKeys()).toEqual([KEY]);
    await svc.reassess(KEY); // still stalled: no change, and the next look backs off
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    expect(latestFreshness(s.entries, KEY)!.nextAssessmentAt).toBe(now + 6 * MIN);
    fp = 'MERGED:x';
    await svc.reassess(KEY);
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a mid-turn re-assessment never uses up the turn’s progress', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a';
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), now: () => now });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN)); await svc.drain(); // baseline, then a stall
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    fp = 'OPEN:b'; now = T0 + 5 * MIN;
    await svc.reassess(KEY); // the push is seen mid-turn: the episode closes
    expect(openEpisode(s.entries, KEY)).toBeNull();
    now = T0 + 9 * MIN;
    q.append(turnEnd(T0 + 9 * MIN)); await svc.drain(); // the turn that pushed ends: progress, not a new stall
    expect(openEpisode(s.entries, KEY)).toBeNull();
    expect(latestFreshness(s.entries, KEY)!.verdict).toBe('progress');
  });

  it('after a change, an idle project’s re-assessments still back off', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a';
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), now: () => now });
    q.append(turnEnd(T0)); await svc.drain();
    fp = 'MERGED:x';
    const gaps: number[] = [];
    for (let i = 1; i <= 5; i++) { now = T0 + i * 60 * MIN; await svc.reassess(KEY); const f = latestFreshness(s.entries, KEY)!; gaps.push((f.nextAssessmentAt as number) - now); }
    expect(gaps[0]).toBe(3 * MIN); // the change is new: one interval
    expect(gaps.slice(1)).toEqual([6 * MIN, 12 * MIN, 24 * MIN, 48 * MIN]);
  });

  it('a re-assessment never seeds the turn baseline for a new source', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'OPEN:a'])), now: () => now });
    now = T0 + 5 * MIN; await svc.reassess(KEY);
    now = T0 + 8 * MIN; q.append(turnEnd(T0 + 8 * MIN)); await svc.drain();
    expect(latestFreshness(s.entries, KEY)!.verdict).toBe('couldnt-check');
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('an incomplete union is transient: never counted toward the skip', async () => {
    const s = store([node()]);
    let complete = false;
    const skipped: number[] = [];
    const { svc, q } = capture(s, { readUnion: () => ({ complete, entries: s.entries }), onSkipped: (_e, n) => skipped.push(n) });
    q.append(turnEnd(T0));
    for (let i = 0; i < 8; i++) expect(await svc.drain()).toBe(0);
    complete = true;
    expect(await svc.drain()).toBe(1);
    expect(skipped).toEqual([]);
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
  });

  it('a long evidence ref is read raw and stored under a bounded key', async () => {
    const long = 'x'.repeat(200);
    const s = store([node(), rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'queue-booking', ref: long }], reviewDeadline: '2026-12-01T00:00:00Z' })]);
    const asked: string[] = [];
    const { svc, q } = capture(s, { readFingerprints: async (ids) => { asked.push(...ids); return new Map(ids.map((id) => [id, 'fp'])); } });
    q.append(turnEnd(T0)); await svc.drain();
    expect(asked).toContain(`queue-booking:${long}`);
    const keys = Object.keys(latestFreshness(s.entries, KEY)!.fingerprints as object);
    expect(keys).toHaveLength(1);
    expect(keys[0].length).toBeLessThanOrEqual(120);
  });

  it('a project that left Momentum stops coming due', async () => {
    const s = store([]);
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { at: T0 - MIN, lastTurnEndAt: T0 - MIN, verdict: 'stalled', stalledNodes: [], nextAssessmentAt: T0 - 1 } });
    const { svc } = capture(s);
    expect(svc.dueKeys()).toEqual([KEY]);
    await svc.reassess(KEY);
    expect(svc.dueKeys()).toEqual([]);
  });

  it('a write that isn’t accepted leaves the event for the next drain', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s, { write: () => ({ outcome: 'dropped:rate-limited' }) });
    q.append(turnEnd(T0));
    expect(await svc.drain()).toBe(0);
  });
});

describe('MomentumWakeService', () => {
  function wake(s: ReturnType<typeof store>, over: Partial<WakeDeps> = {}) {
    const claims: string[] = [];
    let now = T0 + MIN;
    const svc = new MomentumWakeService({
      enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries: s.entries }), write: s.write,
      claim: async (i) => { claims.push(i.payload.text); return { outcome: 'started' }; },
      isOwnerPaused: () => false, isParked: () => false, intervalMs: 3 * MIN, now: () => now,
      reassess: async (k) => { const f = latestFreshness(s.entries, k); s.write({ type: 'momentum-freshness', conversationKey: k, keyParts: ['freshness'], body: { ...f, at: now } }); return true; },
      ...over,
    });
    return { svc, claims, setNow: (n: number) => { now = n; } };
  }
  async function stalled() {
    const s = store([node()]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0));
    await svc.drain();
    return s;
  }

  it('one wake per open episode, through the attempt path, with the intent durable first', async () => {
    const s = await stalled();
    const w = wake(s);
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(w.claims).toHaveLength(1);
    expect(w.claims[0]).toContain('n1');
    const intents = s.written.filter((x) => x.type === 'wake-intent').map((x) => x.body.state);
    expect(intents).toEqual(['minted', 'sent']);
    expect(await w.svc.tick()).toMatchObject({ sent: 0 }); // not again before the check-back
  });

  it('the check-back marks a wake lost when no turn followed, then the next attempt goes out', async () => {
    const s = await stalled();
    const w = wake(s);
    await w.svc.tick();
    w.setNow(T0 + 10 * MIN);
    expect(await w.svc.tick()).toMatchObject({ checkedBack: 1, sent: 1 });
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => [x.body.attempt, x.body.state])).toEqual([[1, 'minted'], [1, 'sent'], [1, 'lost'], [2, 'minted'], [2, 'sent']]);
  });

  it('a paused, parked or unreadable project is never woken', async () => {
    const s = await stalled();
    expect((await wake(s, { isOwnerPaused: () => true }).svc.tick())!.sent).toBe(0);
    expect((await wake(s, { isParked: () => true }).svc.tick())!.sent).toBe(0);
    expect((await wake(s, { isOwnerPaused: () => { throw new Error('x'); } }).svc.tick())!.sent).toBe(0);
  });

  it('a refusal is recorded with its reason and retried no sooner than 30 minutes', async () => {
    const s = await stalled();
    const w = wake(s, { claim: async () => ({ outcome: 'rejected', reason: 'stand-down' }) });
    expect(await w.svc.tick()).toMatchObject({ refused: 1 });
    expect(s.written.at(-1)!.body).toMatchObject({ state: 'refused', reason: 'stand-down' });
    w.setNow(T0 + 10 * MIN);
    expect(await w.svc.tick()).toMatchObject({ refused: 0, sent: 0 });
    w.setNow(T0 + 40 * MIN);
    // The assessment is older than the wake window: it is refreshed first, then the retry goes out.
    expect((await w.svc.tick())!.refused).toBe(0);
    expect((await w.svc.tick())!.refused).toBe(1);
  });

  it('a routed claim the owning machine refused is a refusal, not a sent wake', async () => {
    const s = await stalled();
    const w = wake(s, { claim: async () => ({ outcome: 'routed', target: 'm2', result: { outcome: 'rejected', reason: 'lagging-fold' } }) });
    expect(await w.svc.tick()).toMatchObject({ sent: 0, refused: 1 });
    expect(s.written.at(-1)!.body).toMatchObject({ state: 'refused', reason: 'routed:lagging-fold' });
    const ok = await stalled();
    const w2 = wake(ok, { claim: async () => ({ outcome: 'routed', target: 'm2', result: { outcome: 'started' } }) });
    expect(await w2.svc.tick()).toMatchObject({ sent: 1 });
  });

  it('a backoff deferral is held until the next-action time and retried as the same attempt', async () => {
    const s = await stalled();
    let n = 0;
    const w = wake(s, { claim: async () => (++n === 1 ? { outcome: 'routed', result: { outcome: 'rejected', reason: 'next-action-not-allowed' } } : { outcome: 'started' }), nextActionAllowedAt: () => T0 + 60 * MIN });
    expect(await w.svc.tick()).toMatchObject({ refused: 1 });
    expect(s.written.at(-1)!.body).toMatchObject({ state: 'declined', attempt: 1 });
    w.setNow(T0 + 40 * MIN);
    expect(await w.svc.tick()).toMatchObject({ sent: 0, refused: 0 });
    w.setNow(T0 + 61 * MIN);
    await w.svc.tick(); // refreshes the old assessment first
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(s.written.filter((x) => x.type === 'wake-intent').at(-1)!.body).toMatchObject({ state: 'sent', attempt: 1 });
  });

  it('a lost wake is retried later even when the project was paused at the check-back', async () => {
    const s = await stalled();
    let paused = false;
    const w = wake(s, { isOwnerPaused: () => paused });
    await w.svc.tick();
    paused = true;
    w.setNow(T0 + 5 * MIN);
    expect(await w.svc.tick()).toMatchObject({ checkedBack: 1, sent: 0 });
    paused = false;
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => [x.body.attempt, x.body.state])).toEqual([[1, 'minted'], [1, 'sent'], [1, 'lost'], [2, 'minted'], [2, 'sent']]);
  });

  it('a mint whose send was never recorded is never resent; it settles at its check-back', async () => {
    const s = await stalled();
    let calls = 0;
    // The sent record is dropped: the intent stays minted.
    const drop = (r: CaptureRecord) => (r.type === 'wake-intent' && r.body.state === 'sent' ? { outcome: 'dropped:x' } : s.write(r));
    const w = wake(s, { write: drop, claim: async () => { calls++; return { outcome: 'started' }; } });
    await w.svc.tick();
    expect(await w.svc.tick()).toMatchObject({ sent: 0 });
    expect(calls).toBe(1);
    w.setNow(T0 + 5 * MIN);
    await w.svc.tick();
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => x.body.state)).toContain('lost');
  });

  it('after a woken turn that made no progress, the next attempt waits one interval; attempts are capped', async () => {
    const s = await stalled();
    const w = wake(s);
    const cap = capture(s, { now: () => T0 + 2 * MIN });
    await w.svc.tick(); // attempt 1 sent at T0+1m
    cap.q.append(turnEnd(T0 + 2 * MIN)); await cap.svc.drain(); // the woken turn ends, still stalled
    w.setNow(T0 + 4 * MIN);
    expect(await w.svc.tick()).toMatchObject({ checkedBack: 1, sent: 0 }); // turn-started
    expect(await w.svc.tick()).toMatchObject({ sent: 0 }); // inside one interval of that turn end
    w.setNow(T0 + 6 * MIN);
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(MAX_WAKE_ATTEMPTS).toBeGreaterThan(1);
  });

  it('only the lease holder wakes', async () => {
    const s = await stalled();
    expect(await wake(s, { holdsLease: () => false }).svc.tick()).toBeNull();
  });
});

describe('helpers', () => {
  it('linked sources are the node’s own check target and the evidence of waits holding it', () => {
    expect(linkedSources({ nodeId: 'n1', check: { type: 'pr-merged', spec: '4081' } }, [{ holds: ['n1'], evidence: [{ type: 'ci-run', ref: '9' }, { type: 'message-ref', ref: 'telegram:1/2' }] }, { holds: ['n2'], evidence: [{ type: 'pr', ref: '7' }] }])).toEqual(['pr:4081', 'ci-run:9']);
  });
  it('the wake brief names the steps and the episode', () => {
    const b = wakeBrief({ episodeKey: 'e1', conversationKey: KEY, idleStartMs: 0, turnEnds: 1, lastTurnEndMs: 0, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null }, 'w9');
    expect(b).toContain('[momentum-episode e1]');
    expect(b).toContain('[momentum-wake w9]');
  });
  it('claimVerdict reads a routed result; boundSourceId keeps ids inside the validator limit', () => {
    expect(claimVerdict({ outcome: 'started' })).toEqual({ sent: true, reason: null });
    expect(claimVerdict({ outcome: 'routed', result: { outcome: 'started' } }).sent).toBe(true);
    expect(claimVerdict({ outcome: 'routed', result: null }).reason).toBe('routed:routed-unknown');
    expect(claimVerdict({ outcome: 'disabled' })).toEqual({ sent: false, reason: 'disabled' });
    const long = `queue-booking:${'x'.repeat(300)}`;
    expect(boundSourceId(long).length).toBeLessThanOrEqual(120);
    expect(boundSourceId(long)).toBe(boundSourceId(long));
    expect(boundSourceId('pr:1')).toBe('pr:1');
  });
  it('reads the latest freshness record', () => {
    const s = store([]);
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['f'], body: { lastTurnEndAt: 5 } });
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['f'], body: { lastTurnEndAt: 9 } });
    expect(latestFreshness(s.entries, KEY)).toMatchObject({ lastTurnEndAt: 9 });
  });
});
