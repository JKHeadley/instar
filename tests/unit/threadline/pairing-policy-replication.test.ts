/**
 * Pairing replication under the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md, enforcement item 2, Replication).
 *
 * On a refusing host (or while the catch-up flag is set) a replicated GRANT is refused and skipped;
 * a replicated REVOCATION still applies. The catch-up flag is committed BEFORE the pass reports the
 * skip, and when that commit fails the pass reports `catchUpPending` (the records stay
 * unacknowledged: the next pass re-reads them). Real AgentTrustManager, real replicated record
 * builders; the policy gate is a recording fake so the order of calls can be checked.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import {
  REPLICATED_PAIRING_STATE,
  buildThreadlinePairingRecordData,
  deriveThreadlinePairingRecordKey,
  type MergedPairingView,
  type PairingRevocation,
} from '../../../src/core/ThreadlinePairingReplicatedStore.js';
import type { HlcTimestamp } from '../../../src/core/HybridLogicalClock.js';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import {
  applyReplicatedPairingInheritance,
  createPairingReplicationWiring,
  machinePolicyReplicationGate,
  recordPairingRetentionGap,
  type ReplicationPolicyGate,
  type RefusedReplicatedGrant,
} from '../../../src/threadline/pairingReplicationWiring.js';
import type { CatchUpCommitResult } from '../../../src/threadline/MachineLocalPairingPolicy.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const PEER_A = 'm_peer_a';
const GATE_ON = { multiMachine: { stateSync: { threadlinePairing: { enabled: true, dryRun: true } } } };

const peer = () => {
  const key = generateIdentityKeyPair().publicKey.toString('hex');
  return { key, fp: key.slice(0, 32) };
};
const hlc = (physical: number, node: string, logical = 0): HlcTimestamp => ({ physical, logical, node });
function view(p: { key: string; fp: string }, origin = PEER_A): MergedPairingView {
  const data = buildThreadlinePairingRecordData({
    result: { peerFp: p.fp, peerIdentityPub: p.key, state: REPLICATED_PAIRING_STATE, verifiedAt: '2026-10-01T12:00:00.000Z', verifiedOnMachine: origin },
    hlc: hlc(1000, origin), origin,
  })!;
  return { recordKey: data.recordKey as string, origin, data, conflicted: false };
}
const revokeOf = (p: { key: string; fp: string }): Map<string, PairingRevocation> =>
  new Map([[deriveThreadlinePairingRecordKey(p.fp)!, { keys: new Set([p.key]), unkeyed: false }]]);

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'policy-replication-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-policy-replication.test.ts' }); });

describe('applyReplicatedPairingInheritance with refuseGrants', () => {
  it('without the callback (never-enrolled host) the grant is inherited as today', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const p = peer();
    expect(applyReplicatedPairingInheritance([view(p)], t)).toMatchObject({ inherited: 1 });
    expect(t.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
    expect(t.getProfileByFingerprint(p.fp)!.peerIdentityPub).toBe(p.key);
  });

  it('with the callback the grant is refused, reported with its source machine, and nothing is written', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const p = peer();
    const refused: RefusedReplicatedGrant[] = [];
    const s = applyReplicatedPairingInheritance([view(p)], t, new Map(), new Map(), (g) => refused.push(g));
    expect(s).toMatchObject({ inherited: 0, policyRefused: 1 });
    expect(refused).toEqual([{ peerFp: p.fp, kind: 'inherit', sourceMachine: PEER_A }]);
    expect(t.getProfileByFingerprint(p.fp)).toBeNull();
  });

  it('a replicated revocation still applies in the same refusing pass', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const p = peer(); const q = peer();
    applyReplicatedPairingInheritance([view(p)], t);
    expect(t.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
    const refused: RefusedReplicatedGrant[] = [];
    const s = applyReplicatedPairingInheritance([view(q)], t, revokeOf(p), new Map(), (g) => refused.push(g));
    expect(s.revoked).toBe(1);
    expect(t.getProfileByFingerprint(p.fp)!.peerIdentityPub).toBeUndefined();
    expect(refused.map((g) => g.peerFp)).toEqual([q.fp]);
  });
});

describe('createPairingReplicationWiring with the policy gate', () => {
  function wiring(t: AgentTrustManager, views: MergedPairingView[], gate: ReplicationPolicyGate, revoked = new Map<string, PairingRevocation>(), logs: string[] = []) {
    return createPairingReplicationWiring({
      config: GATE_ON,
      trust: t,
      readState: () => ({ views, revoked }),
      alreadyPublishedInvite: () => false,
      log: (m) => logs.push(m),
      policy: gate,
    })!;
  }
  const okCommit = (): CatchUpCommitResult => ({ ok: true, committed: true, result: null as never });

  it('refusing host: the flag is committed BEFORE the pass reports the skip; grants skipped, revocations applied', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const p = peer(); const q = peer();
    applyReplicatedPairingInheritance([view(p)], t); // inherited earlier, before the enrollment
    const order: string[] = [];
    let flag = false;
    const gate: ReplicationPolicyGate = {
      read: () => { order.push('read'); return { refusing: true, catchUpRequired: flag }; },
      setCatchUpRequired: () => { order.push('commit-flag'); flag = true; return okCommit(); },
    };
    const logs: string[] = [];
    const s = wiring(t, [view(q)], gate, revokeOf(p), logs).applyNow();
    order.push('pass-returned');
    expect(order).toEqual(['read', 'commit-flag', 'pass-returned']);
    expect(s).toMatchObject({ policyRefused: 1, revoked: 1 });
    expect(s.catchUpPending).toBeUndefined();
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
    expect(t.getProfileByFingerprint(p.fp)!.peerIdentityPub).toBeUndefined();
    expect(logs.some((l) => l.includes('refused and skipped') && l.includes(PEER_A))).toBe(true);
  });

  it('a failed flag commit leaves the records unacknowledged: catchUpPending, retried next pass, never applied', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const q = peer();
    let attempts = 0;
    const gate: ReplicationPolicyGate = {
      read: () => ({ refusing: true, catchUpRequired: false }),
      setCatchUpRequired: () => { attempts++; return attempts === 1 ? { ok: false, reason: 'disk full', result: null } : okCommit(); },
    };
    const w = wiring(t, [view(q)], gate);
    const first = w.applyNow();
    expect(first).toMatchObject({ policyRefused: 1, catchUpPending: true });
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
    const second = w.applyNow();
    expect(attempts).toBe(2);
    expect(second.catchUpPending).toBeUndefined();
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
  });

  it('flag set after the policy relaxed: grants stay paused, the flag is not re-committed', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const q = peer();
    let commits = 0;
    const gate: ReplicationPolicyGate = {
      read: () => ({ refusing: false, catchUpRequired: true }),
      setCatchUpRequired: () => { commits++; return okCommit(); },
    };
    const s = wiring(t, [view(q)], gate).applyNow();
    expect(s.policyRefused).toBe(1);
    expect(commits).toBe(0);
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
  });

  it('allowing host, no flag: inherited as today', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const q = peer();
    const gate: ReplicationPolicyGate = { read: () => ({ refusing: false, catchUpRequired: false }), setCatchUpRequired: okCommit };
    const s = wiring(t, [view(q)], gate).applyNow();
    expect(s.inherited).toBe(1);
    expect(s.policyRefused).toBeUndefined();
  });

  it('a gate read that throws fails closed (grants paused)', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const q = peer();
    const gate: ReplicationPolicyGate = { read: () => { throw new Error('boom'); }, setCatchUpRequired: okCommit };
    const s = wiring(t, [view(q)], gate).applyNow();
    expect(s.policyRefused).toBe(1);
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
  });
});

describe('server gate helpers', () => {
  it('machinePolicyReplicationGate maps an enforcement read and forwards the commit', () => {
    const calls: string[] = [];
    const g = machinePolicyReplicationGate('/sd', {
      enforce: (sd) => { calls.push(`enforce:${sd}`); return { pairing: 'refuse', catchUp: { replicationCatchUpRequired: false } }; },
      setCatchUpRequired: (sd) => { calls.push(`commit:${sd}`); return { ok: true, committed: true, result: null as never }; },
    });
    expect(g.read()).toEqual({ refusing: true, catchUpRequired: false });
    expect(g.setCatchUpRequired().ok).toBe(true);
    expect(calls).toEqual(['enforce:/sd', 'commit:/sd']);
  });

  it('recordPairingRetentionGap records only on a restricted host, with the oldest retained seq as the revocation cursor', () => {
    const recorded: unknown[] = [];
    const rec = (gap: unknown): CatchUpCommitResult => { recorded.push(gap); return { ok: true, committed: true, result: null as never }; };
    expect(recordPairingRetentionGap(() => false, rec, { fromSeq: 5, toSeq: 9, oldestRetainedSeq: 10 })).toBeNull();
    expect(recorded).toEqual([]);
    expect(recordPairingRetentionGap(() => true, rec, { fromSeq: 5, toSeq: 9, oldestRetainedSeq: 10, mainCursor: 4 })?.ok).toBe(true);
    expect(recorded).toEqual([{ fromSeq: 5, toSeq: 9, revocationCursor: 10, mainCursor: 4 }]);
    recordPairingRetentionGap(() => { throw new Error('x'); }, rec, { fromSeq: 1, toSeq: 2, oldestRetainedSeq: 3 });
    expect(recorded).toHaveLength(2); // fail closed: unreadable counts as restricted
  });
});
