import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdentityStore, IdentityStoreRefusal } from '../../src/core/IdentityStore.js';
import { commitIdentityFence } from '../../src/core/IdentityFence.js';
import { identityKeyLookup, signerKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MachineIdentity } from '../../src/core/types.js';

function identity(overrides: Partial<MachineIdentity> = {}): MachineIdentity {
  return {
    machineId: 'm_peer',
    signingPublicKey: 'signing-a',
    encryptionPublicKey: 'encryption-a',
    name: 'peer',
    platform: 'darwin-arm64',
    createdAt: '2026-08-30T00:00:00.000Z',
    capabilities: ['sessions'],
    keyEpoch: 0,
    recoveryEpoch: 0,
    ...overrides,
  };
}

describe('IdentityStore', () => {
  let root: string;
  let stateDir: string;
  let store: IdentityStore;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-store-'));
    stateDir = path.join(root, '.instar');
    store = new IdentityStore({ stateDir, now: () => Date.parse('2026-08-30T12:00:00.000Z') });
    fs.mkdirSync(path.join(stateDir, 'machines'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'machines', 'registry.json'), JSON.stringify({
      version: 1,
      machines: { m_peer: { name: 'peer', status: 'active', role: 'standby', pairedAt: 'x', lastSeen: 'x' } },
    }));
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/IdentityStore.test.ts' });
  });

  it('reads exact historical revocations in bounded reverse chunks across malformed and oversized audit rows', () => {
    store.apply({identity:identity(),scope:'remote',actor:'pairing-trust',path:'pair'});store.revokeDurably('m_peer','m_local','explicit test revocation');const original=store.readChanges().findLast(row=>row.path==='revocation')!,ledger=path.join(root,'logs','identity-changes.jsonl');
    fs.appendFileSync(ledger,'not-valid-json\n'+'x'.repeat(300*1024)+'\n');const reads=vi.spyOn(fs,'readSync'),whole=vi.spyOn(fs,'readFileSync');
    try{expect(store.findRevocationEvidence('m_peer',original.keyEpoch,original.newSigningFingerprint)).toEqual(original);expect(reads.mock.calls.length).toBeGreaterThan(1);expect(reads.mock.calls.every(call=>typeof call[3]==='number'&&call[3]<=64*1024)).toBe(true);expect(whole).not.toHaveBeenCalled();expect(store.findRevocationEvidence('missing-peer',original.keyEpoch,original.newSigningFingerprint)).toBeNull();}finally{reads.mockRestore();whole.mockRestore();}
  });
  it('refuses a hardlinked Native revocation ledger rather than treating an alias as original evidence', () => {
    store.apply({identity:identity(),scope:'remote',actor:'pairing-trust',path:'pair'});store.revokeDurably('m_peer','m_local','explicit test revocation');const original=store.readChanges().findLast(row=>row.path==='revocation')!,ledger=path.join(root,'logs','identity-changes.jsonl'),alias=path.join(root,'audit-alias.jsonl');fs.linkSync(ledger,alias);try{expect(()=>store.findRevocationEvidence('m_peer',original.keyEpoch,original.newSigningFingerprint)).toThrow('identity-revocation-ledger-invalid');}finally{SafeFsExecutor.safeUnlinkSync(alias,{operation:'identity-revocation-test:hardlink-alias'});}
  });

  it('establishes a first-hand recovery anchor only through pairing trust', () => {
    const first = identity({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1, recoveryAnchorProvenance: 'first-hand' });
    expect(() => store.apply({ identity: first, scope: 'remote', actor: 'replication-apply', path: 'replication' }))
      .toThrowError(IdentityStoreRefusal);
    store.apply({ identity: first, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    expect(store.loadIdentity('m_peer', 'remote')).toMatchObject({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1 });
  });

  it('requires exact next signing epoch and tombstones the old key', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    expect(() => store.apply({
      identity: identity({ signingPublicKey: 'signing-b', keyEpoch: 2 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation',
    })).toThrow(/stored \+ 1/);

    store.apply({
      identity: identity({ signingPublicKey: 'signing-b', keyEpoch: 1 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation',
    });
    expect(store.getEpoch('m_peer').signingTombstones).toHaveLength(1);
    expect(() => store.apply({
      identity: identity({ signingPublicKey: 'signing-a', keyEpoch: 2 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation',
    })).toThrow(/previously superseded/);
  });

  it('refuses a signing rotation that also replaces the recovery root', () => {
    store.apply({
      identity: identity({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1 }),
      scope: 'remote', actor: 'pairing-trust', path: 'pair',
    });
    expect(() => store.apply({
      identity: identity({ signingPublicKey: 'signing-b', keyEpoch: 1, recoveryPublicKey: 'recovery-b', recoveryEpoch: 2 }),
      scope: 'remote', actor: 'operator', path: 'signing-rotation',
    })).toThrow(/recovery trust fields/);
  });

  it('refuses metadata, provenance, and encryption-only mutations on a signing path', () => {
    const established = identity({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1, recoveryAnchorProvenance: 'first-hand' });
    store.apply({ identity: established, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    expect(() => store.apply({
      identity: { ...established, name: 'attacker-renamed', signingPublicKey: 'signing-b', keyEpoch: 1 },
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation',
    })).toThrow(/metadata/);
    expect(() => store.apply({
      identity: { ...established, recoveryAnchorProvenance: 'replicated', signingPublicKey: 'signing-b', keyEpoch: 1 },
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation',
    })).toThrow(/recovery trust fields/);
    expect(() => store.apply({
      identity: { ...established, encryptionPublicKey: 'encryption-b' },
      scope: 'remote', actor: 'replication-apply', path: 'replication',
    })).toThrow(/only with a signing-key rotation/);
  });

  it('keeps revocation sticky except for a fresh pairing-trust mutation', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    fs.mkdirSync(path.join(stateDir, 'machines'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'machines', 'registry.json'), JSON.stringify({
      version: 1,
      machines: { m_peer: { name: 'peer', status: 'revoked', role: 'standby', pairedAt: 'x', lastSeen: 'x', revokedAt: 'x' } },
    }));
    expect(() => store.apply({ identity: identity(), scope: 'remote', actor: 'reannounce', path: 'signing-rotation' }))
      .toThrow(/fresh operator pairing/);
    expect(() => store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair', clearRevocation: true }))
      .not.toThrow();
  });

  it('appends an attributable audit row for every accepted mutation', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair', acceptedBy: 'm_local' });
    expect(store.readChanges()).toEqual([expect.objectContaining({
      machineId: 'm_peer', actor: 'pairing-trust', path: 'pair', keyEpoch: 0, acceptedBy: 'm_local',
    })]);
  });

  it('indexes only accepted signing rotations until the exact epoch is acknowledged', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    expect(store.listUnacknowledged()).toEqual([]);
    store.apply({
      identity: identity({ signingPublicKey: 'signing-b', keyEpoch: 1 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local',
    });
    expect(store.hasUnacknowledged('m_peer')).toBe(true);
    expect(store.listUnacknowledged()).toEqual([expect.objectContaining({ machineId: 'm_peer', keyEpoch: 1 })]);
    expect(store.acknowledge('m_peer', 0)).toBe(false);
    expect(store.acknowledge('m_peer', 1)).toBe(true);
    expect(store.hasUnacknowledged('m_peer')).toBe(false);
  });

  it('commits the independent revocation tombstone and registry state through one funnel', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    fs.mkdirSync(path.join(stateDir, 'machines'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'machines', 'registry.json'), JSON.stringify({
      version: 1,
      machines: { m_peer: { name: 'peer', status: 'active', role: 'awake', pairedAt: 'x', lastSeen: 'x' } },
    }));
    store.revoke('m_peer', 'm_local', 'operator removed peer');
    expect(store.getEpoch('m_peer').revokedAt).toBe('2026-08-30T12:00:00.000Z');
    expect(store.getEpoch('m_peer').signingTombstones).toHaveLength(1);
    const registry = JSON.parse(fs.readFileSync(path.join(stateDir, 'machines', 'registry.json'), 'utf8'));
    expect(registry.machines.m_peer).toMatchObject({ status: 'revoked', role: 'standby', revokedBy: 'm_local' });
    expect(store.readChanges().at(-1)).toMatchObject({ path: 'revocation', machineId: 'm_peer' });
  });

  it('restores a revoked principal only through a fresh +1 pairing and clears both authority surfaces', () => {
    const established = identity({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1, recoveryAnchorProvenance: 'first-hand' });
    store.apply({ identity: established, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    store.revoke('m_peer', 'm_local', 'operator removed peer');
    const revokedEpoch = store.getEpoch('m_peer');
    expect(revokedEpoch.signingTombstones).toHaveLength(1);
    expect(revokedEpoch.recoveryTombstones).toHaveLength(1);

    expect(() => store.apply({
      identity: established, scope: 'remote', actor: 'pairing-trust', path: 'pair', clearRevocation: true,
    })).toThrow(/previously superseded/);
    store.apply({
      identity: {
        ...established,
        signingPublicKey: 'signing-fresh', encryptionPublicKey: 'encryption-fresh', keyEpoch: 1,
        recoveryPublicKey: 'recovery-fresh', recoveryEpoch: 2,
      },
      scope: 'remote', actor: 'pairing-trust', path: 'pair', clearRevocation: true, acceptedBy: 'm_local',
    });
    expect(store.getEpoch('m_peer').keyEpoch).toBe(1);
    expect(store.getEpoch('m_peer').revokedAt).toBeUndefined();
    const registry = JSON.parse(fs.readFileSync(path.join(stateDir, 'machines', 'registry.json'), 'utf8'));
    expect(registry.machines.m_peer).toMatchObject({ status: 'active' });
    expect(registry.machines.m_peer.revokedAt).toBeUndefined();
  });

  it.each(['after-journal', 'after-epoch', 'after-registry', 'after-ledger'] as const)(
    'durably recovers the original native revocation transaction at %s', (faultStep) => {
      store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const crashing = new IdentityStore({stateDir, faultInjector: step => { if (step === faultStep) throw new Error('durable-native-crash'); }});
      expect(() => crashing.revokeDurably('m_peer', 'm_local', 'explicit durable native action')).toThrow('durable-native-crash');
      const original = JSON.parse(fs.readFileSync(store.transactionPath, 'utf8'));
      expect(original.durable).toBe(true);
      const recovered = new IdentityStore({stateDir});
      expect(recovered.getEpoch('m_peer').revokedAt).toBeTruthy();
      expect(recovered.readChanges().filter(row => row.transactionId === original.id)).toHaveLength(1);
      expect(fs.existsSync(store.transactionPath)).toBe(false);
    },
  );

  it('keeps the journal and active principal when the first durable journal barrier fails', () => {
    store.apply({identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair'});
    const original = fs.fsyncSync;
    // The journal's own barrier: the identity fence commits (and syncs) before the journal exists.
    const fault = vi.spyOn(fs, 'fsyncSync').mockImplementation(fd => {
      const opened = fs.fstatSync(fd);
      if (opened.isFile() && fs.existsSync(store.transactionPath) && opened.ino === fs.statSync(store.transactionPath).ino) throw new Error('native-journal-barrier');
      return original(fd);
    });
    try {
      expect(() => store.revokeDurably('m_peer', 'm_local', 'explicit action')).toThrow('native-journal-barrier');
      expect(store.getEpoch('m_peer').revokedAt).toBeUndefined();
      expect(fs.existsSync(store.transactionPath)).toBe(true);
      expect(() => new IdentityStore({stateDir})).toThrow('Pending identity transaction');
      expect(store.getEpoch('m_peer').revokedAt).toBeUndefined();
    } finally { fault.mockRestore(); }
    const recovered = new IdentityStore({stateDir});
    expect(recovered.getEpoch('m_peer').revokedAt).toBeTruthy();
    expect(recovered.readChanges().filter(row => row.path === 'revocation')).toHaveLength(1);
  });

  it.each(['after-journal', 'after-epoch', 'after-registry', 'after-ledger'] as const)(
    'recovers an interrupted revocation at %s with registry, tombstones, and one audit row',
    (faultStep) => {
      store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const crashing = new IdentityStore({
        stateDir,
        now: () => Date.parse('2026-08-30T12:10:00.000Z'),
        faultInjector: (step) => { if (step === faultStep) throw new Error(`simulated-revoke:${step}`); },
      });
      expect(() => crashing.revoke('m_peer', 'm_local', 'operator removed peer')).toThrow(`simulated-revoke:${faultStep}`);
      const recovered = new IdentityStore({ stateDir });
      const registry = JSON.parse(fs.readFileSync(path.join(stateDir, 'machines', 'registry.json'), 'utf8'));
      expect(registry.machines.m_peer).toMatchObject({ status: 'revoked', revokedBy: 'm_local' });
      expect(recovered.getEpoch('m_peer')).toMatchObject({ revokedAt: '2026-08-30T12:10:00.000Z' });
      expect(recovered.getEpoch('m_peer').signingTombstones).toHaveLength(1);
      expect(recovered.readChanges().filter((row) => row.path === 'revocation')).toHaveLength(1);
      expect(fs.existsSync(recovered.transactionPath)).toBe(false);
    },
  );

  it.each(['after-identity', 'after-registry'] as const)(
    'recovers fresh re-pair revocation clearing at %s',
    (faultStep) => {
      const established = identity({ recoveryPublicKey: 'recovery-a', recoveryEpoch: 1, recoveryAnchorProvenance: 'first-hand' });
      store.apply({ identity: established, scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      store.revoke('m_peer', 'm_local', 'operator removed peer');
      const crashing = new IdentityStore({
        stateDir,
        faultInjector: (step) => { if (step === faultStep) throw new Error(`simulated-repair:${step}`); },
      });
      expect(() => crashing.apply({
        identity: {
          ...established,
          signingPublicKey: 'signing-fresh', encryptionPublicKey: 'encryption-fresh', keyEpoch: 1,
          recoveryPublicKey: 'recovery-fresh', recoveryEpoch: 2,
        },
        scope: 'remote', actor: 'pairing-trust', path: 'pair', clearRevocation: true, acceptedBy: 'm_local',
      })).toThrow(`simulated-repair:${faultStep}`);
      const recovered = new IdentityStore({ stateDir });
      const registry = JSON.parse(fs.readFileSync(path.join(stateDir, 'machines', 'registry.json'), 'utf8'));
      expect(registry.machines.m_peer).toMatchObject({ status: 'active' });
      expect(registry.machines.m_peer.revokedAt).toBeUndefined();
      expect(recovered.loadIdentity('m_peer', 'remote')).toMatchObject({ signingPublicKey: 'signing-fresh', keyEpoch: 1 });
      expect(recovered.readChanges().filter((row) => row.path === 'pair')).toHaveLength(2);
    },
  );

  it.each(['after-journal', 'after-epoch', 'after-unacknowledged', 'after-ledger', 'after-private-keys', 'after-identity', 'after-registry'] as const)(
    'recovers an interrupted multi-file trust transaction at %s exactly once',
    (faultStep) => {
      store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const crashing = new IdentityStore({
        stateDir,
        now: () => Date.parse('2026-08-30T12:05:00.000Z'),
        faultInjector: (step) => { if (step === faultStep) throw new Error(`simulated-crash:${step}`); },
      });
      expect(() => crashing.apply({
        identity: identity({ signingPublicKey: 'signing-b', encryptionPublicKey: 'encryption-b', keyEpoch: 1 }),
        scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local',
      })).toThrow(`simulated-crash:${faultStep}`);

      const recovered = new IdentityStore({ stateDir });
      expect(recovered.loadIdentity('m_peer', 'remote')).toMatchObject({
        signingPublicKey: 'signing-b', encryptionPublicKey: 'encryption-b', keyEpoch: 1,
      });
      expect(recovered.getEpoch('m_peer').keyEpoch).toBe(1);
      expect(recovered.signingKeyHistory('m_peer')).toEqual([
        expect.objectContaining({ epoch: 0, publicKey: 'signing-a', validFrom: '2026-08-30T12:00:00.000Z', validUntil: '2026-08-30T12:05:00.000Z' }),
        expect.objectContaining({ epoch: 1, publicKey: 'signing-b', validFrom: '2026-08-30T12:05:00.000Z', validUntil: null }),
      ]);
      expect(recovered.listUnacknowledged()).toEqual([expect.objectContaining({ machineId: 'm_peer', keyEpoch: 1 })]);
      expect(recovered.readChanges().filter((row) => row.path === 'signing-rotation')).toHaveLength(1);
      expect(fs.existsSync(recovered.transactionPath)).toBe(false);
    },
  );

  it('fails closed when a pending journal disagrees with its authority projection', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    const crashing = new IdentityStore({
      stateDir,
      faultInjector: (step) => { if (step === 'after-journal') throw new Error('simulated-crash'); },
    });
    expect(() => crashing.apply({
      identity: identity({ signingPublicKey: 'signing-b', encryptionPublicKey: 'encryption-b', keyEpoch: 1 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local',
    })).toThrow('simulated-crash');
    const journal = JSON.parse(fs.readFileSync(crashing.transactionPath, 'utf8'));
    journal.epochs.machines.m_peer.keyEpoch = 99;
    fs.writeFileSync(crashing.transactionPath, JSON.stringify(journal));
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal is unreadable/);
    expect(store.loadIdentity('m_peer', 'remote')).toMatchObject({ signingPublicKey: 'signing-a', keyEpoch: 0 });
  });

  it('rolls private keys back before the identity commit point and finishes them on boot recovery', () => {
    const local = identity({ machineId: 'm_local' });
    store.apply({ identity: local, scope: 'local', actor: 'self-bootstrap', path: 'bootstrap' });
    const machineDir = path.join(stateDir, 'machine');
    const signingTarget = path.join(machineDir, 'signing-key.pem');
    const encryptionTarget = path.join(machineDir, 'encryption-key.pem');
    const signingStage = `${signingTarget}.stage.test`;
    const encryptionStage = `${encryptionTarget}.stage.test`;
    const signingBackup = `${signingTarget}.backup.test`;
    const encryptionBackup = `${encryptionTarget}.backup.test`;
    fs.writeFileSync(signingTarget, 'old-signing-private');
    fs.writeFileSync(encryptionTarget, 'old-encryption-private');
    fs.writeFileSync(signingStage, 'new-signing-private');
    fs.writeFileSync(encryptionStage, 'new-encryption-private');
    fs.writeFileSync(signingBackup, 'old-signing-private');
    fs.writeFileSync(encryptionBackup, 'old-encryption-private');
    const crashing = new IdentityStore({
      stateDir,
      faultInjector: (step) => { if (step === 'after-private-keys') throw new Error('simulated-private-key-crash'); },
    });
    expect(() => crashing.apply({
      identity: { ...local, signingPublicKey: 'signing-new', encryptionPublicKey: 'encryption-new', keyEpoch: 1 },
      scope: 'local', actor: 'self-bootstrap', path: 'signing-rotation',
      privateKeyReplacements: [
        { targetPath: signingTarget, stagedPath: signingStage, backupPath: signingBackup },
        { targetPath: encryptionTarget, stagedPath: encryptionStage, backupPath: encryptionBackup },
      ],
    })).toThrow('simulated-private-key-crash');
    expect(fs.readFileSync(signingTarget, 'utf8')).toBe('old-signing-private');
    expect(store.loadIdentity('m_local', 'local')?.keyEpoch).toBe(0);

    const recovered = new IdentityStore({ stateDir });
    expect(fs.readFileSync(signingTarget, 'utf8')).toBe('new-signing-private');
    expect(fs.readFileSync(encryptionTarget, 'utf8')).toBe('new-encryption-private');
    expect(recovered.loadIdentity('m_local', 'local')).toMatchObject({ keyEpoch: 1, signingPublicKey: 'signing-new' });
    expect(fs.existsSync(signingStage)).toBe(false);
    expect(fs.existsSync(signingBackup)).toBe(false);
  });

  const second = () => identity({ machineId: 'm_other', signingPublicKey: 'signing-o', encryptionPublicKey: 'encryption-o', name: 'other' });
  const pairBoth = () => {
    const registryPath = path.join(stateDir, 'machines', 'registry.json');
    const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
    registry.machines.m_other = { name: 'other', status: 'active', role: 'standby', pairedAt: 'x', lastSeen: 'x' };
    fs.writeFileSync(registryPath, JSON.stringify(registry));
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    store.apply({ identity: second(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
  };

  it('preserves the newer revocation across recovery', () => {
    pairBoth();
    const crashing = new IdentityStore({ stateDir, faultInjector: (step) => { if (step === 'after-journal') throw new Error('simulated-crash'); } });
    expect(() => crashing.revoke('m_peer', 'm_local', 'first')).toThrow('simulated-crash');
    const oldJournal = fs.readFileSync(store.transactionPath, 'utf8');
    new IdentityStore({ stateDir }).revoke('m_other', 'm_local', 'second');
    expect(store.getEpoch('m_peer').revokedAt).toBeTruthy();
    expect(store.getEpoch('m_other').revokedAt).toBeTruthy();

    fs.writeFileSync(store.transactionPath, oldJournal);
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal does not match/);
    expect(fs.readFileSync(store.transactionPath, 'utf8')).toBe(oldJournal);
    const epochs = JSON.parse(fs.readFileSync(store.epochPath, 'utf8'));
    expect(epochs.machines.m_other.revokedAt).toBeTruthy();
    const registry = JSON.parse(fs.readFileSync(path.join(stateDir, 'machines', 'registry.json'), 'utf8'));
    expect(registry.machines.m_other.status).toBe('revoked');
  });

  it('keeps the newest change after rotation', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    const crashing = new IdentityStore({ stateDir, faultInjector: (step) => { if (step === 'after-journal') throw new Error('simulated-crash'); } });
    expect(() => crashing.apply({
      identity: identity({ signingPublicKey: 'signing-b', encryptionPublicKey: 'encryption-b', keyEpoch: 1 }),
      scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local',
    })).toThrow('simulated-crash');
    const oldJournal = fs.readFileSync(store.transactionPath, 'utf8');
    const recovered = new IdentityStore({ stateDir });
    recovered.revoke('m_peer', 'm_local', 'compromised');
    expect(recovered.getEpoch('m_peer').revokedAt).toBeTruthy();

    fs.writeFileSync(store.transactionPath, oldJournal);
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal does not match/);
    expect(JSON.parse(fs.readFileSync(store.epochPath, 'utf8')).machines.m_peer.revokedAt).toBeTruthy();
  });

  it('reports a committed change without putting the warning in the identity and finishes on the next write', () => {
    const original = fs.openSync;
    const fault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
      if (file === path.join(folder(), '1.done.json') && typeof flags === 'number' && (flags & fs.constants.O_CREAT)) throw new Error('private fixture');
      return original(file, flags, mode);
    });
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const result = store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      expect(result.committed).toBe(true);
      expect(result.warning).toContain('Do not repeat');
      expect(result.warning).not.toContain('private fixture');
      expect(log.mock.calls).toEqual([[result.warning]]);
      expect(JSON.stringify(result)).not.toContain('warning');
      expect(() => store.retainCurrentSigningKeyHistory('m_peer')).toThrow(/New write refused/);
    } finally {
      fault.mockRestore();
      log.mockRestore();
    }
    new IdentityStore({ stateDir }).retainCurrentSigningKeyHistory('m_peer');
    expect(fs.existsSync(path.join(folder(), '2.done.json'))).toBe(true);
  });

  it.each(['after-journal', 'after-registry'] as const)(
    'warns once when startup cannot confirm completion of a change interrupted at %s',
    (faultStep) => {
      store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const crashing = new IdentityStore({
        stateDir, faultInjector: (step) => { if (step === faultStep) throw new Error('simulated-crash'); },
      });
      expect(() => crashing.apply({
        identity: identity({ signingPublicKey: 'signing-b', encryptionPublicKey: 'encryption-b', keyEpoch: 1 }),
        scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local',
      })).toThrow('simulated-crash');

      const original = fs.openSync;
      const fault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
        if (file === path.join(folder(), '2.done.json') && typeof flags === 'number' && (flags & fs.constants.O_CREAT)) throw new Error('private fixture');
        return original(file, flags, mode);
      });
      const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      let recovered: IdentityStore;
      try {
        recovered = new IdentityStore({ stateDir });
        expect(log.mock.calls).toHaveLength(1);
        expect(String(log.mock.calls[0][0])).toContain('Do not repeat');
        expect(JSON.stringify(log.mock.calls)).not.toMatch(/private fixture|m_peer|signing-b/);
        expect(recovered.getEpoch('m_peer').keyEpoch).toBe(1);
        expect(recovered.readChanges().filter((row) => row.path === 'signing-rotation')).toHaveLength(1);
        // Storage is still failing: the next ordinary write refuses and changes nothing.
        expect(() => recovered.retainCurrentSigningKeyHistory('m_peer')).toThrow(/New write refused/);
      } finally {
        fault.mockRestore();
        log.mockRestore();
      }
      recovered.retainCurrentSigningKeyHistory('m_peer');
      expect(fs.existsSync(path.join(folder(), '2.done.json'))).toBe(true);
      expect(fs.existsSync(path.join(folder(), '3.done.json'))).toBe(true);
      expect(recovered.loadIdentity('m_peer', 'remote')).toMatchObject({ signingPublicKey: 'signing-b', keyEpoch: 1 });
      expect(recovered.readChanges().filter((row) => row.path === 'signing-rotation')).toHaveLength(1);
    },
  );

  it('refuses a damaged completion receipt and still accepts revocation', () => {
    pairBoth();
    const original = fs.openSync;
    const fault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
      if (file === path.join(folder(), '3.done.json') && typeof flags === 'number' && (flags & fs.constants.O_CREAT)) throw new Error('read-only');
      return original(file, flags, mode);
    });
    try {
      expect(store.retainCurrentSigningKeyHistory('m_peer')).toBeTruthy();
    } finally {
      fault.mockRestore();
    }
    const owner = path.join(stateDir, 'state', 'identity-owner');
    const damaged = fs.readFileSync(owner, 'utf8').slice(0, -1) + '0'.repeat(64);
    fs.writeFileSync(owner, damaged);
    const restarted = new IdentityStore({ stateDir });
    expect(() => restarted.retainCurrentSigningKeyHistory('m_peer')).toThrow(/unfinished/);
    expect(fs.readFileSync(owner, 'utf8')).toBe(damaged);
    restarted.revokeDurably('m_peer', 'm_local', 'test');
    expect(restarted.getEpoch('m_peer').revokedAt).toBeTruthy();
    expect(fs.existsSync(path.join(folder(), '3.done.json'))).toBe(false);
  });

  it('requires completion before assigning the next generation', () => {
    pairBoth();
    const change = { kind: 'pair', machineId: 'm_peer' };
    expect(() => commitIdentityFence(stateDir, 1, change)).toThrow(/changed/);
    commitIdentityFence(stateDir, 2, change);
    expect(() => commitIdentityFence(stateDir, 3, change)).toThrow(/unfinished/);
    expect(fs.existsSync(path.join(folder(), '4.open.json'))).toBe(false);
    store.revokeDurably('m_peer', 'm_local', 'test');
    expect(store.getEpoch('m_peer').revokedAt).toBeTruthy();
  });

  it('serializes changes across store instances and recovers before the next write', () => {
    pairBoth();
    const other = new IdentityStore({ stateDir });
    const slow = new IdentityStore({ stateDir, faultInjector: step => {
      if (step === 'after-journal') other.markRevoked('m_other');
    } });
    expect(() => slow.revoke('m_peer', 'm_local', 'first')).toThrow(/in progress/);
    expect(fs.existsSync(store.transactionPath)).toBe(true);
    other.markRevoked('m_other');
    expect(store.getEpoch('m_peer').revokedAt).toBeTruthy();
    expect(store.getEpoch('m_other').revokedAt).toBeTruthy();
  });

  it('removes only the journal it completed', () => {
    pairBoth();
    const replacement = JSON.stringify({ id: 'another-change' });
    const writer = new IdentityStore({ stateDir, faultInjector: step => {
      if (step === 'after-ledger') fs.writeFileSync(store.transactionPath, replacement);
    } });
    expect(() => writer.revoke('m_peer', 'm_local', 'first')).toThrow(/journal does not match/);
    expect(fs.readFileSync(store.transactionPath, 'utf8')).toBe(replacement);
  });

  const folder = () => path.join(stateDir, 'state', 'identity-fence');
  const removeRecords = () => SafeFsExecutor.safeRmSync(folder(), {
    recursive: true, force: true, operation: 'tests/unit/IdentityStore.test.ts',
  });

  it('continues a pending update from an earlier installation once', () => {
    pairBoth();
    const interrupted = new IdentityStore({ stateDir, faultInjector: step => {
      if (step === 'after-journal') throw new Error('pause');
    } });
    expect(() => interrupted.revokeDurably('m_peer', 'm_local', 'first')).toThrow('pause');
    const journal = JSON.parse(fs.readFileSync(store.transactionPath, 'utf8'));
    delete journal.fence;
    SafeFsExecutor.safeUnlinkSync(path.join(stateDir, 'state', 'identity-owner'), { operation: 'tests/unit/IdentityStore.test.ts' });
    removeRecords();
    fs.writeFileSync(store.transactionPath, JSON.stringify(journal, null, 2));
    const updated = new IdentityStore({ stateDir });
    expect(updated.getEpoch('m_peer').revokedAt).toBeTruthy();
    updated.revoke('m_other', 'm_local', 'second');
    fs.writeFileSync(store.transactionPath, JSON.stringify(journal, null, 2));
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal does not match/);
    expect(updated.getEpoch('m_other').revokedAt).toBeTruthy();
  });

  for (const damage of ['absent', 'malformed', 'wrong type', 'incomplete']) {
    it(`keeps revocation available with ${damage} generation storage`, () => {
      store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const held = identityKeyLookup(stateDir);
      const hash = signerKeyHashOf('signing-a');
      expect(held('m_peer', hash, Date.now()).status).toBe('ok');
      if (damage === 'malformed') fs.writeFileSync(path.join(folder(), '1.open.json'), '{');
      else if (damage === 'incomplete') fs.writeFileSync(path.join(folder(), '2.done.json'), '{}');
      else {
        removeRecords();
        if (damage === 'wrong type') fs.writeFileSync(folder(), 'file');
      }
      new IdentityStore({ stateDir }).revokeDurably('m_peer', 'm_local', 'test');
      expect(store.getEpoch('m_peer').revokedAt).toBeTruthy();
      expect(held('m_peer', hash, Date.now() + 1000).status).toBe('unknown');
    });
  }

  it('reflects a revocation with read-only generation storage', () => {
    store.apply({ identity: identity(), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
    const held = identityKeyLookup(stateDir);
    const hash = signerKeyHashOf('signing-a');
    expect(held('m_peer', hash, Date.now()).status).toBe('ok');
    const original = fs.openSync;
    const fault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
      if (file === path.join(folder(), '2.open.json')) throw new Error('read-only');
      return original(file, flags, mode);
    });
    try {
      store.revokeDurably('m_peer', 'm_local', 'test');
    } finally {
      fault.mockRestore();
    }
    expect(fs.existsSync(path.join(folder(), '2.open.json'))).toBe(false);
    expect(held('m_peer', hash, Date.now() + 1000).status).toBe('unknown');
  });

  for (const restored of [false, true]) {
    it(`resumes a recorded revocation with generation writes restored = ${restored}`, () => {
      pairBoth();
      const writer = new IdentityStore({ stateDir, faultInjector: step => {
        if (step === 'after-journal') throw new Error('pause');
      } });
      const original = fs.openSync;
      const fault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
        if (file === path.join(folder(), '3.open.json')) throw new Error('read-only');
        return original(file, flags, mode);
      });
      let saved = '';
      try {
        expect(() => writer.revokeDurably('m_peer', 'm_local', 'first')).toThrow('pause');
        saved = fs.readFileSync(store.transactionPath, 'utf8');
        expect(JSON.parse(saved).degraded.generation).toBe(2);
        if (restored) fault.mockRestore();
        const resumed = new IdentityStore({ stateDir });
        expect(resumed.getEpoch('m_peer').revokedAt).toBeTruthy();
        expect(fs.existsSync(store.transactionPath)).toBe(false);
        resumed.revokeDurably('m_other', 'm_local', 'second');
      } finally {
        if (!restored) fault.mockRestore();
      }
      fs.writeFileSync(store.transactionPath, saved);
      expect(() => new IdentityStore({ stateDir })).toThrow(/journal does not match/);
      expect(fs.readFileSync(store.transactionPath, 'utf8')).toBe(saved);
      expect(store.getEpoch('m_other').revokedAt).toBeTruthy();
    });
  }

  it('distinguishes a journal without a matching generation from unreadable JSON', () => {
    pairBoth();
    const writer = new IdentityStore({ stateDir, faultInjector: step => {
      if (step === 'after-journal') throw new Error('pause');
    } });
    expect(() => writer.revoke('m_peer', 'm_local', 'test')).toThrow('pause');
    const journal = JSON.parse(fs.readFileSync(store.transactionPath, 'utf8'));
    delete journal.fence;
    fs.writeFileSync(store.transactionPath, JSON.stringify(journal));
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal does not match/);
    fs.writeFileSync(store.transactionPath, '{');
    expect(() => new IdentityStore({ stateDir })).toThrow(/journal is unreadable/);
  });

  it('resumes a revocation while generation storage is unavailable', () => {
    pairBoth();
    fs.writeFileSync(path.join(folder(), '2.open.json'), '{');
    const writer = new IdentityStore({ stateDir, faultInjector: step => {
      if (step === 'after-epoch') throw new Error('pause');
    } });
    expect(() => writer.revokeDurably('m_peer', 'm_local', 'test')).toThrow('pause');
    const resumed = new IdentityStore({ stateDir });
    expect(resumed.getEpoch('m_peer').revokedAt).toBeTruthy();
    expect(fs.existsSync(store.transactionPath)).toBe(false);
    expect(fs.readFileSync(path.join(folder(), '2.open.json'), 'utf8')).toBe('{');
  });

  it('reflects the first key change after upgrade without listing generation records on hits', () => {
    pairBoth();
    removeRecords();
    SafeFsExecutor.safeUnlinkSync(path.join(stateDir, 'state', 'identity-owner'), { operation: 'tests/unit/IdentityStore.test.ts' });
    const held = identityKeyLookup(stateDir);
    const hash = signerKeyHashOf('signing-a');
    expect(held('m_peer', hash, Date.now()).status).toBe('ok');
    store.revoke('m_peer', 'm_local', 'test');
    expect(held('m_peer', hash, Date.now() + 1000).status).toBe('unknown');
    const listing = vi.spyOn(fs, 'readdirSync');
    try {
      expect(held('m_peer', hash, Date.now() + 1000).status).toBe('unknown');
      expect(listing).not.toHaveBeenCalled();
    } finally {
      listing.mockRestore();
    }
  });

  const KEY_A = Buffer.from('signing-key-a').toString('base64');
  const KEY_B = Buffer.from('signing-key-b').toString('base64');
  const rotated = () => identity({ signingPublicKey: KEY_B, encryptionPublicKey: 'encryption-b', keyEpoch: 1 });
  describe('the signing-key history cache (AppRecordSignatures.identityKeyLookup)', () => {
    it('reflects revocation immediately', () => {
      store = new IdentityStore({ stateDir }); // real clock: the lookup compares against revokedAt
      store.apply({ identity: identity({ signingPublicKey: KEY_A }), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const held = identityKeyLookup(stateDir);
      const hash = signerKeyHashOf(KEY_A);
      expect(held('m_peer', hash, Date.now()).status).toBe('ok');
      store.revoke('m_peer', 'm_local', 'test');
      expect(held('m_peer', hash, Date.now() + 1000).status).toBe('unknown');
    });

    it('reflects rotation immediately', () => {
      store = new IdentityStore({ stateDir });
      store.apply({ identity: identity({ signingPublicKey: KEY_A }), scope: 'remote', actor: 'pairing-trust', path: 'pair' });
      const held = identityKeyLookup(stateDir);
      expect(held('m_peer', signerKeyHashOf(KEY_B), Date.now()).status).toBe('unknown');
      store.apply({ identity: rotated(), scope: 'remote', actor: 'reannounce', path: 'signing-rotation', acceptedBy: 'm_local' });
      expect(held('m_peer', signerKeyHashOf(KEY_B), Date.now() + 1000).status).toBe('ok');
      expect(held('m_peer', signerKeyHashOf(KEY_A), Date.now() + 1000).status).toBe('unknown');
    });
  });
});
