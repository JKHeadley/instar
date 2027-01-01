/**
 * Machine identity management for multi-machine coordination.
 *
 * Each machine gets a persistent cryptographic identity:
 * - Ed25519 key pair for signing (commits, API requests)
 * - X25519 key pair for encryption (secret sync, pairing)
 * - 128-bit random machine ID
 * - Human-friendly name
 *
 * This is Phase 1 of the multi-machine spec.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KEY_MATERIAL_GITIGNORE_PROJECT, SETTINGS_PROJECT_GLOBS } from './keyMaterialPaths.js';
import type { MachineIdentity, MachineRegistry, MachineRegistryEntry, MachineRole, MachineCapability, MachineHardware, MachineReplacement, MeshEndpoint } from './types.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { assignNickname, deriveBaseNickname, isValidNickname } from './NicknameAssigner.js';
import { detectFriendlyMachineName } from './friendlyMachineName.js';
import { IdentityStore, IdentityStoreRefusal, type IdentityMutationActor, type IdentityMutationPath, type WaitingQuestion } from './IdentityStore.js';
import { IMPORTED_HISTORY_PROJECT_PATH } from './importedHistoryPaths.js';

// ── Constants ────────────────────────────────────────────────────────

const MACHINE_DIR = 'machine';
const MACHINES_DIR = 'machines';
const IDENTITY_FILE = 'identity.json';
const SIGNING_KEY_FILE = 'signing-key.pem';
// Pre-canonical-rename name some machine identities were keyed under; loadSigningKey
// falls back to it so a legacy-keyed agent's lease coordinator still attaches.
const LEGACY_SIGNING_KEY_FILE = 'signing-private.pem';
const ENCRYPTION_KEY_FILE = 'encryption-key.pem';
// Pre-canonical-rename name; loadEncryptionKey falls back to it for the same reason
// loadSigningKey does (the mesh transport loads BOTH keys at lease/transport setup).
const LEGACY_ENCRYPTION_KEY_FILE = 'encryption-private.pem';
const REGISTRY_FILE = 'registry.json';
const KEY_FILE_MODE = 0o600;
const REGISTRY_VERSION = 1;

// ── Error Messages (human-readable) ──────────────────────────────────

const ERRORS = {
  KEYGEN_FAILED: (detail: string) =>
    `Could not set up security for this machine. ${detail}\nTry: sudo chown -R $(whoami) .instar/machine/`,
  IDENTITY_EXISTS: 'This machine already has an identity. Use --force to regenerate (this will require re-pairing).',
  IDENTITY_NOT_FOUND: 'No machine identity found. Run `instar init` or `instar join` first.',
  REGISTRY_CORRUPT: 'Machine registry is corrupted. Run `instar doctor` for diagnosis.',
  MACHINE_NOT_FOUND: (id: string) => `Machine ${id} not found in registry.`,
  MACHINE_ALREADY_REVOKED: (name: string) => `Machine "${name}" is already revoked.`,
} as const;

// ── Key Generation ───────────────────────────────────────────────────

/**
 * Generate an Ed25519 key pair for signing.
 * Returns { publicKey, privateKey } in PEM format.
 */
export function generateSigningKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

/**
 * Generate an X25519 key pair for encryption (ECDH key agreement).
 * Returns { publicKey, privateKey } in PEM format.
 */
export function generateEncryptionKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

/**
 * Generate a 128-bit machine ID: "m_" + 32 random hex chars.
 */
export function generateMachineId(): string {
  return `m_${crypto.randomBytes(16).toString('hex')}`;
}

/**
 * Detect a human-friendly name for this machine.
 * Uses hostname, falling back to a random name.
 */
export function detectMachineName(): string {
  const hostname = os.hostname();
  // Clean up hostname: remove .local suffix, lowercase
  const name = hostname.replace(/\.local$/i, '').toLowerCase().replace(/[^a-z0-9-]/g, '-');
  return name || `machine-${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Detect the platform string (e.g., "darwin-arm64", "linux-x64").
 */
export function detectPlatform(): string {
  return `${process.platform}-${process.arch}`;
}

/**
 * Detect available capabilities for this machine.
 */
export function detectCapabilities(): MachineCapability[] {
  // All machines start with these. Tunnel/telegram presence
  // is determined by config, checked at runtime.
  return ['sessions', 'jobs', 'telegram', 'tunnel'];
}

// ── PEM Encoding Helpers ─────────────────────────────────────────────

/**
 * Extract the base64-encoded key data from a PEM string.
 */
export function pemToBase64(pem: string): string {
  return pem
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s/g, '');
}

/**
 * Sign data with an Ed25519 private key (PEM format).
 * Returns the signature as a base64 string.
 */
export function sign(data: Buffer | string, privateKeyPem: string): string {
  const signature = crypto.sign(null, Buffer.from(data), privateKeyPem);
  return signature.toString('base64');
}

/**
 * Verify an Ed25519 signature against a public key (PEM format).
 */
export function verify(data: Buffer | string, signature: string, publicKeyPem: string): boolean {
  return crypto.verify(null, Buffer.from(data), publicKeyPem, Buffer.from(signature, 'base64'));
}

// ── Identity Manager ─────────────────────────────────────────────────

/**
 * An entry is active only when it is marked active AND carries no revocation
 * stamp. A hand-copied or partially merged registry can hold `revokedAt` with
 * `status: 'active'`; trusting `status` alone kept a removed identity in the
 * peer list, and its endpoints pointed back at this machine (instar#2122).
 */
export function isRegistryEntryActive(entry: { status?: string; revokedAt?: string | null }): boolean {
  return entry.status === 'active' && !entry.revokedAt;
}

/** One machine as the lease holder passes it on: public keys and addresses, never a private key. */
export interface KnownMachine {
  identity: MachineIdentity;
  endpoints?: MeshEndpoint[];
  /** Paired with the sender itself, not learned from another machine. */
  direct?: true;
  /** Sent only by the machine where the replacement was decided, and only while the old one is still removed there. */
  replaces?: MachineReplacement;
}

export class MachineIdentityManager {
  private instarDir: string;
  /** Learn refusals already logged; the holder repeats its list with every broadcast. */
  private readonly loggedLearnRefusals = new Set<string>();
  /** This machine's own friendly name (macOS ComputerName / Linux pretty hostname). Injectable for tests. */
  private detectFriendlyName: () => string | null;

  constructor(instarDir: string, options: { detectFriendlyName?: () => string | null } = {}) {
    this.instarDir = instarDir;
    this.detectFriendlyName = options.detectFriendlyName ?? (() => detectFriendlyMachineName());
  }

  /** The state dir this manager is rooted at (for co-located stores, e.g. pairing sessions). */
  get baseDir(): string {
    return this.instarDir;
  }

  // ── Paths ────────────────────────────────────────────────────────

  private get machineDir(): string {
    return path.join(this.instarDir, MACHINE_DIR);
  }

  private get machinesDir(): string {
    return path.join(this.instarDir, MACHINES_DIR);
  }

  get identityPath(): string {
    return path.join(this.machineDir, IDENTITY_FILE);
  }

  get signingKeyPath(): string {
    return path.join(this.machineDir, SIGNING_KEY_FILE);
  }

  get encryptionKeyPath(): string {
    return path.join(this.machineDir, ENCRYPTION_KEY_FILE);
  }

  /** The signing key file this machine really has: one keyed before the rename still holds the legacy name. */
  get signingKeyFileInUse(): string {
    return this.keyFileInUse(this.signingKeyPath, LEGACY_SIGNING_KEY_FILE);
  }

  /** The encryption key file this machine really has (see signingKeyFileInUse). */
  get encryptionKeyFileInUse(): string {
    return this.keyFileInUse(this.encryptionKeyPath, LEGACY_ENCRYPTION_KEY_FILE);
  }

  /** Same order as loadSigningKey and loadEncryptionKey: the canonical name wins; with neither, the canonical name is reported missing. */
  private keyFileInUse(canonical: string, legacyName: string): string {
    const legacy = path.join(this.machineDir, legacyName);
    return !fs.existsSync(canonical) && fs.existsSync(legacy) ? legacy : canonical;
  }

  get registryPath(): string {
    return path.join(this.machinesDir, REGISTRY_FILE);
  }

  // ── Identity Lifecycle ───────────────────────────────────────────

  /**
   * Check if this machine has an identity.
   */
  hasIdentity(): boolean {
    return fs.existsSync(this.identityPath);
  }

  /**
   * Generate and persist a new machine identity.
   * Creates key pairs, identity.json, and self-registers in the registry.
   *
   * @param options.name - Override auto-detected machine name
   * @param options.force - Overwrite existing identity
   * @param options.role - Initial role (default: 'awake' for first machine)
   */
  async generateIdentity(options?: {
    name?: string;
    force?: boolean;
    role?: MachineRole;
  }): Promise<MachineIdentity> {
    if (this.hasIdentity() && !options?.force) {
      throw new Error(ERRORS.IDENTITY_EXISTS);
    }

    // Ensure directories exist
    fs.mkdirSync(this.machineDir, { recursive: true });
    fs.mkdirSync(this.machinesDir, { recursive: true });

    // Generate keys
    const signing = generateSigningKeyPair();
    const encryption = generateEncryptionKeyPair();
    const machineId = generateMachineId();

    // Build identity
    const identity: MachineIdentity = {
      machineId,
      signingPublicKey: pemToBase64(signing.publicKey),
      encryptionPublicKey: pemToBase64(encryption.publicKey),
      name: options?.name ?? detectMachineName(),
      platform: detectPlatform(),
      createdAt: new Date().toISOString(),
      capabilities: detectCapabilities(),
      keyEpoch: 0,
      recoveryEpoch: 0,
    };

    // Write private keys with restricted permissions
    this.writeSecureFile(this.signingKeyPath, signing.privateKey);
    this.writeSecureFile(this.encryptionKeyPath, encryption.privateKey);

    // Write identity through the same serialized authority as every peer-key
    // mutation. Bootstrap is the only local genesis path; later rotations must
    // exact-increment through IdentityStore.
    new IdentityStore({ stateDir: this.instarDir }).apply({
      identity,
      scope: 'local',
      actor: 'self-bootstrap',
      path: 'bootstrap',
    });

    // Self-register in the machine registry
    const role = options?.role ?? 'awake';
    this.registerMachine(identity, role);

    return identity;
  }

  /** Attach the first recovery trust root to this existing local principal.
   * Pairing is an explicit operator ceremony, so it is permitted to establish
   * (but never replace) the root. Replacement remains operator-only. */
  establishLocalRecoveryKey(material: { recoveryPublicKey: string; recoveryEpoch: number }): MachineIdentity {
    const current = this.loadIdentity();
    if (current.recoveryPublicKey) {
      if (current.recoveryPublicKey !== material.recoveryPublicKey || current.recoveryEpoch !== material.recoveryEpoch) {
        throw new Error('A different machine recovery root is already established');
      }
      return current;
    }
    const next: MachineIdentity = {
      ...current,
      recoveryPublicKey: material.recoveryPublicKey,
      recoveryEpoch: material.recoveryEpoch,
      recoveryAnchorProvenance: 'first-hand',
    };
    return new IdentityStore({ stateDir: this.instarDir }).apply({
      identity: next,
      scope: 'local',
      actor: 'pairing-trust',
      path: 'recovery-establishment',
      acceptedBy: current.machineId,
      corroboration: ['local-keychain', 'operator-pairing'],
    });
  }

  rotateLocalRecoveryKey(material: { recoveryPublicKey: string; recoveryEpoch: number }): MachineIdentity {
    const current = this.loadIdentity();
    if (!current.recoveryPublicKey) throw new Error('Cannot rotate a recovery root before first establishment');
    if (material.recoveryEpoch !== (current.recoveryEpoch ?? 0) + 1) {
      throw new Error('Recovery-key rotation must advance recoveryEpoch exactly once');
    }
    const next: MachineIdentity = {
      ...current,
      recoveryPublicKey: material.recoveryPublicKey,
      recoveryEpoch: material.recoveryEpoch,
      recoveryAnchorProvenance: 'first-hand',
    };
    return new IdentityStore({ stateDir: this.instarDir }).apply({
      identity: next,
      scope: 'local',
      actor: 'operator',
      path: 'recovery-rotation',
      acceptedBy: current.machineId,
      corroboration: ['dashboard-pin', 'local-keychain'],
    });
  }

  /** Replace local signing/encryption keys while preserving the machine
   * principal and recovery root. Used only after escrow proves continuity. */
  rotateLocalKeys(reason: string): MachineIdentity {
    const current = this.loadIdentity();
    const signing = generateSigningKeyPair();
    const encryption = generateEncryptionKeyPair();
    const next: MachineIdentity = {
      ...current,
      signingPublicKey: pemToBase64(signing.publicKey),
      encryptionPublicKey: pemToBase64(encryption.publicKey),
      keyEpoch: (current.keyEpoch ?? 0) + 1,
      keysRotatedAt: new Date().toISOString(),
      keysRotatedReason: reason.slice(0, 160),
    };
    return this.commitLocalKeyRotation(next, signing.privateKey, encryption.privateKey, current.machineId);
  }

  /** Pairing-code-authorized repair for a revoked same-principal join. The
   * machineId and descriptive metadata stay fixed while all three key roots
   * advance exactly one generation, so peers can reject tombstoned material
   * without forcing the operator to invent a new machine. */
  prepareFreshPairingIdentity(material: { recoveryPublicKey: string; recoveryEpoch: number }): MachineIdentity {
    const current = this.loadIdentity();
    if (material.recoveryEpoch !== (current.recoveryEpoch ?? 0) + 1) {
      throw new Error('Fresh pairing recovery key must advance recoveryEpoch exactly once');
    }
    const signing = generateSigningKeyPair();
    const encryption = generateEncryptionKeyPair();
    const next: MachineIdentity = {
      ...current,
      signingPublicKey: pemToBase64(signing.publicKey),
      encryptionPublicKey: pemToBase64(encryption.publicKey),
      keyEpoch: (current.keyEpoch ?? 0) + 1,
      recoveryPublicKey: material.recoveryPublicKey,
      recoveryEpoch: material.recoveryEpoch,
      recoveryAnchorProvenance: 'first-hand',
      keysRotatedAt: new Date().toISOString(),
      keysRotatedReason: 'operator pairing: revoked principal fresh-key repair',
    };
    return this.commitLocalKeyRotation(next, signing.privateKey, encryption.privateKey, current.machineId, undefined, 'fresh-pair');
  }

  /** Rebuild `.instar/machine/**` from an escrowed public snapshot after that
   * entire directory was lost. The durable epoch store supplies stored+1. */
  recoverLocalIdentity(snapshot: Partial<MachineIdentity>, reason: string): MachineIdentity {
    if (!snapshot.machineId || !snapshot.name || !snapshot.platform || !snapshot.createdAt || !snapshot.capabilities) {
      throw new Error('Recovery identity snapshot is incomplete');
    }
    const epochs = new IdentityStore({ stateDir: this.instarDir }).getEpoch(snapshot.machineId);
    const signing = generateSigningKeyPair();
    const encryption = generateEncryptionKeyPair();
    const next: MachineIdentity = {
      machineId: snapshot.machineId,
      signingPublicKey: pemToBase64(signing.publicKey),
      encryptionPublicKey: pemToBase64(encryption.publicKey),
      name: snapshot.name,
      platform: snapshot.platform,
      createdAt: snapshot.createdAt,
      capabilities: snapshot.capabilities,
      keyEpoch: epochs.keyEpoch + 1,
      recoveryPublicKey: snapshot.recoveryPublicKey,
      recoveryEpoch: snapshot.recoveryEpoch ?? epochs.recoveryEpoch,
      recoveryAnchorProvenance: snapshot.recoveryAnchorProvenance,
      keysRotatedAt: new Date().toISOString(),
      keysRotatedReason: reason.slice(0, 160),
    };
    const accepted = this.commitLocalKeyRotation(
      next,
      signing.privateKey,
      encryption.privateKey,
      snapshot.machineId,
      snapshot.signingPublicKey,
    );
    this.ensureSelfRegistered(accepted, 'standby');
    return accepted;
  }

  private commitLocalKeyRotation(
    next: MachineIdentity,
    signingPrivateKey: string,
    encryptionPrivateKey: string,
    acceptedBy: string,
    previousSigningPublicKey?: string,
    mode: 'recovery' | 'fresh-pair' = 'recovery',
  ): MachineIdentity {
    fs.mkdirSync(this.machineDir, { recursive: true });
    const transactionId = crypto.randomUUID();
    const replacements = [
      { targetPath: this.signingKeyPath, content: signingPrivateKey },
      { targetPath: this.encryptionKeyPath, content: encryptionPrivateKey },
    ].map(({ targetPath, content }) => {
      const stagedPath = `${targetPath}.stage.${transactionId}`;
      const backupPath = fs.existsSync(targetPath) ? `${targetPath}.backup.${transactionId}` : undefined;
      this.writeSecureFile(stagedPath, content);
      if (backupPath) this.writeSecureFile(backupPath, fs.readFileSync(targetPath, 'utf8'));
      return { targetPath, stagedPath, backupPath };
    });
    const store = new IdentityStore({ stateDir: this.instarDir });
    try {
      return store.apply({
        identity: next,
        scope: 'local',
        actor: mode === 'fresh-pair' ? 'pairing-trust' : 'self-bootstrap',
        path: mode === 'fresh-pair' ? 'pair' : 'signing-rotation',
        acceptedBy,
        corroboration: mode === 'fresh-pair'
          ? ['local-keychain', 'operator-pairing', 'fresh-revoked-principal']
          : ['local-recovery-escrow'],
        previousSigningPublicKey,
        privateKeyReplacements: replacements,
        freshPairingReplacement: mode === 'fresh-pair',
      });
    } catch (err) {
      // Once the authority journal exists these stage files are its durable
      // recovery inputs. Before that point they are safe scratch and must not
      // accumulate after a validation refusal.
      if (!fs.existsSync(store.transactionPath)) {
        for (const replacement of replacements) {
          for (const candidate of [replacement.stagedPath, replacement.backupPath].filter(Boolean) as string[]) {
            if (fs.existsSync(candidate)) SafeFsExecutor.safeUnlinkSync(candidate, { operation: 'MachineIdentity.localKeyStageCleanup' });
          }
        }
      }
      throw err;
    }
  }

  /**
   * Load this machine's identity from disk.
   */
  loadIdentity(): MachineIdentity {
    if (!this.hasIdentity()) {
      throw new Error(ERRORS.IDENTITY_NOT_FOUND);
    }
    return JSON.parse(fs.readFileSync(this.identityPath, 'utf-8'));
  }

  /**
   * Load this machine's Ed25519 signing private key (PEM format).
   */
  loadSigningKey(): string {
    try {
      return fs.readFileSync(this.signingKeyPath, 'utf-8');
    } catch (err) {
      // Legacy fallback: machine identities created before the canonical rename
      // wrote the signing key as 'signing-private.pem' (not 'signing-key.pem').
      // Without this, such an agent throws ENOENT here — which aborts the whole
      // lease-coordinator setup (found live 2026-05-31: the mini, keyed under the
      // legacy name, never attached its LeaseCoordinator → never resolved the
      // holder → MeshRpc rejected cross-machine transfer as not-router).
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        const legacy = path.join(this.machineDir, LEGACY_SIGNING_KEY_FILE);
        if (fs.existsSync(legacy)) return fs.readFileSync(legacy, 'utf-8');
      }
      throw err;
    }
  }

  /**
   * Load this machine's X25519 encryption private key (PEM format).
   */
  loadEncryptionKey(): string {
    try {
      return fs.readFileSync(this.encryptionKeyPath, 'utf-8');
    } catch (err) {
      // Same legacy fallback as loadSigningKey: identities created before the
      // canonical rename wrote the encryption key as 'encryption-private.pem'.
      // The mesh lease/transport setup loads this key too — found live
      // 2026-05-31: with the signing key resolved, the mini's transport setup
      // still threw ENOENT on the canonical 'encryption-key.pem', so the
      // legacy-keyed machine's transport couldn't fully initialize.
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        const legacy = path.join(this.machineDir, LEGACY_ENCRYPTION_KEY_FILE);
        if (fs.existsSync(legacy)) return fs.readFileSync(legacy, 'utf-8');
      }
      throw err;
    }
  }

  // ── Registry Management ──────────────────────────────────────────

  /**
   * Load the machine registry. Returns empty registry if file doesn't exist.
   */
  loadRegistry(): MachineRegistry {
    if (!fs.existsSync(this.registryPath)) {
      return { version: REGISTRY_VERSION, machines: {} };
    }
    try {
      const data = JSON.parse(fs.readFileSync(this.registryPath, 'utf-8'));
      if (typeof data.version !== 'number' || typeof data.machines !== 'object') {
        throw new Error(ERRORS.REGISTRY_CORRUPT);
      }
      return new IdentityStore({ stateDir: this.instarDir }).withHolds(data);
    } catch (e) {
      if (e instanceof SyntaxError) {
        throw new Error(ERRORS.REGISTRY_CORRUPT);
      }
      throw e;
    }
  }

  /**
   * Save the machine registry to disk.
   */
  saveRegistry(registry: MachineRegistry): void {
    fs.mkdirSync(this.machinesDir, { recursive: true });
    this.atomicWrite(this.registryPath, JSON.stringify(registry, null, 2));
  }

  /**
   * Ensure this machine has a registry entry, registering it with the given
   * role if missing. Safe to call on every startup — it's a no-op when the
   * machine is already present. Without this, a registry wiped by sync
   * corruption or a manual cleanup would brick the coordinator on boot,
   * since `updateRole` hard-throws on unknown machines.
   */
  ensureSelfRegistered(identity: MachineIdentity, role: MachineRole = 'standby'): boolean {
    const registry = this.loadRegistry();
    if (registry.machines[identity.machineId]) return false;

    console.warn(
      `[MachineIdentity] Machine ${identity.machineId} (${identity.name}) missing from registry — self-registering with role "${role}".`
    );
    this.registerMachine(identity, role);
    return true;
  }

  /**
   * Register a machine in the registry.
   */
  registerMachine(identity: MachineIdentity, role: MachineRole = 'standby', learnedFrom?: string): void {
    const registry = this.loadRegistry();
    const now = new Date().toISOString();

    // Nickname (Session Pool §L2): keep an already-assigned nickname (idempotent
    // re-register), else auto-assign a friendly, collision-free one derived from
    // the machine's own properties. Collision set = every OTHER machine's nickname.
    const existing = registry.machines[identity.machineId];

    // Sticky revocation (2026-06-07 Mac Mini resurrection, topic 21816): a revoked
    // machine must NOT be silently brought back to 'active' by a re-register
    // (re-join / re-pair / post-update self-registration). The merge path already
    // keeps revocation sticky (mergeRegistry.mergeEntry); this is the OTHER door —
    // a direct re-register would clobber `status` to 'active' via the spread below.
    // Staying revoked across updates is the requirement; the only path back to
    // active is an explicit un-revoke. Refuse loudly and leave the entry untouched.
    if (existing && (existing.status === 'revoked' || existing.revokedAt)) {
      console.warn(
        `[MachineIdentity] Refusing to re-register revoked machine ${identity.machineId} `
        + `(${identity.name}) as active — it stays revoked across updates. Un-revoke explicitly to restore.`,
      );
      return;
    }
    const existingNicknames = Object.entries(registry.machines)
      .filter(([id]) => id !== identity.machineId)
      .map(([, e]) => e.nickname)
      .filter((n): n is string => typeof n === 'string' && n.length > 0);
    // This machine registering itself uses the name its owner already gave the computer;
    // another machine (a peer at pairing) is named from its hostname until it boots and upgrades it.
    const self = this.isLocalMachine(identity.machineId);
    const keep = existing?.nickname && isValidNickname(existing.nickname) ? existing.nickname : null;
    const friendly = !keep && self ? this.detectFriendlyName() : null;
    const nickname = keep ?? assignNickname({
      identityName: friendly ?? identity.name, platform: identity.platform, existingNicknames, keepCase: !!friendly,
    });
    const nicknameSource = keep ? existing?.nicknameSource : self ? 'auto-self' as const : 'auto-derived' as const;

    registry.machines[identity.machineId] = {
      ...(existing ?? {}),
      name: identity.name,
      nickname,
      ...(nicknameSource ? { nicknameSource } : {}),
      status: 'active',
      role,
      pairedAt: existing?.pairedAt ?? now,
      lastSeen: now,
      ...(!existing && learnedFrom ? { learnedFrom } : {}),
      ...(!self && !learnedFrom ? { lastPairedAt: now } : {}),
    };

    this.saveRegistry(registry);
  }

  /**
   * Set a machine's user-facing nickname (Session Pool §L2). Validates the
   * format and pool-uniqueness (case-insensitive, excluding the machine itself);
   * a collision is REJECTED (not silently suffixed) so the caller sees the
   * conflict. Nickname is metadata only — renaming never moves a session or
   * changes lease/ownership state.
   *
   * @throws if the machine is unknown, the nickname is malformed, or it collides.
   */
  updateNickname(machineId: string, nickname: string): void {
    const trimmed = typeof nickname === 'string' ? nickname.trim() : '';
    if (!isValidNickname(trimmed)) {
      throw new Error(`Invalid nickname '${nickname}' — must be 1–40 chars of letters, digits, spaces, hyphens.`);
    }
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));

    const lower = trimmed.toLowerCase();
    for (const [id, e] of Object.entries(registry.machines)) {
      if (id !== machineId && (e.nickname || '').trim().toLowerCase() === lower) {
        throw new Error(`Nickname '${trimmed}' is already used by machine ${id}.`);
      }
    }

    entry.nickname = trimmed;
    entry.nicknameSource = 'user';
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /** True when `machineId` is this machine's own identity. Never throws. */
  private isLocalMachine(machineId: string): boolean {
    try { return this.hasIdentity() && this.loadIdentity().machineId === machineId; }
    catch { /* @silent-fallback-ok — an unreadable identity is treated as a peer (hostname naming) */ return false; }
  }

  /**
   * Make sure every machine in the registry carries a human name, so no surface ever has to
   * print a raw `m_…` id. Idempotent; never replaces a name a person chose.
   *   - This machine: a missing or unusable nickname, or one another machine derived from our
   *     hostname (`auto-derived`), becomes this computer's own friendly name. Bumps `lastSeen`
   *     so the registry merge carries it to peers.
   *   - Peers without a nickname: named from their hostname (`auto-derived`), without touching
   *     their `lastSeen`, so the peer's own (fresher) entry still wins the merge.
   * Returns the machine ids it named.
   */
  ensureNicknames(selfMachineId?: string | null): string[] {
    const registry = this.loadRegistry();
    let self: string | null = selfMachineId ?? null;
    if (!self && this.hasIdentity()) {
      try { self = this.loadIdentity().machineId; }
      catch { /* @silent-fallback-ok — an unreadable identity names no machine as "self": peers are still named from their hostnames, and this machine is named on the next boot that can read it */ self = null; }
    }
    const named: string[] = [];
    const taken = (exceptId: string): string[] => Object.entries(registry.machines)
      .filter(([id]) => id !== exceptId).map(([, e]) => e.nickname)
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0);
    const usable = (n: string | undefined): boolean => typeof n === 'string' && isValidNickname(n) && !/^m_[0-9a-f]{6,}$/i.test(n.trim())
      && !/^Machine [0-9a-f]{6,}$/i.test(n.trim());
    for (const [id, entry] of Object.entries(registry.machines)) {
      if (entry.status === 'revoked' || entry.revokedAt) continue;
      const isSelf = id === self;
      const has = usable(entry.nickname);
      if (isSelf) {
        // A legacy nickname (no recorded source) that is exactly the automatic derivation of the
        // identity name was assigned by code, not typed by a person: e.g. "Groky" on an agent whose
        // init named the machine after the agent. Treat it as derived so it upgrades too.
        const legacyAuto = has && !entry.nicknameSource && entry.nickname!.trim() === deriveBaseNickname(entry.name, entry.hardware?.platform);
        if (has && entry.nicknameSource !== 'auto-derived' && !legacyAuto) continue;
        const friendly = this.detectFriendlyName();
        const next = friendly
          ? assignNickname({ identityName: friendly, platform: entry.hardware?.platform, existingNicknames: taken(id), keepCase: true })
          : has ? null : assignNickname({ identityName: entry.name, platform: entry.hardware?.platform, existingNicknames: taken(id) });
        if (!next || (has && next === entry.nickname && entry.nicknameSource === 'auto-self')) continue;
        entry.nickname = next;
        entry.nicknameSource = 'auto-self';
        entry.lastSeen = new Date().toISOString();
        named.push(id);
      } else if (!has) {
        entry.nickname = assignNickname({ identityName: entry.name, platform: entry.hardware?.platform, existingNicknames: taken(id) });
        entry.nicknameSource = 'auto-derived';
        named.push(id);
      }
    }
    if (named.length) this.saveRegistry(registry);
    return named;
  }

  /**
   * Resolve a user-typed nickname to a machineId (Session Pool §L4 placement /
   * transfer command resolution). Case-insensitive, trimmed, exact match over
   * ACTIVE machines. Returns null if unknown — the caller surfaces the valid
   * nicknames and refuses to mis-route (never a silent fallthrough).
   * Nicknames are pool-unique (updateNickname enforces it), so a match is unique.
   */
  resolveNickname(nickname: string): string | null {
    const target = (typeof nickname === 'string' ? nickname : '').trim().toLowerCase();
    if (!target) return null;
    const registry = this.loadRegistry();
    for (const [machineId, entry] of Object.entries(registry.machines)) {
      if (isRegistryEntryActive(entry) && (entry.nickname || '').trim().toLowerCase() === target) {
        return machineId;
      }
    }
    return null;
  }

  /**
   * Record this machine's self-attested hardware properties into its OWN registry
   * entry (Session Pool §L2). The CALLER captures the hardware (e.g. via
   * MachinePoolRegistry.captureHardware()) and passes it, so this manager stays
   * free of `os`/registry-assembly concerns. Idempotent: only writes when the
   * hardware actually changed (avoids a registry churn/sync on every boot). The
   * entry must exist (the machine self-registers first). No-op for an unknown id.
   */
  recordSelfHardware(machineId: string, hardware: MachineHardware): boolean {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) return false;
    if (JSON.stringify(entry.hardware ?? null) === JSON.stringify(hardware)) return false; // unchanged
    entry.hardware = hardware;
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
    return true;
  }

  /**
   * Update a machine's role in the registry.
   */
  updateRole(machineId: string, role: MachineRole): void {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));

    entry.role = role;
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /**
   * Update a machine's lastSeen timestamp.
   */
  touchMachine(machineId: string): void {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));

    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /**
   * Update a machine's last known URL (tunnel URL for cross-machine relay).
   */
  updateMachineUrl(machineId: string, url: string): void {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));

    entry.lastKnownUrl = url;
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /**
   * Get a machine's last known URL for cross-machine relay.
   * Returns null if not known.
   */
  getMachineUrl(machineId: string): string | null {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    return entry?.lastKnownUrl ?? null;
  }

  /**
   * multi-transport-mesh-comms — write this machine's advertised endpoint set into
   * its registry entry. Rides the SAME authenticated registry-sync path as
   * lastKnownUrl (syncSequence + authoredUnderEpoch + per-author replay guards),
   * so a peer can only advertise endpoints under its own verified identity. The
   * accept-ack's responder-identity verification is the load-bearing defense: a
   * spoofed/bogus endpoint becomes a FAILED rope, never a trusted one.
   */
  updateMachineEndpoints(machineId: string, endpoints: import('./types.js').MeshEndpoint[]): void {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));
    entry.endpoints = endpoints;
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /** multi-transport-mesh-comms — read a machine's advertised endpoint set (or undefined). */
  getMachineEndpoints(machineId: string): import('./types.js').MeshEndpoint[] | undefined {
    const registry = this.loadRegistry();
    return registry.machines[machineId]?.endpoints;
  }

  /**
   * routing-control-room-spend Increment C (FD-6 rung 2, pool half) — publish
   * this machine's created/adopted "💰 Routing & Spend Alerts" topic id as a
   * content-free field on its registry entry (rides the SAME replicated
   * registry-sync path as lastKnownUrl/endpoints).
   */
  updateRoutingSpendAlertTopic(machineId: string, topicId: number): void {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    if (!entry) throw new Error(ERRORS.MACHINE_NOT_FOUND(machineId));
    entry.routingSpendAlertTopicId = topicId;
    entry.lastSeen = new Date().toISOString();
    this.saveRegistry(registry);
  }

  /**
   * Read the pool-published alerts-topic id from ANY (non-revoked) machine
   * entry — first hit wins; a new serving-lease holder INHERITS the id instead
   * of re-creating. Returns undefined when no machine has published one.
   */
  readAnyRoutingSpendAlertTopic(): number | undefined {
    const registry = this.loadRegistry();
    for (const entry of Object.values(registry.machines)) {
      if (entry.revokedAt) continue;
      const id = entry.routingSpendAlertTopicId;
      if (typeof id === 'number' && Number.isFinite(id)) return id;
    }
    return undefined;
  }

  /**
   * Revoke a machine. Marks it as revoked with reason.
   * Does NOT handle external secret rotation — caller must do that.
   * A removal also holds the machines known here only through it, in the same write (see heldMachines.ts).
   * A replacement does not: the old machine only passed on a list, and the owner swaps it, no more.
   */
  revokeMachine(machineId: string, revokedBy: string, reason: string, as: 'removal' | 'replacement' = 'removal'): void {
    new IdentityStore({ stateDir: this.instarDir }).revoke(machineId, revokedBy, reason, as);
  }

  /** The machines the owner has not answered for, with the removed one they were only known through. `held`: it waits, else it is still active. */
  waitingMachines(): Array<WaitingQuestion & { held: boolean; entry: MachineRegistryEntry; removed: { machineId: string; name: string; revokedAt?: string } }> {
    const registry = this.loadRegistry();
    return new IdentityStore({ stateDir: this.instarDir }).unansweredMachines(registry).map((row) => {
      const old = registry.machines[row.removed.machineId];
      return { ...row, entry: registry.machines[row.machineId], removed: { ...row.removed, name: old?.nickname ?? old?.name ?? row.removed.machineId } };
    });
  }

  /** The owner's answer for a machine that waits. False when it is no longer the question they were shown; then nothing changed. */
  answerWaiting(answer: 'keep' | 'remove', shown: WaitingQuestion): boolean {
    const store = new IdentityStore({ stateDir: this.instarDir });
    try {
      if (answer === 'keep') store.keepMachine(shown);
      else store.removeWaiting(shown, this.loadIdentity().machineId, `Removed by the owner after ${shown.removed.machineId} was removed`);
      return true;
    } catch (err) {
      if (err instanceof IdentityStoreRefusal && err.code === 'answer-outdated') return false;
      throw err;
    }
  }

  /**
   * Remove this machine's identity and keys (for `instar leave`).
   */
  removeLocalIdentity(): void {
    if (this.hasIdentity()) {
      const identity = this.loadIdentity();
      new IdentityStore({ stateDir: this.instarDir }).retainCurrentSigningKeyHistory(identity.machineId);
    }
    for (const file of [this.identityPath, this.signingKeyPath, this.encryptionKeyPath]) {
      if (fs.existsSync(file)) {
        SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/core/MachineIdentity.ts:389' });
      }
    }
  }

  /**
   * Get the currently awake machine from the registry.
   * Returns null if no machine is awake.
   */
  getAwakeMachine(): { machineId: string; entry: MachineRegistryEntry } | null {
    const registry = this.loadRegistry();
    for (const [machineId, entry] of Object.entries(registry.machines)) {
      if (isRegistryEntryActive(entry) && entry.role === 'awake') {
        return { machineId, entry };
      }
    }
    return null;
  }

  /**
   * Get all active (non-revoked) machines.
   */
  getActiveMachines(): Array<{ machineId: string; entry: MachineRegistryEntry }> {
    const registry = this.loadRegistry();
    return Object.entries(registry.machines)
      .filter(([, entry]) => isRegistryEntryActive(entry))
      .map(([machineId, entry]) => ({ machineId, entry }));
  }

  /** Machines the registry says were revoked. A missing registry names none. */
  revokedMachineIds(): string[] {
    return Object.entries(this.loadRegistry().machines)
      .filter(([, entry]) => entry.status === 'revoked' || entry.revokedAt)
      .map(([machineId]) => machineId);
  }

  /**
   * Check if a machine is active (not revoked).
   */
  isMachineActive(machineId: string): boolean {
    const registry = this.loadRegistry();
    const entry = registry.machines[machineId];
    return entry ? isRegistryEntryActive(entry) : false;
  }

  // ── Remote Machine Identity ─────────────────────────────────────

  /**
   * Store a remote machine's public identity (received during pairing).
   * This lets us verify their signatures and encrypt data for them.
   */
  storeRemoteIdentity(
    identity: MachineIdentity,
    mutation: {
      actor?: IdentityMutationActor;
      path?: IdentityMutationPath;
      acceptedBy?: string;
      corroboration?: string[];
      clearRevocation?: boolean;
      learnedFrom?: string;
    } = {},
  ): void {
    new IdentityStore({ stateDir: this.instarDir }).apply({
      identity,
      scope: 'remote',
      actor: mutation.actor ?? 'pairing-trust',
      path: mutation.path ?? 'pair',
      acceptedBy: mutation.acceptedBy,
      corroboration: mutation.corroboration,
      clearRevocation: mutation.clearRevocation,
      learnedFrom: mutation.learnedFrom,
    });
  }

  /** The active machines this one knows, as public entries: what the lease holder passes on to the others. */
  knownMachines(): KnownMachine[] {
    return this.getActiveMachines().flatMap(({ machineId, entry }) => {
      const identity = this.isLocalMachine(machineId) ? null : this.loadRemoteIdentity(machineId);
      if (!identity) return [];
      const { replaces } = entry;
      const decidedHere = replaces && this.isLocalMachine(replaces.by) && this.revokedMachineIds().includes(replaces.machineId);
      return [{
        identity,
        ...(entry.endpoints?.length ? { endpoints: entry.endpoints } : {}),
        ...(entry.learnedFrom ? {} : { direct: true as const }),
        ...(decidedHere ? { replaces } : {}),
      }];
    });
  }

  /**
   * The owner said at pairing that `newId` replaces an old machine: remove that one here. Only with `passOn` is it
   * noted for the others. False when it is not that old pairing any more; then it stays.
   */
  replaceMachine(newId: string, said: Omit<MachineReplacement, 'by'>, by: string, passOn: boolean): boolean {
    const registry = this.loadRegistry();
    const entry = registry.machines[newId];
    if (!entry || newId === said.machineId || !this.isThatPairing(registry, said, 0)) return false;
    if (passOn) {
      entry.replaces = { machineId: said.machineId, signingPublicKey: said.signingPublicKey, at: said.at, by };
      this.saveRegistry(registry);
    }
    this.revokeMachine(said.machineId, by, `Replaced by ${entry.name} (${newId}) when it was paired`, 'replacement');
    return true;
  }

  /** Whether the machine named by a replacement is still that old pairing here: active, same key, not paired again since. */
  private isThatPairing(registry: MachineRegistry, said: Omit<MachineReplacement, 'by'>, clockDifferenceMs: number): boolean {
    const old = Object.hasOwn(registry.machines, said.machineId) ? registry.machines[said.machineId] : undefined;
    if (!old || !isRegistryEntryActive(old) || this.isLocalMachine(said.machineId)) return false;
    if (old.lastPairedAt && Date.parse(old.lastPairedAt) > Date.parse(said.at) - clockDifferenceMs) return false;
    return !!said.signingPublicKey && this.loadRemoteIdentity(said.machineId)?.signingPublicKey === said.signingPublicKey;
  }

  /**
   * Remove the old machines that the list of the lease holder `from` says were replaced, each once. Only the
   * exact old pairing: with another key, or paired here again since, the old machine stays. Returns what was removed.
   */
  followReplacements(raw: unknown, from: string): Array<{ newId: string; oldId: string }> {
    if (!Array.isArray(raw)) return [];
    const removed: Array<{ newId: string; oldId: string }> = [];
    for (const row of raw.slice(0, 64) as Array<Partial<KnownMachine> | null>) {
      const newId = row?.identity?.machineId;
      const said = row?.replaces;
      if (typeof newId !== 'string' || !said || typeof said.machineId !== 'string' || typeof said.signingPublicKey !== 'string'
        || typeof said.at !== 'string' || !Number.isFinite(Date.parse(said.at)) || said.by !== from) continue;
      const registry = this.loadRegistry();
      const entry = Object.hasOwn(registry.machines, newId) ? registry.machines[newId] : undefined;
      if (!entry || !isRegistryEntryActive(entry) || entry.replaces?.at === said.at) continue;
      const oldId = said.machineId;
      entry.replaces = { machineId: oldId, signingPublicKey: said.signingPublicKey, at: said.at, by: from };
      this.saveRegistry(registry);
      // The clocks of two machines differ a little: a pairing close to the decision counts as the later one.
      if (oldId === newId || oldId === from || !this.isThatPairing(registry, said, 10 * 60_000)) continue;
      try {
        this.revokeMachine(oldId, from, `Replaced by ${entry.name} (${newId}) when it was paired`, 'replacement');
        removed.push({ newId, oldId });
      } catch (err) {
        // @silent-fallback-ok: named in the log; the old machine stays listed and can be removed by hand.
        console.warn(`[MachineIdentity] Could not remove the replaced machine ${oldId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return removed;
  }

  /**
   * Add the machines the lease holder knows and this one does not. A pairing is made with one
   * machine only, so without this the others never hear of the new one. It only adds: a machine
   * already in the registry, active or removed, is left as it is. Each new entry keeps `from`, the
   * machine that sent the list. Returns what was added.
   */
  learnMachines(raw: unknown, from: string): KnownMachine[] {
    if (!Array.isArray(raw)) return [];
    const known = this.loadRegistry().machines;
    const added: KnownMachine[] = [];
    for (const row of raw.slice(0, 64) as Array<Partial<KnownMachine> | null>) {
      const identity = row?.identity;
      if (!identity || typeof identity.machineId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(identity.machineId)
        || typeof identity.signingPublicKey !== 'string' || typeof identity.encryptionPublicKey !== 'string'
        || typeof identity.name !== 'string') continue;
      if (Object.hasOwn(known, identity.machineId) || this.isLocalMachine(identity.machineId)
        || added.some((machine) => machine.identity.machineId === identity.machineId)
        || Object.values(known).some(({ replaces }) => replaces?.machineId === identity.machineId
          && replaces.signingPublicKey === identity.signingPublicKey)) continue;
      try {
        this.storeRemoteIdentity(identity.recoveryPublicKey ? { ...identity, recoveryAnchorProvenance: 'replicated' } : identity, { learnedFrom: from });
        this.registerMachine(identity, 'standby', from);
        added.push({ identity, ...(row.endpoints ? { endpoints: row.endpoints } : {}) });
      } catch (err) {
        // @silent-fallback-ok: the reason is logged once; the machine stays unknown here, as before, and the next message tries again.
        const reason = `${identity.machineId}: ${err instanceof Error ? err.message : String(err)}`;
        if (this.loggedLearnRefusals.has(reason)) continue;
        this.loggedLearnRefusals.add(reason);
        console.warn(`[MachineIdentity] Did not add a machine another machine knows: ${reason}`);
      }
    }
    return added;
  }

  /** What marks the present pairing with another machine: when it was paired, and its signing key. Null when either is unknown. */
  pairingMark(machineId: string): string | null {
    const entry = this.loadRegistry().machines[machineId];
    const at = entry?.lastPairedAt ?? entry?.pairedAt;
    const key = this.loadRemoteIdentity(machineId)?.signingPublicKey;
    return entry?.status === 'active' && at && key ? `${at} ${key}` : null;
  }

  /**
   * Load a remote machine's public identity.
   * Returns null if not found.
   */
  loadRemoteIdentity(machineId: string): MachineIdentity | null {
    const filePath = path.join(this.machinesDir, machineId, IDENTITY_FILE);
    if (!fs.existsSync(filePath)) return null;
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch {
      // @silent-fallback-ok — remote identity returns null
      return null;
    }
  }

  /**
   * Get a machine's Ed25519 signing public key in PEM format.
   * Works for both local and remote machines.
   */
  getSigningPublicKeyPem(machineId: string): string | null {
    // Check local identity first
    if (this.hasIdentity()) {
      const local = this.loadIdentity();
      if (local.machineId === machineId) {
        return base64ToSigningPem(local.signingPublicKey);
      }
    }

    // Check remote identity
    const remote = this.loadRemoteIdentity(machineId);
    if (!remote) return null;
    return base64ToSigningPem(remote.signingPublicKey);
  }

  /**
   * Get a machine's X25519 encryption public key in PEM format.
   * Works for both local and remote machines.
   */
  getEncryptionPublicKeyPem(machineId: string): string | null {
    // Check local identity first
    if (this.hasIdentity()) {
      const local = this.loadIdentity();
      if (local.machineId === machineId) {
        return base64ToEncryptionPem(local.encryptionPublicKey);
      }
    }

    // Check remote identity
    const remote = this.loadRemoteIdentity(machineId);
    if (!remote) return null;
    return base64ToEncryptionPem(remote.encryptionPublicKey);
  }

  // ── Helpers ──────────────────────────────────────────────────────

  /**
   * Write a file with restricted permissions (0600).
   */
  private writeSecureFile(filePath: string, content: string): void {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    // Write to temp file then rename (atomic)
    const tmpPath = `${filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, content, { mode: KEY_FILE_MODE });
    fs.renameSync(tmpPath, filePath);
  }

  /**
   * Atomic write: write to temp file then rename.
   */
  private atomicWrite(filePath: string, content: string): void {
    const tmpPath = `${filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, content);
    fs.renameSync(tmpPath, filePath);
  }
}

// ── Gitignore Management ─────────────────────────────────────────────

/**
 * Folders Instar fills with run-time files on every machine. Git sync never carries them (FileClassifier), so ignoring
 * them loses nothing, and `git status` no longer goes through each file. Only for the project's .gitignore: the state
 * folder's own repository keeps its own rules.
 */
export const RUNTIME_FOLDERS_GITIGNORE: readonly string[] = Object.freeze([
  '.instar/messages/',
  '.instar/backups/',
  '.instar/episodes/',
  '.instar/local/',
]);

const GITIGNORE_ENTRIES = [
  '# Machine secrets (NEVER commit)',
  '.instar/machine/signing-key.pem',
  '.instar/machine/encryption-key.pem',
  '.instar/secrets/',
  '.instar/pairing/',
  '# Agent key material (a2a-single-agent-identity §5.3 — NEVER commit)',
  ...KEY_MATERIAL_GITIGNORE_PROJECT,
  '# The settings file and its copies (they hold the agent token — NEVER commit)',
  ...SETTINGS_PROJECT_GLOBS,
  '# Sandbox-safe worktrees (per-machine; multi-GB foreign-repo contents)',
  '.worktrees/',
  '# Judgment-call provenance rows (machine-local decision context — never commit)',
  'state/judgment-provenance/',
  // Codex device-limit judge provenance (codex-device-limit-tripwire §1): machine-local only.
  'state/codex-device-limit-provenance/',
  '# Subscription pool login locations (machine-local — never commit)',
  '.instar/subscription-pool.json',
  '# Hook telemetry (per-session, machine-local — never commit)',
  '.instar/hook-events/',
  '.instar/subagent-tracking/',
  '# Skill-learning derived cache + legacy flat skill telemetry (machine-local — never commit)',
  '.instar/state/skill-learning.db*',
  '.instar/skill-telemetry.jsonl*',
  '.instar/skill-telemetry/unknown.jsonl',
  '# Imported Claude/ChatGPT history (private to this machine — never commit)',
  IMPORTED_HISTORY_PROJECT_PATH,
  '# Threadline machine-local pairing observation + audit (this host only — never commit)',
  '.instar/state/machine-local/',
  '# Run-time folders of this machine (git sync never carries them)',
  ...RUNTIME_FOLDERS_GITIGNORE,
];

// ── PEM Reconstruction ──────────────────────────────────────────────

/**
 * Reconstruct Ed25519 SPKI PEM from base64-encoded key data.
 */
export function base64ToSigningPem(base64Key: string): string {
  const lines = base64Key.match(/.{1,64}/g) || [base64Key];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----\n`;
}

/**
 * Reconstruct X25519 SPKI PEM from base64-encoded key data.
 */
export function base64ToEncryptionPem(base64Key: string): string {
  const lines = base64Key.match(/.{1,64}/g) || [base64Key];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----\n`;
}

/**
 * Ensure the .gitignore file contains the required entries for multi-machine.
 * Appends missing entries without duplicating existing ones.
 */
export function ensureGitignore(projectDir: string): void {
  const gitignorePath = path.join(projectDir, '.gitignore');
  let content = '';

  if (fs.existsSync(gitignorePath)) {
    content = fs.readFileSync(gitignorePath, 'utf-8');
  }

  const linesToAdd = [...new Set(GITIGNORE_ENTRIES)].filter(line => {
    // Don't add comments if the actual entry already exists
    if (line.startsWith('#')) return !content.includes(line);
    return !content.includes(line);
  });

  if (linesToAdd.length > 0) {
    const append = (content.endsWith('\n') ? '' : '\n') + '\n' + linesToAdd.join('\n') + '\n';
    fs.writeFileSync(gitignorePath, content + append);
  }
}
