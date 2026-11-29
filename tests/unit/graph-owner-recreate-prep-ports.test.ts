import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import { SecretStore } from '../../src/core/SecretStore.js';
import { createPrepPorts, exportSecret, moveFolder, graphSecretKeysToSetAside, GRAPH_SECRETS_KEPT } from '../../src/core/GraphOwnerRecreatePrepPorts.js';
import { GraphOwnerRecreatePrepJournalStore, isComplete } from '../../src/core/GraphOwnerRecreatePrepJournal.js';

function x25519() {
  const pair = crypto.generateKeyPairSync('x25519');
  const raw = pair.publicKey.export({ type: 'spki', format: 'der' });
  return { publicBase64: raw.subarray(raw.length - 32).toString('base64'), privateKey: pair.privateKey };
}

describe('graph-owner-groups-recreate set-aside operations (real store, real files)', () => {
  let dir: string; let secrets: SecretStore; let keys: ReturnType<typeof x25519>;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recreate-ports-'));
    secrets = new SecretStore({ stateDir: dir, forceFileKey: true });
    keys = x25519();
  });
  const deps = () => ({ secrets, ownEncryptionPublicKeyBase64: keys.publicBase64, ownEncryptionPrivateKey: keys.privateKey,
    readConfigFile: (f: string) => JSON.parse(fs.readFileSync(f, 'utf8')) });

  it('sets aside every graph secret except the agent marker, the owner intent policy key and the outside witness token', () => {
    for (const k of ['conversation_graph_owned_publication', 'conversation_graph_owner_control_key', 'conversation_graph_custody_role_key', 'conversation_graph_peer_bearer',
      'conversation_graph_peer_bearer_scope', 'conversation_graph_witness_bearer', ...GRAPH_SECRETS_KEPT, 'telegram']) secrets.set(k, { v: k });
    expect(graphSecretKeysToSetAside(secrets)).toEqual(['conversation_graph_custody_role_key', 'conversation_graph_owned_publication', 'conversation_graph_owner_control_key',
      'conversation_graph_peer_bearer', 'conversation_graph_peer_bearer_scope']);
    // the witness service's token is an account credential that genesis never creates again: it stays
    expect(GRAPH_SECRETS_KEPT).toContain('conversation_graph_witness_bearer');
  });

  it('a secret export is sealed to this machine, mode 0600, verifies by decrypting, and the removal completes only after the entry is gone', () => {
    secrets.set('conversation_graph_owner_control_key', { privateKey: 'secret-material' });
    const backup = path.join(dir, 'kept', 'owner-control.sealed.json');
    const ports = createPrepPorts(deps()), op = { kind: 'remove-secret' as const, secretKey: 'conversation_graph_owner_control_key', backup };
    exportSecret(op.secretKey, backup, deps());
    expect(fs.statSync(backup).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(backup, 'utf8')).not.toContain('secret-material');
    expect(ports.backupVerifies(op)).toBe(true);
    expect(isComplete(op, ports)).toBe(false);
    ports.finishForward(op);
    expect(isComplete(op, ports)).toBe(true);
    // undo restores from the backup and keeps the backup
    ports.reverse(op);
    expect(secrets.get('conversation_graph_owner_control_key')).toEqual({ privateKey: 'secret-material' });
    expect(fs.existsSync(backup)).toBe(true);
  });

  it('a backup sealed to another machine does not verify', () => {
    secrets.set('conversation_graph_peer_bearer', 'x');
    const other = x25519(), backup = path.join(dir, 'kept', 'b.json');
    exportSecret('conversation_graph_peer_bearer', backup, { ...deps(), ownEncryptionPublicKeyBase64: other.publicBase64 });
    expect(createPrepPorts(deps()).backupVerifies({ kind: 'remove-secret', secretKey: 'conversation_graph_peer_bearer', backup })).toBe(false);
  });

  it('a folder move is a rename to the kept folder; undo moves it back', () => {
    const source = path.join(dir, 'conversation-graph'), backup = path.join(dir, 'kept', 'conversation-graph');
    fs.mkdirSync(source); fs.writeFileSync(path.join(source, 'f'), 'x');
    const ports = createPrepPorts(deps()), op = { kind: 'move-folder' as const, source, backup };
    moveFolder(source, backup);
    expect(isComplete(op, ports)).toBe(true);
    ports.reverse(op);
    expect(fs.readFileSync(path.join(source, 'f'), 'utf8')).toBe('x');
  });

  it('end to end through the journal: a crash between export and removal reconciles forward', () => {
    secrets.set('conversation_graph_custody_role_key', 'role');
    const s = new GraphOwnerRecreatePrepJournalStore(dir); s.create('run-1'); const t = s.takeLease('prep');
    const backup = path.join(dir, 'kept', 'role.json'), op = { kind: 'remove-secret' as const, secretKey: 'conversation_graph_custody_role_key', backup };
    s.intent(t, op); exportSecret(op.secretKey, backup, deps());
    const decision = s.reconcile(createPrepPorts(deps()));
    expect(decision?.outcome).toBe('consistent');
    expect(secrets.get('conversation_graph_custody_role_key')).toBeUndefined();
    expect(fs.existsSync(backup)).toBe(true);
  });
});
