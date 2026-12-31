import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as gate from '../../src/core/MachineIdentityActivationGate.js';
import { PeerPresencePuller, type PeerCapacity } from '../../src/core/PeerPresencePuller.js';
import { activateMachineIdentityAfterAuthenticatedPull, hasFreshMachineIdentityActivationProof } from '../../src/core/MachineIdentityActivationGate.js';
import type { MachineCapacity } from '../../src/core/types.js';
import { MachineIdentityManager, generateEncryptionKeyPair, generateSigningKeyPair, pemToBase64 } from '../../src/core/MachineIdentity.js';
import { MachineRecoveryKey, type RecoverySecretStore } from '../../src/core/MachineRecoveryKey.js';
import { runMachineIdentityBootRecovery } from '../../src/core/MachineIdentityBootRecovery.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

type Round = { over: () => boolean; waiting: Map<string, string>; step: (name: string) => void };
const { waitForActivationAtStart, createActivationRounds } = gate as unknown as {
  createActivationRounds: (limitMs?: number) => (run: (round: Round) => Promise<void>) => Promise<void>;
  waitForActivationAtStart: (activation: Promise<unknown>, onLateError: (err: unknown) => void, waitMs?: number) => Promise<boolean>;
};

const roots: string[] = [];
const removeTree = (target: string) => SafeFsExecutor.safeRmSync(target, {
  recursive: true, force: true, operation: 'machine-identity-activation-boot-order.test:cleanup',
});
let server: http.Server | null = null;
afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = null;
  for (const root of roots.splice(0)) removeTree(root);
});
const NOW = 1_800_000_000_000;
const modes = {
  'identityReannounce.enabled': 'live' as const,
  'recoveryKeyEscrow.enabled': 'live' as const,
};

function peer(receivedAt: number): MachineCapacity {
  return {
    machineId: 'm-peer', online: true, sessions: 0, maxSessions: 1, availableSlots: 1,
    loadAvg: 0, memoryPressure: 'normal', routerReceivedAt: new Date(NOW).toISOString(),
    coherenceAdvertReceivedAt: new Date(receivedAt).toISOString(),
    coherenceAdvert: {
      instarVersion: '1.3.1217', protocolVersion: 1, manifestHash: 'a'.repeat(64),
      guard: 'dry-run', beatSeq: 1, flags: { ...modes },
    },
  } as MachineCapacity;
}

class Keychain implements RecoverySecretStore {
  readonly isKeychainBacked = true;
  readonly values = new Map<string, unknown>();
  get(key: string): unknown { return this.values.get(key); }
  set(key: string, value: unknown): void { this.values.set(key, value); }
  delete(key: string): void { this.values.delete(key); }
}

describe('machine identity activation production boot order', () => {
  it('allows a two-machine pool only after the authenticated pull supplies fresh exact adverts', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-order-'));
    roots.push(stateDir);
    const events: string[] = [];
    let capacities: MachineCapacity[] = [];
    const verdict = await activateMachineIdentityAfterAuthenticatedPull({
      pullAuthenticatedPresence: async () => { events.push('pull'); capacities = [peer(NOW - 1_000)]; },
      selfMachineId: 'm-self', requiredPeerMachineIds: ['m-peer'], capacities: () => {
        events.push('evaluate'); return capacities;
      }, localModes: modes, stateDir, now: () => NOW,
    });
    expect(events).toEqual(['pull', 'evaluate']);
    expect(verdict.allowed).toBe(true);
    expect(hasFreshMachineIdentityActivationProof(stateDir, modes, ['m-peer'], NOW + 1)).toBe(true);
  });

  it('a start goes on without the slow machine, whose late answer still gives the permission', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-slow-'));
    roots.push(stateDir);
    // Two machines on a real port: one answers at once, the other only when it is told to.
    let slowAnswers!: () => void;
    const slowAsked = new Promise<void>((asked) => {
      server = http.createServer((req, res) => {
        const answer = () => { res.end('{}'); };
        if (req.url === '/quick') answer(); else { slowAnswers = answer; asked(); }
      });
    });
    await new Promise<void>((ready) => { server!.listen(0, '127.0.0.1', ready); });
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    const heard: string[] = [];
    const puller = new PeerPresencePuller({
      selfMachineId: 'm-self',
      listPeers: () => [{ machineId: 'm-quick', url: `${url}/quick` }, { machineId: 'm-peer', url: `${url}/slow` }],
      fetchPeerCapacity: async (_machineId, peerUrl) => (await fetch(peerUrl)).json() as Promise<PeerCapacity>,
      recordHeartbeat: (seen) => { heard.push(seen.machineId); },
    });
    let allowed = false;
    const activation = activateMachineIdentityAfterAuthenticatedPull({
      pullAuthenticatedPresence: () => puller.pullOnce(), selfMachineId: 'm-self', requiredPeerMachineIds: ['m-peer'],
      capacities: () => (heard.includes('m-peer') ? [peer(NOW - 1_000)] : []), localModes: modes, stateDir, now: () => NOW,
    }).then((verdict) => { allowed = verdict.allowed; });
    await slowAsked;
    await expect.poll(() => heard).toEqual(['m-quick']);
    expect(await waitForActivationAtStart(activation, () => {}, 20)).toBe(false);
    expect({ heard, allowed }).toEqual({ heard: ['m-quick'], allowed: false });
    slowAnswers();
    await activation;
    expect({ heard, allowed }).toEqual({ heard: ['m-quick', 'm-peer'], allowed: true });
  });

  it('a machine whose answer never ends does not keep the others unheard, and its late end changes nothing', async () => {
    expect(createActivationRounds, 'a round has an upper time').toBeTypeOf('function');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-endless-'));
    roots.push(stateDir);
    // One machine answers at once; the other sends its headers and never the end of its answer.
    const open: http.ServerResponse[] = [];
    server = http.createServer((req, res) => {
      if (req.url === '/quick') { res.end('{}'); return; }
      res.write('{');
      open.push(res);
    });
    await new Promise<void>((ready) => { server!.listen(0, '127.0.0.1', ready); });
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    const heard: string[] = [];
    const puller = new PeerPresencePuller({
      selfMachineId: 'm-self',
      listPeers: () => [{ machineId: 'm-quick', url: `${url}/quick` }, { machineId: 'm-peer', url: `${url}/endless` }],
      fetchPeerCapacity: async (_machineId, peerUrl) => (await fetch(peerUrl)).json() as Promise<PeerCapacity>,
      recordHeartbeat: (seen) => { heard.push(seen.machineId); },
    });
    const pull = puller.pullOnce.bind(puller) as (round: Round) => Promise<unknown>;
    const verdicts: boolean[] = [];
    const next = createActivationRounds(5_000);
    const round = () => next(async (r) => {
      r.step('presence');
      const verdict = await activateMachineIdentityAfterAuthenticatedPull({
        pullAuthenticatedPresence: async () => { await pull(r); r.step('verdict'); }, selfMachineId: 'm-self', requiredPeerMachineIds: ['m-peer'],
        capacities: () => [peer(NOW - 1_000)], localModes: modes, stateDir, now: () => NOW,
      });
      verdicts.push(verdict.allowed);
    });
    const givenUp = 'round given up after 5 s at step presence, still waiting for m-peer (session-status)';
    await expect(round()).rejects.toThrow(givenUp);
    const second = expect(round()).rejects.toThrow(givenUp);
    await expect.poll(() => open.length).toBe(2);
    open[0]!.end('}');
    await second;
    expect(heard).toEqual(['m-quick', 'm-quick']);
    expect(verdicts).toEqual([]);
    expect(fs.existsSync(path.join(stateDir, 'state', 'machine-identity-activation-proof.json'))).toBe(false);
  }, 30_000);

  it('refuses absent or stale authenticated peer evidence and writes no activation proof', async () => {
    for (const capacities of [[], [peer(NOW - 120_001)]]) {
      const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-held-'));
      roots.push(stateDir);
      const verdict = await activateMachineIdentityAfterAuthenticatedPull({
        pullAuthenticatedPresence: async () => {}, selfMachineId: 'm-self',
        requiredPeerMachineIds: ['m-peer'], capacities: () => capacities,
        localModes: modes, stateDir, now: () => NOW,
      });
      expect(verdict.allowed).toBe(false);
      expect(fs.existsSync(path.join(stateDir, 'state', 'machine-identity-activation-proof.json'))).toBe(false);
    }
  });

  it('periodic authenticated refresh keeps a >24h proof usable for destructive boot recovery', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-refresh-'));
    roots.push(root);
    const stateDir = path.join(root, '.instar');
    const manager = new MachineIdentityManager(stateDir);
    const original = await manager.generateIdentity({ name: 'self', role: 'awake' });
    const keychain = new Keychain();
    const recovery = new MachineRecoveryKey(keychain);
    const material = recovery.ensure(original.machineId)!;
    recovery.rememberIdentity(manager.establishLocalRecoveryKey(material));
    const peerSigning = generateSigningKeyPair();
    const peerEncryption = generateEncryptionKeyPair();
    manager.registerMachine({
      machineId: 'm-peer', name: 'peer', platform: 'test', createdAt: new Date(NOW).toISOString(),
      capabilities: ['sessions'], signingPublicKey: pemToBase64(peerSigning.publicKey),
      encryptionPublicKey: pemToBase64(peerEncryption.publicKey),
    }, 'standby');
    let clock = NOW;
    let capacities = [peer(clock - 1_000)];
    const legacyMode = { 'observedEndpoints.enabled': 'live' } as const;
    const refresh = () => activateMachineIdentityAfterAuthenticatedPull({
      pullAuthenticatedPresence: async () => {}, selfMachineId: original.machineId,
      requiredPeerMachineIds: ['m-peer'], capacities: () => capacities,
      localModes: { ...modes, ...legacyMode }, stateDir, now: () => clock,
    });
    expect((await refresh()).allowed).toBe(true);
    clock += 25 * 60 * 60_000;
    capacities = [peer(clock - 1_000)];
    expect((await refresh()).allowed).toBe(true);
    const file = path.join(stateDir, 'state', 'machine-identity-activation-proof.json');
    const proof = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(proof.localModes).toEqual(modes);
    // An older version persisted all three modes. Boot must accept that proof too.
    Object.assign(proof.localModes, legacyMode);
    fs.writeFileSync(file, JSON.stringify(proof));
    expect(hasFreshMachineIdentityActivationProof(stateDir, {
      ...modes, 'recoveryKeyEscrow.enabled': 'dry-run',
    }, ['m-peer'], clock)).toBe(false);
    removeTree(path.join(stateDir, 'machine'));
    const config = {
      projectName: 'refresh', projectDir: root, stateDir, developmentAgent: true,
      multiMachine: {
        identityReannounce: { enabled: true, dryRun: false },
        recoveryKeyEscrow: { enabled: true, dryRun: false },
      }, messaging: [], monitoring: {}, updates: {},
    } as unknown as InstarConfig;
    expect(await runMachineIdentityBootRecovery({ config, manager, recoveryStore: keychain, now: clock + 1 })).toBe('identity-recovered');
  });

  it('refreshes proof membership when the active peer set changes', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-membership-'));
    roots.push(stateDir);
    const second = { ...peer(NOW - 1_000), machineId: 'm-peer-2' };
    await activateMachineIdentityAfterAuthenticatedPull({
      pullAuthenticatedPresence: async () => {}, selfMachineId: 'm-self',
      requiredPeerMachineIds: ['m-peer'], capacities: () => [peer(NOW - 1_000)],
      localModes: modes, stateDir, now: () => NOW,
    });
    await activateMachineIdentityAfterAuthenticatedPull({
      pullAuthenticatedPresence: async () => {}, selfMachineId: 'm-self',
      requiredPeerMachineIds: ['m-peer', 'm-peer-2'], capacities: () => [peer(NOW - 1_000), second],
      localModes: modes, stateDir, now: () => NOW + 1,
    });
    expect(hasFreshMachineIdentityActivationProof(stateDir, modes, ['m-peer', 'm-peer-2'], NOW + 2)).toBe(true);
    expect(hasFreshMachineIdentityActivationProof(stateDir, modes, ['m-peer'], NOW + 2)).toBe(false);
  });
});
