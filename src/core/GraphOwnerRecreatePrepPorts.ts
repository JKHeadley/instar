/**
 * graph-owner-groups-recreate §2.5 step 6: the real set-aside operations behind the preparation journal.
 *
 * - Folders move to a kept folder by rename (same filesystem: atomic). Never deleted.
 * - Graph secrets are exported into a backup sealed to THIS machine's own encryption key (SecretStore sync
 *   format, mode 0600), verified by decrypting it, and only then removed from the store. The journal records the
 *   backup's location, never its contents. Each machine's identity must stay unchanged until close, so the
 *   sealed exports remain openable for a rollback.
 * - Config writes are verified by reading the file back.
 *
 * Every destructive filesystem step goes through SafeFsExecutor.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { encryptForSync, decryptFromSync, type SecretStore } from './SecretStore.js';
import type { PrepOp, PrepPorts } from './GraphOwnerRecreatePrepJournal.js';

/**
 * Graph secrets that are set aside: every `conversation_graph_` key except the three that are not the old
 * publication's state: the agent identity marker (the same agent continues), the owner intent policy key
 * (the dashboard's owner-grant policy, which the fresh publication reuses), and the outside witness service's
 * bearer token (an account credential for that service, which genesis never creates again).
 */
export const GRAPH_SECRET_PREFIX = 'conversation_graph_';
export const GRAPH_SECRETS_KEPT: readonly string[] = Object.freeze(['conversation_graph_custody_agent_id', 'conversation_graph_owner_intent_policy_key', 'conversation_graph_witness_bearer']);

export function graphSecretKeysToSetAside(store: Pick<SecretStore, 'read'>): string[] {
  return Object.keys(store.read() as Record<string, unknown>).filter(k => k.startsWith(GRAPH_SECRET_PREFIX) && !GRAPH_SECRETS_KEPT.includes(k)).sort();
}

export interface PrepPortDeps {
  secrets: SecretStore;
  /** This machine's own sealing key pair (identity encryption key). */
  ownEncryptionPublicKeyBase64: string;
  ownEncryptionPrivateKey: crypto.KeyLike;
  readConfigFile(file: string): Record<string, unknown>;
}

const exists = (p: string) => fs.existsSync(p);

function sealedBackupValue(file: string, key: string, deps: PrepPortDeps): { ok: true; value: unknown } | { ok: false } {
  try {
    const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
    const priv = deps.ownEncryptionPrivateKey instanceof crypto.KeyObject ? deps.ownEncryptionPrivateKey : crypto.createPrivateKey(deps.ownEncryptionPrivateKey);
    const opened = decryptFromSync(payload, priv) as Record<string, unknown>;
    return Object.hasOwn(opened, key) ? { ok: true, value: opened[key] } : { ok: false };
  } catch { return { ok: false }; } // @silent-fallback-ok: an unreadable backup reports as not verified; the journal then refuses to treat the step as done
}

/** Export one secret into a sealed backup. Writes nothing to the store. */
export function exportSecret(key: string, backupFile: string, deps: PrepPortDeps): void {
  const value = (deps.secrets.read() as Record<string, unknown>)[key];
  if (value === undefined) throw new Error('graph-owner-recreate-secret-absent');
  const sealed = encryptForSync({ [key]: value }, deps.ownEncryptionPublicKeyBase64);
  fs.mkdirSync(path.dirname(backupFile), { recursive: true, mode: 0o700 });
  const fd = fs.openSync(backupFile, 'wx', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(sealed)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

/** Move a folder to its kept location by rename. */
export function moveFolder(source: string, backup: string): void {
  if (!exists(source)) throw new Error('graph-owner-recreate-source-absent');
  if (exists(backup)) throw new Error('graph-owner-recreate-backup-exists');
  fs.mkdirSync(path.dirname(backup), { recursive: true, mode: 0o700 });
  fs.renameSync(source, backup);
}

export function createPrepPorts(deps: PrepPortDeps): PrepPorts {
  const ports: PrepPorts = {
    backupVerifies(op: PrepOp) {
      if (op.kind === 'move-folder') return exists(op.backup) && fs.statSync(op.backup).isDirectory();
      if (op.kind === 'remove-secret') return exists(op.backup) && sealedBackupValue(op.backup, op.secretKey, deps).ok;
      return false;
    },
    sourcePresent(op: PrepOp) {
      if (op.kind === 'move-folder') return exists(op.source);
      if (op.kind === 'remove-secret') return (deps.secrets.read() as Record<string, unknown>)[op.secretKey] !== undefined;
      return false;
    },
    configReadsBack(file, expected) {
      try {
        const graph = ((deps.readConfigFile(file).multiMachine as Record<string, unknown> | undefined)?.conversationGraph ?? {}) as Record<string, unknown>;
        return Object.entries(expected).every(([k, v]) => JSON.stringify(graph[k]) === JSON.stringify(v));
      } catch { return false; } // @silent-fallback-ok: an unreadable config is "not read back", so the step is not complete
    },
    finishForward(op: PrepOp) {
      if (!ports.backupVerifies(op)) throw new Error('graph-owner-recreate-backup-unverified');
      // A rename is all or nothing: a source present beside its backup is new data. Never delete it.
      if (op.kind === 'move-folder' && exists(op.source)) throw new Error('graph-owner-recreate-source-reappeared');
      if (op.kind === 'remove-secret' && ports.sourcePresent(op)) { deps.secrets.delete(op.secretKey); deps.secrets.syncDurably(); }
    },
    sourceMatchesBackup(op: PrepOp) {
      if (op.kind === 'remove-secret') {
        const b = sealedBackupValue(op.backup, op.secretKey, deps);
        return b.ok && JSON.stringify((deps.secrets.read() as Record<string, unknown>)[op.secretKey]) === JSON.stringify(b.value);
      }
      return false; // a folder present beside its backup is always new data (the move is a rename)
    },
    setAsideFresh(op: PrepOp, suffix: string) {
      if (op.kind === 'move-folder') { if (exists(op.source)) fs.renameSync(op.source, `${op.backup}.${suffix}`); return; }
      if (op.kind === 'remove-secret' && ports.sourcePresent(op)) {
        exportSecret(op.secretKey, `${op.backup}.${suffix}`, deps);
        deps.secrets.delete(op.secretKey); deps.secrets.syncDurably();
      }
    },
    reverse(op: PrepOp) {
      // Restores from a verified backup; never deletes one.
      if (op.kind === 'move-folder') { if (!exists(op.source) && ports.backupVerifies(op)) fs.renameSync(op.backup, op.source); return; }
      if (op.kind === 'remove-secret') {
        if (ports.sourcePresent(op)) return;
        const b = sealedBackupValue(op.backup, op.secretKey, deps);
        if (b.ok) { deps.secrets.set(op.secretKey, b.value); deps.secrets.syncDurably(); }
      }
    },
  };
  return ports;
}
