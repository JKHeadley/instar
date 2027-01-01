/**
 * IdentityStore — the single serialized mutation funnel for machine trust anchors.
 *
 * Every stored peer-identity write must pass this class. It owns the independent
 * signing/recovery epochs, tombstones, sticky revocation, first-establishment
 * authority rule, and append-only identity-change audit.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MachineIdentity, MachineRegistry } from './types.js';
import { applyHolds, heldMachines, unclearMachines, type MachineTrust, type Removal } from './heldMachines.js';
import { acquireFileLock, ShadowSwapBusyError } from './shadowSwapLock.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import {
  IdentityFenceRefusal, assertIdentityFenceCurrent, commitIdentityFence,
  readIdentityFence, settleIdentityFence, type IdentityFenceTicket,
} from './IdentityFence.js';

export const IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS = [
  '.instar/machine/',
  '.instar/state/identity-epochs.json',
  '.instar/state/identity-issued-refusals.json',
  '.instar/state/identity-reannounce.json',
  '.instar/state/identity-reannounce-claimant.json',
  '.instar/state/identity-unacked-rotations.json',
  '.instar/state/identity-rotation-ack-propagation.json',
  '.instar/state/identity-recovery-establishment.json',
  '.instar/state/identity-transaction.json',
  '.instar/state/identity-owner',
  '.instar/state/identity-writer.lock',
  '.instar/state/identity-fence/',
  '.instar/state/machine-identity-migration-attestation.json',
  '.instar/state/machine-identity-activation-proof.json',
  '.instar/state/observed-endpoints.json',
  '.instar/secrets/',
  '.instar/state/rope-health.json',
  'logs/identity-changes.jsonl',
  // Threadline machine-local pairing policy (docs/specs/threadline-machine-local-
  // pairing-policy.md, Files → Fences): the server-written enrollment
  // observation series and its audit. Kept outside `.instar/machine/` so an
  // identity rebuild cannot erase the record that the host was enrolled; fenced
  // from the files API and git-sync through this one list.
  '.instar/state/machine-local/',
] as const;

/** Exact per-peer trust anchor files. The sibling registry remains eligible for
 * its purpose-built convergence path and is protected from the generic file API
 * separately. */
export function isRemoteIdentityAuthorityPath(relativePath: string): boolean {
  const normalized = path.normalize(relativePath).replaceAll('\\', '/').toLowerCase();
  return /^\.instar\/machines\/[a-z0-9_-]{1,64}\/identity\.json$/.test(normalized);
}

export type IdentityMutationActor =
  | 'self-bootstrap'
  | 'pairing-trust'
  | 'operator'
  | 'reannounce'
  | 'replication-apply';

export type IdentityMutationPath =
  | 'bootstrap'
  | 'pair'
  | 'signing-rotation'
  | 'recovery-establishment'
  | 'recovery-rotation'
  | 'replication'
  | 'revocation';

export interface IdentitySigningKeyEpoch {
  epoch: number;
  fingerprint: string;
  /** Public verification material only; private keys never enter history. */
  publicKey: string;
  /** Local trust-establishment time. Null means a pre-history installation. */
  validFrom: string | null;
  validUntil: string | null;
  revokedAt: string | null;
}

export interface IdentityEpochEntry extends MachineTrust {
  keyEpoch: number;
  recoveryEpoch: number;
  signingTombstones: Array<{ epoch: number; fingerprint: string }>;
  recoveryTombstones: Array<{ epoch: number; fingerprint: string }>;
  signingKeys?: IdentitySigningKeyEpoch[];
  revokedAt?: string;
}

interface IdentityEpochFile {
  version: 1;
  machines: Record<string, IdentityEpochEntry>;
}

export interface UnacknowledgedRotation {
  machineId: string;
  keyEpoch: number;
  signingFingerprint: string;
  acceptedAt: string;
  acceptedBy?: string;
  path: IdentityMutationPath;
}

interface UnacknowledgedRotationFile {
  version: 1;
  rotations: Record<string, UnacknowledgedRotation>;
}

export interface IdentityChangeRow {
  transactionId?: string;
  at: string;
  machineId: string;
  path: IdentityMutationPath;
  actor: IdentityMutationActor;
  oldSigningFingerprint?: string;
  newSigningFingerprint: string;
  oldRecoveryFingerprint?: string;
  newRecoveryFingerprint?: string;
  keyEpoch: number;
  recoveryEpoch: number;
  acceptedBy?: string;
  corroboration?: string[];
}

interface IdentityTransactionJournal {
  version: 1;
  kind?: 'identity';
  id: string;
  machineId: string;
  scope: 'local' | 'remote';
  identity: MachineIdentity;
  epochs: IdentityEpochFile;
  unacknowledged?: UnacknowledgedRotationFile;
  ledgerRow: IdentityChangeRow;
  privateKeyReplacements?: PrivateKeyReplacement[];
  registryAfterIdentity?: MachineRegistry;
  /** The fence generation this journal was written under; recovery completes it under no other. */
  fence?: { generation: number; id: string };
}

interface IdentityRevocationJournal {
  version: 1;
  kind: 'revocation';
  degraded?: { generation: number | null };
  /** Opt-in transaction whose recovery must repeat physical barriers. */
  durable?: true;
  id: string;
  machineId: string;
  epochs: IdentityEpochFile;
  registry: MachineRegistry;
  ledgerRow: IdentityChangeRow;
  /** The fence generation this journal was written under; recovery completes it under no other. */
  fence?: { generation: number; id: string };
}

export interface PrivateKeyReplacement {
  targetPath: string;
  stagedPath: string;
  backupPath?: string;
}

export interface IdentityProjection {
  machineId: string;
  keyEpoch: number;
  signingFingerprint: string;
  recoveryEpoch: number;
  recoveryFingerprint?: string;
  recoveryAnchorProvenance?: MachineIdentity['recoveryAnchorProvenance'];
  registryStatus: 'active' | 'pending' | 'revoked' | 'missing' | 'unreadable';
}

export interface IdentityMutation {
  identity: MachineIdentity;
  scope: 'local' | 'remote';
  actor: IdentityMutationActor;
  path: IdentityMutationPath;
  acceptedBy?: string;
  corroboration?: string[];
  /** Pairing-trust may deliberately restore a revoked machine. No other actor may. */
  clearRevocation?: boolean;
  /** Pairing path only: the machine whose list this one came from. Without it a remote `pair` is a pairing made here. */
  learnedFrom?: string;
  /** Local escrow recovery only: the public key lost with identity.json, used
   * to tombstone the superseded signing generation. */
  previousSigningPublicKey?: string;
  /** Local-only staged private-key replacements committed before identity.json
   * becomes visible. Paths are validated under `.instar/machine/`. */
  privateKeyReplacements?: PrivateKeyReplacement[];
  /** Pairing-code-authorized local preparation of a revoked same-principal
   * re-pair. Both signing and recovery generations must advance exactly once. */
  freshPairingReplacement?: boolean;
}

/** What the owner is asked, and what an answer must name again. */
export interface WaitingQuestion {
  machineId: string;
  /** Fingerprint of the signing key it has now; null while that cannot be read, and then no answer counts. */
  signingKey: string | null;
  removed: Removal;
}

export class IdentityStoreRefusal extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'IdentityStoreRefusal';
  }
}

export const MACHINE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function assertValidMachineId(machineId: string): void {
  if (typeof machineId !== 'string' || !MACHINE_ID_PATTERN.test(machineId)) {
    throw new IdentityStoreRefusal('invalid-machine-id', 'Machine ID must be 1-64 URL-safe identifier characters');
  }
}

function fingerprint(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 32);
}

function epochOf(value: unknown): number {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0;
}

function sameCapabilities(a: MachineIdentity['capabilities'], b: MachineIdentity['capabilities']): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function atomicWrite(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  fs.writeFileSync(tmp, content, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

const settlementWarning = 'Identity change committed. Do not repeat it. Completion could not be confirmed. Check storage before further updates.';
type SettlementWarning = { committed: true; warning: typeof settlementWarning };
type WriteResult = SettlementWarning | void;
type IdentityResult = MachineIdentity & Partial<SettlementWarning>;

export class IdentityStore {
  private static readonly writers = new Set<string>();
  private readonly stateDir: string;
  private readonly now: () => number;
  private readonly faultInjector?: (step: 'after-journal' | 'after-epoch' | 'after-unacknowledged' | 'after-ledger' | 'after-private-keys' | 'after-identity' | 'after-registry') => void;

  constructor(options: {
    stateDir: string;
    now?: () => number;
    /** Test-only crash seam. Production callers omit it. */
    faultInjector?: IdentityStore['faultInjector'];
  }) {
    this.stateDir = options.stateDir;
    this.now = options.now ?? Date.now;
    this.faultInjector = options.faultInjector;
    if (fs.statSync(this.transactionPath, { throwIfNoEntry: false })) this.withWriter(() => undefined);
  }

  private withWriter<T>(work: () => T): T {
    const dir = path.dirname(this.transactionPath);
    fs.mkdirSync(dir, { recursive: true });
    const lock = path.join(fs.realpathSync(dir), 'identity-writer.lock');
    const busy = () => new IdentityStoreRefusal('concurrent-writer', 'Another machine identity change is in progress');
    if (IdentityStore.writers.has(lock)) throw busy();
    let release: () => void;
    try {
      release = acquireFileLock(lock, `${process.pid} ${crypto.randomUUID()}`, {
        waitMs: 1500, staleMs: 60_000, evictLiveOnAge: false,
      });
    } catch (err) {
      if (err instanceof ShadowSwapBusyError) throw busy();
      throw err;
    }
    IdentityStore.writers.add(lock);
    try {
      this.recoverPendingTransaction();
      return work();
    } finally {
      IdentityStore.writers.delete(lock);
      release();
    }
  }

  private get ownerPath(): string {
    return path.join(this.stateDir, 'state', 'identity-owner');
  }

  /** A single durable receipt also orders changes when numbered storage is unavailable. */
  private writeOwner(value: string): void {
    atomicWrite(this.ownerPath, value);
    const fd = fs.openSync(this.ownerPath, fs.constants.O_RDONLY);
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const parent = fs.openSync(path.dirname(this.ownerPath), fs.constants.O_RDONLY);
    try { fs.fsyncSync(parent); } finally { fs.closeSync(parent); }
  }

  private journalDigest(journal: IdentityTransactionJournal | IdentityRevocationJournal): string {
    return crypto.createHash('sha256').update(JSON.stringify(journal)).digest('hex');
  }

  private publishJournal(journal: IdentityTransactionJournal | IdentityRevocationJournal): void {
    this.writeOwner(this.journalDigest(journal));
    atomicWrite(this.transactionPath, JSON.stringify(journal, null, 2));
  }

  private staleJournal(): never {
    throw new IdentityStoreRefusal('identity-transaction-stale',
      'Pending identity journal does not match the current change. Preserve the journal and verify the latest identity records before resuming.');
  }

  private removeJournal(journal: IdentityTransactionJournal | IdentityRevocationJournal, ticket: IdentityFenceTicket | null): void {
    const current = JSON.parse(fs.readFileSync(this.transactionPath, 'utf8'));
    if (this.journalDigest(current) !== this.journalDigest(journal)) this.staleJournal();
    this.recordFinished(ticket, this.journalDigest(journal));
    SafeFsExecutor.safeUnlinkSync(this.transactionPath, { operation: 'IdentityStore.removeJournal' });
  }

  private fenceBaseline(): number {
    return readIdentityFence(this.stateDir).generation;
  }

  private revocationFenceBaseline(): number | null {
    try { return this.fenceBaseline(); } catch (err) {
      // @silent-fallback-ok — Revocation remains available without generation records.
      if (err instanceof IdentityFenceRefusal && err.code === 'identity-fence-unreadable') return null;
      throw err;
    }
  }

  /** Commit the next generation, durably, before the first trust file is touched. */
  private openFence(base: number, kind: string, machineId: string, id?: string): IdentityFenceTicket {
    const commit = () => commitIdentityFence(this.stateDir, base, { kind, machineId, id });
    try {
      return commit();
    } catch (err) {
      // Only repair under the writer lock after journal recovery, never on a read.
      if (err instanceof IdentityFenceRefusal && err.code === 'identity-fence-pending'
        && !fs.statSync(this.transactionPath, { throwIfNoEntry: false })) {
        const current = readIdentityFence(this.stateDir);
        const owner = fs.statSync(this.ownerPath, { throwIfNoEntry: false }) ? fs.readFileSync(this.ownerPath, 'utf8') : '';
        const digest = owner.split(':')[2];
        if (!current.settled && current.open && current.generation === base && digest && /^(?:-|[a-f0-9]{64})$/.test(digest)
          && owner === this.finishedReceipt(current.open, digest)) {
          if (this.closeFence(current.open)) {
            throw new IdentityFenceRefusal('identity-fence-pending', 'New write refused. The previous committed change still needs completion.');
          }
          return commit();
        }
      }
      if (err instanceof IdentityFenceRefusal && err.code === 'identity-fence-conflict') {
        throw new IdentityStoreRefusal('concurrent-writer', 'Another machine identity change took effect while this one was planned');
      }
      throw err;
    }
  }

  private openRevocationFence(base: number | null, kind: string, machineId: string): IdentityFenceTicket | null {
    if (base === null) return null;
    try { return this.openFence(base, kind, machineId); } catch (err) {
      // @silent-fallback-ok — Revocation remains available when generation storage is damaged.
      if (err instanceof IdentityStoreRefusal) throw err;
      return null;
    }
  }

  /** Immediately before a local write: refuse when a newer change superseded this one. */
  private fenceCheck(ticket: IdentityFenceTicket | null): void {
    if (ticket) assertIdentityFenceCurrent(this.stateDir, ticket);
  }

  private finishedReceipt(ticket: IdentityFenceTicket, digest: string): string {
    return 'finished:' + crypto.createHash('sha256').update(JSON.stringify([ticket, digest])).digest('base64url') + ':' + digest;
  }

  /** Publish proof only after all trust writes, before discarding the journal.
   * A lost receipt still fails closed if settlement also fails. */
  private recordFinished(ticket: IdentityFenceTicket | null, digest = '-'): void {
    if (!ticket) return;
    try { this.writeOwner(this.finishedReceipt(ticket, digest)); } catch {
      // @silent-fallback-ok — Settlement is authoritative. If it also fails closeFence reports the committed write.
    }
  }

  private closeFence(ticket: IdentityFenceTicket | null): WriteResult {
    if (!ticket) return;
    try { settleIdentityFence(this.stateDir, ticket); } catch {
      // @silent-fallback-ok — The write is made. The log and the caller both receive the warning.
      console.warn(settlementWarning);
      return { committed: true, warning: settlementWarning };
    }
  }

  private recoveryFence(journal: IdentityTransactionJournal | IdentityRevocationJournal): IdentityFenceTicket | null {
    const owner = fs.statSync(this.ownerPath, { throwIfNoEntry: false }) ? fs.readFileSync(this.ownerPath, 'utf8') : null;
    if (owner !== null && owner !== this.journalDigest(journal)) this.staleJournal();
    if (journal.kind === 'revocation' && journal.degraded !== undefined) {
      if (!owner || journal.fence !== undefined || !journal.degraded) this.staleJournal();
      const base = journal.degraded.generation;
      const current = this.revocationFenceBaseline();
      if (base !== null && current !== null && current !== base) this.staleJournal();
      return null;
    }
    const state = readIdentityFence(this.stateDir);
    if (journal.fence === undefined) {
      if (owner !== null) this.staleJournal();
      if (state.generation === 0) return this.openFence(0, 'recovery', journal.machineId, journal.id);
      if (!state.settled && state.open?.kind === 'recovery' && state.open.id === journal.id
        && state.open.machineId === journal.machineId) return state.open;
      this.staleJournal();
    }
    if (!journal.fence || state.settled || !state.open || state.generation !== journal.fence.generation
      || state.open.id !== journal.fence.id || state.open.machineId !== journal.machineId
      || state.open.kind !== journal.ledgerRow.path) this.staleJournal();
    return state.open;
  }

  get epochPath(): string {
    return path.join(this.stateDir, 'state', 'identity-epochs.json');
  }

  get ledgerPath(): string {
    return path.join(this.stateDir, '..', 'logs', 'identity-changes.jsonl');
  }

  get unacknowledgedPath(): string {
    return path.join(this.stateDir, 'state', 'identity-unacked-rotations.json');
  }

  get transactionPath(): string {
    return path.join(this.stateDir, 'state', 'identity-transaction.json');
  }

  identityPath(machineId: string, scope: 'local' | 'remote'): string {
    assertValidMachineId(machineId);
    return scope === 'local'
      ? path.join(this.stateDir, 'machine', 'identity.json')
      : path.join(this.stateDir, 'machines', machineId, 'identity.json');
  }

  loadIdentity(machineId: string, scope: 'local' | 'remote'): MachineIdentity | null {
    const file = this.identityPath(machineId, scope);
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as MachineIdentity;
    } catch { // @silent-fallback-ok: unreadable identity fails closed as absent; no trust projection or mutation is authorized
      return null;
    }
  }

  /** Current promoted identity projection; no historical ledger inference. */
  projection(machineId: string): IdentityProjection | null {
    assertValidMachineId(machineId);
    const identity = this.loadIdentity(machineId, 'remote') ?? this.loadIdentity(machineId, 'local');
    if (!identity) return null;
    let registryStatus: IdentityProjection['registryStatus'] = 'unreadable';
    try {
      const registry = this.readRegistry();
      const entry = registry?.machines?.[machineId];
      registryStatus = !entry ? 'missing' : entry.revokedAt || entry.status === 'revoked' ? 'revoked' : entry.status;
    } catch {
      registryStatus = 'unreadable';
    }
    return {
      machineId,
      keyEpoch: epochOf(identity.keyEpoch),
      signingFingerprint: fingerprint(identity.signingPublicKey)!,
      recoveryEpoch: epochOf(identity.recoveryEpoch),
      recoveryFingerprint: fingerprint(identity.recoveryPublicKey),
      recoveryAnchorProvenance: identity.recoveryAnchorProvenance,
      registryStatus,
    };
  }

  listProjections(): IdentityProjection[] {
    const ids = new Set<string>();
    try {
      const registry = JSON.parse(fs.readFileSync(path.join(this.stateDir, 'machines', 'registry.json'), 'utf8')) as MachineRegistry;
      for (const id of Object.keys(registry?.machines ?? {})) if (MACHINE_ID_PATTERN.test(id)) ids.add(id);
    } catch { /* projection rows below remain fail-closed/unreadable */ }
    try {
      const local = JSON.parse(fs.readFileSync(path.join(this.stateDir, 'machine', 'identity.json'), 'utf8')) as MachineIdentity;
      if (MACHINE_ID_PATTERN.test(local.machineId)) ids.add(local.machineId);
    } catch { /* no local identity */ }
    return [...ids].flatMap((id) => {
      const row = this.projection(id);
      return row ? [row] : [];
    });
  }

  loadEpochs(): IdentityEpochFile {
    if (!fs.existsSync(this.epochPath)) return { version: 1, machines: {} };
    try {
      const parsed = JSON.parse(fs.readFileSync(this.epochPath, 'utf8')) as IdentityEpochFile;
      if (parsed?.version === 1 && parsed.machines && typeof parsed.machines === 'object') return parsed;
    } catch {
      // A corrupt authority file cannot be treated as epoch zero.
    }
    throw new IdentityStoreRefusal('epoch-store-corrupt', 'Identity epoch/tombstone store is unreadable');
  }

  getEpoch(machineId: string): IdentityEpochEntry {
    assertValidMachineId(machineId);
    const stored = this.loadEpochs().machines[machineId];
    return stored ?? { keyEpoch: 0, recoveryEpoch: 0, signingTombstones: [], recoveryTombstones: [] };
  }

  /** Historical reads never manufacture a key's validity from identity.createdAt. */
  signingKeyHistory(machineId: string): IdentitySigningKeyEpoch[] {
    const epoch = this.getEpoch(machineId);
    const identity = this.loadIdentity(machineId, 'remote') ?? this.loadIdentity(machineId, 'local');
    return this.retainSigningKey(epoch, identity?.machineId === machineId ? identity.signingPublicKey : undefined,
      identity?.keyEpoch ?? epoch.keyEpoch);
  }

  /** Preserve a legacy install's last verification key before identity removal.
   * Failure aborts local file removal, never reverses an existing revocation. */
  retainCurrentSigningKeyHistory(machineId: string): WriteResult {
    return this.withWriter(() => this.retainCurrentSigningKeyHistoryLocked(machineId));
  }

  private retainCurrentSigningKeyHistoryLocked(machineId: string): WriteResult {
    const fenceBase = this.fenceBaseline();
    const epochs = this.loadEpochs();
    const current = epochs.machines[machineId] ?? this.getEpoch(machineId);
    const signingKeys = this.signingKeyHistory(machineId);
    if (signingKeys.length === 0) throw new IdentityStoreRefusal('signing-history-unavailable', 'Cannot remove identity without retaining its public verification key');
    const next = { ...current, keyEpoch: Math.max(current.keyEpoch, ...signingKeys.map(key => key.epoch)), signingKeys };
    epochs.machines[machineId] = next;
    const ticket = this.openFence(fenceBase, 'retain-history', machineId);
    this.writeOwner(crypto.randomUUID());
    this.fenceCheck(ticket);
    atomicWrite(this.epochPath, JSON.stringify(epochs, null, 2));
    this.recordFinished(ticket);
    return this.closeFence(ticket);
  }

  private retainSigningKey(entry: IdentityEpochEntry, publicKey?: string, keyEpoch = entry.keyEpoch): IdentitySigningKeyEpoch[] {
    const history = (entry.signingKeys ?? []).map(key => ({ ...key }));
    if (publicKey && !history.some(key => key.epoch === keyEpoch && key.publicKey === publicKey)) {
      history.push({ epoch: keyEpoch, fingerprint: fingerprint(publicKey)!, publicKey,
        validFrom: null, validUntil: entry.revokedAt ?? null, revokedAt: entry.revokedAt ?? null });
    }
    return history;
  }

  private revokeSigningHistory(entry: IdentityEpochEntry, identity: MachineIdentity | null, at: string): IdentitySigningKeyEpoch[] {
    return this.retainSigningKey(entry, identity?.signingPublicKey, identity?.keyEpoch ?? entry.keyEpoch)
      .map(key => ({ ...key, validUntil: key.validUntil ?? at, revokedAt: key.revokedAt ?? at }));
  }

  apply(mutation: IdentityMutation): IdentityResult {
    return this.withWriter(() => this.applyInside(mutation, false, this.fenceBaseline()));
  }

  /** Run the exact live invariant checks without committing any authority
   * surface. Used by dry-run verdicts so rollout evidence cannot certify a
   * mutation that live mode would later refuse. */
  validate(mutation: IdentityMutation): MachineIdentity {
    if (fs.statSync(this.transactionPath, { throwIfNoEntry: false })) this.withWriter(() => undefined);
    return this.applyInside(mutation, true);
  }

  private applyInside(mutation: IdentityMutation, validateOnly = false, fenceBase?: number): IdentityResult {
    const next = { ...mutation.identity };
    if (!next.machineId || !next.signingPublicKey || !next.encryptionPublicKey) {
      throw new IdentityStoreRefusal('malformed-identity', 'Machine identity is missing required public-key fields');
    }
    assertValidMachineId(next.machineId);
    if (mutation.privateKeyReplacements?.length) {
      if (mutation.scope !== 'local') {
        throw new IdentityStoreRefusal('remote-private-key-replacement', 'Private-key replacement is local-only');
      }
      this.validatePrivateKeyReplacements(mutation.privateKeyReplacements);
    }

    // Pair/bootstrap are the enrollment authorities. Every later remote trust
    // mutation requires a readable, explicitly-active registry row; a missing
    // or corrupt registry can never be interpreted as permission.
    if (mutation.scope === 'remote' && mutation.path !== 'pair' && mutation.path !== 'bootstrap') {
      this.assertActive(next.machineId);
    }

    const loadedAtPath = this.loadIdentity(next.machineId, mutation.scope);
    // A forced local re-identity writes the same local path under a NEW
    // machineId. That is genesis for the new principal, not a key rotation of
    // the old principal; epochs remain keyed by machineId and never bleed.
    const current = loadedAtPath?.machineId === next.machineId ? loadedAtPath : null;
    const epochs = this.loadEpochs();
    const priorEpoch = epochs.machines[next.machineId] ?? {
      keyEpoch: epochOf(current?.keyEpoch),
      recoveryEpoch: epochOf(current?.recoveryEpoch),
      signingTombstones: [],
      recoveryTombstones: [],
    };
    const registryEntry = this.registryEntry(next.machineId);
    const revoked = Boolean(registryEntry?.revokedAt || registryEntry?.status === 'revoked' || priorEpoch.revokedAt);
    const freshRevocationRepair = revoked
      && mutation.actor === 'pairing-trust'
      && mutation.path === 'pair'
      && mutation.clearRevocation === true;
    const freshLocalPairingReplacement = mutation.scope === 'local'
      && mutation.actor === 'pairing-trust'
      && mutation.path === 'pair'
      && mutation.freshPairingReplacement === true;
    if (revoked && !(mutation.actor === 'pairing-trust' && mutation.clearRevocation === true)) {
      throw new IdentityStoreRefusal('sticky-revocation', 'Revoked machine identity requires a fresh operator pairing');
    }

    const currentKeyEpoch = Math.max(priorEpoch.keyEpoch, epochOf(current?.keyEpoch));
    const currentRecoveryEpoch = Math.max(priorEpoch.recoveryEpoch, epochOf(current?.recoveryEpoch));
    const nextKeyEpoch = epochOf(next.keyEpoch);
    const nextRecoveryEpoch = epochOf(next.recoveryEpoch);
    const signingChanged = Boolean(current && current.signingPublicKey !== next.signingPublicKey);
    const encryptionChanged = Boolean(current && current.encryptionPublicKey !== next.encryptionPublicKey);
    const recoveryChanged = Boolean(current && current.recoveryPublicKey !== next.recoveryPublicKey);
    const firstRecovery = !current?.recoveryPublicKey && Boolean(next.recoveryPublicKey);

    const localRecovery = !current
      && mutation.scope === 'local'
      && mutation.actor === 'self-bootstrap'
      && mutation.path === 'signing-rotation'
      && Boolean(epochs.machines[next.machineId]);

    if (!current) {
      if (localRecovery) {
        if (nextKeyEpoch !== priorEpoch.keyEpoch + 1) {
          throw new IdentityStoreRefusal('key-epoch-not-next', 'Recovered local signing key requires keyEpoch == stored + 1');
        }
        if (next.recoveryPublicKey !== undefined && nextRecoveryEpoch !== priorEpoch.recoveryEpoch) {
          throw new IdentityStoreRefusal('recovery-epoch-without-rotation', 'Local signing recovery cannot change recoveryEpoch');
        }
      } else if (nextKeyEpoch !== 0) {
        throw new IdentityStoreRefusal('genesis-key-epoch', 'A new machine identity must begin at keyEpoch 0');
      }
      if (!localRecovery && next.recoveryPublicKey) {
        if (nextRecoveryEpoch !== 1) {
          throw new IdentityStoreRefusal('genesis-recovery-epoch', 'First recovery-key establishment must use recoveryEpoch 1');
        }
        if (mutation.actor !== 'pairing-trust' && mutation.actor !== 'self-bootstrap') {
          throw new IdentityStoreRefusal('recovery-first-establishment-auth', 'First recovery-key establishment requires pairing authority');
        }
      } else if (!localRecovery && nextRecoveryEpoch !== 0) {
        throw new IdentityStoreRefusal('recovery-key-missing', 'recoveryEpoch cannot advance without a recovery public key');
      }
    } else {
      if (mutation.path !== 'pair') {
        const baseMetadataChanged = current.name !== next.name
          || current.platform !== next.platform
          || current.createdAt !== next.createdAt
          || !sameCapabilities(current.capabilities, next.capabilities);
        if (baseMetadataChanged) {
          throw new IdentityStoreRefusal('identity-metadata-mutation', 'Trust mutation cannot replace machine identity metadata');
        }
      }
      if (encryptionChanged && !signingChanged) {
        throw new IdentityStoreRefusal('encryption-key-without-signing-rotation', 'Encryption key can change only with a signing-key rotation');
      }
      if (mutation.path === 'signing-rotation') {
        if (!signingChanged) throw new IdentityStoreRefusal('signing-key-unchanged', 'Signing-rotation path requires a replacement signing key');
        if (current.recoveryPublicKey !== next.recoveryPublicKey
          || epochOf(current.recoveryEpoch) !== epochOf(next.recoveryEpoch)
          || current.recoveryAnchorProvenance !== next.recoveryAnchorProvenance) {
          throw new IdentityStoreRefusal('signing-rotation-trust-field-mutation', 'Signing rotation cannot alter recovery trust fields');
        }
      }
      if (signingChanged && recoveryChanged && !freshRevocationRepair && !freshLocalPairingReplacement) {
        throw new IdentityStoreRefusal('coupled-key-rotation', 'Signing and recovery keys must rotate in separate mutations');
      }
      if (signingChanged) {
        if (nextKeyEpoch !== currentKeyEpoch + 1) {
          throw new IdentityStoreRefusal('key-epoch-not-next', 'Signing-key rotation requires keyEpoch == stored + 1');
        }
      } else if (nextKeyEpoch !== currentKeyEpoch) {
        throw new IdentityStoreRefusal('key-epoch-without-rotation', 'keyEpoch changed without a signing-key change');
      }

      if (firstRecovery) {
        if (mutation.path !== 'recovery-establishment'
          && !(mutation.path === 'pair' && mutation.actor === 'pairing-trust')) {
          throw new IdentityStoreRefusal('recovery-establishment-path', 'First recovery root requires the recovery-establishment path');
        }
        if (nextRecoveryEpoch !== currentRecoveryEpoch + 1) {
          throw new IdentityStoreRefusal('recovery-epoch-not-next', 'First recovery-key establishment requires recoveryEpoch == stored + 1');
        }
        if (mutation.actor !== 'pairing-trust') {
          throw new IdentityStoreRefusal('recovery-first-establishment-auth', 'First recovery-key establishment requires pairing authority');
        }
      } else if (recoveryChanged) {
        if (!freshRevocationRepair && !freshLocalPairingReplacement
          && (mutation.path !== 'recovery-rotation' || mutation.actor !== 'operator')) {
          throw new IdentityStoreRefusal('recovery-rotation-auth', 'Recovery-key replacement is a separate operator-only mutation');
        }
        if (!next.recoveryPublicKey || nextRecoveryEpoch !== currentRecoveryEpoch + 1) {
          throw new IdentityStoreRefusal('recovery-epoch-not-next', 'Recovery-key rotation requires recoveryEpoch == stored + 1');
        }
      } else if (nextRecoveryEpoch !== currentRecoveryEpoch) {
        throw new IdentityStoreRefusal('recovery-epoch-without-rotation', 'recoveryEpoch changed without a recovery-key change');
      }

      if ((mutation.path === 'recovery-establishment' || mutation.path === 'recovery-rotation')
        && (signingChanged || encryptionChanged || nextKeyEpoch !== currentKeyEpoch)) {
        throw new IdentityStoreRefusal('recovery-path-signing-mutation', 'Recovery-key mutation cannot alter signing or encryption trust fields');
      }
      if (!freshRevocationRepair && mutation.path !== 'recovery-establishment' && mutation.path !== 'recovery-rotation'
        && current.recoveryAnchorProvenance !== next.recoveryAnchorProvenance) {
        throw new IdentityStoreRefusal('recovery-provenance-mutation', 'Recovery provenance can change only with an authorized recovery mutation');
      }
    }

    const oldSigningFp = fingerprint(current?.signingPublicKey ?? mutation.previousSigningPublicKey);
    const newSigningFp = fingerprint(next.signingPublicKey)!;
    const oldRecoveryFp = fingerprint(current?.recoveryPublicKey);
    const newRecoveryFp = fingerprint(next.recoveryPublicKey);
    if (priorEpoch.signingTombstones.some((t) => t.fingerprint === newSigningFp)) {
      throw new IdentityStoreRefusal('signing-key-tombstoned', 'Announced signing key was previously superseded');
    }
    if (newRecoveryFp && priorEpoch.recoveryTombstones.some((t) => t.fingerprint === newRecoveryFp)) {
      throw new IdentityStoreRefusal('recovery-key-tombstoned', 'Announced recovery key was previously superseded');
    }

    const acceptedAt = new Date(this.now()).toISOString();
    const signingKeys = this.retainSigningKey(priorEpoch, current?.signingPublicKey ?? mutation.previousSigningPublicKey, currentKeyEpoch);
    if (signingChanged || localRecovery) for (const key of signingKeys) key.validUntil ??= acceptedAt;
    if (!signingKeys.some(key => key.epoch === nextKeyEpoch && key.publicKey === next.signingPublicKey)) {
      signingKeys.push({ epoch: nextKeyEpoch, fingerprint: newSigningFp, publicKey: next.signingPublicKey,
        validFrom: acceptedAt, validUntil: null, revokedAt: null });
    }
    const epochEntry: IdentityEpochEntry = {
      ...priorEpoch,
      keyEpoch: nextKeyEpoch,
      recoveryEpoch: nextRecoveryEpoch,
      signingTombstones: [...priorEpoch.signingTombstones],
      recoveryTombstones: [...priorEpoch.recoveryTombstones],
      signingKeys,
      ...(revoked && mutation.clearRevocation ? { revokedAt: undefined } : {}),
      ...(mutation.scope !== 'remote' || mutation.path !== 'pair' || mutation.actor !== 'pairing-trust' ? {}
        : mutation.learnedFrom ? { learnedFrom: mutation.learnedFrom, trustedAt: undefined }
          : { trustedAt: acceptedAt, learnedFrom: undefined, heldFor: undefined }),
    };
    if ((signingChanged || localRecovery) && oldSigningFp && !epochEntry.signingTombstones.some((row) => row.fingerprint === oldSigningFp)) {
      epochEntry.signingTombstones.push({ epoch: currentKeyEpoch, fingerprint: oldSigningFp });
    }
    if (recoveryChanged && oldRecoveryFp && !epochEntry.recoveryTombstones.some((row) => row.fingerprint === oldRecoveryFp)) {
      epochEntry.recoveryTombstones.push({ epoch: currentRecoveryEpoch, fingerprint: oldRecoveryFp });
    }

    next.keyEpoch = nextKeyEpoch;
    next.recoveryEpoch = nextRecoveryEpoch;
    if (validateOnly) {
      if (signingChanged || localRecovery) this.loadUnacknowledged();
      return next;
    }
    const nextEpochFile: IdentityEpochFile = {
      version: 1,
      machines: { ...epochs.machines },
    };
    // A pairing answers for one machine alone. What waits now is written down before it changes the chain.
    if (epochEntry.trustedAt === acceptedAt && fs.existsSync(path.join(this.stateDir, 'machines', 'registry.json'))) {
      this.keepHolds(this.readRegistry(), nextEpochFile);
    }
    nextEpochFile.machines[next.machineId] = epochEntry;

    let nextUnacknowledged: UnacknowledgedRotationFile | undefined;
    if (signingChanged || localRecovery) {
      const unacknowledged = this.loadUnacknowledged();
      unacknowledged.rotations[next.machineId] = {
        machineId: next.machineId,
        keyEpoch: nextKeyEpoch,
        signingFingerprint: newSigningFp,
        acceptedAt,
        acceptedBy: mutation.acceptedBy,
        path: mutation.path,
      };
      nextUnacknowledged = unacknowledged;
    }
    const transactionId = crypto.randomUUID();
    const ledgerRow: IdentityChangeRow = {
      transactionId,
      at: acceptedAt,
      machineId: next.machineId,
      path: mutation.path,
      actor: mutation.actor,
      oldSigningFingerprint: oldSigningFp,
      newSigningFingerprint: newSigningFp,
      oldRecoveryFingerprint: oldRecoveryFp,
      newRecoveryFingerprint: newRecoveryFp,
      keyEpoch: nextKeyEpoch,
      recoveryEpoch: nextRecoveryEpoch,
      acceptedBy: mutation.acceptedBy,
      corroboration: mutation.corroboration,
    };
    let registryAfterIdentity: MachineRegistry | undefined;
    if (revoked && mutation.clearRevocation) {
      const registryPath = path.join(this.stateDir, 'machines', 'registry.json');
      try {
        registryAfterIdentity = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as MachineRegistry;
      } catch {
        throw new IdentityStoreRefusal('registry-unreadable', 'Cannot clear revocation in an unreadable registry');
      }
      const entry = registryAfterIdentity.machines?.[next.machineId];
      if (!entry) throw new IdentityStoreRefusal('registry-machine-missing', 'Cannot clear revocation for a missing machine');
      entry.status = 'active';
      delete entry.revokedAt;
      delete entry.revokedBy;
      delete entry.revokeReason;
      delete entry.removedAs;
    }
    const journal: IdentityTransactionJournal = {
      version: 1,
      kind: 'identity',
      id: transactionId,
      machineId: next.machineId,
      scope: mutation.scope,
      identity: next,
      epochs: nextEpochFile,
      unacknowledged: nextUnacknowledged,
      ledgerRow,
      privateKeyReplacements: mutation.privateKeyReplacements,
      registryAfterIdentity,
    };
    const ticket = this.openFence(fenceBase ?? this.fenceBaseline(), mutation.path, next.machineId);
    journal.fence = { generation: ticket.generation, id: ticket.id };
    this.publishJournal(journal);
    this.faultInjector?.('after-journal');
    this.completeTransaction(journal, true, ticket);
    const warning = this.closeFence(ticket);
    // Keep transient status out of serialized identities and subsequent mutations.
    return warning ? Object.defineProperties(next, {
      committed: { value: true }, warning: { value: warning.warning },
    }) : next;
  }

  markRevoked(machineId: string, at = new Date(this.now()).toISOString()): WriteResult {
    return this.withWriter(() => this.markRevokedLocked(machineId, at));
  }

  private markRevokedLocked(machineId: string, at: string): WriteResult {
    assertValidMachineId(machineId);
    const fenceBase = this.revocationFenceBaseline();
    const epochs = this.loadEpochs();
    const current = epochs.machines[machineId] ?? this.getEpoch(machineId);
    const identity = this.loadIdentity(machineId, 'remote') ?? this.loadIdentity(machineId, 'local');
    const signing = fingerprint(identity?.signingPublicKey);
    const recovery = fingerprint(identity?.recoveryPublicKey);
    const next: IdentityEpochEntry = {
      ...current,
      signingTombstones: [...current.signingTombstones],
      recoveryTombstones: [...current.recoveryTombstones],
      revokedAt: at,
      signingKeys: this.revokeSigningHistory(current, identity, at),
    };
    if (signing && !next.signingTombstones.some((row) => row.fingerprint === signing)) next.signingTombstones.push({ epoch: current.keyEpoch, fingerprint: signing });
    if (recovery && !next.recoveryTombstones.some((row) => row.fingerprint === recovery)) next.recoveryTombstones.push({ epoch: current.recoveryEpoch, fingerprint: recovery });
    epochs.machines[machineId] = next;
    const ticket = this.openRevocationFence(fenceBase, 'mark-revoked', machineId);
    this.writeOwner(crypto.randomUUID());
    this.fenceCheck(ticket);
    atomicWrite(this.epochPath, JSON.stringify(epochs, null, 2));
    this.recordFinished(ticket);
    return this.closeFence(ticket);
  }

  /** Revoke in security-first order. The independent epoch tombstone is
   * committed before the human-facing registry row, so a crash between writes
   * can only fail closed (the principal is already untrusted). */
  revoke(machineId: string, revokedBy: string, reason: string, as: 'removal' | 'replacement' = 'removal'): WriteResult {
    return this.revokeTransaction(machineId, revokedBy, reason, false, as);
  }

  /** Same native transaction, with journal-first durable recovery. This adds no
   * permission: callers must still supply the existing owner administration. */
  revokeDurably(machineId: string, revokedBy: string, reason: string): WriteResult {
    return this.revokeTransaction(machineId, revokedBy, reason, true, 'removal');
  }

  private revokeTransaction(machineId: string, revokedBy: string, reason: string, durable: boolean, as: 'removal' | 'replacement', shown?: WaitingQuestion): WriteResult {
    assertValidMachineId(machineId);
    return this.withWriter(() => {
      if (shown) this.assertStillAsked(shown, this.loadEpochs());
      // Read before the registry and epochs this revocation is computed from.
      const fenceBase = this.revocationFenceBaseline();
      const registryPath = path.join(this.stateDir, 'machines', 'registry.json');
      let registry: MachineRegistry;
      try { registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as MachineRegistry; }
      catch { throw new IdentityStoreRefusal('registry-unreadable', 'Machine registry is unreadable'); }
      const entry = registry.machines?.[machineId];
      if (!entry) throw new IdentityStoreRefusal('machine-not-found', `Machine not found: ${machineId}`);
      if (entry.status === 'revoked') throw new IdentityStoreRefusal('already-revoked', 'Machine is already revoked');
      // A half-revoked row (revokedAt stamped, status still 'active' — a hand edit
      // or partial merge) used to be refused here as already revoked, so nothing
      // could ever rewrite it (instar#2122 step 6). Complete the revocation instead,
      // keeping the original revocation time.
      const at = entry.revokedAt ?? new Date(this.now()).toISOString();
      const epochs = this.loadEpochs();
      const prior = epochs.machines[machineId] ?? this.getEpoch(machineId);
      const identity = this.loadIdentity(machineId, 'remote') ?? this.loadIdentity(machineId, 'local');
      const signing = fingerprint(identity?.signingPublicKey) ?? 'unknown';
      const recovery = fingerprint(identity?.recoveryPublicKey);
      const revokedEpoch: IdentityEpochEntry = {
        ...prior,
        heldFor: undefined,
        signingTombstones: [...prior.signingTombstones],
        recoveryTombstones: [...prior.recoveryTombstones],
        revokedAt: at,
        signingKeys: this.revokeSigningHistory(prior, identity, at),
      };
      if (signing !== 'unknown' && !revokedEpoch.signingTombstones.some((row) => row.fingerprint === signing)) {
        revokedEpoch.signingTombstones.push({ epoch: prior.keyEpoch, fingerprint: signing });
      }
      if (recovery && !revokedEpoch.recoveryTombstones.some((row) => row.fingerprint === recovery)) {
        revokedEpoch.recoveryTombstones.push({ epoch: prior.recoveryEpoch, fingerprint: recovery });
      }
      this.keepHolds(registry, epochs); // an earlier hold that runs through this machine stays, also when it is only swapped
      epochs.machines[machineId] = revokedEpoch;
      entry.status = 'revoked';
      entry.role = 'standby';
      entry.revokedAt = at;
      entry.revokedBy = revokedBy;
      entry.revokeReason = reason;
      entry.removedAs = as;
      delete entry.heldFor;
      this.keepHolds(registry, epochs);

      const transactionId = crypto.randomUUID();
      const ledgerRow: IdentityChangeRow = {
        transactionId,
        at,
        machineId,
        path: 'revocation',
        actor: 'operator',
        oldSigningFingerprint: signing,
        newSigningFingerprint: signing,
        oldRecoveryFingerprint: recovery,
        newRecoveryFingerprint: recovery,
        keyEpoch: prior.keyEpoch,
        recoveryEpoch: prior.recoveryEpoch,
        acceptedBy: revokedBy,
        corroboration: [reason],
      };
      const journal: IdentityRevocationJournal = {
        version: 1,
        kind: 'revocation',
        ...(durable ? {durable: true as const} : {}),
        id: transactionId,
        machineId,
        epochs,
        registry,
        ledgerRow,
      };
      const ticket = this.openRevocationFence(fenceBase, 'revocation', machineId);
      if (ticket) journal.fence = { generation: ticket.generation, id: ticket.id };
      else journal.degraded = { generation: this.revocationFenceBaseline() };
      this.publishJournal(journal);
      if (journal.durable) this.syncRevocationFile(this.transactionPath, JSON.stringify(journal, null, 2));
      this.faultInjector?.('after-journal');
      this.completeRevocation(journal, true, ticket);
      return this.closeFence(ticket);
    });
  }

  /** Hold what rests on a removed machine: in the registry for every reader, and in the epochs so that it lasts. */
  private keepHolds(registry: MachineRegistry, epochs: IdentityEpochFile): void {
    for (const [id, removal] of applyHolds(registry, this.trustHere(registry, epochs.machines))) {
      epochs.machines[id] = { ...(epochs.machines[id] ?? this.getEpoch(id)), heldFor: removal };
    }
  }

  /**
   * The machines the owner has not answered for: those that wait (`held`), and those that stayed active after an
   * earlier removal. Each with the removal it goes back to and its own key now: an answer counts for exactly these.
   */
  unansweredMachines(registry = this.readRegistry(), trust: Record<string, MachineTrust | undefined> = this.loadEpochs().machines): Array<WaitingQuestion & { held: boolean }> {
    const here = this.trustHere(registry, trust);
    const self = this.loadIdentity('self', 'local')?.machineId;
    const keyOf = (machineId: string) => {
      const identity = this.loadIdentity(machineId, 'remote');
      return identity?.machineId === machineId && typeof identity.signingPublicKey === 'string' ? fingerprint(identity.signingPublicKey) ?? null : null;
    };
    const rows = (found: Map<string, Removal>, held: boolean) => [...found].filter(([machineId]) => machineId !== self)
      .map(([machineId, removed]) => ({ machineId, removed, held, signingKey: keyOf(machineId) }));
    return [...rows(heldMachines(registry, here), true), ...rows(unclearMachines(registry, here), false)];
  }

  /** Under the writer: is this still the question the owner was shown? */
  private assertStillAsked(shown: WaitingQuestion, epochs: IdentityEpochFile): void {
    const asked = this.unansweredMachines(this.readRegistry(), epochs.machines).some((row) => row.machineId === shown.machineId
      && row.signingKey !== null && row.signingKey === shown.signingKey && row.removed.machineId === shown.removed.machineId && row.removed.revokedAt === shown.removed.revokedAt);
    if (!asked) throw new IdentityStoreRefusal('answer-outdated', 'That machine is not waiting for this answer any more');
  }

  /** The owner's answer "keep it". Those that wait behind it go on waiting: they are written down first. */
  keepMachine(shown: WaitingQuestion): void {
    assertValidMachineId(shown.machineId);
    this.withWriter(() => {
      const fenceBase = this.fenceBaseline();
      const epochs = this.loadEpochs();
      this.assertStillAsked(shown, epochs);
      this.keepHolds(this.readRegistry(), epochs);
      epochs.machines[shown.machineId] = { ...(epochs.machines[shown.machineId] ?? this.getEpoch(shown.machineId)), trustedAt: new Date(this.now()).toISOString(), heldFor: undefined };
      const ticket = this.openFence(fenceBase, 'keep', shown.machineId);
      this.writeOwner(crypto.randomUUID());
      this.fenceCheck(ticket);
      atomicWrite(this.epochPath, JSON.stringify(epochs, null, 2));
      this.recordFinished(ticket);
      this.closeFence(ticket);
    });
  }

  /** The owner's answer "remove it", checked and carried out in one step. */
  removeWaiting(shown: WaitingQuestion, revokedBy: string, reason: string): WriteResult {
    return this.revokeTransaction(shown.machineId, revokedBy, reason, false, 'removal', shown);
  }

  /** The registry as every caller must see it: a machine that waits for the owner is not active. */
  readRegistry(): MachineRegistry {
    return this.withHolds(JSON.parse(fs.readFileSync(path.join(this.stateDir, 'machines', 'registry.json'), 'utf8')) as MachineRegistry);
  }

  withHolds(registry: MachineRegistry): MachineRegistry {
    if (!registry?.machines) return registry;
    let trust: Record<string, MachineTrust | undefined>;
    try {
      trust = this.loadEpochs().machines;
    } catch {
      // @silent-fallback-ok: the store reports the damage itself. What waits goes on waiting, and nothing counts as paired here.
      trust = Object.fromEntries(Object.entries(registry.machines).map(([id, entry]) => [id, { heldFor: entry.heldFor }]));
    }
    applyHolds(registry, this.trustHere(registry, trust));
    return registry;
  }

  /** This machine never waits for an answer about itself, whatever a merged list says about where it came from. */
  private trustHere(registry: MachineRegistry, trust: Record<string, MachineTrust | undefined>): Record<string, MachineTrust | undefined> {
    if (heldMachines(registry, trust).size === 0) return trust;
    const self = this.loadIdentity('self', 'local')?.machineId;
    return self ? { ...trust, [self]: { trustedAt: 'self' } } : trust;
  }

  /** Exact historical revocation lookup without a recent-row window or a
   * whole-ledger allocation. Unrelated audit growth cannot erase this fact. */
  findRevocationEvidence(machineId:string,keyEpoch:number,fingerprint:string):IdentityChangeRow|null {
    if(!machineId||!Number.isSafeInteger(keyEpoch)||keyEpoch<0||!/^[a-f0-9]{32}$/.test(fingerprint))throw new Error('identity-revocation-lookup-invalid');
    let fd:number;try{fd=fs.openSync(this.ledgerPath,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}
    try{
      const original=fs.fstatSync(fd);if(!original.isFile()||original.nlink!==1)throw new Error('identity-revocation-ledger-invalid');
      const chunk=Buffer.alloc(64*1024),maxRow=256*1024;let position=original.size,tail=Buffer.alloc(0),dropping=false,found:IdentityChangeRow|null=null;
      const match=(prefix:Buffer):IdentityChangeRow|null=>{
        if(dropping||prefix.length+tail.length>maxRow)return null;const bytes=Buffer.concat([prefix,tail]);if(!bytes.length)return null;
        let value:IdentityChangeRow;try{value=JSON.parse(bytes.toString('utf8')) as IdentityChangeRow;}catch{/* @silent-fallback-ok: malformed audit bytes cannot supply affirmative historical Native evidence */return null;}
        return value&&value.machineId===machineId&&value.keyEpoch===keyEpoch&&value.path==='revocation'&&value.actor==='operator'&&value.newSigningFingerprint===fingerprint&&typeof value.at==='string'&&Number.isFinite(Date.parse(value.at))&&Number.isSafeInteger(value.recoveryEpoch)&&value.recoveryEpoch>=0&&typeof value.transactionId==='string'&&value.transactionId.length>0?value:null;
      };
      while(position>0&&!found){const length=Math.min(chunk.length,position),start=position-length;if(fs.readSync(fd,chunk,0,length,start)!==length)throw new Error('identity-revocation-ledger-changed');let end=length;
        for(let at=length-1;at>=0;at--)if(chunk[at]===10){found=match(chunk.subarray(at+1,end));tail=Buffer.alloc(0);dropping=false;end=at;if(found)break;}
        if(!found){const prefix=chunk.subarray(0,end);if(dropping||prefix.length+tail.length>maxRow){tail=Buffer.alloc(0);dropping=true;}else tail=Buffer.concat([prefix,tail]);}position=start;
      }
      if(!found&&!dropping)found=match(Buffer.alloc(0));const current=fs.fstatSync(fd),named=fs.lstatSync(this.ledgerPath);if(!current.isFile()||current.nlink!==1||current.size<original.size||named.isSymbolicLink()||named.ino!==current.ino||named.dev!==current.dev)throw new Error('identity-revocation-ledger-changed');return found;
    }finally{fs.closeSync(fd);}
  }

  readChanges(limit = 200): IdentityChangeRow[] {
    if (!fs.existsSync(this.ledgerPath)) return [];
    return fs.readFileSync(this.ledgerPath, 'utf8').split('\n').filter(Boolean).slice(-Math.max(1, limit)).flatMap((line) => {
      try { return [JSON.parse(line) as IdentityChangeRow]; } catch { return []; /* @silent-fallback-ok: a malformed audit row supplies no affirmative acknowledgement evidence */ }
    });
  }

  listUnacknowledged(): UnacknowledgedRotation[] {
    return Object.values(this.loadUnacknowledged().rotations)
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
  }

  hasUnacknowledged(machineId: string): boolean {
    assertValidMachineId(machineId);
    return Boolean(this.loadUnacknowledged().rotations[machineId]);
  }

  acknowledge(machineId: string, keyEpoch: number): boolean {
    return this.withWriter(() => this.acknowledgeLocked(machineId, keyEpoch));
  }

  private acknowledgeLocked(machineId: string, keyEpoch: number): boolean {
    assertValidMachineId(machineId);
    const data = this.loadUnacknowledged();
    const row = data.rotations[machineId];
    if (!row || row.keyEpoch !== keyEpoch) return false;
    delete data.rotations[machineId];
    atomicWrite(this.unacknowledgedPath, JSON.stringify(data, null, 2));
    return true;
  }

  acknowledgementStatus(machineId: string, keyEpoch: number): 'pending' | 'acknowledged' | 'unknown' {
    assertValidMachineId(machineId);
    const pending = this.loadUnacknowledged().rotations[machineId];
    if (pending?.keyEpoch === keyEpoch) return 'pending';
    const accepted = this.readChanges(10_000).some((row) =>
      row.machineId === machineId && row.keyEpoch === keyEpoch && row.path === 'signing-rotation');
    return accepted ? 'acknowledged' : 'unknown';
  }

  private appendLedger(row: IdentityChangeRow): void {
    fs.mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
    if (row.transactionId && fs.existsSync(this.ledgerPath)) {
      const alreadyPresent = fs.readFileSync(this.ledgerPath, 'utf8').split('\n').some((line) => {
        if (!line) return false;
        try { return (JSON.parse(line) as IdentityChangeRow).transactionId === row.transactionId; } catch { return false; /* @silent-fallback-ok: malformed history cannot prove idempotent completion, so the durable row is appended */ }
      });
      if (alreadyPresent) return;
    }
    fs.appendFileSync(this.ledgerPath, `${JSON.stringify(row)}\n`, { mode: 0o600 });
  }

  private completeTransaction(journal: IdentityTransactionJournal, injectFaults: boolean, ticket: IdentityFenceTicket | null): void {
    // Supporting monotonic state becomes durable first; the identity file—the
    // key read by authentication—is the visibility/commit point.
    this.fenceCheck(ticket);
    atomicWrite(this.epochPath, JSON.stringify(journal.epochs, null, 2));
    if (injectFaults) this.faultInjector?.('after-epoch');
    if (journal.unacknowledged) {
      atomicWrite(this.unacknowledgedPath, JSON.stringify(journal.unacknowledged, null, 2));
    }
    if (injectFaults) this.faultInjector?.('after-unacknowledged');
    this.appendLedger(journal.ledgerRow);
    if (injectFaults) this.faultInjector?.('after-ledger');
    let identityCommitted = false;
    try {
      for (const replacement of journal.privateKeyReplacements ?? []) {
        const staged = fs.readFileSync(replacement.stagedPath, 'utf8');
        atomicWrite(replacement.targetPath, staged);
      }
      if (injectFaults) this.faultInjector?.('after-private-keys');
      this.fenceCheck(ticket);
      atomicWrite(this.identityPath(journal.machineId, journal.scope), JSON.stringify(journal.identity, null, 2));
      identityCommitted = true;
      if (injectFaults) this.faultInjector?.('after-identity');
      if (journal.registryAfterIdentity) {
        this.fenceCheck(ticket);
        atomicWrite(path.join(this.stateDir, 'machines', 'registry.json'), JSON.stringify(journal.registryAfterIdentity, null, 2));
      }
      if (injectFaults) this.faultInjector?.('after-registry');
    } catch (err) {
      if (!identityCommitted) {
        for (const replacement of journal.privateKeyReplacements ?? []) {
          if (!replacement.backupPath || !fs.existsSync(replacement.backupPath)) continue;
          atomicWrite(replacement.targetPath, fs.readFileSync(replacement.backupPath, 'utf8'));
        }
      }
      throw err;
    }
    for (const replacement of journal.privateKeyReplacements ?? []) {
      for (const candidate of [replacement.stagedPath, replacement.backupPath].filter(Boolean) as string[]) {
        if (fs.existsSync(candidate)) SafeFsExecutor.safeUnlinkSync(candidate, { operation: 'IdentityStore.privateKeyStageCleanup' });
      }
    }
    this.removeJournal(journal, ticket);
  }

  private syncRevocationDirectory(directory: string): void {
    // Include newly-created ancestor links, rather than only the leaf directory.
    for (let current = fs.realpathSync(directory);; current = path.dirname(current)) {
      const fd = fs.openSync(current, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
      try { if (!fs.fstatSync(fd).isDirectory()) throw new Error('native-revocation-directory-invalid'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      if (path.dirname(current) === current) break;
    }
  }

  private syncRevocationFile(file: string, expected?: string): void {
    const before = fs.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink()) throw new Error('native-revocation-file-invalid');
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    try {
      const opened = fs.fstatSync(fd);
      if (opened.dev !== before.dev || opened.ino !== before.ino) throw new Error('native-revocation-file-replaced');
      fs.fsyncSync(fd);
      if (expected !== undefined && fs.readFileSync(fd, 'utf8') !== expected) throw new Error('native-revocation-readback-invalid');
      const after = fs.lstatSync(file);
      if (after.dev !== opened.dev || after.ino !== opened.ino) throw new Error('native-revocation-file-replaced');
    } finally { fs.closeSync(fd); }
    this.syncRevocationDirectory(path.dirname(file));
  }

  private completeRevocation(journal: IdentityRevocationJournal, injectFaults: boolean, ticket: IdentityFenceTicket | null): void {
    if (journal.durable) this.syncRevocationFile(this.transactionPath, JSON.stringify(journal, null, 2));
    // Epoch tombstone is the security commit point. The journal then guarantees
    // registry visibility and the attributable ledger converge after a crash.
    this.fenceCheck(ticket);
    atomicWrite(this.epochPath, JSON.stringify(journal.epochs, null, 2));
    if (journal.durable) this.syncRevocationFile(this.epochPath, JSON.stringify(journal.epochs, null, 2));
    if (injectFaults) this.faultInjector?.('after-epoch');
    const registryPath = path.join(this.stateDir, 'machines', 'registry.json');
    this.fenceCheck(ticket);
    atomicWrite(registryPath, JSON.stringify(journal.registry, null, 2));
    if (journal.durable) this.syncRevocationFile(registryPath, JSON.stringify(journal.registry, null, 2));
    if (injectFaults) this.faultInjector?.('after-registry');
    this.appendLedger(journal.ledgerRow);
    if (journal.durable) this.syncRevocationFile(this.ledgerPath);
    if (injectFaults) this.faultInjector?.('after-ledger');
    this.removeJournal(journal, ticket);
    if (journal.durable) this.syncRevocationDirectory(path.dirname(this.transactionPath));
    if (journal.degraded) this.writeOwner('completed-' + journal.id);
  }

  private recoverPendingTransaction(): void {
    if (!fs.statSync(this.transactionPath, { throwIfNoEntry: false })) return;
    let raw: IdentityTransactionJournal | IdentityRevocationJournal;
    try {
      raw = JSON.parse(fs.readFileSync(this.transactionPath, 'utf8')) as IdentityTransactionJournal | IdentityRevocationJournal;
      // Exit between the completion receipt and unlink. Only clean up the
      // exact finished journal. Never replay keys or require deleted staging files.
      const owner = fs.statSync(this.ownerPath, { throwIfNoEntry: false }) ? fs.readFileSync(this.ownerPath, 'utf8') : '';
      if (owner.startsWith('finished:')) {
        const state = readIdentityFence(this.stateDir);
        if (state.settled || !state.open || owner !== this.finishedReceipt(state.open, this.journalDigest(raw))) this.staleJournal();
        this.removeJournal(raw, null);
        if (raw.kind === 'revocation' && raw.durable) this.syncRevocationDirectory(path.dirname(this.transactionPath));
        this.closeFence(state.open);
        return;
      }
      if (raw?.kind === 'revocation') {
        const epoch = raw.epochs?.version === 1 ? raw.epochs.machines?.[raw.machineId] : undefined;
        const entry = raw.registry?.machines?.[raw.machineId];
        if (raw.version !== 1 || (raw.durable !== undefined && raw.durable !== true) || !raw.id || !MACHINE_ID_PATTERN.test(raw.machineId) || !epoch?.revokedAt
          || !entry || entry.status !== 'revoked' || !entry.revokedAt
          || raw.ledgerRow.transactionId !== raw.id || raw.ledgerRow.machineId !== raw.machineId
          || raw.ledgerRow.path !== 'revocation' || raw.ledgerRow.actor !== 'operator') {
          throw new Error('malformed-revocation');
        }
        const ticket = this.recoveryFence(raw);
        this.completeRevocation(raw, false, ticket);
        this.closeFence(ticket);
        return;
      }
      const journal = raw;
      if (journal?.version !== 1 || !journal.id || !journal.identity || !journal.epochs || !journal.ledgerRow
        || journal.machineId !== journal.identity.machineId || (journal.scope !== 'local' && journal.scope !== 'remote')) {
        throw new Error('malformed');
      }
      assertValidMachineId(journal.machineId);
      const epoch = journal.epochs.version === 1 ? journal.epochs.machines?.[journal.machineId] : undefined;
      if (!epoch
        || epoch.keyEpoch !== epochOf(journal.identity.keyEpoch)
        || epoch.recoveryEpoch !== epochOf(journal.identity.recoveryEpoch)
        || !Array.isArray(epoch.signingTombstones)
        || !Array.isArray(epoch.recoveryTombstones)
        || journal.ledgerRow.transactionId !== journal.id
        || journal.ledgerRow.machineId !== journal.machineId
        || journal.ledgerRow.keyEpoch !== epoch.keyEpoch
        || journal.ledgerRow.recoveryEpoch !== epoch.recoveryEpoch
        || journal.ledgerRow.newSigningFingerprint !== fingerprint(journal.identity.signingPublicKey)
        || journal.ledgerRow.newRecoveryFingerprint !== fingerprint(journal.identity.recoveryPublicKey)) {
        throw new Error('authority-mismatch');
      }
      if (journal.unacknowledged) {
        const row = journal.unacknowledged.version === 1
          ? journal.unacknowledged.rotations?.[journal.machineId]
          : undefined;
        if (!row || row.keyEpoch !== epoch.keyEpoch || row.signingFingerprint !== journal.ledgerRow.newSigningFingerprint) {
          throw new Error('unacknowledged-mismatch');
        }
      }
      if (journal.registryAfterIdentity) {
        const entry = journal.registryAfterIdentity.machines?.[journal.machineId];
        if (!entry || entry.status !== 'active' || entry.revokedAt) throw new Error('registry-mismatch');
      }
      this.validatePrivateKeyReplacements(journal.privateKeyReplacements ?? []);
      const ticket = this.recoveryFence(journal);
      this.completeTransaction(journal, false, ticket);
      this.closeFence(ticket);
    } catch (err) {
      if (err instanceof IdentityStoreRefusal || err instanceof IdentityFenceRefusal) throw err;
      throw new IdentityStoreRefusal('identity-transaction-corrupt', 'Pending identity transaction journal is unreadable');
    }
  }

  private validatePrivateKeyReplacements(replacements: PrivateKeyReplacement[]): void {
    const machineDir = path.resolve(this.stateDir, 'machine');
    for (const replacement of replacements) {
      for (const candidate of [replacement.targetPath, replacement.stagedPath, replacement.backupPath].filter(Boolean) as string[]) {
        const resolved = path.resolve(candidate);
        if (resolved !== machineDir && !resolved.startsWith(`${machineDir}${path.sep}`)) {
          throw new IdentityStoreRefusal('private-key-path-outside-machine', 'Private-key transaction path escaped the local machine directory');
        }
      }
    }
  }

  private loadUnacknowledged(): UnacknowledgedRotationFile {
    if (!fs.existsSync(this.unacknowledgedPath)) return { version: 1, rotations: {} };
    try {
      const parsed = JSON.parse(fs.readFileSync(this.unacknowledgedPath, 'utf8')) as UnacknowledgedRotationFile;
      if (parsed?.version === 1 && parsed.rotations && typeof parsed.rotations === 'object') return parsed;
    } catch {
      // A corrupt must-ack index must fail closed: further automatic rotations
      // stay suspended until the operator repairs/acknowledges the index.
    }
    throw new IdentityStoreRefusal('unacknowledged-store-corrupt', 'Unacknowledged rotation index is unreadable');
  }

  private registryEntry(machineId: string): MachineRegistry['machines'][string] | undefined {
    try {
      return this.readRegistry().machines?.[machineId];
    } catch {
      return undefined;
    }
  }

  /** Fail closed unless the registry is readable and names an active principal. */
  assertActive(machineId: string): MachineRegistry['machines'][string] {
    assertValidMachineId(machineId);
    let registry: MachineRegistry;
    try {
      registry = this.readRegistry();
    } catch {
      throw new IdentityStoreRefusal('registry-unreadable', 'Machine registry is missing or unreadable');
    }
    if (!registry || typeof registry !== 'object' || !registry.machines || typeof registry.machines !== 'object') {
      throw new IdentityStoreRefusal('registry-unreadable', 'Machine registry is malformed');
    }
    const entry = registry.machines[machineId];
    if (!entry) throw new IdentityStoreRefusal('registry-machine-missing', 'Machine is absent from the active registry');
    if (entry.status === 'revoked' || entry.revokedAt) {
      throw new IdentityStoreRefusal('sticky-revocation', 'Revoked machine identity requires a fresh operator pairing');
    }
    if (entry.status !== 'active') {
      throw new IdentityStoreRefusal('registry-machine-inactive', 'Machine is not active in the registry');
    }
    return entry;
  }
}
