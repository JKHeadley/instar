/**
 * Tier-1 tests for MeshRpc (Multi-Machine Session Pool §L0): the recipient-bound
 * signed envelope verification + the per-command RBAC gate. Pure logic with
 * injected crypto/nonce/registry/router seams.
 */
import { describe, it, expect } from 'vitest';
import {
  signEnvelope,
  verifyEnvelope,
  checkCommandRBAC,
  acceptEnvelope,
  canonicalizeEnvelope,
  MeshRpcDispatcher,
  type MeshCommand,
  type MeshEnvelope,
  type VerifyEnvelopeDeps,
  type RbacDeps,
  type MeshRpcDispatcherDeps,
} from '../../src/core/MeshRpc.js';

// Fake crypto: a signature is `SIG(<sender>):<canonical>` — so a sig is valid
// only for the exact (sender, canonical-bytes) pair it was made for.
const fakeSignFor = (sender: string) => (canonical: string) => `SIG(${sender}):${canonical}`;
const fakeVerify = (canonical: string, signature: string, sender: string) => signature === `SIG(${sender}):${canonical}`;

function envFrom(opts: {
  sender: string;
  recipient: string;
  command: MeshCommand;
  epoch?: number;
  nonce?: string;
  timestamp?: number;
}): MeshEnvelope {
  return signEnvelope(
    {
      sender: opts.sender,
      recipient: opts.recipient,
      command: opts.command,
      epoch: opts.epoch ?? 1,
      nonce: opts.nonce ?? 'n1',
      timestamp: opts.timestamp ?? 1_000_000,
    },
    fakeSignFor(opts.sender),
  );
}

function verifyDeps(self: string, over: Partial<VerifyEnvelopeDeps> = {}): VerifyEnvelopeDeps {
  return {
    selfMachineId: self,
    verify: fakeVerify,
    isRegisteredPeer: () => true,
    seenNonce: () => false,
    now: () => 1_000_000,
    clockToleranceMs: 30_000,
    ...over,
  };
}

describe('MeshRpc — envelope verification (§L0)', () => {
  it('canonical bytes include the recipient (recipient-bound signature)', () => {
    const base = { sender: 'A', command: { type: 'capacity-report' } as MeshCommand, epoch: 1, nonce: 'n', timestamp: 1 };
    expect(canonicalizeEnvelope({ ...base, recipient: 'B' })).not.toBe(canonicalizeEnvelope({ ...base, recipient: 'C' }));
  });

  it('accepts a valid envelope addressed to this machine', () => {
    const env = envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' } });
    expect(verifyEnvelope(env, verifyDeps('B'))).toEqual({ ok: true, reason: 'ok' });
  });

  it('REJECTS a command signed for A and replayed verbatim to C (wrong-recipient)', () => {
    const envForB = envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' } });
    // Machine C receives the exact bytes signed for B.
    expect(verifyEnvelope(envForB, verifyDeps('C'))).toEqual({ ok: false, reason: 'wrong-recipient' });
  });

  it('rejects a tampered/invalid signature', () => {
    const env = { ...envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' } }), signature: 'forged' };
    expect(verifyEnvelope(env, verifyDeps('B')).reason).toBe('signature-invalid');
  });

  it('rejects an unregistered sender', () => {
    const env = envFrom({ sender: 'X', recipient: 'B', command: { type: 'capacity-report' } });
    expect(verifyEnvelope(env, verifyDeps('B', { isRegisteredPeer: () => false })).reason).toBe('unknown-sender');
  });

  it('rejects a replayed nonce', () => {
    const env = envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' } });
    expect(verifyEnvelope(env, verifyDeps('B', { seenNonce: () => true })).reason).toBe('replayed-nonce');
  });

  it('rejects a stale timestamp (outside tolerance)', () => {
    const env = envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' }, timestamp: 1_000_000 });
    expect(verifyEnvelope(env, verifyDeps('B', { now: () => 1_000_000 + 40_000 })).reason).toBe('stale-timestamp');
  });

  it('checks recipient BEFORE signature (a wrong-recipient with a bad sig still reports wrong-recipient)', () => {
    const env = { ...envFrom({ sender: 'A', recipient: 'B', command: { type: 'capacity-report' } }), signature: 'forged' };
    expect(verifyEnvelope(env, verifyDeps('C')).reason).toBe('wrong-recipient');
  });
});

describe('MeshRpc — per-command RBAC (§L0)', () => {
  function rbac(over: Partial<RbacDeps> = {}): RbacDeps {
    return { routerHolder: () => 'ROUTER', ownerOf: () => null, placementTargetOf: () => null, ...over };
  }

  it('drain (WS1.2): router → ok, non-router → drain-unauthorized — its OWN refusal reason', () => {
    const cmd = { type: 'drain', session: '13481', target: 'm_mini', ownershipEpoch: 4 } as const;
    expect(checkCommandRBAC(cmd, 'ROUTER', rbac()).ok).toBe(true);
    expect(checkCommandRBAC(cmd, 'OTHER', rbac()).reason).toBe('drain-unauthorized');
    // Even the transfer TARGET may not order a drain — only the planner (router).
    expect(checkCommandRBAC(cmd, 'm_mini', rbac()).reason).toBe('drain-unauthorized');
  });

  it('a registered machine may ask the lead about the owner\'s message; the lead\'s own record decides', () => {
    const request = { entry: 'lamp', account: 'lamp-shop', part: 'password', conversation: 'telegram:12', message: '340', purpose: 'Order the lamp' };
    expect(checkCommandRBAC({ type: 'owner-release', request, session: 'desk' }, 'OTHER', rbac()).ok).toBe(true);
  });
  it('place / transfer: router → ok, non-router → not-router', () => {
    expect(checkCommandRBAC({ type: 'place', session: 's', machine: 'm' }, 'ROUTER', rbac()).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'place', session: 's', machine: 'm' }, 'OTHER', rbac()).reason).toBe('not-router');
    expect(checkCommandRBAC({ type: 'transfer', session: 's', target: 'm' }, 'ROUTER', rbac()).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'transfer', session: 's', target: 'm' }, 'OTHER', rbac()).reason).toBe('not-router');
  });

  it('claim: placement-target → ok; router+failover → ok; anyone else → claim-unauthorized', () => {
    expect(checkCommandRBAC({ type: 'claim', session: 's', epoch: 2 }, 'TARGET', rbac({ placementTargetOf: () => 'TARGET' })).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'claim', session: 's', epoch: 2, failover: true }, 'ROUTER', rbac()).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'claim', session: 's', epoch: 2 }, 'ROUTER', rbac()).reason).toBe('claim-unauthorized'); // router but no failover + not target
    expect(checkCommandRBAC({ type: 'claim', session: 's', epoch: 2 }, 'RANDO', rbac({ placementTargetOf: () => 'TARGET' })).reason).toBe('claim-unauthorized');
  });

  it('release: current owner → ok; router+failover → ok; anyone else → release-unauthorized', () => {
    expect(checkCommandRBAC({ type: 'release', session: 's', epoch: 2 }, 'OWNER', rbac({ ownerOf: () => 'OWNER' })).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'release', session: 's', epoch: 2, failover: true }, 'ROUTER', rbac()).ok).toBe(true);
    expect(checkCommandRBAC({ type: 'release', session: 's', epoch: 2 }, 'RANDO', rbac({ ownerOf: () => 'OWNER' })).reason).toBe('release-unauthorized');
  });

  it('read/observe + secret-share: any registered peer → ok', () => {
    for (const cmd of [{ type: 'capacity-report' }, { type: 'session-status' }, { type: 'secret-share', encrypted: 'x' }] as MeshCommand[]) {
      expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac()).ok).toBe(true);
    }
  });

  it('a2a inbox delivery requires a signed registered-machine envelope before handler reach', async () => {
    const command: MeshCommand = {
      type: 'a2a-inbox-deliver', targetAgent: 'instar-codey', text: '[a2a:test]',
      topicId: 458, senderAgent: 'echo', senderBotId: '123',
    };
    expect(checkCommandRBAC(command, 'REGISTERED', rbac())).toEqual({ ok: true, reason: 'ok' });
    const env = envFrom({ sender: 'MENTOR-MACHINE', recipient: 'MENTEE-MACHINE', command });
    expect(acceptEnvelope(env, verifyDeps('MENTEE-MACHINE'), rbac())).toEqual({ ok: true, reason: 'ok' });
    expect(acceptEnvelope(env, verifyDeps('MENTEE-MACHINE', { isRegisteredPeer: () => false }), rbac()).reason).toBe('unknown-sender');
    expect(acceptEnvelope({ ...env, signature: 'forged' }, verifyDeps('MENTEE-MACHINE'), rbac()).reason).toBe('signature-invalid');
  });

  it('slice-renew (WS5.2 R7a): operator-mandate-gated with its OWN refusal — NOT the any-peer class', () => {
    const cmd: MeshCommand = {
      type: 'slice-renew', mandateId: 'M1', accountId: 'acct', requestingMachineFp: 'fp-mini', amount: 0.3, expiresAt: 9_000_000_000_000,
    };
    // No `authorizeSliceRenew` seam wired ⇒ deny-by-default (fail closed).
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac())).toEqual({ ok: false, reason: 'slice-renew-unauthorized' });
    // Seam says the mandate does NOT authorize this requester ⇒ refused.
    expect(checkCommandRBAC(cmd, 'ROGUE', rbac({ authorizeSliceRenew: () => false })).reason).toBe('slice-renew-unauthorized');
    // Seam authorizes the mandated requester ⇒ ok; the args are threaded to the gate.
    const seen: unknown[] = [];
    const ok = checkCommandRBAC(cmd, 'MANDATED', rbac({ authorizeSliceRenew: (a) => { seen.push(a); return true; } }));
    expect(ok).toEqual({ ok: true, reason: 'ok' });
    expect(seen[0]).toEqual({ sender: 'MANDATED', mandateId: 'M1', accountId: 'acct', requestingMachineFp: 'fp-mini' });
  });

  it('account-follow-me-mandate-deliver (WS5.2 R4a): gated with its OWN refusal — NOT the any-peer class', () => {
    const cmd = {
      type: 'account-follow-me-mandate-deliver',
      portable: { mandate: { id: 'MND-1' }, issuanceSignature: { alg: 'ed25519', issuerFingerprint: 'm_op', sig: 'x' } },
    } as unknown as MeshCommand;
    // No `authorizeMandateDeliver` seam wired ⇒ deny-by-default (fail closed) — proves it is NOT
    // in the any-registered-peer read class.
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac())).toEqual({ ok: false, reason: 'mandate-deliver-unauthorized' });
    // Seam refuses (feature dark / sender not the operator machine) ⇒ refused.
    expect(checkCommandRBAC(cmd, 'ROGUE', rbac({ authorizeMandateDeliver: () => false })).reason).toBe('mandate-deliver-unauthorized');
    // Seam authorizes ⇒ ok; the sender is threaded to the gate.
    const seen: unknown[] = [];
    const ok = checkCommandRBAC(cmd, 'OPERATOR', rbac({ authorizeMandateDeliver: (a) => { seen.push(a); return true; } }));
    expect(ok).toEqual({ ok: true, reason: 'ok' });
    // The command is threaded too, so the gate can recognise the configure-only shape (one-tap-unattended-repair §4).
    expect(seen[0]).toEqual({ sender: 'OPERATOR', command: cmd });
  });

  it('follow-me-action passes the same gate as the mandate: refused without it, never the any-peer class', () => {
    const cmd: MeshCommand = { type: 'follow-me-action', action: 'cancel', id: 'a1' };
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac())).toEqual({ ok: false, reason: 'mandate-deliver-unauthorized' });
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac({ authorizeMandateDeliver: () => false })).ok).toBe(false);
    expect(checkCommandRBAC(cmd, 'ACTIVE', rbac({ authorizeMandateDeliver: ({ sender }) => sender === 'ACTIVE' })).ok).toBe(true);
  });

  it('state-snapshot is read/observe class — any registered peer → ok (no router/owner role)', () => {
    // The single-origin snapshot pull is self-binding (origin === serving machine);
    // RBAC adds NO authorization beyond verifyEnvelope, exactly like the other
    // read-replication verbs (journal-sync/preferences-sync). (multi-machine-
    // replicated-store-foundation §6.1/§6.3.)
    const cmd: MeshCommand = { type: 'state-snapshot', request: { store: 'pref' } };
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac()).ok).toBe(true);
  });

  it('interrupted-move-resume is registered-peer class (the handler acts only on its own ownership record)', () => {
    const cmd: MeshCommand = { type: 'interrupted-move-resume', sessionKey: '142440', claimEpoch: 8 };
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac()).ok).toBe(true);
  });

  it('ownership-nudge is registered-peer class; an unknown sender never reaches RBAC, verifyEnvelope refuses it', () => {
    const cmd: MeshCommand = { type: 'ownership-nudge', sessionKey: '1', epoch: 2, landedAt: 3 };
    expect(checkCommandRBAC(cmd, 'ANY_PEER', rbac()).ok).toBe(true);
  });
});

describe('MeshRpc — acceptEnvelope (verify THEN rbac)', () => {
  const vd = (self: string) => verifyDeps(self);
  const rd: RbacDeps = { routerHolder: () => 'ROUTER', ownerOf: () => null, placementTargetOf: () => null };

  it('a valid envelope from a non-router issuing place is refused at the RBAC door (not-router)', () => {
    const env = envFrom({ sender: 'PEER', recipient: 'B', command: { type: 'place', session: 's', machine: 'm' } });
    expect(acceptEnvelope(env, vd('B'), rd)).toEqual({ ok: false, reason: 'not-router' });
  });

  it('an invalid envelope fails on verify before RBAC is even consulted', () => {
    const env = envFrom({ sender: 'A', recipient: 'B', command: { type: 'place', session: 's', machine: 'm' } });
    // Sent to C → wrong-recipient (verify), never reaches RBAC.
    expect(acceptEnvelope(env, vd('C'), rd).reason).toBe('wrong-recipient');
  });

  it('a router placing on a correctly-addressed envelope is accepted', () => {
    const env = envFrom({ sender: 'ROUTER', recipient: 'B', command: { type: 'place', session: 's', machine: 'm' } });
    expect(acceptEnvelope(env, vd('B'), rd)).toEqual({ ok: true, reason: 'ok' });
  });
});

describe('MeshRpc — dispatcher (receive side)', () => {
  const rd: RbacDeps = { routerHolder: () => 'ROUTER', ownerOf: () => null, placementTargetOf: () => null };

  function makeDispatcher(over: Partial<MeshRpcDispatcherDeps> = {}) {
    const recorded: string[] = [];
    const rejected: Array<{ type: string; reason: string }> = [];
    const handled: Array<{ type: string; sender: string }> = [];
    const d = new MeshRpcDispatcher({
      verify: verifyDeps('B'),
      rbac: rd,
      recordNonce: (s: string, n: string) => recorded.push(`${s}:${n}`),
      onReject: (e: MeshEnvelope, reason: string) => rejected.push({ type: e.command.type, reason }),
      handlers: {
        'capacity-report': (_c: MeshCommand, sender: string) => { handled.push({ type: 'capacity-report', sender }); return { load: 1 }; },
        place: (_c: MeshCommand, sender: string) => { handled.push({ type: 'place', sender }); return { placed: true }; },
      },
      ...over,
    });
    return { d, recorded, rejected, handled };
  }

  it('admits a holder request from an active sibling exactly once', async () => {
    const used = new Set<string>();
    let active = true;
    let calls = 0;
    const { d } = makeDispatcher({
      verify: verifyDeps('B', { isRegisteredPeer: s => active && s === 'A', seenNonce: (_, n) => used.has(n) }),
      recordNonce: (_, n) => used.add(n),
      handlers: { 'holder-request': () => ++calls },
    });
    const command = { type: 'holder-request', request: { operation: 'unpin', topic: '42' } } as const;
    const envelope = envFrom({ sender: 'A', recipient: 'B', command });
    expect(await d.dispatch(envelope)).toMatchObject({ ok: true, result: 1 });
    expect(await d.dispatch(envelope)).toMatchObject({ reason: 'replayed-nonce' });
    active = false;
    expect(await d.dispatch(envFrom({ sender: 'A', recipient: 'B', command, nonce: 'fresh' }))).toMatchObject({ reason: 'unknown-sender' });
    expect(calls).toBe(1);
  });

  it('accepts → records nonce → dispatches to the handler → returns result', async () => {
    const { d, recorded, handled } = makeDispatcher();
    const env = envFrom({ sender: 'ROUTER', recipient: 'B', command: { type: 'place', session: 's', machine: 'm' } });
    const r = await d.dispatch(env);
    expect(r).toEqual({ ok: true, result: { placed: true } });
    expect(recorded).toEqual(['ROUTER:n1']); // nonce burned on accept
    expect(handled).toEqual([{ type: 'place', sender: 'ROUTER' }]);
  });

  it('rejects an unauthorized command, audits it, and does NOT burn the nonce (403)', async () => {
    const { d, recorded, rejected, handled } = makeDispatcher();
    const env = envFrom({ sender: 'PEER', recipient: 'B', command: { type: 'place', session: 's', machine: 'm' } });
    const r = await d.dispatch(env);
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ reason: 'not-router', status: 403 });
    expect(rejected).toEqual([{ type: 'place', reason: 'not-router' }]);
    expect(recorded).toEqual([]); // rejected → nonce NOT consumed
    expect(handled).toEqual([]);
  });

  it('rejects a wrong-recipient replay with 401 (verify gate)', async () => {
    const { d } = makeDispatcher();
    const envForC = envFrom({ sender: 'ROUTER', recipient: 'C', command: { type: 'capacity-report' } });
    const r = await d.dispatch(envForC);
    expect(r).toMatchObject({ ok: false, reason: 'wrong-recipient', status: 401 });
  });

  it('accepts + burns nonce but returns no-handler (501) for a verified command with no registered handler', async () => {
    const { d, recorded } = makeDispatcher();
    const env = envFrom({ sender: 'ROUTER', recipient: 'B', command: { type: 'transfer', session: 's', target: 'm' } });
    const r = await d.dispatch(env);
    expect(r).toMatchObject({ ok: false, reason: 'no-handler', status: 501 });
    expect(recorded).toEqual(['ROUTER:n1']); // it WAS authorized — nonce burned
  });

  it('routes a read-class command from any peer to its handler', async () => {
    const { d, handled } = makeDispatcher();
    const env = envFrom({ sender: 'ANY_PEER', recipient: 'B', command: { type: 'capacity-report' } });
    const r = await d.dispatch(env);
    expect(r).toEqual({ ok: true, result: { load: 1 } });
    expect(handled).toEqual([{ type: 'capacity-report', sender: 'ANY_PEER' }]);
  });

  it('maps a replayed nonce to 409', async () => {
    const { d } = makeDispatcher({ verify: verifyDeps('B', { seenNonce: () => true }) });
    const env = envFrom({ sender: 'ANY_PEER', recipient: 'B', command: { type: 'capacity-report' } });
    expect((await d.dispatch(env)).status).toBe(409);
  });

  it('identity-security piece 2d: an authority verb from a machine below the minimum build is refused after a valid signature; work from it still flows', async () => {
    const { setMeshFencePolicy } = await import('../../src/core/meshVerbFenceClass.js');
    const { installMeshFencePolicy } = await import('../../src/core/ownerRecordWiring.js');
    installMeshFencePolicy({ isBelow: (m: string) => m === 'ROUTER' } as never);
    try {
      const { d, rejected, handled } = makeDispatcher({ handlers: { 'secret-share': () => ({ ok: true }), place: (_c: MeshCommand, sender: string) => { handled.push({ type: 'place', sender }); return { placed: true }; } } });
      const share = envFrom({ sender: 'ROUTER', recipient: 'B', command: { type: 'secret-share', encrypted: 'x' } });
      const r = await d.dispatch(share);
      expect(r).toMatchObject({ ok: false, reason: 'below-minimum-build', status: 409 });
      expect(rejected.at(-1)).toMatchObject({ type: 'secret-share', reason: 'below-minimum-build' });
      const place = envFrom({ sender: 'ROUTER', recipient: 'B', command: { type: 'place', session: 's', machine: 'B' } });
      expect((await d.dispatch(place)).ok).toBe(true);
    } finally {
      setMeshFencePolicy(null);
    }
  });
});
