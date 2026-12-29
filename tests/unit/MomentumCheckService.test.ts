import { describe, it, expect, vi } from 'vitest';
import { MomentumCheckService, nodeOrigins, lastResultAt, couldNotBackoffMs, type CheckServiceDeps } from '../../src/core/MomentumCheckService.js';
import { MomentumCommandRunner } from '../../src/core/MomentumCommandRunner.js';
import { acceptanceHash, validateNodeRevision } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const NOW = Date.parse('2026-11-29T02:00:00Z');
let t = 0;
const rec = (recordType: string, body: Record<string, unknown>, writerRole = 'project-session', origin = 'm-self'): MomentumUnionEntry => ({ origin, data: { recordType, writerRole, conversationKey: KEY, body, recordKey: `${recordType}:${++t}`, hlc: { physical: 1_700_000_000_000 + t, logical: 0, node: origin }, op: 'put' } });
const nodeBody = (check: Record<string, unknown>) => ({ conversationKey: KEY, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] });
const accepted = (body: Record<string, unknown>) => rec('done-judgment', { kind: 'accept-check', nodeId: 'n1', acceptanceHash: acceptanceHash(validateNodeRevision(body)), verdict: 'accepted' }, 'judge');

function runner(onRun: () => void = () => {}, now: () => number = () => NOW, failureWrite?: string) {
  return new MomentumCommandRunner({
    selfMachineId: 'm-self', ownsConversation: () => failureWrite === undefined,
    boundSession: () => ({ cwd: '/work/p', framework: 'claude-code', envAllowlist: [] }),
    workspaceAllowed: () => true, resolveInTree: (c, r) => `${c}/${r}`, toolBin: (c, tool) => `${c}/node_modules/.bin/${tool}`,
    withTestSlot: async (_l, _n, run) => run(), execute: async () => { onRun(); return { exitCode: 0, timedOut: false, output: '', report: '{"numTotalTests":1}' }; },
    hashFile: () => 'h', scrub: (s) => s, writeResult: () => ({ outcome: failureWrite ?? 'emitted' }), processEnv: {}, now,
  });
}

function svc(entries: MomentumUnionEntry[], over: Partial<CheckServiceDeps> = {}) {
  const written: Array<Record<string, unknown>> = [];
  const s = new MomentumCheckService({
    enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries }), runner: runner(),
    readPr: async () => ({ ok: true, state: 'merged', fingerprint: 'MERGED:abc', terminal: true }),
    readCiRun: async () => ({ ok: true, state: 'in_progress', fingerprint: 'in_progress' }),
    writeServerResult: (_k, b) => { written.push(b); return { outcome: 'emitted' }; }, now: () => NOW, ...over,
  });
  return { s, written };
}

describe('MomentumCheckService', () => {
  it('runs a command check only after the judge accepted it, on the origin machine', async () => {
    const body = nodeBody({ type: 'command', spec: JSON.stringify(['npx', 'vitest', 'run', 'tests/unit/a.test.ts']), artifact: 'src/a.ts' });
    let runs = 0;
    expect((await svc([rec('milestone-node', body)], { runner: runner(() => runs++) }).s.tick())!.ran).toBe(0);
    expect(runs).toBe(0);
    await svc([rec('milestone-node', body), accepted(body)], { runner: runner(() => runs++) }).s.tick();
    expect(runs).toBe(1);
    // A node another machine wrote is that machine's to run.
    let other = 0;
    await svc([rec('milestone-node', body, 'project-session', 'm-other'), accepted(body)], { runner: runner(() => other++) }).s.tick();
    expect(other).toBe(0);
  });

  it('a settled result stops reruns until the session asks', async () => {
    const body = nodeBody({ type: 'command', spec: JSON.stringify(['npx', 'vitest', 'run', 'tests/unit/a.test.ts']), artifact: 'src/a.ts' });
    const hash = acceptanceHash(validateNodeRevision(body));
    let runs = 0;
    const entries = [rec('milestone-node', body), accepted(body), rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, outcome: 'passed' }, 'origin-runner')];
    const { s } = svc(entries, { runner: runner(() => runs++), now: () => NOW + 3_600_000 });
    await s.tick();
    expect(runs).toBe(0);
    s.request(KEY, 'n1');
    await s.tick();
    expect(runs).toBe(1);
  });

  it('the lease holder reads PR merges; a running CI run is not a result yet', async () => {
    const pr = nodeBody({ type: 'pr-merged', spec: '4081' });
    const prRun = svc([rec('milestone-node', pr), accepted(pr)]);
    await prRun.s.tick();
    expect(prRun.written[0]).toMatchObject({ passed: true, outcome: 'passed', artifactHash: 'MERGED:abc' });
    const ci = nodeBody({ type: 'ci-green', spec: '123' });
    const ciRun = svc([rec('milestone-node', ci), accepted(ci)]);
    await ciRun.s.tick();
    expect(ciRun.written).toEqual([]);
    const notHolder = svc([rec('milestone-node', pr), accepted(pr)], { holdsLease: () => false });
    await notHolder.s.tick();
    expect(notHolder.written).toEqual([]);
  });

  it('caps automatic retries at four hours and logs only a newly stored wait', async () => {
    const pr = nodeBody({ type: 'pr-merged', spec: '1' });
    const entries = [rec('milestone-node', pr), accepted(pr)];
    const readPr = async () => ({ ok: false as const, reason: 'reader-error' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await svc(entries, { readPr, writeServerResult: () => ({ outcome: 'refused' }) }).s.tick();
      expect(log).not.toHaveBeenCalled();
      const { s, written } = svc(entries, { readPr });
      await s.tick();
      const result = rec('check-result', written[0], 'server');
      result.data.hlc = { physical: NOW, logical: 0, node: 'm-self' };
      entries.push(result);
      await s.tick();
      expect(log.mock.calls).toEqual([[`[MomentumCheckService] Project check ${KEY} n1 could not run. Automatic retry waits until ${new Date(NOW + 30 * 60_000).toISOString()}.`]]);
    } finally {
      log.mockRestore();
    }
    expect([0, 1, 2, 3, 4, 5, 100].map(n => couldNotBackoffMs(n) / 60_000)).toEqual([0, 30, 60, 120, 240, 240, 240]);
  });

  it('leaves the contact address out of the project wait line', async () => {
    const conversationKey = 'whatsapp:15550100123';
    const pr = { ...nodeBody({ type: 'pr-merged', spec: '1' }), conversationKey };
    const entries = [rec('milestone-node', pr), accepted(pr)];
    for (const entry of entries) entry.data.conversationKey = conversationKey;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await svc(entries, { readPr: async () => ({ ok: false, reason: 'reader-error' }) }).s.tick();
      expect(log.mock.calls).toEqual([[`[MomentumCheckService] Project check n1 could not run. Automatic retry waits until ${new Date(NOW + 30 * 60_000).toISOString()}.`]]);
    } finally {
      log.mockRestore();
    }
  });

  it('a check with no reader is couldn’t-check; owner-confirms is never run here', async () => {
    const doc = nodeBody({ type: 'doc-published', spec: 'doc-1' });
    const d = svc([rec('milestone-node', doc), accepted(doc)]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await d.s.tick();
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
    expect(d.written[0]).toMatchObject({ outcome: 'couldnt-check', reason: 'no-reader:doc-published' });
    const oc = nodeBody({ type: 'owner-confirms', spec: 'x' });
    const o = svc([rec('milestone-node', oc), accepted(oc)]);
    await o.s.tick();
    expect(o.written).toEqual([]);
  });

  it('does nothing when off or when the union is incomplete', async () => {
    expect(await svc([], { enabled: () => false }).s.tick()).toBeNull();
    expect(await svc([], { readUnion: () => ({ complete: false, entries: [], reason: 'x' }) }).s.tick()).toBeNull();
  });
});

describe('helpers', () => {
  it('finds the origin of the newest node revision', () => {
    const body = nodeBody({ type: 'pr-merged', spec: '1' });
    expect(nodeOrigins([rec('milestone-node', body, 'project-session', 'm-a'), rec('milestone-node', body, 'project-session', 'm-b')], KEY).get('n1')).toBe('m-b');
  });
  it('a couldn’t-check result is not settled', () => {
    const r = lastResultAt([rec('check-result', { nodeId: 'n1', acceptanceHash: 'h', passed: false, outcome: 'couldnt-check' }, 'origin-runner')], KEY, 'n1', 'h');
    expect(r.settledAt).toBeNull();
    expect(r.anyAt).not.toBeNull();
  });
});

describe('review fixes', () => {
  const cmd = () => nodeBody({ type: 'command', spec: JSON.stringify(['npx', 'vitest', 'run', 'tests/unit/a.test.ts']), artifact: 'src/a.ts' });
  it('logs a wait only if the command runner stores its failure', async () => {
    const body = cmd();
    const entries = [rec('milestone-node', body), accepted(body)];
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await svc(entries, { runner: runner(undefined, undefined, 'refused') }).s.tick();
      expect(log).not.toHaveBeenCalled();
      await svc(entries, { runner: runner(undefined, undefined, 'emitted') }).s.tick();
      expect(log.mock.calls).toEqual([[`[MomentumCheckService] Project check ${KEY} n1 could not run. Automatic retry waits until ${new Date(NOW + 30 * 60_000).toISOString()}.`]]);
    } finally {
      log.mockRestore();
    }
  });
  it('a request made inside the 30-minute floor is kept, not lost', async () => {
    const body = cmd();
    const hash = acceptanceHash(validateNodeRevision(body));
    let runs = 0;
    const result = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, outcome: 'passed' }, 'origin-runner');
    const entries = [rec('milestone-node', body), accepted(body), result];
    const at = Number((result.data.hlc as { physical: number }).physical);
    let now = at + 5 * 60_000;
    const { s } = svc(entries, { runner: runner(() => runs++, () => now), now: () => now });
    s.request(KEY, 'n1');
    await s.tick(); // inside the floor (the result was just written): not due, request kept
    expect(runs).toBe(0);
    now = at + 3_600_000;
    const later = svc(entries, { runner: runner(() => runs++, () => now), now: () => now });
    later.s.request(KEY, 'n1');
    await later.s.tick();
    expect(runs).toBe(1);
  });
  it('couldn’t-check backs off instead of looping', async () => {
    const body = cmd();
    const hash = acceptanceHash(validateNodeRevision(body));
    let runs = 0;
    const cnc = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, outcome: 'couldnt-check', reason: 'no-bound-session' }, 'origin-runner');
    const { s } = svc([rec('milestone-node', body), accepted(body), cnc], { runner: runner(() => runs++), now: () => Number((cnc.data.hlc as { physical: number }).physical) + 10 * 60_000 });
    await s.tick();
    expect(runs).toBe(0);
  });
  it('a check with no reader is recorded once per revision', async () => {
    const doc = nodeBody({ type: 'doc-published', spec: 'doc-1' });
    const hash = acceptanceHash(validateNodeRevision(doc));
    const prior = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, outcome: 'couldnt-check', reason: 'no-reader:doc-published' }, 'server');
    const d = svc([rec('milestone-node', doc), accepted(doc), prior], { now: () => NOW + 48 * 3_600_000 });
    await d.s.tick();
    expect(d.written).toEqual([]);
  });

  describe('metric-reached', () => {
    const body = nodeBody({ type: 'metric-reached', spec: 'gate#0123456789abcdef' });
    function setupMeasured() {
      expect(() => validateNodeRevision(body)).not.toThrow();
      const hash = acceptanceHash(validateNodeRevision(body));
      const ready = [rec('milestone-node', body), accepted(body)];
      const metric = (state: string, newestAt: number | null = null, ok = true) => ({ readMetric: { read: () => (ok ? { ok: true as const, state, fingerprint: 'reading-1' } : { ok: false as const, reason: state }), newestAt: () => newestAt } });
      const couldNot = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, outcome: 'couldnt-check', reason: 'metric-stale:gate' }, 'server');
      const failedAt = Number((couldNot.data.hlc as { physical: number }).physical);
      const run = async (over: Partial<CheckServiceDeps>, entries = ready) => { const x = svc(entries, over); await x.s.tick(); return x.written; };
      return { hash, ready, metric, couldNot, failedAt, run };
    }

    it('writes one passed when reached, nothing while still on its way, and only on the lease holder', async () => {
      const { metric, run } = setupMeasured();
      const asked: unknown[] = [];
      expect(await run({ readMetric: { read: (n) => { asked.push(n); return { ok: true, state: 'reached', fingerprint: 'reading-1' }; }, newestAt: () => null } })).toEqual([expect.objectContaining({ passed: true, outcome: 'passed', artifactHash: 'reading-1' })]);
      expect(asked).toEqual([{ conversationKey: KEY, nodeId: 'n1', spec: 'gate#0123456789abcdef' }]);
      expect(await run(metric('not-reached'))).toEqual([]);
      expect(await run({ ...metric('reached'), holdsLease: () => false })).toEqual([]);
    });
    it('a pass nobody ruled on is written again for a newer reading, so an expired one doesn\'t hold the node; after a ruling it isn\'t', async () => {
      const { hash, ready, metric, run } = setupMeasured();
      const pass = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, passed: true, outcome: 'passed', artifactHash: 'reading-0' }, 'server');
      const at = Number((pass.data.hlc as { physical: number }).physical);
      const soon = { now: () => at + 60_000 };
      expect(await run({ ...metric('reached', at), ...soon }, [...ready, pass])).toEqual([]);
      expect(await run({ ...metric('reached', at + 1), ...soon }, [...ready, pass])).toEqual([expect.objectContaining({ passed: true, artifactHash: 'reading-1' })]);
      for (const [verdict, n] of [['not-done', 0], ['couldnt-check', 1]] as const) {
        const ruling = rec('done-judgment', { kind: 'done', nodeId: 'n1', acceptanceHash: hash, verdict }, 'judge');
        expect(await run({ ...metric('reached', at + 5), ...soon }, [...ready, pass, ruling])).toHaveLength(n);
      }
    });
    it('what can\'t be told is couldn\'t-check with its reason, also without the metrics service', async () => {
      const { metric, run } = setupMeasured();
      expect((await run(metric('metric-stale:gate', null, false)))[0]).toMatchObject({ outcome: 'couldnt-check', reason: 'metric-stale:gate' });
      expect((await run({}))[0]).toMatchObject({ outcome: 'couldnt-check', reason: 'no-reader:metric-reached' });
    });
    it('after couldn\'t-check a newer reading is tried once at once; the same old one waits', async () => {
      const { hash, ready, metric, couldNot, failedAt, run } = setupMeasured();
      const soon = { now: () => failedAt + 60_000 };
      expect(await run({ ...metric('reached', failedAt - 1), ...soon }, [...ready, couldNot])).toEqual([]);
      expect(await run({ ...metric('reached', failedAt + 1), ...soon }, [...ready, couldNot])).toHaveLength(1);
      const again = rec('check-result', { nodeId: 'n1', acceptanceHash: hash, outcome: 'couldnt-check', reason: 'metric-stale:gate' }, 'server');
      expect(await run({ ...metric('reached', failedAt), ...soon }, [...ready, couldNot, again])).toEqual([]);
    });
  });
});

it('checks publication only after acceptance on the lease holder and respects durable results after restart', async () => {
  const body = nodeBody({ type: 'doc-published', spec: '22222222-3333-4444-8555-666666666666#2' });
  const entries = [rec('milestone-node', body)];
  const readDocument = vi.fn(() => ({ ok: true as const, state: 'published', fingerprint: 'revision' }));
  await svc(entries, { readDocument }).s.tick();
  entries.push(accepted(body));
  await svc(entries, { readDocument, holdsLease: () => false }).s.tick();
  expect(readDocument).not.toHaveBeenCalled();
  const a = svc(entries, { readDocument });
  await a.s.tick();
  expect(readDocument).toHaveBeenCalledWith(KEY, body.check.spec);
  expect(a.written).toEqual([expect.objectContaining({ outcome: 'passed', artifactHash: 'revision' })]);
  entries.push(rec('check-result', a.written[0], 'server'));
  await svc(entries, { readDocument }).s.tick();
  expect(readDocument).toHaveBeenCalledTimes(1);
});
