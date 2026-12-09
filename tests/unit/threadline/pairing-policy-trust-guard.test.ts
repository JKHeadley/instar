/**
 * The direction-aware trust guard of the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md, enforcement item 2).
 *
 * Every write that grants or raises authority calls the injected guard first, in the same
 * synchronous call, and writes nothing when it throws. Tightening writes (revoke, downgrade,
 * decline, demote, block, replicated revoke) never call it. Each raising method is tested on both
 * sides: allowed while the guard allows, refused (and nothing written) while it refuses.
 *
 * Real AgentTrustManager on a real temp dir, real Ed25519 keys. The guard is a plain function that
 * throws the real MachinePairingPolicyRefusal; one test also covers the default (peek) guard over
 * real policy files.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { MachinePairingPolicyRefusal, isMachinePairingPolicyRefusal, pairingPolicyPaths } from '../../../src/threadline/MachineLocalPairingPolicy.js';
import {
  guardPairingInviteStore,
  guardInviteTrust,
  peekPairingPolicyGuard,
  INVITE_STORE_RAISING_METHODS,
  INVITE_TRUST_RAISING_METHODS,
} from '../../../src/threadline/pairingPolicyGuard.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const peer = () => {
  const key = generateIdentityKeyPair().publicKey.toString('hex');
  return { key, fp: key.slice(0, 32) };
};
const OWN = 'f'.repeat(32);

let dir: string;
let refusing: boolean;
let calls: string[];
const guard = (action: string): void => {
  calls.push(action);
  if (refusing) throw new MachinePairingPolicyRefusal(action, 'file');
};
const tm = () => new AgentTrustManager({ stateDir: dir, pairingPolicyGuard: guard });

function expectRefused(fn: () => unknown, action: string): void {
  let thrown: unknown = null;
  try { fn(); } catch (err) { thrown = err; }
  expect(isMachinePairingPolicyRefusal(thrown)).toBe(true);
  expect((thrown as MachinePairingPolicyRefusal).action).toBe(action);
}

function pending(t: AgentTrustManager, p: { key: string; fp: string }, pairingId = 'pid-1'): void {
  expect(t.recordPendingVerification(p.fp, {
    pairingId, peerIdentityPub: p.key, sasWords: Array.from({ length: 12 }, (_, i) => `w${i}`), sasFingerprint: 'sasfp', ownFp: OWN,
  })).toBe(true);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'policy-trust-guard-'));
  refusing = false;
  calls = [];
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-policy-trust-guard.test.ts' });
});

describe('AgentTrustManager raising writes: allowed, then refused with nothing written', () => {
  it('setTrustLevelByFingerprint: a raise (new or existing profile) is refused; a downgrade is allowed', () => {
    const t = tm(); const p = peer(); const q = peer();
    expect(t.setTrustLevelByFingerprint(p.fp, 'trusted', 'user-granted', 'ok')).toBe(true);
    refusing = true;
    expectRefused(() => t.setTrustLevelByFingerprint(q.fp, 'verified', 'user-granted', 'new'), 'trust.setTrustLevelByFingerprint');
    expect(t.getProfileByFingerprint(q.fp)).toBeNull(); // no first-contact profile written
    expectRefused(() => t.setTrustLevelByFingerprint(p.fp, 'autonomous', 'user-granted', 'raise'), 'trust.setTrustLevel:raise');
    expect(t.getProfileByFingerprint(p.fp)!.level).toBe('trusted');
    expect(t.setTrustLevelByFingerprint(p.fp, 'untrusted', 'user-granted', 'revoke')).toBe(true);
    expect(t.getProfileByFingerprint(p.fp)!.level).toBe('untrusted');
    // A revoke of an unknown fingerprint (untrusted) never calls the guard.
    calls = [];
    expect(t.setTrustLevelByFingerprint(q.fp, 'untrusted', 'user-granted', 'revoke unknown')).toBe(true);
    expect(calls).toEqual([]);
  });

  it('setTrustLevel (by name): a raise is refused; a same-level or lower change is allowed', () => {
    const t = tm();
    expect(t.setTrustLevel('scout', 'verified', 'user-granted', 'ok')).toBe(true);
    refusing = true;
    expectRefused(() => t.setTrustLevel('scout', 'trusted', 'user-granted'), 'trust.setTrustLevel:raise');
    expectRefused(() => t.setTrustLevel('ghost', 'verified', 'user-granted'), 'trust.setTrustLevel');
    expect(t.getProfile('ghost')).toBeNull();
    expect(t.setTrustLevel('scout', 'untrusted', 'user-granted', 'down')).toBe(true);
  });

  it('recordPendingVerification (pin) is refused', () => {
    const t = tm();
    pending(t, peer());
    refusing = true;
    const q = peer();
    expectRefused(() => pending(t, q), 'trust.recordPendingVerification');
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
  });

  it('markMutualVerified (confirm) is refused; the pairing stays pending', () => {
    const t = tm(); const p = peer();
    pending(t, p);
    refusing = true;
    expectRefused(() => t.markMutualVerified(p.fp, { pairingId: 'pid-1', operatorConfirm: true, ownFp: OWN }), 'trust.markMutualVerified');
    expect(t.getProfileByFingerprint(p.fp)!.pairingState).toBe('pending-verification');
    refusing = false;
    expect(t.markMutualVerified(p.fp, { pairingId: 'pid-1', operatorConfirm: true, ownFp: OWN })).toBe(true);
  });

  it('markVerificationFailed (deny) is allowed under refuse', () => {
    const t = tm(); const p = peer();
    pending(t, p);
    refusing = true;
    calls = [];
    expect(t.markVerificationFailed(p.fp, 'words did not match')).toBe(true);
    expect(calls).toEqual([]);
  });

  it('recordInviteAccepted and markInviteVerified (invite pins) are refused', () => {
    const t = tm(); const p = peer(); const q = peer();
    expect(t.recordInviteAccepted(p.fp, { peerIdentityPub: p.key })).toBe(true);
    refusing = true;
    expectRefused(() => t.recordInviteAccepted(q.fp, { peerIdentityPub: q.key }), 'trust.recordInviteAccepted');
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
    expectRefused(() => t.markInviteVerified(p.fp, { peerIdentityPub: p.key, via: 'finish' }), 'trust.markInviteVerified');
    expect(t.getProfileByFingerprint(p.fp)!.pairingState).toBe('invite-accepted');
    // Demoting the invite pairing only tightens.
    expect(() => t.demoteInvitePairing(p.fp, 'not them')).not.toThrow();
  });

  it('recordPeerAck (receipt) is refused', () => {
    const t = tm(); const p = peer();
    pending(t, p);
    expect(t.recordPeerAck(p.fp, 'pid-1')).toBe(true);
    const q = peer();
    pending(t, q, 'pid-2');
    refusing = true;
    expectRefused(() => t.recordPeerAck(q.fp, 'pid-2'), 'trust.recordPeerAck');
    expect(t.getProfileByFingerprint(q.fp)!.peerAcked).not.toBe(true);
  });

  it('inheritReplicatedVerification is refused before any profile is created; the replicated revoke still applies', () => {
    const t = tm(); const p = peer(); const q = peer();
    expect(t.inheritReplicatedVerification(p.fp, { peerIdentityPub: p.key, verifiedOnMachine: 'm_a' })).toBe(true);
    refusing = true;
    expectRefused(() => t.inheritReplicatedVerification(q.fp, { peerIdentityPub: q.key, verifiedOnMachine: 'm_a' }), 'trust.inheritReplicatedVerification');
    expect(t.getProfileByFingerprint(q.fp)).toBeNull();
    calls = [];
    expect(t.revokeInheritedVerification(p.fp, { keys: new Set([p.key]), unkeyed: false })).toBe(true);
    expect(calls).toEqual([]);
    expect(t.getProfileByFingerprint(p.fp)!.peerIdentityPub).toBeUndefined();
  });

  it('markEncryptedSeen is refused only when it would set the mark', () => {
    const t = tm(); const p = peer(); const q = peer();
    t.recordInviteAccepted(p.fp, { peerIdentityPub: p.key });
    t.recordInviteAccepted(q.fp, { peerIdentityPub: q.key });
    expect(t.markEncryptedSeen(p.fp, p.key)).toBe(true);
    refusing = true;
    calls = [];
    expect(t.markEncryptedSeen(p.fp, p.key)).toBe(true); // already set: no write, no guard
    expect(calls).toEqual([]);
    expectRefused(() => t.markEncryptedSeen(q.fp, q.key), 'trust.markEncryptedSeen');
    expect(t.getProfileByFingerprint(q.fp)!.encryptedSeenAt).toBeUndefined();
  });

  it('mergeEncryptedSeen is refused only when it would change the mark', () => {
    const t = tm(); const p = peer();
    t.recordInviteAccepted(p.fp, { peerIdentityPub: p.key });
    expect(t.mergeEncryptedSeen(p.fp, p.key, '2026-12-01T00:00:00.000Z')).toBe(true);
    refusing = true;
    calls = [];
    expect(t.mergeEncryptedSeen(p.fp, p.key, '2026-12-05T00:00:00.000Z')).toBe(false); // later: unchanged
    expect(calls).toEqual([]);
    expectRefused(() => t.mergeEncryptedSeen(p.fp, p.key, '2026-11-01T00:00:00.000Z'), 'trust.mergeEncryptedSeen');
    expect(t.getProfileByFingerprint(p.fp)!.encryptedSeenAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('unblockOperation is refused when it would lift a block; blockOperation is allowed', () => {
    const t = tm();
    t.setTrustLevel('scout', 'verified', 'user-granted');
    refusing = true;
    expect(() => t.blockOperation('scout', 'spawn')).not.toThrow();
    expect(t.getProfile('scout')!.blockedOperations).toContain('spawn');
    expectRefused(() => t.unblockOperation('scout', 'spawn'), 'trust.unblockOperation');
    expect(t.getProfile('scout')!.blockedOperations).toContain('spawn');
    expect(() => t.unblockOperation('scout', 'not-blocked')).not.toThrow();
    refusing = false;
    t.unblockOperation('scout', 'spawn');
    expect(t.getProfile('scout')!.blockedOperations).not.toContain('spawn');
  });

  it('reads stay available under refuse', () => {
    const t = tm(); const p = peer();
    t.setTrustLevelByFingerprint(p.fp, 'trusted', 'user-granted');
    refusing = true;
    calls = [];
    expect(t.listProfiles().length).toBe(1);
    expect(t.getTrustLevelByFingerprint(p.fp)).toBe('trusted');
    t.readAuditTrail(5);
    expect(calls).toEqual([]);
  });
});

describe('the default guard (no injected guard) reads the real policy and never writes', () => {
  it('a never-enrolled host allows; a refuse policy file refuses; nothing is written by the read', () => {
    const t = new AgentTrustManager({ stateDir: dir });
    const p = peer();
    expect(t.setTrustLevelByFingerprint(p.fp, 'verified', 'user-granted')).toBe(true);
    const paths = pairingPolicyPaths(dir);
    fs.mkdirSync(paths.machineDir, { recursive: true });
    fs.writeFileSync(paths.policy, JSON.stringify({ schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 't', setAt: '2026-12-08T00:00:00Z' }));
    const q = peer();
    expect(() => t.setTrustLevelByFingerprint(q.fp, 'verified', 'user-granted')).toThrow(MachinePairingPolicyRefusal);
    expect(fs.existsSync(paths.localDir)).toBe(false);
    expect(() => peekPairingPolicyGuard(dir)('x')).toThrow(MachinePairingPolicyRefusal);
  });
});

describe('guard proxies handed to the invite engine', () => {
  it('the invite store: every raising method refused, finish refused, reject and reads pass', () => {
    const seen: string[] = [];
    const store = {
      add: () => seen.push('add'), recordApprovedAccept: () => seen.push('approve'), markUsed: () => seen.push('used'),
      markAcceptFinished: () => seen.push('finished'), markDecided: (_iid: string, d: string) => seen.push(`decided:${d}`),
      revoke: () => { seen.push('revoke'); return true; }, list: () => ['x'],
    };
    refusing = true;
    const g = guardPairingInviteStore(store as never, guard) as unknown as typeof store;
    for (const m of INVITE_STORE_RAISING_METHODS) {
      expect(() => (g as unknown as Record<string, () => unknown>)[m]()).toThrow(MachinePairingPolicyRefusal);
    }
    expect(() => g.markDecided('i', 'finished')).toThrow(MachinePairingPolicyRefusal);
    expect(g.markDecided('i', 'rejected')).toBeTruthy();
    expect(g.revoke()).toBe(true);
    expect(g.list()).toEqual(['x']);
    expect(seen).toEqual(['decided:rejected', 'revoke']);
  });

  it('the invite trust: pins and a bare unpin refused; reads pass', () => {
    const seen: string[] = [];
    const trust = {
      recordInviteAccepted: () => seen.push('accept'), markInviteVerified: () => seen.push('verify'), unpin: () => seen.push('unpin'),
      getProfileByFingerprint: () => ({ fp: 'x' }),
    };
    refusing = true;
    const g = guardInviteTrust(trust as never, guard) as unknown as typeof trust;
    for (const m of INVITE_TRUST_RAISING_METHODS) {
      expect(() => (g as unknown as Record<string, () => unknown>)[m]()).toThrow(MachinePairingPolicyRefusal);
    }
    expect(g.getProfileByFingerprint()).toEqual({ fp: 'x' });
    expect(seen).toEqual([]);
    refusing = false;
    g.recordInviteAccepted();
    expect(seen).toEqual(['accept']);
  });
});
