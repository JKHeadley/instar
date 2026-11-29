/**
 * lease-lapse-deferred-role-restart — real LeaseCoordinators on one shared LocalLeaseStore (the
 * durable medium both machines see), driven by a test clock, feeding the real RoleRestartDeferral.
 *  - a pure self-lapse defers, then the machine's own re-acquire ends it with no restart request;
 *  - a peer taking over during the deferral is read as a verified foreign holder → restart path;
 *  - a relinquish during the deferral ends it with a restart;
 *  - only the deferred machine's fence matters: it never reports holding while deferred, and the
 *    peer that acquired is the only holder (the named safety invariant).
 */
import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FencedLease, type LeaseCrypto } from '../../src/core/FencedLease.js';
import { LeaseCoordinator } from '../../src/core/LeaseCoordinator.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RoleRestartDeferral, type DeferralEvent } from '../../src/core/roleFollowRestart.js';

const IDS = ['studio', 'mini'] as const;
const KEYS = Object.fromEntries(IDS.map((id) => [id, crypto.generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})])) as Record<string, { publicKey: string; privateKey: string }>;
function crypt(self: string): LeaseCrypto {
  return {
    selfMachineId: self,
    sign: (c) => crypto.sign(null, Buffer.from(c), KEYS[self].privateKey).toString('base64'),
    verify: (c, sig, holder) => {
      const pub = KEYS[holder as 'studio' | 'mini']?.publicKey;
      if (!pub) return false;
      try { return crypto.verify(null, Buffer.from(c), pub, Buffer.from(sig, 'base64')); } catch { return false; }
    },
  };
}
const TTL = 60_000;
const fl = (id: string) => new FencedLease(crypt(id), { leaseTtlMs: TTL, failoverThresholdMs: 15 * 60_000 });

const cleanups: Array<() => void> = [];
afterEach(() => { for (const c of cleanups.splice(0).reverse()) c(); });

function rig() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lease-lapse-defer-int-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'lease-lapse-deferred-role-restart-test-cleanup' }));
  const clock = { wall: 1_795_000_000_000 };
  const store = new LocalLeaseStore({ filePath: path.join(dir, 'lease-local.json') });
  const make = (id: string) => new LeaseCoordinator({
    lease: fl(id), store, presumedDeadHolders: () => new Set(),
    now: () => clock.wall, monotonicNow: () => clock.wall, survivorMayHold: () => true,
  });
  const studio = make('studio');
  const mini = make('mini');
  // The role the studio's coordinator would reconcile to (standby once not holding).
  let studioAwake = true;
  let reason: string | undefined = 'lease-tick';
  const events: DeferralEvent[] = [];
  const restartRequests: string[] = [];
  const deferral = new RoleRestartDeferral({
    bootAwake: true,
    isAwake: () => studioAwake,
    enabled: () => true,
    graceMs: 300_000,
    readState: () => studio.leaseLapseState(),
    lastTransitionReason: () => reason,
    ingressGate: () => ({ ok: true, entries: [{ id: 'scheduler', gated: true, gate: 'pause' }] }),
    reconcileRoleNow: () => { studioAwake = studio.holdsLease(); },
    monoNow: () => clock.wall,
    wallNow: () => clock.wall,
    onEvent: (e) => events.push(e),
  });
  /** A replica of server.ts reconcileRole: step() first, then today's restart decision. */
  const reconcileRole = () => {
    if (deferral.step() === 'hold') return;
    if (studioAwake !== true) restartRequests.push(`restart at ${clock.wall}`);
  };
  /** The studio's lease tick: try to (re)acquire when not holding, then reconcile the role. */
  const studioTick = async () => {
    if (!studio.holdsLease()) await studio.acquireIfEligible();
    const before = studioAwake;
    studioAwake = studio.holdsLease();
    reason = 'lease-tick';
    if (before !== studioAwake) reconcileRole();
  };
  return { clock, studio, mini, deferral, events, restartRequests, reconcileRole, studioTick, setAwake: (v: boolean) => { studioAwake = v; } };
}

describe('deferred role restart on real lease coordinators', () => {
  it('a pure self-lapse defers, and the machine\'s own re-acquire ends it with no restart request', async () => {
    const r = rig();
    expect(await r.studio.acquireIfEligible()).toBe(true);
    const epoch0 = r.studio.currentEpoch();
    const acq0 = r.studio.leaseLapseState().ownEpochAcquisitions;

    // No confirmed renewal for more than the TTL: the fence trips.
    r.clock.wall += TTL + 5_000;
    const lapse = r.studio.leaseLapseState();
    expect(lapse.holds).toBe(false);
    expect(lapse.ownVerifiedLeaseAtEpoch).toBe(true);
    expect(lapse.foreignVerifiedHolder).toBeNull();
    expect(lapse.higherEpochEvidence).toBe(false);
    expect(lapse.relinquishedSinceConfirm).toBe(false);

    r.setAwake(false);
    r.reconcileRole(); // the demote
    expect(r.deferral.isActive()).toBe(true);
    expect(r.restartRequests).toEqual([]);

    // The next lease tick re-acquires (no competitor).
    r.clock.wall += 60_000;
    await r.studioTick();
    expect(r.studio.holdsLease()).toBe(true);
    expect(r.deferral.isActive()).toBe(false);
    expect(r.restartRequests).toEqual([]);
    const end = r.events.at(-1)!;
    expect(end).toMatchObject({ phase: 'end', resolution: 'reacquired', restart: false, recoveryPath: 'new-epoch-acquire' });
    expect(r.studio.currentEpoch()).toBe(epoch0 + 1);
    expect(r.studio.leaseLapseState().ownEpochAcquisitions).toBe(acq0 + 1);
  });

  it('a peer taking over during the deferral is a verified foreign holder: the deferral ends on the restart path', async () => {
    const r = rig();
    expect(await r.studio.acquireIfEligible()).toBe(true);
    r.clock.wall += TTL + 5_000;
    r.setAwake(false);
    r.reconcileRole();
    expect(r.deferral.isActive()).toBe(true);

    // The Mini acquires the lapsed lease on the shared medium.
    r.clock.wall += 10_000;
    expect(await r.mini.acquireIfEligible()).toBe(true);

    // Named safety invariant: during the deferral the studio never holds; the Mini is the only holder.
    expect(r.studio.holdsLease()).toBe(false);
    expect(r.mini.holdsLease()).toBe(true);
    expect(r.studio.leaseLapseState().foreignVerifiedHolder).toBe('mini');

    r.reconcileRole(); // the 60 s re-check
    expect(r.deferral.isActive()).toBe(false);
    expect(r.events.at(-1)).toMatchObject({ resolution: 'failover-restart', restart: true });
    expect(r.restartRequests).toHaveLength(1);
  });

  it('a relinquish during the deferral ends it with a restart, even before any tombstone is folded', async () => {
    const r = rig();
    expect(await r.studio.acquireIfEligible()).toBe(true);
    r.clock.wall += TTL + 5_000;
    r.setAwake(false);
    r.reconcileRole();
    expect(r.deferral.isActive()).toBe(true);
    r.studio.relinquish('test: deliberate relinquish during the deferral');
    expect(r.studio.leaseLapseState().relinquishedSinceConfirm).toBe(true);
    r.reconcileRole();
    expect(r.events.at(-1)).toMatchObject({ resolution: 'relinquished', restart: true });
    expect(r.restartRequests).toHaveLength(1);
  });

  it('a demote that is not the machine\'s own fence never defers', async () => {
    const r = rig();
    expect(await r.studio.acquireIfEligible()).toBe(true);
    r.clock.wall += TTL + 5_000;
    r.setAwake(false);
    // e.g. the pull loop demoting on a superseding peer lease
    (r as unknown as { reason?: string }).reason = 'lease-pull';
    const d2 = new RoleRestartDeferral({
      bootAwake: true, isAwake: () => false, enabled: () => true, graceMs: 300_000,
      readState: () => r.studio.leaseLapseState(), lastTransitionReason: () => 'lease-pull',
      ingressGate: () => ({ ok: true, entries: [] }), reconcileRoleNow: () => {},
    });
    expect(d2.step()).toBe('proceed');
  });

  it('an all-peer outage reaches the grace and requests the restart (no extension)', async () => {
    const r = rig();
    expect(await r.studio.acquireIfEligible()).toBe(true);
    r.clock.wall += TTL + 5_000;
    r.setAwake(false);
    r.reconcileRole();
    r.clock.wall += 300_000;
    r.reconcileRole();
    expect(r.events.at(-1)).toMatchObject({ resolution: 'grace-restart', restart: true });
    expect(r.restartRequests).toHaveLength(1);
  });
});
