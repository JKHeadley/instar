import fs from 'node:fs';
import { vi, onTestFinished, describe, expect, it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createTempProject } from '../../helpers/setup.js';
import { record } from '../../helpers/operatorQueueHarness.js';
import type { RemoteMarker } from '../../../src/localVerify/peer.js';
import { requestDigest, signPeerResult } from '../../../src/localVerify/peerResultSignature.js';
import { signerKeyHashOf, type MachineSigner } from '../../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign } from '../../../src/core/MachineIdentity.js';
import { join } from 'node:path';
import { PairCredit } from '../../../src/localVerify/pairCredit.js';

const bind = { coordinator:'studio', machineId:'m5', leaseEpoch:8,
  policyHash:'a'.repeat(64), verifierVersion:'verifier' };
function fixture() {
  const { dir, cleanup } = createTempProject();
  onTestFinished(cleanup);
  const read = () => new PairCredit(dir, () => {});
  const install = () => mkdirSync(join(dir,'pair-credit'));
  const permit = (fields:object={}) => writeFileSync(join(dir,'pair-credit','permission.json'),
    JSON.stringify({...bind, activationId:'first', generation:1, repairs:[], enabled:true, ...fields}));
  return { read, permit, install, dir };
}
describe('bounded pair permission', () => {
  it('distinguishes absent activation from an unreadable active permission', () => {
    const { read, install, permit } = fixture();
    expect(read().active).toBe(false);
    install();
    expect(read().active).toBe(true);
    expect(read().permit(bind)).toBeNull();
    permit();
    expect(read().permit(bind)?.generation).toBe(1);
  });
  it('rechecks every outstanding repair, activation and lease', () => {
    const { read, install, permit } = fixture();
    install();
    const journal = read();
    permit({repairs:[1,2]});
    expect(journal.permit(bind)).toBeNull();
    permit({repairs:[2],generation:2});
    expect(read().permit(bind)).toBeNull();
    permit({generation:3});
    expect(journal.permit(bind)?.generation).toBe(3);
    expect(journal.permit({...bind,leaseEpoch:9})).toBeNull();
    permit({enabled:false});
    expect(read().permit(bind)).toBeNull();
  });
});

const keys = generateSigningKeyPair();
const signerKeyHash = signerKeyHashOf(keys.publicKey);
const signer: MachineSigner = {
  machineId: () => bind.machineId, signerKeyHash: () => signerKeyHash,
  sign: payload => ({ machineId: bind.machineId, signerKeyHash, sig: sign(payload, keys.privateKey) }),
};
function planned(n = 1) {
  const { machineId, leaseEpoch, policyHash, verifierVersion, coordinator } = bind;
  const mainSha = 'a'.repeat(40);
  const cars = [n * 2, n * 2 + 1].map(pr => ({ pr, headSha: pr.toString(16).repeat(40) }));
  const prefix = cars.map((car, i) => ({
    ...car, baseSha: i ? 'b'.repeat(40) : mainSha,
    tree: (i ? 'e' : 'd').repeat(40), commit: (i ? 'c' : 'b').repeat(40),
  }));
  const plan = { mainSha, cars, prefix, leaseHolder: coordinator, leaseEpoch, policyHash, verifierVersion };
  function marker(slotId: 0 | 1): RemoteMarker {
    const car = cars[slotId];
    const dispatched = {
      ...car, policyHash, verifierVersion, baseRefName: 'main', baseSha: slotId ? cars[0].headSha : mainSha,
      ...(slotId ? { stackPin: { basePr: cars[0].pr, baseHeadSha: cars[0].headSha, headSha: car.headSha,
        observedMainSha: mainSha, train: plan } } : {}),
    };
    const attemptId = car.headSha.slice(0, 32);
    return { machineId, leaseEpoch, attemptId, dispatched, slotId, sentAt: 100 + slotId,
      state: slotId ? 'sending' : 'accepted',
      requestDigest: requestDigest({ ...dispatched, attemptId, leaseEpoch, slotId, coordinatorMachineId: coordinator }) };
  }
  return [plan, marker(0), marker(1)] as const;
}

function result(m: RemoteMarker, seconds: number, outcome: 'success' | 'failure' = 'success') {
  const { machineId, attemptId, slotId, requestDigest: digest } = m;
  const { pr, headSha, baseSha, policyHash, verifierVersion } = m.dispatched;
  const epoch = Date.parse('2026-12-21T00:00:00.000Z');
  const r = record({ machineId, pr, headSha, baseSha, policyHash, verifierVersion, outcome,
    attempt: { id: attemptId, coordinatorMachineId: bind.coordinator, leaseEpoch: m.leaseEpoch },
    mergeTree: (slotId ? 'e' : 'd').repeat(40),
    startedAt: new Date(epoch + (slotId ? 15000 : 0)).toISOString(),
    finishedAt: new Date(epoch + seconds * 1000).toISOString() });
  const body = { record: r, slotId, requestDigest: digest };
  return { state: 'done' as const, ...body, raw: { ...body, sig: signPeerResult(signer, body) } };
}

function configured() {
  const f = fixture();
  f.install();
  f.permit();
  return { ...f, journal: f.read() };
}

describe('durable pair openings', () => {
  it('does not let an old prediction bypass a new repair or a later resume', () => {
    const { journal, permit } = configured();
    const p = journal.permit(bind)!;
    permit({ generation: 2, repairs: [123] });
    expect(journal.reserve(p, ...planned())).toBeNull();
    permit({ generation: 3 });
    expect(journal.reserve(p, ...planned())).toBeNull();
    const fresh = journal.permit(bind)!;
    const r = journal.reserve(fresh, ...planned())!;
    permit({ generation: 4, repairs: [456] });
    expect(journal.arm(r, fresh)).toBe(false);
  });

  it('records that no request left when a repair arrives while syncing the send marker', () => {
    const { journal, read, permit } = configured();
    const p = journal.permit(bind)!;
    const r = journal.reserve(p, ...planned())!;
    const sync = fs.fsyncSync;
    const spy = vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(fd => {
      sync(fd);
      permit({ generation: 2, repairs: [456] });
    });
    try {
      expect(journal.arm(r, p)).toBe(false);
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
    const restored = read();
    expect(restored.outcome(restored.latest!).childNotSent).toBe(true);
    expect(restored.uncertain(r.child.dispatched.pr)).toBe(false);
    expect(restored.uncertain(r.parent.dispatched.pr)).toBe(true);
    expect(restored.arm(restored.latest!, p)).toBe(false);
  });

  it('retains the original result when the live queue replaces its attempt', () => {
    const { journal, read } = configured();
    const p = journal.permit(bind)!;
    const r = journal.reserve(p, ...planned())!;
    expect(journal.arm(r, p)).toBe(true);
    const answer = result(r.parent, 1000);
    expect(journal.terminal(r, r.parent, answer)).toBe(true);
    answer.record.attempt = { ...answer.record.attempt!, id: '9'.repeat(32) };
    expect(journal.terminal(r, r.child, result(r.child, 1020))).toBe(true);
    const restored = read();
    expect(restored.unreadable).toBe(false);
    expect(restored.outcome(restored.latest!).parentProof?.record.attempt?.id).toBe(r.parent.attemptId);
  });

  it('preserves an interrupted spend and never arms its restored marker', () => {
    const { journal, read } = configured();
    const p = journal.permit(bind)!;
    expect(journal.reserve(p, ...planned())?.opening).toBe(1);
    const restored = read();
    expect(restored.latest?.opening).toBe(1);
    expect(restored.permit(bind)).toBeNull();
    expect(restored.arm(restored.latest!, p)).toBe(false);
  });

  it('rejects orphan and torn journal entries without issuing a new grant', () => {
    const { dir, read } = configured();
    const folder = join(dir, 'pair-credit');
    writeFileSync(join(folder, 'outcome-1.json'), '{}');
    expect(read().unreadable).toBe(true);
    writeFileSync(join(folder, 'reservation-1.json'), '{');
    expect(read().permit(bind)).toBeNull();
  });

  it('refuses duplicate slots and an answer for a different request', () => {
    const { journal } = configured();
    const p = journal.permit(bind)!;
    const [plan, a, b] = planned();
    expect(journal.reserve(p, plan, a, { ...b, slotId: a.slotId })).toBeNull();
    const r = journal.reserve(p, plan, a, b)!;
    expect(journal.arm(r, p)).toBe(true);
    expect(journal.arm(r, p)).toBe(false);
    expect(journal.terminal(r, b, result({ ...b, requestDigest: 'c'.repeat(64) }, 900))).toBe(false);
    expect(journal.outcome(r).child).toBeUndefined();
  });

  it('keeps a genuine failure and the timing stop across a restart', () => {
    const { journal, read } = configured();
    const p = journal.permit(bind)!;
    const r = journal.reserve(p, ...planned())!;
    expect(journal.arm(r, p)).toBe(true);
    expect(journal.terminal(r, r.child, result(r.child, 1900))).toBe(true);
    expect(journal.terminal(r, r.parent, result(r.parent, 2072, 'failure'))).toBe(true);
    expect(journal.finish(r, 'fallback', 'parent-failed')).toBe(true);
    const restored = read();
    expect(restored.outcome(restored.latest!)).toMatchObject({
      parent: { outcome: 'failure' }, disposition: 'fallback', elapsedMs: 2072000, stopped: 'serial-cutoff',
    });
    expect(restored.permit(bind)).toBeNull();
  });

  it('retiring an obsolete fallback requires both terminals and preserves a failure and stop at boot', () => {
    const { journal, read } = configured();
    const p = journal.permit(bind)!;
    const r = journal.reserve(p, ...planned())!;
    expect(journal.arm(r, p)).toBe(true);
    expect(journal.terminal(r, r.child, result(r.child, 1900))).toBe(true);
    expect(journal.finish(r, 'fallback', 'changed-tree')).toBe(true);
    expect(journal.finish(r, 'obsolete', 'confirmed-head-replaced')).toBe(false);
    expect(journal.terminal(r, r.parent, result(r.parent, 2072, 'failure'))).toBe(true);
    expect(journal.finish(r, 'obsolete', 'confirmed-head-replaced')).toBe(true);
    const restored = read();
    expect(restored.outcome(restored.latest!)).toMatchObject({
      parent: { outcome: 'failure' }, disposition: 'obsolete', elapsedMs: 2072000, stopped: 'serial-cutoff',
    });
    expect(restored.finish(restored.latest!, 'fallback', 'stale-restored-stack')).toBe(false);
    expect(restored.permit(bind)).toBeNull();
  });

  it('spends at most three openings, including after reloading the journal', () => {
    const { journal, read } = configured();
    for (const n of [1, 2, 3]) {
      const p = journal.permit(bind)!;
      const r = journal.reserve(p, ...planned(n))!;
      expect(r.opening).toBe(n);
      expect(journal.arm(r, p)).toBe(true);
      expect(journal.terminal(r, r.parent, result(r.parent, 1000))).toBe(true);
      expect(journal.terminal(r, r.child, result(r.child, 1010))).toBe(true);
      expect(journal.permit(bind)).toBeNull();
      expect(journal.finish(r, 'credited', 'exact')).toBe(true);
    }
    expect(journal.permit(bind)).toBeNull();
    const restored = read();
    expect(restored.latest?.opening).toBe(3);
    expect(restored.permit(bind)).toBeNull();
  });
});

it('links one solo result to a retired ordered failure across restart and keeps the opening spent', () => {
  const { dir } = fixture();
  const directory = join(dir, 'ordered-credit');
  mkdirSync(directory);
  writeFileSync(join(directory, 'permission.json'), JSON.stringify({ ...bind, activationId: 'isolated',
    generation: 1, enabled: true, repairs: [], orderedPeerId: 'second', predecessors: 1 }));
  const open = () => new PairCredit(dir, () => {}, () => 500, { maxOpenings: 1, maxElapsedMs: 60000 });
  const journal = open();
  const [plan, a, b] = planned();
  a.endpointDigest = '1'.repeat(64);
  b.endpointDigest = '2'.repeat(64);
  b.machineId = 'second';
  const grant = journal.permit(bind)!;
  const row = journal.reserve(grant, plan, a, b)!;
  expect(journal.arm(row, grant)).toBe(true);
  expect(journal.terminal(row, a, result(a, 30))).toBe(true);
  expect(journal.terminal(row, b, result(b, 45, 'failure'))).toBe(true);
  expect(journal.finish(row, 'fallback', 'failed')).toBe(true);
  expect(journal.finish(row, 'fallback', 'displaced')).toBe(true);
  expect(journal.finish(row, 'credited', 'late')).toBe(false);
  const solo = { ...b, machineId: a.machineId, attemptId: '7'.repeat(32),
    dispatched: { ...b.dispatched, stackPin: undefined, baseSha: '9'.repeat(40) } };
  expect(journal.armRepeat(row, solo)).toBe(true);
  const restored = open();
  expect(restored.armRepeat(restored.latest!, solo)).toBe(false);
  expect(restored.completeRepeat(restored.latest!, result(solo, 50).record)).toBe(true);
  const again = open();
  expect(again.status()).toMatchObject({ spent: 1, disposition: 'ordinary-complete' });
  expect(again.outcome(again.latest!).repeat).toMatchObject({
    category: 'clean-repeat', actualMain: solo.dispatched.baseSha, predictedParentTree: plan.prefix[0].tree,
    speculative: { attemptId: b.attemptId }, solo: { attemptId: solo.attemptId },
  });
  expect(again.permit(bind)).toBeNull();
});

it.each(['before', 'during', 'after'] as const)('keeps one spent opening on repair priority %s armFast', when => {
  const { dir } = fixture();
  const directory = join(dir, 'ordered-credit');
  mkdirSync(directory);
  const permission = (repairs: number[]) => writeFileSync(join(directory, 'permission.json'), JSON.stringify({
    ...bind, activationId: 'priority', generation: repairs.length ? 2 : 1, enabled: true,
    repairs, orderedPeerId: 'second', predecessors: 2,
  }));
  permission([]);
  const open = () => new PairCredit(dir, () => {}, () => 500, { maxOpenings: 2, maxElapsedMs: 60000 });
  const journal = open();
  const [plan, a, b] = planned();
  a.endpointDigest = '1'.repeat(64);
  b.endpointDigest = '2'.repeat(64);
  b.machineId = 'second';
  const middle = { pr: 4, headSha: '4'.repeat(40) };
  plan.cars.splice(1, 0, middle);
  plan.prefix[1].baseSha = '7'.repeat(40);
  plan.prefix.splice(1, 0, { ...middle, baseSha: plan.prefix[0].commit, tree: '6'.repeat(40), commit: '7'.repeat(40) });
  const marker: RemoteMarker = { ...a, sentAt: 501, state: 'sending', attemptId: '4'.repeat(32),
    dispatched: { ...a.dispatched, ...middle, baseSha: '8'.repeat(40) } };
  const p = journal.permit(bind)!;
  const r = journal.reserve(p, plan, a, b)!;
  expect(journal.arm(r, p)).toBe(true);
  expect(journal.terminal(r, a, result(a, 30))).toBe(true);
  if (when === 'before') permission([77]);
  const sync = fs.fsyncSync;
  const spy = when === 'during' ? vi.spyOn(fs, 'fsyncSync').mockImplementationOnce(fd => {
    sync(fd);
    permission([77]);
  }) : undefined;
  try {
    expect(journal.armFast(r, marker)).toBe(when === 'after');
  } finally { spy?.mockRestore(); }
  if (when === 'after') permission([77]);
  expect(journal.finish(r, 'fallback', 'front-repair')).toBe(true);
  const resumed = open();
  expect(resumed.status()).toMatchObject({ spent: 1, disposition: 'fallback' });
  expect(resumed.uncertain(b.dispatched.pr)).toBe(true);
  expect(resumed.uncertain(middle.pr)).toBe(when === 'after');
  expect(resumed.armFast(resumed.latest!, marker)).toBe(false);
  expect(resumed.terminal(resumed.latest!, b, result(b, 55))).toBe(true);
  expect(resumed.finish(resumed.latest!, 'credited', 'late')).toBe(false);
  expect(resumed.permit(bind)).toBeNull();
  expect(open().status().spent).toBe(1);
});
