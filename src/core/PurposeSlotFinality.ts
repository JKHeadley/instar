/**
 * Project Momentum S11: slot finality (docs/specs/project-momentum-s11-purpose-review.md §7, F5).
 *
 * A daily slot's final is an immutable, Ed25519-signed candidate file, one per writer, in the lease's git repository at
 * `purpose-finals/<slot-id>/<epoch>-<machine-id>.json`, each alone in its commit, written under the GitKeyedLeaseStore
 * contract (a refused or unconfirmed push drops the writer's own commit and reverts the path). A reader accepts the
 * FIRST candidate in shared-branch first-parent order whose signature verifies against the holder the lease file names
 * in the tree of the commit that added it, whose epoch equals that tree's lease epoch, and whose commit adds no other
 * candidate for the slot. Every fact is fixed once the commit lands, so every machine chooses the same candidate.
 * A shallow or incomplete history accepts nothing (fail closed, never a fallback to a later candidate).
 *
 * A pool of one finalizes in its own store (git without a remote, or the git-less local directory below) and writes a
 * replicated `purpose-final-marker`. When the pool grows, the former single machine copies its locally accepted
 * candidates byte for byte into the shared tree as `local-<machine-id>.json` in one pushed commit before any slot runs.
 *
 * The algorithm runs over an injected `FinalsRepo`, so it is tested with an in-memory fake; `createGitFinalsRepo` is the
 * real adapter.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalJson, sha256Hex, tiedEpochs, validatePurposeBody, type PoolPosture } from './PurposeReviewRecords.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export const FINALS_DIR = 'purpose-finals';
const SLOT_ID_RE = /^[A-Za-z0-9_.:-]{1,200}$/;
const MACHINE_RE = /^[\w.-]{1,128}$/;

export type PushOutcome = 'pushed' | 'refused' | 'unconfirmed';

export interface LeaseView { holder: string; epoch: number }

/** The lease repository as the finality algorithm sees it. Paths are relative to the repository root. */
export interface FinalsRepo {
  /** Pull-rebase. False = the view may be stale (the caller stops and retries later). */
  pull(): boolean;
  /** False on a shallow clone: the adding commit of a candidate may not be findable. */
  historyComplete(): boolean;
  /** Deepen the history (fetch more). True when it ran. */
  deepen(): boolean;
  /** Commits that ADD files under `purpose-finals/<slotId>/`, in shared-branch first-parent order, oldest first; null when history cannot be read. */
  candidateCommits(slotId: string): Array<{ commit: string; addedPaths: string[] }> | null;
  /** The lease in the machine registry file in that commit's tree, or null. */
  leaseAt(commit: string): LeaseView | null;
  /** The lease in the working tree just pulled, or null. */
  currentLease(): LeaseView | null;
  read(relPath: string): string | null;
  exists(relPath: string): boolean;
  /** Commit and push exactly this one path. On refused/unconfirmed it drops its own commit and reverts the path. */
  commitPushOne(relPath: string, content: string, message: string): PushOutcome;
  /** Commit and push these paths in ONE commit (the pool-growth copy). Same revert contract. */
  commitPushMany(files: Array<{ relPath: string; content: string }>, message: string): PushOutcome;
}

export interface FinalCandidate {
  slotId: string;
  manifestHash: string;
  completedAt: number;
  epoch: number;
  machineId: string;
  signature: string;
}

export type SignFn = (canonical: string) => string;
/** Verify `signature` over `canonical` against `machineId`'s registered Ed25519 key. */
export type VerifyFn = (canonical: string, signature: string, machineId: string) => boolean;

/** The canonical bytes a candidate's signature covers. */
export function candidateCanonical(c: Omit<FinalCandidate, 'signature'>): string {
  return JSON.stringify(['purpose-final', c.slotId, c.manifestHash, c.completedAt, c.epoch, c.machineId]);
}

export function candidatePath(slotId: string, epoch: number, machineId: string): string {
  return `${FINALS_DIR}/${slotId}/${epoch}-${machineId}.json`;
}
export function localCopyPath(slotId: string, machineId: string): string {
  return `${FINALS_DIR}/${slotId}/local-${machineId}.json`;
}

export function signCandidate(c: Omit<FinalCandidate, 'signature'>, sign: SignFn): FinalCandidate {
  return { ...c, signature: sign(candidateCanonical(c)) };
}

/** Serialize a candidate deterministically (the bytes the content hash and a `local-` copy cover). */
export function serializeCandidate(c: FinalCandidate): string {
  return `${canonicalJson(c)}\n`;
}

/** Parse a candidate file's bytes; null when it is not a well-formed candidate. Never throws. */
export function parseCandidate(content: string | null): FinalCandidate | null {
  if (content === null) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(content) as Record<string, unknown>; } catch { return null; } // @silent-fallback-ok: an unparseable candidate is rejected (recorded by the caller), never accepted
  if (!o || typeof o !== 'object') return null;
  const ok = typeof o.slotId === 'string' && SLOT_ID_RE.test(o.slotId) && typeof o.manifestHash === 'string' && /^[0-9a-f]{64}$/.test(o.manifestHash)
    && typeof o.completedAt === 'number' && Number.isFinite(o.completedAt) && typeof o.epoch === 'number' && Number.isInteger(o.epoch) && o.epoch > 0
    && typeof o.machineId === 'string' && MACHINE_RE.test(o.machineId) && typeof o.signature === 'string' && o.signature.length > 0 && o.signature.length <= 1024;
  if (!ok) return null;
  return { slotId: o.slotId as string, manifestHash: o.manifestHash as string, completedAt: o.completedAt as number, epoch: o.epoch as number, machineId: o.machineId as string, signature: o.signature as string };
}

export function verifyCandidate(c: FinalCandidate, verify: VerifyFn, holder: string): boolean {
  if (c.machineId !== holder) return false;
  try { return verify(candidateCanonical(c), c.signature, holder) === true; } catch { return false; } // @silent-fallback-ok: a verifier that throws rejects the candidate (fail closed)
}

export interface RejectedCandidate { path: string; commit: string | null; reason: 'two-in-one-commit' | 'unparseable' | 'wrong-slot' | 'path-mismatch' | 'epoch-mismatch' | 'not-holder' | 'bad-signature' | 'no-lease-in-tree' }

export type AcceptResult =
  | { status: 'accepted'; candidate: FinalCandidate; path: string; commit: string; rejected: RejectedCandidate[] }
  | { status: 'none'; rejected: RejectedCandidate[] }
  | { status: 'history-incomplete' };

const isLocalCopy = (p: string) => path.posix.basename(p).startsWith('local-');

/**
 * The first valid candidate in shared-branch order (§7). `local-` copies are not ordinary candidates; they are accepted
 * only through `acceptLocalCopy` with a matching marker.
 */
export function acceptedCandidate(repo: FinalsRepo, slotId: string, verify: VerifyFn): AcceptResult {
  if (!SLOT_ID_RE.test(slotId)) return { status: 'none', rejected: [] };
  if (!repo.historyComplete()) return { status: 'history-incomplete' };
  const commits = repo.candidateCommits(slotId);
  if (commits === null) return { status: 'history-incomplete' };
  const prefix = `${FINALS_DIR}/${slotId}/`;
  const rejected: RejectedCandidate[] = [];
  for (const { commit, addedPaths } of commits) {
    const paths = addedPaths.filter((p) => p.startsWith(prefix) && p.endsWith('.json') && !p.slice(prefix.length).includes('/') && !isLocalCopy(p));
    if (paths.length === 0) continue;
    if (paths.length > 1) { for (const p of paths) rejected.push({ path: p, commit, reason: 'two-in-one-commit' }); continue; }
    const p = paths[0];
    const c = parseCandidate(repo.read(p));
    if (!c) { rejected.push({ path: p, commit, reason: 'unparseable' }); continue; }
    if (c.slotId !== slotId) { rejected.push({ path: p, commit, reason: 'wrong-slot' }); continue; }
    if (p !== candidatePath(slotId, c.epoch, c.machineId)) { rejected.push({ path: p, commit, reason: 'path-mismatch' }); continue; }
    const lease = repo.leaseAt(commit);
    // The lease in the adding commit's tree is part of the fixed facts; an unreadable one means the history is not
    // complete enough to decide, so nothing is accepted (never a later candidate instead).
    if (!lease) return { status: 'history-incomplete' };
    if (lease.epoch !== c.epoch) { rejected.push({ path: p, commit, reason: 'epoch-mismatch' }); continue; }
    if (lease.holder !== c.machineId) { rejected.push({ path: p, commit, reason: 'not-holder' }); continue; }
    if (!verifyCandidate(c, verify, lease.holder)) { rejected.push({ path: p, commit, reason: 'bad-signature' }); continue; }
    return { status: 'accepted', candidate: c, path: p, commit, rejected };
  }
  return { status: 'none', rejected };
}

/** Accept with one deepen-and-retry on an incomplete history; still incomplete answers incomplete. */
export function acceptedCandidateDeepening(repo: FinalsRepo, slotId: string, verify: VerifyFn): AcceptResult {
  const first = acceptedCandidate(repo, slotId, verify);
  if (first.status !== 'history-incomplete') return first;
  if (!repo.deepen()) return first;
  return acceptedCandidate(repo, slotId, verify);
}

export interface WriteFinalInput {
  slotId: string;
  manifestHash: string;
  completedAt: number;
  epoch: number;
  machineId: string;
  /** §1: only a pool of one, or a pool of several with the shared medium and pushes on, finalizes. */
  posture: PoolPosture;
}

export type WriteFinalOutcome =
  | { outcome: 'written'; candidate: FinalCandidate; path: string }
  | { outcome: 'already-final'; accepted: Extract<AcceptResult, { status: 'accepted' }> }
  | { outcome: 'not-holder' | 'pull-failed' | 'own-path-exists' | 'history-incomplete' | 'no-shared-medium' | 'refused' | 'unconfirmed' | 'bad-input' };

/**
 * Write this holder's final candidate (§7 steps 1 to 4). Stops at an accepted candidate (and returns it), at its own
 * existing path (one candidate per slot, epoch and machine), or when the pulled lease no longer names it at its epoch.
 */
export function writeFinal(repo: FinalsRepo, input: WriteFinalInput, sign: SignFn, verify: VerifyFn): WriteFinalOutcome {
  if (!input.posture.mayFinalize) return { outcome: 'no-shared-medium' };
  if (!SLOT_ID_RE.test(input.slotId) || !MACHINE_RE.test(input.machineId) || !/^[0-9a-f]{64}$/.test(input.manifestHash) || !Number.isInteger(input.epoch) || input.epoch <= 0) return { outcome: 'bad-input' };
  // 1. pull-rebase
  if (!repo.pull()) return { outcome: 'pull-failed' };
  // 2. the committed lease epoch is still the writer's, then the candidates already present
  const lease = repo.currentLease();
  if (!lease || lease.epoch !== input.epoch || lease.holder !== input.machineId) return { outcome: 'not-holder' };
  const acc = acceptedCandidateDeepening(repo, input.slotId, verify);
  if (acc.status === 'history-incomplete') return { outcome: 'history-incomplete' };
  if (acc.status === 'accepted') return { outcome: 'already-final', accepted: acc };
  const p = candidatePath(input.slotId, input.epoch, input.machineId);
  if (repo.exists(p)) return { outcome: 'own-path-exists' };
  // 3. the signed candidate
  const candidate = signCandidate({ slotId: input.slotId, manifestHash: input.manifestHash, completedAt: input.completedAt, epoch: input.epoch, machineId: input.machineId }, sign);
  // 4. commit and push that one path alone; refused or unconfirmed leaves nothing behind (the repo's contract)
  const pushed = repo.commitPushOne(p, serializeCandidate(candidate), `purpose-final ${input.slotId} epoch ${input.epoch} (${input.machineId})`);
  if (pushed !== 'pushed') return { outcome: pushed };
  return { outcome: 'written', candidate, path: p };
}

// ── Manifest validity (§7) ─────────────────────────────────────────────────────────────────────────────────────

export interface ManifestRef { origin: string; leaseEpoch: number; manifestHash: string }

/**
 * Whether a manifest counts. Once a final is accepted, only the manifest it names (same hash, origin and epoch) counts,
 * and nothing arriving later, including a claim that would tie its epoch, changes that. Before finality, a manifest is
 * eligible to be finalized only when its origin matches the `lease-claim` for its epoch and that epoch is not tied.
 */
export function manifestValid(m: ManifestRef, claims: ReadonlyArray<{ machineId: string; epoch: number }>, accepted: FinalCandidate | null): boolean {
  if (accepted) return accepted.manifestHash === m.manifestHash && accepted.machineId === m.origin && accepted.epoch === m.leaseEpoch;
  if (tiedEpochs(claims).has(m.leaseEpoch)) return false;
  return claims.some((c) => c.epoch === m.leaseEpoch && c.machineId === m.origin);
}

/** The manifest hash: canonical JSON of the manifest's identifying content. */
export function manifestHashOf(manifest: { slotId: string; leaseEpoch: number; entries: ReadonlyArray<unknown>; pageHashes: ReadonlyArray<string> }): string {
  return sha256Hex(`purpose-manifest\u0000${canonicalJson({ slotId: manifest.slotId, leaseEpoch: manifest.leaseEpoch, entries: manifest.entries, pageHashes: [...manifest.pageHashes].sort() })}`);
}

/** A `lease-claim` body, only for an epoch this machine's own LeaseCoordinator committed (§7); null otherwise. */
export function leaseClaimBody(machineId: string, epoch: number, committedByOwnCoordinator: boolean, at: number): Record<string, unknown> | null {
  if (!committedByOwnCoordinator) return null;
  return validatePurposeBody('lease-claim', { machineId, epoch, at }, machineId);
}

// ── Pool of one: the git-less local store ────────────────────────────────────────────────────────────────────────

/**
 * The git-less local finals store (a pool of one on `LocalLeaseStore`). Same signed candidate, same path layout under
 * `dir`; candidates are never edited or removed. Acceptance is by epoch, lowest first, since only this one machine
 * ever writes here.
 */
export class LocalFinalsStore {
  constructor(private readonly dir: string) {}

  private abs(rel: string): string { return path.join(this.dir, rel); }

  /** Write the candidate once (exclusive create). */
  write(c: FinalCandidate): 'written' | 'own-path-exists' | 'failed' {
    const rel = candidatePath(c.slotId, c.epoch, c.machineId);
    const file = this.abs(rel);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, serializeCandidate(c), { flag: 'wx', mode: 0o600 });
      return 'written';
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') return 'own-path-exists';
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.localFinal', primary: 'Write the pool-of-one final candidate', fallback: 'Leave the slot unfinalized (retried next pass)', reason: `local final write failed: ${safeFailureClass(e)}`, impact: 'The daily folder is not published until the final can be written.' }, c.slotId);
      return 'failed';
    }
  }

  read(rel: string): string | null {
    try { return fs.readFileSync(this.abs(rel), 'utf8'); } catch { return null; } // @silent-fallback-ok: an absent candidate is simply not there
  }

  /** Slot ids with any candidate in this store. */
  slots(): string[] {
    try { return fs.readdirSync(this.abs(FINALS_DIR)).filter((s) => SLOT_ID_RE.test(s)).sort(); } catch { return []; } // @silent-fallback-ok: no finals directory means no local finals yet
  }

  /** The accepted local candidate for a slot: lowest epoch whose signature verifies for this machine. */
  accepted(slotId: string, machineId: string, verify: VerifyFn): { candidate: FinalCandidate; path: string; content: string } | null {
    if (!SLOT_ID_RE.test(slotId)) return null;
    let names: string[] = [];
    try { names = fs.readdirSync(this.abs(`${FINALS_DIR}/${slotId}`)).filter((n) => /^\d+-[\w.-]+\.json$/.test(n)); } catch { return null; } // @silent-fallback-ok: no candidate directory means the slot has no local final
    const rows = names.map((n) => {
      const rel = `${FINALS_DIR}/${slotId}/${n}`;
      const content = this.read(rel);
      return { rel, content, c: parseCandidate(content) };
    }).filter((r): r is { rel: string; content: string; c: FinalCandidate } => !!r.c && r.content !== null)
      .filter((r) => r.c.slotId === slotId && r.rel === candidatePath(slotId, r.c.epoch, r.c.machineId) && verifyCandidate(r.c, verify, machineId))
      .sort((a, b) => a.c.epoch - b.c.epoch);
    return rows.length ? { candidate: rows[0].c, path: rows[0].rel, content: rows[0].content } : null;
  }
}

/** The `purpose-final-marker` body a pool of one writes after acceptance (§7, §11). */
export function finalMarkerBody(input: { machineId: string; slotId: string; candidatePath: string; candidateContent: string; epoch: number; at: number }): Record<string, unknown> {
  return validatePurposeBody('purpose-final-marker', {
    machineId: input.machineId, slotId: input.slotId, candidatePath: input.candidatePath,
    candidateHash: sha256Hex(input.candidateContent), epoch: input.epoch, at: input.at,
  }, input.machineId);
}

// ── When the pool size changes (§7) ──────────────────────────────────────────────────────────────────────────────

export interface FinalMarker { machineId: string; slotId: string; candidatePath: string; candidateHash: string; epoch: number; origin: string }

/**
 * The former single machine copies every locally accepted candidate byte for byte into the shared tree, in ONE pushed
 * commit, before it runs any slot after the pool grew. Copies already present with the same bytes are not re-written.
 */
export function copyLocalFinalsToShared(input: {
  repo: FinalsRepo;
  local: { slots(): string[]; accepted(slotId: string, machineId: string, verify: VerifyFn): { content: string } | null };
  machineId: string;
  verify: VerifyFn;
}): { outcome: 'pushed' | 'nothing-to-copy' | 'pull-failed' | 'refused' | 'unconfirmed'; copied: string[] } {
  if (!input.repo.pull()) return { outcome: 'pull-failed', copied: [] };
  const files: Array<{ relPath: string; content: string }> = [];
  const copied: string[] = [];
  for (const slotId of input.local.slots()) {
    const acc = input.local.accepted(slotId, input.machineId, input.verify);
    if (!acc) continue;
    const rel = localCopyPath(slotId, input.machineId);
    const existing = input.repo.read(rel);
    if (existing === acc.content) { copied.push(slotId); continue; }
    if (existing !== null) continue; // a different copy already landed: immutable, never edited
    files.push({ relPath: rel, content: acc.content });
    copied.push(slotId);
  }
  if (files.length === 0) return { outcome: copied.length ? 'pushed' : 'nothing-to-copy', copied };
  const r = input.repo.commitPushMany(files, `purpose-finals: copy local finals of ${input.machineId}`);
  return { outcome: r, copied: r === 'pushed' ? copied : [] };
}

/**
 * Accept a `local-` copy (§7): only with an origin-checked marker from the same machine naming the same content hash,
 * a signature that verifies against that machine, and a slot scheduled before the `purpose-pool` entry's effectiveFrom.
 */
export function acceptLocalCopy(input: {
  relPath: string;
  content: string | null;
  slotScheduledAt: number;
  poolEffectiveFrom: number;
  markers: ReadonlyArray<FinalMarker>;
  verify: VerifyFn;
}): { ok: true; candidate: FinalCandidate } | { ok: false; reason: 'not-a-local-copy' | 'unparseable' | 'no-marker' | 'hash-mismatch' | 'bad-signature' | 'after-growth' } {
  const m = /^purpose-finals\/([A-Za-z0-9_.:-]{1,200})\/local-([\w.-]{1,128})\.json$/.exec(input.relPath);
  if (!m) return { ok: false, reason: 'not-a-local-copy' };
  const [, slotId, machineId] = m;
  const c = parseCandidate(input.content);
  if (!c || c.slotId !== slotId || c.machineId !== machineId) return { ok: false, reason: 'unparseable' };
  if (!(input.slotScheduledAt < input.poolEffectiveFrom)) return { ok: false, reason: 'after-growth' };
  const marker = input.markers.find((k) => k.slotId === slotId && k.machineId === machineId && k.origin === machineId);
  if (!marker) return { ok: false, reason: 'no-marker' };
  if (marker.candidateHash !== sha256Hex(input.content as string) || marker.epoch !== c.epoch) return { ok: false, reason: 'hash-mismatch' };
  if (!verifyCandidate(c, input.verify, machineId)) return { ok: false, reason: 'bad-signature' };
  return { ok: true, candidate: c };
}

export interface GrowthGateInput {
  pairedMachineCount: number;
  selfMachineId: string;
  /** The machine that was the pool of one before growth. */
  formerSingleMachineId: string | null;
  /** The former single machine's `purpose-pool` `several` entry, when held. */
  poolEntry: { size: 'one' | 'several'; effectiveFrom: number; machineId?: string } | null;
  /** The pushed commit with the former machine's `local-` copies is held (pulled into the shared tree). */
  copyLanded: boolean;
  /** A `machine-away` record exists for the former single machine. */
  formerAway: boolean;
  /** The former machine's reason its copy push stays stuck, when known. */
  stuckPushReason: string | null;
  /** Slots the former machine may have finalized locally whose marker this machine does not hold. */
  unmarkedFormerSlots: ReadonlyArray<string>;
}

export interface GrowthGate {
  mayRunSlots: boolean;
  reason: 'awaiting-pool-entry' | 'awaiting-copy-push' | 'copy-push-stuck' | null;
  /** Slots recorded `unknown: unreplicated-local-final`: never finalized, no folder published. */
  unknownSlots: string[];
  /** Plain reason for the coverage route. */
  coverageNote: string | null;
  /** Raise one Chief of Staff note. */
  cosNote: boolean;
}

/**
 * §7 "From one machine to several": no slot runs on any machine until it holds both the former single machine's
 * `purpose-pool` `several` entry and the pushed copy commit. If the former machine is away first, its unmarked slots are
 * unknown and later slots run.
 */
export function growthGate(g: GrowthGateInput): GrowthGate {
  const run: GrowthGate = { mayRunSlots: true, reason: null, unknownSlots: [], coverageNote: null, cosNote: false };
  if (g.pairedMachineCount <= 1 || !g.formerSingleMachineId) return run;
  const entryHeld = g.poolEntry?.size === 'several';
  if (entryHeld && g.copyLanded) return run;
  if (g.selfMachineId !== g.formerSingleMachineId && g.formerAway) {
    return { mayRunSlots: true, reason: null, unknownSlots: [...g.unmarkedFormerSlots].sort(), coverageNote: g.unmarkedFormerSlots.length ? 'Some earlier reviews were finished on a machine that went away before sharing them; those days are marked unknown and are not published.' : null, cosNote: g.unmarkedFormerSlots.length > 0 };
  }
  if (g.stuckPushReason) {
    return { mayRunSlots: false, reason: 'copy-push-stuck', unknownSlots: [], coverageNote: `The purpose review is waiting: its earlier results could not be shared with the new machine (${g.stuckPushReason.slice(0, 120)}).`, cosNote: true };
  }
  return { mayRunSlots: false, reason: entryHeld ? 'awaiting-copy-push' : 'awaiting-pool-entry', unknownSlots: [], coverageNote: null, cosNote: false };
}

/** A slot with an accepted candidate, an accepted `local-` copy or a marker is never finalized again, by any machine. */
export function slotFinalized(slotId: string, accepted: AcceptResult | null, markers: ReadonlyArray<FinalMarker>, acceptedLocalCopy: boolean): boolean {
  if (accepted?.status === 'accepted') return true;
  if (acceptedLocalCopy) return true;
  return markers.some((m) => m.slotId === slotId && m.origin === m.machineId);
}

// ── The real git adapter ──────────────────────────────────────────────────────────────────────────────────────────

export type GitRunner = (args: string[]) => { code: number; stdout: string };

/** A SafeGitExecutor-backed runner (verb-aware: reads go to readSync, writes to execSync). */
export function safeGitRunner(repoDir: string): GitRunner {
  return (args) => {
    try {
      const out = SafeGitExecutor.run(args, { cwd: repoDir, operation: 'src/core/PurposeSlotFinality.ts', timeout: 60_000 });
      return { code: 0, stdout: typeof out === 'string' ? out : String(out ?? '') };
    } catch (e) {
      // @silent-fallback-ok: a failed git call returns a non-zero code; every caller reads that as refused, unconfirmed or history-incomplete (fail closed)
      const stdout = (e as { stdout?: unknown }).stdout;
      return { code: 1, stdout: typeof stdout === 'string' ? stdout : stdout ? String(stdout) : '' };
    }
  };
}

function parseLease(json: string | null): LeaseView | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as { lease?: { holder?: unknown; epoch?: unknown } };
    const l = o?.lease;
    if (l && typeof l.holder === 'string' && typeof l.epoch === 'number' && Number.isInteger(l.epoch)) return { holder: l.holder, epoch: l.epoch };
    return null;
  } catch { return null; } // @silent-fallback-ok: an unreadable registry has no lease; finality fails closed on it
}

/** The lease repository on disk: the agent's own git-synced state tree (the tree holding the machine registry). */
export function createGitFinalsRepo(opts: { repoDir: string; leaseFileRelPath: string; git?: GitRunner; remote?: string }): FinalsRepo {
  const git = opts.git ?? safeGitRunner(opts.repoDir);
  const abs = (rel: string) => path.join(opts.repoDir, rel);
  const ok = (args: string[]) => git(args).code === 0;
  const dropOwnCommit = (rels: string[]) => {
    // GitKeyedLeaseStore contract: a refused or unconfirmed push drops this writer's commit and reverts the paths, so no
    // unpushed candidate stays behind for a later pull-rebase to carry onto another epoch.
    ok(['reset', '--mixed', 'HEAD~1']);
    for (const rel of rels) {
      const restored = ok(['checkout', 'HEAD', '--', rel]);
      if (!restored) {
        try { SafeFsExecutor.safeRmSync(abs(rel), { force: true, operation: 'src/core/PurposeSlotFinality.ts:revertCandidate' }); } catch {
          momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.finalRevert', primary: 'Revert an unpushed final candidate', fallback: 'Leave the file in the working tree', reason: `could not remove ${rel}`, impact: 'A later sync could carry an unpushed candidate; it would land in a later epoch tree and be rejected.' }, rel);
        }
      }
    }
  };
  const pushAll = (rels: string[], message: string): PushOutcome => {
    if (!ok(['add', '--', ...rels])) { dropOwnCommitIfAny(rels); return 'unconfirmed'; }
    if (!ok(['commit', '-m', message, '--', ...rels])) {
      for (const rel of rels) { try { SafeFsExecutor.safeRmSync(abs(rel), { force: true, operation: 'src/core/PurposeSlotFinality.ts:revertUncommitted' }); } catch { /* @silent-fallback-ok: an uncommitted file is never pushed; the next pull-rebase overwrites nothing of another epoch */ } }
      ok(['reset', '--', ...rels]);
      return 'unconfirmed';
    }
    const p = git(['push', ...(opts.remote ? [opts.remote] : [])]);
    if (p.code === 0) return 'pushed';
    dropOwnCommit(rels);
    return /rejected|non-fast-forward|fetch first/i.test(p.stdout) ? 'refused' : 'unconfirmed';
  };
  const dropOwnCommitIfAny = (rels: string[]) => {
    ok(['reset', '--', ...rels]);
    for (const rel of rels) { try { SafeFsExecutor.safeRmSync(abs(rel), { force: true, operation: 'src/core/PurposeSlotFinality.ts:revertUnstaged' }); } catch { /* @silent-fallback-ok: an unstaged file is never pushed */ } }
  };
  const writeFiles = (files: Array<{ relPath: string; content: string }>): boolean => {
    for (const f of files) {
      try { fs.mkdirSync(path.dirname(abs(f.relPath)), { recursive: true }); fs.writeFileSync(abs(f.relPath), f.content, { flag: 'wx' }); } catch {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.finalWrite', primary: 'Write a final candidate into the lease repository', fallback: 'Do not commit (the slot stays open)', reason: `write of ${f.relPath} failed`, impact: 'The slot is finalized on a later pass.' }, f.relPath);
        return false;
      }
    }
    return true;
  };
  return {
    pull: () => ok(['pull', '--rebase']),
    historyComplete: () => { const r = git(['rev-parse', '--is-shallow-repository']); return r.code === 0 && r.stdout.trim() === 'false'; },
    deepen: () => ok(['fetch', '--unshallow']),
    candidateCommits: (slotId) => {
      if (!SLOT_ID_RE.test(slotId)) return [];
      const r = git(['log', '--first-parent', '--diff-merges=first-parent', '--reverse', '--diff-filter=A', '--name-only', '--format=%H', '--', `${FINALS_DIR}/${slotId}/`]);
      if (r.code !== 0) return null;
      const out: Array<{ commit: string; addedPaths: string[] }> = [];
      for (const line of r.stdout.split('\n').map((l) => l.trim()).filter(Boolean)) {
        if (/^[0-9a-f]{40,64}$/.test(line)) out.push({ commit: line, addedPaths: [] });
        else if (out.length) out[out.length - 1].addedPaths.push(line);
      }
      return out;
    },
    leaseAt: (commit) => {
      if (!/^[0-9a-f]{40,64}$/.test(commit)) return null;
      const r = git(['show', `${commit}:${opts.leaseFileRelPath}`]);
      return r.code === 0 ? parseLease(r.stdout) : null;
    },
    currentLease: () => {
      try { return parseLease(fs.readFileSync(abs(opts.leaseFileRelPath), 'utf8')); } catch { return null; } // @silent-fallback-ok: no lease file means no committed holder; the writer stops as not-holder
    },
    read: (rel) => { try { return fs.readFileSync(abs(rel), 'utf8'); } catch { return null; } }, // @silent-fallback-ok: an absent file reads as not there
    exists: (rel) => fs.existsSync(abs(rel)),
    commitPushOne: (rel, content, message) => {
      if (!writeFiles([{ relPath: rel, content }])) return 'unconfirmed';
      return pushAll([rel], message);
    },
    commitPushMany: (files, message) => {
      if (files.length === 0) return 'pushed';
      if (!writeFiles(files)) { dropOwnCommitIfAny(files.map((f) => f.relPath)); return 'unconfirmed'; }
      return pushAll(files.map((f) => f.relPath), message);
    },
  };
}
