// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * lease-lapse-deferred-role-restart — the production path, end to end (feature is alive):
 *  - a real MultiMachineCoordinator + LeaseCoordinator on a LocalLeaseStore; the peer stops confirming
 *    renewals, so the real lease tick self-fences and demotes with reason `lease-tick`;
 *  - the real RoleRestartDeferral, fed by the coordinator's own read-only seams, defers;
 *  - syncStatus.deferredRoleRestart (the authed /health field) shows the deferral, then null;
 *  - confirmations resume, the next tick re-acquires and promotes, and the deferral ends with no
 *    restart request;
 *  - the lease-lapse record gets boot, open and edge lines from the coordinator's own edge observer.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { StateManager } from '../../src/core/StateManager.js';
import { FencedLease, type LeaseCrypto } from '../../src/core/FencedLease.js';
import { LeaseCoordinator, type LeaseTransport } from '../../src/core/LeaseCoordinator.js';
import { LocalLeaseStore } from '../../src/core/LocalLeaseStore.js';
import { RoleRestartDeferral, type DeferralEvent } from '../../src/core/roleFollowRestart.js';
import { LeaseLapseRecorder } from '../../src/core/LeaseLapseRecorder.js';
import { _resetRestartSignalForTests } from '../../src/core/restartRequestSignal.js';
import type { LeaseRecord } from '../../src/core/types.js';

const KEY = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const TTL = 60_000;

let dir = '';
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lldrr-e2e-')); _resetRestartSignalForTests(); });
afterEach(() => {
  vi.useRealTimers();
  _resetRestartSignalForTests();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/lease-lapse-deferred-role-restart.test.ts:afterEach' });
});

/** One peer whose confirmations can be switched off (a dead or partitioned link). */
class ConfirmingPeer implements LeaseTransport {
  confirms = true;
  broadcast = async (_lease: LeaseRecord) => this.confirms;
  observed = () => ({ lease: null, lastNonceByHolder: {} });
  isReachable = () => this.confirms;
}

/** The durable medium is unreachable during the outage too, so a re-acquire attempt fails (as a cut link does). */
class OutageStore extends LocalLeaseStore {
  down = false;
  override casWrite(candidate: LeaseRecord): ReturnType<LocalLeaseStore['casWrite']> {
    // Unreachable medium: nothing observed (an observed own lease would never back off; see the timeline note).
    if (this.down) return { ok: false, observed: { lease: null, epoch: this.read().epoch } };
    return super.casWrite(candidate);
  }
}

describe('deferred role restart — the production path (feature is alive)', () => {
  it('a real self-lapse with no other holder defers, shows in syncStatus, and re-acquire ends it with no restart', async () => {
    vi.useFakeTimers();
    const machineId = `m_${crypto.randomBytes(6).toString('hex')}`;
    const identity = { machineId, signingPublicKey: 'k1', encryptionPublicKey: 'k2', name: 'studio', platform: 'test', createdAt: new Date().toISOString(), capabilities: ['sessions'] };
    fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'machine', 'identity.json'), JSON.stringify(identity));
    new MachineIdentityManager(dir).registerMachine(identity as never, 'standby');
    const crypt: LeaseCrypto = {
      selfMachineId: machineId,
      sign: (c) => crypto.sign(null, Buffer.from(c), KEY.privateKey).toString('base64'),
      verify: (c, sig) => { try { return crypto.verify(null, Buffer.from(c), KEY.publicKey, Buffer.from(sig, 'base64')); } catch { return false; } },
    };
    const fl = new FencedLease(crypt, { leaseTtlMs: TTL, failoverThresholdMs: 15 * 60_000 });
    const config = { developmentAgent: true, multiMachine: { leasePullIntervalMs: 5_000 } };
    const coord = new MultiMachineCoordinator(new StateManager(dir), { stateDir: dir, ...config } as never);
    const peer = new ConfirmingPeer();
    const store = new OutageStore({ filePath: path.join(dir, 'state', 'lease-local.json') });
    const leaseLogs: string[] = [];
    const lc = new LeaseCoordinator({
      lease: fl,
      store,
      tunnel: peer,
      presumedDeadHolders: () => new Set(),
      now: () => Date.now(),
      soloCaptainHold: () => ({ enabled: false }),
      // No survivor hold: a holder whose peer stops confirming must self-fence (the case under test).
      survivorMayHold: () => false,
      logger: (m) => leaseLogs.push(m),
      renewIntervalMs: () => coord.leaseRenewIntervalMs(),
      broadcastDeadlineMs: () => 8_000,
      readRequestFile: () => ({ present: false }),
      findConsumption: () => ({ record: null, coverage: 'full' }),
      bootRoleAwake: () => true,
    });
    coord.start();
    coord.attachLeaseCoordinator(lc);
    await coord.initializeLease();
    expect(lc.holdsLease()).toBe(true);
    expect(coord.isAwake).toBe(true);
    const bootAwake = coord.isAwake;

    // The production wiring, as server.ts builds it.
    const recorder = new LeaseLapseRecorder({
      filePath: path.join(dir, 'logs', 'lease-lapse.jsonl'),
      machineId: () => coord.identity?.machineId,
      readState: () => coord.leaseLapseState(),
      lastTransitionReason: () => coord.lastTransitionReason(),
      renewTimerMaxGapSince: (s) => coord.renewTimerMaxGapSince(s),
      monoNow: () => coord.monotonicNowMs(),
    });
    coord.attachHoldingEdgeObserver((h) => recorder.onHoldingEdge(h));
    const events: DeferralEvent[] = [];
    const requests: string[] = [];
    const deferral = new RoleRestartDeferral({
      bootAwake,
      isAwake: () => coord.isAwake,
      enabled: () => true,
      graceMs: 300_000,
      readState: () => coord.leaseLapseState(),
      lastTransitionReason: () => coord.lastTransitionReason(),
      ingressGate: () => ({ ok: true, entries: [{ id: 'scheduler', gated: true, gate: 'pause' }] }),
      reconcileRoleNow: () => coord.reconcileRoleNow(),
      onEvent: (e) => { events.push(e); recorder.onDeferral(e); },
    });
    coord.attachDeferredRoleRestartProvider(() => deferral.status());
    const transitions: Array<{ to: string; reason?: string }> = [];
    coord.on('roleChange', (_from, to, reason) => {
      transitions.push({ to, reason });
      if (deferral.step() === 'hold') return;
      if (coord.isAwake !== bootAwake) requests.push(`restart (${coord.lastTransitionReason()})`);
    });
    expect(coord.getSyncStatus().deferredRoleRestart).toBeNull();

    // The peer link dies: confirmations stop, the fence trips at a lease tick.
    peer.confirms = false;
    store.down = true;
    for (let i = 0; i < 6 && coord.isAwake; i++) await vi.advanceTimersByTimeAsync(60_000);
    expect(coord.isAwake, leaseLogs.slice(-15).join('\n')).toBe(false);
    expect(transitions.at(-1)).toEqual({ to: 'standby', reason: 'lease-tick' });
    expect(deferral.isActive()).toBe(true);
    expect(requests).toEqual([]);
    const status = coord.getSyncStatus().deferredRoleRestart;
    expect(status).toMatchObject({ epochAtDefer: expect.any(Number) });
    expect(Date.parse(status!.graceEndsAt)).toBeGreaterThan(Date.parse(status!.since));

    // The link comes back: the next tick re-acquires and promotes; the deferral ends with no restart.
    peer.confirms = true;
    store.down = false;
    for (let i = 0; i < 6 && !coord.isAwake; i++) await vi.advanceTimersByTimeAsync(60_000);
    expect(coord.isAwake).toBe(true);
    expect(deferral.isActive()).toBe(false);
    expect(requests).toEqual([]);
    expect(events.at(-1)).toMatchObject({ phase: 'end', restart: false });
    expect(['reacquired', 'late-confirmation']).toContain(events.at(-1)!.resolution);
    expect(coord.getSyncStatus().deferredRoleRestart).toBeNull();

    const lines = fs.readFileSync(path.join(dir, 'logs', 'lease-lapse.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines[0].kind).toBe('boot');
    // The renew timer or the lease tick may see the edge first, so only the open line itself is asserted.
    expect(lines.filter((l) => l.kind === 'open')).toHaveLength(1);
    coord.stop();
  });
});
