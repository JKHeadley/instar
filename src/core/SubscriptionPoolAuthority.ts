import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';

export const SUBSCRIPTION_POOL_SCHEMA_VERSION = 1 as const;
export const SUBSCRIPTION_POOL_MAX_BYTES = 8 * 1024 * 1024;
export const SUBSCRIPTION_POOL_MAX_ROWS = 8_192;
export const SUBSCRIPTION_POOL_GENERATION_RE = /^[a-f0-9]{32}$/;

export type SubscriptionPoolAuthorityReason =
  | 'io-read'
  | 'io-stat'
  | 'size-limit'
  | 'row-limit'
  | 'parse'
  | 'root-version'
  | 'root-shape'
  | 'invalid-row'
  | 'duplicate-id'
  | 'foreign-authority'
  | 'recovery-conflict';

export class SubscriptionPoolAuthorityReadError extends Error {
  constructor(readonly reason: SubscriptionPoolAuthorityReason) {
    super(reason);
    this.name = 'SubscriptionPoolAuthorityReadError';
  }
}

export interface SubscriptionPoolGenerationRecord {
  schemaVersion: 1;
  generation: string;
  baseGeneration: string | null;
  machineId: string;
  accountsSha256: string;
  accountsSize: number;
}

export interface SubscriptionPoolWitness {
  generation: string;
  nextGeneration: string | null;
  machineId: string;
  operation: 'first-create' | 'legacy-migrate' | 'update';
  legacyDigest: string | null;
  legacySize: number | null;
  state: 'initializing' | 'updating' | 'initialized';
  cleanupPending: boolean;
}

export interface BoundedAuthorityFile {
  bytes: Buffer;
  sha256: string;
  size: number;
}

export function newSubscriptionPoolGeneration(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function readAuthorityFileBounded(file: string): BoundedAuthorityFile {
  let fd: number;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new SubscriptionPoolAuthorityReadError(
      code === 'ELOOP' ? 'recovery-conflict' : 'io-read',
    );
  }
  try {
    let stat: fs.Stats;
    try {
      stat = fs.fstatSync(fd);
    } catch {
      throw new SubscriptionPoolAuthorityReadError('io-stat');
    }
    if (!stat.isFile()) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    if (stat.size > SUBSCRIPTION_POOL_MAX_BYTES) {
      throw new SubscriptionPoolAuthorityReadError('size-limit');
    }
    const chunks: Buffer[] = [];
    let total = 0;
    while (total <= SUBSCRIPTION_POOL_MAX_BYTES) {
      const remaining = SUBSCRIPTION_POOL_MAX_BYTES + 1 - total;
      if (remaining <= 0) break;
      const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, remaining));
      const read = fs.readSync(fd, chunk, 0, chunk.length, null);
      if (read === 0) break;
      chunks.push(chunk.subarray(0, read));
      total += read;
    }
    if (total > SUBSCRIPTION_POOL_MAX_BYTES) {
      throw new SubscriptionPoolAuthorityReadError('size-limit');
    }
    const bytes = Buffer.concat(chunks, total);
    return {
      bytes,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      size: bytes.length,
    };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Forward-compatibility for rows a NEWER release wrote (antigravity-ai-pro-lane
 * parity, Echo's decision 2026-12-01). A row whose only fault is a framework this
 * release does not know is SKIPPED with a logged note instead of failing the whole
 * file (`invalid-row`), so a downgrade — an auto-rollback (`PeerSteward`,
 * `installExactVersion`) or a hand-pinned older version — never makes the pool
 * unloadable because a newer framework's account was added. Every other malformed
 * row still rejects the file: the skip is decided by the caller's predicate, which
 * must accept only a row that is otherwise well-formed.
 *
 * A skipped row is NEVER dropped from disk: the caller collects it (`skipped`) and
 * writes it back unchanged on its next persist, so the newer release finds its
 * account again after an upgrade.
 */
export interface ParseAccountsAuthorityOptions {
  /** Returns a short note when `row` is a well-formed row of an unknown framework, else null. */
  skipRow?: (row: unknown) => string | null;
  /** Receives every skipped row (raw, unmodified). */
  skipped?: unknown[];
  /** Called once per skipped row with its id and note (the "logged note"). */
  onSkip?: (id: string, note: string) => void;
}

export function parseAccountsAuthority<T extends { id?: unknown }>(
  captured: BoundedAuthorityFile,
  validateRow: (row: unknown) => row is T,
  options: ParseAccountsAuthorityOptions = {},
): T[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(captured.bytes.toString('utf8'));
  } catch {
    throw new SubscriptionPoolAuthorityReadError('parse');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new SubscriptionPoolAuthorityReadError('root-shape');
  }
  const root = parsed as { version?: unknown; accounts?: unknown };
  if (root.version !== SUBSCRIPTION_POOL_SCHEMA_VERSION) {
    throw new SubscriptionPoolAuthorityReadError('root-version');
  }
  if (!Array.isArray(root.accounts)) {
    throw new SubscriptionPoolAuthorityReadError('root-shape');
  }
  if (root.accounts.length > SUBSCRIPTION_POOL_MAX_ROWS) {
    throw new SubscriptionPoolAuthorityReadError('row-limit');
  }
  const out: T[] = [];
  const ids = new Set<string>();
  for (const row of root.accounts) {
    if (!validateRow(row) || typeof row.id !== 'string') {
      const note = options.skipRow?.(row) ?? null;
      const rowId = row && typeof row === 'object' ? (row as { id?: unknown }).id : undefined;
      if (note !== null && typeof rowId === 'string') {
        if (ids.has(rowId)) throw new SubscriptionPoolAuthorityReadError('duplicate-id');
        ids.add(rowId);
        options.skipped?.push(row);
        try { options.onSkip?.(rowId, note); } catch { /* @silent-fallback-ok — a logging hook never fails the read */ }
        continue;
      }
      throw new SubscriptionPoolAuthorityReadError('invalid-row');
    }
    if (ids.has(row.id)) throw new SubscriptionPoolAuthorityReadError('duplicate-id');
    ids.add(row.id);
    out.push(row);
  }
  return out;
}

function validGeneration(value: unknown): value is string {
  return typeof value === 'string' && SUBSCRIPTION_POOL_GENERATION_RE.test(value);
}

export function validateGenerationRecord(
  value: unknown,
  expected: { machineId: string; accountsSha256: string; accountsSize: number },
): SubscriptionPoolGenerationRecord {
  if (!value || typeof value !== 'object') throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
  const row = value as Record<string, unknown>;
  const baseValid = row.baseGeneration === null || validGeneration(row.baseGeneration);
  if (
    row.schemaVersion !== 1 ||
    !validGeneration(row.generation) ||
    !baseValid ||
    row.machineId !== expected.machineId ||
    row.accountsSha256 !== expected.accountsSha256 ||
    row.accountsSize !== expected.accountsSize
  ) {
    throw new SubscriptionPoolAuthorityReadError(
      row.machineId !== expected.machineId ? 'foreign-authority' : 'recovery-conflict',
    );
  }
  return row as unknown as SubscriptionPoolGenerationRecord;
}

export function validateSubscriptionPoolWitness(value: unknown): SubscriptionPoolWitness {
  if (!value || typeof value !== 'object') throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
  const row = value as Record<string, unknown>;
  if (
    !validGeneration(row.generation) ||
    typeof row.machineId !== 'string' || !row.machineId ||
    !['first-create', 'legacy-migrate', 'update'].includes(String(row.operation)) ||
    !['initializing', 'updating', 'initialized'].includes(String(row.state)) ||
    typeof row.cleanupPending !== 'boolean'
  ) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');

  const next = row.nextGeneration;
  const legacyDigest = row.legacyDigest;
  const legacySize = row.legacySize;
  const noLegacy = legacyDigest === null && legacySize === null;
  const hasLegacy = typeof legacyDigest === 'string' && /^[a-f0-9]{64}$/.test(legacyDigest)
    && Number.isInteger(legacySize) && Number(legacySize) >= 0;
  const op = row.operation;
  const state = row.state;
  const cleanup = row.cleanupPending;
  const valid =
    (op === 'first-create' && (state === 'initializing' || state === 'initialized')
      && next === null && noLegacy && cleanup === false) ||
    (op === 'legacy-migrate' && (state === 'initializing' || state === 'initialized')
      && next === null && hasLegacy && cleanup === false) ||
    (op === 'update' && state === 'updating' && validGeneration(next)
      && next !== row.generation && noLegacy && cleanup === false) ||
    (op === 'update' && state === 'initialized' && next === null && noLegacy);
  if (!valid) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
  if (op === 'update' && state === 'initialized' && typeof cleanup !== 'boolean') {
    throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
  }
  return row as unknown as SubscriptionPoolWitness;
}

export interface SubscriptionPoolAuthoritySnapshot<T> {
  accounts: T[];
  generation: string;
  cleanupPending: boolean;
}

export class SubscriptionPoolAuthorityStore<T extends { id: string }> {
  readonly authorityDir: string;
  readonly witnessPath: string;
  readonly legacyPath: string;
  private readonly parentDir: string;

  constructor(
    stateDir: string,
    private readonly machineId: string,
    private readonly validateRow: (row: unknown) => row is T,
    /** Forward-compatible row skip (see ParseAccountsAuthorityOptions.skipRow). */
    private readonly skipRow?: (row: unknown) => string | null,
  ) {
    this.parentDir = path.join(stateDir, 'state');
    this.authorityDir = path.join(this.parentDir, 'subscription-pool');
    this.witnessPath = path.join(this.parentDir, 'subscription-pool.initialized.json');
    this.legacyPath = path.join(stateDir, 'subscription-pool.json');
  }

  loadSteadyState(): SubscriptionPoolAuthoritySnapshot<T> | null {
    const hasAuthority = fs.existsSync(this.authorityDir);
    const hasWitness = fs.existsSync(this.witnessPath);
    if (!hasAuthority && !hasWitness) return null;
    if (!hasWitness) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    const rawWitness = this.readJsonBounded(this.witnessPath, (value): value is SubscriptionPoolWitness => {
      try { validateSubscriptionPoolWitness(value); return true; } catch { return false; }
    });
    const witness = validateSubscriptionPoolWitness(rawWitness);
    if (witness.machineId !== this.machineId) throw new SubscriptionPoolAuthorityReadError('foreign-authority');
    if (witness.state === 'initializing') return this.recoverInitializing(witness);
    if (witness.state === 'updating') return this.recoverUpdating(witness);
    if (!hasAuthority) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    this.assertOnlyRecognizedSiblings(witness);
    const loaded = this.loadGenerationDirectory(this.authorityDir);
    if (loaded.generation.generation !== witness.generation || loaded.generation.baseGeneration !== null) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    let cleanupPending = witness.cleanupPending;
    if (witness.cleanupPending) {
      try {
        this.finishRecognizedCleanup(witness);
        cleanupPending = false;
      } catch {
        cleanupPending = true;
      }
    }
    return {
      accounts: loaded.accounts,
      generation: loaded.generation.generation,
      cleanupPending,
    };
  }

  create(accountsRoot: unknown): SubscriptionPoolAuthoritySnapshot<T> {
    if (fs.existsSync(this.authorityDir) || fs.existsSync(this.witnessPath)) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    fs.mkdirSync(this.parentDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(this.parentDir, 0o700);
    const generation = newSubscriptionPoolGeneration();
    const candidate = `${this.authorityDir}.candidate-first-${generation}`;
    const initializing: SubscriptionPoolWitness = {
      generation, nextGeneration: null, machineId: this.machineId,
      operation: 'first-create', legacyDigest: null, legacySize: null,
      state: 'initializing', cleanupPending: false,
    };
    this.atomicJson(this.witnessPath, initializing);
    try {
      this.buildGeneration(candidate, accountsRoot, generation, null);
      fs.renameSync(candidate, this.authorityDir);
      this.fsyncDir(this.parentDir);
      const initialized: SubscriptionPoolWitness = { ...initializing, state: 'initialized' };
      this.atomicJson(this.witnessPath, initialized);
      this.fsyncDir(this.parentDir);
      const loaded = this.loadGenerationDirectory(this.authorityDir);
      return { accounts: loaded.accounts, generation, cleanupPending: false };
    } catch (error) {
      try {
        if (fs.existsSync(candidate)) SafeFsExecutor.safeRmSync(candidate, {
          recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:create-candidate-cleanup',
        });
        if (!fs.existsSync(this.authorityDir) && fs.existsSync(this.witnessPath)) {
          SafeFsExecutor.safeUnlinkSync(this.witnessPath, {
            operation: 'SubscriptionPoolAuthorityStore:create-witness-cleanup',
          });
        }
        this.fsyncDir(this.parentDir);
      } catch { /* original error remains authoritative */ }
      throw error;
    }
  }

  /**
   * Legacy single-file migration (spec "Authority publication and loss witness",
   * operation `legacy-migrate`): publish the per-machine authority from the
   * validated, UNTOUCHED legacy `<stateDir>/subscription-pool.json`, binding the
   * witness to the source's SHA-256 + size. The caller supplies the accounts
   * root to publish (it may drop rows whose configHome is not on this machine —
   * instar#2122: a copied legacy file carried another machine's homes) while
   * the witness still binds the ORIGINAL source bytes, so recovery can tell a
   * mutated source from the one it migrated.
   *
   * `removeLegacy` controls whether the source file is unlinked after commit.
   * The spec removes it; a caller passes false when the file is still shared
   * through the agent home's git repo, because a deletion there propagates to
   * every peer on its next pull (a peer that has not migrated yet would lose
   * its only copy). The published authority wins on load either way.
   */
  migrateLegacy(accountsRoot: unknown, opts: { removeLegacy: boolean }): SubscriptionPoolAuthoritySnapshot<T> {
    if (fs.existsSync(this.authorityDir) || fs.existsSync(this.witnessPath)) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const source = readAuthorityFileBounded(this.legacyPath);
    parseAccountsAuthority(source, this.validateRow, { skipRow: this.skipRow }); // the source must itself be a valid store
    fs.mkdirSync(this.parentDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(this.parentDir, 0o700);
    const generation = newSubscriptionPoolGeneration();
    const candidate = this.legacyCandidatePath(generation);
    const initializing: SubscriptionPoolWitness = {
      generation, nextGeneration: null, machineId: this.machineId,
      operation: 'legacy-migrate', legacyDigest: source.sha256, legacySize: source.size,
      state: 'initializing', cleanupPending: false,
    };
    this.atomicJson(this.witnessPath, initializing);
    try {
      this.buildGeneration(candidate, accountsRoot, generation, null);
      fs.renameSync(candidate, this.authorityDir);
      this.fsyncDir(this.parentDir);
      this.atomicJson(this.witnessPath, { ...initializing, state: 'initialized' });
      this.fsyncDir(this.parentDir);
      if (opts.removeLegacy) this.removeMatchingLegacy(initializing);
      const loaded = this.loadGenerationDirectory(this.authorityDir);
      return { accounts: loaded.accounts, generation, cleanupPending: false };
    } catch (error) {
      try {
        if (fs.existsSync(candidate)) SafeFsExecutor.safeRmSync(candidate, {
          recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:legacy-candidate-cleanup',
        });
        if (!fs.existsSync(this.authorityDir) && fs.existsSync(this.witnessPath)) {
          SafeFsExecutor.safeUnlinkSync(this.witnessPath, {
            operation: 'SubscriptionPoolAuthorityStore:legacy-witness-cleanup',
          });
        }
        this.fsyncDir(this.parentDir);
      } catch { /* original error remains authoritative */ }
      throw error;
    }
  }

  /**
   * The rows of the ACTIVE authority that this release skipped as forward-compatible
   * (an unknown framework). The caller writes them back unchanged on its next persist so
   * a downgrade never loses a newer release's account. Read-only; [] when nothing is
   * published or no row was skipped. Throws the same read errors as a load.
   */
  readSkippedRows(onSkip?: (id: string, note: string) => void): unknown[] {
    if (!this.skipRow || !fs.existsSync(this.authorityDir)) return [];
    const skipped: unknown[] = [];
    parseAccountsAuthority<T>(readAuthorityFileBounded(path.join(this.authorityDir, 'accounts.json')), this.validateRow, {
      skipRow: this.skipRow, skipped, onSkip,
    });
    return skipped;
  }

  /** The operation recorded by the current witness, or null when none is readable. */
  witnessOperation(): SubscriptionPoolWitness['operation'] | null {
    try {
      const raw = JSON.parse(fs.readFileSync(this.witnessPath, 'utf8')) as unknown;
      return validateSubscriptionPoolWitness(raw).operation;
    } catch {
      // @silent-fallback-ok: an absent or unreadable witness means no migration is
      // in flight; callers treat null as "nothing to resume", the documented contract.
      return null;
    }
  }

  /** The legacy source still on disk with exactly the digest+size the witness bound? */
  legacySourceMatches(witness: SubscriptionPoolWitness): boolean {
    if (!fs.existsSync(this.legacyPath)) return false;
    try {
      const current = readAuthorityFileBounded(this.legacyPath);
      return current.sha256 === witness.legacyDigest && current.size === witness.legacySize;
    } catch {
      // @silent-fallback-ok: an unreadable legacy file never matches, so it is
      // left in place (the safe direction: removal only on a proven match).
      return false;
    }
  }

  /** Spec: "finalize witness, then remove matching legacy" — never an unmatched one. */
  private removeMatchingLegacy(witness: SubscriptionPoolWitness): void {
    if (!this.legacySourceMatches(witness)) return;
    SafeFsExecutor.safeUnlinkSync(this.legacyPath, { operation: 'SubscriptionPoolAuthorityStore:remove-migrated-legacy' });
    this.fsyncDir(path.dirname(this.legacyPath));
  }

  private legacyCandidatePath(generation: string): string {
    return `${this.authorityDir}.candidate-legacy-${generation}`;
  }

  /**
   * Recovery for an interrupted legacy migration (spec table): a committed
   * directory is finalized; a complete staging directory is renamed in; a
   * missing directory with the matching source still present is rebuilt from
   * that source; a mutated/missing source with nothing published fails closed.
   */
  private recoverLegacyMigrate(witness: SubscriptionPoolWitness): SubscriptionPoolAuthoritySnapshot<T> {
    const candidate = this.legacyCandidatePath(witness.generation);
    const siblings = this.recoverySiblings();
    if (siblings.some((entry) => entry !== path.basename(candidate))) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const finalize = (accounts: T[]): SubscriptionPoolAuthoritySnapshot<T> => {
      this.atomicJson(this.witnessPath, { ...witness, state: 'initialized' });
      this.fsyncDir(this.parentDir);
      return { accounts, generation: witness.generation, cleanupPending: false };
    };
    if (fs.existsSync(this.authorityDir)) {
      if (fs.existsSync(candidate)) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      const active = this.loadGenerationDirectory(this.authorityDir);
      if (active.generation.generation !== witness.generation || active.generation.baseGeneration !== null) {
        throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      }
      return finalize(active.accounts);
    }
    if (fs.existsSync(candidate)) {
      const staged = this.loadCandidateOrAbortIncomplete(candidate);
      if (staged) {
        if (staged.generation.generation !== witness.generation || staged.generation.baseGeneration !== null) {
          throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
        }
        fs.renameSync(candidate, this.authorityDir);
        this.fsyncDir(this.parentDir);
        return finalize(staged.accounts);
      }
    }
    // No directory, no usable staging: rebuild from the source only if it is the
    // exact bytes the witness bound. (The rebuild publishes the whole source; a
    // row-filtered first attempt is re-applied by the caller's next migration
    // pass against the published authority, never silently guessed here.)
    if (!this.legacySourceMatches(witness)) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    const source = readAuthorityFileBounded(this.legacyPath);
    const root = JSON.parse(source.bytes.toString('utf8')) as unknown;
    parseAccountsAuthority(source, this.validateRow, { skipRow: this.skipRow });
    this.buildGeneration(candidate, root, witness.generation, null);
    fs.renameSync(candidate, this.authorityDir);
    this.fsyncDir(this.parentDir);
    const loaded = this.loadGenerationDirectory(this.authorityDir);
    return finalize(loaded.accounts);
  }

  private recoverInitializing(witness: SubscriptionPoolWitness): SubscriptionPoolAuthoritySnapshot<T> {
    if (witness.operation === 'legacy-migrate') return this.recoverLegacyMigrate(witness);
    if (witness.operation !== 'first-create') {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const candidate = `${this.authorityDir}.candidate-first-${witness.generation}`;
    const siblings = this.recoverySiblings();
    if (siblings.some((entry) => entry !== path.basename(candidate))) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    if (fs.existsSync(this.authorityDir)) {
      if (fs.existsSync(candidate)) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      const active = this.loadGenerationDirectory(this.authorityDir);
      if (active.generation.generation !== witness.generation || active.generation.baseGeneration !== null) {
        throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      }
      const committed = { ...witness, state: 'initialized' as const };
      this.atomicJson(this.witnessPath, committed);
      this.fsyncDir(this.parentDir);
      return { accounts: active.accounts, generation: witness.generation, cleanupPending: false };
    }
    if (!fs.existsSync(candidate)) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    const staged = this.loadGenerationDirectory(candidate);
    if (staged.generation.generation !== witness.generation || staged.generation.baseGeneration !== null) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    fs.renameSync(candidate, this.authorityDir);
    this.fsyncDir(this.parentDir);
    const committed = { ...witness, state: 'initialized' as const };
    this.atomicJson(this.witnessPath, committed);
    this.fsyncDir(this.parentDir);
    return { accounts: staged.accounts, generation: witness.generation, cleanupPending: false };
  }

  private recoverUpdating(witness: SubscriptionPoolWitness): SubscriptionPoolAuthoritySnapshot<T> {
    if (witness.operation !== 'update' || !witness.nextGeneration) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const oldGeneration = witness.generation;
    const newGeneration = witness.nextGeneration;
    const candidate = this.candidatePath(oldGeneration, newGeneration);
    const rollback = this.rollbackPath(oldGeneration);
    const allowed = new Set([path.basename(candidate), path.basename(rollback)]);
    if (this.recoverySiblings().some((entry) => !allowed.has(entry))) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const active = fs.existsSync(this.authorityDir) ? this.loadGenerationDirectory(this.authorityDir) : null;
    const old = fs.existsSync(rollback) ? this.loadGenerationDirectory(rollback) : null;
    let next = fs.existsSync(candidate) ? this.loadCandidateOrAbortIncomplete(candidate) : null;

    if (active?.generation.generation === oldGeneration && !old) {
      if (!next) {
        this.abortUpdateToOld(witness, candidate);
        return { accounts: active.accounts, generation: oldGeneration, cleanupPending: false };
      }
      if (next.generation.generation !== newGeneration ||
          (next.generation.baseGeneration !== oldGeneration && next.generation.baseGeneration !== null)) {
        throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      }
      if (next.generation.baseGeneration === oldGeneration) {
        this.normalizeCandidate(candidate, next.generation);
        next = this.loadGenerationDirectory(candidate);
      }
      fs.renameSync(this.authorityDir, rollback);
      this.fsyncDir(this.parentDir);
      fs.renameSync(candidate, this.authorityDir);
      this.fsyncDir(this.parentDir);
      return this.commitRecoveredUpdate(oldGeneration, newGeneration);
    }

    if (!active && old?.generation.generation === oldGeneration && next?.generation.generation === newGeneration
        && next.generation.baseGeneration === null) {
      fs.renameSync(candidate, this.authorityDir);
      this.fsyncDir(this.parentDir);
      return this.commitRecoveredUpdate(oldGeneration, newGeneration);
    }

    if (active?.generation.generation === newGeneration && active.generation.baseGeneration === null
        && old?.generation.generation === oldGeneration && !next) {
      return this.commitRecoveredUpdate(oldGeneration, newGeneration);
    }
    throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
  }

  private loadCandidateOrAbortIncomplete(candidate: string): {
    accounts: T[]; generation: SubscriptionPoolGenerationRecord;
  } | null {
    const accounts = path.join(candidate, 'accounts.json');
    const generation = path.join(candidate, 'generation.json');
    if (!fs.existsSync(accounts) || !fs.existsSync(generation)) {
      SafeFsExecutor.safeRmSync(candidate, {
        recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:abort-incomplete-candidate',
      });
      this.fsyncDir(this.parentDir);
      return null;
    }
    return this.loadGenerationDirectory(candidate);
  }

  private normalizeCandidate(candidate: string, generation: SubscriptionPoolGenerationRecord): void {
    this.atomicJson(path.join(candidate, 'generation.json'), { ...generation, baseGeneration: null });
    this.fsyncDir(candidate);
  }

  private abortUpdateToOld(witness: SubscriptionPoolWitness, candidate: string): void {
    if (fs.existsSync(candidate)) {
      SafeFsExecutor.safeRmSync(candidate, {
        recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:abort-update-candidate',
      });
      this.fsyncDir(this.parentDir);
    }
    this.atomicJson(this.witnessPath, {
      ...witness, operation: 'update', state: 'initialized', nextGeneration: null, cleanupPending: false,
    });
    this.fsyncDir(this.parentDir);
  }

  private commitRecoveredUpdate(oldGeneration: string, newGeneration: string): SubscriptionPoolAuthoritySnapshot<T> {
    const loaded = this.loadGenerationDirectory(this.authorityDir);
    if (loaded.generation.generation !== newGeneration || loaded.generation.baseGeneration !== null) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const committed: SubscriptionPoolWitness = {
      generation: newGeneration, nextGeneration: null, machineId: this.machineId,
      operation: 'update', legacyDigest: null, legacySize: null,
      state: 'initialized', cleanupPending: true,
    };
    this.atomicJson(this.witnessPath, committed);
    this.fsyncDir(this.parentDir);
    let cleanupPending = true;
    try {
      this.finishRecognizedCleanup(committed, oldGeneration);
      cleanupPending = false;
    } catch { /* committed authority stays readable; restart retries cleanup */ }
    return { accounts: loaded.accounts, generation: newGeneration, cleanupPending };
  }

  update(
    currentGeneration: string,
    accountsRoot: unknown,
  ): SubscriptionPoolAuthoritySnapshot<T> {
    const current = this.loadSteadyState();
    if (!current || current.generation !== currentGeneration || current.cleanupPending) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const nextGeneration = newSubscriptionPoolGeneration();
    const candidate = this.candidatePath(currentGeneration, nextGeneration);
    const rollback = this.rollbackPath(currentGeneration);
    if (this.foreignSiblingExists() || fs.existsSync(candidate) || fs.existsSync(rollback)) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    const updating: SubscriptionPoolWitness = {
      generation: currentGeneration, nextGeneration, machineId: this.machineId,
      operation: 'update', legacyDigest: null, legacySize: null,
      state: 'updating', cleanupPending: false,
    };
    this.atomicJson(this.witnessPath, updating);
    this.fsyncDir(this.parentDir);
    this.buildGeneration(candidate, accountsRoot, nextGeneration, currentGeneration);
    const generationPath = path.join(candidate, 'generation.json');
    const captured = readAuthorityFileBounded(path.join(candidate, 'accounts.json'));
    this.atomicJson(generationPath, {
      schemaVersion: 1, generation: nextGeneration, baseGeneration: null,
      machineId: this.machineId, accountsSha256: captured.sha256, accountsSize: captured.size,
    } satisfies SubscriptionPoolGenerationRecord);
    this.fsyncDir(candidate);
    fs.renameSync(this.authorityDir, rollback);
    this.fsyncDir(this.parentDir);
    fs.renameSync(candidate, this.authorityDir);
    this.fsyncDir(this.parentDir);
    const loaded = this.loadGenerationDirectory(this.authorityDir);
    const committed: SubscriptionPoolWitness = {
      generation: nextGeneration, nextGeneration: null, machineId: this.machineId,
      operation: 'update', legacyDigest: null, legacySize: null,
      state: 'initialized', cleanupPending: true,
    };
    this.atomicJson(this.witnessPath, committed);
    this.fsyncDir(this.parentDir);
    let cleanupPending = false;
    try {
      SafeFsExecutor.safeRmSync(rollback, {
        recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:update-rollback-cleanup',
      });
      this.fsyncDir(this.parentDir);
      this.atomicJson(this.witnessPath, { ...committed, cleanupPending: false });
      this.fsyncDir(this.parentDir);
    } catch {
      // @silent-fallback-ok — the committed generation remains authoritative;
      // cleanupPending is returned to callers and persisted in the witness so
      // the failed rollback-directory cleanup is observable and retryable.
      cleanupPending = true;
    }
    return { accounts: loaded.accounts, generation: nextGeneration, cleanupPending };
  }

  private loadGenerationDirectory(dir: string): {
    accounts: T[]; generation: SubscriptionPoolGenerationRecord;
  } {
    this.assertDirectory(dir);
    const accountsFile = path.join(dir, 'accounts.json');
    const captured = readAuthorityFileBounded(accountsFile);
    const accounts = parseAccountsAuthority<T>(captured, this.validateRow, { skipRow: this.skipRow });
    const generation = this.readJsonBounded(path.join(dir, 'generation.json'), (value): value is SubscriptionPoolGenerationRecord => {
      try {
        validateGenerationRecord(value, {
          machineId: this.machineId, accountsSha256: captured.sha256, accountsSize: captured.size,
        });
        return true;
      } catch { return false; }
    });
    return { accounts, generation: validateGenerationRecord(generation, {
      machineId: this.machineId, accountsSha256: captured.sha256, accountsSize: captured.size,
    }) };
  }

  private buildGeneration(dir: string, accountsRoot: unknown, generation: string, baseGeneration: string | null): void {
    fs.mkdirSync(dir, { recursive: false, mode: 0o700 });
    fs.chmodSync(dir, 0o700);
    const accountsPath = path.join(dir, 'accounts.json');
    const bytes = Buffer.from(`${JSON.stringify(accountsRoot, null, 2)}\n`);
    if (bytes.length > SUBSCRIPTION_POOL_MAX_BYTES) throw new SubscriptionPoolAuthorityReadError('size-limit');
    SafeFsExecutor.atomicWriteFileSync(accountsPath, bytes, {
      mode: 0o600, operation: 'SubscriptionPoolAuthorityStore:accounts',
    });
    fs.chmodSync(accountsPath, 0o600);
    const captured = readAuthorityFileBounded(accountsPath);
    parseAccountsAuthority<T>(captured, this.validateRow, { skipRow: this.skipRow });
    this.atomicJson(path.join(dir, 'generation.json'), {
      schemaVersion: 1, generation, baseGeneration, machineId: this.machineId,
      accountsSha256: captured.sha256, accountsSize: captured.size,
    } satisfies SubscriptionPoolGenerationRecord);
    this.fsyncDir(dir);
    this.fsyncDir(this.parentDir);
  }

  private finishRecognizedCleanup(witness: SubscriptionPoolWitness, expectedOldGeneration?: string): void {
    const rollbackEntries = this.recoverySiblings().filter((entry) =>
      entry.startsWith('subscription-pool.rollback-'),
    );
    if (rollbackEntries.length > 1) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    const rollback = expectedOldGeneration
      ? this.rollbackPath(expectedOldGeneration)
      : rollbackEntries.length === 1 ? path.join(this.parentDir, rollbackEntries[0]!) : null;
    if (rollback && fs.existsSync(rollback)) {
      const loaded = this.loadGenerationDirectory(rollback);
      if (expectedOldGeneration && loaded.generation.generation !== expectedOldGeneration) {
        throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      }
      SafeFsExecutor.safeRmSync(rollback, {
        recursive: true, force: true, operation: 'SubscriptionPoolAuthorityStore:startup-cleanup',
      });
    }
    this.fsyncDir(this.parentDir);
    this.atomicJson(this.witnessPath, { ...witness, cleanupPending: false });
    this.fsyncDir(this.parentDir);
  }

  private readJsonBounded<U>(file: string, validate: (value: unknown) => value is U): U {
    const captured = readAuthorityFileBounded(file);
    let parsed: unknown;
    try { parsed = JSON.parse(captured.bytes.toString('utf8')); }
    catch { throw new SubscriptionPoolAuthorityReadError('parse'); }
    if (!validate(parsed)) throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    return parsed;
  }

  private atomicJson(file: string, value: unknown): void {
    SafeFsExecutor.atomicWriteFileSync(file, `${JSON.stringify(value, null, 2)}\n`, {
      mode: 0o600, operation: 'SubscriptionPoolAuthorityStore:atomic-json',
    });
    fs.chmodSync(file, 0o600);
  }

  private assertDirectory(dir: string): void {
    let stat: fs.Stats;
    try { stat = fs.lstatSync(dir); }
    catch { throw new SubscriptionPoolAuthorityReadError('io-stat'); }
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
  }

  private fsyncDir(dir: string): void {
    const fd = fs.openSync(dir, fs.constants.O_RDONLY);
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }

  private candidatePath(oldGeneration: string, newGeneration: string): string {
    return `${this.authorityDir}.candidate-${oldGeneration}-${newGeneration}`;
  }

  private rollbackPath(generation: string): string {
    return `${this.authorityDir}.rollback-${generation}`;
  }

  private foreignSiblingExists(): boolean {
    try {
      return fs.readdirSync(this.parentDir).some((name) =>
        (name.startsWith('subscription-pool.candidate-') || name.startsWith('subscription-pool.rollback-')),
      );
    } catch { return false; }
  }

  private recoverySiblings(): string[] {
    try {
      return fs.readdirSync(this.parentDir).filter((name) =>
        name.startsWith('subscription-pool.candidate-') || name.startsWith('subscription-pool.rollback-'),
      );
    } catch {
      return [];
    }
  }

  private assertOnlyRecognizedSiblings(witness: SubscriptionPoolWitness): void {
    const siblings = this.recoverySiblings();
    if (!witness.cleanupPending && siblings.length > 0) {
      throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
    }
    if (witness.cleanupPending) {
      if (siblings.some((entry) => !entry.startsWith('subscription-pool.rollback-')) || siblings.length > 1) {
        throw new SubscriptionPoolAuthorityReadError('recovery-conflict');
      }
    }
  }
}
