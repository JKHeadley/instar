import { describe, expect, it } from 'vitest';
import { signerKeyHashOf, type MachineSigner } from '../../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign } from '../../../src/core/MachineIdentity.js';
import { pairTerminalExited } from '../../../src/localVerify/peerSlots.js';
import type { PeerResult, PeerStatus, RemoteMarker } from '../../../src/localVerify/peer.js';
import { requestDigest, signPeerResult, verifyPeerResult } from '../../../src/localVerify/peerResultSignature.js';
import { record } from '../../helpers/operatorQueueHarness.js';

const keys = generateSigningKeyPair();
const machineId = 'm_worker';
const signerKeyHash = signerKeyHashOf(keys.publicKey);
const signer: MachineSigner = {
  machineId: () => machineId, signerKeyHash: () => signerKeyHash,
  sign: payload => ({ machineId, signerKeyHash, sig: sign(payload, keys.privateKey) }),
};

function fixture(slotId: 0 | 1, outcome: 'failure' | 'success' | 'error' = 'success') {
  const attempt = { id: 'a'.repeat(32), leaseEpoch: 7, coordinatorMachineId: 'm_coordinator' };
  const r = record({ machineId, attempt, outcome });
  const { pr, headSha, baseSha, baseRefName, verifierVersion, policyHash } = r;
  const dispatched = { pr, headSha, baseSha, baseRefName, verifierVersion, policyHash };
  const digest = requestDigest({ ...dispatched, slotId, leaseEpoch: 7, attemptId: attempt.id, coordinatorMachineId: attempt.coordinatorMachineId });
  const marker: RemoteMarker = {
    machineId, attemptId: attempt.id, slotId, leaseEpoch: 7, dispatched,
    requestDigest: digest, sentAt: Date.parse(r.startedAt) - 100, state: 'accepted',
  };
  const body = { record: r, slotId, requestDigest: digest };
  const raw = { ...body, sig: signPeerResult(signer, body) };
  const authenticated = verifyPeerResult(raw, { peerMachineId: machineId, requestDigest: digest, slotId },
    (id, hash) => id === machineId && hash === signerKeyHash ? { status: 'ok', publicKeyPem: keys.publicKey } : { status: 'unknown' },
    Date.parse(r.finishedAt)) === null;
  const done = { state: 'done' as const, slotId, record: r, raw };
  const sibling = { attemptId: 'b'.repeat(32), pr: pr + 1 };
  const status: PeerStatus = {
    verifierVersion, policyHash, inFlight: sibling, slotBusy: true,
    slots: [{ slotId, busy: true, inFlight: null, vacant: true },
      { slotId: slotId === 0 ? 1 : 0, busy: true, inFlight: sibling }],
  };
  return { status, marker, done, authenticated };
}

describe('pair terminal evidence and exact worker exit', () => {
  it.each([0, 1] as const)('allows a verified terminal on slot %i while its sibling is busy', slot => {
    for (const outcome of ['failure', 'success', 'error'] as const) {
      const { status, marker, done, authenticated } = fixture(slot, outcome);
      expect(authenticated).toBe(true);
      // HTTP returns the digest inside raw. Direct worker answers carry it at top level.
      expect(pairTerminalExited(status, marker, JSON.parse(JSON.stringify(done)), authenticated)).toBe(true);
      expect(pairTerminalExited(status, { ...marker, state: 'sending' }, { state: 'done', ...done.raw }, authenticated)).toBe(true);
    }
  });

  it('keeps a lost send or unsuccessful cancellation disputed despite a vacant snapshot', () => {
    const { status, marker, done } = fixture(1);
    const unresolved: Array<PeerResult | null> = [null, { state: 'unknown' }, { state: 'running', slotId: 1 }];
    for (const answer of unresolved) expect(pairTerminalExited(status, marker, answer, true)).toBe(false);
    const idle = { ...status, slotBusy: false, inFlight: null,
      slots: status.slots!.map(s => ({ slotId: s.slotId, busy: false, inFlight: null, vacant: true as const })) };
    expect(pairTerminalExited(idle, marker, null, true)).toBe(false);
    expect(pairTerminalExited(idle, marker, done, true)).toBe(true);
    expect(pairTerminalExited(status, marker, done, false)).toBe(false);
    expect(pairTerminalExited(null, marker, done, true)).toBe(false);
  });

  it('rejects substituted identities, mismatched wire evidence and legacy attempts', () => {
    const { status, marker, done } = fixture(0);
    const changed = { ...done.record, attempt: { ...done.record.attempt!, id: 'd'.repeat(32) } };
    for (const m of [{ ...marker, slotId: undefined }, { ...marker, machineId: 'm_other' },
      { ...marker, leaseEpoch: 8 }, { ...marker, requestDigest: undefined },
      { ...marker, requestDigest: 'c'.repeat(64) }, { ...marker, attemptId: 'b'.repeat(32) }]) {
      expect(pairTerminalExited(status, m, done, true)).toBe(false);
    }
    const wrong: PeerResult[] = [
      { ...done, slotId: 1 }, { ...done, raw: { ...done.raw, slotId: 1 } },
      { ...done, raw: { ...done.raw, requestDigest: undefined } },
      { ...done, requestDigest: 'c'.repeat(64) },
      { ...done, record: changed }, { ...done, raw: { ...done.raw, record: changed } },
      { ...done, record: changed, raw: { ...done.raw, record: changed } },
    ];
    for (const answer of wrong) expect(pairTerminalExited(status, marker, answer, true)).toBe(false);
  });

  it('requires a complete matching observation with positive vacancy on the correct slot', () => {
    const { status, marker, done } = fixture(1);
    const [own, other] = status.slots!;
    const running = { attemptId: marker.attemptId, pr: done.record.pr };
    const insufficient: PeerStatus[] = [
      { ...status, enabled: false }, { ...status, verifierVersion: 'other' }, { ...status, policyHash: 'other' },
      { ...status, slotBusy: false }, { ...status, inFlight: null }, { ...status, inFlight: running }, { ...status, slots: [own] }, { ...status, slots: [own, own] },
      { ...status, slots: [{ ...own, vacant: undefined }, other] },
      { ...status, slots: [{ ...own, inFlight: running }, other] },
      { ...status, slots: [own, { ...other, inFlight: running }] },
    ];
    for (const s of insufficient) expect(pairTerminalExited(s, marker, done, true)).toBe(false);
  });
});
