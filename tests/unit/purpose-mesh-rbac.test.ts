/**
 * S11 mesh commands' authorization (docs/specs/project-momentum-s11-purpose-review.md §8, §12, case 72, case 114).
 * `purposeBrief` and `purposeSpendHeld` are router-only (the deliverMessage family). `purposeBriefCurrent` is asked by the
 * receiving machine, so it is registered-peer class at RBAC; its authority is the holder's signed answer (case 129).
 */
import { describe, it, expect } from 'vitest';
import { checkCommandRBAC, verifyEnvelope, signEnvelope, type MeshCommand, type RbacDeps } from '../../src/core/MeshRpc.js';

const rbac = (router: string | null): RbacDeps => ({ routerHolder: () => router, ownerOf: () => null, placementTargetOf: () => null });
const brief: MeshCommand = { type: 'purposeBrief', briefId: 'b1', slotId: 's1', epoch: 7, destinationSession: 'sess', conversationKey: 'telegram:1', envelope: 'x', envelopeHash: 'h', recordRevision: 1, builtFrom: { epoch: 7, ownerMachine: 'm', audienceAccess: 'a', recordRevision: 1 } };
const spend: MeshCommand = { type: 'purposeSpendHeld', day: '2026-11-29', blockIds: ['blk-1'], holder: 'm-studio' };
const current: MeshCommand = { type: 'purposeBriefCurrent', briefId: 'b1', requestNonce: 'n' };

describe('S11 mesh RBAC', () => {
  it('S11 case 72: purposeBrief from anyone but the router is refused as not-router', () => {
    expect(checkCommandRBAC(brief, 'm-studio', rbac('m-studio'))).toEqual({ ok: true, reason: 'ok' });
    expect(checkCommandRBAC(brief, 'm-laptop', rbac('m-studio'))).toEqual({ ok: false, reason: 'not-router' });
    expect(checkCommandRBAC(brief, 'm-laptop', rbac(null))).toEqual({ ok: false, reason: 'not-router' });
  });

  it('purposeSpendHeld is router-only too', () => {
    expect(checkCommandRBAC(spend, 'm-studio', rbac('m-studio')).ok).toBe(true);
    expect(checkCommandRBAC(spend, 'm-mini', rbac('m-studio'))).toEqual({ ok: false, reason: 'not-router' });
  });

  it('purposeBriefCurrent may be asked by any registered peer (the asker is the receiving machine)', () => {
    expect(checkCommandRBAC(current, 'm-mini', rbac('m-studio')).ok).toBe(true);
  });

  it('S11 case 72/114: a replayed envelope nonce is refused before RBAC; a new nonce on the same brief id authenticates', () => {
    const env = signEnvelope({ sender: 'm-studio', recipient: 'm-mini', command: brief, epoch: 7, nonce: 'n-1', timestamp: 1000 }, () => 'sig');
    const seen = new Set<string>(['m-studio:n-1']);
    const deps = { selfMachineId: 'm-mini', verify: () => true, isRegisteredPeer: () => true, seenNonce: (s: string, n: string) => seen.has(`${s}:${n}`), now: () => 1000 };
    expect(verifyEnvelope(env, deps)).toEqual({ ok: false, reason: 'replayed-nonce' });
    const retry = signEnvelope({ sender: 'm-studio', recipient: 'm-mini', command: brief, epoch: 7, nonce: 'n-2', timestamp: 1000 }, () => 'sig');
    expect(verifyEnvelope(retry, deps)).toEqual({ ok: true, reason: 'ok' });
  });
});
