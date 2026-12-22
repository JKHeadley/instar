import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateEncryptionKeyPair } from '../../src/core/MachineIdentity.js';
import { SecretProvisioner, SecretShareHandler, buildSecretShareCommand, filterSecretsForSync, secretKeyPaths, type SecretSharePeer, type SecretShareCommand } from '../../src/core/SecretSync.js';

/** A machine's X25519 identity for the test: base64 public key + private KeyObject. */
function machineKeys() {
  const kp = generateEncryptionKeyPair();
  const encryptionPublicKey = crypto.createPublicKey(kp.publicKey).export({ type: 'spki', format: 'der' }).toString('base64');
  const privateKey = crypto.createPrivateKey(kp.privateKey);
  return { encryptionPublicKey, privateKey };
}

describe('SecretSync — provisioner + handler round-trip', () => {
  it('fills a partial group once and preserves 371 matching values byte for byte', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fill-sync-'));
    try {
      const store = new SecretStore({ stateDir, forceFileKey: true });
      const peer = machineKeys();
      const held = Object.fromEntries(Array.from({ length: 371 }, (_, i) => ['key' + i, '  café ' + i + '\n']));
      store.write({ group: held, flat: false, list: [1], empty: null });
      const receiver = new SecretShareHandler({ ownEncryptionPrivateKey: () => peer.privateKey, store });
      const sender = new SecretProvisioner({
        secretsToSync: () => ({
          group: { ...Object.fromEntries(Object.keys(held).map(k => [k, 'older'])), missing: 'added' },
          machineIdentityMigration: { protectedEraHmac: 'local-only' },
          flat: { x: 1 }, list: { y: 2 }, empty: 'older',
        }),
        listPeers: () => [{ machineId: 'peer', encryptionPublicKey: peer.encryptionPublicKey }],
        send: async (_, command) => {
          receiver.handle(command, 'local');
          return { ok: true };
        },
      });
      for (let i = 0; i < 2; i++) {
        expect(await sender.provisionAll(true)).toMatchObject([{ ok: true }]);
        expect(store.read()).toEqual({ group: { ...held, missing: 'added' }, flat: false, list: [1], empty: null });
      }
    } finally {
      SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/secret-sync.test.ts' });
    }
  });

  it('the legacy receiver cannot parse a manual fill as an overwriting push', async () => {
    const peer = machineKeys();
    let writes = 0;
    const sender = new SecretProvisioner({
      secretsToSync: () => ({ token: 'example' }),
      listPeers: () => [{ machineId: 'peer', encryptionPublicKey: peer.encryptionPublicKey }],
      send: async (_, command) => {
        JSON.parse(command.encrypted); // first step in the installed legacy receiver
        writes++;
        return { ok: true };
      },
    });
    expect(await sender.provisionAll(true)).toMatchObject([{ ok: false }]);
    expect(writes).toBe(0);
  });

  it('encrypts to the recipient, ships, decrypts, and stores every secret', async () => {
    const recipient = machineKeys();
    const secrets = { 'messaging.0.config.token': 'bot-abc-123', 'integrations.openai': 'sk-xyz' };

    // Provisioner: secrets → encrypt to recipient → "send" captures the command.
    let sentTo: string | null = null;
    let sentCmd: SecretShareCommand | null = null;
    const provisioner = new SecretProvisioner({
      secretsToSync: () => secrets,
      listPeers: (): SecretSharePeer[] => [{ machineId: 'm_peer', encryptionPublicKey: recipient.encryptionPublicKey }],
      send: async (machineId, command) => { sentTo = machineId; sentCmd = command; return { ok: true }; },
    });
    const results = await provisioner.provisionAll();
    expect(results).toEqual([{ machineId: 'm_peer', ok: true, reason: undefined }]);
    expect(sentTo).toBe('m_peer');
    expect(sentCmd!.type).toBe('secret-share');

    // Handler (on the recipient): decrypt with its private key → store.
    const stored: Record<string, unknown> = {};
    const handler = new SecretShareHandler({
      ownEncryptionPrivateKey: () => recipient.privateKey,
      store: { set: (k, v) => { stored[k] = v; } },
    });
    const res = handler.handle(sentCmd!, 'm_sender');
    expect(res.stored.sort()).toEqual(['integrations.openai', 'messaging.0.config.token']);
    expect(stored).toEqual(secrets); // values decrypted intact
  });

  // CONFIDENTIALITY: a payload sealed to machine A must NOT be decryptable by machine B.
  it('rejects a payload sealed to a DIFFERENT machine (wrong key fails to decrypt)', () => {
    const intended = machineKeys();
    const attacker = machineKeys();
    const cmd = buildSecretShareCommand({ 'k': 'v' }, { machineId: 'm_a', encryptionPublicKey: intended.encryptionPublicKey });
    const handler = new SecretShareHandler({
      ownEncryptionPrivateKey: () => attacker.privateKey, // wrong key
      store: { set: () => {} },
    });
    expect(() => handler.handle(cmd, 'm_sender')).toThrow(); // GCM auth fails
  });

  it('provisions to every online peer, each sealed to its own key', async () => {
    const a = machineKeys();
    const b = machineKeys();
    const secrets = { 'tok': 'shared-secret' };
    const captured: { machineId: string; cmd: SecretShareCommand }[] = [];
    const provisioner = new SecretProvisioner({
      secretsToSync: () => secrets,
      listPeers: () => [
        { machineId: 'm_a', encryptionPublicKey: a.encryptionPublicKey },
        { machineId: 'm_b', encryptionPublicKey: b.encryptionPublicKey },
      ],
      send: async (machineId, command) => { captured.push({ machineId, cmd: command }); return { ok: true }; },
    });
    await provisioner.provisionAll();
    expect(captured.map((c) => c.machineId).sort()).toEqual(['m_a', 'm_b']);
    // Each peer decrypts ITS OWN payload (and only its own).
    const ha = new SecretShareHandler({ ownEncryptionPrivateKey: () => a.privateKey, store: { set: () => {} } });
    const hb = new SecretShareHandler({ ownEncryptionPrivateKey: () => b.privateKey, store: { set: () => {} } });
    const toA = captured.find((c) => c.machineId === 'm_a')!.cmd;
    const toB = captured.find((c) => c.machineId === 'm_b')!.cmd;
    expect(ha.handle(toA, 's').stored).toEqual(['tok']);
    expect(hb.handle(toB, 's').stored).toEqual(['tok']);
    expect(() => ha.handle(toB, 's')).toThrow(); // A can't open B's payload
  });

  it('no-ops cleanly with no secrets or no peers', async () => {
    const p1 = new SecretProvisioner({ secretsToSync: () => ({}), listPeers: () => [{ machineId: 'x', encryptionPublicKey: machineKeys().encryptionPublicKey }], send: async () => ({ ok: true }) });
    expect(await p1.provisionAll()).toEqual([]);
    const p2 = new SecretProvisioner({ secretsToSync: () => ({ k: 'v' }), listPeers: () => [], send: async () => ({ ok: true }) });
    expect(await p2.provisionAll()).toEqual([]);
  });

  it('one peer failing does not abort the fan-out to the others (best-effort)', async () => {
    const ok = machineKeys();
    const provisioner = new SecretProvisioner({
      secretsToSync: () => ({ tok: 'v' }),
      listPeers: () => [
        { machineId: 'm_bad', encryptionPublicKey: ok.encryptionPublicKey },
        { machineId: 'm_good', encryptionPublicKey: ok.encryptionPublicKey },
      ],
      send: async (machineId) => {
        if (machineId === 'm_bad') throw new Error('network down');
        return { ok: true };
      },
    });
    const results = await provisioner.provisionAll();
    expect(results.find((r) => r.machineId === 'm_bad')).toMatchObject({ ok: false, reason: 'network down' });
    expect(results.find((r) => r.machineId === 'm_good')).toMatchObject({ ok: true });
  });

  it('never exports the machine recovery escrow namespace', async () => {
    const recipient = machineKeys();
    let sent: SecretShareCommand | undefined;
    const source = {
      telegram: { token: 'allowed' },
      machineIdentityRecovery: {
        studio: { privateKeyPem: 'LOCAL-RECOVERY-PRIVATE-KEY', publicKey: 'also-local' },
      },
      'machineIdentityRecovery.mini.privateKeyPem': 'FLAT-LOCAL-RECOVERY-PRIVATE-KEY',
    };
    const provisioner = new SecretProvisioner({
      secretsToSync: () => source,
      listPeers: () => [{ machineId: 'm_peer', encryptionPublicKey: recipient.encryptionPublicKey }],
      send: async (_machineId, command) => { sent = command; return { ok: true }; },
    });

    await provisioner.provisionAll();
    const stored: Record<string, unknown> = {};
    new SecretShareHandler({
      ownEncryptionPrivateKey: () => recipient.privateKey,
      store: { set: (key, value) => { stored[key] = value; } },
    }).handle(sent!, 'm_sender');

    expect(stored).toEqual({ telegram: { token: 'allowed' } });
    expect(JSON.stringify(sent)).not.toContain('LOCAL-RECOVERY-PRIVATE-KEY');
    expect(source.machineIdentityRecovery.studio.privateKeyPem).toBe('LOCAL-RECOVERY-PRIVATE-KEY');
  });

  it('rejects inbound payloads that contain a machine recovery escrow namespace', () => {
    const recipient = machineKeys();
    const cmd = buildSecretShareCommand(
      { 'machineIdentityRecovery.studio.privateKeyPem': 'stolen-key' },
      { machineId: 'm_recipient', encryptionPublicKey: recipient.encryptionPublicKey },
    );
    const writes: string[] = [];
    const handler = new SecretShareHandler({
      ownEncryptionPrivateKey: () => recipient.privateKey,
      store: { set: (key) => { writes.push(key); } },
    });

    expect(() => handler.handle(cmd, 'm_sender')).toThrow(/machine-local secret namespace/);
    expect(writes).toEqual([]);
  });
});

describe('SecretSync — secretKeyPaths (names-only, for /secrets/sync-status)', () => {
  it('flattens a nested secrets map to leaf dot-paths, never exposing values', () => {
    const paths = secretKeyPaths({
      telegram: { token: 'SUPER-SECRET' },
      github: 'ghp_xxx',
      nested: { a: { b: 'v' } },
    });
    expect(paths.sort()).toEqual(['github', 'nested.a.b', 'telegram.token']);
    // The function returns NAMES only — no value ever appears in its output.
    expect(JSON.stringify(paths)).not.toContain('SUPER-SECRET');
    expect(JSON.stringify(paths)).not.toContain('ghp_xxx');
  });

  it('returns [] for an empty secrets map', () => {
    expect(secretKeyPaths({})).toEqual([]);
  });

  it('treats an array value as a leaf (not a sub-tree to flatten)', () => {
    expect(secretKeyPaths({ scopes: ['a', 'b'] })).toEqual(['scopes']);
  });
});

describe('SecretSync — local-only filtering', () => {
  it('filters flat and nested reserved namespaces without mutating the source', () => {
    const source = {
      ok: 'yes',
      nested: { ok: 'yes', machineIdentityRecovery: { privateKeyPem: 'no' } },
      machineIdentityRecovery: { studio: { privateKeyPem: 'no' } },
      'machineIdentityRecovery.mini.privateKeyPem': 'no',
    };
    expect(filterSecretsForSync(source)).toEqual({ ok: 'yes', nested: { ok: 'yes' } });
    expect(source.machineIdentityRecovery.studio.privateKeyPem).toBe('no');
  });
});
