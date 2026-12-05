import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { IdentityStore } from '../../src/core/IdentityStore.js';
import { loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { PairingSessionStore } from '../../src/core/PairingSessionStore.js';
import { onRestartRequested, announceRestartRequested, setRestartSignalDeadlineMs, _resetRestartSignalForTests } from '../../src/core/restartRequestSignal.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  CODEX_SINGLE_HOST_PIN, CODEX_SINGLE_HOST_TOPOLOGY_LOCK,
  sealCodexSingleHostCustody, readCodexSingleHostCustodySnapshot,
  withCodexSingleHostTopologyMutation,
} from '../../src/core/codexSingleHostCustody.js';
import {
  applyJoinerPairActivation, finishInviterPairActivation,
  requestPairActivationRestart, writeConfigAtomic,
} from '../../src/core/sessionPoolPairActivation.js';

const roots: string[] = [];
const locks: SingleInstanceLock[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  _resetRestartSignalForTests();
  for (const lock of locks.splice(0)) lock.release();
  for (const dir of roots.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'codex-single-host-writer-fences.cleanup' });
});
function newRoot(): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'single-host-writers-')));
  roots.push(root); return root;
}
const config = () => ({ updates: { autoApply: false }, memoryPrivacy: { codexSingleHostCustody: { provision: true, requestId: 'fixture_request_123456' } },
  multiMachine: { enabled: false, autoFailover: false, sessionPool: { enabled: false } } });
async function local() {
  const root = newRoot(), manager = new MachineIdentityManager(root, { detectFriendlyName: () => 'Fixture' });
  const identity = await manager.generateIdentity({ name: 'Fixture', role: 'awake' });
  fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify(config()), { mode: 0o600 });
  const lock = new SingleInstanceLock({ stateDir: root, hostname: () => 'fixture-host', env: {},
    isStateDirHostLocal: () => true, pidAlive: pid => pid === process.pid,
    selfStartedAt: () => 1000, pidStartedAt: () => 1000 });
  expect((await lock.acquire()).acquired).toBe(true); locks.push(lock);
  const input = { stateDir: root, config: config(), instanceLock: lock };
  return { root, manager, identity, input };
}
function authority(root: string): Record<string,string> {
  const result: Record<string,string> = {};
  for (const dir of ['machine','machines','state']) {
    const visit = (relative: string): void => {
      const target = path.join(root, relative); if (!fs.existsSync(target)) return;
      if (fs.lstatSync(target).isDirectory()) for (const file of fs.readdirSync(target).sort()) visit(path.join(relative,file));
      else result[relative] = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
    }; visit(dir);
  }
  return result;
}
function peer(identity: Awaited<ReturnType<typeof local>>['identity']) {
  return { ...identity, machineId: 'm_' + 'b'.repeat(32), name: 'Other fixture' };
}

describe('sealed single-host actual authority writer funnels', () => {
  it('publishes through the real registry writer under its caller-owned opaque exclusion', async () => {
    const f=await local();
    sealCodexSingleHostCustody(f.input);
    const registry=f.manager.loadRegistry();
    withCodexSingleHostTopologyMutation(f.root,'registry',registry,token=>f.manager.saveRegistry(registry,token));
    expect(f.manager.loadRegistry()).toEqual(registry);
    expect(fs.existsSync(path.join(f.root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))).toBe(false);
    expect(readCodexSingleHostCustodySnapshot(f.input)?.machineId).toBe(f.identity.machineId);
  });
  it('keeps a real local signer usable and permits only principal-preserving registry metadata', async () => {
    const f = await local(); const sealed = sealCodexSingleHostCustody(f.input);
    const signer = loadMachineSigner(f.root); expect(signer?.sign('synthetic record').machineId).toBe(f.identity.machineId);
    f.manager.touchMachine(f.identity.machineId); f.manager.updateNickname(f.identity.machineId, 'Fixture Name');
    expect(readCodexSingleHostCustodySnapshot(f.input)).toEqual(sealed);
    const current = f.manager.loadRegistry(), before = authority(f.root);
    const changed = structuredClone(current); changed.machines[f.identity.machineId].role = 'standby';
    expect(() => f.manager.saveRegistry(changed)).toThrow();
    const foreign = structuredClone(current); foreign.machines[peer(f.identity).machineId] = { ...current.machines[f.identity.machineId] };
    expect(() => f.manager.saveRegistry(foreign)).toThrow();
    const unknown = structuredClone(current) as unknown as Record<string,unknown>; unknown.extraAuthority = true;
    expect(() => f.manager.saveRegistry(unknown as unknown as typeof current)).toThrow();
    expect(authority(f.root)).toEqual(before);
  });

  it('refuses local key staging, regeneration, recovery and removal before the first authority effect', async () => {
    const f = await local(); sealCodexSingleHostCustody(f.input); const before = authority(f.root);
    expect(() => f.manager.rotateLocalKeys('synthetic denied')).toThrow();
    expect(() => f.manager.recoverLocalIdentity(f.identity, 'synthetic denied')).toThrow();
    expect(() => f.manager.prepareFreshPairingIdentity({ recoveryPublicKey: f.identity.signingPublicKey, recoveryEpoch: 1 })).toThrow();
    expect(() => f.manager.removeLocalIdentity()).toThrow();
    await expect(f.manager.generateIdentity({ force: true })).rejects.toThrow();
    expect(authority(f.root)).toEqual(before);
  });

  it('refuses peer establishment and direct revocation/epoch mutation without committing a journal', async () => {
    const f = await local(); sealCodexSingleHostCustody(f.input); const before = authority(f.root);
    expect(() => f.manager.storeRemoteIdentity(peer(f.identity))).toThrow();
    expect(() => f.manager.registerMachine(peer(f.identity))).toThrow();
    expect(() => new IdentityStore({ stateDir: f.root }).apply({ identity: peer(f.identity), scope: 'remote', actor: 'pairing-trust', path: 'pair' })).toThrow();
    expect(() => new IdentityStore({ stateDir: f.root }).markRevoked(f.identity.machineId)).toThrow();
    expect(() => f.manager.revokeMachine(f.identity.machineId, f.identity.machineId, 'synthetic denied')).toThrow();
    expect(authority(f.root)).toEqual(before);
  });

  it('refuses a valid interrupted identity transaction during constructor replay before registry/epoch/identity publication', async () => {
    const f = await local();
    const store = new IdentityStore({ stateDir: f.root, faultInjector: step => { if (step === 'after-journal') throw new Error('synthetic crash'); } });
    expect(() => store.apply({ identity: peer(f.identity), scope: 'remote', actor: 'pairing-trust', path: 'pair' })).toThrow('synthetic crash');
    const journal = fs.readFileSync(store.transactionPath);
    SafeFsExecutor.safeUnlinkSync(store.transactionPath, { operation: 'codex-single-host-writer-fences.synthetic-journal-park' });
    sealCodexSingleHostCustody(f.input);
    fs.writeFileSync(store.transactionPath, journal, { mode: 0o600 }); const before = authority(f.root);
    expect(() => new IdentityStore({ stateDir: f.root })).toThrow();
    expect(authority(f.root)).toEqual(before);
  });

  it('refuses interrupted direct registry publication during constructor revocation replay', async () => {
    const f = await local();
    const store = new IdentityStore({ stateDir: f.root, faultInjector: step => { if (step === 'after-journal') throw new Error('synthetic crash'); } });
    expect(() => store.revokeDurably(f.identity.machineId, f.identity.machineId, 'synthetic interrupted revoke')).toThrow('synthetic crash');
    const journal = fs.readFileSync(store.transactionPath);
    SafeFsExecutor.safeUnlinkSync(store.transactionPath, { operation: 'codex-single-host-writer-fences.synthetic-revocation-park' });
    sealCodexSingleHostCustody(f.input);
    fs.writeFileSync(store.transactionPath, journal, { mode: 0o600 }); const before = authority(f.root);
    expect(() => new IdentityStore({ stateDir: f.root })).toThrow();
    expect(authority(f.root)).toEqual(before);
    expect(f.manager.loadRegistry().machines[f.identity.machineId].status).toBe('active');
  });

  it('blocks pairing session save, activation configuration and async restart before their effects', async () => {
    const f = await local(); sealCodexSingleHostCustody(f.input); const before = authority(f.root), fileBefore = fs.readFileSync(path.join(f.root,'config.json'));
    expect(() => new PairingSessionStore(f.root).save({ code: 'synthetic-only', createdAt: Date.now(), failedAttempts: 0, maxAttempts: 3, expiryMs: 1000, consumed: false })).toThrow();
    expect(() => finishInviterPairActivation({ stateDir: f.root, decision: { activate: true, reason: 'first-pairing' }, telegram: null,
      pairingSessionId: 'synthetic', joinerMachineId: peer(f.identity).machineId, joinerEncryptionPublicKey: f.identity.encryptionPublicKey, now: new Date() })).toThrow();
    expect(() => applyJoinerPairActivation({ stateDir: f.root, configPath: path.join(f.root,'config.json'), response: { sessionPoolActivation: { version: 1 } },
      binding: { pairingSessionId: 'synthetic', joinerMachineId: f.identity.machineId }, encryptionPrivateKeyPem: null, now: new Date() })).toThrow();
    const changed = config(); changed.multiMachine.sessionPool.enabled = true;
    expect(() => writeConfigAtomic(path.join(f.root,'config.json'), changed)).toThrow();
    await expect(requestPairActivationRestart(f.root, new Date())).rejects.toThrow();
    expect(authority(f.root)).toEqual(before); expect(fs.readFileSync(path.join(f.root,'config.json'))).toEqual(fileBefore);
  });

  it('treats an incomplete durable pin as refusal before pairing and key writes', async () => {
    const f = await local(); fs.writeFileSync(path.join(f.root,CODEX_SINGLE_HOST_PIN), '{}', { mode: 0o600 }); const before = authority(f.root);
    expect(() => f.manager.rotateLocalKeys('synthetic denied')).toThrow();
    expect(() => new PairingSessionStore(f.root).save({ code: 'synthetic-only', createdAt: Date.now(), failedAttempts: 0, maxAttempts: 3, expiryMs: 1000, consumed: false })).toThrow();
    expect(authority(f.root)).toEqual(before);
  });

  it('holds one physical exclusion across nested identity/registry commit and rejects a separate writer at the commit barrier', async () => {
    const f = await local(), contender = new MachineIdentityManager(f.root);
    const rename = fs.renameSync, observed: boolean[] = [];
    vi.spyOn(fs,'renameSync').mockImplementation((source,dest) => {
      if (String(dest) === f.manager.registryPath) {
        observed.push(fs.existsSync(path.join(f.root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK)));
        expect(() => contender.saveRegistry(contender.loadRegistry())).toThrow();
      }
      return rename(source,dest);
    });
    f.manager.touchMachine(f.identity.machineId);
    expect(observed).toEqual([true]);
    expect(fs.existsSync(path.join(f.root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))).toBe(false);
    withCodexSingleHostTopologyMutation(f.root,'local-identity',undefined, token => {
      expect(() => new IdentityStore({ stateDir: f.root, topologyToken: token }).apply({ identity: f.identity, scope: 'local', actor: 'self-bootstrap', path: 'bootstrap' }, token)).not.toThrow();
    });
  });

  it('retains the topology lock until the actual restart subscriber settles beyond the legacy deadline', async () => {
    const f = await local(); vi.useFakeTimers(); setRestartSignalDeadlineMs(5);
    let settle!: (value: 'confirmed') => void;
    onRestartRequested(() => new Promise(resolve => { settle = resolve; }));
    const legacy = announceRestartRequested({ requestedBy: 'synthetic-prior' });
    await vi.advanceTimersByTimeAsync(6); expect(await legacy).toBe('unconfirmed');
    let finished = false;
    const restart = requestPairActivationRestart(f.root, new Date()).then(() => { finished = true; });
    await vi.advanceTimersByTimeAsync(50);
    expect(finished).toBe(false);
    expect(fs.existsSync(path.join(f.root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))).toBe(true);
    expect(() => sealCodexSingleHostCustody(f.input)).toThrow();
    expect(fs.existsSync(path.join(f.root,'state/restart-requested.json'))).toBe(false);
    settle('confirmed'); await restart;
    expect(finished).toBe(true);
    expect(fs.existsSync(path.join(f.root,CODEX_SINGLE_HOST_TOPOLOGY_LOCK))).toBe(false);
    expect(fs.existsSync(path.join(f.root,'state/restart-requested.json'))).toBe(true);
  });

});
