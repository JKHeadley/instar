import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumCaptureService, MomentumWakeService, sourceProgressed, authorToken, linkedSources, openEpisode, latestFreshness, momentumRetryObservation, wakeBrief, claimVerdict, boundSourceId, MAX_WAKE_ATTEMPTS, linkedChangeKey, unlinkedActivity, type CaptureRecord, type CaptureDeps, type WakeDeps } from '../../src/core/MomentumCaptureService.js';
import { buildIntent, buildOutcome, hlcKey, linkedProgressScope, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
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
    readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'fp0'])), ownLogins: () => new Set(['me']), scrub: (x) => ({ text: x.replace(/sk-\w+/g, '[REDACTED]') }), checkpointRef: () => ({ sessionId: 'c1', seq: 3 }),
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
    let fp = 'OPEN:a:me';
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])) });
    q.append(turnEnd(T0));
    await svc.drain();
    expect(s.written[0].body).toMatchObject({
      verdict: 'couldnt-check', fingerprints: { 'pr:4081': 'OPEN:a:me' },
      turnFingerprints: { 'pr:4081': 'OPEN:a:me' }, baseFingerprints: {},
    });
    q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(s.written.at(-2)!.body.verdict ?? s.written.at(-1)!.body.verdict).toBeDefined();
    expect(openEpisode(s.entries, KEY)).not.toBeNull(); // same fingerprint: stalled
    fp = 'OPEN:b:me'; // a push moved the PR head
    q.append(turnEnd(T0 + 2 * MIN));
    await svc.drain();
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a failed source read is unknown, never a stall, and clears that baseline', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp: string | null = 'OPEN:a:me';
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])) });
    q.append(turnEnd(T0));
    await svc.drain();
    fp = null;
    q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(openEpisode(s.entries, KEY)).toBeNull();
    const snapshot = latestFreshness(s.entries, KEY)!;
    expect(snapshot.verdict).toBe('couldnt-check');
    expect([snapshot.fingerprints, snapshot.turnFingerprints, snapshot.baseFingerprints]).toEqual([{}, {}, {}]);
  });

  it('a node covered by a wait is not a stall; unreadable progress sources are couldn’t-check', async () => {
    const wait = rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2026-12-01T00:00:00Z' });
    const rev = `${(wait.data.hlc as { physical: number }).physical}.0.m1`;
    // A wait the judge ruled real covers the node: idle, no stop-record.
    const s = store([node(), wait, rec('wait-judgment', { conversationKey: KEY, waitId: 'w', waitRevision: rev, dispositions: { n1: 'blocks' }, category: 'external', recheckAt: null }, 'judge')]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0));
    await svc.drain();
    expect(s.written.map((w) => w.type)).toEqual(['momentum-freshness']);
    expect(s.written[0].body.verdict).toBe('idle');
    // A wait no look has settled yet reads as unknown (§4.1): couldn't-check, with the next look scheduled.
    const u = store([node(), rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2026-12-01T00:00:00Z' })]);
    const cu = capture(u);
    cu.q.append(turnEnd(T0));
    await cu.svc.drain();
    expect(u.written[0].body.verdict).toBe('couldnt-check');
    expect(u.written[0].body.nextAssessmentAt).not.toBeNull();
    expect(u.written.some((w) => w.type === 'stop-record')).toBe(false);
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

  it('a retried event needs a new observation before it closes the episode', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    const reads = async (ids: string[]) => new Map(ids.map((id) => [id, fp] as [string, string]));
    const base = capture(s, { readFingerprints: reads });
    base.q.append(turnEnd(T0)); base.q.append(turnEnd(T0 + MIN)); await base.svc.drain(); // baseline, then a stall
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    fp = 'OPEN:b:me';
    // The freshness write lands but the closing stop-record is dropped: the event is retried.
    let dropStop = true;
    const flaky = capture(s, { readFingerprints: reads, write: (r) => (dropStop && r.type === 'stop-record' ? { outcome: 'dropped:x' } : s.write(r)) });
    flaky.q.append(turnEnd(T0 + 2 * MIN));
    expect(await flaky.svc.drain()).toBe(0);
    dropStop = false;
    expect(await flaky.svc.drain()).toBe(1);
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    fp = 'OPEN:c:me';
    flaky.q.append(turnEnd(T0 + 3 * MIN));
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

  it('keeps the turn baseline across a refused reminder and resets it for started and lost attempts', async () => {
    const key = 'telegram:77';
    const step = node({ conversationKey: key, check: { type: 'pr-merged', spec: '7' } });
    step.data.conversationKey = key;
    const s = store([step]);
    const entries: UnionEntry[] = [];
    const binding = { physical: T0, logical: 0, node: 'garden' };
    const append = (build: ReturnType<typeof buildIntent>) => {
      const data = build({ ...binding, logical: entries.length + 1 }, binding.node);
      if (!data) throw new Error('Expected a journal record');
      entries.push({ data, origin: binding.node });
    };
    const claim = (sequence: number) => append(buildIntent({
      conversationKey: key, action: 'restart-inject', leaseEpoch: 1, sequence,
      claimedAt: new Date(T0).toISOString(), machine: binding.node, holderSignature: 'fixture',
    }));
    const outcome = (sequence: number, transition: 'executing' | 'started' | 'rejected' | 'lost') => append(buildOutcome({
      intentKey: key + ':1:' + sequence, transition, writer: transition === 'lost' ? 'holder' : 'ownership-machine',
      machine: binding.node, at: new Date(T0).toISOString(), bindingHlc: binding,
      ...(transition === 'rejected' ? { reason: 'next-action-not-allowed' } : {}),
    }));
    const scope = () => linkedProgressScope(entries, key, hlcKey(binding));
    const { svc } = capture(s, { linkedProgressAttempt: scope });
    const turn = async (i: number) => {
      await svc.handle({ ...turnEnd(T0 + i * MIN), conversationKey: key, id: 'garden-' + i });
      return latestFreshness(s.entries, key)!;
    };
    const baseline = await turn(1);
    claim(1);
    outcome(1, 'rejected');
    expect(await turn(2)).toMatchObject({
      verdict: 'stalled', fingerprintScope: baseline.fingerprintScope, baseFingerprints: { 'pr:7': 'fp0' },
    });
    claim(2);
    outcome(2, 'executing');
    outcome(2, 'started');
    const started = await turn(3);
    expect(started).toMatchObject({ verdict: 'couldnt-check', baseFingerprints: {} });
    expect(scope().attemptKey).toBe(key + ':1:2');
    claim(3);
    outcome(3, 'rejected');
    expect(await turn(4)).toMatchObject({ verdict: 'stalled', fingerprintScope: started.fingerprintScope });
    outcome(3, 'lost');
    expect(await turn(5)).toMatchObject({ verdict: 'couldnt-check', baseFingerprints: {} });
    expect(scope().attemptKey).toBeNull();
  });

  it('a new attempt and a failed read cannot inherit a prior fingerprint', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let scope = { key: 'attempt-a', attemptKey: 'a' };
    let fp: string | null = 'OPEN:a:me';
    const credited: Array<string | null> = [];
    const { svc } = capture(s, {
      linkedProgressAttempt: () => scope,
      readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])),
      recordLinkedProgress: (_key, change) => { credited.push(change.attemptKey); return { outcome: 'emitted' }; },
    });
    const turn = (i: number) => svc.handle({ ...turnEnd(T0 + i * MIN), id: `turn-${i}` });
    await turn(1);
    scope = { key: 'attempt-b', attemptKey: 'b' };
    fp = null;
    await turn(2);
    const failed = latestFreshness(s.entries, KEY)!;
    expect(failed.fingerprintScope).toBe('attempt-b');
    expect([failed.fingerprints, failed.turnFingerprints, failed.baseFingerprints]).toEqual([{}, {}, {}]);
    fp = 'OPEN:b:me';
    await turn(3);
    expect(credited).toEqual([]);
    fp = 'OPEN:c:me';
    await turn(4);
    expect(credited).toEqual(['b']);
  });

  it('an unknown peer scope cannot carry a baseline or render a stall', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let scope: { key: string; attemptKey: string } | null = { key: 'a', attemptKey: 'a' };
    const { svc } = capture(s, { linkedProgressAttempt: () => scope });
    await svc.handle({ ...turnEnd(T0), id: 'baseline' });
    scope = null;
    await svc.handle({ ...turnEnd(T0 + MIN), id: 'unknown' });
    const snapshot = latestFreshness(s.entries, KEY)!;
    expect(snapshot.verdict).toBe('couldnt-check');
    expect([snapshot.fingerprints, snapshot.turnFingerprints, snapshot.baseFingerprints]).toEqual([{}, {}, {}]);
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a retried journal write never credits a different fingerprint', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    const proposed: string[] = [];
    const { svc } = capture(s, {
      linkedProgressAttempt: () => ({ key: 'attempt-a', attemptKey: 'a' }),
      readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])),
      recordLinkedProgress: (_key, change) => { proposed.push(change.changeKey); return { outcome: 'failed' }; },
    });
    await svc.handle({ ...turnEnd(T0), id: 'baseline' });
    const event = { ...turnEnd(T0 + MIN), id: 'retry' };
    fp = 'OPEN:b:me';
    expect(await svc.handle(event)).toBe(false);
    fp = 'OPEN:c:me';
    expect(await svc.handle(event)).toBe(true);
    expect(proposed).toHaveLength(1);
  });

  it('couldn’t-check never closes an open episode', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp: string | null = 'OPEN:a:me';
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
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { at: T0 - MIN, lastTurnEndAt: T0 - MIN, verdict: 'stalled', stalledNodes: [], nextAssessmentAt: null, fingerprints: { 'pr:1': 'old', 'pr:4081': 'OPEN:a:me' } } });
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'OPEN:a:me'])) });
    q.append(turnEnd(T0)); await svc.drain();
    expect(latestFreshness(s.entries, KEY)!.fingerprints).toEqual({ 'pr:4081': 'OPEN:a:me' });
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
    let fp = 'OPEN:a:me';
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
    fp = 'MERGED:x:me';
    await svc.reassess(KEY);
    expect(openEpisode(s.entries, KEY)).toBeNull();
  });

  it('a mid-turn re-assessment never uses up the turn’s progress', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), now: () => now });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN)); await svc.drain(); // baseline, then a stall
    expect(openEpisode(s.entries, KEY)).not.toBeNull();
    fp = 'OPEN:b:me'; now = T0 + 5 * MIN;
    await svc.reassess(KEY); // the push is seen mid-turn: the episode closes
    expect(openEpisode(s.entries, KEY)).toBeNull();
    now = T0 + 9 * MIN;
    q.append(turnEnd(T0 + 9 * MIN)); await svc.drain(); // the turn that pushed ends: progress, not a new stall
    expect(openEpisode(s.entries, KEY)).toBeNull();
    expect(latestFreshness(s.entries, KEY)!.verdict).toBe('progress');
  });

  it('after a change, an idle project’s re-assessments still back off', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), now: () => now });
    q.append(turnEnd(T0)); await svc.drain();
    fp = 'MERGED:x:me';
    const gaps: number[] = [];
    for (let i = 1; i <= 5; i++) { now = T0 + i * 60 * MIN; await svc.reassess(KEY); const f = latestFreshness(s.entries, KEY)!; gaps.push((f.nextAssessmentAt as number) - now); }
    expect(gaps[0]).toBe(3 * MIN); // the change is new: one interval
    expect(gaps.slice(1)).toEqual([6 * MIN, 12 * MIN, 24 * MIN, 48 * MIN]);
  });

  it('a re-assessment never seeds the turn baseline for a new source', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let now = T0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, 'OPEN:a:me'])), now: () => now });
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
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { at: T0 - MIN, lastTurnEndAt: T0 - MIN, verdict: 'stalled', fingerprintScope: 'wake-test', stalledNodes: [], nextAssessmentAt: T0 - 1 } });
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
      linkedProgressAttempt: () => ({ key: 'unbound', attemptKey: null }),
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

  it('refreshes a stale assessment before consulting the repeat hold', async () => {
    for (const mode of ['s7', 's10'] as const) {
      const s = await stalled();
      let checks = 0;
      const w = wake(s, {
        retryHeld: () => { checks++; return true; },
        s10: { gateOpen: () => true, mode: () => mode },
      });
      w.setNow(T0 + 20 * MIN);
      await w.svc.tick();
      expect(latestFreshness(s.entries, KEY)?.at).toBe(T0 + 20 * MIN);
      expect(w.claims).toEqual([]);
      const ready = wake(s, {
        retryHeld: () => { checks++; return false; },
        s10: { gateOpen: () => true, mode: () => mode },
      });
      ready.setNow(T0 + 20 * MIN);
      expect(await ready.svc.tick()).toMatchObject({ sent: 1 });
      expect(checks).toBeGreaterThan(0);
    }
  });

  it('delivers a released wait without the stall reminder delay', async () => {
    const s = await stalled();
    const { svc } = capture(s);
    expect(await svc.released(KEY, ['n1'])).toBe(true);
    expect(momentumRetryObservation(s.entries, KEY, T0)).toMatchObject({ released: true });
    const w = wake(s);
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(w.claims[0]).toContain('The wait ended');
    expect(w.claims[0]).not.toContain('no progress');
  });

  it('does not treat a released step as news when only the owner can confirm it', async () => {
    for (const mode of ['s7', 's10'] as const) {
      const s = store([node({ check: { type: 'owner-confirms', spec: 'the gate is painted' } })]);
      const { svc, q } = capture(s);
      q.append(turnEnd(T0));
      await svc.drain();
      await svc.released(KEY, ['n1']);
      expect(momentumRetryObservation(s.entries, KEY, T0)?.released).toBeUndefined();
      const w = wake(s, { s10: { gateOpen: () => true, mode: () => mode } });
      await w.svc.tick();
      expect(w.claims.filter(c => c.includes('The wait ended'))).toEqual([]);
      if (mode === 's10') expect(w.claims).toEqual([]);
    }
  });

  it('names the workable step when an owner step is released with it', async () => {
    const s = store([
      node({ nodeId: 'a-owner', title: 'Owner look', check: { type: 'owner-confirms', spec: 'the gate is painted' } }),
      node({ nodeId: 'b-work', title: 'Water the pots' }),
    ]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0));
    await svc.drain();
    await svc.released(KEY, ['a-owner', 'b-work']);
    expect(momentumRetryObservation(s.entries, KEY, T0)).toMatchObject({ released: true });
    const w = wake(s);
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(w.claims[0]).toContain('The wait ended');
    expect(w.claims[0]).toContain('Water the pots');
  });

  it('only selects the released step when another wait no longer holds it', async () => {
    for (const held of [true, false]) {
      const s = store([node({ title: 'Other step' }), node({ nodeId: 'n2', title: 'Newly ready' })]);
      const { svc, q } = capture(s);
      q.append(turnEnd(T0));
      await svc.drain();
      if (held) s.entries.push(rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o',
        accountableParty: 'outside-party', reason: 'external', holds: ['n2'], evidence: [{ type: 'pr', ref: '1' }],
        reviewDeadline: '2026-12-01T00:00:00Z' }));
      await svc.released(KEY, ['n2']);
      const observation = momentumRetryObservation(s.entries, KEY, T0);
      expect(!!observation?.released).toBe(!held);
      const w = wake(s, { s10: { gateOpen: () => true, mode: () => 's10' } });
      await w.svc.tick();
      expect(w.claims).toHaveLength(1);
      if (held) {
        expect(w.claims[0]).toContain('Other step');
        expect(w.claims[0]).not.toContain('Newly ready');
      } else {
        expect(w.claims[0]).toContain('Newly ready');
        expect(w.claims[0]).not.toContain('Other step');
      }
    }
  });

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

  it('a claim that throws (lost reply) stays minted, is never resent, and settles at its check-back', async () => {
    const s = await stalled();
    let calls = 0;
    const w = wake(s, { claim: async () => { calls++; throw new Error('reply lost'); } });
    await w.svc.tick();
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => x.body.state)).toEqual(['minted', 'minted']);
    expect(s.written.some((x) => x.type === 'wake-intent' && x.body.state === 'refused')).toBe(false);
    await w.svc.tick();
    expect(calls).toBe(1);
    w.setNow(T0 + 10 * MIN);
    await w.svc.tick();
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => [x.body.attempt, x.body.state])).toContainEqual([1, 'lost']);
  });

  it('a session reported as mid-turn is not woken yet (no attempt spent), and is woken after an hour of that', async () => {
    const s = await stalled();
    const w = wake(s, { sessionWorking: async () => true });
    expect(await w.svc.tick()).toMatchObject({ sent: 0 });
    expect(s.written.some((x) => x.type === 'wake-intent')).toBe(false);
    w.setNow(T0 + 61 * MIN);
    // The assessment is refreshed first when old (the lagging-fold rule), then the wake goes out.
    await w.svc.tick();
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
  });

  it('the mid-turn hold is measured from durable times: a restart part-way through never restarts the hour', async () => {
    const s = await stalled();
    // A fresh service each time models a restart (or a lease move) between ticks.
    const first = wake(s, { sessionWorking: async () => true }); first.setNow(T0 + 30 * MIN);
    expect(await first.svc.tick()).toMatchObject({ sent: 0 });
    const second = wake(s, { sessionWorking: async () => true }); second.setNow(T0 + 61 * MIN);
    await second.svc.tick(); // refreshes the lagging assessment first
    const third = wake(s, { sessionWorking: async () => true }); third.setNow(T0 + 62 * MIN);
    expect(await third.svc.tick()).toMatchObject({ sent: 1 });
  });

  it('a session still working at the check-back settles the wake as turn-started, and the next attempt waits for a turn end', async () => {
    const s = await stalled();
    let working = false;
    const w = wake(s, { sessionWorking: async () => working });
    await w.svc.tick(); // sent
    working = true;
    w.setNow(T0 + 5 * MIN);
    expect(await w.svc.tick()).toMatchObject({ checkedBack: 1, sent: 0 });
    expect(s.written.filter((x) => x.type === 'wake-intent').map((x) => x.body.state)).toEqual(['minted', 'sent', 'turn-started']);
    w.setNow(T0 + 30 * MIN);
    expect(await w.svc.tick()).toMatchObject({ sent: 0 }); // no turn end since the wake: the woken turn is still running
    // Still no turn end an hour after the wake (a session pinned as working): the next attempt goes out anyway.
    w.setNow(T0 + 63 * MIN);
    await w.svc.tick(); // refreshes the lagging assessment first
    expect(await w.svc.tick()).toMatchObject({ sent: 1 });
    expect(s.written.filter((x) => x.type === 'wake-intent' && x.body.state === 'sent').map((x) => x.body.attempt)).toEqual([1, 2]);
  });
});

describe('re-assessment and release recovery', () => {
  it('a re-assessment never opens a stall without a turn-end baseline (a first turn end then quiet)', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4078' } })]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0)); await svc.drain(); // the first turn end: nothing earlier to compare that turn against
    const later = capture(s, { now: () => T0 + 10 * MIN });
    await later.svc.reassess(KEY);
    expect(s.written.some((x) => x.type === 'stop-record' && x.body.closedAtMs === null)).toBe(false);
    // After a second turn end (a real baseline), quiet with nothing moved does open one.
    const second = capture(s, { now: () => T0 + 20 * MIN });
    second.q.append(turnEnd(T0 + 20 * MIN)); await second.svc.drain();
    expect(s.written.some((x) => x.type === 'stop-record' && x.body.closedAtMs === null)).toBe(true);
  });

  it('a project left idle with a runnable, uncovered node comes due again (a lost release)', async () => {
    const s = store([node()]);
    const { svc } = capture(s);
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { conversationKey: KEY, at: T0 - MIN, lastTurnEndAt: T0 - MIN, verdict: 'idle', stalledNodes: [], nextAssessmentAt: null, fingerprints: {}, turnFingerprints: {}, eventId: 'e0' } });
    expect(svc.dueKeys()).toContain(KEY);
  });
});

describe('sourceProgressed', () => {
  it('a PR state change is progress; a new head only on the agent’s own PR; other sources on any change', () => {
    const own = new Set(['me']);
    expect(sourceProgressed('pr:1', 'OPEN:a:other', 'MERGED:a:other', own)).toBe(true);
    expect(sourceProgressed('pr:1', 'OPEN:a:other', 'OPEN:b:other', own)).toBe(false);
    expect(sourceProgressed('pr:1', 'OPEN:a:me', 'OPEN:b:me', own)).toBe(true);
    expect(sourceProgressed('pr:1', 'OPEN:a:me', 'OPEN:b:me', new Set())).toBe(false);
    expect(sourceProgressed('pr:1', 'OPEN:a', 'OPEN:a:me', own)).toBe(false); // the upgrade's format change alone is not progress
    expect(sourceProgressed('pr:1', 'OPEN:a', 'OPEN:b:me', own)).toBe(true); // an old two-part baseline still compares by head
    expect(sourceProgressed('pr:1', 'OPEN:a:me', 'OPEN:b:me', null)).toBe('unknown'); // login not known yet
    expect(sourceProgressed('pr:1', 'OPEN:a:me', 'OPEN:b:', own)).toBe('unknown'); // no author on the head commit
    expect(sourceProgressed('pr:1', 'OPEN:a:x', 'OPEN:b:echo@instar.local', new Set(['EchoOfDawn', 'echo@instar.local']))).toBe(true); // an unlinked commit email
    // As capture stores it: a short hash of the author, which a very long email can't push past the stored cap.
    const longEmail = `${'x'.repeat(180)}@instar.local`;
    expect(authorToken(longEmail)).toMatch(/^h-[0-9a-f]{16}$/);
    expect(sourceProgressed('pr:1', 'OPEN:a:x', `OPEN:b:${authorToken('Echo@Instar.Local')}`, new Set(['echo@instar.local']))).toBe(true);
    expect(sourceProgressed('pr:1', 'OPEN:a:x', `OPEN:b:${authorToken('someone@example.com')}`, new Set(['echo@instar.local']))).toBe(false);
    expect(sourceProgressed('ci-run:9', 'queued', 'completed:success', own)).toBe(true);
  });
});

describe('helpers', () => {
  it('linked sources are the node’s own check target and the evidence of waits holding it', () => {
    expect(linkedSources({ nodeId: 'n1', check: { type: 'pr-merged', spec: '4081' } }, [{ holds: ['n1'], evidence: [{ type: 'ci-run', ref: '9' }, { type: 'message-ref', ref: 'telegram:1/2' }] }, { holds: ['n2'], evidence: [{ type: 'pr', ref: '7' }] }])).toEqual(['pr:4081', 'ci-run:9']);
  });
  it('the wake brief names the steps and the episode', () => {
    const b = wakeBrief({ episodeKey: 'e1', conversationKey: KEY, idleStartMs: 0, turnEnds: 1, lastTurnEndMs: 0, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null }, 'w9', { title: 'Write the Accounts regression test', result: 'Account fallback is exercised' });
    expect(b).toContain('Recorded next step: Write the Accounts regression test. Expected result: Account fallback is exercised.');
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

describe('ladder evidence rows (feature-ladders projectMomentum)', () => {
  it('writes wake-sent once per send, settles only a recorded send, and counts a refusal once per wake id', async () => {
    const { FeatureEvidenceLog, setFeatureEvidenceLog } = await import('../../src/monitoring/FeatureEvidenceLog.js');
    const { ReplayWorld, KEY: K, MIN: M } = await import('../replay/momentum/world.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-evidence-'));
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: dir, machine: 'm1', instarVersion: 'test' }));
    try {
      const rows = () => { const f = path.join(dir, 'logs/feature-evidence.jsonl'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.featureId === 'projectMomentum') : []; };
      const w = new ReplayWorld('evidence', { sources: { 'pr:4078': 'OPEN:a:x' } });
      w.sessionNode({ nodeId: 'n1' }); await w.turnEnd(); w.advance(M); await w.turnEnd();
      await w.wake.tick(); // sent
      for (let i = 0; i < 12 * 30 && rows().filter((r) => r.reason === 'wake-sent').length < 2; i++) { w.advance(5 * M); await w.wake.tick(); } // lost at the check-back, then attempt 2 once the restart backoff allows
      const reasons = rows().map((r) => r.reason);
      expect(reasons.filter((r) => r === 'wake-sent').length).toBe(2);
      expect(reasons).toContain('wake-lost');
      expect(rows().every((r) => r.subject === K)).toBe(true);
      // A refused claim: counted once for its wake id however often it repeats.
      const r2 = new ReplayWorld('evidence-refused', { sources: { 'pr:4078': 'OPEN:a:x' }, claim: () => ({ outcome: 'rejected', reason: 'lagging-fold' }) });
      r2.sessionNode({ nodeId: 'n1' }); await r2.turnEnd(); r2.advance(M); await r2.turnEnd();
      const before = rows().filter((r) => r.reason === 'wake-refused').length;
      for (let i = 0; i < 3; i++) { await r2.capture.reassess(K); await r2.wake.tick(); r2.advance(M); }
      expect(rows().filter((r) => r.reason === 'wake-refused').length - before).toBeLessThanOrEqual(new Set(r2.log.filter((l) => l.type === 'wake-intent' && l.body.state === 'refused').map((l) => l.body.id)).size);
    } finally { setFeatureEvidenceLog(null); }
  });
});


describe('S12 §7: linked changes into the Chief of Staff journal', () => {
  it('the change key is stable across machines and turn retries, and differs for another change', () => {
    const a = linkedChangeKey(KEY, new Map([['pr:1', 'OPEN:b:h'], ['ci-run:9', 'done']]));
    expect(linkedChangeKey(KEY, new Map([['ci-run:9', 'done'], ['pr:1', 'OPEN:b:h']]))).toBe(a);
    expect(linkedChangeKey(KEY, new Map([['pr:1', 'OPEN:c:h']]))).not.toBe(a);
    expect(linkedChangeKey('telegram:1', new Map([['pr:1', 'OPEN:b:h'], ['ci-run:9', 'done']]))).not.toBe(a);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
  it('a progress turn end writes one linked change at observation time; a stalled turn writes none', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    const changes: Array<{ changeKey: string; firstObservedAt: string }> = [];
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), recordLinkedProgress: (_k, c) => { changes.push(c); return { outcome: 'emitted' }; } });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(changes).toEqual([]);
    fp = 'OPEN:b:me';
    q.append(turnEnd(T0 + 2 * MIN));
    await svc.drain();
    expect(changes).toEqual([{ changeKey: linkedChangeKey(KEY, new Map([['pr:4081', 'OPEN:b:me']])), firstObservedAt: new Date(T0).toISOString(), attemptKey: null }]);
  });
  it('a fingerprint change that is not judged progress (someone else\'s push) writes nothing', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    let fp = 'OPEN:a:me';
    let n = 0;
    const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), recordLinkedProgress: () => { n++; return { outcome: 'emitted' }; } });
    q.append(turnEnd(T0)); await svc.drain();
    fp = 'OPEN:b:someone-else';
    q.append(turnEnd(T0 + MIN)); await svc.drain();
    expect(n).toBe(0);
  });
  it('a refused write retries the turn end; disabled or no project does not', async () => {
    for (const [outcome, consumed] of [['dropped:rate-limited', 0], ['disabled', 1], ['no-project', 1]] as const) {
      const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
      let fp = 'OPEN:a:me';
      const { svc, q } = capture(s, { readFingerprints: async (ids) => new Map(ids.map((id) => [id, fp])), recordLinkedProgress: () => ({ outcome }) });
      q.append(turnEnd(T0)); await svc.drain();
      fp = 'OPEN:b:me';
      q.append(turnEnd(T0 + MIN));
      expect(await svc.drain()).toBe(consumed);
    }
  });
});

describe('S12 §6: unlinked activity for the drift label', () => {
  it('counts the Chief of Staff\'s progress evidence newer than the previous turn end that no node names', () => {
    const named = new Set(['pr:4081', 'done:a']);
    const rows = [{ at: 5, ids: ['prs:o/r'], truncated: false }, { at: 15, ids: ['pr:4081'], truncated: false }, { at: 20, ids: ['done:a', 'prs:o/r'], truncated: false }];
    expect(unlinkedActivity(rows, 10, named)).toEqual({ at: [20], couldNotCheck: false });
    expect(unlinkedActivity(rows, 20, named)).toEqual({ at: [], couldNotCheck: false });
  });
  it('a truncated id set or an unreadable journal is couldn\'t-check', () => {
    expect(unlinkedActivity([{ at: 15, ids: [], truncated: true }], 10, new Set())).toEqual({ at: [], couldNotCheck: true });
    expect(unlinkedActivity(null, 10, new Set())).toEqual({ at: [], couldNotCheck: true });
  });
  it('off-tree activity while the node stalls reads drifting; the node\'s own artifact alone reads stalled (the Chief of Staff\'s real id formats)', async () => {
    for (const [ids, verdict] of [[['prs:JKHeadley/instar'], 'drifting'], [['diff:JKHeadley/instar:feat/x'], 'drifting'], [['pr:4081'], 'stalled'], [['pr:4081', 'pr:5000'], 'drifting']] as const) {
      const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
      const { svc, q } = capture(s, { readFingerprints: async (i) => new Map(i.map((id) => [id, 'OPEN:a:me'])), cosActivity: () => [{ at: T0 + 30_000, ids: [...ids], truncated: false }] });
      q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN));
      await svc.drain();
      expect(s.written.filter((w) => w.type === 'momentum-freshness').at(-1)!.body.verdict).toBe(verdict);
    }
  });
  it('a truncated set keeps the stall and labels the drift couldn\'t-check', async () => {
    const s = store([node({ check: { type: 'pr-merged', spec: '4081' } })]);
    const { svc, q } = capture(s, { readFingerprints: async (i) => new Map(i.map((id) => [id, 'OPEN:a:me'])), cosActivity: () => [{ at: T0 + 30_000, ids: [], truncated: true }] });
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN));
    await svc.drain();
    expect(s.written.filter((w) => w.type === 'momentum-freshness').at(-1)!.body).toMatchObject({ verdict: 'stalled', driftLabel: 'couldnt-check' });
  });
});

describe('S12 §7: a wake held by the backoff follows the recomputed next-action time', () => {
  const held = async (nextAfterRefusal: number) => {
    const s = store([node()]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0)); q.append(turnEnd(T0 + MIN)); await svc.drain();
    let next = T0 + 24 * 60 * MIN; let now = T0 + MIN; let n = 0;
    // A fresh freshness record each tick, so only the hold decides.
    const w = new MomentumWakeService({ linkedProgressAttempt: () => ({ key: 'unbound', attemptKey: null }), enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries: s.entries }), write: s.write, claim: async () => (++n === 1 ? { outcome: 'rejected', reason: 'next-action-not-allowed' } : { outcome: 'started' }), isOwnerPaused: () => false, isParked: () => false, nextActionAllowedAt: () => next, reassess: async () => { s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: { ...latestFreshness(s.entries, KEY)!, at: now } }); return true; }, intervalMs: 3 * MIN, now: () => now });
    expect(await w.tick()).toMatchObject({ refused: 1 });
    next = nextAfterRefusal;
    const at = async (t: number) => { now = t; const a = await w.tick(); const b = await w.tick(); return (a?.sent ?? 0) + (b?.sent ?? 0); }; // a stale assessment is refreshed on the first tick
    return { at };
  };
  it('the floor pulls a held intent forward: it goes out at the recomputed time', async () => {
    const h = await held(T0 + 61 * MIN);
    expect(await h.at(T0 + 60 * MIN)).toBe(0);
    expect(await h.at(T0 + 61 * MIN)).toBe(1);
  });
  it('the 30-minute floor still holds when the recomputed time is sooner than it', async () => {
    const h = await held(T0 + 5 * MIN);
    expect(await h.at(T0 + 20 * MIN)).toBe(0);
    expect(await h.at(T0 + 31 * MIN)).toBe(1);
  });
  it('no floor (the next action stays a day out): held for the full backoff', async () => {
    const h = await held(T0 + 24 * 60 * MIN);
    expect(await h.at(T0 + 61 * MIN)).toBe(0);
    expect(await h.at(T0 + 24 * 60 * MIN)).toBe(1);
  });
});

describe('S12b §3: the server attaches resource references from the turn-end capture', () => {
  it('a turn end that references a registered resource\'s booking or cancellation record attaches it to the freshness record', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s, { resourceRefsFor: (text) => (text.includes('[studio-turns cancelled windows-pc]') ? ['windows-pc'] : []) });
    q.append(turnEnd(T0, 'Booking dropped. [studio-turns cancelled windows-pc] Nothing needed.'));
    await svc.drain();
    expect(s.written.find((w) => w.type === 'momentum-freshness')!.body.resourceRefs).toEqual(['windows-pc']);
    // A re-assessment carries the turn's references forward; the next turn end without one drops them.
    await svc.reassess(KEY);
    expect([...s.written].reverse().find((w) => w.type === 'momentum-freshness')!.body.resourceRefs).toEqual(['windows-pc']);
    q.append(turnEnd(T0 + MIN, 'carried on'));
    await svc.drain();
    expect([...s.written].reverse().find((w) => w.type === 'momentum-freshness')!.body).not.toHaveProperty('resourceRefs');
  });
  it('not wired (S12b off or the gate closed): the freshness record carries no references', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s);
    q.append(turnEnd(T0, 'resource:windows-pc [studio-turns cancelled windows-pc]'));
    await svc.drain();
    expect(s.written.find((w) => w.type === 'momentum-freshness')!.body).not.toHaveProperty('resourceRefs');
  });
  it('a reference that is not an id is dropped', async () => {
    const s = store([node()]);
    const { svc, q } = capture(s, { resourceRefsFor: () => ['ok-id', 'not an id!'] });
    q.append(turnEnd(T0, 'x'));
    await svc.drain();
    expect(s.written.find((w) => w.type === 'momentum-freshness')!.body.resourceRefs).toEqual(['ok-id']);
  });
});

describe('S12b N2: the resource references follow the S12b gate, carry-forward included', () => {
  it('gate closed after a turn attached a reference: a re-assessment carries nothing forward', async () => {
    let open = true;
    const s = store([node()]);
    const { svc, q } = capture(s, { resourceRefsFor: () => ['windows-pc'], resourceRefsGate: () => open });
    q.append(turnEnd(T0, 'x'));
    await svc.drain();
    expect(s.written.find((w) => w.type === 'momentum-freshness')!.body.resourceRefs).toEqual(['windows-pc']);
    open = false;
    await svc.reassess(KEY);
    expect([...s.written].reverse().find((w) => w.type === 'momentum-freshness')!.body).not.toHaveProperty('resourceRefs');
  });
});

it('requires a fresh actionable stall after the wake even when a measurement is due later', async () => {
  const mod = await import('../../src/core/MomentumCaptureService.js');
  expect('actionableStall' in mod).toBe(true);
  const { actionableStall } = mod;
  const future = new Date(T0 + 24 * 60 * MIN).toISOString();
  const rows = [node({ target: future, check: { type: 'metric-reached', spec: 'sample#1234567890abcdef' } }),
    rec('momentum-freshness', { at: T0, conversationKey: KEY, verdict: 'stalled', stalledNodes: ['n1', 'n2'] }, 'server')];
  expect(actionableStall(rows, KEY, T0 - MIN, T0)).toBe(true);
  rows[0] = node({ target: future, check: { type: 'owner-confirms', spec: 'review' } });
  expect(actionableStall(rows, KEY, T0 - MIN, T0)).toBe(false);
  rows.push(node({ nodeId: 'n2', target: future, parentId: 'n1' }));
  expect(actionableStall(rows, KEY, T0 - MIN, T0)).toBe(true);
  expect(actionableStall(rows, KEY, T0, T0)).toBe(false);
  expect(actionableStall(rows, KEY, T0 - MIN, T0 + 20 * MIN)).toBe(false);
});

it('checks the live stalled step again when a named wait arrives after assessment', () => {
  const entries = [node({ title: 'Review sample' }), rec('momentum-freshness', { at: T0, conversationKey: KEY, verdict: 'stalled', stalledNodes: ['n1'] }, 'server')];
  const live = momentumRetryObservation(entries, KEY, T0);
  expect(live?.state).toBe('stalled');
  expect(live?.reason).toContain('Review sample');
  expect(momentumRetryObservation(entries, KEY, T0 + 16 * MIN)?.state).toBe('other');
  entries.push(rec('momentum-wait', { conversationKey: KEY, waitId: 'w', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '1' }], reviewDeadline: '2026-12-01T00:00:00Z' }));
  expect(momentumRetryObservation(entries, KEY, T0 + MIN)?.state).toBe('waiting');
});

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, PROJECT_MOMENTUM_RECORD_KIND, buildMomentumRecordData, momentumRecordKey, validateServerCaptureBody } from '../../src/core/ProjectMomentumRecords.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';

describe('repeated unreadable project assessments', () => {
  const hour = 60 * MIN;
  const initial = () => store([node(), rec('momentum-freshness', {
    at: T0 - 1, verdict: 'couldnt-check', eventId: 'one-turn', lastTurnEndAt: T0 - 1,
  }, 'server')]);

  function replicate(s: ReturnType<typeof store>, dir: string, machine: string, self: string) {
    const registry = new ReplicatedKindRegistry();
    registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
    const applier = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
    const kind = PROJECT_MOMENTUM_RECORD_KIND;
    const entries = s.written.filter(r => r.type === 'momentum-freshness').map((r, i) => {
      const at = Number(r.body.at);
      const body = validateServerCaptureBody('momentum-freshness', r.body);
      const recordKey = momentumRecordKey('momentum-freshness', KEY, ['freshness']);
      const data = buildMomentumRecordData({ type: 'momentum-freshness', writerRole: 'server',
        conversationKey: KEY, body, recordKey })({ physical: T0 - 100 + i, logical: 0, node: machine }, machine)!;
      return { seq: i + 1, ts: new Date(at).toISOString(), machine, kind, data };
    });
    applier.apply(machine, [{ kind, incarnation: 'inc-peer', entries }]);
    const current = path.join(dir, 'state', 'coherence-journal', 'peers', machine + '.' + kind + '.jsonl');
    const lines = fs.readFileSync(current, 'utf8').trimEnd().split('\n');
    expect(lines).toHaveLength(entries.length);
    fs.writeFileSync(current.replace(/\.jsonl$/, '.123.jsonl'), lines.slice(0, 10).join('\n') + '\n');
    fs.writeFileSync(current, lines.slice(10).join('\n') + '\n');
    const peers = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: self, autoRebuild: false });
    const read = createMomentumUnionReader({ selfMachineId: self, peers,
      journal: { flush: () => {}, readKindComplete: () => ({ complete: true, entries: [] }) } })();
    expect(read.complete).toBe(true);
    expect(read.entries).toHaveLength(1);
    return read.entries;
  }

  function scenario(s: ReturnType<typeof store>, sent: string[], outcomes: string[] = [], peers: MomentumUnionEntry[] = []) {
    let at = T0, readable = false;
    const deps: Partial<CaptureDeps> = {
      now: () => at, linkedProgressAttempt: () => readable ? { key: 'binding', attemptKey: null } : null,
      assessmentUnion: () => ({ complete: true, entries: [...peers, ...s.entries] }),
      canSendAssessment: () => true,
      assessmentLetters: { send: async (_key, step, count) => {
        sent.push(step + '-' + count);
        const phase = outcomes.shift() ?? 'received';
        if (phase === 'throw') throw new Error('routing error');
        return { phase };
      } },
    };
    const { svc } = capture(s, deps);
    return async (i: number, ok = false) => {
      at = T0 + i * hour;
      readable = ok;
      expect(await svc.reassess(KEY)).toBe(true);
      return latestFreshness(s.entries, KEY)?.assessment;
    };
  }

  it('carries 45 assessments of one event through two real peer files and sends two letters in all', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assessment-peer-'));
    try {
      const sent: string[] = [];
      const a = initial(), b = initial();
      const first = scenario(a, sent);
      for (let i = 0; i < 20; i++) await first(i);
      expect(sent).toEqual(['owner-3']);
      const remote = replicate(a, path.join(dir, 'b'), 'm_a', 'm_b');
      const second = scenario(b, sent, [], remote);
      for (let i = 20; i < 45; i++) await second(i);
      const last = replicate(b, path.join(dir, 'a'), 'm_b', 'm_a');
      expect(latestFreshness(last, KEY)).toMatchObject({ eventId: 'one-turn',
        assessment: { first: T0, count: 45, owner: true, chief: true } });
      expect(sent).toEqual(['owner-3', 'chief-25']);
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/MomentumCaptureService.test.ts' }); }
  });

  it('starts at one after a legacy row, ignores replay and resets both letters on a readable assessment', async () => {
    const sent: string[] = [];
    const tick = scenario(initial(), sent);
    expect(await tick(0)).toMatchObject({ count: 1 });
    await tick(0); await tick(1); await tick(2); await tick(24);
    expect(await tick(25, true)).toMatchObject({ count: 0, owner: false, chief: false });
    await tick(26); await tick(27); await tick(28); await tick(50);
    expect(sent).toEqual(['owner-3', 'chief-4', 'owner-3', 'chief-4']);
  });

  it('retries immediate failures on another assessment and routes a missing owner to the Chief once', async () => {
    const sent: string[] = [];
    const tick = scenario(initial(), sent, ['failed', 'missing', 'delivered']);
    for (const i of [0, 1, 2, 3, 4, 25]) await tick(i);
    expect(sent).toEqual(['owner-3', 'owner-4', 'chief-4']);
  });

  it('sends the third-miss letter even when the Chief was reached at the second miss', async () => {
    const sent: string[] = [];
    const tick = scenario(initial(), sent);
    for (const i of [0, 24, 25, 26]) await tick(i);
    expect(sent).toEqual(['chief-2', 'owner-3']);
  });

  it.each(['failed', 'throw'])('retries an owner result of %s independently of the Chief', async phase => {
    const sent: string[] = [];
    const tick = scenario(initial(), sent, [phase]);
    for (const i of [0, 1, 24, 25, 26]) await tick(i);
    expect(sent).toEqual(['owner-3', 'chief-3', 'owner-4']);
  });

  it('keeps both local turns moving through repeated peer gaps and recovers the newer owner mark', async () => {
    const s = initial(), sent: string[] = [];
    const first = scenario(s, sent);
    await first(0); await first(1);
    const prior = { count: 2, first: T0, at: T0 + hour, owner: false, chief: false };
    expect(latestFreshness(s.entries, KEY)?.assessment).toMatchObject(prior);
    let at = T0 + 3 * hour;
    const partial: Partial<CaptureDeps> = { now: () => at, linkedProgressAttempt: () => null,
      assessmentUnion: () => ({ complete: false, entries: [] }),
      canSendAssessment: () => true, assessmentLetters: { send: async () => { sent.push('unexpected'); return { phase: 'received' }; } } };
    const { svc, q } = capture(s, partial);
    for (let i = 0; i < 3; i++, at += hour) {
      expect(await svc.reassess(KEY)).toBe(true);
      expect(latestFreshness(s.entries, KEY)).toMatchObject({ at, assessment: prior });
    }
    q.append(turnEnd(at - MIN)); q.append(turnEnd(at));
    expect(await svc.drain()).toBe(2);
    expect(latestFreshness(s.entries, KEY)).toMatchObject({ lastTurnEndAt: at, assessment: prior });
    const skipped = capture(s, { ...partial, s10: {
      machineId: 'm_a', ledger: { held: () => false },
    } as unknown as CaptureDeps['s10'] });
    skipped.svc['s10Skipped']({ ...turnEnd(at), id: 'one-turn' } as Parameters<MomentumCaptureService['handle']>[0]);
    expect(latestFreshness(s.entries, KEY)).toMatchObject({ receiptScan: 'unknown', assessment: prior });
    const peer = { ...rec('momentum-freshness', { at: T0 + 2 * hour, assessment: {
      at: T0 + 2 * hour, first: T0, count: 3, owner: true, chief: false } }, 'server', T0 + 3), origin: 'm2' };
    expect(await scenario(s, sent, [], [peer])(7)).toMatchObject({ count: 4, owner: true });
    expect(sent).toEqual([]);
  });

  it.each(['readable', 'unenrolled'])('clears the run during a peer gap when the project is %s', async kind => {
    const s = initial(), sent: string[] = [];
    const tick = scenario(s, sent);
    await tick(0); await tick(1); await tick(2);
    if (kind === 'unenrolled') {
      s.entries.splice(0, 1);
      s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'],
        body: { ...latestFreshness(s.entries, KEY), nextAssessmentAt: T0 + 3 * hour } });
    }
    const { svc } = capture(s, { now: () => T0 + 3 * hour, linkedProgressAttempt: () => ({ key: 'binding', attemptKey: null }),
      assessmentUnion: () => ({ complete: false, entries: [] }) });
    expect(await svc.reassess(KEY)).toBe(true);
    expect(latestFreshness(s.entries, KEY)?.assessment).toMatchObject({ count: 0, owner: false, at: T0 + 3 * hour });
    if (kind === 'unenrolled') {
      expect(latestFreshness(s.entries, KEY)?.nextAssessmentAt).toBeNull();
      s.entries.push(node());
    }
    expect(await tick(26)).toMatchObject({ count: 1, owner: false });
    expect(sent).toEqual(['owner-3']);
  });

  it.each(['newer', 'same-time'])('rechecks the %s peer handoff during lookup and keeps it on the next check', async kind => {
    const s = initial(), sent: string[] = [];
    const tick = scenario(s, sent);
    await tick(0); await tick(1);
    const local = latestFreshness(s.entries, KEY)!;
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: local });
    s.write({ type: 'momentum-freshness', conversationKey: KEY, keyParts: ['freshness'], body: {
      ...local, at: T0 + 4 * hour,
    } });
    const peers: MomentumUnionEntry[] = [];
    const { svc } = capture(s, { now: () => T0 + 5 * hour, linkedProgressAttempt: () => null,
      assessmentUnion: () => ({ complete: true, entries: [...peers, ...s.entries] }),
      canSendAssessment: () => true, assessmentLetters: { send: async (_key, step, _count, current) => {
        const at = T0 + (kind === 'newer' ? 3 : 1) * hour;
        peers.push({ ...rec('momentum-freshness', { at, assessment: { at, count: kind === 'newer' ? 3 : 2,
          first: T0, owner: true, chief: false } }, 'server', T0 + 4), origin: 'm2' });
        if (!current()) return { phase: 'cancelled' };
        sent.push(step);
        return { phase: 'received' };
      } } });
    expect(await svc.reassess(KEY)).toBe(true);
    expect(sent).toEqual([]);
    const count = kind === 'newer' ? 4 : 3;
    expect(latestFreshness(s.entries, KEY)?.assessment).toMatchObject({ count, owner: true });
    expect(await scenario(s, sent, [], peers)(6)).toMatchObject({ count: count + 1, owner: true });
    expect(sent).toEqual([]);
  });

  it('keeps the real assessment time and count on a skipped scan', async () => {
    const s = initial();
    await scenario(s, [])(0);
    const { svc } = capture(s, { now: () => T0 + hour, s10: {
      machineId: 'm_a', ledger: { held: () => false },
    } as unknown as CaptureDeps['s10'] });
    svc['s10Skipped']({ ...turnEnd(T0), id: 'one-turn' } as Parameters<MomentumCaptureService['handle']>[0]);
    expect(latestFreshness(s.entries, KEY)).toMatchObject({ receiptScan: 'unknown',
      assessment: { count: 1, at: T0 } });
  });
});
