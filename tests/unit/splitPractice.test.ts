import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { computeInventory } from '../../src/localVerify/inventory.js';
import { joinSplitEvidence, type SplitAssignment, type SplitReport } from '../../src/localVerify/splitEvidence.js';
import { comparePractice, derivePlan, summarizePractice, originalFingerprint, practiceHost, PracticeJournal, retryFingerprint,
  type ComparisonInputs, type PracticeBoundary, type SplitPins } from '../../src/localVerify/splitPractice.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'split-practice-test' });
});
const groups: SplitAssignment[] = [
  { host: 'lead', lane: 'unit', files: ['tests/unit/a.test.ts'] },
  { host: 'peer', lane: 'integration', files: ['tests/integration/b.test.ts'] },
  { host: 'lead', lane: 'e2e', files: ['tests/e2e/c.test.ts'] },
];
const tree = groups.flatMap(a => a.files);
function report(a: SplitAssignment, fail = false): SplitReport {
  const rootDir = '/canary';
  const status = fail ? 'failed' : 'passed';
  return { host: a.host, lane: a.lane, rootDir, exitCode: fail ? 1 : 0, signal: null, seconds: 1, unhandledErrors: 0,
    json: JSON.stringify({ success: !fail, numFailedTestSuites: +fail, numPendingTestSuites: 0,
      numFailedTests: +fail, numPassedTests: +!fail, numTotalTests: 1, numPendingTests: 0, numTodoTests: 0,
      testResults: [{ name: rootDir + '/' + a.files[0], status,
        assertionResults: [{ fullName: 'canary', status, failureMessages: fail ? ['Error: canary'] : [] }] }] }) };
}
function setup(fail = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'split-canary-'));
  dirs.push(root);
  const ids = ['lead', 'peer'];
  const keys = ids.map(() => crypto.generateKeyPairSync('ed25519'));
  const pins: SplitPins = { repo: 'example/test', pr: 1, head: 'a'.repeat(40), base: 'b'.repeat(40), tree: 'c'.repeat(40),
    epoch: 1, generation: 1, expires: 100, attempt: 'attempt', verifier: 'v', policy: 'p', node: 'n', environment: 'env',
    hosts: [{host: 'lead', generation: 1, keyHash: 'lead'}, {host: 'peer', generation: 1, keyHash: 'peer'}] };
  const live = { revoked: false, time: 1, retries: 0 };
  function boundary(i: number): PracticeBoundary {
    const host = ids[i];
    return {
      now: () => live.time, current: () => pins, treePaths: () => tree, assignments: () => groups,
      journal: new PracticeJournal(path.join(root,host)),
      lookup: id => live.revoked ? {status: 'unknown'} : { status: 'ok', publicKeyPem: String(keys[ids.indexOf(id)].publicKey.export({ format:'pem', type:'spki' })) },
      signer: { machineId: () => host, signerKeyHash: () => host, sign: text => ({
        machineId: host, signerKeyHash: host, sig: crypto.sign(null, Buffer.from(text), keys[i].privateKey).toString('base64'),
      }) },
    };
  }
  const capture = (reports: SplitReport[]) => ({ reports, dirty: false, runnerErrors: 0, setupDigest: '1'.repeat(64) });
  const original = (a: SplitAssignment) => report(a, fail && a.host === 'peer');
  const host = (i: number) => practiceHost(boundary(i), {
    runOriginal: async rows => capture(rows.map(original)),
    runRetry: async g => { live.retries++; return capture([report({host:g.host,lane:g.lane,files:[g.file]})]); },
  });
  const { repo, pr, head, base, tree: merge, verifier, policy, node, environment } = pins;
  const checks = () => ({ dirty: false, skipsAdded: false, testsRemoved: false, switchedOff: false, otherGateFailure: false });
  const input: ComparisonInputs = { hosts: [host(0),host(1)], retryRule: () => 'isolation', checks,
    reference: () => ({ pins: { repo, pr, head, base, tree:merge, verifier, policy, node, environment },
      comparison: { checks: checks(), outcome: 'success',
        originalDigest: originalFingerprint(joinSplitEvidence(computeInventory(tree), groups, groups.map(original))),
        retryDigest: retryFingerprint(fail ? [{reason:'isolation',pass:1,id:'x',host:'peer',lane:'integration',file:tree[1],failedTests:['canary']}] : []),
      } }),
  };
  return { input, live, pins, root, boundary, host, run: () => comparePractice(boundary(0), input) };
}

describe('split practice with independent synthetic signers', () => {
  it('can agree once and cannot produce any ordinary effect or replay on restart', async () => {
    const f = setup();
    const receipt = await f.run();
    expect(receipt.body).toMatchObject({ mode:'practice', crediting:false, comparison:'agree' });
    f.pins.attempt = 'different';
    await expect(f.run()).rejects.toThrow();
    for (const host of ['lead','peer']) expect(fs.readdirSync(path.join(f.root,host))).toEqual(['split-practice']);
  });
  it('closes both reports before one retry and keeps original evidence', async () => {
    const f = setup(true);
    expect((await f.run()).body.comparison).toBe('agree');
    expect(f.live.retries).toBe(1);
    const dir = path.join(f.root,'lead','split-practice');
    expect(fs.readdirSync(dir).some(p => fs.readFileSync(path.join(dir,p),'utf8').includes('Error: canary'))).toBe(true);
  });
  it('classifies a durable start without a close as incomplete across restart', async () => {
    const f = setup();
    const key = [f.pins.repo, f.pins.pr, f.pins.head, f.pins.base, f.pins.generation, 'coordinator'];
    f.boundary(0).journal.write([...key,'start'], {started:true});
    expect(f.boundary(0).journal.interrupted(f.pins)).toBe(true);
    await expect(f.run()).rejects.toThrow();
    expect(f.boundary(0).journal.interrupted(f.pins)).toBe(true);
  });
  it('does not consume a grant twice or replay it on a restarted host', async () => {
    const f = setup(true);
    const peer = f.input.hosts[1];
    const execute = peer.retry;
    peer.retry = async grant => {
      const result = await execute(grant);
      await expect(execute(grant)).rejects.toThrow();
      await expect(f.host(1).retry(grant)).rejects.toThrow('grant mismatch');
      return result;
    };
    expect((await f.run()).body.comparison).toBe('agree');
    expect(f.live.retries).toBe(1);
  });
  it('gives the same decision when the peer finishes first', async () => {
    const f = setup(true);
    const normal = await f.run();
    const g = setup(true);
    const [lead,peer] = g.input.hosts;
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    const a = lead.original, b = peer.original;
    lead.original = async req => { await hold; return a(req); };
    peer.original = async req => { try { return await b(req); } finally { release(); } };
    expect((await g.run()).body).toEqual(normal.body);
  });
  it('shares one decision when two starts race', async () => {
    const f = setup(true);
    const attempts = await Promise.allSettled([f.run(), f.run()]);
    expect(attempts.filter(a => a.status === 'fulfilled')).toHaveLength(1);
    expect(f.live.retries).toBe(1);
  });
  it('reports disagreement on skipped coverage or denied retry', async () => {
    const f = setup(true);
    f.input.retryRule = () => 'deny';
    expect((await f.run()).body).toMatchObject({ comparison:'disagree', observed:{outcome:'failure'} });
    expect(f.live.retries).toBe(0);
    const g = setup();
    const prior = g.input.checks;
    g.input.checks = () => ({...prior(),skipsAdded:true});
    expect((await g.run()).body.comparison).toBe('disagree');
  });
  it.each(['tamper','lost','expired','superseded','revoked'])('refuses %s before granting retries', async fault => {
    const f = setup(true);
    const peer = f.input.hosts[1];
    const send = peer.original;
    peer.original = async req => {
      const packet = await send(req);
      if (fault === 'tamper') packet.body.reports[0].seconds++;
      if (fault === 'lost') throw new Error('canary disconnected');
      if (fault === 'expired') f.live.time = f.pins.expires;
      if (fault === 'superseded') f.pins.generation++;
      if (fault === 'revoked') f.live.revoked = true;
      return packet;
    };
    await expect(f.run()).rejects.toThrow();
    expect(f.live.retries).toBe(0);
  });
  it('rejects revocation during comparison even after a valid retry', async () => {
    const f = setup(true);
    const reference = f.input.reference;
    f.input.reference = () => { f.live.revoked = true; return reference(); };
    await expect(f.run()).rejects.toThrow('signature');
    expect(f.live.retries).toBe(1);
  });
});

describe('private practice review', () => {
  it('checks the signing key again, prevents replay and checks the independent reference', async () => {
    const f = setup();
    const b = f.boundary(0);
    const row = { plan: derivePlan(b), reference: f.input.reference() };
    const review = () => summarizePractice(b.journal, [row], b.lookup, b.now());
    expect(review().exclusions['missing-start']).toBe(1);
    await f.run();
    expect(review()).toMatchObject({crediting:false, agreements:1, consecutiveDistinctTrees:1});
    expect(() => summarizePractice(b.journal, [row, row], b.lookup, b.now())).toThrow('repeated booking');
    row.reference.comparison.outcome = 'failure';
    expect(review()).toMatchObject({disagreements:1, consecutiveDistinctTrees:0});
    f.live.revoked = true;
    expect(review().exclusions['invalid-receipt']).toBe(1);
  });
  it('keeps repeated trees and missing evidence out of the count and resets on disagreement', async () => {
    const f = setup();
    const b = f.boundary(0);
    const rows = [];
    for (const generation of [1,2,3,4]) {
      f.pins.generation = generation;
      f.pins.attempt = String(generation);
      f.input.hosts = [f.host(0), f.host(1)];
      rows.push({plan:derivePlan(b), reference:f.input.reference()});
      if (generation === 3) {
        f.input.hosts[1].original = async () => { throw new Error('lost host'); };
        await expect(f.run()).rejects.toThrow('lost host');
      } else {
        if (generation === 4) {
          const checks = f.input.checks;
          f.input.checks = () => ({...checks(), dirty:true});
        }
        await f.run();
      }
    }
    expect(summarizePractice(b.journal, rows, b.lookup, b.now())).toMatchObject({
      bookings:4, agreements:1, disagreements:1, consecutiveDistinctTrees:0,
      exclusions:{'incomplete-evidence':1,'repeated-tree':1},
    });
  });
});
