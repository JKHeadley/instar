/**
 * JudgmentProvenanceLog — durable decision-content log for judgment calls
 * (ownership-gated-spawn-and-judgment-within-floors spec §3.5; the runtime arm
 * of the Decision Provenance & Outcome Review standard).
 *
 * One row per judgment call: the full context AS HANDED to the decider
 * (enveloped form — full FIDELITY to the model's input, never more than the
 * model saw), the options presented, the decision + stated reason, the floor
 * bounds in force, model/door, tokens, latency, fallback rung. Outcome rows
 * are appended when ground truth arrives (owner-return timestamps, reconciler
 * results, resend signals) referencing the decision row's id.
 *
 * Increment 1 writes DETERMINISTIC-verdict rows from the SpawnAdmission seam;
 * arbiter rows (J1/J2) arrive with Increment 3 and are ALWAYS written
 * regardless of the sampling knob.
 *
 * Storage contract (§3.5 — the parts that are INVARIANTS, not config):
 *  - rows live under `state/judgment-provenance/` — dir 0700, files 0600,
 *    gitignored, backup-excluded, never served raw over HTTP
 *    (NEVER_SERVED_PREFIXES in the file-routes validator);
 *  - the HTTP surface (`GET /judgment-provenance`) serves REDACTED rows only —
 *    the redacted form is precomputed at WRITE time through the project's
 *    credential-shape scrubber; redaction is an invariant, never config;
 *  - async buffered appends only (never a sync write on a hot path);
 *  - per-row byte clamp 64KB (oversized context is truncated, flagged, never
 *    dropped silently).
 * A deletion also clears the text that model checks were shown (`clearJudgedText`).
 * Config: retention (default 14 days) and deterministic sampling (default 1.0
 * during Increment-1 soak; 0.1 from Increment 2).
 *
 * Redaction honesty (§3.5): the scrubbers are credential-shape scrubbers, NOT
 * PII scrubbing — which is exactly why the full rows are machine-local,
 * deny-listed, and short-retention.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { types as utilTypes } from 'node:util';
import { scrub, scrubString } from './CredentialAuditEmit.js';
import { scrubJsonValueForStore } from './durableSecretScrub.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** Per-row byte clamp (§3.5 write discipline) — a code constant, not config. */
export const PROVENANCE_ROW_BYTE_CLAMP = 64 * 1024;

/** How large the precomputed redacted context view may grow (chars). */
const REDACTED_CONTEXT_CLAMP = 2_000;

/**
 * Reserved top-level context key whose value is MACHINE-LOCAL BY CONSTRUCTION.
 *
 * Anything under this key is stripped before `contextRedacted` is built, so it lives
 * only in `contextFull` — the field readRedacted() omits and the cross-machine
 * allowlist excludes. This is the ONLY sanctioned way for a content-class envelope to
 * retain a genuine body (e.g. an outbound message being judged for correctness later)
 * without that body reaching a served surface.
 *
 * Deliberately a reserved KEY rather than a per-callsite path list: the provenance log
 * must not need to know which decision points carry content, and a new enrolling
 * callsite must not be able to leak by forgetting to register itself somewhere.
 */
export const CONTENT_FULL_KEY = '_contentFull';

/** The first characters of a model's answer. Kept in `contextFull` for local grading; no served copy carries them. */
const ANSWER_HEAD_KEY = 'rawResponseHead';
const SERVED_ANSWER_HEAD = /(,)?"rawResponseHead":"(?:[^"\\]|\\.)*(?:"|\\?$)(,)?/g;

/**
 * Takes the answer's head out of the served context of an older row or an older machine, also where the text was cut
 * inside it. A context that is no text cannot be cleaned, so it is left out.
 */
export function dropAnswerHead(row: { contextRedacted?: unknown }): void {
  if (typeof row.contextRedacted !== 'string') { delete row.contextRedacted; return; }
  row.contextRedacted = row.contextRedacted.replace(SERVED_ANSWER_HEAD, (_match, before?: string, after?: string) => (before && after ? ',' : ''));
}

/** Flush the append buffer at this many rows or this many ms, whichever first. */
const FLUSH_MAX_ROWS = 50;
const FLUSH_INTERVAL_MS = 1_000;

/** A clearing that is not finished leaves this file, so that the next start carries it out. */
const CLEAR_MARK = 'clear-judged-text';
/** A question can have been put together just before the deletion: copies made this soon after it stay out too. */
const CLEAR_QUIET_MS = 10 * 60_000;
const CLEAR_RETRY_MS = 30_000;
/** Each further try waits twice as long, at most this long, so a lasting disk fault costs one pass an hour. */
const CLEAR_RETRY_MAX_MS = 3_600_000;

/** The same context without the text a check was shown and its answer. Null when it holds none. */
function withoutJudgedText(value: unknown): Record<string, unknown> | null {
  const context = value as Record<string, unknown> | null | undefined;
  const full = context?.[CONTENT_FULL_KEY] as Record<string, unknown> | undefined;
  if (!context || !full || typeof full !== 'object' || full.judged === undefined) return null;
  const { judged: _judged, ...kept } = full;
  const { [CONTENT_FULL_KEY]: _full, ...rest } = context;
  return { ...rest, ...(Object.keys(kept).length > 0 ? { [CONTENT_FULL_KEY]: kept } : {}), captureVersion: 'capture-cleared' };
}

/* ── Serve-discipline (llm-decision-quality-meter §5.2) ─────────────────────
 * The HTTP-served label fields (`decision`, `optionsPresented` entries,
 * `promptId`) on SEAM rows (rows carrying a `correlationId`) must be static,
 * code-authored, enum-like labels. Runtime data interpolated into a
 * caller-authored label cannot reopen the raw-content channel through the
 * served fields — a violating value is REPLACED with the fixed marker and
 * counted, never stored. Legacy rows (no correlationId — the deterministic
 * SpawnAdmission/DuplicateSessionReconciler callsites) are byte-identical
 * to their pre-seam behavior: the clamps do not apply to them.
 * These invariants are code, never config (types.ts provenance doc pin). */

/** The charset/length clamp for caller-authored served labels (§5.2). */
export const SERVED_LABEL_RE = /^[a-zA-Z0-9_-]{1,64}$/;

/** Seam-authored fixed decision markers — allowed verbatim in `decision`/verdict_class (§5.1.5). */
export const FIXED_VERDICT_MARKERS: ReadonlySet<string> = new Set(['unclassified', '<errored>']);

/** Raw model-output heads live in `context` only, scrubbed + clamped to this (§5.2). */
export const CONTEXT_HEAD_CLAMP = 300;

/**
 * Clamp a served verdict-class/decision label (§5.2): a fixed seam marker or a
 * charset-clean label passes; anything else becomes `'unclassified'` and is
 * flagged. Shared by the JSONL envelope AND the SQLite `decision_quality`
 * write so the two stores can never disagree on what a bounded label is.
 */
export function clampServedVerdictClass(v: string | undefined | null): { value: string; violated: boolean } {
  if (typeof v === 'string' && (FIXED_VERDICT_MARKERS.has(v) || SERVED_LABEL_RE.test(v))) {
    return { value: v, violated: false };
  }
  return { value: 'unclassified', violated: v !== undefined && v !== null };
}

/** Clamp a served promptId (§5.2): violation → the fixed `'unlabeled-prompt'` marker + flagged. */
export function clampServedPromptId(v: string | undefined | null): { value: string | undefined; violated: boolean } {
  if (v === undefined || v === null) return { value: undefined, violated: false };
  if (typeof v === 'string' && SERVED_LABEL_RE.test(v)) return { value: v, violated: false };
  return { value: 'unlabeled-prompt', violated: true };
}

/** Clamp a served optionsPresented entry (§5.2): violation → `'unclassified'` + flagged. */
export function clampServedOptionLabel(v: unknown): { value: string; violated: boolean } {
  if (typeof v === 'string' && SERVED_LABEL_RE.test(v)) return { value: v, violated: false };
  return { value: 'unclassified', violated: true };
}

export interface DecisionRowInput {
  component: string;
  decisionPoint: string;
  /** Full-fidelity context as handed to the decider (enveloped form). */
  context: Record<string, unknown>;
  optionsPresented: string[];
  decision: string;
  reason: string;
  /** The floor bounds in force, human-readable. */
  floor: string;
  /** 'deterministic' for floor-default verdicts; arbiter rungs from Increment 3. */
  fallbackRung: string;
  /** Arbiter rows are ALWAYS written regardless of sampling. */
  arbiter?: boolean;
  model?: string;
  door?: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
  /* ── Additive seam fields (llm-decision-quality-meter §5.2) ── */
  /**
   * The §5.1 router-minted correlation id. Presence marks a SEAM row: the §5.2
   * serve-discipline clamps apply, and the log's own global sampling knob is
   * BYPASSED — the census volume valve (§5.6) already applied upstream at the
   * settlement write, and double-valving would make the declared volume
   * classes lie. Legacy rows (no correlationId) behave byte-identically.
   */
  correlationId?: string;
  /** Prompt identity — a hash/version tag (charset/length-clamped on seam rows). */
  promptId?: string;
  /** Census content class ('metadata' | 'content-bearing'). */
  contentClass?: string;
  /** Who minted the correlation id ('router'; breaker mints never settle). */
  mintedBy?: string;
  /** Stable identity for an automated message template; body never stored here. */
  templateFingerprint?: string;
  /**
   * A shadow row's link to the router-minted correlation id of the producer
   * call it shadows (CMT-1677). Top-level, not inside context, because the
   * served-context credential scrub masks id-shaped values. Only a well-formed
   * seam id (`d-`/`b-` prefix) is stored; anything else is dropped. Does NOT
   * make the row a seam row.
   */
  producerCorrelationId?: string;
  /**
   * CMT-2880 — the stop-gate event id the stop-check shadow row observed: a
   * typed PRODUCER input, never read from `context`. Accepted only on
   * decisionPoint `stop-check` and only as an exact lowercase UUIDv4; written
   * ONLY at `contextFull._contentFull.stopGateEventId` (machine-local, never
   * served, never a top-level row field). Anything else is dropped and counted.
   */
  stopGateEventId?: unknown;
  /**
   * CMT-2880 — the producer's closed-shape check refused this context: the row
   * is written with the fixed fallback context and no link (counted).
   */
  contextShapeRejected?: boolean;
}

/** CMT-2880: the decision point whose rows carry the private stop-gate link. */
export const STOP_CHECK_DECISION_POINT = 'stop-check';
/** CMT-2880: reserved context key, set only by the writer at `_contentFull.stopGateEventId`. */
export const STOP_GATE_EVENT_ID_KEY = 'stopGateEventId';
/** The fixed fallback for a context that cannot be recorded safely (existing marker). */
const UNSERIALIZABLE_CONTEXT = '[unserializable-context]';

const UUID_V4_LOWER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * The ORIGINAL value when it is exactly a lowercase RFC 4122 UUIDv4 (what
 * `crypto.randomUUID()` emits), else undefined. No trimming, truncation or
 * coercion: a trailing newline, an uppercase digit or a 37th character fails.
 */
export function validStopGateEventId(v: unknown): string | undefined {
  return typeof v === 'string' && v.length === 36 && UUID_V4_LOWER_RE.test(v) ? v : undefined;
}

/* ── CMT-2880: bounded inert context copy (stop-check rows only) ────────────
 * The stop-check row's context is copied into fresh null-prototype containers
 * before EITHER projection is built: own data descriptors only, no getter,
 * toJSON, Proxy trap or prototype hook ever runs, and every reserved
 * `stopGateEventId` key a caller placed anywhere is removed (counted, value
 * never kept). Work is bounded before anything is serialized. `Reflect.ownKeys`
 * must allocate one object's key list before it can be counted; that single
 * allocation is bounded upstream by the producer's closed-shape check
 * (stopCheckProvenanceShape.ts), and every key it returns is charged. */
const INERT_MAX_DEPTH = 32;
const INERT_MAX_UNITS = 50_000;
const INERT_MAX_CHARS = 256_000;

class InertUnsupported {
  constructor(readonly reason: string) {}
}

function defineInert(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

/** A real array (Array.isArray stays true) with no prototype: no inherited toJSON or index accessor. */
function newInertArray(): unknown[] {
  const a: unknown[] = [];
  Object.setPrototypeOf(a, null);
  return a;
}

function newInertObject(): Record<string, unknown> {
  return Object.create(null) as Record<string, unknown>;
}

export type InertCopyResult =
  | { ok: true; value: unknown; stripped: number }
  | { ok: false; reason: string };

/** Exported for tests; the writer is its only production caller. */
export function inertContextCopy(value: unknown, reservedKey: string = STOP_GATE_EVENT_ID_KEY): InertCopyResult {
  const ancestors = new WeakSet<object>();
  let units = 0;
  let chars = 0;
  let stripped = 0;
  const fail = (reason: string): never => { throw new InertUnsupported(reason); };
  const charge = (n: number): void => { units += n; if (units > INERT_MAX_UNITS) fail('work-bound'); };
  const chargeChars = (n: number): void => { chars += n; if (chars > INERT_MAX_CHARS) fail('size-bound'); };

  function visit(v: unknown, depth: number): unknown {
    switch (typeof v) {
      case 'string': chargeChars(v.length); return v;
      case 'number':
      case 'boolean': return v;
      case 'undefined': return undefined;
      case 'object': break;
      default: return fail('unsupported-type');
    }
    if (v === null) return null;
    if (depth >= INERT_MAX_DEPTH) fail('depth-bound');
    // Tested first on every object, so no Proxy trap ever runs.
    if (utilTypes.isProxy(v)) fail('proxy');
    const o = v as object;
    // Ancestors only: a true cycle is refused, a repeated sibling alias is copied at each location.
    if (ancestors.has(o)) fail('cycle');
    ancestors.add(o);
    try {
      if (Array.isArray(o)) {
        if (Object.getPrototypeOf(o) !== Array.prototype) fail('array-prototype');
        const ld = Object.getOwnPropertyDescriptor(o, 'length');
        const len: unknown = ld && 'value' in ld ? ld.value : undefined;
        if (typeof len !== 'number' || !Number.isSafeInteger(len) || len < 0) return fail('array-length');
        // Precheck the whole length against the remaining budget before any index is read.
        if (len > INERT_MAX_UNITS - units) fail('work-bound');
        charge(len); // holes included
        const out = newInertArray();
        for (let i = 0; i < len; i++) {
          const d = Object.getOwnPropertyDescriptor(o, String(i));
          let item: unknown = null; // a hole, never read through the prototype
          if (d) {
            if (!('value' in d)) fail('accessor');
            const copied = visit(d.value, depth + 1);
            item = copied === undefined ? null : copied;
          }
          defineInert(out, String(i), item);
        }
        return out;
      }
      const proto = Object.getPrototypeOf(o);
      if (proto !== Object.prototype && proto !== null) fail('non-plain-object');
      const keys = Reflect.ownKeys(o);
      // Every key is charged: symbols, non-enumerables and the reserved key included.
      charge(keys.length);
      const out = newInertObject();
      for (const k of keys) {
        if (typeof k !== 'string') continue;
        const d = Object.getOwnPropertyDescriptor(o, k);
        if (!d || !d.enumerable) continue;
        if (!('value' in d)) fail('accessor');
        if (k === 'toJSON' && typeof d.value === 'function') fail('to-json');
        if (k === reservedKey) { stripped++; continue; }
        chargeChars(k.length);
        const copied = visit(d.value, depth + 1);
        if (copied !== undefined) defineInert(out, k, copied);
      }
      return out;
    } finally {
      ancestors.delete(o);
    }
  }

  try {
    return { ok: true, value: visit(value, 0), stripped };
  } catch (err) {
    if (err instanceof InertUnsupported) return { ok: false, reason: err.reason };
    // @silent-fallback-ok — any unexpected throw takes the fixed fallback context (counted by the caller).
    return { ok: false, reason: 'error' };
  }
}

/** The inert-container value is a plain object (not an array, not a primitive). */
function isInertObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * The served projection's scrub for stop-check rows: the same string-leaf
 * semantics as CredentialAuditEmit.scrub (scrubString on every string, keys
 * unchanged, other primitives as they are), but over inert containers and
 * building inert containers — no `.map`, no ordinary-object assignment, so an
 * own `__proto__` key stays data and no prototype hook is reachable.
 * Input must come from inertContextCopy.
 */
function inertScrub(v: unknown): unknown {
  if (typeof v === 'string') return scrubString(v);
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const out = newInertArray();
    for (let i = 0; i < v.length; i++) defineInert(out, String(i), inertScrub(Object.getOwnPropertyDescriptor(v, String(i))?.value ?? null));
    return out;
  }
  const out = newInertObject();
  for (const k of Object.keys(v)) defineInert(out, k, inertScrub(Object.getOwnPropertyDescriptor(v, k)?.value));
  return out;
}

/** A null-prototype row envelope; undefined fields are left out, as JSON would. */
function inertRow(fields: Record<string, unknown>): ProvenanceRow {
  const row = newInertObject();
  for (const k of Object.keys(fields)) {
    const v = fields[k];
    if (v !== undefined) defineInert(row, k, v);
  }
  return row as unknown as ProvenanceRow;
}

/**
 * A well-formed router/breaker correlation id, or undefined. Accepts every id
 * mintRouterCorrelationId / mintBreakerCorrelationId can produce: the machine
 * segment is a pool machine id prefix such as `m_03b30f`, so `_` is allowed
 * (CMT-1677: the old pattern rejected every real multi-machine id).
 */
export function validProducerCorrelationId(v: unknown): string | undefined {
  return typeof v === 'string' && /^[db]-[A-Za-z0-9_-]{1,100}$/.test(v) ? v : undefined;
}

export interface ProvenanceRow {
  id: string;
  ts: string;
  kind: 'decision' | 'outcome';
  component: string;
  decisionPoint?: string;
  /** Machine-local full context — NEVER leaves this machine. */
  contextFull?: unknown;
  /** Scrubbed + clamped context view — the ONLY form the HTTP surface serves. */
  contextRedacted?: string;
  truncated?: boolean;
  optionsPresented?: string[];
  decision?: string;
  reason?: string;
  floor?: string;
  fallbackRung?: string;
  arbiter?: boolean;
  model?: string;
  door?: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
  /** Outcome rows reference their decision row. */
  decisionId?: string;
  outcome?: unknown;
  /* ── Additive seam fields (llm-decision-quality-meter §5.2) ── */
  /** The §5.1 correlation id — the join key decision AND outcome rows share. */
  correlationId?: string;
  promptId?: string;
  contentClass?: string;
  mintedBy?: string;
  templateFingerprint?: string;
  /** Decision rows only: the producer call a shadow row joins (CMT-1677). */
  producerCorrelationId?: string;
  /** Outcome rows only (§5.4): FD3 grade, validated at write (invalid → omitted + counted). */
  grade?: string;
  /** Outcome rows only: the grading component (the ruleId's registered owner). */
  gradedBy?: string;
  /** Outcome rows only: the immutable, versioned evidence-rule id. */
  ruleId?: string;
}

/** The HTTP-served view: everything EXCEPT the machine-local full context. */
export type RedactedProvenanceRow = Omit<ProvenanceRow, 'contextFull'>;

/** Internal, content-free projection consumed by DeferralPatternSentinel.
 * Never HTTP-served: it exposes only timestamp, the canonical recognizer boolean,
 * and the candidate identity hash already present in tone provenance. */
export interface DeferralPatternProvenanceObservation {
  observedAt: number;
  deferralShapeDetected: boolean;
  candidateSha256: string;
}

export interface JudgmentProvenanceLogOptions {
  /** Absolute directory, canonically `<agent>/state/judgment-provenance`. */
  dir: string;
  /** Retention in days (config `provenance.retentionDays`, default 14). */
  retentionDays?: number;
  /**
   * Deterministic sampling in [0,1] (config `provenance.deterministicSampling`,
   * default 1.0). Applies to NON-arbiter rows only; deterministic — a hash of
   * the row identity, never RNG — so a given row samples identically on replay.
   */
  sampling?: number;
  log?: (msg: string) => void;
  now?: () => number;
}

/**
 * FNV-1a 32-bit — cheap deterministic hash for the sampling decision.
 * Exported: the settlement seam's per-point `sampled:<rate>` volume class
 * (llm-decision-quality-meter §5.6) rides this SAME convention
 * (`fnv1aSampleBucket(id) < rate` → write), keyed on the correlation id so a
 * given decision samples identically on replay.
 */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The deterministic sampling bucket in [0,1) — the log's own convention, shared with the seam's volume valve. */
export function fnv1aSampleBucket(s: string): number {
  return (fnv1a(s) % 10_000) / 10_000;
}

export class JudgmentProvenanceLog {
  private readonly dir: string;
  private readonly retentionDays: number;
  private readonly sampling: number;
  private readonly log: (msg: string) => void;
  private readonly nowFn: () => number;
  private buffer: ProvenanceRow[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> = Promise.resolve();
  private seq = 0;
  private lastRetentionSweepDay: string | null = null;
  /** When the judged text was last cleared. */
  private clearedAt: number | null = null;
  /** A clearing is queued and has not started: it covers every further request. */
  private clearWaiting = false;
  private clearRetryMs = CLEAR_RETRY_MS;
  private clearRetryTimer: NodeJS.Timeout | undefined;
  private counters = {
    decisionsWritten: 0,
    decisionsSampledOut: 0,
    outcomesWritten: 0,
    writeErrors: 0,
    /** §5.2 serve-discipline: caller-authored served labels replaced by the fixed markers. */
    labelClampViolations: 0,
    /** §5.4/FD3: outcome `grade` values failing the enum at write (field omitted, never stored). */
    invalidGradeDropped: 0,
    /** CMT-2880: a supplied stopGateEventId that was malformed or on another decision point (once per row). */
    stopGateEventIdRejected: 0,
    /** CMT-2880: caller-placed reserved stopGateEventId keys removed from a stop-check context (occurrences). */
    stopGateCallerKeyStripped: 0,
    /** CMT-2880: stop-check rows that had at least one caller-placed reserved key. */
    stopGateCallerKeyRows: 0,
    /** CMT-2880: a valid link not written because the context could not be copied inertly. */
    stopGateLinkUnavailableUnsupportedContext: 0,
    /** CMT-2880: a valid link not written because the producer's shape check refused the context. */
    stopGateLinkUnavailableShape: 0,
    /** CMT-2880: a valid link not written because `_contentFull` was present but not an object. */
    stopGateLinkUnavailableSlot: 0,
    /** CMT-2880: a valid link lost to the degenerate (skeleton) row clamp. */
    stopGateLinkUnavailableClamped: 0,
    /** CMT-2880: stop-check contexts refused by the producer's closed-shape check. */
    stopCheckContextShapeRejected: 0,
  };

  constructor(opts: JudgmentProvenanceLogOptions) {
    this.dir = opts.dir;
    this.retentionDays = opts.retentionDays && opts.retentionDays > 0 ? opts.retentionDays : 14;
    this.sampling = typeof opts.sampling === 'number' && opts.sampling >= 0 && opts.sampling <= 1 ? opts.sampling : 1.0;
    this.log = opts.log ?? (() => {});
    this.nowFn = opts.now ?? (() => Date.now());
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      // mkdirSync's mode is ignored when the dir pre-exists — assert it anyway.
      fs.chmodSync(this.dir, 0o700);
    } catch (err) {
      // @silent-fallback-ok: logged; provenance is observability — its dir init
      // failing must never break the decision path it audits (writes will
      // surface as writeErrors in status()).
      this.log(`[JudgmentProvenanceLog] dir init failed (observability only, non-fatal): ${(err as Error).message}`);
    }
    if (fs.existsSync(path.join(this.dir, CLEAR_MARK))) {
      this.clearedAt = this.nowFn();
      this.queueClear();
    }
  }

  /** One row per judgment call. Returns the row id (null = sampled out / failed). */
  recordDecision(input: DecisionRowInput): string | null {
    const now = this.nowFn();
    if (this.clearedAt !== null) {
      // A check that was asked before a deletion can answer after it.
      const madeAt = (input.context[CONTENT_FULL_KEY] as { judged?: { at?: number } } | undefined)?.judged?.at ?? 0;
      const context = madeAt <= this.clearedAt + CLEAR_QUIET_MS ? withoutJudgedText(input.context) : null;
      if (context) input = { ...input, context };
    }
    const id = `jp-${now.toString(36)}-${(this.seq++).toString(36)}`;
    const seamRow = typeof input.correlationId === 'string' && input.correlationId.length > 0;
    // Deterministic sampling (non-arbiter LEGACY rows only): hash the row
    // identity. Seam rows bypass this knob — their volume valve is the census
    // volume class, already applied at the settlement write (§5.6); applying
    // the legacy global knob on top would double-sample and make the declared
    // classes lie.
    if (!input.arbiter && !seamRow && this.sampling < 1) {
      const bucket = fnv1aSampleBucket(id);
      if (bucket >= this.sampling) {
        this.counters.decisionsSampledOut++;
        return null;
      }
    }
    // §5.2 serve-discipline on SEAM rows: the served label fields are bounded
    // enum-like values — a violation is replaced with the fixed marker and
    // counted, never stored. Legacy rows are byte-identical to pre-seam behavior.
    let decision = input.decision;
    let optionsPresented = input.optionsPresented;
    let promptId = input.promptId;
    if (seamRow) {
      const d = clampServedVerdictClass(input.decision);
      if (d.violated) this.counters.labelClampViolations++;
      decision = d.value;
      optionsPresented = (input.optionsPresented ?? []).map((o) => {
        const c = clampServedOptionLabel(o);
        if (c.violated) this.counters.labelClampViolations++;
        return c.value;
      });
      const p = clampServedPromptId(input.promptId);
      if (p.violated) this.counters.labelClampViolations++;
      promptId = p.value;
    }
    if (input.decisionPoint === STOP_CHECK_DECISION_POINT) {
      return this.recordStopCheckDecision(input, id, now, seamRow, { decision, optionsPresented, promptId });
    }
    // CMT-2880: the private stop-gate link exists only on stop-check rows.
    if (input.stopGateEventId !== undefined && input.stopGateEventId !== null) this.counters.stopGateEventIdRejected++;
    const projectContext = (context: Record<string, unknown>): string => {
      try {
        // CONTENT-BEARING CONTAINMENT. `contextRedacted` is a SERVED field: it is
        // returned by readRedacted() and is on the cross-machine allowlist
        // (REDACTED_PROVENANCE_FIELDS), so whatever lands here is readable locally AND
        // travels to peer machines on a pool merge. The scrubbers applied to it are
        // CREDENTIAL-shape scrubbers, not PII scrubbing — they will not remove ordinary
        // prose.
        //
        // That was safe while every envelope held identity + bounded code-derived
        // features only. A decision point that must retain genuine content for later
        // retrospective judging (decision-input-capture) breaks that assumption, and the
        // failure is silent: the body simply appears in a served field nobody re-audited.
        //
        // So the reserved top-level key `_contentFull` is machine-local BY CONSTRUCTION —
        // stripped here before the redacted projection is built, and therefore present
        // only in `contextFull`, which readRedacted omits. A builder that needs to retain
        // content puts it there and nowhere else. Non-content metadata ABOUT that content
        // (redaction kinds, truncation flags) stays in the visible envelope, because those
        // are exactly the fields a reader needs in order to trust the row.
        const { [CONTENT_FULL_KEY]: _contentFull, [ANSWER_HEAD_KEY]: _answerHead, ...redactable } = context;
        return JSON.stringify(scrub(redactable)).slice(0, REDACTED_CONTEXT_CLAMP);
      } catch {
        return '[unserializable-context]';
      }
    };
    let row: ProvenanceRow = {
      id,
      ts: new Date(now).toISOString(),
      kind: 'decision',
      component: input.component,
      decisionPoint: input.decisionPoint,
      contextFull: input.context,
      contextRedacted: projectContext(input.context),
      optionsPresented,
      decision,
      reason: scrubString(input.reason),
      floor: input.floor,
      fallbackRung: input.fallbackRung,
      arbiter: input.arbiter ?? false,
      model: input.model,
      door: input.door,
      tokensIn: input.tokensIn,
      tokensOut: input.tokensOut,
      latencyMs: input.latencyMs,
      templateFingerprint: input.templateFingerprint,
      ...(validProducerCorrelationId(input.producerCorrelationId) ? { producerCorrelationId: input.producerCorrelationId } : {}),
      ...(seamRow
        ? {
            correlationId: input.correlationId,
            promptId,
            contentClass: input.contentClass,
            mintedBy: input.mintedBy,
          }
        : {}),
    };
    // Only the finished row includes the settlement and escaped public projection.
    // Sacrifice the replay before the generic clamp discards the deferral evidence.
    const full = input.context[CONTENT_FULL_KEY] as Record<string, unknown> | undefined;
    const kept = input.decisionPoint === 'messaging-tone-gate' ? 'replayParts' : 'judged';
    if (full?.[kept]) {
      if (Buffer.byteLength(JSON.stringify(row)) > PROVENANCE_ROW_BYTE_CLAMP) {
        const { [kept]: dropped, ...remaining } = full;
        const context = {
          ...input.context, [CONTENT_FULL_KEY]: remaining,
          captureVersion: 'capture-oversize', captureBytes: Buffer.byteLength(JSON.stringify(dropped)),
        };
        row.contextFull = context;
        row.contextRedacted = projectContext(context);
      }
    }
    row = this.clampRow(row);
    this.enqueue(row);
    this.counters.decisionsWritten++;
    return id;
  }

  /**
   * CMT-2880 — the stop-check row path. The context is copied inertly (every
   * caller-placed reserved key removed) before EITHER projection is built; the
   * served `contextRedacted` is scrubbed over inert containers; the validated
   * typed producer link is then attached ONLY at `contextFull._contentFull`;
   * the row envelope and every container in it are null-prototype; the clamp
   * builds its head from the cleaned pre-insertion context. Every other
   * decision point keeps the original path byte-for-byte.
   */
  private recordStopCheckDecision(
    input: DecisionRowInput,
    id: string,
    now: number,
    seamRow: boolean,
    labels: { decision: string; optionsPresented: string[]; promptId: string | undefined },
  ): string {
    let link: string | undefined;
    if (input.stopGateEventId !== undefined && input.stopGateEventId !== null) {
      link = validStopGateEventId(input.stopGateEventId);
      if (!link) this.counters.stopGateEventIdRejected++;
    }
    let contextFull: unknown = UNSERIALIZABLE_CONTEXT;
    let contextRedacted = UNSERIALIZABLE_CONTEXT;
    let preInsertion: unknown = UNSERIALIZABLE_CONTEXT;
    if (input.contextShapeRejected) {
      this.counters.stopCheckContextShapeRejected++;
      if (link) this.counters.stopGateLinkUnavailableShape++;
      link = undefined;
    } else {
      const copy = inertContextCopy(input.context, STOP_GATE_EVENT_ID_KEY);
      if (!copy.ok || !isInertObject(copy.value)) {
        if (link) this.counters.stopGateLinkUnavailableUnsupportedContext++;
        link = undefined;
      } else {
        if (copy.stripped > 0) {
          this.counters.stopGateCallerKeyStripped += copy.stripped;
          this.counters.stopGateCallerKeyRows++;
        }
        const cleaned = copy.value;
        // Served projection: the cleaned context minus the private key, scrubbed over inert containers.
        const redactable = newInertObject();
        for (const k of Object.keys(cleaned)) if (k !== CONTENT_FULL_KEY && k !== ANSWER_HEAD_KEY) defineInert(redactable, k, cleaned[k]);
        try {
          contextRedacted = JSON.stringify(inertScrub(redactable)).slice(0, REDACTED_CONTEXT_CLAMP);
        } catch {
          // @silent-fallback-ok — the fixed marker, exactly as the original path.
          contextRedacted = UNSERIALIZABLE_CONTEXT;
        }
        preInsertion = cleaned;
        contextFull = cleaned;
        if (link) {
          const hasSlot = Object.prototype.hasOwnProperty.call(cleaned, CONTENT_FULL_KEY);
          const slot = hasSlot ? cleaned[CONTENT_FULL_KEY] : undefined;
          if (hasSlot && !isInertObject(slot)) {
            // Present but not an object: left exactly as given, no link (counted).
            this.counters.stopGateLinkUnavailableSlot++;
            link = undefined;
          } else {
            const privateSlot = newInertObject();
            if (slot) for (const k of Object.keys(slot)) defineInert(privateSlot, k, (slot as Record<string, unknown>)[k]);
            defineInert(privateSlot, STOP_GATE_EVENT_ID_KEY, link);
            const full = newInertObject();
            for (const k of Object.keys(cleaned)) if (k !== CONTENT_FULL_KEY) defineInert(full, k, cleaned[k]);
            defineInert(full, CONTENT_FULL_KEY, privateSlot);
            contextFull = full;
          }
        }
      }
    }
    const options = newInertArray();
    const given = labels.optionsPresented;
    const optionCount = Array.isArray(given) ? Math.min(given.length, 16) : 0;
    for (let i = 0; i < optionCount; i++) {
      // Own data descriptors only: a hole never reads through the prototype.
      const d = Object.getOwnPropertyDescriptor(given, String(i));
      defineInert(options, String(i), d && 'value' in d && typeof d.value === 'string' ? d.value : 'unclassified');
    }
    const row = inertRow({
      id,
      ts: new Date(now).toISOString(),
      kind: 'decision',
      component: input.component,
      decisionPoint: input.decisionPoint,
      contextFull,
      contextRedacted,
      optionsPresented: options,
      decision: labels.decision,
      reason: scrubString(input.reason),
      floor: input.floor,
      fallbackRung: input.fallbackRung,
      arbiter: input.arbiter ?? false,
      model: input.model,
      door: input.door,
      tokensIn: input.tokensIn,
      tokensOut: input.tokensOut,
      latencyMs: input.latencyMs,
      templateFingerprint: input.templateFingerprint,
      ...(validProducerCorrelationId(input.producerCorrelationId) ? { producerCorrelationId: input.producerCorrelationId } : {}),
      ...(seamRow
        ? { correlationId: input.correlationId, promptId: labels.promptId, contentClass: input.contentClass, mintedBy: input.mintedBy }
        : {}),
    });
    this.enqueue(this.clampStopCheckRow(row, preInsertion, link));
    this.counters.decisionsWritten++;
    return id;
  }

  /**
   * CMT-2880 — the 64KB clamp for stop-check rows. Tier 1 builds its head from
   * the cleaned PRE-insertion context (no link, every reserved key already
   * removed), then attaches the link only at its private path. Tier 2 (a
   * skeleton) carries no context and therefore no link (counted).
   */
  private clampStopCheckRow(row: ProvenanceRow, preInsertion: unknown, link: string | undefined): ProvenanceRow {
    if (Buffer.byteLength(JSON.stringify(row), 'utf8') <= PROVENANCE_ROW_BYTE_CLAMP) return row;
    const fields = row as unknown as Record<string, unknown>;
    const clampedContext = newInertObject();
    defineInert(clampedContext, 'truncated', true);
    defineInert(clampedContext, 'head', (JSON.stringify(preInsertion) ?? '').slice(0, 8_192));
    if (link) {
      const privateSlot = newInertObject();
      defineInert(privateSlot, STOP_GATE_EVENT_ID_KEY, link);
      defineInert(clampedContext, CONTENT_FULL_KEY, privateSlot);
    }
    const tier1Fields: Record<string, unknown> = {};
    for (const k of Object.keys(fields)) tier1Fields[k] = fields[k];
    tier1Fields.contextFull = clampedContext;
    tier1Fields.truncated = true;
    const tier1 = inertRow(tier1Fields);
    if (Buffer.byteLength(JSON.stringify(tier1), 'utf8') <= PROVENANCE_ROW_BYTE_CLAMP) return tier1;
    if (link) this.counters.stopGateLinkUnavailableClamped++;
    return inertRow({
      id: row.id,
      ts: row.ts,
      kind: row.kind,
      component: row.component,
      decisionPoint: row.decisionPoint,
      contextRedacted: (row.contextRedacted ?? '').slice(0, 512),
      decision: row.decision,
      fallbackRung: row.fallbackRung,
      truncated: true,
    });
  }

  /** A Jev settlement must wait for its audit row to reach disk before it can
   * skip the incumbent. Other callers may keep using buffered recordDecision().
   * A concurrent append failure conservatively returns null too. */
  async recordDecisionFlushed(input: DecisionRowInput): Promise<string | null> {
    const errorsBefore = this.counters.writeErrors;
    const id = this.recordDecision(input);
    if (!id) return null;
    await this.flush();
    return this.counters.writeErrors === errorsBefore ? id : null;
  }

  /**
   * Ground-truth annotation referencing a decision row (§3.5 outcome
   * annotation; llm-decision-quality-meter §5.4.1 keying). `decisionRef`
   * accepts EITHER the legacy JP row id (the two deterministic
   * SpawnAdmission/DuplicateSessionReconciler callsites — unchanged) OR a §5.1
   * correlation id (`d-`/`b-` mint prefixes) — outcome rows then join their
   * decision row on `correlationId`. `grading` carries the §5.4 write-integrity
   * fields (already validated by the annotate CHOKEPOINT — the JPL re-validates
   * the FD3 grade enum at write: an invalid grade is omitted + counted, never
   * stored).
   */
  annotateOutcome(
    decisionRef: string,
    component: string,
    outcome: Record<string, unknown>,
    grading?: { grade?: string; gradedBy?: string; ruleId?: string },
  ): void {
    const now = this.nowFn();
    const isCorrelationId = /^[db]-/.test(decisionRef);
    let grade = grading?.grade;
    if (grade !== undefined && grade !== 'right' && grade !== 'wrong' && grade !== 'unknown') {
      this.counters.invalidGradeDropped++;
      grade = undefined;
    }
    let row: ProvenanceRow = {
      id: `jp-${now.toString(36)}-${(this.seq++).toString(36)}`,
      ts: new Date(now).toISOString(),
      kind: 'outcome',
      component,
      ...(isCorrelationId ? { correlationId: decisionRef } : { decisionId: decisionRef }),
      outcome: scrub(outcome),
      ...(grade !== undefined ? { grade } : {}),
      ...(grading?.gradedBy !== undefined ? { gradedBy: grading.gradedBy } : {}),
      ...(grading?.ruleId !== undefined ? { ruleId: grading.ruleId } : {}),
    };
    row = this.clampRow(row);
    this.enqueue(row);
    this.counters.outcomesWritten++;
  }

  /** 64KB per-row byte clamp — truncate the full context, flag it, never drop. */
  private clampRow(row: ProvenanceRow): ProvenanceRow {
    let json = JSON.stringify(row);
    if (Buffer.byteLength(json, 'utf8') <= PROVENANCE_ROW_BYTE_CLAMP) return row;
    const clamped: ProvenanceRow = {
      ...row,
      contextFull: { truncated: true, head: JSON.stringify(row.contextFull ?? row.outcome ?? '').slice(0, 8_192) },
      outcome: row.kind === 'outcome' ? { truncated: true } : undefined,
      truncated: true,
    };
    json = JSON.stringify(clamped);
    if (Buffer.byteLength(json, 'utf8') <= PROVENANCE_ROW_BYTE_CLAMP) return clamped;
    // Degenerate oversize (a single huge string field) — keep the skeleton.
    return {
      id: row.id,
      ts: row.ts,
      kind: row.kind,
      component: row.component,
      decisionPoint: row.decisionPoint,
      contextRedacted: (row.contextRedacted ?? '').slice(0, 512),
      decision: row.decision,
      fallbackRung: row.fallbackRung,
      truncated: true,
    };
  }

  /** Async buffered appends only (§3.5 write discipline). */
  private enqueue(row: ProvenanceRow): void {
    this.buffer.push(row);
    if (this.buffer.length >= FLUSH_MAX_ROWS) {
      void this.flush();
      return;
    }
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => void this.flush(), FLUSH_INTERVAL_MS);
      this.flushTimer.unref?.();
    }
  }

  /** Serialized flush — appends ride one promise chain so rows never interleave. */
  flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const rows = this.buffer;
    if (rows.length === 0) return this.flushing;
    this.buffer = [];
    this.flushing = this.flushing.then(async () => {
      try {
        const file = this.fileForDay(new Date(this.nowFn()));
        const payload = rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
        await fsp.appendFile(file, payload, { mode: 0o600 });
        await this.retentionSweep();
      } catch (err) {
        this.counters.writeErrors++;
        this.log(`[JudgmentProvenanceLog] append failed (observability only, rows dropped): ${(err as Error).message}`);
      }
    });
    return this.flushing;
  }

  /**
   * A conversation was deleted: take the text that checks were shown, and their answers, out of every row. One question
   * holds words of several messages, so it goes for all of them. The rows themselves stay. Never throws.
   */
  clearJudgedText(): void {
    this.clearedAt = this.nowFn();
    this.buffer = this.buffer.map((row) => {
      const contextFull = withoutJudgedText(row.contextFull);
      return contextFull ? { ...row, contextFull } : row;
    });
    if (this.clearWaiting) return;
    this.markClearing();
    this.queueClear();
  }

  private markClearing(): void {
    try {
      fs.writeFileSync(path.join(this.dir, CLEAR_MARK), '', { mode: 0o600 });
    } catch (err) {
      // @silent-fallback-ok: logged; the clearing runs all the same, and a pass that is not complete tries the mark again.
      this.log(`[JudgmentProvenanceLog] the mark of a clearing could not be written: ${(err as Error).message}`);
    }
  }

  /** On the same chain as the appends, so no row is written into a file that is being replaced. */
  private queueClear(): void {
    if (this.clearWaiting) return;
    this.clearWaiting = true;
    this.flushing = this.flushing.then(async () => {
      this.clearWaiting = false;
      try {
        await this.clearDayFiles();
        // Asked again meanwhile: the mark is for the next pass.
        const mark = path.join(this.dir, CLEAR_MARK);
        if (!this.clearWaiting && fs.existsSync(mark)) SafeFsExecutor.safeUnlinkSync(mark, { operation: 'judgment-provenance clearing done' });
        // A try that still waits would take out text that was kept since, and nothing is left for it.
        clearTimeout(this.clearRetryTimer);
        this.clearRetryMs = CLEAR_RETRY_MS;
      } catch (err) {
        this.markClearing();
        this.log(`[JudgmentProvenanceLog] judged text is not completely cleared yet, trying again: ${(err as Error).message}`);
        clearTimeout(this.clearRetryTimer); // one try waits at a time, however many deletions came
        this.clearRetryTimer = setTimeout(() => this.queueClear(), this.clearRetryMs);
        this.clearRetryTimer.unref?.();
        this.clearRetryMs = Math.min(this.clearRetryMs * 2, CLEAR_RETRY_MAX_MS);
      }
    });
  }

  /** One day that cannot be cleared keeps none of the others from it; it is reported when all had their turn. */
  private async clearDayFiles(): Promise<void> {
    const gone = (err: NodeJS.ErrnoException): null => { if (err.code === 'ENOENT') return null; throw err; };
    let failed: unknown;
    for (const f of await fsp.readdir(this.dir).catch(gone) ?? []) {
      if (!/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)) continue;
      try {
        const file = path.join(this.dir, f);
        // A day that the clean-up removed meanwhile holds nothing any more.
        const content = await fsp.readFile(file, 'utf-8').catch(gone);
        if (content?.includes('"judged":')) await this.clearDayFile(file, content);
      } catch (err) {
        failed ??= err;
      }
    }
    if (failed) throw failed;
  }

  private async clearDayFile(file: string, content: string): Promise<void> {
    const lines = content.split('\n').filter(Boolean).flatMap((line) => {
      if (!line.includes('"judged":')) return [line];
      try {
        const row = JSON.parse(line) as ProvenanceRow;
        const contextFull = withoutJudgedText(row.contextFull);
        return [contextFull ? JSON.stringify({ ...row, contextFull }) : line];
      } catch {
        return []; // @silent-fallback-ok: a torn row no reader can use, and its text has to go
      }
    });
    const next = `${file}.clearing`;
    await fsp.writeFile(next, `${lines.join('\n')}\n`, { mode: 0o600 });
    await fsp.rename(next, file);
  }

  private fileForDay(d: Date): string {
    const day = d.toISOString().slice(0, 10);
    return path.join(this.dir, `${day}.jsonl`);
  }

  /** Delete day-files older than retention — once per day, via SafeFsExecutor. */
  private async retentionSweep(): Promise<void> {
    const today = new Date(this.nowFn()).toISOString().slice(0, 10);
    if (this.lastRetentionSweepDay === today) return;
    this.lastRetentionSweepDay = today;
    try {
      const cutoff = this.nowFn() - this.retentionDays * 86_400_000;
      const files = await fsp.readdir(this.dir);
      for (const f of files) {
        const m = f.match(/^(\d{4}-\d{2}-\d{2})\.jsonl$/);
        if (!m) continue;
        const fileDayMs = Date.parse(`${m[1]}T00:00:00.000Z`);
        if (Number.isFinite(fileDayMs) && fileDayMs < cutoff) {
          await SafeFsExecutor.safeUnlink(path.join(this.dir, f), {
            operation: `judgment-provenance retention (${this.retentionDays}d)`,
          });
        }
      }
    } catch (err) {
      this.log(`[JudgmentProvenanceLog] retention sweep failed (non-fatal): ${(err as Error).message}`);
    }
  }

  /**
   * The ONLY read surface (`GET /judgment-provenance`): REDACTED rows, newest
   * first. The full context never crosses this method — redaction happens by
   * OMISSION of the machine-local field plus the write-time scrub of everything
   * else (redact-on-serving-machine, §3.5).
   */
  async readRedacted(opts?: { limit?: number; sinceMs?: number }): Promise<RedactedProvenanceRow[]> {
    const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 1_000);
    const sinceMs = opts?.sinceMs;
    await this.flush();
    const out: RedactedProvenanceRow[] = [];
    let files: string[];
    try {
      files = (await fsp.readdir(this.dir))
        .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
        .sort()
        .reverse();
    } catch {
      // @silent-fallback-ok: no readable provenance dir → the honest empty
      // read (a fresh install has no rows); status() carries writeErrors.
      return [];
    }
    for (const f of files) {
      if (out.length >= limit) break;
      let content: string;
      try {
        content = await fsp.readFile(path.join(this.dir, f), 'utf-8');
      } catch {
        continue;
      }
      const lines = content.split('\n').filter((l) => l.trim().length > 0).reverse();
      for (const line of lines) {
        if (out.length >= limit) break;
        try {
          const row = JSON.parse(line) as ProvenanceRow;
          if (sinceMs && Date.parse(row.ts) < sinceMs) continue;
          const { contextFull: _full, ...redacted } = row;
          // Rows written before the head left the served copy are cleaned here; the file stays as it is.
          dropAnswerHead(redacted);
          out.push(redacted);
        } catch {
          /* @silent-fallback-ok: a torn/corrupt row is skipped — the read surface is observability. */
        }
      }
    }
    return out;
  }

  /**
   * Internal typed projection over the EXISTING provenance store for ACT-896.
   * This is intentionally not a second ledger and not an HTTP surface. Corrupt,
   * truncated, non-tone, or shape-invalid rows are skipped toward silence.
   */
  async readDeferralPatternObservations(opts?: {
    limit?: number;
    sinceMs?: number;
  }): Promise<DeferralPatternProvenanceObservation[]> {
    const limit = Math.min(Math.max(opts?.limit ?? 1_000, 1), 10_000);
    const sinceMs = opts?.sinceMs;
    await this.flush();
    const out: DeferralPatternProvenanceObservation[] = [];
    let files: string[];
    try {
      files = (await fsp.readdir(this.dir))
        .filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
        .sort()
        .reverse();
    } catch {
      /* @silent-fallback-ok — absent provenance storage means no observations. */
      return [];
    }
    for (const f of files) {
      if (out.length >= limit) break;
      let content: string;
      try {
        content = await fsp.readFile(path.join(this.dir, f), 'utf-8');
      } catch {
        /* @silent-fallback-ok — internal observability projection skips unreadable days. */
        continue;
      }
      for (const line of content.split('\n').filter(Boolean).reverse()) {
        if (out.length >= limit) break;
        try {
          const row = JSON.parse(line) as ProvenanceRow;
          if (row.kind !== 'decision' || row.decisionPoint !== 'messaging-tone-gate') continue;
          const observedAt = Date.parse(row.ts);
          if (!Number.isFinite(observedAt) || (sinceMs !== undefined && observedAt < sinceMs)) continue;
          const context = row.contextFull;
          if (!context || typeof context !== 'object' || Array.isArray(context)) continue;
          const c = context as Record<string, unknown>;
          const candidate = c.candidate;
          if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
          const candidateSha256 = (candidate as Record<string, unknown>).sha256;
          if (
            typeof c.deferralShapeDetected !== 'boolean' ||
            typeof candidateSha256 !== 'string' ||
            !/^[0-9a-f]{64}$/i.test(candidateSha256)
          ) {
            continue;
          }
          out.push({
            observedAt,
            deferralShapeDetected: c.deferralShapeDetected,
            candidateSha256: candidateSha256.toLowerCase(),
          });
        } catch {
          /* @silent-fallback-ok — internal observability projection skips torn rows */
        }
      }
    }
    return out;
  }

  status(): { dir: string; retentionDays: number; sampling: number; buffered: number; counters: Record<string, number> } {
    return {
      dir: this.dir,
      retentionDays: this.retentionDays,
      sampling: this.sampling,
      buffered: this.buffer.length,
      counters: { ...this.counters },
    };
  }

  /** Flush pending rows (shutdown path). */
  async close(): Promise<void> {
    await this.flush();
  }
}

/* ── Content-class envelope builders (llm-decision-quality-meter §5.2) ──────
 * Enrolling callsites do NOT hand-roll their `options.provenance.context`
 * shape — they build it through the builder matching their census-declared
 * content class, so the containment posture (identity + bounded features,
 * never full bodies) is structural, not remembered. The builders scrub +
 * clamp at BUILD time, so even the machine-local `contextFull` copy holds
 * only bounded, credential-scrubbed values. */

/** Max keys a bounded context envelope keeps (excess is dropped, flagged). */
const BOUNDED_CONTEXT_MAX_KEYS = 64;
/** Max scalar items a bounded array keeps. */
const BOUNDED_ARRAY_MAX_ITEMS = 32;

function boundValue(v: unknown, depth: number): unknown {
  if (v === null) return null;
  switch (typeof v) {
    case 'boolean':
      return v;
    case 'number':
      return Number.isFinite(v) ? v : String(v);
    case 'string':
      return scrubString(v).slice(0, CONTEXT_HEAD_CLAMP);
    case 'object':
      break;
    default:
      return undefined; // functions/symbols/undefined are dropped
  }
  if (Array.isArray(v)) {
    return v.slice(0, BOUNDED_ARRAY_MAX_ITEMS).map((item) => {
      const b = boundValue(item, depth + 1);
      return b === undefined ? null : b;
    });
  }
  if (depth >= 2) {
    // Too deep for a bounded envelope — collapse to a scrubbed JSON head.
    try {
      return (JSON.stringify(scrub(scrubJsonValueForStore(v))) ?? '').slice(0, CONTEXT_HEAD_CLAMP);
    } catch {
      // @silent-fallback-ok: a cyclic/unserializable deep value becomes a fixed
      // marker — the envelope builder must never throw into an enrolling callsite.
      return '[unserializable]';
    }
  }
  const out: Record<string, unknown> = {};
  let kept = 0;
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (kept >= BOUNDED_CONTEXT_MAX_KEYS) {
      out._truncatedKeys = true;
      break;
    }
    const bounded = boundValue(val, depth + 1);
    if (bounded === undefined) continue;
    out[k.slice(0, 64)] = bounded;
    kept++;
  }
  return out;
}

/**
 * The generic bounded-context builder (content class `metadata`, and the base
 * every content-bearing builder composes over): code-authored facts — ids,
 * hashes, booleans, numbers, enums — plus AT MOST 300-char scrubbed string
 * heads. Strings are credential-scrubbed + clamped, arrays and nesting are
 * bounded, functions/symbols dropped. Deterministic and never throws.
 */
export function buildBoundedContext(fields: Record<string, unknown>): Record<string, unknown> {
  return (boundValue(fields ?? {}, 0) ?? {}) as Record<string, unknown>;
}

/**
 * Complete SHA-256 identity encoded as four short groups. The credential
 * scrubber intentionally redacts uninterrupted high-entropy runs of 32+
 * characters; grouping makes this value unambiguously a digest while retaining
 * all 256 bits for exact case correlation.
 */
export function buildStructuredSha256Identity(value: string | Buffer): string {
  const hex = crypto.createHash('sha256').update(value).digest('hex');
  return `sha256:${hex.match(/.{16}/g)!.join(':')}`;
}

/**
 * Keys that would smuggle a full body into a content-bearing envelope — the
 * transcript-slice builder DROPS them from `extra` (§5.2: the provenance store
 * must not become a second transcript/message archive). Identity + bounded
 * features only.
 */
const CONTENT_BODY_KEYS: ReadonlySet<string> = new Set([
  'text',
  'body',
  'raw',
  'transcript',
  'content',
  'message',
  'messages',
  'prompt',
  'output',
  'response',
]);

/**
 * Content-bearing envelope for decisions judged over a transcript/message
 * SLICE (completion judges, sentinels): the slice enters as IDENTITY (hash +
 * bounds) — never text. `extra` (e.g. the StopSignals corroboration block)
 * rides the generic bounded builder with body-shaped keys structurally
 * dropped.
 */
export function buildTranscriptSliceIdentityContext(
  slice: {
    /** Content hash of the exact slice handed to the model. */
    sliceHash: string;
    startOffset?: number;
    endOffset?: number;
    lineCount?: number;
    byteLength?: number;
    /** A bounded label naming the source (e.g. 'autonomous-run-transcript'). */
    source?: string;
  },
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  const bounds: Record<string, number> = {};
  for (const k of ['startOffset', 'endOffset', 'lineCount', 'byteLength'] as const) {
    const v = slice[k];
    if (typeof v === 'number' && Number.isFinite(v)) bounds[k] = v;
  }
  const filteredExtra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(extra ?? {})) {
    if (CONTENT_BODY_KEYS.has(k.toLowerCase())) continue;
    filteredExtra[k] = v;
  }
  return {
    sliceHash: scrubString(String(slice.sliceHash ?? '')).slice(0, 128),
    sliceBounds: bounds,
    ...(slice.source ? { source: scrubString(String(slice.source)).slice(0, 128) } : {}),
    ...buildBoundedContext(filteredExtra),
  };
}
