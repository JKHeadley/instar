import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync, sign, verify as verifySignature } from 'node:crypto';
import net from 'node:net';
import { MutualSshProbeScheduler } from '../../src/core/MutualSshProbeScheduler.js';
import { SshHostKeyLifecycle, type SignedHostKeyProposal } from '../../src/core/SshHostKeyLifecycle.js';
import { SshPeerAdmissionStore } from '../../src/core/SshPeerAdmissionStore.js';
import { MutualSshVerifier, type DirectionalSshProof } from '../../src/core/MutualSshVerifier.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MutualSshRuntime, sshMachineList, type MutualSshPeer } from '../../src/core/MutualSshRuntime.js';
import { canonicalSshBootstrapAdvert, sharedPairingEpoch, type SshBootstrapAdvert } from '../../src/core/SshBootstrapAdvert.js';
import { canonicalDirectionalSshProof } from '../../src/core/MutualSshVerifier.js';
import { captureMutualSshFailure, classifyMutualSshFailure } from '../../src/core/MutualSshHealthController.js';
import { MachineSshIdentity } from '../../src/core/MachineSshIdentity.js';
import { MachineSshEndpoint } from '../../src/core/MachineSshEndpoint.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { PeerAuthorizedKeys } from '../../src/core/PeerAuthorizedKeys.js';
import { waitFor } from '../helpers/setup.js';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'mutual-ssh-hardening.test.ts:cleanup' }); });

const publicKey = (seed: string) => {
  const type = Buffer.from('ssh-ed25519');
  const wire = Buffer.alloc(4 + type.length + 4 + 32);
  wire.writeUInt32BE(type.length);
  type.copy(wire, 4);
  wire.writeUInt32BE(32, 4 + type.length);
  wire.fill(seed.charCodeAt(0), 4 + type.length + 4);
  return `ssh-ed25519 ${wire.toString('base64')} instar:test`;
};

describe('mutual SSH hardened lifecycle', () => {
  it('fences host generations and promotes only a proven quarantined successor', () => {
    const lifecycle = new SshHostKeyLifecycle({ generation: 3, publicKey: publicKey('a') });
    const proposal: SignedHostKeyProposal = {
      agentId: 'agent', machineId: 'm-a', pairingEpoch: 2, generation: 4,
      previousGeneration: 3, publicKey: publicKey('b'), issuedAt: new Date().toISOString(),
      machineSignature: 'valid', previousHostSignature: 'valid',
    };
    const verifier = { verifyMachine: () => true, verifyPreviousHost: () => true };
    expect(lifecycle.propose(proposal, verifier, 1_000).state).toBe('overlap');
    expect(() => lifecycle.promote(4, false, 1_001)).toThrow('host-key-proofs-incomplete');
    expect(lifecycle.promote(4, true, 1_002).generation).toBe(4);
    expect(() => lifecycle.propose({ ...proposal, generation: 3, previousGeneration: 2 }, verifier)).toThrow('host-key-rollback-rejected');
  });

  it('quarantines an unsigned substitution and rejects competing generations', () => {
    const lifecycle = new SshHostKeyLifecycle({ generation: 1, publicKey: publicKey('a') });
    const proposal: SignedHostKeyProposal = {
      agentId: 'agent', machineId: 'm-a', pairingEpoch: 1, generation: 2,
      previousGeneration: 1, publicKey: publicKey('b'), issuedAt: new Date().toISOString(), machineSignature: 'bad',
    };
    expect(() => lifecycle.propose(proposal, { verifyMachine: () => false, verifyPreviousHost: () => false })).toThrow('host-key-machine-signature-invalid');
    lifecycle.propose({ ...proposal, machineSignature: 'valid' }, { verifyMachine: () => true, verifyPreviousHost: () => false });
    expect(lifecycle.snapshot().candidate?.state).toBe('quarantined');
    expect(() => lifecycle.propose({ ...proposal, generation: 3, previousGeneration: 2, publicKey: publicKey('c') }, { verifyMachine: () => true, verifyPreviousHost: () => false })).toThrow();
  });

  it('invalidates admissions after restart and prevents wall-clock rollback extending a lease', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-admission-'));
    roots.push(root);
    let wall = 10_000;
    let mono = 1_000;
    const clock = { wallNow: () => wall, monotonicNow: () => mono };
    const store = new SshPeerAdmissionStore(root, clock);
    const key = publicKey('k');
    store.reconcile([{ agentId: 'a', machineId: 'm', pairingEpoch: 1, clientGeneration: 1, observerBootId: 'boot-1', publicKey: key, expiresAt: new Date(wall + 300_000).toISOString() }]);
    const raw = Buffer.from(key.split(/\s+/)[1], 'base64');
    expect(store.authenticate(raw)).not.toBeNull();
    wall = 1; // hostile/backwards wall-clock jump
    mono = 301_001;
    expect(store.authenticate(raw)).toBeNull();
    expect(new SshPeerAdmissionStore(root, clock).authenticate(raw)).toBeNull();
  });

  it('requires live boots, current generations and observer-local monotonic freshness', () => {
    const proof = (source: string, target: string, boot: string): DirectionalSshProof => ({
      sourceMachineId: source, targetMachineId: target, pairingEpoch: 5, observerBootId: boot,
      endpointId: 'private', sourceClientKeyGeneration: 2, targetHostKeyGeneration: 4,
      targetHostKeyFingerprint: 'fp', verifiedAt: new Date(1_000).toISOString(),
      expiresAt: new Date(301_000).toISOString(), challengeDigest: 'digest', monotonicDeadlineMs: 500,
    });
    const a = proof('a', 'b', 'boot-a');
    const b = proof('b', 'a', 'boot-b');
    const context = {
      monotonicNow: 499, liveBootIds: new Set(['boot-a', 'boot-b']),
      sourceClientGenerations: new Map([['a', 2], ['b', 2]]),
      targetHostGenerations: new Map([['a', 4], ['b', 4]]),
    };
    expect(MutualSshVerifier.mutual(a, b, 2_000, context)).toBe(true);
    expect(MutualSshVerifier.mutual(a, b, 2_000, { ...context, monotonicNow: 500 })).toBe(false);
    expect(MutualSshVerifier.mutual(a, b, 2_000, { ...context, liveBootIds: new Set(['boot-a']) })).toBe(false);
  });

  it('covers all 90 ten-machine directions with bounded concurrency and healthy reserve', async () => {
    const machines = Array.from({ length: 10 }, (_, i) => `m-${i}`);
    const directions = machines.flatMap(sourceMachineId => machines
      .filter(targetMachineId => targetMachineId !== sourceMachineId)
      .map((targetMachineId, i) => ({ sourceMachineId, targetMachineId, healthy: i % 5 === 0 })));
    const scheduler = new MutualSshProbeScheduler(4, 300_000, 8_000);
    scheduler.validate(10);
    let active = 0;
    let peak = 0;
    const result = await scheduler.sweep(directions, async () => {
      active += 1; peak = Math.max(peak, active);
      await Promise.resolve();
      active -= 1;
    });
    expect(new Set(result.attempted).size).toBe(90);
    expect(result.peakConcurrency).toBeLessThanOrEqual(4);
    expect(peak).toBeLessThanOrEqual(4);
    expect(result.attempted.slice(0, 4).some(key => directions.find(d => `${d.sourceMachineId}->${d.targetMachineId}` === key)?.healthy)).toBe(true);
  });

  it('finishes 90 full 8-second timeout paths inside the five-minute proof window', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const machines = Array.from({ length: 10 }, (_, i) => `timeout-${i}`);
      const directions = machines.flatMap(sourceMachineId => machines.filter(targetMachineId => targetMachineId !== sourceMachineId).map(targetMachineId => ({ sourceMachineId, targetMachineId, healthy: false })));
      const scheduler = new MutualSshProbeScheduler(4, 300_000, 8_000);
      const sweep = scheduler.sweep(directions, () => new Promise<void>(resolve => setTimeout(resolve, 8_000)));
      await vi.advanceTimersByTimeAsync(184_000);
      const result = await sweep;
      expect(result.attempted).toHaveLength(90);
      expect(result.peakConcurrency).toBe(4);
      expect(result.elapsedMs).toBe(184_000);
      expect(result.elapsedMs).toBeLessThan(300_000);
    } finally { vi.useRealTimers(); }
  });

  it('rejects delayed journal proofs after restart and revoke→re-pair epoch change', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-runtime-'));
    roots.push(root);
    const sourceKeys = generateKeyPairSync('ed25519');
    const selfKeys = generateKeyPairSync('ed25519');
    const peers: MutualSshPeer[] = [];
    const signature = (key: typeof sourceKeys.privateKey, payload: string) => sign(null, Buffer.from(payload), key).toString('base64');
    const deps = (boot: string) => ({
      stateDir: root, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'self-fp',
      observerBootId: boot, bindHost: '127.0.0.1', bindPort: 0, dryRun: true, requiredForReadiness: true,
      machineIds: ['self', 'target', 'source'],
      listPeers: () => peers,
      send: async () => ({}), sign: (payload: string) => signature(selfKeys.privateKey, payload),
      verify: (machineId: string, payload: string, sig: string) => {
        const key = machineId === 'source' ? sourceKeys.publicKey : selfKeys.publicKey;
        return verifySignature(null, Buffer.from(payload), key, Buffer.from(sig, 'base64'));
      },
    });
    const first = new MutualSshRuntime(deps('self-boot-1'));
    await first.start();
    expect(first.status()).toMatchObject({ enrollmentState: 'ready', readinessRequired: true, ready: true });
    expect(first.status()).not.toHaveProperty('bootstrapFailures');
    peers.push({ machineId: 'source', pairingEpoch: 7, machineFingerprint: 'source-fp', endpoints: [] });
    expect(first.status()).toMatchObject({ enrollmentState: 'ssh-bootstrap', readinessRequired: true, ready: false });
    const unsignedAdvert: Omit<SshBootstrapAdvert, 'machineSignature'> = {
      machineId: 'source', agentId: 'agent', pairingEpoch: 7, observerBootId: 'source-boot-1',
      clientKeyGeneration: 2, hostKeyGeneration: 1, clientPublicKey: publicKey('s'),
      sshHostPublicKeys: [publicKey('h')], endpoints: [], issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      answers: { machineId: 'self', pairingEpoch: 7, observerBootId: 'self-boot-1' },
    };
    first.handleAdvert({ ...unsignedAdvert, machineSignature: signature(sourceKeys.privateKey, canonicalSshBootstrapAdvert(unsignedAdvert)) }, 'source');
    const unsignedProof: Omit<DirectionalSshProof, 'machineSignature' | 'monotonicDeadlineMs'> = {
      sourceMachineId: 'source', targetMachineId: 'self',
      pairingEpoch: sharedPairingEpoch({ machineId: 'source', pairingEpoch: 7 }, { machineId: 'self', pairingEpoch: 7 }), observerBootId: 'source-boot-1',
      endpointId: 'private', sourceClientKeyGeneration: 2, targetHostKeyGeneration: 1,
      targetHostKeyFingerprint: 'host-fp', verifiedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(), challengeDigest: 'challenge',
    };
    const proof = { ...unsignedProof, machineSignature: signature(sourceKeys.privateKey, canonicalDirectionalSshProof(unsignedProof)) };
    expect(first.handleJournalProof(proof, 'source')).toBe(true);
    peers[0] = { ...peers[0], pairingEpoch: 8 };
    expect(first.handleJournalProof(proof, 'source')).toBe(false);
    await first.rollback();
    expect(first.status()).toMatchObject({ enrollmentState: 'ready', readinessRequired: false, ready: true });

    peers[0] = { ...peers[0], pairingEpoch: 7 };
    await new Promise(resolve => setTimeout(resolve, 2));
    const restarted = new MutualSshRuntime(deps('self-boot-2'));
    await restarted.start();
    restarted.handleAdvert({ ...unsignedAdvert, machineSignature: signature(sourceKeys.privateKey, canonicalSshBootstrapAdvert(unsignedAdvert)) }, 'source');
    expect(restarted.handleJournalProof(proof, 'source')).toBe(false);
    await restarted.rollback();
  });

  it('maps environmental failures to stable non-security blocked reasons', () => {
    expect(classifyMutualSshFailure(new Error('EADDRINUSE'))).toBe('port-collision');
    expect(classifyMutualSshFailure(new Error('EACCES firewall'))).toBe('firewall-denied');
    expect(classifyMutualSshFailure(new Error('ENETUNREACH from VPN route'))).toBe('vpn-route-unavailable');
    expect(classifyMutualSshFailure(new Error('system-sleep detected'))).toBe('system-sleep');
  });

  it('scrubs endpoint-shaped hosts without destroying dotted JavaScript diagnostics', () => {
    for (const diagnostic of [
      'Cannot find module.exports in package.json',
      'TypeError: fs.readFileSync is not a function',
      'failed reading MutualSshRuntime.ts at line 42',
      'connect ECONNREFUSED, retry via socket.connect',
    ]) {
      expect(captureMutualSshFailure(new Error(diagnostic)).detail).toBe(diagnostic);
    }

    const failure = new Error('bootstrap exploded at echo-laptop.internal; getaddrinfo ENOTFOUND echo-laptop; route vanished at [fe80::1]');
    expect(classifyMutualSshFailure(failure)).toBe('unknown');
    const captured = captureMutualSshFailure(failure);
    expect(captured.detail).toContain('[REDACTED:hostname]');
    expect(captured.detail).toContain('[REDACTED:address]');
    expect(captured.detail).not.toContain('echo-laptop');
    expect(captured.detail).not.toContain('fe80::1');
    expect(captureMutualSshFailure(new Error('\u0000 \n\t')).detail).toBe('<empty error detail after scrubbing>');
  });

  it('surfaces bounded scrubbed evidence when endpoint bootstrap classification is unknown', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-unknown-bootstrap-'));
    roots.push(root);
    const publicKeyMaterial = `ssh-ed25519 ${'B'.repeat(64)} echo-laptop.internal`;
    const privateKey = `-----BEGIN OPENSSH PRIVATE KEY-----\n${'A'.repeat(96)}\n-----END OPENSSH PRIVATE KEY-----`;
    const failure = new Error(`bootstrap exploded at echo-laptop.internal while reading module.exports in package.json using ${publicKeyMaterial} and ${privateKey} ${'diagnostic '.repeat(80)}`);
    expect(classifyMutualSshFailure(failure)).toBe('unknown');
    const listen = vi.spyOn(MachineSshEndpoint.prototype, 'listen').mockRejectedValue(failure);
    const runtime = new MutualSshRuntime({
      stateDir: root,
      agentId: 'agent',
      selfMachineId: 'self',
      selfMachineFingerprint: 'self-fp',
      observerBootId: 'self-boot',
      bindHost: '127.0.0.1',
      bindPort: 0,
      dryRun: false,
      requiredForReadiness: true,
      machineIds: ['self', 'peer'],
      listPeers: () => [{ machineId: 'peer', pairingEpoch: 1, machineFingerprint: 'peer-fp', endpoints: [] }],
      send: async () => ({}),
      sign: () => 'x'.repeat(64),
      verify: () => true,
    });

    try {
      await runtime.start();
      const status = runtime.status();
      expect(status).toMatchObject({
        enrollmentState: 'ssh-bootstrap-blocked',
        listener: false,
        blockedReasons: ['unknown'],
        bootstrapFailures: [{
          machineId: 'self',
          reason: 'unknown',
          failureClass: 'unknown',
          detail: expect.stringContaining('bootstrap exploded'),
        }],
      });
      const detail = status.bootstrapFailures?.[0]?.detail ?? '';
      expect(detail).toContain('[REDACTED:hostname]');
      expect(detail).toContain('[REDACTED:ssh-key]');
      expect(detail).toContain('[REDACTED:pem-private-key]');
      expect(detail).toContain('module.exports');
      expect(detail).toContain('package.json');
      expect(detail).not.toContain('echo-laptop.internal');
      expect(detail).not.toContain('B'.repeat(64));
      expect(detail).not.toContain('BEGIN OPENSSH PRIVATE KEY');
      expect(detail.length).toBeLessThanOrEqual(512);
    } finally {
      await runtime.rollback();
      listen.mockRestore();
    }
  });

  it('refuses non-CGNAT public 100/8 binds and leaves personal SSH byte-identical through rollback', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-isolation-'));
    roots.push(root);
    const personal = path.join(root, 'home', '.ssh');
    fs.mkdirSync(personal, { recursive: true });
    for (const [name, body] of [['id_ed25519', 'personal-private'], ['config', 'Host *\n  IdentityFile personal'], ['known_hosts', 'example key'], ['authorized_keys', 'operator key']]) fs.writeFileSync(path.join(personal, name), body);
    const before = Object.fromEntries(fs.readdirSync(personal).map(name => [name, fs.readFileSync(path.join(personal, name))]));
    const stateDir = path.join(root, 'state');
    const identity = new MachineSshIdentity(stateDir, 'agent', 'self').ensure();
    const admissions = new SshPeerAdmissionStore(stateDir);
    const endpoint = new MachineSshEndpoint({ hostPrivateKeyPath: identity.hostPrivateKeyPath, admissionStore: admissions, machineId: 'self', machineFingerprint: 'fp', hostGeneration: 1, respond: () => { throw new Error('unused'); } });
    await expect(endpoint.listen('100.10.20.30', 42000)).rejects.toThrow('ssh-public-bind-refused');
    const runtime = new MutualSshRuntime({ stateDir, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'fp', observerBootId: 'self-boot', bindHost: '127.0.0.1', bindPort: 0, dryRun: true, machineIds: ['self'], listPeers: () => [], send: async () => ({}), sign: () => 'x'.repeat(64), verify: () => true });
    await runtime.start();
    await runtime.rollback();
    for (const [name, bytes] of Object.entries(before)) expect(fs.readFileSync(path.join(personal, name))).toEqual(bytes);
  });

  it('the start does not wait for a machine that never answers, and the round goes on beside it', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-silent-peer-'));
    roots.push(root);
    const asked: string[] = [];
    const rows: string[] = [];
    let giveUp: () => void = () => {};
    const runtime = new MutualSshRuntime({
      stateDir: root, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'self-fp', observerBootId: 'self-boot',
      bindHost: '127.0.0.1', bindPort: 0, dryRun: true, machineIds: ['self', 'silent', 'next'],
      listPeers: () => ['silent', 'next'].map(machineId => ({ machineId, pairingEpoch: 1, machineFingerprint: `${machineId}-fp`, endpoints: [] })),
      send: (machineId) => {
        asked.push(machineId);
        return machineId === 'silent' ? new Promise((_, reject) => { giveUp = () => reject(new Error('timeout')); }) : Promise.resolve({});
      },
      sign: () => 'x'.repeat(64), verify: () => true, audit: event => { rows.push(String(event.type)); },
    });
    let started = false;
    const start = runtime.start().then(() => { started = true; });
    try {
      await waitFor(() => asked.length > 0, 8_000);
      await new Promise(resolve => setImmediate(resolve));
      expect(started).toBe(true);
      expect(asked).toEqual(['silent']);
      expect(rows).not.toContain('dry-run'); // the round is not through yet
      giveUp();
      await waitFor(() => rows.includes('dry-run'), 8_000);
      expect(asked).toEqual(['silent', 'next']);
    } finally {
      giveUp();
      await start;
      await runtime.rollback();
    }
  }, 20_000);

  it('a first round that fails is written down and does not end the start', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-failed-round-'));
    roots.push(root);
    const rows: Record<string, unknown>[] = [];
    let broken = false;
    const runtime = new MutualSshRuntime({
      stateDir: root, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'self-fp', observerBootId: 'self-boot',
      bindHost: '127.0.0.1', bindPort: 0, dryRun: true, machineIds: ['self'],
      listPeers: () => { if (broken) throw new Error('machine list unreadable'); return []; },
      send: async () => ({}), sign: () => 'x'.repeat(64), verify: () => true, audit: event => { rows.push(event); },
    });
    broken = true;
    await runtime.start();
    await waitFor(() => rows.some(row => row.type === 'round-failed'), 8_000);
    broken = false;
    await runtime.tick();
    expect(rows.at(-1)).toMatchObject({ type: 'dry-run', wouldProbe: 0 });
    await runtime.rollback();
  }, 20_000);

  it('takes only a well-formed machine list', () => {
    expect(sshMachineList(['a', 'b'])).toEqual(['a', 'b']);
    expect(sshMachineList([])).toEqual([]);
    for (const broken of [undefined, null, 'a', {}, ['a', 1], ['self ', 'listed'], [' a'], ['']]) expect(sshMachineList(broken)).toBeUndefined();
  });

  const listRuntime = (machineIds: string[] | undefined, extra: { asked?: string[]; dryRun?: boolean; keysDryRun?: boolean; peers?: string[] | (() => string[]); home?: string; revoked?: string[] } = {}) => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-list-'));
    roots.push(stateDir);
    return new MutualSshRuntime({
      stateDir, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'fp', observerBootId: 'self-boot', bindHost: '127.0.0.1', bindPort: 0,
      dryRun: extra.dryRun ?? true, machineIds, revokedMachineIds: () => extra.revoked ?? [],
      ...(extra.home ? { peerExecution: { agentHome: extra.home, dryRun: extra.keysDryRun ?? false, requiredForReadiness: false } } : {}),
      listPeers: () => (typeof extra.peers === 'function' ? extra.peers() : extra.peers ?? ['listed', 'other']).map(machineId => ({ machineId, pairingEpoch: 1, machineFingerprint: `${machineId}-fp`, endpoints: [] })),
      send: async id => { extra.asked?.push(id); return {}; }, sign: () => 'x'.repeat(64), verify: () => true,
    });
  };

  /** Starts, then waits until the first round, which runs beside the start, is through. */
  const begin = async (runtime: MutualSshRuntime) => {
    await runtime.start();
    await waitFor(() => !(runtime as unknown as { running: boolean }).running, 8_000, 5);
  };

  it('a machine off the list is not asked, not answered and not shown', async () => {
    const now = Date.now();
    const asked: string[] = [];
    const advert = (machineId: string): SshBootstrapAdvert => ({
      machineId, agentId: 'agent', pairingEpoch: 1, observerBootId: `${machineId}-boot`, clientKeyGeneration: 1, hostKeyGeneration: 1,
      clientPublicKey: publicKey(machineId), sshHostPublicKeys: [publicKey(`h${machineId}`)], endpoints: [],
      issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(), machineSignature: 'x'.repeat(64),
    });
    const runtime = listRuntime(['self', 'listed'], { asked });
    await begin(runtime);
    expect(asked).toEqual(['listed']);
    expect(runtime.status().pairs.map(pair => pair.machines[1])).toEqual(['listed']);
    expect(runtime.handleAdvert(advert('listed'), 'listed').advert.machineId).toBe('self');
    expect(() => runtime.handleAdvert(advert('other'), 'other')).toThrow('ssh-advert-machine-not-listed');
    await runtime.rollback();
  });

  it.each([['no list', undefined], ['an empty list', []], ['a list without this machine', ['listed', 'other']], ['only this machine', ['self']]])('%s reaches nobody and is never ready', async (_name, machineIds) => {
    const asked: string[] = [];
    const runtime = listRuntime(machineIds, { asked });
    await begin(runtime);
    expect(asked).toEqual([]);
    expect(runtime.status()).toMatchObject({ ready: false, enrollmentState: 'ssh-bootstrap-blocked', blockedReasons: ['no-machines-listed'], pairs: [] });
    await runtime.rollback();
  });

  it('an agent with a single machine stays ready without a list', async () => {
    const runtime = listRuntime([], { peers: [] });
    await begin(runtime);
    expect(runtime.status()).toMatchObject({ ready: true, enrollmentState: 'ready', blockedReasons: [] });
    await runtime.rollback();
  });

  describe('login keys across start and stop', () => {
    const operatorLine = 'ssh-ed25519 b3BlcmF0b3I= operator';
    const held = () => {
      const home = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-keys-'));
      roots.push(home);
      const store = new PeerAuthorizedKeys(home, false);
      fs.mkdirSync(path.dirname(store.file), { recursive: true });
      fs.writeFileSync(store.file, `${operatorLine}\n`);
      for (const machineId of ['listed', 'other', 'revoked']) store.reconcile({ agentId: 'agent', machineId, pairingEpoch: 1, clientKeyGeneration: 1, publicKey: publicKey(machineId) });
      // A blank line and no line end: any needless rewrite would show.
      fs.writeFileSync(store.file, `\n${fs.readFileSync(store.file, 'utf8').trimEnd()}`);
      return { home, store, read: () => fs.readFileSync(store.file, 'utf8') };
    };

    it('practice leaves the file byte for byte, at start and at stop', async () => {
      const { home, read } = held();
      const before = read();
      const runtime = listRuntime(['self', 'listed'], { home, keysDryRun: true, revoked: ['revoked'] });
      await begin(runtime);
      expect(runtime.status().retainedAccess).toEqual(['other', 'revoked']);
      await runtime.rollback();
      expect(read()).toBe(before);
    });

    it('a proven key outlives stop and restart; written off the list or revoked, it goes', async () => {
      const { home, store, read } = held();
      for (let boot = 0; boot < 2; boot += 1) {
        const runtime = listRuntime(['self', 'listed'], { home, revoked: ['revoked'] });
        await begin(runtime);
        expect(store.machines('agent')).toEqual(['listed']);
        expect(runtime.status()).not.toHaveProperty('retainedAccess');
        await runtime.rollback();
        expect(store.machines('agent')).toEqual(['listed']);
      }
      expect(read()).toContain(operatorLine);
      const excluded = listRuntime(['self'], { home });
      await begin(excluded);
      await excluded.rollback();
      expect(read()).toBe(`${operatorLine}\n`);
    });

    it.each([['no list', undefined], ['a number in it', ['self', 7]], ['a stray space', ['self ', 'listed']], ['a blank id', ['']]])('%s is not an exclusion', async (_name, written) => {
      const { home, read } = held();
      const before = read();
      const runtime = listRuntime(sshMachineList(written) as string[] | undefined, { home });
      await begin(runtime);
      expect(runtime.status()).toMatchObject({ pairs: [], ready: false, retainedAccess: ['listed', 'other', 'revoked'] });
      await runtime.rollback();
      expect(read()).toBe(before);
    });

    it('a registry that disappears between two rounds takes no key; a revocation does', async () => {
      const { home, store } = held();
      let peers = ['listed'];
      const revoked: string[] = [];
      const runtime = listRuntime(['self', 'listed'], { home, peers: () => peers, revoked });
      await begin(runtime);
      peers = [];
      await runtime.tick();
      expect(store.machines('agent')).toEqual(['listed']);
      expect(runtime.status().retainedAccess).toEqual(['listed']);
      // The registry comes back with this machine already revoked: no round saw it active again.
      revoked.push('listed');
      await runtime.tick();
      expect(store.machines('agent')).not.toContain('listed');
      await runtime.rollback();
    });

    it('a registry missing at boot that comes back: a revoked machine loses its key, a listed one keeps it', async () => {
      const { home, store } = held();
      let peers: string[] = [];
      const revoked: string[] = [];
      const runtime = listRuntime(['self', 'listed', 'revoked', 'other'], { home, peers: () => peers, revoked });
      await begin(runtime);
      expect(store.machines('agent')).toEqual(['listed', 'other', 'revoked']);
      peers = ['listed', 'other'];
      revoked.push('revoked');
      await runtime.tick();
      expect(store.machines('agent')).toEqual(['listed', 'other']);
      await runtime.rollback();
    });

    it('a listed machine that turns up between two reads of the registry keeps its key', async () => {
      const { home, store } = held();
      let reads = 0;
      const runtime = listRuntime(['self', 'listed'], { home, peers: () => (reads++ % 2 === 0 ? [] : ['listed', 'other']) });
      await begin(runtime);
      await runtime.tick();
      expect(store.machines('agent')).toEqual(['listed']);
      await runtime.rollback();
    });

    it('a missing machine registry removes no key, at either start', async () => {
      const { home, store, read } = held();
      const before = read();
      const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-no-registry-'));
      roots.push(empty);
      const machines = new MachineIdentityManager(empty);
      const runtime = listRuntime(['self', 'listed', 'other', 'revoked'], { home, peers: machines.getActiveMachines().map(row => row.machineId), revoked: machines.revokedMachineIds() });
      await begin(runtime);
      await runtime.rollback();
      expect(store.withdraw('agent', machines.revokedMachineIds()).changed).toBe(false);
      expect(read()).toBe(before);
    });

    it('a server without the feature withdraws revoked machines, and every key when it is switched off in writing', () => {
      const { store } = held();
      store.withdraw('agent', ['revoked']);
      expect(store.machines('agent')).toEqual(['listed', 'other']);
      const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
      expect(server).toContain('if (config.multiMachine?.peerExecution?.enabled === false) peerKeys.revokeUnknown(config.projectName, new Set());');
      expect(server).toContain('else peerKeys.withdraw(config.projectName, meshIdMgr.revokedMachineIds());');
      expect(server).toContain('machineIds: sshMod.sshMachineList(config.multiMachine?.mutualSsh?.machineIds)');
      expect(server).toContain('revokedMachineIds: () => meshIdMgr.revokedMachineIds()');
    });
  });

  it('surfaces a port collision as blocked and recovers on the next reconcile', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-ssh-port-recovery-'));
    roots.push(root);
    const blocker = net.createServer();
    await new Promise<void>((resolve, reject) => blocker.once('error', reject).listen(0, '127.0.0.1', resolve));
    const address = blocker.address();
    if (!address || typeof address === 'string') throw new Error('test-listener-address-missing');
    const runtime = new MutualSshRuntime({ stateDir: root, agentId: 'agent', selfMachineId: 'self', selfMachineFingerprint: 'fp', observerBootId: 'self-boot', bindHost: '127.0.0.1', bindPort: address.port, dryRun: false, machineIds: ['self'], listPeers: () => [], send: async () => ({}), sign: () => 'x'.repeat(64), verify: () => true });
    await runtime.start();
    expect(runtime.status().blockedReasons).toContain('port-collision');
    await new Promise<void>(resolve => blocker.close(() => resolve()));
    // The start's own first round may still be running; a second one does not begin before it ends.
    await waitFor(async () => { await runtime.tick(); return runtime.status().listener; }, 8_000);
    expect(runtime.status().listener).toBe(true);
    expect(runtime.status().blockedReasons).not.toContain('port-collision');
    await runtime.rollback();
  }, 10_000);
});
