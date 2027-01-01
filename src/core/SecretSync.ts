/**
 * SecretSync — cross-machine secret distribution (Multi-Machine Session Pool, Phase 4 /
 * `docs/specs/cross-machine-secret-sync-spec.md`, approved).
 *
 * A secret the user gives the agent on one machine should be usable by the same agent on
 * its other machines — without re-entry per machine, and without ever leaving the
 * encrypted vault in plaintext. The transport (mesh) is already TLS + Ed25519-signed +
 * recipient-bound + registered-peer-gated; the remaining requirement is APPLICATION-LAYER
 * confidentiality: each secret is encrypted to the recipient machine's X25519 key, so an
 * intermediary never reads it. That crypto already exists as `encryptForSync` /
 * `decryptFromSync` (forward-secret, ephemeral-key per payload) in SecretStore; this module
 * is the wiring over it.
 *
 * Two flows (judgment call per the spec's open questions, approved by Justin 2026-06-04):
 *   - PUSH-on-provision (primary): when a new secret arrives on machine A, A encrypts the
 *     secret set to each online registered peer's key and sends a `secret-share` command.
 *   - PULL-on-miss (fallback): a machine missing a `{secret:true}` value requests it.
 * v1 syncs ALL secret-marked fields; a rotation overwrites; a dedicated revoke verb is a
 * deliberate follow-up.
 *
 * Pure-ish + dependency-injected: the crypto, the peer list, the send transport, and the
 * store are all injected, so the logic is unit-tested with real keypairs (round-trip) and
 * no live mesh.
 */
import crypto from 'node:crypto';
import { encryptForSync, decryptFromSync, type Secrets, type EncryptedSecretPayload } from './SecretStore.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { isMeteredSecretName, meteredSendAllowed, meteredReceiveAllowed, type MeteredDesignation } from './meteredSecrets.js';

/**
 * Vault namespaces whose contents are deliberately machine-local.  In
 * particular, recovery private keys are an escrow root: copying one through
 * the ordinary peer secret-sync channel would collapse recovery continuity to
 * the same credential/channel it is meant to survive.
 */
export const LOCAL_ONLY_SECRET_PREFIXES = ['machineIdentityRecovery'] as const;
/** Reserved graph control material uses a dedicated, recipient-verified
 * recovery/bootstrap protocol. Ordinary vault provisioning must never copy a
 * custody role private key, owner root, local grant key or rollback marker. */
export const GRAPH_LOCAL_SECRET_KEY_PREFIX = 'conversation_graph_';

function isLocalOnlySecretPath(keyPath: string): boolean {
  return keyPath.split('.').some(segment => segment.startsWith(GRAPH_LOCAL_SECRET_KEY_PREFIX))
    || LOCAL_ONLY_SECRET_PREFIXES.some((prefix) => (
    keyPath === prefix
    || keyPath.startsWith(`${prefix}.`)
    || keyPath.endsWith(`.${prefix}`)
    || keyPath.includes(`.${prefix}.`)
  ));
}

function firstLocalOnlySecretPath(secrets: Secrets, prefix = ''): string | null {
  for (const [key, value] of Object.entries(secrets)) {
    const keyPath = prefix ? `${prefix}.${key}` : key;
    // Check containers too: an empty object must not overwrite a local root.
    if (isLocalOnlySecretPath(keyPath)) return keyPath;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const child = firstLocalOnlySecretPath(value as Secrets, keyPath);
      if (child) return child;
    }
  }
  return null;
}

/**
 * Prototype agent-held Google passkeys (spec agent-held-google-passkey §6, Increment 1).
 * These were minted on one machine and must never be copied to another, but they are a
 * single top-level vault key (e.g. `google_passkey_echo_studio`), not a dotted namespace,
 * so the dot-segment rule above cannot match them. A separate first-segment prefix
 * matcher handles them.
 */
export const LEGACY_PASSKEY_KEY_PREFIX = 'google_passkey_';

/** True when the key path's FIRST segment is a prototype passkey key. */
export function isLegacyPasskeyPath(keyPath: string): boolean {
  const first = keyPath.split('.')[0] ?? '';
  return first.startsWith(LEGACY_PASSKEY_KEY_PREFIX);
}

/**
 * Secret Drop values (`secretDrops.<token>` at the vault ROOT) are a one-time hand-off to the
 * machine that asked for them. They are never sent to peers, and a peer's push never writes
 * them (an older sender's drops are stripped on receive, counted, never named: a drop token is
 * a bearer handle). Unlike the namespaces above, a drop in a received batch does NOT refuse
 * the batch, so a mixed-version fleet keeps syncing every other secret.
 */
export const MACHINE_LOCAL_DROP_KEY = 'secretDrops';

/**
 * Marks of the entries that belong to the owner alone (`owner_only.<account>.<part>.<entry path>`: true, see
 * ownerRelease.ts). They travel with the vault, a receiver only ever adds them, and no list of names shows them.
 */
export const OWNER_ONLY_KEY = 'owner_only';

/**
 * Take every owner mark in an unknown form out of a received batch, in place; returns how many. The vault holds the
 * marks nested and is sent that way: a spelled-out path would be split by the store and replace a mark, and a value
 * other than `true` would keep the true mark of that entry from being added later.
 */
function leaveOutUnknownMarks(secrets: Secrets): number {
  let left = 0;
  const visit = (marks: Secrets, depth: number) => {
    for (const [key, value] of Object.entries(marks)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) visit(value as Secrets, depth + 1);
      // Account and part come first; only what stands below them names an entry.
      else if (value !== true || depth < 3) { delete marks[key]; left += 1; }
    }
  };
  for (const [key, value] of Object.entries(secrets)) {
    if (key === OWNER_ONLY_KEY && value && typeof value === 'object' && !Array.isArray(value)) visit(value as Secrets, 1);
    else if (key === OWNER_ONLY_KEY || key.startsWith(`${OWNER_ONLY_KEY}.`)) { delete secrets[key]; left += 1; }
  }
  return left;
}

/** True for the root drop namespace, or a top-level dotted key inside it. Root only. */
export function isMachineLocalDropKey(topLevelKey: string): boolean {
  return topLevelKey === MACHINE_LOCAL_DROP_KEY || topLevelKey.startsWith(`${MACHINE_LOCAL_DROP_KEY}.`);
}

/**
 * Per-recipient routing for METERED secrets (gemini-payg-metered-lane §4.6). A metered
 * key (meteredSecrets.ts) is sent only to the door's designated machine; with no
 * designation, or while a transfer proposal exists, it is sent to NO recipient.
 * Omitting the options (or `recipientMachineId`) drops every metered key: fail-closed.
 */
export interface SecretSyncRecipientOptions {
  recipientMachineId?: string | null;
  designation?: MeteredDesignation | null;
}

/** Return a deep, non-mutating copy with every machine-local namespace removed. */
export function filterSecretsForSync(secrets: Secrets, prefix = '', opts: SecretSyncRecipientOptions = {}): Secrets {
  const filtered: Secrets = {};
  for (const [key, value] of Object.entries(secrets)) {
    const keyPath = prefix ? `${prefix}.${key}` : key;
    if (!prefix && isMachineLocalDropKey(key)) continue;
    if (!prefix && isMeteredSecretName(key) && !meteredSendAllowed(opts.recipientMachineId, opts.designation)) continue;
    if (isLocalOnlySecretPath(keyPath)) continue;
    if (isLegacyPasskeyPath(keyPath)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const child = filterSecretsForSync(value as Secrets, keyPath, opts);
      if (Object.keys(child).length > 0) filtered[key] = child;
    } else {
      filtered[key] = value;
    }
  }
  return filtered;
}

const FILL_PREFIX = 'missing-only:';

/** The `secret-share` mesh command payload (mirrors the MeshCommand variant). */
export interface SecretShareCommand {
  type: 'secret-share';
  /** JSON-serialized EncryptedSecretPayload (encrypted to the RECIPIENT's key). */
  encrypted: string;
}

export interface SecretSharePeer {
  machineId: string;
  /** Recipient machine's long-term X25519 public key (base64), from its MachineIdentity. */
  encryptionPublicKey: string;
}

/** Build the `secret-share` command for one recipient (encrypts the secret set to them). */
export function buildSecretShareCommand(secrets: Secrets, recipient: SecretSharePeer): SecretShareCommand {
  const payload = encryptForSync(secrets, recipient.encryptionPublicKey);
  return { type: 'secret-share', encrypted: JSON.stringify(payload) };
}

/**
 * Flatten a (possibly nested) secrets map to its leaf dot-notation key-paths — NAMES ONLY,
 * never values. Used by the read-only `/secrets/sync-status` route so a caller can see WHICH
 * secrets a machine holds without the route ever touching a secret value. Mirrors the
 * dot-notation `set`/`get` the vault uses (e.g. `{ telegram: { token: 'x' } }` → `telegram.token`).
 */
export function secretKeyPaths(secrets: Secrets, prefix = ''): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(secrets)) {
    if (!prefix && key === OWNER_ONLY_KEY) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      out.push(...secretKeyPaths(value as Secrets, path));
    } else {
      out.push(path);
    }
  }
  return out;
}

/**
 * The route-facing handle for secret-sync, plumbed through RouteContext. Exposes the
 * push-on-provision lever and read-only status WITHOUT ever exposing a secret value.
 */
export interface SecretSyncHandle {
  /** Whether secret-sync is enabled on this machine (receive path active). */
  enabled: boolean;
  /**
   * Whether OUTBOUND push is enabled. Defaults off: `enabled` alone is RECEIVE-ONLY so a
   * machine with a stale/divergent store can't clobber peers. Set on the authoritative machine.
   */
  pushEnabled: boolean;
  /** Push the current secret set to every online peer (only explicit fills can run with push disabled). */
  provisionAll: (missingOnly?: boolean) => Promise<{ machineId: string; ok: boolean; reason?: string }[]>;
  /** Leaf key-paths of secrets present in this machine's vault — NAMES only, never values. */
  localKeyPaths: () => string[];
  /** Vault readability — distinguishes a genuinely empty vault from a
   *  decrypt-failure (the 2026-06-05 masking: a key-bifurcated vault reported
   *  localKeyPaths: [] as if empty). 'decrypt-failed' carries the precise error. */
  vaultStatus?: () => { status: 'ok' | 'empty' | 'decrypt-failed'; error?: string };
  /** Online registered peers this machine would sync to (machineId + nickname). */
  syncTargets: () => { machineId: string; nickname?: string | null }[];
}

/**
 * Provisioner (sender side). Encrypts the secret set PER-RECIPIENT and pushes it to each
 * online registered peer over the injected mesh transport. Returns a per-peer result; never
 * throws on a single peer's failure (best-effort fan-out).
 */
export class SecretProvisioner {
  constructor(
    private readonly deps: {
      /** The set of secrets to sync (the user-entrusted `{secret:true}` fields). */
      secretsToSync: () => Secrets;
      /** Online, registered peers (excluding self) with their encryption public keys. */
      listPeers: () => SecretSharePeer[];
      /** Send a signed `secret-share` command to a peer over the mesh. */
      send: (machineId: string, command: SecretShareCommand) => Promise<{ ok: boolean; reason?: string }>;
      /** The metered door's designation (gemini-payg §4.6). Absent/null → metered keys go nowhere. */
      meteredDesignation?: () => MeteredDesignation | null;
      log?: (msg: string) => void;
    },
  ) {}

  /** Push the current secret set to every online peer, filtered PER PEER. */
  async provisionAll(missingOnly = false): Promise<{ machineId: string; ok: boolean; reason?: string }[]> {
    const all = this.deps.secretsToSync();
    const peers = this.deps.listPeers();
    if (peers.length === 0) return [];
    let designation: MeteredDesignation | null = null;
    try { designation = this.deps.meteredDesignation?.() ?? null; } catch { /* @silent-fallback-ok: an unreadable designation is null, which drops every metered key (fail closed). */ designation = null; }
    const out: { machineId: string; ok: boolean; reason?: string }[] = [];
    for (const peer of peers) {
      const secrets = filterSecretsForSync(all, '', { recipientMachineId: peer.machineId, designation });
      // This machine's migration marker cannot authenticate another machine's secret.
      if (missingOnly) delete secrets.machineIdentityMigration;
      if (Object.keys(secrets).length === 0) continue;
      try {
        const cmd = buildSecretShareCommand(secrets, peer);
        // The old reader JSON-parses this field directly. A signed prefix makes it
        // reject a fill before decrypting, instead of silently performing a rotation.
        if (missingOnly) cmd.encrypted = FILL_PREFIX + cmd.encrypted;
        const r = await this.deps.send(peer.machineId, cmd);
        out.push({ machineId: peer.machineId, ok: r.ok, reason: r.reason });
        if (r.ok) this.deps.log?.(`[secret-sync] pushed ${Object.keys(secrets).length} secret(s) to ${peer.machineId}`);
      } catch (err) {
        out.push({ machineId: peer.machineId, ok: false, reason: err instanceof Error ? err.message : String(err) });
      }
    }
    return out;
  }
}

/**
 * Handler (receiver side). Decrypts an inbound `secret-share` with THIS machine's private
 * key and writes each secret into the local vault. The sender's authenticity + the
 * registered-peer gate are already enforced by the mesh acceptance layer BEFORE this runs;
 * confidentiality is enforced here (decryption fails for a payload not sealed to our key).
 */
export class SecretShareHandler {
  /** Secret Drop entries stripped from the last batch (a count only). */
  lastDroppedLocalDrops = 0;
  constructor(
    private readonly deps: {
      /** This machine's X25519 private key (KeyObject) for decryption. */
      ownEncryptionPrivateKey: () => crypto.KeyObject;
      /** Persist a secret into the local encrypted vault. */
      store: { set: (keyPath: string, value: unknown) => void; fillMissing?: (incoming: Secrets) => string[] };
      /** This machine's id, for the metered receive-side strip (gemini-payg §4.6). */
      selfMachineId?: () => string | null;
      /** The last metered designation this machine received. Unknown → strip. */
      meteredDesignation?: () => MeteredDesignation | null;
      log?: (msg: string) => void;
    },
  ) {}

  /** Metered secrets stripped from the last batch (a count only, never names). */
  lastDroppedMetered = 0;

  /**
   * Decrypt + store. Returns the keyPaths stored and any prototype passkey keys dropped.
   * Secret Drop values in the batch are stripped and counted (never stored, never named).
   * Throws only on a malformed/foreign payload or a machine-local recovery/graph namespace.
   */
  handle(command: SecretShareCommand, sender: string): { stored: string[]; dropped: string[] } {
    try {
      const result = this.handleInner(command, sender);
      // Counts only: never a secret name or value (and never a drop token).
      featureEvidence.record('multiMachine.secretSync', { kind: 'fired', reason: 'secret sync received and applied', context: { sender, stored: result.stored.length, dropped: result.dropped.length, droppedLocalDrops: this.lastDroppedLocalDrops, droppedMetered: this.lastDroppedMetered } });
      return result;
    } catch (err) {
      // A classified code, never err.message: the refusal message names a secret path.
      const message = err instanceof Error ? err.message : '';
      const code = message.includes('non-secret-share') ? 'wrong-command' : message.includes('machine-local') ? 'local-only-namespace' : 'open-or-apply-failed';
      featureEvidence.record('multiMachine.secretSync', { kind: 'error', reason: `secret sync refused: ${code}`, context: { sender, code } });
      throw err;
    }
  }

  private handleInner(command: SecretShareCommand, sender: string): { stored: string[]; dropped: string[] } {
    // The legacy permissive path must be structurally unreachable for credential-class data
    // (WS5.2 R3a / §6.5): a credential rides the distinct `account-credential-share` verb +
    // `decryptAccountCredential`, never this one. Reject anything that is not a secret-share.
    if (!command || command.type !== 'secret-share') {
      throw new Error(`SecretShareHandler refuses non-secret-share command (got "${command?.type}") — credential-class data must use account-credential-share`);
    }
    const fill = command.encrypted.startsWith(FILL_PREFIX);
    const payload = JSON.parse(fill ? command.encrypted.slice(FILL_PREFIX.length) : command.encrypted) as EncryptedSecretPayload;
    const secrets = decryptFromSync(payload, this.deps.ownEncryptionPrivateKey());
    // Checked on the ORIGINAL payload, so a refused namespace hidden inside a drop subtree
    // still refuses the whole batch (stripping drops must never hide it).
    const forbidden = firstLocalOnlySecretPath(secrets);
    if (forbidden) {
      throw new Error(`SecretShareHandler refuses machine-local secret namespace: ${forbidden}`);
    }
    // Then strip Secret Drop values an older sender may still include. A push never writes
    // this machine's drops; nothing is written for a stripped key (no emptied parent either).
    let droppedLocalDrops = 0;
    for (const key of Object.keys(secrets)) {
      if (!isMachineLocalDropKey(key)) continue;
      const v = secrets[key];
      droppedLocalDrops += key === MACHINE_LOCAL_DROP_KEY && v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v as object).length : 1;
      delete secrets[key];
    }
    this.lastDroppedLocalDrops = droppedLocalDrops;
    // Metered keys arriving at a machine that is not the door's designated spender are
    // stripped and counted, never stored (an older sender syncs the whole vault).
    let droppedMetered = 0;
    let selfId: string | null = null;
    let designation: MeteredDesignation | null = null;
    try { selfId = this.deps.selfMachineId?.() ?? null; } catch { /* @silent-fallback-ok: an unknown self id keeps no metered key (fail closed). */ selfId = null; }
    try { designation = this.deps.meteredDesignation?.() ?? null; } catch { /* @silent-fallback-ok: an unreadable designation is null, which drops every metered key (fail closed). */ designation = null; }
    const keepMetered = meteredReceiveAllowed(selfId, designation);
    for (const key of Object.keys(secrets)) {
      if (!isMeteredSecretName(key) || keepMetered) continue;
      droppedMetered += 1;
      delete secrets[key];
    }
    this.lastDroppedMetered = droppedMetered;
    const skippedMarks = leaveOutUnknownMarks(secrets);
    const stored: string[] = [];
    // Prototype passkey keys from an older-build sender are dropped and audited, never
    // stored — and the rest of the batch is still stored (spec §6 Increment 1: a
    // mixed-version fleet must not halt ALL secret sync). A copy this machine already
    // holds is left untouched: a receive refusal never deletes anything.
    const dropped: string[] = [];
    for (const [keyPath, value] of Object.entries(secrets)) {
      if (isLegacyPasskeyPath(keyPath)) {
        dropped.push(keyPath);
        delete secrets[keyPath];
        continue;
      }
      if (fill) continue;
      if (keyPath === OWNER_ONLY_KEY) {
        // Another machine may know fewer marks than this one: add, never replace.
        if (!this.deps.store.fillMissing) throw new Error('owner marks need a store that can add');
        this.deps.store.fillMissing({ [OWNER_ONLY_KEY]: value });
        continue;
      }
      this.deps.store.set(keyPath, value);
      stored.push(keyPath);
    }
    if (fill) {
      if (!this.deps.store.fillMissing) throw new Error('missing-only receive unavailable');
      stored.push(...this.deps.store.fillMissing(secrets));
    }
    if (dropped.length > 0) {
      this.deps.log?.(`[secret-sync] dropped ${dropped.length} prototype passkey key(s) from ${sender} (machine-local; names: ${dropped.join(', ')})`);
    }
    this.deps.log?.(`[secret-sync] stored ${stored.length} secret(s) from ${sender}`);
    if (droppedMetered > 0) {
      this.deps.log?.(`[secret-sync] stripped ${droppedMetered} metered key(s) from ${sender} (this machine is not the designated spender)`);
    }
    if (skippedMarks > 0) {
      this.deps.log?.(`[secret-sync] left out ${skippedMarks} owner mark(s) in an unknown form from ${sender}`);
    }
    if (droppedLocalDrops > 0) {
      this.deps.log?.(`[secret-sync] ignored ${droppedLocalDrops} Secret Drop value(s) from ${sender} (machine-local; an older sender)`);
    }
    return { stored, dropped };
  }
}
