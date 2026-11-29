import { describe, it, expect } from 'vitest';
import { MomentumJudgeService, latestOutageSnapshot, checkResultsFor, type MomentumJudgeServiceDeps, type JudgeRecord } from '../../src/core/MomentumJudgeService.js';
import { acceptanceHash, validateNodeRevision } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const NOW = Date.parse('2026-11-29T01:00:00Z');
let t = 0;
const hlc = () => ({ physical: 1_700_000_000_000 + ++t, logical: 0, node: 'm1' });
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', key = KEY): MomentumUnionEntry => ({ origin: 'm1', data: { recordType, writerRole, conversationKey: key, body, recordKey: `${recordType}:${t}`, hlc: hlc(), op: 'put' } });
const nodeBody = (over: Record<string, unknown> = {}) => ({ conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 'Merge S1', result: 'S1 on main', check: { type: 'pr-merged', spec: '4078' }, target: '2026-11-29T19:00:00Z', forecast: 'soon', status: 'active', confidence: 'medium', dependsOn: [], ...over });
const waitBody = () => ({ conversationKey: KEY, waitId: 'w1', objective: 'CI', accountableParty: 'shared-resource', reason: 'internal-turn', holds: ['n1'], evidence: [{ type: 'pr', ref: '4078' }], reviewDeadline: '2026-11-30T00:00:00Z' });

function setup(over: Partial<MomentumJudgeServiceDeps> = {}, entries: MomentumUnionEntry[] = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())]) {
  const written: JudgeRecord[] = [];
  const asked: string[] = [];
  const deps: MomentumJudgeServiceDeps = {
    enabled: () => true,
    holdsLease: () => true,
    readUnion: () => ({ complete: true, entries }),
    lastPass: () => ({ lastPassComplete: true, lastPassAt: NOW, outcomes: [{ conversationKey: KEY, waitId: 'w1', judgeNow: true, quotaClear: false, couldNotCheck: [], notReadThisPass: [], record: true }] }),
    evidenceFor: () => [{ type: 'pr', ref: '4078', state: 'open', changedSinceLastLook: true }],
    judge: async (_p, kind) => { asked.push(kind); return kind === 'wait' ? '{"dispositions":{"n1":"not-blocking"},"category":"not-real","reason":"CI passed","recheckAt":null}' : '{"verdict":"accepted","reason":"a merge proves it"}'; },
    spend: { reserve: () => true, charge: () => {} },
    write: (r) => { written.push(r); return { outcome: 'emitted' }; },
    tripwire: () => ({ wait: { tripped: false, since: null, why: null }, done: { tripped: false, since: null, why: null } }),
    outageSnapshot: null,
    now: () => NOW,
    ...over,
  };
  return { svc: new MomentumJudgeService(deps), written, asked };
}

describe('MomentumJudgeService', () => {
  it('judges a flagged wait and writes per-node dispositions for the current wait revision', async () => {
    const { svc, written } = setup();
    const r = await svc.runPass();
    const wj = written.find((w) => w.type === 'wait-judgment')!;
    expect(wj.body).toMatchObject({ waitId: 'w1', dispositions: { n1: 'not-blocking' }, category: 'not-real', reason: 'CI passed' });
    expect(String(wj.body.waitRevision)).toMatch(/^\d+\.0\.m1$/);
    expect(String(wj.body.reasonNeutral)).toContain('wait not-real; 0 blocked, 1 released');
    expect(r!.judged).toBeGreaterThan(0);
  });

  it('a failed or unparseable answer is recorded as couldn’t-check, holding every node', async () => {
    const { svc, written } = setup({ judge: async () => 'no idea' });
    await svc.runPass();
    expect(written.find((w) => w.type === 'wait-judgment')!.body).toMatchObject({ dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'unparseable-answer' });
  });

  it('a quota clear is written without a model call', async () => {
    const { svc, written, asked } = setup({ lastPass: () => ({ lastPassComplete: true, lastPassAt: NOW, outcomes: [{ conversationKey: KEY, waitId: 'w1', judgeNow: false, quotaClear: true, couldNotCheck: [], notReadThisPass: [], record: true }] }) });
    await svc.runPass();
    expect(asked.filter((a) => a === 'wait')).toEqual([]);
    expect(written.find((w) => w.type === 'wait-judgment')!.body).toMatchObject({ dispositions: { n1: 'not-blocking' }, deterministic: 'quota-reading' });
  });

  it('asks accept-check once per acceptance hash for an active node', async () => {
    const body = nodeBody();
    const hash = acceptanceHash(validateNodeRevision(body));
    const ruled = [rec('milestone-node', body), rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'rejected' }, 'judge')];
    const { svc, asked } = setup({ lastPass: () => null }, ruled);
    await svc.runPass();
    expect(asked).toEqual([]);
    const fresh = setup({ lastPass: () => null }, [rec('milestone-node', body)]);
    await fresh.svc.runPass();
    expect(fresh.asked).toEqual(['accept']);
  });

  it('asks done-judgment only with a server-written check result newer than the last ruling, and applies the floor', async () => {
    const body = nodeBody();
    const hash = acceptanceHash(validateNodeRevision(body));
    const accepted = rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge');
    const result = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, exitCode: 0, artifactHash: 'a' }, 'server');
    const asked: string[] = [];
    const { svc, written } = setup({ lastPass: () => null, judge: async (_p, kind) => { asked.push(kind); return '{"verdict":"done","reason":"merged","delayReview":"on time"}'; } }, [rec('milestone-node', body), accepted, result]);
    await svc.runPass();
    expect(asked).toEqual(['done']);
    expect(written.find((w) => w.type === 'done-judgment')!.body).toMatchObject({ kind: 'done', verdict: 'done', acceptanceHash: hash });
    // A session-written "result" never triggers a done judgment.
    const forged = setup({ lastPass: () => null }, [rec('milestone-node', body), accepted, rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'a' }, 'project-session')]);
    await forged.svc.runPass();
    expect(forged.asked).toEqual([]);
  });

  it('a tripped tripwire puts the judgment type on its fixed default: no call, waits kept', async () => {
    const { svc, written, asked } = setup({ tripwire: () => ({ wait: { tripped: true, since: 1, why: 'x' }, done: { tripped: true, since: 1, why: 'x' } }) });
    const r = await svc.runPass();
    expect(asked).toEqual([]);
    // No verdicts at all; only the trips themselves are recorded, so they hold until a maturation review clears them.
    expect(written.map((w) => [w.type, w.body.kind, w.body.judgmentType])).toEqual([['momentum-state', 'tripwire', 'wait'], ['momentum-state', 'tripwire', 'done']]);
    expect(r!.skipped).toEqual([{ what: `wait ${KEY}/w1`, why: 'tripwire' }]);
  });

  it('three transport failures open an outage, persisted under the agent-wide key; an answer closes it', async () => {
    const fail = setup({ judge: async () => { throw new Error('ECONNRESET'); }, lastPass: () => ({ lastPassComplete: true, lastPassAt: NOW, outcomes: [] }) });
    for (let i = 0; i < 3; i++) await (fail.svc as unknown as { ask: (p: string, k: string, c: number) => Promise<string | null> }).ask('p', 'wait', 3);
    expect(fail.svc.outage.isOpen()).toBe(true);
    const states = fail.written.filter((w) => w.type === 'momentum-state');
    // Every change is persisted (the streak too), and an opened outage also gets its own record.
    expect(states.map((s) => s.body.event)).toEqual(['update', 'update', 'opened', 'opened']);
    expect(states.at(-1)).toMatchObject({ conversationKey: 'momentum:agent', recordKeyParts: ['judge-outage-opened', '1'], body: { kind: 'judge-outage', event: 'opened', outageId: 1 } });
    // While the outage is open, no call goes out except the probe.
    const before = fail.written.length;
    expect(await (fail.svc as unknown as { ask: (p: string, k: string, c: number) => Promise<{ kind: string; why?: string }> }).ask('p', 'wait', 3)).toEqual({ kind: 'skipped', why: 'outage-open' });
    expect(fail.written.length).toBe(before);
  });

  it('no spend block means no call, and that is never an outage', async () => {
    const { svc, asked } = setup({ spend: { reserve: () => false, charge: () => {} } });
    await svc.runPass();
    expect(asked).toEqual([]);
    expect(svc.outage.isOpen()).toBe(false);
  });

  it('does nothing when off, not the lease holder, or the union is incomplete', async () => {
    expect(await setup({ enabled: () => false }).svc.runPass()).toBeNull();
    expect(await setup({ holdsLease: () => false }).svc.runPass()).toBeNull();
    const inc = setup({ readUnion: () => ({ complete: false, entries: [], reason: 'peer-stream-incomplete' }) });
    expect((await inc.svc.runPass())!.skipped).toEqual([{ what: 'all', why: 'peer-stream-incomplete' }]);
    expect(inc.asked).toEqual([]);
  });

  it('restores the outage from the newest persisted state', () => {
    const s1 = rec('momentum-state', { kind: 'judge-outage', streak: 3, openSince: 5, lastProbeAt: 5, frozen: false, outageId: 2, event: 'opened', at: '2026-11-29T00:00:00Z' }, 'server', 'momentum:agent');
    const s2 = rec('momentum-state', { kind: 'judge-outage', streak: 0, openSince: null, lastProbeAt: null, frozen: false, outageId: 2, event: 'closed', at: '2026-11-29T00:10:00Z' }, 'server', 'momentum:agent');
    expect(latestOutageSnapshot([s1])).toMatchObject({ openSince: 5, outageId: 2 });
    expect(latestOutageSnapshot([s1, s2])).toMatchObject({ openSince: null, outageId: 2 });
  });

  it('reads only server-written check results', () => {
    const e = [rec('check-result', { nodeId: 'n1', acceptanceHash: 'h', passed: true }, 'project-session'), rec('check-result', { nodeId: 'n1', acceptanceHash: 'h', passed: false }, 'origin-runner')];
    expect(checkResultsFor(e, KEY, 'n1').map((c) => c.writerRole)).toEqual(['origin-runner']);
  });

  it('a new wait gets its first look even when the pass saw no change', async () => {
    const { svc, asked } = setup({ lastPass: () => ({ lastPassComplete: true, lastPassAt: NOW, outcomes: [{ conversationKey: KEY, waitId: 'w1', judgeNow: false, quotaClear: false, couldNotCheck: [], notReadThisPass: [], record: false }] }) });
    await svc.runPass();
    expect(asked).toContain('wait');
  });

  it('a probe through an open outage closes it on an answer; a refused budget freezes it', async () => {
    const { svc, written } = setup({ judge: async () => '{"verdict":"accepted","reason":"probe"}' }, []);
    for (let i = 0; i < 3; i++) svc.outage.record('timeout', NOW - 10 * 60_000);
    await svc.probe();
    expect(svc.outage.isOpen()).toBe(false);
    expect(written.at(-1)!.body).toMatchObject({ kind: 'judge-outage', event: 'closed' });
    const frozen = setup({ spend: { reserve: () => false, charge: () => {} } }, []);
    for (let i = 0; i < 3; i++) frozen.svc.outage.record('timeout', NOW - 10 * 60_000);
    await frozen.svc.probe();
    expect(frozen.svc.outage.selfJudge(NOW).why).toBe('outage-frozen');
  });

  it('reviews a provisional self-judged done once the outage has closed', async () => {
    const body = nodeBody();
    const hash = acceptanceHash(validateNodeRevision(body));
    const entries = [rec('milestone-node', body), rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'), rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'a' }, 'server'), rec('done-judgment', { kind: 'done', nodeId: 'n1', acceptanceHash: hash, verdict: 'done', outageId: 1 }, 'project-session')];
    const asked: string[] = [];
    const { svc, written } = setup({ lastPass: () => null, judge: async (_p, k) => { asked.push(k); return '{"verdict":"not-done","reason":"the merge was reverted","delayReview":"late"}'; } }, entries);
    await svc.runPass();
    expect(asked).toEqual(['done']);
    expect(written.find((w) => w.type === 'done-judgment')!.body).toMatchObject({ verdict: 'not-done' });
  });

  it('a former holder adopts the newer persisted outage state, and a new holder continues it', async () => {
    const opened = rec('momentum-state', { kind: 'judge-outage', streak: 3, openSince: NOW - 60_000, lastProbeAt: NOW - 60_000, frozen: false, outageId: 4, event: 'opened', at: new Date(NOW - 60_000).toISOString() }, 'server', 'momentum:agent');
    const { svc } = setup({ lastPass: () => null }, [opened]);
    await svc.runPass();
    expect(svc.outage.isOpen()).toBe(true);
    expect(svc.outage.snapshot().outageId).toBe(4);
    const closed = rec('momentum-state', { kind: 'judge-outage', streak: 0, openSince: null, lastProbeAt: null, frozen: false, outageId: 4, event: 'closed', at: new Date(NOW).toISOString() }, 'server', 'momentum:agent');
    const later = setup({ lastPass: () => null }, [opened, closed]);
    await later.svc.runPass();
    expect(later.svc.outage.isOpen()).toBe(false);
  });

  it('never re-asks a couldn’t-check acceptance before its retry time', async () => {
    const body = nodeBody();
    const hash = acceptanceHash(validateNodeRevision(body));
    const cnc = rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'couldnt-check', retryAfter: new Date(NOW + 60_000).toISOString() }, 'judge');
    const { svc, asked } = setup({ lastPass: () => null }, [rec('milestone-node', body), cnc]);
    await svc.runPass();
    expect(asked).toEqual([]);
    const bad = setup({ lastPass: () => null, judge: async () => 'garbage' }, [rec('milestone-node', body)]);
    await bad.svc.runPass();
    expect(bad.written.find((w) => w.type === 'done-judgment')!.body).toMatchObject({ kind: 'accept-check', verdict: 'couldnt-check' });
  });

  it('does not re-judge a wait every pass once its deadline has passed: once per crossing, then at its recheck time', async () => {
    const wait = { ...waitBody(), reviewDeadline: '2026-11-29T00:30:00Z' };
    const w = rec('momentum-wait', wait);
    const rev = `${(w.data.hlc as { physical: number }).physical}.0.m1`;
    const judgedAfter = { origin: 'm1', data: { recordType: 'wait-judgment', writerRole: 'judge', conversationKey: KEY, recordKey: 'wj:x', op: 'put', hlc: { physical: Date.parse('2026-11-29T00:45:00Z'), logical: 0, node: 'm1' }, body: { waitId: 'w1', waitRevision: rev, dispositions: { n1: 'blocks' }, recheckAt: null } } } as never;
    const flag = () => ({ lastPassComplete: true, lastPassAt: NOW, outcomes: [{ conversationKey: KEY, waitId: 'w1', judgeNow: true, quotaClear: false, couldNotCheck: [], notReadThisPass: [], record: true }] });
    const { svc, asked } = setup({ lastPass: flag, evidenceFor: () => [{ type: 'pr', ref: '4078', state: 'open', changedSinceLastLook: false }] }, [rec('milestone-node', nodeBody()), w, judgedAfter]);
    await svc.runPass();
    expect(asked.filter((a) => a === 'wait')).toEqual([]);
  });

  it('consumes each wait-check pass once', async () => {
    const pass = { lastPassComplete: true, lastPassAt: NOW, outcomes: [{ conversationKey: KEY, waitId: 'w1', judgeNow: false, quotaClear: true, couldNotCheck: [], notReadThisPass: [], record: true }] };
    const { svc, written } = setup({ lastPass: () => pass });
    await svc.runPass();
    await svc.runPass();
    expect(written.filter((w) => w.type === 'wait-judgment' && w.body.deterministic === 'quota-reading')).toHaveLength(1);
  });

  it('a post-outage review that came back couldn’t-check waits for its recheck time (no review loop)', async () => {
    const w = rec('momentum-wait', waitBody());
    const rev = `${(w.data.hlc as { physical: number }).physical}.0.m1`;
    const o = rec('momentum-state', { kind: 'judge-outage', streak: 0, openSince: null, lastProbeAt: null, frozen: false, outageId: 1, event: 'opened', at: new Date(NOW - 3_600_000).toISOString() }, 'server', 'momentum:agent');
    const self = rec('wait-judgment', { waitId: 'w1', waitRevision: rev, dispositions: { n1: 'not-blocking' }, outageId: 1 }, 'project-session');
    const cnc = rec('wait-judgment', { waitId: 'w1', waitRevision: rev, dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'unparseable-answer', recheckAt: new Date(NOW + 5 * 60_000).toISOString() }, 'judge');
    const { svc, asked } = setup({ lastPass: () => null }, [o, rec('milestone-node', nodeBody()), w, self, cnc]);
    await svc.runPass();
    expect(asked.filter((a) => a === 'wait')).toEqual([]);
    // Once its recheck time passes, the review is asked again.
    const later = setup({ lastPass: () => null, now: () => NOW + 6 * 60_000 }, [o, rec('milestone-node', nodeBody()), w, self, cnc]);
    await later.svc.runPass();
    expect(later.asked.filter((a) => a === 'wait')).toEqual(['wait']);
  });
});


describe('S12: budget skips and structured answers', () => {
  it('§4: a settled wait whose recheck is missed for budget writes one couldn\'t-check record (reason budget), once per missed recheck', async () => {
    const { foldProjectMomentum } = await import('../../src/core/ProjectMomentumFold.js');
    const entries: MomentumUnionEntry[] = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
    const revision = foldProjectMomentum(KEY, entries, NOW).waits[0].revision;
    entries.push(rec('wait-judgment', { waitId: 'w1', waitRevision: revision, dispositions: { n1: 'blocks' }, category: 'internal-turn', reason: 'CI running', recheckAt: '2026-11-29T00:30:00Z' }, 'judge'));
    const written: JudgeRecord[] = [];
    const gate = true;
    const svc = new MomentumJudgeService({
      enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries }), lastPass: () => null,
      evidenceFor: () => [{ type: 'pr', ref: '4078', state: 'open', changedSinceLastLook: false }],
      judge: async () => { throw new Error('never asked'); },
      spend: { reserve: () => false, charge: () => {} },
      write: (r) => { written.push(r); entries.push(rec(r.type, r.body, r.type === 'momentum-state' ? 'server' : 'judge')); return { outcome: 'emitted' }; },
      tripwire: () => ({ wait: { tripped: false, since: null, why: null }, done: { tripped: false, since: null, why: null } }),
      outageSnapshot: null, now: () => NOW, s12GateOpen: () => gate,
    });
    await svc.runPass(); await svc.runPass();
    const budget = written.filter((w) => w.type === 'wait-judgment' && w.body.couldNotCheck === 'budget');
    expect(budget).toHaveLength(1);
    expect(budget[0].body).toMatchObject({ dispositions: { n1: 'couldnt-check' }, recheckAt: null });
  });
  it('§4 under the version gate: with a peer lacking stateSync.projectMomentumS12 (or no gate wired) the budget record is not written', async () => {
    const { foldProjectMomentum } = await import('../../src/core/ProjectMomentumFold.js');
    for (const gate of [() => false, undefined, () => { throw new Error('pool'); }]) {
      const entries: MomentumUnionEntry[] = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
      const revision = foldProjectMomentum(KEY, entries, NOW).waits[0].revision;
      entries.push(rec('wait-judgment', { waitId: 'w1', waitRevision: revision, dispositions: { n1: 'blocks' }, category: 'internal-turn', reason: 'CI running', recheckAt: '2026-11-29T00:30:00Z' }, 'judge'));
      const written: JudgeRecord[] = [];
      const svc = new MomentumJudgeService({
        enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries }), lastPass: () => null,
        evidenceFor: () => [{ type: 'pr', ref: '4078', state: 'open', changedSinceLastLook: false }],
        judge: async () => { throw new Error('never asked'); }, spend: { reserve: () => false, charge: () => {} },
        write: (r) => { written.push(r); return { outcome: 'emitted' }; },
        tripwire: () => ({ wait: { tripped: false, since: null, why: null }, done: { tripped: false, since: null, why: null } }),
        outageSnapshot: null, now: () => NOW, ...(gate ? { s12GateOpen: gate } : {}),
      });
      await svc.runPass();
      expect(written.filter((w) => w.type === 'wait-judgment')).toEqual([]);
    }
  });
  it('a budget skip on a first look writes nothing (the first look is still owed)', async () => {
    const { svc, written } = setup({ spend: { reserve: () => false, charge: () => {} }, lastPass: () => null });
    await svc.runPass();
    expect(written.filter((w) => w.type === 'wait-judgment')).toEqual([]);
  });
  it('§0: the judge\'s structured answers ride on the wait-judgment record; owner answers only for an owner wait', async () => {
    const { svc, written } = setup({ judge: async (_p, kind) => (kind === 'wait' ? '{"dispositions":{"n1":"blocks"},"category":"external","reason":"r","recheckAt":null,"ownerConfirm":"confirmed","agentFixable":null}' : '{"verdict":"accepted","reason":"a"}') });
    await svc.runPass();
    const body = written.find((w) => w.type === 'wait-judgment')!.body;
    expect(body).toMatchObject({ agentFixable: null });
    expect(body).not.toHaveProperty('ownerConfirm'); // the wait's accountable party is a shared resource
  });
});
