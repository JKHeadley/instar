import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumJudgeService, latestOutageSnapshot, checkResultsFor, type MomentumJudgeServiceDeps, type JudgeRecord } from '../../src/core/MomentumJudgeService.js';
import { acceptanceHash, validateNodeRevision } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, PROJECT_MOMENTUM_RECORD_KIND } from '../../src/core/ProjectMomentumRecords.js';
import { createMomentumUnionReader } from '../../src/core/ProjectMomentumUnion.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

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

  it('counts each look once: two own unreadable looks are not three, a third from another machine is', async () => {
    const own = `m_${'a'.repeat(32)}`, peer = `m_${'b'.repeat(32)}`;
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-own-once-'));
    try {
      const dir = path.join(stateDir, 'state', 'coherence-journal');
      fs.mkdirSync(path.join(dir, 'peers'), { recursive: true });
      const at = NOW - 3_600_000;
      const line = (machine: string, seq: number, recordType: string, writerRole: string, body: Record<string, unknown>) => JSON.stringify({
        seq, ts: new Date(at + seq).toISOString(), machine, kind: PROJECT_MOMENTUM_RECORD_KIND,
        data: { recordType, writerRole, conversationKey: KEY, body, recordKey: `${recordType}:${seq}`, hlc: { physical: at + seq, logical: 0, node: machine }, op: 'put', origin: machine },
      }) + '\n';
      const look = (machine: string, seq: number) => line(machine, seq, 'wait-judgment', 'judge', { waitId: 'w1', waitRevision: `${at + 2}.0.${own}`, dispositions: { n1: 'couldnt-check' }, couldNotCheck: 'evidence-unreadable' });
      fs.writeFileSync(path.join(dir, `${own}.${PROJECT_MOMENTUM_RECORD_KIND}.jsonl`),
        line(own, 1, 'milestone-node', 'project-session', nodeBody()) + line(own, 2, 'momentum-wait', 'project-session', waitBody()) + look(own, 3) + look(own, 4));
      const registry = new ReplicatedKindRegistry();
      registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
      const journal = new CoherenceJournal({ stateDir, machineId: own });
      const readUnion = createMomentumUnionReader({
        journal: { flush: () => {}, readKindComplete: () => journal.readKindComplete(PROJECT_MOMENTUM_RECORD_KIND) },
        peers: new ReplicatedPeerStreamReader({ stateDir, registry, selfMachineId: own }), selfMachineId: own,
      });
      const waitLooks = async (state: string | null = null) => {
        const s = setup({ readUnion, evidenceFor: () => [{ type: 'pr', ref: '4078', state, changedSinceLastLook: true, readAttempted: true }] });
        await s.svc.runPass();
        return s.asked.filter((a) => a === 'wait');
      };
      expect(await waitLooks()).toEqual([]);
      expect(await waitLooks('open')).toEqual(['wait']); // evidence that can be read again waits for no count
      fs.writeFileSync(path.join(dir, 'peers', `${peer}.${PROJECT_MOMENTUM_RECORD_KIND}.jsonl`), look(peer, 5));
      expect(await waitLooks()).toEqual(['wait']);
    } finally {
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/MomentumJudgeService.test.ts' });
    }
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

  for (const kind of ['accept-check', 'drop', 'done'] as const) {
    it(`records only a bounded explanation or a safe failure code when ${kind} cannot be judged`, async () => {
      const body = nodeBody({ status: kind === 'drop' ? 'dropped' : 'active' });
      const hash = acceptanceHash(validateNodeRevision(body));
      const entries = [rec('milestone-node', body)];
      if (kind === 'done') {
        entries.push(rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'),
          rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'chart' }, 'server'));
      }
      const reason = 'The sampling period is unclear.'.padEnd(600, 'x');
      for (const [answer, expected] of [
        [JSON.stringify({ verdict: 'couldnt-check', reason: reason + 'overflow', delayReview: 'unknown' }), reason],
        ['{"verdict":"uncertain","reason":"provider detail"}', 'unparseable-answer'],
        ['broken response', 'unparseable-answer'],
        [null, 'judge-call-failed'],
      ] as const) {
        const { svc, written } = setup({ lastPass: () => null, judge: async () => {
          if (answer === null) throw new Error('transport failure with provider detail');
          return answer;
        } }, entries);
        expect(await svc.runPass()).toMatchObject({ judged: 0, couldNotCheck: 1 });
        expect(written.filter(w => w.type === 'done-judgment').map(w => w.body)).toMatchObject([{
          kind, acceptanceHash: hash, verdict: 'couldnt-check', reason: expected,
          retryAfter: new Date(NOW + 30 * 60_000).toISOString(),
        }]);
      }
    });
  }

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

  it('asks about the server rule before a reading exists and skips both judgments for an unknown definition', async () => {
    const body = { ...nodeBody(), check: { type: 'metric-reached', spec: 'gate#0123456789abcdef' } };
    expect(() => validateNodeRevision(body)).not.toThrow();
    const hash = acceptanceHash(validateNodeRevision(body));
    const entries = [rec('milestone-node', body)];
    const prompts: string[] = [];
    const rule = 'Gate, 300 ms or less. Also missed cases, 0 % or less';
    const ok = setup({ metricDefinition: () => rule, judge: async p => { prompts.push(p); return '{"verdict":"accepted","reason":"matches"}'; } }, entries);
    await ok.svc.runPass();
    expect(prompts).toEqual([expect.stringContaining(rule)]);
    for (const accepted of [false, true]) {
      const test = setup({ metricDefinition: () => null, metricEvidence: () => 'a', lastPass: () => null }, accepted ? [...entries,
        rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'),
        rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'a' }, 'server')] : entries);
      const pass = await test.svc.runPass();
      expect(pass!.skipped).toContainEqual(expect.objectContaining({ why: 'metric-definition-not-readable' }));
      expect(test.asked).toEqual([]);
      expect(test.written.filter(w => w.type === 'done-judgment')).toEqual([]);
    }
  });

  it('a measured milestone is read again before the question and before the ruling; without the very readings of the result the node stays open', async () => {
    const body = { ...nodeBody(), check: { type: 'metric-reached', spec: 'gate#0123456789abcdef' } };
    expect(() => validateNodeRevision(body)).not.toThrow();
    const hash = acceptanceHash(validateNodeRevision(body));
    const entries = [rec('milestone-node', body), rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'), rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'a' }, 'server')];
    const run = async (answers: Array<string | null> | null) => {
      const asked: string[] = [];
      const { svc, written } = setup({ lastPass: () => null, metricDefinition: () => 'Gate, 300 ms or less', ...(answers ? { metricEvidence: () => answers.shift()! } : {}), judge: async (_p, kind) => { expect(_p).toContain('Gate, 300 ms or less'); asked.push(kind); return '{"verdict":"done","reason":"reached","delayReview":"on time"}'; } }, entries);
      await svc.runPass();
      return { asked, rulings: written.filter((w) => w.type === 'done-judgment').length };
    };
    expect(await run(['a', 'a'])).toEqual({ asked: ['done'], rulings: 1 });
    expect(await run(['a', null])).toEqual({ asked: ['done'], rulings: 0 });
    expect(await run(['a', 'newer'])).toEqual({ asked: ['done'], rulings: 0 });
    expect(await run(['newer'])).toEqual({ asked: [], rulings: 0 });
    expect(await run([null])).toEqual({ asked: [], rulings: 0 });
    expect(await run(null)).toEqual({ asked: [], rulings: 0 });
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
    // Exercise the public pass with one unaccepted node and no waits. Each pass gets one transport failure.
    let calls = 0;
    const fail = setup({ judge: async () => { calls++; throw new Error('ECONNRESET'); }, lastPass: () => null }, [rec('milestone-node', nodeBody())]);
    for (let i = 0; i < 3; i++) await fail.svc.runPass();
    expect(calls).toBe(3);
    expect(fail.svc.outage.isOpen()).toBe(true);
    const states = fail.written.filter((w) => w.type === 'momentum-state');
    // Every change is persisted (the streak too), and an opened outage also gets its own record.
    expect(states.map((s) => s.body.event)).toEqual(['update', 'update', 'opened', 'opened']);
    expect(states.at(-1)).toMatchObject({ conversationKey: 'momentum:agent', recordKeyParts: ['judge-outage-opened', '1'], body: { kind: 'judge-outage', event: 'opened', outageId: 1 } });
    // While the outage is open, no call goes out except the probe.
    const before = fail.written.length;
    expect((await fail.svc.runPass())?.skipped).toEqual([{ what: `accept ${KEY}/n1`, why: 'outage-open' }]);
    expect(calls).toBe(3);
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

// ── S12b (docs/specs/project-momentum-s12-states.md §0, §3) ──
import type { InventorySnapshot } from '../../src/core/MomentumHeldAccess.js';

describe('S12b: the inventory, the owner answers and the fix recheck, in the same call and only under the gate', () => {
  const ownerWait = () => ({ ...waitBody(), accountableParty: 'owner' });
  const snap = (over: Partial<InventorySnapshot> = {}): InventorySnapshot => ({ at: NOW, items: [{ source: 'profile', service: 'apple-developer', name: 'j***@x.com', machineId: 'm-studio' }], machines: [{ machineId: 'm-studio', ok: true, ageMs: null, lead: false, services: ['apple-developer'], joinedAt: null }], couldNotRead: [], ...over });
  const confirmed = '{"dispositions":{"n1":"blocks"},"category":"external","reason":"the owner must act","recheckAt":null,"ownerConfirm":"confirmed","ownerAction":{"kind":"instruction","service":"apple-developer","instruction":"Approve the sign-in on your phone"}}';
  const run = async (o: { gate: boolean; gateB?: boolean; inv?: InventorySnapshot | null; hold?: { held: boolean; machines: string[]; expired: string[] }; answer?: string; episodeOpen?: boolean; withS12?: boolean }) => {
    const prompts: string[] = [];
    const { svc, written } = setup({
      judge: async (p, kind) => { prompts.push(p); return kind === 'wait' ? (o.answer ?? confirmed) : '{"verdict":"accepted","reason":"ok"}'; },
      s12GateOpen: () => o.gate,
      s12bGateOpen: () => o.gateB ?? o.gate,
      ...(o.withS12 === false ? {} : { s12: { inventory: async () => (o.inv === undefined ? snap() : o.inv), awayHold: () => o.hold ?? { held: false, machines: [], expired: [] }, episodeOpen: () => o.episodeOpen === true } }),
    }, [rec('milestone-node', nodeBody()), rec('momentum-wait', ownerWait())]);
    await svc.runPass();
    return { prompt: prompts.find((p) => p.includes('Nodes the wait holds')) ?? '', body: written.find((w) => w.type === 'wait-judgment')?.body ?? {} };
  };
  it('gate closed (or S12b not wired): the prompt and the record are exactly the parent\'s', async () => {
    for (const r of [await run({ gate: false }), await run({ gate: true, withS12: false }), await run({ gate: true, gateB: false })]) { // the last: a mixed S12a/S12b pool
      expect(r.prompt).not.toContain('held-access inventory');
      expect(r.body).not.toHaveProperty('inventory');
    }
  });
  it('gate open: the inventory is fenced as untrusted data and the owner answers are asked for an owner wait', async () => {
    const r = await run({ gate: true });
    expect(r.prompt).toMatch(/<untrusted-data label="held-access inventory">[\s\S]*apple-developer[\s\S]*<\/untrusted-data>/);
    expect(r.prompt).toContain('"ownerConfirm"');
    expect(r.body).toMatchObject({ ownerConfirm: 'confirmed', ownerAction: { kind: 'instruction', service: 'apple-developer' } });
    expect(r.body.inventory).toMatchObject({ complete: true, items: ['profile:apple-developer:j***@x.com'], promptVersion: 'momentum-wait-s12b-v1' });
    expect(String((r.body.inventory as { digest: string }).digest)).toMatch(/^[0-9a-f]{64}$/);
  });
  it('during the away hold the owner confirmation is couldnt-check and no action is kept; the holding machines are recorded', async () => {
    const r = await run({ gate: true, hold: { held: true, machines: ['m-win'], expired: [] }, inv: snap({ machines: [...snap().machines, { machineId: 'm-win', ok: false, ageMs: 600_000, lead: true, services: ['apple-developer'], joinedAt: null }] }) });
    expect(r.body).toMatchObject({ ownerConfirm: 'couldnt-check' });
    expect(r.body).not.toHaveProperty('ownerAction');
    expect(r.body.inventory).toMatchObject({ complete: false, heldBy: ['m-win'] });
  });
  it('after the hold (an away machine that does not hold the service): the judge rules on the readable machines plus aged leads, and the record stores that limitation', async () => {
    const r = await run({ gate: true, hold: { held: false, machines: [], expired: ['m-win'] }, inv: snap({ machines: [...snap().machines, { machineId: 'm-win', ok: false, ageMs: 7 * 3_600_000, lead: true, services: ['microsoft'], joinedAt: null }] }) });
    expect(r.body).toMatchObject({ ownerConfirm: 'confirmed' });
    expect(r.body.inventory).toMatchObject({ complete: false, limited: 'aged-leads' });
  });
  it('no inventory readable: a confirmation cannot rest on it (couldnt-check)', async () => {
    const r = await run({ gate: true, inv: null });
    expect(r.prompt).not.toContain('held-access inventory');
    expect(r.body).toMatchObject({ ownerConfirm: 'couldnt-check' });
  });
  it('an agent-fixable answer is rechecked at its expected minutes, clamped to 5–30; the look that is an open episode\'s recheck sets none', async () => {
    const fix = (m: number) => `{"dispositions":{"n1":"blocks"},"category":"external","reason":"r","recheckAt":null,"agentFixable":{"fixKind":"handoff-to-owning-session","fixStep":"add an independent stop","expectedMinutes":${m},"securityCategory":"none"}}`;
    expect((await run({ gate: true, answer: fix(2) })).body.recheckAt).toBe(new Date(NOW + 5 * 60_000).toISOString());
    expect((await run({ gate: true, answer: fix(15) })).body.recheckAt).toBe(new Date(NOW + 15 * 60_000).toISOString());
    expect((await run({ gate: true, answer: fix(240) })).body.recheckAt).toBe(new Date(NOW + 30 * 60_000).toISOString());
    expect((await run({ gate: true, answer: fix(15), episodeOpen: true })).body.recheckAt).toBeNull();
    expect((await run({ gate: false, answer: fix(15) })).body.recheckAt).toBeNull(); // gate closed: the parent's recheck
  });
  it('an invalid agent-fixable answer is dropped and recorded as doubt (gate open only)', async () => {
    const bad = '{"dispositions":{"n1":"blocks"},"category":"external","reason":"r","recheckAt":null,"agentFixable":{"fixKind":"just-do-it","fixStep":"x","expectedMinutes":5,"securityCategory":"none"}}';
    expect((await run({ gate: true, answer: bad })).body).toMatchObject({ droppedAnswers: ['agentFixable'] });
    expect((await run({ gate: false, answer: bad })).body).not.toHaveProperty('droppedAnswers');
  });
  it('requestLook asks one look outside the schedule, then is spent', async () => {
    const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
    const asked: string[] = [];
    const { svc } = setup({ lastPass: () => null, write: (r) => { entries.push(rec(r.type, r.body, r.type === 'momentum-state' ? 'server' : 'judge', r.conversationKey)); return { outcome: 'emitted' }; }, judge: async (_p, kind) => { asked.push(kind); return kind === 'wait' ? '{"dispositions":{"n1":"blocks"},"category":"external","reason":"r","recheckAt":null}' : '{"verdict":"rejected","reason":"no"}'; } }, entries);
    await svc.runPass(); // the first look
    const n = asked.filter((k) => k === 'wait').length;
    await svc.runPass();
    expect(asked.filter((k) => k === 'wait').length).toBe(n); // nothing due
    svc.requestLook(KEY, 'w1');
    await svc.runPass();
    expect(asked.filter((k) => k === 'wait').length).toBe(n + 1);
    await svc.runPass();
    expect(asked.filter((k) => k === 'wait').length).toBe(n + 1);
  });
});

it('requires independent publication judgments and refuses page evidence for a measured step', async () => {
  const body = nodeBody({ check: { type: 'doc-published', spec: '22222222-3333-4444-8555-666666666666#2' }, result: 'Publish the report' });
  const hash = acceptanceHash(validateNodeRevision(body));
  const entries = [rec('milestone-node', body)];
  const deps = { lastPass: () => null, publicationOnly: () => true, readDocument: () => ({ ok: true as const, fingerprint: 'version-2', state: 'published' }) };
  const first = setup(deps, entries);
  await first.svc.runPass();
  expect(first.asked).toEqual(['accept']);
  const missing = setup({ ...deps, publicationOnly: () => null }, entries);
  expect((await missing.svc.runPass())!.skipped).toContainEqual(expect.objectContaining({ why: 'measured-steps-unknown' }));
  expect(missing.asked).toEqual([]);
  const measured = setup({ ...deps, publicationOnly: () => false }, entries);
  await measured.svc.runPass();
  expect(measured.asked).toEqual([]);
  entries.push(rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'),
    rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, artifactHash: 'version-2' }, 'server'));
  // On restart either the recorded version or a newer publication satisfies minimum 2.
  for (const versions of [[2, 2], [3, 3], [2, 3], [2, null]]) {
    const [before, after] = versions;
    const done = setup({ ...deps, readDocument: (_key, spec) => {
      expect(spec).toBe('22222222-3333-4444-8555-666666666666#2');
      const v = versions.shift();
      return v ? { ok: true, state: 'published', fingerprint: 'version-' + v } : { ok: false, reason: 'document-unavailable' };
    }, judge: async () => '{"verdict":"done","reason":"published","delayReview":"on time"}' }, entries);
    await done.svc.runPass();
    expect(versions).toHaveLength(0);
    expect(done.written.some(r => r.body.verdict === 'done')).toBe(Boolean(before && after));
  }
  for (const extra of [{ publicationOnly: () => false }, { readDocument: () => ({ ok: false as const, reason: 'document-unavailable' }) }]) {
    const denied = setup({ ...deps, ...extra }, entries);
    await denied.svc.runPass();
    expect(denied.asked).toEqual([]);
  }
});

it('uses the journal on a new holder and allows changed evidence and explicit requests', async () => {
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
  const first = setup({}, entries);
  await first.svc.runPass();
  const ruling = first.written.find(w => w.type === 'wait-judgment')!;
  entries.push(rec('wait-judgment', ruling.body, 'judge'));
  const next = setup({}, entries);
  await next.svc.runPass();
  expect(next.asked).not.toContain('wait');
  expect(ruling.body.evidenceFingerprint).toMatch(/^[a-f0-9]{64}$/);
  next.svc.requestLook(KEY, 'w1');
  await next.svc.runPass();
  expect(next.asked.filter(k => k === 'wait')).toHaveLength(1);
  const changed = setup({ evidenceFor: () => [{ type: 'pr', ref: '4078', state: 'merged', changedSinceLastLook: false }] }, entries);
  await changed.svc.runPass();
  expect(changed.asked).toContain('wait');
});

it('settles a failed judge call without closing the reader block', async () => {
  const { MomentumSpendLedger } = await import('../../src/core/MomentumSpendLedger.js');
  const spend = new MomentumSpendLedger({ holder: 'judge', readUnion: () => ({ complete: true, entries: [] }), emit: () => ({ outcome: 'emitted' }), capCents: () => 120, now: () => NOW });
  spend.reserve('momentum-wait-check', 1);
  const { svc } = setup({ spend, judge: async () => { throw new Error('provider failed'); } }, []);
  await svc.probe();
  expect(spend.spentToday('momentum-judge')).toBe(1);
  expect(spend.spentToday('momentum-wait-check')).toBe(10);
});

it('reports the next UTC allowance only when the cap prevents the wait check', async () => {
  const { MomentumSpendLedger } = await import('../../src/core/MomentumSpendLedger.js');
  const spend = new MomentumSpendLedger({ holder: 'judge', readUnion: () => ({ complete: true, entries: [] }), emit: () => ({ outcome: 'emitted' }), capCents: () => 0, now: () => NOW });
  const { svc } = setup({ spend });
  expect((await svc.tick())?.skipped).toContainEqual({ what: 'wait ' + KEY + '/w1', why: 'no-spend-block', nextLookAt: '2026-11-30T00:00:00.000Z' });
});

it('reuses a conclusive step ruling until the artifact changes', async () => {
  const body = nodeBody();
  const hash = acceptanceHash(validateNodeRevision(body));
  const check = (artifactHash: string) => rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, exitCode: 0, artifactHash }, 'server');
  const entries = [rec('milestone-node', body), rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: hash, verdict: 'accepted' }, 'judge'), check('a')];
  // A done verdict closes the node. Keep it open so the digest is what suppresses the second call.
  const first = setup({ judge: async () => '{"verdict":"not-done","reason":"the merge was reverted","delayReview":"late"}' }, entries);
  await first.svc.runPass();
  const ruling = first.written.find(r => r.type === 'done-judgment')!.body;
  expect(ruling).toMatchObject({ kind: 'done', verdict: 'not-done' });
  entries.push(rec('done-judgment', ruling, 'judge'), check('a'));
  const second = setup({}, entries);
  await second.svc.runPass();
  expect(second.asked).toEqual([]);
  entries.push(check('b'));
  await second.svc.runPass();
  expect(second.asked).toEqual(['done']);
});

it('ignores inventory age and another step while the wait evidence stays unchanged', async () => {
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
  const options = (ageMs: number): Partial<MomentumJudgeServiceDeps> => ({
    s12GateOpen: () => true, s12bGateOpen: () => true,
    s12: {
      inventory: async () => ({ at: NOW, items: [], machines: [{ machineId: 'away', ok: false, ageMs, lead: true, services: [], joinedAt: null }], couldNotRead: [] }),
      awayHold: () => ({ held: false, machines: [], expired: [] }),
    },
  });
  const initial = setup(options(60_000), entries);
  await initial.svc.runPass();
  entries.push(rec('wait-judgment', initial.written.find(w => w.type === 'wait-judgment')!.body, 'judge'));
  for (const age of [660_000, 1_260_000]) {
    const later = setup(options(age), entries);
    await later.svc.runPass();
    expect(later.asked).not.toContain('wait');
    entries.push(rec('milestone-node', nodeBody({ nodeId: 'another', title: 'Independent step' })));
  }
});

it('waits for both sources after a lease move before comparing a settled ruling', async () => {
  const evidence = [{ type: 'pr', ref: '4078' }, { type: 'pr', ref: '4079' }];
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', { ...waitBody(), evidence })];
  const read = (state: string | null) => setup({ evidenceFor: () => evidence.map((e, i) =>
    ({ ...e, state: i ? state : 'open', readAttempted: !i || state !== null, changedSinceLastLook: true })) }, entries);
  const first = read('open');
  await first.svc.runPass();
  entries.push(rec('wait-judgment', first.written.find(w => w.type === 'wait-judgment')!.body, 'judge'));
  const partial = read(null);
  await partial.svc.runPass();
  expect(partial.asked).not.toContain('wait');
  const complete = read('merged');
  await complete.svc.runPass();
  expect(complete.asked).toContain('wait');
});

it('renews a dependency once when its rolling deadline is reached', async () => {
  let now = NOW;
  const entries = [rec('milestone-node', nodeBody({ dependsOn: ['telegram:999:upstream'] }))];
  const { svc, asked } = setup({
    now: () => now, evidenceFor: () => [],
    write: row => {
      if (row.type === 'wait-judgment') {
        const r = rec(row.type, row.body, 'judge');
        entries.push({ ...r, data: { ...r.data, hlc: { physical: now, logical: 0, node: 'm1' } } });
      }
      return { outcome: 'emitted' };
    },
  }, entries);
  for (const [offset, count] of [[0, 1], [86_399_999, 1], [86_400_000, 2], [86_400_001, 2]]) {
    now = NOW + offset;
    await svc.runPass();
    expect(asked.filter(k => k === 'wait')).toHaveLength(count);
  }
});

it('a failed source cannot veto a changed live source', async () => {
  const evidence = [{ type: 'pr', ref: '4078' }, { type: 'pr', ref: '4079' }];
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', { ...waitBody(), evidence })];
  const read = (state: string) => setup({ evidenceFor: () => evidence.map((e, i) =>
    ({ ...e, state: i ? null : state, readAttempted: true, changedSinceLastLook: !i })) }, entries);
  const first = read('open');
  await first.svc.runPass();
  entries.push(rec('wait-judgment', first.written.find(w => w.type === 'wait-judgment')!.body, 'judge'));
  const next = read('merged');
  await next.svc.runPass();
  expect(next.asked.filter(k => k === 'wait')).toHaveLength(1);
});

it('keeps three free unreadable looks after a settled ruling', async () => {
  let now = NOW;
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
  const first = setup({ judge: async () => '{"dispositions":{"n1":"blocks"},"category":"internal-turn","reason":"running","recheckAt":"2026-11-29T01:01:00Z"}' }, entries);
  await first.svc.runPass();
  entries.push(rec('wait-judgment', first.written.find(w => w.type === 'wait-judgment')!.body, 'judge'));
  const next = setup({ now: () => now, evidenceFor: () => [{ type: 'pr', ref: '4078', state: null, changedSinceLastLook: false, readAttempted: true }] }, entries);
  for (let i = 0; i < 3; i++) {
    now += 1_800_000;
    await next.svc.runPass();
    const w = next.written.filter(r => r.type === 'wait-judgment')[i];
    expect(w.body.couldNotCheck).toBe('evidence-unreadable');
    entries.push(rec('wait-judgment', w.body, 'judge'));
  }
  expect(next.asked).not.toContain('wait');
});

it('a scheduled crossing changes the question just once and survives a refused reservation', async () => {
  let now = NOW;
  let funds = true;
  const entries = [rec('milestone-node', nodeBody()), rec('momentum-wait', waitBody())];
  const { svc, asked, written } = setup({
    spend: { reserve: () => funds, charge: () => {} },
    now: () => now,
    lastPass: () => null,
  }, entries);
  await svc.runPass();
  const first = written.find(r => r.type === 'wait-judgment')!;
  entries.push(rec('wait-judgment', { ...first.body, recheckAt: new Date(NOW + 60_000).toISOString() }, 'judge'));
  now += 59_999;
  await svc.runPass();
  funds = false;
  now += 1;
  await svc.runPass();
  expect(asked.filter(k => k === 'wait')).toHaveLength(1);
  funds = true;
  await svc.runPass();
  const second = written.filter(r => r.type === 'wait-judgment')[1];
  expect(second.body.evidenceFingerprint).not.toBe(first.body.evidenceFingerprint);
  entries.push(rec('wait-judgment', second.body, 'judge'));
  now += 1;
  await svc.runPass();
  expect(asked.filter(k => k === 'wait')).toHaveLength(2);
});
