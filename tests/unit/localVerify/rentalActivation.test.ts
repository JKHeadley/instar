import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { createTempProject } from '../../helpers/setup.js';
import { harness, record } from '../../helpers/operatorQueueHarness.js';
import { LocalVerifyService } from '../../../src/localVerify/LocalVerifyService.js';
import { signerKeyHashOf } from '../../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign } from '../../../src/core/MachineIdentity.js';
import { installedOrderedTrial, orderedActivationCurrent } from '../../../src/localVerify/orderedActivation.js';
import { distinctWorkers, orderedWorkerReady } from '../../../src/localVerify/orderedDispatch.js';
import { PairCredit } from '../../../src/localVerify/pairCredit.js';
import type { RemoteMarker } from '../../../src/localVerify/peer.js';
import { requestDigest, signPeerResult, verifyPeerResult } from '../../../src/localVerify/peerResultSignature.js';

const binding = { coordinator: 'studio', machineId: 'm5', verifierVersion: 'vh3:' + 'f'.repeat(32),
  policyHash: 'a'.repeat(64), leaseEpoch: 8 };
const grant = { ...binding, version: 2, repeatable: true, activationId: 'next', generation: 3,
  startAt: 100, endAt: 5000000, maxElapsedMs: 3900000, maxOpenings: 5,
  localHelper: false, remoteHelperId: 'mini', predecessors: 1 as const };
const permission = { ...binding, activationId: 'next', generation: 3, predecessors: 1 as const,
  enabled: true, repairs: [], orderedPeerId: 'mini' };

function fixture() {
  const { dir, cleanup } = createTempProject();
  onTestFinished(cleanup);
  const root = join(dir, 'state', 'local-verify');
  const folder = join(root, 'ordered-credit');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const write = (delta: object = {}) => writeFileSync(join(folder, 'activation.json'),
    JSON.stringify({ ...grant, ...delta }), { mode: 0o600 });
  write();
  writeFileSync(join(folder, 'permission.json'), JSON.stringify(permission));
  const read = () => installedOrderedTrial(dir, binding.coordinator, binding.verifierVersion, binding.policyHash);
  let now = 200;
  const open = () => new PairCredit(root, () => {}, () => now, read());
  return { dir, folder, write, read, open, advance: () => { now += 100; } };
}

it('reports the loaded activation even when the file is replaced before the first opening', () => {
  const { open, write } = fixture();
  const loaded = open();
  write({ activationId: 'replacement' });
  expect(loaded.status()).toMatchObject({ activationId: 'next', spent: 0 });
  expect(open().status()).toMatchObject({ activationId: 'replacement', spent: 0 });
});

it('binds the helper, predecessor count and opening allowance to the original deployment', () => {
  const { read, write, folder } = fixture();
  const limits = read()!;
  expect(orderedActivationCurrent(folder, limits, permission, 200, 100)).toBe(true);
  for (const orderedPeerId of ['studio', 'm5', 'other'])
    expect(orderedActivationCurrent(folder, limits, { ...permission, orderedPeerId }, 200, 100)).toBe(false);
  for (const patch of [{ repeatable: false }, { predecessors: 3 }, { remoteHelperId: 'm5' },
    { remoteHelperId: 'studio' }, { remoteHelperId: undefined }, { maxOpenings: 0 }, { maxOpenings: 1.5 },
    { version: 1 }, { localHelper: true }]) {
    write(patch);
    expect(read()).toBeUndefined();
  }
  write({ localHelper: true, remoteHelperId: undefined, predecessors: 3 });
  const local = { ...permission, orderedPeerId: 'studio', predecessors: 3 as const };
  expect(orderedActivationCurrent(folder, limits, local, 200, 100)).toBe(false);
  expect(read()).toBeUndefined();
});

it('keeps only the designated rental helper for a booking check when size alone rules out full work', () => {
  const { dir, read } = fixture();
  const h = harness({ stateDir: dir });
  const service = new LocalVerifyService({ ...h.svc['cfg'], machineId: binding.coordinator,
    verifierVersion: binding.verifierVersion, policyHash: binding.policyHash },
    { ...h.seams, now: () => 201, orderedTrial: read() });
  const peers = ['m5', 'mini', 'other'].map(machineId => ({ machineId, url: 'http://' + machineId + ':4040' }));
  const small = { eligible: false, reason: 'machine-too-small', score: 0.1, smallPeerHeadroom: true };
  service.setPeerWiring({ peerFit: () => small });
  expect(service['fitPeers'](peers)).toEqual([peers[1]]);
  for (const delta of [{ smallPeerHeadroom: false }, { reason: 'memory-pressure' },
    { reason: 'machine-busy' }, { reason: 'load-unknown' }]) {
    service.setPeerWiring({ peerFit: () => ({ ...small, ...delta }) });
    expect(service['fitPeers'](peers)).toEqual([]);
  }
});

it('requires two distinct single workers and positive vacancy and signing evidence', () => {
  const peers = ['m5', 'mini'].map(machineId => ({ machineId, url: 'http://' + machineId + ':4040' }));
  expect(distinctWorkers(permission, peers)).toBeNull();
  expect(distinctWorkers(permission, peers, true)).toEqual(peers);
  expect(distinctWorkers(permission, [peers[0], { ...peers[1], slots: 2 }], true)).toBeNull();
  expect(distinctWorkers(permission, [peers[0], { ...peers[1], url: peers[0].url }], true)).toBeNull();
  const status = { ...binding, slotBusy: false, suiteVacant: true as const, inFlight: null, signerKeyHash: 'k' };
  expect(orderedWorkerReady(status, permission, undefined, true)).toBe(true);
  for (const delta of [{ suiteVacant: undefined }, { signerKeyHash: undefined }, { slotBusy: true }, { slots: [] }])
    expect(orderedWorkerReady({ ...status, ...delta }, permission, undefined, true)).toBe(false);
  const [, , mini] = planned(1);
  const active = { ...mini, state: 'accepted' as const };
  const running = { ...status, slotBusy: true, suiteVacant: undefined,
    inFlight: { attemptId: active.attemptId, pr: active.dispatched.pr } };
  expect(orderedWorkerReady(running, permission, active, true)).toBe(false);
  expect(orderedWorkerReady(running, { ...permission, machineId: 'mini' }, active, true)).toBe(true);
});

function planned(n: number) {
  const { leaseEpoch, policyHash, verifierVersion, coordinator } = binding;
  const mainSha = 'a'.repeat(40);
  const cars = [n * 2, n * 2 + 1].map(pr => ({ pr, headSha: pr.toString(16).padStart(40, '0') }));
  const prefix = cars.map((car, i) => ({ ...car, baseSha: i ? 'b'.repeat(40) : mainSha,
    tree: (i ? 'e' : 'd').repeat(40), commit: (i ? 'c' : 'b').repeat(40) }));
  const plan = { mainSha, cars, prefix, leaseHolder: coordinator, leaseEpoch, policyHash, verifierVersion };
  function marker(i: number): RemoteMarker {
    const car = cars[i];
    const dispatched = { ...car, policyHash, verifierVersion, baseRefName: 'main',
      baseSha: i ? cars[0].headSha : mainSha, ...(i ? { stackPin: { basePr: cars[0].pr,
        baseHeadSha: cars[0].headSha, headSha: car.headSha, observedMainSha: mainSha, train: plan } } : {}) };
    const attemptId = car.headSha.slice(-32);
    return { machineId: i ? 'mini' : 'm5', attemptId, sentAt: n * 100 + i, leaseEpoch,
      endpointDigest: (i ? '2' : '1').repeat(64), dispatched, state: i ? 'sending' : 'accepted',
      requestDigest: requestDigest({ ...dispatched, attemptId, leaseEpoch, coordinatorMachineId: coordinator }) };
  }
  return [plan, marker(0), marker(1)] as const;
}

const keys = new Map(['m5', 'mini'].map(id => [id, generateSigningKeyPair()] as const));
function answer(m: RemoteMarker) {
  const { pr, headSha, baseSha, policyHash, verifierVersion } = m.dispatched;
  const { machineId } = m;
  const key = keys.get(machineId)!;
  const signerKeyHash = signerKeyHashOf(key.publicKey);
  const body = { requestDigest: m.requestDigest!, record: record({ machineId, pr, headSha, baseSha,
    policyHash, verifierVersion, mergeTree: (machineId === 'mini' ? 'e' : 'd').repeat(40),
    attempt: { id: m.attemptId, coordinatorMachineId: 'studio', leaseEpoch: m.leaseEpoch } }) };
  const sig = signPeerResult({ machineId: () => machineId, signerKeyHash: () => signerKeyHash,
    sign: payload => ({ machineId, signerKeyHash, sig: sign(payload, key.privateKey) }) }, body);
  return { state: 'done' as const, ...body, raw: { ...body, sig } };
}

it('serializes five openings across restarts and never republishes a spent claim', () => {
  const { open, advance } = fixture();
  for (let n = 1; n <= grant.maxOpenings; n++) {
    const journal = open();
    const p = journal.permit(binding)!;
    expect(p).toEqual(permission);
    const [plan, a, b] = planned(n);
    expect(journal.reserve(p, plan, a, { ...b, slotId: 0 })).toBeNull();
    const row = journal.reserve(p, plan, a, b)!;
    expect(row.opening).toBe(n);
    expect(journal.arm(row, p)).toBe(true);
    expect(journal.permit(binding)).toBeNull();
    expect(journal.terminal(row, b, { ...answer(b), raw: undefined })).toBe(false);
    const tampered = answer(b);
    expect(journal.terminal(row, b, { ...tampered, record: { ...tampered.record, mergeTree: '0'.repeat(40) } })).toBe(false);
    expect(journal.terminal(row, b, answer(b))).toBe(true);
    expect(journal.claimOrdered(row)).toBe(false);
    expect(journal.terminal(row, a, answer(a))).toBe(true);
    expect(journal.finish(row, 'credited', 'missing-claim')).toBe(false);
    const stale = open();
    expect(journal.claimOrdered(row)).toBe(true);
    expect(stale.claimOrdered(stale.latest!)).toBe(false);
    const restored = open();
    expect(restored.claimOrdered(restored.latest!)).toBe(false);
    expect(restored.permit(binding)).toBeNull();
    expect(restored.recheck((proof, marker) => verifyPeerResult(proof.raw!,
      { peerMachineId: marker.machineId, requestDigest: marker.requestDigest! },
      id => ({ status: 'ok', publicKeyPem: keys.get(id)!.publicKey }), 200) === null)).toBe(true);
    expect(restored.finish(restored.latest!, 'credited', 'journaled')).toBe(true);
    advance();
  }
  expect(open().status()).toMatchObject({ spent: 5, disposition: 'credited' });
  expect(open().permit(binding)).toBeNull();
});

it('keeps armed attempts fenced after the grant changes and cannot revive them', () => {
  const { open, write, read } = fixture();
  const journal = open();
  const row = journal.reserve(permission, ...planned(1))!;
  expect(journal.arm(row, permission)).toBe(true);
  write({ maxOpenings: 6, activationId: 'replacement' });
  expect(read()?.recoveryOnly).toBe(true);
  const recovered = open();
  expect(recovered.status().activationId).toBe('next');
  expect(recovered.uncertain(row.child.dispatched.pr)).toBe(true);
  expect(recovered.status().disposition).toBe('fallback');
  write();
  expect(open().permit(binding)).toBeNull();
});

it('cannot claim again when a restart sees the pre-claim outcome beside a spent claim', () => {
  const { open, folder } = fixture();
  const journal = open();
  const row = journal.reserve(permission, ...planned(1))!;
  expect(journal.arm(row, permission)).toBe(true);
  expect(journal.terminal(row, row.parent, answer(row.parent))).toBe(true);
  expect(journal.terminal(row, row.child, answer(row.child))).toBe(true);
  const before = JSON.stringify(journal.outcome(row));
  expect(journal.claimOrdered(row)).toBe(true);
  writeFileSync(join(folder, 'outcome-1.json'), before);
  const restored = open();
  expect(restored.unreadable).toBe(false);
  expect(restored.claimOrdered(restored.latest!)).toBe(false);
  expect(restored.permit(binding)).toBeNull();
});

it.each(['claim-only', 'appended', 'conflict'] as const)('recovers a peer publication after %s without another append', phase => {
  const { dir, open, read } = fixture();
  const journal = open();
  const row = journal.reserve(permission, ...planned(1))!;
  expect(journal.arm(row, permission)).toBe(true);
  const parent = answer(row.parent);
  const child = answer(row.child);
  expect(journal.terminal(row, row.parent, parent)).toBe(true);
  expect(journal.terminal(row, row.child, child)).toBe(true);
  expect(journal.claimOrdered(row)).toBe(true);
  const h = harness({ stateDir: dir });
  const service = new LocalVerifyService({ ...h.svc['cfg'], machineId: binding.coordinator,
    verifierVersion: binding.verifierVersion, policyHash: binding.policyHash },
    { ...h.seams, now: () => 201, orderedTrial: read() });
  service['peerKeyLookupFactory'] = () => (id, hash) => {
    const key = keys.get(id);
    return key && hash === signerKeyHashOf(key.publicKey)
      ? { status: 'ok', publicKeyPem: key.publicKey } : { status: 'unknown' };
  };
  const lines = [parent.record];
  if (phase !== 'claim-only') lines.push(phase === 'appended' ? child.record : { ...child.record, nodeVersion: 'v99' });
  const text = lines.map(record => JSON.stringify({ v: 1, source: 'peer', writtenAt: record.finishedAt, record }) + '\n').join('');
  writeFileSync(service.journalPath, text);
  service['reconcileLocalPublication']();
  service['reconcileLocalPublication']();
  expect(readFileSync(service.journalPath, 'utf8')).toEqual(text);
  expect(service['pairs'].unreadable).toBe(phase === 'conflict');
  if (phase === 'appended') {
    expect(service.signedImportProvenance(child.record).qualifies).toBe(true);
    expect(readFileSync(service.signedImportProofsPath, 'utf8').trim().split('\n')).toHaveLength(1);
    expect(open().status().disposition).toBe('credited');
  } else {
    expect(service.signedImportProvenance(child.record).qualifies).toBe(false);
    expect(open().status().disposition).toBe(phase === 'claim-only' ? 'fallback' : null);
  }
});
