/**
 * MachineLocalPairingPolicy — the machine-local hard limit on Threadline verified pairing and relay
 * acquisition (docs/specs/threadline-machine-local-pairing-policy.md).
 *
 * WHAT IT DECIDES. Whether THIS machine may grant pairing/trust authority (`pairing`) and whether it
 * may open the agent's relay socket (`relay`). The decision comes from files a host shell writes in
 * `.instar/machine/` (never bearer-patchable config), plus a server-written observation and audit in
 * `.instar/state/machine-local/` that remember an enrollment even when the identity folder is
 * rebuilt or a marker is removed.
 *
 * TWO READERS.
 *   - `peekPairingPolicy(stateDir)` is pure: it never writes, never creates a folder. The readback
 *     routes, the listener daemon, the CLI, the lifeline's supervisor and the downgrade guards use
 *     it (through `isHostRestricted`).
 *   - `enforcePairingPolicy(stateDir)` is the ONLY writer. It runs inside the server process at the
 *     enforcement points and on the 5 s policy tick: it latches a newly-seen marker into the
 *     observation, finalizes a crashed commit, commits an explicit unenrollment, and appends audit
 *     lines. Nothing else in the codebase writes the two server files.
 *
 * NEVER-ENROLLED HOSTS (the whole default fleet) take a fast path: a few `lstat`s, no folder
 * created, nothing written, today's behaviour (allow + allow).
 *
 * COMMITS WITHOUT A LOCK. The observation is a series of numbered versions
 * (`threadline-pairing-observed.<seq>.json`). A commit writes+fsyncs a temp file and `fs.linkSync`s
 * it to `<N+1>`; `link` fails with EEXIST if anyone else created N+1, an atomic compare-and-swap that
 * is synchronous and independent of any HTTP bind address. A linked version is never unlinked
 * (prune removes only FINALIZED versions below current-8).
 *
 * AUDIT. One `intent` line before the version is written, one `committed` line after the link and
 * the folder fsync, both carrying the same random `transitionId`. Only committed lines count as
 * history. Their order is resolved by `seq`, never by line position.
 *
 * All file operations are synchronous. No server singleton is imported: degradations are returned
 * in the result, and an optional reporter may be injected.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

// ── Frozen values ──────────────────────────────────────────────────────

/** The capability a build declares in package.json `instar.capabilities` when it carries this code. */
export const POLICY_CAPABILITY = 'machine-local-pairing-policy';
/**
 * The first release carrying this code. A target older than this is refused by the downgrade
 * guards on a restricted host; a version alone is not proof, so the capability is also required.
 * Confirm against the release that ships this change.
 */
export const POLICY_MIN_VERSION = '1.3.2216';
/** Frozen wire code: routes map a refusal to 403 with this error. */
export const MACHINE_PAIRING_POLICY_REFUSES = 'machine-pairing-policy-refuses';
/** Frozen control-channel op for a refused inbound pairing op. */
export const PAIR_REFUSED_OP = 'pair-refused';
/** Cadence of the server's policy tick and of the listener daemon's re-peek. */
export const POLICY_TICK_MS = 5_000;

// ── Paths (exported so a source scan can resolve them) ─────────────────

/** Host-shell folder, relative to the state dir (`.instar`). */
export const MACHINE_POLICY_DIR_PARTS = ['machine'] as const;
/** Server-only folder, relative to the state dir (`.instar`). */
export const MACHINE_LOCAL_STATE_DIR_PARTS = ['state', 'machine-local'] as const;
export const MACHINE_POLICY_DIR = 'machine';
export const MACHINE_LOCAL_STATE_DIR = 'state/machine-local';
export const POLICY_FILE = 'threadline-pairing-policy.json';
export const MARKER_FILE = 'threadline-pairing-policy.required';
export const UNENROLL_FILE = 'threadline-pairing-policy.unenroll';
export const OBSERVATION_FILE_PREFIX = 'threadline-pairing-observed.';
export const OBSERVATION_FILE_SUFFIX = '.json';
export const OBSERVATION_TEMP_PREFIX = '.threadline-pairing-observed.tmp.';
export const AUDIT_FILE = 'threadline-pairing-audit.jsonl';
/** The three files only a host shell writes. Nothing in the codebase writes them. */
export const HOST_FILES = [POLICY_FILE, MARKER_FILE, UNENROLL_FILE] as const;
/** The server files only this module writes. */
export const SERVER_FILE_PATTERNS = [`${OBSERVATION_FILE_PREFIX}<seq>${OBSERVATION_FILE_SUFFIX}`, AUDIT_FILE] as const;
export const OBSERVATION_FILE_RE = /^threadline-pairing-observed\.([1-9][0-9]{0,14})\.json$/;

export function observationFileName(seq: number): string {
  return `${OBSERVATION_FILE_PREFIX}${seq}${OBSERVATION_FILE_SUFFIX}`;
}

export interface PairingPolicyPaths {
  machineDir: string;
  localDir: string;
  policy: string;
  marker: string;
  unenroll: string;
  audit: string;
  observation: (seq: number) => string;
}

export function pairingPolicyPaths(stateDir: string): PairingPolicyPaths {
  const machineDir = path.join(stateDir, ...MACHINE_POLICY_DIR_PARTS);
  const localDir = path.join(stateDir, ...MACHINE_LOCAL_STATE_DIR_PARTS);
  return {
    machineDir,
    localDir,
    policy: path.join(machineDir, POLICY_FILE),
    marker: path.join(machineDir, MARKER_FILE),
    unenroll: path.join(machineDir, UNENROLL_FILE),
    audit: path.join(localDir, AUDIT_FILE),
    observation: (seq: number) => path.join(localDir, observationFileName(seq)),
  };
}

// ── Tunables (bounded writes) ──────────────────────────────────────────

/** Commit backoff: 5 s, 30 s, 2 min, then 10 min (the cap). Reset on success. */
export const COMMIT_BACKOFF_MS = [5_000, 30_000, 120_000, 600_000] as const;
/** After this long of failures at the cap, the breaker opens and only probes. */
export const COMMIT_BREAKER_AFTER_MS = 60 * 60_000;
/** While the breaker is open, one probe per this interval. */
export const COMMIT_BREAKER_PROBE_MS = 6 * 60 * 60_000;
/** Prune only finalized versions with seq < current - this. */
export const PRUNE_BELOW_DISTANCE = 8;
/** Temp files older than this are removed by the next winning commit. */
export const TEMP_MAX_AGE_MS = 60_000;
/** The observation's retiredGenerations keeps this many most-recent entries. */
export const RETIRED_GENERATIONS_CAP = 256;
const HOST_FILE_MAX_BYTES = 64 * 1024;
const AUDIT_MAX_BYTES = 8 * 1024 * 1024;
const TEXT_MAX = 512;
const HEX32 = /^[0-9a-f]{32}$/;

// ── Types ──────────────────────────────────────────────────────────────

export type PairingDecision = 'allow' | 'refuse';
export type RelayDecision = 'allow' | 'never-acquire';
export type ObservationMode = 'required' | 'unenrolled' | 'policy-only';
export type TransitionKind = 'latch' | 'unenroll' | 'catch-up-set' | 'catch-up-gap' | 'full-resync-clear';
export type PendingTransition = 'latch' | 'unenroll' | 'catch-up';

export type PolicySource =
  /** No host files and no observation (or unenrolled/policy-only with no policy file): today's behaviour. */
  | 'none'
  /** The valid policy file decided. */
  | 'file'
  | 'invalid'
  | 'unreadable'
  | 'unenroll-with-marker'
  | 'required-missing'
  | 'marker-removed'
  | 'replayed-marker'
  | 'observation-missing'
  | 'observation-stale'
  | 'observation-forged'
  /** A transition (latch, unenrollment, finalization) is not yet committed; refuse until it is. */
  | 'pending';

export interface MissingRange { fromSeq: number; toSeq: number }

export interface PolicyFileView { pairing: PairingDecision; relay: RelayDecision; reason: string; setAt: string }
export interface MarkerView { generation: string; enrolledAt: string; byText: string }
export interface ObservationView {
  seq: number;
  mode: ObservationMode;
  generation: string | null;
  since: string;
  transitionId: string;
  markerByText: string | null;
  retiredGenerations: string[];
}
export interface CatchUpView {
  replicationCatchUpRequired: boolean;
  replicationMainCursor: number | null;
  replicationRevocationCursor: number | null;
  replicationMissingRange: MissingRange | null;
}
export interface LastUnenrollmentView { at: string; byText: string | null; goId: string | null; generation: string | null }

/** A degradation the server raises. Shaped so it can be passed to DegradationReporter.report. */
export interface PolicyDegradation {
  /** `machinePolicy:<condition>` */
  key: string;
  /** Raise once per distinct value; a recurrence after a clear raises again. */
  dedupeKey: string;
  severity: 'security';
  feature: string;
  primary: string;
  fallback: string;
  reason: string;
  impact: string;
}

export interface PolicyDegradationReporter {
  raise(d: PolicyDegradation): void;
  clear?(d: PolicyDegradation): void;
}

export interface PairingPolicyResult {
  pairing: PairingDecision;
  relay: RelayDecision;
  source: PolicySource;
  /** For invalid/unreadable (and the other abnormal sources): the file and the cause. */
  problem: string | null;
  requiredMode: boolean;
  /** The required generation when in required mode, else null. */
  generation: string | null;
  pendingTransition: PendingTransition | null;
  /** True when the never-enrolled fast path answered (no folder, no write). */
  fastPath: boolean;
  policy: PolicyFileView | null;
  marker: MarkerView | null;
  observation: ObservationView | null;
  lastUnenrollment: LastUnenrollmentView | null;
  catchUp: CatchUpView;
  /** True when relay is never-acquire only because the catch-up flag is set. */
  relayWithheldByCatchUp: boolean;
  /** Every abnormal condition holding on this read. */
  conditions: PolicyDegradation[];
  /** Conditions newly raised by this read (enforce only; always [] from peek). */
  degradations: PolicyDegradation[];
  /** Conditions cleared by this read (enforce only; always [] from peek). */
  cleared: PolicyDegradation[];
  readAt: string;
}

/** The typed refusal. Routes map it to 403 `machine-pairing-policy-refuses`; the control channel to op `pair-refused`. */
export class MachinePairingPolicyRefusal extends Error {
  readonly code = MACHINE_PAIRING_POLICY_REFUSES;
  readonly httpStatus = 403;
  readonly controlOp = PAIR_REFUSED_OP;
  readonly action: string;
  readonly source: PolicySource;
  constructor(action: string, source: PolicySource, message?: string) {
    super(message ?? `This machine's pairing policy refuses "${action}" (${source}).`);
    this.name = 'MachinePairingPolicyRefusal';
    this.action = action;
    this.source = source;
  }
}

export function isMachinePairingPolicyRefusal(err: unknown): err is MachinePairingPolicyRefusal {
  return err instanceof MachinePairingPolicyRefusal
    || (!!err && typeof err === 'object' && (err as { code?: unknown }).code === MACHINE_PAIRING_POLICY_REFUSES);
}

/** The explicit token a caller must hold to clear the catch-up flag: a completed full pairing resync. */
export const FULL_RESYNC_TOKEN_KIND = 'threadline-pairing-full-resync-complete' as const;
export interface FullResyncToken {
  kind: typeof FULL_RESYNC_TOKEN_KIND;
  resyncId: string;
  /** The main replication cursor matching the merged pin state. */
  mainCursor: number;
  /** The merged pin state is durable. */
  pinStateDurable: true;
  /** Its matching cursor is durable (after the pin state). */
  cursorDurable: true;
}

export type CatchUpCommitResult =
  | { ok: true; committed: boolean; result: PairingPolicyResult }
  | { ok: false; reason: string; result: PairingPolicyResult | null };

export interface CommitStateView {
  failures: number;
  nextAttemptAt: number | null;
  breakerOpen: boolean;
  lastError: string | null;
  attempts: number;
}

/** Test seams. Exceptions thrown from these propagate (they simulate a crash at that point). */
export interface PolicyTestHooks {
  betweenWalks?: (filePath: string) => void;
  afterIntent?: () => void;
  beforeLink?: () => void;
  afterLink?: () => void;
}

export interface PairingPolicyEngineOptions {
  now?: () => number;
  reporter?: PolicyDegradationReporter;
  testHooks?: PolicyTestHooks;
}

export interface PolicyCallOptions {
  now?: () => number;
  reporter?: PolicyDegradationReporter;
}

// ── Internal shapes ────────────────────────────────────────────────────

interface PolicyFile { schema: 1; pairing: PairingDecision; relay: RelayDecision; reason: string; setAt: string }
interface MarkerFile { schema: 1; generation: string; enrolledAt: string; by: string }
interface UnenrollFile { schema: 1; generation: string; at: string; by: string; goId: string }
interface Observation {
  schema: 1;
  seq: number;
  transitionId: string;
  transition: TransitionKind;
  mode: ObservationMode;
  generation: string | null;
  since: string;
  markerByText: string | null;
  retiredGenerations: string[];
  replicationCatchUpRequired: boolean;
  replicationMainCursor: number | null;
  replicationRevocationCursor: number | null;
  replicationMissingRange: MissingRange | null;
}
type Draft = Omit<Observation, 'schema' | 'seq' | 'transitionId'>;

interface TransitionLine {
  v: 1;
  kind: 'intent' | 'committed';
  seq: number;
  transitionId: string;
  transition: TransitionKind;
  mode: ObservationMode;
  generation: string | null;
  catchUp: boolean;
  mainCursor: number | null;
  revocationCursor: number | null;
  missingRange: MissingRange | null;
  markerByText: string | null;
  retires: string[];
  previousMode: ObservationMode | null;
  previousGeneration: string | null;
  unenrollByText: string | null;
  goId: string | null;
  at: string;
}

/** A state as known from a version, a committed line or memory. */
interface StateSummary {
  seq: number;
  transitionId: string;
  mode: ObservationMode;
  generation: string | null;
  markerByText: string | null;
  retired: string[];
  catchUp: boolean;
  mainCursor: number | null;
  revocationCursor: number | null;
  missingRange: MissingRange | null;
}

type Bad = { state: 'invalid' | 'unreadable'; cause: string; file: string };
type Parsed<T> = { state: 'absent' } | { state: 'ok'; value: T } | Bad;

interface DirOk { ok: true; exists: boolean; ids: Array<[string, number, number]> }
type DirWalk = DirOk | { ok: false; kind: 'invalid' | 'unreadable'; cause: string; at: string };

type FileRead =
  | { state: 'absent' }
  | { state: 'ok'; text: string; sig: string }
  | { state: 'invalid' | 'unreadable'; cause: string };

interface ParsedAudit { lines: TransitionLine[]; torn: boolean; lastLine: TransitionLine | null }

interface CommitState {
  failures: number;
  nextAttemptAt: number;
  capSince: number | null;
  breakerOpen: boolean;
  lastAttemptAt: number;
  hostSig: string | null;
  lastError: string | null;
  attempts: number;
}

interface History {
  committed: Map<number, Map<string, TransitionLine>>;
  intents: Map<string, TransitionLine>;
  maxCommittedSeq: number;
  retired: Set<string>;
}

interface EngineMemory extends History {
  /** The last finalized state read or written in this process (requiredSinceBoot + flag witness). */
  lastSeen: StateSummary | null;
  active: Map<string, PolicyDegradation>;
  commit: CommitState;
  auditMemo: { sig: string; parsed: ParsedAudit } | null;
}

interface Snapshot {
  root: string;
  machineWalk: DirWalk;
  localWalk: DirWalk;
  policy: Parsed<PolicyFile>;
  marker: Parsed<MarkerFile>;
  unenroll: Parsed<UnenrollFile>;
  versions: number[];
  versionsProblem: Bad | null;
  head: Parsed<Observation>;
  audit: { state: 'absent' } | { state: 'ok'; parsed: ParsedAudit } | Bad;
  hostSig: string;
}

interface EvalCtx {
  write: boolean;
  nowMs: number;
  key: string;
  mem: EngineMemory | undefined;
  reporter: PolicyDegradationReporter | undefined;
  conditions: PolicyDegradation[];
}

// ── Small helpers ──────────────────────────────────────────────────────

function errCode(err: unknown): string {
  const c = (err as { code?: unknown })?.code;
  return typeof c === 'string' ? c : (err instanceof Error ? err.message : String(err));
}

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function exactKeys(obj: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const k of Object.keys(obj)) if (!keys.includes(k)) return `extra-key: ${k}`;
  for (const k of keys) if (!(k in obj)) return `missing-key: ${k}`;
  return null;
}

function text(v: unknown): v is string {
  return typeof v === 'string' && v.length <= TEXT_MAX;
}

function nonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function cursor(v: unknown): v is number | null {
  return v === null || nonNegInt(v);
}

function range(v: unknown): v is MissingRange | null {
  if (v === null) return true;
  if (!isObj(v) || exactKeys(v, ['fromSeq', 'toSeq'])) return false;
  return nonNegInt(v.fromSeq) && nonNegInt(v.toSeq) && v.fromSeq <= v.toSeq;
}

const MODES: readonly ObservationMode[] = ['required', 'unenrolled', 'policy-only'];
const TRANSITIONS: readonly TransitionKind[] = ['latch', 'unenroll', 'catch-up-set', 'catch-up-gap', 'full-resync-clear'];

function capRetired(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const g of list) if (!seen.has(g)) { seen.add(g); out.push(g); }
  return out.length > RETIRED_GENERATIONS_CAP ? out.slice(out.length - RETIRED_GENERATIONS_CAP) : out;
}

function pendingKindOf(t: TransitionKind): PendingTransition {
  return t === 'latch' ? 'latch' : t === 'unenroll' ? 'unenroll' : 'catch-up';
}

// ── Schema validation (closed schemas: extra keys are invalid) ─────────

function parseJson(raw: string): { ok: true; value: Record<string, unknown> } | { ok: false; cause: string } {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return { ok: false, cause: 'not-json' }; }
  if (!isObj(v)) return { ok: false, cause: 'not-an-object' };
  return { ok: true, value: v };
}

function validatePolicy(o: Record<string, unknown>): string | null {
  const k = exactKeys(o, ['schema', 'pairing', 'relay', 'reason', 'setAt']);
  if (k) return k;
  if (o.schema !== 1) return 'unknown-schema';
  if (o.pairing !== 'refuse' && o.pairing !== 'allow') return 'bad-value: pairing';
  if (o.relay !== 'never-acquire' && o.relay !== 'allow') return 'bad-value: relay';
  if (!text(o.reason)) return 'bad-value: reason';
  if (!text(o.setAt)) return 'bad-value: setAt';
  return null;
}

function validateMarker(o: Record<string, unknown>): string | null {
  const k = exactKeys(o, ['schema', 'generation', 'enrolledAt', 'by']);
  if (k) return k;
  if (o.schema !== 1) return 'unknown-schema';
  if (typeof o.generation !== 'string' || !HEX32.test(o.generation)) return 'bad-value: generation';
  if (!text(o.enrolledAt)) return 'bad-value: enrolledAt';
  if (!text(o.by)) return 'bad-value: by';
  return null;
}

function validateUnenroll(o: Record<string, unknown>): string | null {
  const k = exactKeys(o, ['schema', 'generation', 'at', 'by', 'goId']);
  if (k) return k;
  if (o.schema !== 1) return 'unknown-schema';
  if (typeof o.generation !== 'string' || !HEX32.test(o.generation)) return 'bad-value: generation';
  if (!text(o.at)) return 'bad-value: at';
  if (!text(o.by)) return 'bad-value: by';
  if (!text(o.goId)) return 'bad-value: goId';
  return null;
}

const OBSERVATION_KEYS = [
  'schema', 'seq', 'transitionId', 'transition', 'mode', 'generation', 'since', 'markerByText',
  'retiredGenerations', 'replicationCatchUpRequired', 'replicationMainCursor',
  'replicationRevocationCursor', 'replicationMissingRange',
] as const;

function validateObservation(o: Record<string, unknown>, expectedSeq: number): string | null {
  const k = exactKeys(o, OBSERVATION_KEYS);
  if (k) return k;
  if (o.schema !== 1) return 'unknown-schema';
  if (o.seq !== expectedSeq) return 'seq-mismatch';
  if (typeof o.transitionId !== 'string' || !HEX32.test(o.transitionId)) return 'bad-value: transitionId';
  if (!TRANSITIONS.includes(o.transition as TransitionKind)) return 'bad-value: transition';
  if (!MODES.includes(o.mode as ObservationMode)) return 'bad-value: mode';
  if (o.mode === 'policy-only') {
    if (o.generation !== null) return 'bad-value: generation';
  } else if (typeof o.generation !== 'string' || !HEX32.test(o.generation)) return 'bad-value: generation';
  if (!text(o.since)) return 'bad-value: since';
  if (o.markerByText !== null && !text(o.markerByText)) return 'bad-value: markerByText';
  const r = o.retiredGenerations;
  if (!Array.isArray(r) || r.length > RETIRED_GENERATIONS_CAP || !r.every(g => typeof g === 'string' && HEX32.test(g))
    || new Set(r).size !== r.length) return 'bad-value: retiredGenerations';
  if (typeof o.replicationCatchUpRequired !== 'boolean') return 'bad-value: replicationCatchUpRequired';
  if (!cursor(o.replicationMainCursor)) return 'bad-value: replicationMainCursor';
  if (!cursor(o.replicationRevocationCursor)) return 'bad-value: replicationRevocationCursor';
  if (!range(o.replicationMissingRange)) return 'bad-value: replicationMissingRange';
  return null;
}

function parseAuditLine(raw: string): TransitionLine | null {
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!isObj(v)) return null;
  if (v.v !== 1 || (v.kind !== 'intent' && v.kind !== 'committed')) return null;
  if (!nonNegInt(v.seq) || v.seq < 1) return null;
  if (typeof v.transitionId !== 'string' || !HEX32.test(v.transitionId)) return null;
  if (!TRANSITIONS.includes(v.transition as TransitionKind)) return null;
  if (!MODES.includes(v.mode as ObservationMode)) return null;
  if (v.generation !== null && (typeof v.generation !== 'string' || !HEX32.test(v.generation))) return null;
  if (typeof v.catchUp !== 'boolean') return null;
  if (!cursor(v.mainCursor) || !cursor(v.revocationCursor) || !range(v.missingRange)) return null;
  if (!Array.isArray(v.retires) || !v.retires.every(g => typeof g === 'string' && HEX32.test(g))) return null;
  const optText = (x: unknown) => x === null || text(x);
  if (!optText(v.markerByText) || !optText(v.unenrollByText) || !optText(v.goId)) return null;
  if (v.previousMode !== null && !MODES.includes(v.previousMode as ObservationMode)) return null;
  if (v.previousGeneration !== null && (typeof v.previousGeneration !== 'string' || !HEX32.test(v.previousGeneration))) return null;
  if (typeof v.at !== 'string') return null;
  return v as unknown as TransitionLine;
}

function parseAudit(raw: string): ParsedAudit {
  const segments = raw.split('\n');
  const endsWithNewline = raw.length === 0 || raw.endsWith('\n');
  // The final segment after the last '\n' is '' when the file ends cleanly; otherwise it is torn.
  const tail = segments.pop() ?? '';
  let torn = !endsWithNewline && tail.length > 0;
  const lines: TransitionLine[] = [];
  let lastLine: TransitionLine | null = null;
  const nonEmpty = segments.filter(s => s.trim().length > 0);
  for (let i = 0; i < nonEmpty.length; i++) {
    const line = parseAuditLine(nonEmpty[i]);
    if (line) {
      lines.push(line);
      lastLine = line;
    } else if (i === nonEmpty.length - 1 && !torn) {
      // An unparseable final line is a torn write: report it, use the line before it.
      torn = true;
    }
  }
  return { lines, torn, lastLine };
}

// ── Path integrity (Node has no openat) ────────────────────────────────

function resolveRoot(stateDir: string): { ok: true; root: string } | { ok: false; cause: string } {
  try {
    return { ok: true, root: fs.realpathSync.native(stateDir) };
  } catch (err) {
    const code = errCode(err);
    if (code === 'ENOENT') return { ok: true, root: path.resolve(stateDir) };
    return { ok: false, cause: code };
  }
}

/** lstat every component from root to the folder: each must be a real directory or (from some point on) absent. */
function walkDirs(root: string, parts: readonly string[]): DirWalk {
  const ids: Array<[string, number, number]> = [];
  const chain = [root];
  for (const p of parts) chain.push(path.join(chain[chain.length - 1], p));
  for (const p of chain) {
    let st: fs.Stats;
    try {
      st = fs.lstatSync(p);
    } catch (err) {
      const code = errCode(err);
      if (code === 'ENOENT') return { ok: true, exists: false, ids };
      if (code === 'ENOTDIR') return { ok: false, kind: 'invalid', cause: 'non-directory-parent', at: p };
      if (code === 'ELOOP') return { ok: false, kind: 'invalid', cause: 'symlink', at: p };
      return { ok: false, kind: 'unreadable', cause: code, at: p };
    }
    if (st.isSymbolicLink()) return { ok: false, kind: 'invalid', cause: 'symlink', at: p };
    if (!st.isDirectory()) return { ok: false, kind: 'invalid', cause: 'not-a-directory', at: p };
    ids.push([p, st.dev, st.ino]);
  }
  return { ok: true, exists: true, ids };
}

function sameWalk(a: DirOk, b: DirWalk): boolean {
  if (!b.ok || b.exists !== a.exists || b.ids.length !== a.ids.length) return false;
  return a.ids.every(([p, d, i], n) => b.ids[n][0] === p && b.ids[n][1] === d && b.ids[n][2] === i);
}

const O_NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;
const O_NONBLOCK = fs.constants.O_NONBLOCK ?? 0;

/**
 * Read one file with path integrity: lstat the chain, open O_NOFOLLOW, fstat, lstat the chain
 * again, compare device+inode everywhere, and confirm the real path is the expected one.
 * Descriptors are always closed.
 */
function readSecure(root: string, parts: readonly string[], name: string, maxBytes: number, hooks?: PolicyTestHooks): FileRead {
  const w1 = walkDirs(root, parts);
  if (!w1.ok) return { state: w1.kind, cause: `${w1.cause} at ${w1.at}` };
  if (!w1.exists) return { state: 'absent' };
  const dir = path.join(root, ...parts);
  const file = path.join(dir, name);
  let lst: fs.Stats;
  try {
    lst = fs.lstatSync(file);
  } catch (err) {
    const code = errCode(err);
    if (code === 'ENOENT') {
      return sameWalk(w1, walkDirs(root, parts)) ? { state: 'absent' } : { state: 'invalid', cause: 'parent-changed-during-read' };
    }
    if (code === 'ENOTDIR') return { state: 'invalid', cause: 'non-directory-parent' };
    return { state: 'unreadable', cause: code };
  }
  if (lst.isSymbolicLink()) return { state: 'invalid', cause: 'symlink' };
  if (!lst.isFile()) return { state: 'invalid', cause: 'not-a-regular-file' };
  if (lst.size > maxBytes) return { state: 'invalid', cause: 'too-large' };
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
    const fst = fs.fstatSync(fd);
    if (!fst.isFile() || fst.dev !== lst.dev || fst.ino !== lst.ino) return { state: 'invalid', cause: 'changed-during-read' };
    if (fst.size > maxBytes) return { state: 'invalid', cause: 'too-large' };
    const buf = Buffer.alloc(fst.size);
    let off = 0;
    while (off < buf.length) {
      const n = fs.readSync(fd, buf, off, buf.length - off, off);
      if (n <= 0) break;
      off += n;
    }
    hooks?.betweenWalks?.(file);
    if (!sameWalk(w1, walkDirs(root, parts))) return { state: 'invalid', cause: 'parent-changed-during-read' };
    let lst2: fs.Stats;
    try { lst2 = fs.lstatSync(file); } catch { return { state: 'invalid', cause: 'changed-during-read' }; }
    if (lst2.isSymbolicLink() || lst2.dev !== fst.dev || lst2.ino !== fst.ino) return { state: 'invalid', cause: 'changed-during-read' };
    let real: string;
    try { real = fs.realpathSync.native(file); } catch (err) { return { state: 'unreadable', cause: errCode(err) }; }
    if (real !== file) return { state: 'invalid', cause: 'outside-expected-folder' };
    return { state: 'ok', text: buf.subarray(0, off).toString('utf8'), sig: `${fst.dev}:${fst.ino}:${fst.size}:${fst.mtimeMs}` };
  } catch (err) {
    const code = errCode(err);
    if (code === 'ELOOP' || code === 'EMLINK') return { state: 'invalid', cause: 'symlink' };
    return { state: 'unreadable', cause: code };
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: close of a read-only descriptor */ }
    }
  }
}

function readParsed<T>(
  root: string, parts: readonly string[], name: string,
  validate: (o: Record<string, unknown>) => string | null, hooks?: PolicyTestHooks,
): Parsed<T> {
  const file = path.join(root, ...parts, name);
  const r = readSecure(root, parts, name, HOST_FILE_MAX_BYTES, hooks);
  if (r.state === 'absent') return r;
  if (r.state !== 'ok') return { state: r.state, cause: r.cause, file };
  const j = parseJson(r.text);
  if (!j.ok) return { state: 'invalid', cause: j.cause, file };
  const bad = validate(j.value);
  if (bad) return { state: 'invalid', cause: bad, file };
  return { state: 'ok', value: j.value as unknown as T };
}

function fsyncDir(dir: string): void {
  if (process.platform === 'win32') return;
  const fd = fs.openSync(dir, fs.constants.O_RDONLY | O_NOFOLLOW);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function hostSignature(root: string): string {
  const dir = path.join(root, ...MACHINE_POLICY_DIR_PARTS);
  return HOST_FILES.map(f => {
    try {
      const st = fs.lstatSync(path.join(dir, f));
      return `${f}=${st.ino}:${st.size}:${st.mtimeMs}`;
    } catch (err) {
      return `${f}=${errCode(err)}`;
    }
  }).join('|');
}

/** Never-enrolled fast path: both folders absent or real directories holding none of the five files. */
function fastPathClear(root: string): boolean {
  const check = (parts: readonly string[], names: (n: string) => boolean): boolean => {
    const w = walkDirs(root, parts);
    if (!w.ok) return false;
    if (!w.exists) return true;
    let entries: string[];
    try { entries = fs.readdirSync(path.join(root, ...parts)); } catch { return false; }
    return !entries.some(names);
  };
  return check(MACHINE_POLICY_DIR_PARTS, n => (HOST_FILES as readonly string[]).includes(n))
    && check(MACHINE_LOCAL_STATE_DIR_PARTS, n => n === AUDIT_FILE || OBSERVATION_FILE_RE.test(n));
}

// ── Summaries ──────────────────────────────────────────────────────────

function summaryOfObservation(o: Observation): StateSummary {
  return {
    seq: o.seq, transitionId: o.transitionId, mode: o.mode, generation: o.generation,
    markerByText: o.markerByText, retired: [...o.retiredGenerations], catchUp: o.replicationCatchUpRequired,
    mainCursor: o.replicationMainCursor, revocationCursor: o.replicationRevocationCursor,
    missingRange: o.replicationMissingRange,
  };
}

function summaryOfLine(l: TransitionLine, retired: Iterable<string>): StateSummary {
  return {
    seq: l.seq, transitionId: l.transitionId, mode: l.mode, generation: l.generation, markerByText: l.markerByText,
    retired: capRetired([...retired]), catchUp: l.catchUp, mainCursor: l.mainCursor,
    revocationCursor: l.revocationCursor, missingRange: l.missingRange,
  };
}

function draftFrom(base: StateSummary | null, nowIso: string, transition: TransitionKind): Draft {
  return {
    transition,
    mode: base?.mode ?? 'policy-only',
    generation: base?.generation ?? null,
    since: nowIso,
    markerByText: base?.markerByText ?? null,
    retiredGenerations: capRetired(base?.retired ?? []),
    replicationCatchUpRequired: base?.catchUp ?? false,
    replicationMainCursor: base?.mainCursor ?? null,
    replicationRevocationCursor: base?.revocationCursor ?? null,
    replicationMissingRange: base?.missingRange ?? null,
  };
}

function catchUpView(s: StateSummary | null): CatchUpView {
  return {
    replicationCatchUpRequired: s?.catchUp ?? false,
    replicationMainCursor: s?.mainCursor ?? null,
    replicationRevocationCursor: s?.revocationCursor ?? null,
    replicationMissingRange: s?.missingRange ?? null,
  };
}

function emptyHistory(): History {
  return { committed: new Map(), intents: new Map(), maxCommittedSeq: 0, retired: new Set() };
}

function addLine(h: History, l: TransitionLine): void {
  if (l.kind === 'intent') {
    if (!h.intents.has(l.transitionId)) h.intents.set(l.transitionId, l);
    return;
  }
  let bySeq = h.committed.get(l.seq);
  if (!bySeq) { bySeq = new Map(); h.committed.set(l.seq, bySeq); }
  if (!bySeq.has(l.transitionId)) bySeq.set(l.transitionId, l);
  if (l.seq > h.maxCommittedSeq) h.maxCommittedSeq = l.seq;
  for (const g of l.retires) h.retired.add(g);
}

function lastCommitted(h: History): TransitionLine | null {
  const m = h.committed.get(h.maxCommittedSeq);
  if (!m) return null;
  return m.values().next().value ?? null;
}

// ── Degradation text ───────────────────────────────────────────────────

type ConditionKey =
  | 'invalid' | 'unreadable' | 'unenroll-with-marker' | 'stale-unenroll' | 'replayed-marker'
  | 'required-missing' | 'marker-removed' | 'observation-missing' | 'observation-stale'
  | 'observation-forged' | 'write-failed' | 'write-breaker' | 'audit-torn-line';

const IMPACT: Record<ConditionKey, string> = {
  'invalid': 'A machine pairing-policy file is malformed or not a plain file, so this machine refuses pairing and keeps the agent relay closed.',
  'unreadable': 'A machine pairing-policy file cannot be read, so this machine refuses pairing and keeps the agent relay closed.',
  'unenroll-with-marker': 'An unenrollment was requested while the enrollment marker is still present; the marker must be removed first. Pairing stays refused.',
  'stale-unenroll': 'An unenrollment file names an enrollment that is not the current one; it is ignored.',
  'replayed-marker': 'An enrollment marker from an earlier, ended enrollment was put back; re-enrolling needs a new generation. Pairing stays refused.',
  'required-missing': 'This machine is enrolled but its pairing policy file is missing, so pairing is refused and the relay stays closed.',
  'marker-removed': 'The enrollment marker was removed without an unenrollment, so this machine stays refused.',
  'observation-missing': 'The record that this machine is enrolled is missing although the machine remembers the enrollment. Pairing stays refused.',
  'observation-stale': 'The newest enrollment record is older than the audit says it should be (a newer record was removed). Pairing stays refused.',
  'observation-forged': 'An enrollment record appeared that no recorded transition explains. It is kept as evidence and pairing stays refused.',
  'write-failed': 'This machine could not record a pairing-policy change, so it stays refused until the write succeeds.',
  'write-breaker': 'Recording a pairing-policy change has failed for over an hour; retries are paused and this machine stays refused.',
  'audit-torn-line': 'The last line of the pairing-policy audit is incomplete; the line before it is used.',
};

function condition(key: ConditionKey, detail: string): PolicyDegradation {
  return {
    key: `machinePolicy:${key}`,
    dedupeKey: `machinePolicy:${key}|${detail}`,
    severity: 'security',
    feature: 'Threadline.machinePolicy',
    primary: 'Machine-local pairing policy read and enforced',
    fallback: 'Pairing refused and the agent relay withheld on this machine',
    reason: `${key}: ${detail}`,
    impact: IMPACT[key],
  };
}

// ── The engine ─────────────────────────────────────────────────────────

const BLANK_CATCHUP: CatchUpView = {
  replicationCatchUpRequired: false, replicationMainCursor: null,
  replicationRevocationCursor: null, replicationMissingRange: null,
};

type CommitOutcome =
  | { ok: true; observation: Observation }
  | { ok: false; why: 'backoff' | 'lost-race' | 'failed' | 'uncommitted' };

/**
 * One engine is one process's view. The module functions use a default engine; tests create
 * several engines on one state directory to stand in for overlapping processes, and a fresh
 * engine to stand in for a restart.
 */
export class PairingPolicyEngine {
  private readonly now: () => number;
  private readonly reporter: PolicyDegradationReporter | undefined;
  private readonly hooks: PolicyTestHooks | undefined;
  private readonly memory = new Map<string, EngineMemory>();

  constructor(opts: PairingPolicyEngineOptions = {}) {
    this.now = opts.now ?? (() => Date.now());
    this.reporter = opts.reporter;
    this.hooks = opts.testHooks;
  }

  /** Pure: never writes, never creates a folder. Pending transitions read as refuse. */
  peek(stateDir: string, call: PolicyCallOptions = {}): PairingPolicyResult {
    return this.evaluate(stateDir, false, call);
  }

  /** The only writer. Use inside the server process only. */
  enforce(stateDir: string, call: PolicyCallOptions = {}): PairingPolicyResult {
    return this.evaluate(stateDir, true, call);
  }

  /** The single "restricted" predicate (pure). */
  isHostRestricted(stateDir: string): boolean {
    return describeRestriction(this.safePeek(stateDir)).restricted;
  }

  commitState(stateDir: string): CommitStateView {
    const m = this.memory.get(path.resolve(stateDir));
    if (!m) return { failures: 0, nextAttemptAt: null, breakerOpen: false, lastError: null, attempts: 0 };
    return {
      failures: m.commit.failures,
      nextAttemptAt: m.commit.failures ? (m.commit.breakerOpen ? m.commit.lastAttemptAt + COMMIT_BREAKER_PROBE_MS : m.commit.nextAttemptAt) : null,
      breakerOpen: m.commit.breakerOpen,
      lastError: m.commit.lastError,
      attempts: m.commit.attempts,
    };
  }

  /**
   * Record that this host refused a replicated grant. Commits the flag (one transition per
   * episode) BEFORE the caller may acknowledge the record or advance a cursor. `ok: false` means the
   * record must not be acknowledged; retry under the commit backoff.
   */
  setReplicationCatchUpRequired(
    stateDir: string,
    info: { mainCursor?: number | null; revocationCursor?: number | null } = {},
    call: PolicyCallOptions = {},
  ): CatchUpCommitResult {
    if (info.mainCursor !== undefined && !cursor(info.mainCursor)) throw new TypeError('mainCursor must be a non-negative integer or null');
    if (info.revocationCursor !== undefined && !cursor(info.revocationCursor)) throw new TypeError('revocationCursor must be a non-negative integer or null');
    return this.commitCatchUp(stateDir, call, 'catch-up-set', (base, draft) => {
      if (base?.catchUp) return null;
      draft.replicationCatchUpRequired = true;
      if (info.mainCursor !== undefined) draft.replicationMainCursor = info.mainCursor;
      if (info.revocationCursor !== undefined) draft.replicationRevocationCursor = info.revocationCursor;
      return draft;
    });
  }

  /**
   * Record a retention gap: sets the flag, merges the missing range into the ONE stored range, and
   * moves the revocation cursor (normally to the oldest retained record).
   */
  recordCatchUpGap(
    stateDir: string,
    gap: { fromSeq: number; toSeq: number; revocationCursor: number; mainCursor?: number | null },
    call: PolicyCallOptions = {},
  ): CatchUpCommitResult {
    if (!nonNegInt(gap.fromSeq) || !nonNegInt(gap.toSeq) || gap.fromSeq > gap.toSeq) throw new TypeError('gap must have 0 <= fromSeq <= toSeq');
    if (!nonNegInt(gap.revocationCursor)) throw new TypeError('revocationCursor must be a non-negative integer');
    if (gap.mainCursor !== undefined && !cursor(gap.mainCursor)) throw new TypeError('mainCursor must be a non-negative integer or null');
    return this.commitCatchUp(stateDir, call, 'catch-up-gap', (base, draft) => {
      const prev = base?.missingRange ?? null;
      const merged: MissingRange = prev
        ? { fromSeq: Math.min(prev.fromSeq, gap.fromSeq), toSeq: Math.max(prev.toSeq, gap.toSeq) }
        : { fromSeq: gap.fromSeq, toSeq: gap.toSeq };
      const mainCursor = gap.mainCursor !== undefined ? gap.mainCursor : (base?.mainCursor ?? null);
      if (base?.catchUp && prev && prev.fromSeq === merged.fromSeq && prev.toSeq === merged.toSeq
        && base.revocationCursor === gap.revocationCursor && base.mainCursor === mainCursor) return null;
      draft.replicationCatchUpRequired = true;
      draft.replicationMissingRange = merged;
      draft.replicationRevocationCursor = gap.revocationCursor;
      draft.replicationMainCursor = mainCursor;
      return draft;
    });
  }

  /** Clear the catch-up flag. Only a completed full pairing resync may do this, proven by its token. */
  clearAfterFullResync(stateDir: string, token: FullResyncToken, call: PolicyCallOptions = {}): CatchUpCommitResult {
    if (!isObj(token) || exactKeys(token as unknown as Record<string, unknown>, ['kind', 'resyncId', 'mainCursor', 'pinStateDurable', 'cursorDurable'])
      || token.kind !== FULL_RESYNC_TOKEN_KIND || typeof token.resyncId !== 'string' || token.resyncId.length === 0
      || !nonNegInt(token.mainCursor) || token.pinStateDurable !== true || token.cursorDurable !== true) {
      throw new TypeError('clearAfterFullResync requires a full-pairing-resync completion token');
    }
    return this.commitCatchUp(stateDir, call, 'full-resync-clear', (base, draft) => {
      if (!base?.catchUp) return null;
      draft.replicationCatchUpRequired = false;
      draft.replicationMissingRange = null;
      draft.replicationRevocationCursor = null;
      draft.replicationMainCursor = token.mainCursor;
      return draft;
    });
  }

  /** Simulates a process restart for this engine (drops all in-memory witnesses). */
  forgetProcessMemory(stateDir?: string): void {
    if (stateDir === undefined) this.memory.clear();
    else this.memory.delete(path.resolve(stateDir));
  }

  // ── internals ──

  private safePeek(stateDir: string): PairingPolicyResult | null {
    try { return this.peek(stateDir); } catch { return null; }
  }

  private memoryFor(key: string): EngineMemory {
    let m = this.memory.get(key);
    if (!m) {
      m = {
        ...emptyHistory(), lastSeen: null, active: new Map(), auditMemo: null,
        commit: { failures: 0, nextAttemptAt: 0, capSince: null, breakerOpen: false, lastAttemptAt: 0, hostSig: null, lastError: null, attempts: 0 },
      };
      this.memory.set(key, m);
    }
    return m;
  }

  private readAudit(root: string, mem: EngineMemory | undefined): Snapshot['audit'] {
    const parts = MACHINE_LOCAL_STATE_DIR_PARTS;
    const file = path.join(root, ...parts, AUDIT_FILE);
    if (mem?.auditMemo) {
      // Bounded read: re-parse only when the file's identity, size or mtime changed.
      const w = walkDirs(root, parts);
      if (w.ok && w.exists) {
        try {
          const st = fs.lstatSync(file);
          if (st.isFile() && `${st.dev}:${st.ino}:${st.size}:${st.mtimeMs}` === mem.auditMemo.sig) {
            return { state: 'ok', parsed: mem.auditMemo.parsed };
          }
        } catch { /* @silent-fallback-ok: fall through to the full read, which classifies the error */ }
      }
    }
    const r = readSecure(root, parts, AUDIT_FILE, AUDIT_MAX_BYTES, this.hooks);
    if (r.state === 'absent') return r;
    if (r.state !== 'ok') return { state: r.state, cause: r.cause, file };
    const parsed = parseAudit(r.text);
    if (mem) mem.auditMemo = { sig: r.sig, parsed };
    return { state: 'ok', parsed };
  }

  private snapshot(root: string, mem: EngineMemory | undefined): Snapshot {
    const machineWalk = walkDirs(root, MACHINE_POLICY_DIR_PARTS);
    const localWalk = walkDirs(root, MACHINE_LOCAL_STATE_DIR_PARTS);
    const policy = readParsed<PolicyFile>(root, MACHINE_POLICY_DIR_PARTS, POLICY_FILE, validatePolicy, this.hooks);
    const marker = readParsed<MarkerFile>(root, MACHINE_POLICY_DIR_PARTS, MARKER_FILE, validateMarker, this.hooks);
    const unenroll = readParsed<UnenrollFile>(root, MACHINE_POLICY_DIR_PARTS, UNENROLL_FILE, validateUnenroll, this.hooks);
    let versions: number[] = [];
    let versionsProblem: Bad | null = null;
    const localDir = path.join(root, ...MACHINE_LOCAL_STATE_DIR_PARTS);
    if (localWalk.ok && localWalk.exists) {
      try {
        versions = fs.readdirSync(localDir)
          .map(n => OBSERVATION_FILE_RE.exec(n))
          .filter((m): m is RegExpExecArray => !!m)
          .map(m => Number(m[1]))
          .filter(n => Number.isSafeInteger(n))
          .sort((a, b) => a - b);
      } catch (err) {
        versionsProblem = { state: 'unreadable', cause: errCode(err), file: localDir };
      }
    }
    let head: Parsed<Observation> = { state: 'absent' };
    if (versions.length) head = this.readObservation(root, versions[versions.length - 1]);
    return {
      root, machineWalk, localWalk, policy, marker, unenroll, versions, versionsProblem, head,
      audit: this.readAudit(root, mem), hostSig: hostSignature(root),
    };
  }

  private readObservation(root: string, seq: number): Parsed<Observation> {
    return readParsed<Observation>(root, MACHINE_LOCAL_STATE_DIR_PARTS, observationFileName(seq), o => validateObservation(o, seq), this.hooks);
  }

  /** History = in-memory committed history (survives audit deletion) ∪ the current audit file. */
  private history(ctx: EvalCtx, snap: Snapshot): History {
    const lines = snap.audit.state === 'ok' ? snap.audit.parsed.lines : [];
    if (ctx.write && ctx.mem) {
      for (const l of lines) addLine(ctx.mem, l);
      return ctx.mem;
    }
    const h = emptyHistory();
    if (ctx.mem) {
      for (const [seq, m] of ctx.mem.committed) h.committed.set(seq, new Map(m));
      for (const [k, v] of ctx.mem.intents) h.intents.set(k, v);
      h.maxCommittedSeq = ctx.mem.maxCommittedSeq;
      for (const g of ctx.mem.retired) h.retired.add(g);
    }
    for (const l of lines) addLine(h, l);
    return h;
  }

  /** The state immediately before `head`: version N-1, else the newest committed line below N. */
  private previousState(root: string, head: Observation, hist: History): StateSummary | null | 'invalid' {
    if (head.seq > 1) {
      const p = this.readObservation(root, head.seq - 1);
      if (p.state === 'ok') return summaryOfObservation(p.value);
      if (p.state !== 'absent') return 'invalid';
    }
    let best: TransitionLine | null = null;
    for (const [seq, m] of hist.committed) {
      if (seq < head.seq && (!best || seq > best.seq)) best = m.values().next().value ?? null;
    }
    return best ? summaryOfLine(best, hist.retired) : null;
  }

  /** Is an unfinalized head a legal transition from its predecessor? Returns null when legal, else why not. */
  private illegalHeadReason(head: Observation, prev: StateSummary | null | 'invalid', snap: Snapshot, hist: History): string | null {
    if (prev === 'invalid') return 'predecessor-invalid';
    const intent = hist.intents.get(head.transitionId);
    if (!intent || intent.seq !== head.seq || intent.transition !== head.transition
      || intent.mode !== head.mode || intent.generation !== head.generation) return 'no-matching-intent';
    if (prev) {
      for (const g of prev.retired) if (!head.retiredGenerations.includes(g) && prev.retired.length < RETIRED_GENERATIONS_CAP) return 'retired-shrank';
    }
    const prevCatchUp = prev?.catchUp ?? false;
    const marker = snap.marker.state === 'ok' ? snap.marker.value : null;
    const unenroll = snap.unenroll.state === 'ok' ? snap.unenroll.value : null;
    switch (head.transition) {
      case 'latch':
        if (head.mode !== 'required' || !marker || marker.generation !== head.generation) return 'latch-without-marker';
        if (prev?.mode === 'required' && prev.generation && prev.generation !== head.generation
          && !head.retiredGenerations.includes(prev.generation)) return 'replaced-generation-not-retired';
        if (prevCatchUp && !head.replicationCatchUpRequired) return 'catch-up-dropped';
        return null;
      case 'unenroll':
        if (head.mode !== 'unenrolled' || !head.generation) return 'bad-unenroll-mode';
        if (!unenroll || unenroll.generation !== head.generation) return 'unenroll-without-file';
        if (!prev || prev.mode !== 'required' || prev.generation !== head.generation) return 'unenroll-not-from-required';
        if (!head.retiredGenerations.includes(head.generation)) return 'unenrolled-generation-not-retired';
        if (prevCatchUp && !head.replicationCatchUpRequired) return 'catch-up-dropped';
        return null;
      case 'catch-up-set':
      case 'catch-up-gap':
        if (!head.replicationCatchUpRequired) return 'catch-up-not-set';
        if (head.mode !== (prev?.mode ?? 'policy-only') || head.generation !== (prev?.generation ?? null)) return 'catch-up-changed-mode';
        return null;
      case 'full-resync-clear':
        if (head.replicationCatchUpRequired) return 'clear-left-flag';
        if (head.mode !== (prev?.mode ?? 'policy-only') || head.generation !== (prev?.generation ?? null)) return 'clear-changed-mode';
        return null;
      default:
        return 'unknown-transition';
    }
  }

  // ── commit-retry bookkeeping ──

  private canAttempt(mem: EngineMemory, nowMs: number, hostSig: string): boolean {
    const cs = mem.commit;
    if (cs.failures === 0) return true;
    if (cs.hostSig !== null && cs.hostSig !== hostSig) { this.resetCommit(mem); return true; }
    if (cs.breakerOpen) return nowMs >= cs.lastAttemptAt + COMMIT_BREAKER_PROBE_MS;
    return nowMs >= cs.nextAttemptAt;
  }

  private onCommitFailure(mem: EngineMemory, nowMs: number, hostSig: string, err: unknown): void {
    const cs = mem.commit;
    cs.failures += 1;
    cs.lastAttemptAt = nowMs;
    cs.hostSig = hostSig;
    cs.lastError = errCode(err);
    const idx = Math.min(cs.failures - 1, COMMIT_BACKOFF_MS.length - 1);
    cs.nextAttemptAt = nowMs + COMMIT_BACKOFF_MS[idx];
    if (cs.failures >= COMMIT_BACKOFF_MS.length) {
      if (cs.capSince === null) cs.capSince = nowMs;
      if (nowMs - cs.capSince >= COMMIT_BREAKER_AFTER_MS) cs.breakerOpen = true;
    }
  }

  private resetCommit(mem: EngineMemory): void {
    const attempts = mem.commit.attempts;
    mem.commit = { failures: 0, nextAttemptAt: 0, capSince: null, breakerOpen: false, lastAttemptAt: 0, hostSig: null, lastError: null, attempts };
  }

  // ── writes ──

  private ensureLocalDir(root: string): void {
    let parent = root;
    for (const part of MACHINE_LOCAL_STATE_DIR_PARTS) {
      const p = path.join(parent, part);
      let st: fs.Stats | null = null;
      try { st = fs.lstatSync(p); } catch (err) { if (errCode(err) !== 'ENOENT') throw err; }
      if (st === null) {
        fs.mkdirSync(p, { mode: 0o700 });
        fsyncDir(parent);
      } else if (st.isSymbolicLink() || !st.isDirectory()) {
        throw Object.assign(new Error(`not a real directory: ${p}`), { code: 'ENOTDIR' });
      }
      parent = p;
    }
  }

  private appendAuditLine(root: string, line: TransitionLine): void {
    const localDir = path.join(root, ...MACHINE_LOCAL_STATE_DIR_PARTS);
    const file = path.join(localDir, AUDIT_FILE);
    let existed = true;
    try { fs.lstatSync(file); } catch (err) { if (errCode(err) === 'ENOENT') existed = false; else throw err; }
    const fd = fs.openSync(file, fs.constants.O_RDWR | fs.constants.O_APPEND | fs.constants.O_CREAT | O_NOFOLLOW, 0o600);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile()) throw Object.assign(new Error('audit is not a regular file'), { code: 'EINVAL' });
      let prefix = '';
      if (st.size > 0) {
        const last = Buffer.alloc(1);
        fs.readSync(fd, last, 0, 1, st.size - 1);
        if (last[0] !== 0x0a) prefix = '\n';
      }
      const buf = Buffer.from(`${prefix}${JSON.stringify(line)}\n`, 'utf8');
      let off = 0;
      while (off < buf.length) off += fs.writeSync(fd, buf, off, buf.length - off);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (!existed) fsyncDir(localDir);
  }

  private lineFor(kind: 'intent' | 'committed', seq: number, tid: string, d: Draft, extra: {
    retires: string[]; previousMode: ObservationMode | null; previousGeneration: string | null;
    unenrollByText: string | null; goId: string | null;
  }, nowIso: string): TransitionLine {
    return {
      v: 1, kind, seq, transitionId: tid, transition: d.transition, mode: d.mode, generation: d.generation,
      catchUp: d.replicationCatchUpRequired, mainCursor: d.replicationMainCursor,
      revocationCursor: d.replicationRevocationCursor, missingRange: d.replicationMissingRange,
      markerByText: d.markerByText, retires: extra.retires, previousMode: extra.previousMode,
      previousGeneration: extra.previousGeneration, unenrollByText: extra.unenrollByText, goId: extra.goId, at: nowIso,
    };
  }

  /** Append the missing `committed` line for a legal head (idempotent, keyed by seq+transitionId). */
  private finalize(ctx: EvalCtx, root: string, head: Observation, hist: History, hostSig: string): boolean {
    const mem = ctx.mem!;
    if (hist.committed.get(head.seq)?.has(head.transitionId)) return true;
    if (!this.canAttempt(mem, ctx.nowMs, hostSig)) return false;
    mem.commit.attempts += 1;
    const intent = hist.intents.get(head.transitionId)!;
    try {
      fsyncDir(path.join(root, ...MACHINE_LOCAL_STATE_DIR_PARTS));
      const line: TransitionLine = { ...intent, kind: 'committed', at: new Date(ctx.nowMs).toISOString() };
      this.appendAuditLine(root, line);
      addLine(mem, line);
      this.resetCommit(mem);
      return true;
    } catch (err) {
      this.onCommitFailure(mem, ctx.nowMs, hostSig, err);
      return false;
    }
  }

  /**
   * One transition: intent line → temp+fsync → link CAS to N+1 → folder fsync → committed line.
   * Builds only on a finalized head (the caller guarantees it).
   */
  private commit(ctx: EvalCtx, snap: Snapshot, hist: History, draft: Draft, base: StateSummary | null, extra: {
    retires: string[]; unenrollByText?: string | null; goId?: string | null;
  }): CommitOutcome {
    const mem = ctx.mem!;
    const root = snap.root;
    if (!this.canAttempt(mem, ctx.nowMs, snap.hostSig)) return { ok: false, why: 'backoff' };
    mem.commit.attempts += 1;
    const nowIso = new Date(ctx.nowMs).toISOString();
    const localDir = path.join(root, ...MACHINE_LOCAL_STATE_DIR_PARTS);
    const headSeq = snap.versions.length ? snap.versions[snap.versions.length - 1] : 0;
    const target = Math.max(headSeq, hist.maxCommittedSeq) + 1;
    const lineExtra = {
      retires: extra.retires, previousMode: base?.mode ?? null, previousGeneration: base?.generation ?? null,
      unenrollByText: extra.unenrollByText ?? null, goId: extra.goId ?? null,
    };

    // 1. Intent (deduplicated: reuse the last line's id when it records the same pending transition).
    let tid = '';
    const last = snap.audit.state === 'ok' ? snap.audit.parsed.lastLine : null;
    try {
      this.ensureLocalDir(root);
      if (last && last.kind === 'intent' && last.seq === target && last.transition === draft.transition
        && last.generation === draft.generation && last.mode === draft.mode && !hist.committed.has(target)) {
        tid = last.transitionId;
      } else {
        tid = randomHex(16);
        const intent = this.lineFor('intent', target, tid, draft, lineExtra, nowIso);
        this.appendAuditLine(root, intent);
        addLine(mem, intent);
      }
    } catch (err) {
      this.onCommitFailure(mem, ctx.nowMs, snap.hostSig, err);
      return { ok: false, why: 'failed' };
    }
    this.hooks?.afterIntent?.();

    // 2. Temp file, fsynced.
    const observation: Observation = { schema: 1, seq: target, transitionId: tid, ...draft };
    const tmp = path.join(localDir, `${OBSERVATION_TEMP_PREFIX}${process.pid}.${randomHex(6)}`);
    try {
      const fd = fs.openSync(tmp, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | O_NOFOLLOW, 0o600);
      try {
        const buf = Buffer.from(JSON.stringify(observation, null, 2) + '\n', 'utf8');
        let off = 0;
        while (off < buf.length) off += fs.writeSync(fd, buf, off, buf.length - off);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
    } catch (err) {
      this.removeQuietly(tmp);
      this.onCommitFailure(mem, ctx.nowMs, snap.hostSig, err);
      return { ok: false, why: 'failed' };
    }
    this.hooks?.beforeLink?.();

    // 3. The compare-and-swap.
    const dest = path.join(localDir, observationFileName(target));
    try {
      fs.linkSync(tmp, dest);
    } catch (err) {
      this.removeQuietly(tmp);
      if (errCode(err) === 'EEXIST') return { ok: false, why: 'lost-race' };
      this.onCommitFailure(mem, ctx.nowMs, snap.hostSig, err);
      return { ok: false, why: 'failed' };
    }
    this.removeQuietly(tmp);
    try {
      fsyncDir(localDir);
    } catch (err) {
      // The version is linked (final). It stays unfinalized; the next read finalizes it.
      this.onCommitFailure(mem, ctx.nowMs, snap.hostSig, err);
      return { ok: false, why: 'uncommitted' };
    }
    this.hooks?.afterLink?.();

    // 4. Committed line.
    try {
      const committed = this.lineFor('committed', target, tid, draft, lineExtra, new Date(ctx.nowMs).toISOString());
      this.appendAuditLine(root, committed);
      addLine(mem, committed);
    } catch (err) {
      this.onCommitFailure(mem, ctx.nowMs, snap.hostSig, err);
      return { ok: false, why: 'uncommitted' };
    }
    this.resetCommit(mem);
    mem.lastSeen = summaryOfObservation(observation);
    this.prune(root, target, hist);
    return { ok: true, observation };
  }

  private removeQuietly(p: string): void {
    try {
      SafeFsExecutor.safeUnlinkSync(p, { operation: 'MachineLocalPairingPolicy:temp-cleanup' });
    } catch { /* @silent-fallback-ok: a leftover temp is removed by a later commit after one minute */ }
  }

  /** Remove only FINALIZED versions with seq < current-8, and temp files older than one minute. */
  private prune(root: string, current: number, hist: History): void {
    const localDir = path.join(root, ...MACHINE_LOCAL_STATE_DIR_PARTS);
    let names: string[];
    try { names = fs.readdirSync(localDir); } catch { return; }
    const wall = Date.now();
    for (const n of names) {
      const m = OBSERVATION_FILE_RE.exec(n);
      if (m) {
        const seq = Number(m[1]);
        if (seq >= current - PRUNE_BELOW_DISTANCE) continue;
        const v = this.readObservation(root, seq);
        if (v.state !== 'ok') continue;
        if (!hist.committed.get(seq)?.has(v.value.transitionId)) continue;
        this.removeQuietly(path.join(localDir, n));
        continue;
      }
      if (n.startsWith(OBSERVATION_TEMP_PREFIX)) {
        try {
          const st = fs.lstatSync(path.join(localDir, n));
          if (st.isFile() && wall - st.mtimeMs > TEMP_MAX_AGE_MS) this.removeQuietly(path.join(localDir, n));
        } catch { /* @silent-fallback-ok: raced with its owner */ }
      }
    }
  }

  // ── catch-up commits ──

  private commitCatchUp(
    stateDir: string, call: PolicyCallOptions, transition: TransitionKind,
    mutate: (base: StateSummary | null, draft: Draft) => Draft | null,
  ): CatchUpCommitResult {
    const first = this.enforce(stateDir, call);
    if (first.source === 'invalid' || first.source === 'unreadable' || first.source === 'observation-stale'
      || first.source === 'observation-forged' || first.source === 'observation-missing' || first.pendingTransition) {
      return { ok: false, reason: first.pendingTransition ? `pending-${first.pendingTransition}` : first.source, result: first };
    }
    const nowMs = (call.now ?? this.now)();
    const key = path.resolve(stateDir);
    const mem = this.memoryFor(key);
    const ctx: EvalCtx = { write: true, nowMs, key, mem, reporter: call.reporter ?? this.reporter, conditions: [] };
    const rootR = resolveRoot(stateDir);
    if (!rootR.ok) return { ok: false, reason: 'unreadable', result: first };
    const snap = this.snapshot(rootR.root, mem);
    const hist = this.history(ctx, snap);
    let base: StateSummary | null = null;
    if (snap.head.state === 'ok') {
      const head = snap.head.value;
      if (!hist.committed.get(head.seq)?.has(head.transitionId) || hist.maxCommittedSeq > head.seq) {
        return { ok: false, reason: 'head-changed', result: first };
      }
      base = summaryOfObservation(head);
    } else if (snap.head.state !== 'absent') {
      return { ok: false, reason: snap.head.state, result: first };
    } else {
      base = this.witness(hist, mem);
    }
    const draft = mutate(base, draftFrom(base, new Date(nowMs).toISOString(), transition));
    if (!draft) return { ok: true, committed: false, result: first };
    const out = this.commit(ctx, snap, hist, draft, base, { retires: [] });
    const after = this.enforce(stateDir, call);
    if (!out.ok) return { ok: false, reason: out.why, result: after };
    return { ok: true, committed: true, result: after };
  }

  private witness(hist: History, mem: EngineMemory | undefined): StateSummary | null {
    const l = lastCommitted(hist);
    const a = l ? summaryOfLine(l, hist.retired) : null;
    const m = mem?.lastSeen ?? null;
    if (a && m) return m.seq >= a.seq ? m : a;
    return a ?? m;
  }

  // ── evaluation ──

  private evaluate(stateDir: string, write: boolean, call: PolicyCallOptions): PairingPolicyResult {
    const nowMs = (call.now ?? this.now)();
    const key = path.resolve(stateDir);
    const mem = write ? this.memoryFor(key) : this.memory.get(key);
    const ctx: EvalCtx = { write, nowMs, key, mem, reporter: call.reporter ?? this.reporter, conditions: [] };
    const readAt = new Date(nowMs).toISOString();

    const memoryRestricted = !!mem?.lastSeen && (mem.lastSeen.mode === 'required' || mem.lastSeen.catchUp);
    const rootR = resolveRoot(stateDir);
    if (rootR.ok && !memoryRestricted && fastPathClear(rootR.root)) {
      return this.finish(ctx, this.result('allow', 'allow', 'none', readAt, { fastPath: true }));
    }
    if (!rootR.ok) {
      ctx.conditions.push(condition('unreadable', `${stateDir}: ${rootR.cause}`));
      return this.finish(ctx, this.result('refuse', 'never-acquire', 'unreadable', readAt, { problem: `${stateDir}: ${rootR.cause}` }));
    }
    const root = rootR.root;
    let snap = this.snapshot(root, mem);
    let hist = this.history(ctx, snap);
    if (this.headSuspicious(root, snap, hist)) {
      // Another process may have committed between our directory listing and our audit read.
      // Re-read once before calling the head stale or forged (both are security-class).
      snap = this.snapshot(root, mem);
      hist = this.history(ctx, snap);
    }
    if (snap.audit.state === 'ok' && snap.audit.parsed.torn) ctx.conditions.push(condition('audit-torn-line', AUDIT_FILE));

    const step1 = (bad: { kind: 'invalid' | 'unreadable'; problem: string }, pending: PendingTransition | null = null) => {
      ctx.conditions.push(condition(bad.kind, bad.problem));
      return this.finish(ctx, this.result('refuse', 'never-acquire', bad.kind, readAt, { problem: bad.problem, pendingTransition: pending }));
    };

    // Server files first: a latch can never write through an invalid folder, audit or head.
    const serverBad = firstBad([
      dirBad(snap.localWalk), auditBad(snap.audit), snap.versionsProblem ? fileBad(snap.versionsProblem) : null, parsedBad(snap.head),
    ]);
    if (serverBad) return step1(serverBad);

    const marker = snap.marker.state === 'ok' ? snap.marker.value : null;
    const unenroll = snap.unenroll.state === 'ok' ? snap.unenroll.value : null;
    const policy = snap.policy.state === 'ok' ? snap.policy.value : null;
    const markerView: MarkerView | null = marker ? { generation: marker.generation, enrolledAt: marker.enrolledAt, byText: marker.by } : null;
    const policyView: PolicyFileView | null = policy ? { pairing: policy.pairing, relay: policy.relay, reason: policy.reason, setAt: policy.setAt } : null;
    const lastUnenrollment = this.lastUnenrollment(hist);

    let head: Observation | null = snap.head.state === 'ok' ? snap.head.value : null;
    const fields = (s: StateSummary | null, h: Observation | null) => ({
      policy: policyView, marker: markerView, lastUnenrollment,
      observation: h ? observationView(h) : null,
      catchUp: catchUpView(s),
    });

    // Consistency of the head against the committed history.
    if (head) {
      const tids = hist.committed.get(head.seq);
      if (hist.maxCommittedSeq > head.seq || (tids && !tids.has(head.transitionId))) {
        const problem = `${observationFileName(head.seq)}: committed history reaches seq ${hist.maxCommittedSeq}`;
        ctx.conditions.push(condition('observation-stale', problem));
        return this.finish(ctx, this.result('refuse', 'never-acquire', 'observation-stale', readAt, {
          problem, requiredMode: true, ...fields(summaryOfObservation(head), head),
        }));
      }
      if (!tids) {
        const prev = this.previousState(root, head, hist);
        const why = this.illegalHeadReason(head, prev, snap, hist);
        if (why) {
          const problem = `${observationFileName(head.seq)}: ${why}`;
          ctx.conditions.push(condition('observation-forged', problem));
          return this.finish(ctx, this.result('refuse', 'never-acquire', 'observation-forged', readAt, {
            problem, requiredMode: true, ...fields(summaryOfObservation(head), head),
          }));
        }
        const pendingKind = pendingKindOf(head.transition);
        if (!write || !this.finalize(ctx, root, head, hist, snap.hostSig)) {
          return this.finish(ctx, this.result('refuse', 'never-acquire', 'pending', readAt, {
            pendingTransition: pendingKind, requiredMode: head.mode === 'required',
            generation: head.mode === 'required' ? head.generation : null,
            ...fields(summaryOfObservation(head), head),
          }));
        }
      }
      if (write && mem) mem.lastSeen = summaryOfObservation(head);
    }

    const witness = head ? null : this.witness(hist, mem);
    let base: StateSummary | null = head ? summaryOfObservation(head) : witness;
    const missingAtStart = !head && !!witness && witness.mode === 'required';
    if (!head && witness && (witness.mode === 'required' || witness.catchUp)) {
      ctx.conditions.push(condition('observation-missing', `witness seq ${witness.seq} ${witness.mode}${witness.catchUp ? ' catch-up' : ''}`));
    }
    const isRetired = (g: string) => hist.retired.has(g) || (base?.retired.includes(g) ?? false);

    // The latch, recorded first.
    let pending: PendingTransition | null = null;
    if (marker && !isRetired(marker.generation)) {
      const currentGen = head && head.mode === 'required' ? head.generation : null;
      if (marker.generation !== currentGen) {
        if (!write) {
          pending = 'latch';
        } else {
          const draft = draftFrom(base, readAt, 'latch');
          const retires = base?.mode === 'required' && base.generation && base.generation !== marker.generation ? [base.generation] : [];
          draft.mode = 'required';
          draft.generation = marker.generation;
          draft.markerByText = marker.by;
          draft.retiredGenerations = capRetired([...draft.retiredGenerations, ...retires]);
          const out = this.commit(ctx, snap, hist, draft, base, { retires });
          if (out.ok) {
            head = out.observation;
            base = summaryOfObservation(head);
          } else {
            pending = 'latch';
          }
        }
      }
    }

    const requiredNow = () => base?.mode === 'required' || pending === 'latch';
    const refuse = (source: PolicySource, problem: string | null, extra: Partial<PairingPolicyResult> = {}) =>
      this.finish(ctx, this.result('refuse', 'never-acquire', source, readAt, {
        problem, pendingTransition: pending, requiredMode: requiredNow() || missingAtStart,
        generation: pending === 'latch' && marker ? marker.generation : (base?.mode === 'required' ? base.generation : null),
        ...fields(base, head), ...extra,
      }));

    // Step 1: the host files and their folder.
    const hostBad = firstBad([dirBad(snap.machineWalk), parsedBad(snap.policy), parsedBad(snap.marker), parsedBad(snap.unenroll)]);
    if (hostBad) {
      ctx.conditions.push(condition(hostBad.kind, hostBad.problem));
      return this.finish(ctx, this.result('refuse', 'never-acquire', hostBad.kind, readAt, {
        problem: hostBad.problem, pendingTransition: pending, requiredMode: requiredNow() || missingAtStart,
        catchUp: catchUpView(base),
      }));
    }

    // Step 2: unenroll request while its marker is still present.
    if (unenroll && marker && unenroll.generation === marker.generation) {
      const problem = `${UNENROLL_FILE}: names the live marker generation; remove the marker first`;
      ctx.conditions.push(condition('unenroll-with-marker', unenroll.generation));
      return refuse('unenroll-with-marker', problem);
    }

    // Step 3: explicit unenrollment (persist before relax).
    let unenrolledNow = false;
    if (unenroll && !marker) {
      const G = head?.mode === 'required' ? head.generation : (!head && witness?.mode === 'required' ? witness.generation : null);
      if (G && unenroll.generation === G) {
        if (!write) {
          pending = 'unenroll';
          return refuse('pending', null, { requiredMode: true, generation: G });
        }
        const draft = draftFrom(base, readAt, 'unenroll');
        draft.mode = 'unenrolled';
        draft.generation = G;
        draft.retiredGenerations = capRetired([...draft.retiredGenerations, G]);
        const out = this.commit(ctx, snap, hist, draft, base, { retires: [G], unenrollByText: unenroll.by, goId: unenroll.goId });
        if (!out.ok) {
          pending = 'unenroll';
          return refuse('pending', null, { requiredMode: true, generation: G });
        }
        head = out.observation;
        base = summaryOfObservation(head);
        unenrolledNow = true;
      } else {
        const alreadyApplied = base?.mode === 'unenrolled' && base.generation === unenroll.generation;
        if (!alreadyApplied) ctx.conditions.push(condition('stale-unenroll', unenroll.generation));
      }
    }
    const missing = missingAtStart && !unenrolledNow;
    const finalLastUnenrollment = unenrolledNow ? this.lastUnenrollment(hist) : lastUnenrollment;

    // Step 4: marker present and valid.
    if (marker) {
      if (isRetired(marker.generation)) {
        ctx.conditions.push(condition('replayed-marker', marker.generation));
        return refuse('replayed-marker', `${MARKER_FILE}: generation ${marker.generation} was retired`);
      }
      if (missing) return refuse('observation-missing', 'the enrollment observation is missing');
      if (pending === 'latch') return refuse('pending', null);
      if (!policy) {
        ctx.conditions.push(condition('required-missing', POLICY_FILE));
        return refuse('required-missing', `${POLICY_FILE}: missing while enrolled`);
      }
      return this.finish(ctx, this.decide(policy, base, readAt, { requiredMode: true, generation: marker.generation, ...fields(base, head) }));
    }

    // Step 5: marker removed without an unenrollment.
    if (missing) return refuse('observation-missing', 'the enrollment observation is missing');
    if (base?.mode === 'required') {
      ctx.conditions.push(condition('marker-removed', base.generation ?? ''));
      return refuse('marker-removed', `${MARKER_FILE}: removed while enrolled (generation ${base.generation})`);
    }

    // Step 6: unenrolled, policy-only or never enrolled.
    const tail = { requiredMode: false, generation: null, ...fields(base, head), lastUnenrollment: finalLastUnenrollment };
    if (policy) return this.finish(ctx, this.decide(policy, base, readAt, tail));
    return this.finish(ctx, this.withCatchUp(this.result('allow', 'allow', 'none', readAt, tail), base));
  }

  private headSuspicious(root: string, snap: Snapshot, hist: History): boolean {
    if (snap.head.state !== 'ok') return false;
    const head = snap.head.value;
    const tids = hist.committed.get(head.seq);
    if (hist.maxCommittedSeq > head.seq || (tids && !tids.has(head.transitionId))) return true;
    if (!tids) return this.illegalHeadReason(head, this.previousState(root, head, hist), snap, hist) !== null;
    return false;
  }

  private decide(policy: PolicyFile, base: StateSummary | null, readAt: string, extra: Partial<PairingPolicyResult>): PairingPolicyResult {
    return this.withCatchUp(this.result(policy.pairing, policy.relay, 'file', readAt, extra), base);
  }

  /** The catch-up flag is an effective never-acquire for the relay, whatever the policy says. */
  private withCatchUp(r: PairingPolicyResult, base: StateSummary | null): PairingPolicyResult {
    if (base?.catchUp && r.relay === 'allow') return { ...r, relay: 'never-acquire', relayWithheldByCatchUp: true };
    return r;
  }

  private lastUnenrollment(hist: History): LastUnenrollmentView | null {
    let best: TransitionLine | null = null;
    for (const m of hist.committed.values()) {
      for (const l of m.values()) if (l.transition === 'unenroll' && (!best || l.seq > best.seq)) best = l;
    }
    return best ? { at: best.at, byText: best.unenrollByText, goId: best.goId, generation: best.generation } : null;
  }

  private result(pairing: PairingDecision, relay: RelayDecision, source: PolicySource, readAt: string, extra: Partial<PairingPolicyResult>): PairingPolicyResult {
    return {
      pairing, relay, source, problem: null, requiredMode: false, generation: null, pendingTransition: null,
      fastPath: false, policy: null, marker: null, observation: null, lastUnenrollment: null,
      catchUp: { ...BLANK_CATCHUP }, relayWithheldByCatchUp: false,
      conditions: [], degradations: [], cleared: [], readAt,
      ...extra,
    };
  }

  /** Attach conditions; for enforce, raise new ones and clear gone ones exactly once per state change. */
  private finish(ctx: EvalCtx, r: PairingPolicyResult): PairingPolicyResult {
    const mem = ctx.mem;
    if (ctx.write && mem) {
      if (mem.commit.failures > 0) {
        ctx.conditions.push(condition('write-failed', mem.commit.lastError ?? 'unknown'));
      }
      if (mem.commit.breakerOpen) {
        ctx.conditions.push(condition('write-breaker', `${path.join(ctx.key, MACHINE_LOCAL_STATE_DIR)}: ${mem.commit.lastError ?? 'unknown'}`));
      }
    }
    const byKey = new Map<string, PolicyDegradation>();
    for (const c of ctx.conditions) byKey.set(c.dedupeKey, c);
    const conditions = [...byKey.values()];
    if (!ctx.write || !mem) return { ...r, conditions, degradations: [], cleared: [] };
    const raised: PolicyDegradation[] = [];
    const cleared: PolicyDegradation[] = [];
    for (const [k, c] of byKey) if (!mem.active.has(k)) { raised.push(c); mem.active.set(k, c); }
    for (const [k, c] of [...mem.active]) if (!byKey.has(k)) { cleared.push(c); mem.active.delete(k); }
    const rep = ctx.reporter;
    if (rep) {
      for (const c of raised) { try { rep.raise(c); } catch { /* @silent-fallback-ok: reporting never blocks enforcement */ } }
      for (const c of cleared) { try { rep.clear?.(c); } catch { /* @silent-fallback-ok: reporting never blocks enforcement */ } }
    }
    return { ...r, conditions, degradations: raised, cleared };
  }
}

function observationView(o: Observation): ObservationView {
  return {
    seq: o.seq, mode: o.mode, generation: o.generation, since: o.since, transitionId: o.transitionId,
    markerByText: o.markerByText, retiredGenerations: [...o.retiredGenerations],
  };
}

type BadInfo = { kind: 'invalid' | 'unreadable'; problem: string };
function dirBad(w: DirWalk): BadInfo | null {
  return w.ok ? null : { kind: w.kind, problem: `${w.at}: ${w.cause}` };
}
function fileBad(b: Bad): BadInfo {
  return { kind: b.state, problem: `${path.basename(b.file)}: ${b.cause}` };
}
function parsedBad<T>(p: Parsed<T>): BadInfo | null {
  return p.state === 'invalid' || p.state === 'unreadable' ? fileBad(p) : null;
}
function auditBad(a: Snapshot['audit']): BadInfo | null {
  return a.state === 'invalid' || a.state === 'unreadable' ? fileBad(a) : null;
}
function firstBad(list: Array<BadInfo | null>): BadInfo | null {
  return list.find((x): x is BadInfo => x !== null) ?? null;
}

// ── Restriction (the single predicate) ─────────────────────────────────

export interface HostRestriction { restricted: boolean; reasons: string[] }

/**
 * "Restricted" (spec, enforcement item 6): the current result is not a plain allow (required mode,
 * a refusing policy file on any host, an audit/memory witness, unreadable or inconsistent state,
 * a pending transition), or the catch-up flag is set. A null result (the read itself threw) is
 * restricted: fail closed.
 */
export function describeRestriction(r: PairingPolicyResult | null): HostRestriction {
  if (!r) return { restricted: true, reasons: ['policy-read-failed'] };
  const reasons: string[] = [];
  if (r.requiredMode) reasons.push('required-mode');
  if (r.pairing !== 'allow') reasons.push('pairing-refused');
  if (r.relay !== 'allow') reasons.push(r.relayWithheldByCatchUp ? 'relay-withheld-catch-up' : 'relay-never-acquire');
  if (r.catchUp.replicationCatchUpRequired) reasons.push('catch-up-flag');
  if (r.pendingTransition) reasons.push(`pending-${r.pendingTransition}`);
  if (r.source !== 'none' && r.source !== 'file') reasons.push(`source-${r.source}`);
  return { restricted: reasons.length > 0, reasons };
}

// ── Module-level API (default engine = this process) ───────────────────

let defaultEngine = new PairingPolicyEngine();

/** Pure readback: never writes. Used by readback routes, the listener daemon and the CLI. */
export function peekPairingPolicy(stateDir: string, call: PolicyCallOptions = {}): PairingPolicyResult {
  return defaultEngine.peek(stateDir, call);
}

/** The only writer. Use inside the server process at enforcement points and on the policy tick. */
export function enforcePairingPolicy(stateDir: string, call: PolicyCallOptions = {}): PairingPolicyResult {
  return defaultEngine.enforce(stateDir, call);
}

/**
 * The single "restricted" predicate for the supervisor, the downgrade guards and rollback.
 * Synchronous and pure: usable from the lifeline process without the server. Fails closed.
 */
export function isHostRestricted(stateDir: string): boolean {
  try {
    return describeRestriction(defaultEngine.peek(stateDir)).restricted;
  } catch {
    return true;
  }
}

export function describeHostRestriction(stateDir: string): HostRestriction {
  try {
    return describeRestriction(defaultEngine.peek(stateDir));
  } catch {
    return describeRestriction(null);
  }
}

/** Throws MachinePairingPolicyRefusal when this machine refuses pairing authority. Server-side. */
export function assertPairingAllowed(stateDir: string, action: string, call: PolicyCallOptions = {}): void {
  const r = defaultEngine.enforce(stateDir, call);
  if (r.pairing !== 'allow') throw new MachinePairingPolicyRefusal(action, r.source);
}

export function setReplicationCatchUpRequired(
  stateDir: string, info: { mainCursor?: number | null; revocationCursor?: number | null } = {}, call: PolicyCallOptions = {},
): CatchUpCommitResult {
  return defaultEngine.setReplicationCatchUpRequired(stateDir, info, call);
}

export function recordCatchUpGap(
  stateDir: string, gap: { fromSeq: number; toSeq: number; revocationCursor: number; mainCursor?: number | null }, call: PolicyCallOptions = {},
): CatchUpCommitResult {
  return defaultEngine.recordCatchUpGap(stateDir, gap, call);
}

export function clearAfterFullResync(stateDir: string, token: FullResyncToken, call: PolicyCallOptions = {}): CatchUpCommitResult {
  return defaultEngine.clearAfterFullResync(stateDir, token, call);
}

/** Commit-retry state of this process for the readback. */
export function pairingPolicyCommitState(stateDir: string): CommitStateView {
  return defaultEngine.commitState(stateDir);
}

/** Tests only: replace this process's engine (a fresh one simulates a restart). */
export function _resetDefaultPairingPolicyEngineForTests(opts: PairingPolicyEngineOptions = {}): void {
  defaultEngine = new PairingPolicyEngine(opts);
}
