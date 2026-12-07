/**
 * Project Momentum S11: the daily purpose review's journal records (docs/specs/project-momentum-s11-purpose-review.md §11).
 *
 * Pure: types, the flag and capability gate readers, record keys, and the receive validator for every S11 record type.
 * Every S11 record goes into the existing `project-momentum-record` kind through Momentum's paced outbox. Each body is
 * bounded at 64 KB (the journal refuses a line over 80 KB), keeps only its own listed top-level fields, and carries
 * either the lease epoch it was written under or, for the self-describing writers, the id of the machine it describes,
 * which must equal the journal entry's origin (§11 "Writers checked against their origin").
 *
 * Signal only: nothing here decides a verdict. Validators refuse and name the limit; they never truncate.
 */
import crypto from 'node:crypto';
import { isValidConversationKey } from './ChiefOfStaffStore.js';

/** The agent-wide key for S11 records that belong to no one project (slots, claims, readings, markers, pages). */
export const PURPOSE_AGENT_KEY = 'momentum:purpose';

/** The capability every pool machine advertises before the built-in review does anything (§1). */
export const PURPOSE_REVIEW_CAPABILITY = 'projectMomentumPurposeReview';

/** The validator refuses any S11 body over this many bytes of JSON (§11 Line limit and pages). */
export const PURPOSE_RECORD_MAX_BYTES = 64 * 1024;
/** One page holds at most this much scrubbed content (§11). */
export const PURPOSE_PAGE_MAX_BYTES = 64 * 1024;
/** A worktree reading pages beyond this many entries (Fixed limits). */
export const WORKTREE_READING_MAX_ENTRIES = 200;
/** Commit ids per worktree entry (a starting value, Fixed limits). */
export const WORKTREE_ENTRY_MAX_COMMITS = 500;

export const PURPOSE_RECORD_TYPES = [
  'purpose-slot', 'lease-claim', 'purpose-record', 'purpose-verdict', 'purpose-baseline', 'purpose-page',
  'purpose-tree-mismatch', 'purpose-worktree-reading', 'purpose-pr-link', 'purpose-delivery-receipt',
  'purpose-intake-seen', 'purpose-deliverable', 'purpose-brief', 'purpose-held-decision', 'purpose-outcome',
  'purpose-final-marker',
] as const;
export type PurposeRecordType = typeof PURPOSE_RECORD_TYPES[number];
export function isPurposeRecordType(t: unknown): t is PurposeRecordType {
  return typeof t === 'string' && (PURPOSE_RECORD_TYPES as ReadonlyArray<string>).includes(t);
}

/** Records written by one specific machine about itself: the body's `machineId` must equal the entry's origin (§11). */
export const SELF_DESCRIBING_TYPES: ReadonlySet<PurposeRecordType> = new Set([
  'purpose-worktree-reading', 'purpose-pr-link', 'purpose-delivery-receipt', 'purpose-intake-seen', 'lease-claim', 'purpose-final-marker',
]);

/** Records that sit under the agent-wide key rather than a project's conversation key. */
export const AGENT_WIDE_TYPES: ReadonlySet<PurposeRecordType> = new Set([
  'purpose-slot', 'lease-claim', 'purpose-page', 'purpose-worktree-reading', 'purpose-delivery-receipt', 'purpose-intake-seen', 'purpose-final-marker', 'purpose-outcome',
]);

/**
 * Verdict values (§5). `unreachable` (Amendment after PR review, ask 3): the project's bound session could not be reached
 * and the window holds no evidence of its own, a finding distinct from a quiet session (`no-delivery-observed`) and from
 * drift.
 */
export const VERDICT_VALUES = ['aligned', 'partly', 'drifted', 'no-delivery-observed', 'not-started', 'unreachable', 'finished', 'paused', 'closed', 'couldnt-check'] as const;
export type VerdictValue = typeof VERDICT_VALUES[number];
/** Result-file ratings the unchanged S8 reader accepts (§7). */
export const RATING_VALUES = ['on-goal', 'drifting', 'stalled', 'unconfirmed', 'blocked', 'paused', 'finished', 'merged', 'closed'] as const;
export type RatingValue = typeof RATING_VALUES[number];
/** Brief delivery states (§11 purpose-brief). */
export const BRIEF_STATES = ['attempted', 'accepted', 'not-accepted', 'handed-off', 'delivered', 'failed', 'unknown', 'superseded', 'not-sent-observe', 'held-budget', 'couldnt-send'] as const;
export type BriefState = typeof BRIEF_STATES[number];
export const SLOT_KINDS = ['daily', 'window', 'self-check'] as const;
export type SlotKind = typeof SLOT_KINDS[number];

export class PurposeRecordError extends Error {
  constructor(readonly field: string, readonly limit: string) { super(`purpose-review: ${field} refused (${limit})`); }
}

const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const MACHINE_RE = /^[\w.-]{1,128}$/;
const ID_RE = /^[A-Za-z0-9_.:\/-]{1,200}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const SHA_RE = /^[0-9a-f]{7,64}$/;

type Check = (v: unknown) => boolean;
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const int = (min: number, max: number): Check => (v) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const str = (max: number): Check => (v) => typeof v === 'string' && v.length > 0 && v.length <= max && !CONTROL_RE.test(v);
const anyStr = (max: number): Check => (v) => typeof v === 'string' && v.length <= max;
const idv: Check = (v) => typeof v === 'string' && ID_RE.test(v);
const machine: Check = (v) => typeof v === 'string' && MACHINE_RE.test(v);
const oneOf = (list: ReadonlyArray<string>): Check => (v) => typeof v === 'string' && list.includes(v);
const bool: Check = (v) => typeof v === 'boolean';
const iso: Check = (v) => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
const hex64: Check = (v) => typeof v === 'string' && HEX64.test(v);
const sha: Check = (v) => typeof v === 'string' && SHA_RE.test(v);
const list = (max: number, each: Check): Check => (v) => Array.isArray(v) && v.length <= max && v.every(each);
const obj: Check = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const convKey: Check = (v) => isValidConversationKey(v);
const date8: Check = (v) => typeof v === 'string' && /^\d{8}$/.test(v);

interface Field { f: Check; optional: boolean }
const req = (f: Check): Field => ({ f, optional: false });
const opt = (f: Check): Field => ({ f, optional: true });

/** The epoch field every lease-holder record carries (§1 Lease holder only). */
const EPOCH = req(int(0, Number.MAX_SAFE_INTEGER));
const AT = req(num);

/**
 * One field table per S11 record type. Only these top-level fields are kept; nested values are bounded JSON checked by
 * the listed predicate. A missing required field, or any check failing, refuses the record.
 */
export const PURPOSE_BODY_FIELDS: Readonly<Record<PurposeRecordType, Record<string, Field>>> = {
  'purpose-slot': {
    slotId: req(idv), kind: req(oneOf(SLOT_KINDS)), scheduledAt: req(num), windowStart: req(num), windowEnd: req(num), timezone: req(str(64)),
    leaseEpoch: EPOCH, state: req(oneOf(['claimed', 'complete', 'skipped', 'coalesced', 'unpublished', 'unknown'])),
    watermarks: opt(obj), measuredSpendCents: opt(num), overrunCents: opt(num), folderDate: opt(date8),
    // the manifest (§7): every expected project with its verdict reference or its omission reason, and the page hashes
    // (the unset standing project has no conversation: its omission sits under the agent-wide key, §9)
    manifest: opt(list(2_000, (e) => obj(e) && (convKey((e as Record<string, unknown>).conversationKey) || (e as Record<string, unknown>).conversationKey === 'momentum:purpose'))),
    pageHashes: opt(list(4_000, hex64)), manifestHash: opt(hex64),
    skipReason: opt(oneOf(['eligible-set-empty'])), coalesced: opt(oneOf(['missed-slots', 'date-collision'])), collidingDate: opt(date8),
    unpublished: opt(oneOf(['no-shared-medium'])), unknownReason: opt(oneOf(['unreplicated-local-final'])),
    note: opt(anyStr(300)), at: AT,
  },
  'lease-claim': { machineId: req(machine), epoch: req(int(1, Number.MAX_SAFE_INTEGER)), at: AT },
  'purpose-record': {
    conversationKey: req(convKey), revision: req(int(1, Number.MAX_SAFE_INTEGER)), hash: req(hex64), leaseEpoch: EPOCH,
    // quote references with their attribution level; texts live in pages
    quotes: req(list(400, obj)), coverage: req(obj), access: req(obj), contextAnchorRef: opt(str(200)),
    planApproval: opt(oneOf(['approved', 'approval-not-found', 'none'])), complete: req(bool), pageHashes: opt(list(400, hex64)), at: AT,
  },
  'purpose-verdict': {
    conversationKey: req(convKey), slotId: req(idv), leaseEpoch: EPOCH, verdict: req(oneOf(VERDICT_VALUES)), predicates: req(obj),
    couldntCheck: opt(str(120)), verdictWhy: req(anyStr(600)), items: req(list(1_000, obj)), blockers: opt(list(64, obj)),
    coverage: req(obj), rating: opt(oneOf(RATING_VALUES)), supportOnly: opt(bool), recordRef: opt(hex64), access: req(obj),
    pageHashes: opt(list(400, hex64)), at: AT,
  },
  'purpose-baseline': { conversationKey: req(convKey), slotId: req(idv), leaseEpoch: EPOCH, prs: req(list(200, obj)), worktrees: req(list(200, obj)), at: AT },
  'purpose-page': { hash: req(hex64), leaseEpoch: EPOCH, access: req(obj), content: req(anyStr(PURPOSE_PAGE_MAX_BYTES)), referencedBy: req(str(200)), at: AT },
  'purpose-tree-mismatch': {
    conversationKey: req(convKey), nodeId: req(idv), slotId: req(idv), leaseEpoch: EPOCH, reason: req(anyStr(600)), expiresAt: req(num),
    ownerApprovedPlanItem: req(bool), release: opt(oneOf(['change', 'chief-of-staff', 'owner-card', 'expiry'])), releaseReason: opt(anyStr(300)), cardId: opt(str(120)), at: AT,
  },
  'purpose-worktree-reading': {
    machineId: req(machine), readAt: req(num), page: req(int(0, 1_000)), pages: req(int(1, 1_000)), prOpener: req(bool),
    entries: req(list(WORKTREE_READING_MAX_ENTRIES, (e) => {
      const r = e as Record<string, unknown>;
      return obj(e) && hex64(r.pathHash) && (r.conversationKey === null || convKey(r.conversationKey)) && (r.head === null || sha(r.head))
        && list(WORKTREE_ENTRY_MAX_COMMITS, (c) => obj(c) && sha((c as Record<string, unknown>).id) && bool((c as Record<string, unknown>).pushed))(r.commits)
        && bool(r.truncated) && int(0, Number.MAX_SAFE_INTEGER)(r.leftOut);
    })),
    at: AT,
  },
  'purpose-pr-link': { machineId: req(machine), pr: req(int(1, 10_000_000)), headSha: req(sha), sessionName: req(str(200)), conversationKey: req(convKey), linkedAt: req(num), at: AT },
  'purpose-delivery-receipt': { machineId: req(machine), briefId: req(idv), state: req(oneOf(['consumed', 'responded'])), at: AT },
  'purpose-intake-seen': { machineId: req(machine), briefId: req(idv), slotId: req(idv), expiresAt: req(num), at: AT },
  'purpose-deliverable': {
    conversationKey: req(convKey), deliverableId: req(idv), leaseEpoch: EPOCH, what: req(str(400)), proposedDate: req((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)),
    messageRefs: req(list(32, str(200))), slotId: req(idv), state: opt(oneOf(['proposed', 'closed'])), at: AT,
  },
  'purpose-brief': {
    conversationKey: req(convKey), briefId: req(idv), slotId: req(idv), audience: req(str(200)), stage: req(str(40)), leaseEpoch: EPOCH,
    recordRevision: req(int(0, Number.MAX_SAFE_INTEGER)), state: req(oneOf(BRIEF_STATES)), reason: opt(anyStr(300)), receiptRef: opt(idv),
    envelopeHash: opt(hex64), suppressed: opt(list(32, str(120))), destinationMachine: opt(machine), audienceAccess: opt(str(40)), builtFromOwner: opt(machine), at: AT,
  },
  'purpose-held-decision': {
    conversationKey: req(convKey), decisionId: req(idv), leaseEpoch: EPOCH, action: req(oneOf(['close', 'merge-into', 'accept-plan-change'])),
    targets: req(list(16, str(200))), cardId: req(str(120)), note: opt(anyStr(600)), state: opt(oneOf(['open', 'approved', 'declined'])), at: AT,
  },
  'purpose-outcome': {
    subjectType: req(oneOf(['verdict', 'brief', 'tree-mismatch', 'upstream', 'requested-by-sample', 'prototype-comparison'])), subjectRef: req(idv), leaseEpoch: EPOCH,
    outcome: req(str(80)), path: opt(str(40)), assessed: opt(bool),
    // Amendment ask 4: the observe-mode side-by-side comparison with the prototype's verdict file (read-only source).
    s11Verdict: opt(oneOf(VERDICT_VALUES)), prototypeVerdict: opt(str(40)), prototypeRef: opt(str(300)), slotId: opt(idv), at: AT,
  },
  'purpose-final-marker': { machineId: req(machine), slotId: req(idv), candidatePath: req(str(300)), candidateHash: req(hex64), epoch: req(int(1, Number.MAX_SAFE_INTEGER)), at: AT },
};

/**
 * Validate one S11 body: size first (named limit), then the field table, then the origin check for self-describing
 * writers (the body's machine id must equal the journal entry's origin). `origin` is undefined only on the local write
 * path, where the writer stamps its own id.
 */
export function validatePurposeBody(type: PurposeRecordType, b: unknown, origin?: string): Record<string, unknown> {
  if (!obj(b)) throw new PurposeRecordError('body', 'an object');
  let bytes = 0;
  try { bytes = Buffer.byteLength(JSON.stringify(b), 'utf8'); } catch { throw new PurposeRecordError('body', 'serializable JSON'); }
  if (bytes > PURPOSE_RECORD_MAX_BYTES) throw new PurposeRecordError('body', `at most ${PURPOSE_RECORD_MAX_BYTES} bytes (got ${bytes}); large evidence goes to purpose-page records`);
  const o = b as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(PURPOSE_BODY_FIELDS[type])) {
    if (o[k] === undefined || o[k] === null) {
      if (!spec.optional) throw new PurposeRecordError(k, 'required');
      continue;
    }
    if (!spec.f(o[k])) throw new PurposeRecordError(k, `not a valid ${type} field`);
    out[k] = o[k];
  }
  // A record written under a machine's local epoch fence (no lease coordinator, §1) says so: its epoch is on a different
  // scale from the lease's and is never compared with, or tied against, a lease epoch.
  if (o.local === true && ('leaseEpoch' in out || 'epoch' in out)) out.local = true;
  if (SELF_DESCRIBING_TYPES.has(type) && origin !== undefined && out.machineId !== origin) {
    throw new PurposeRecordError('machineId', 'must equal the journal entry origin');
  }
  if (type === 'purpose-page') {
    // A page's hash covers both its content and its access scope (§11), so the same content under a narrower scope is a
    // different page. Verified on every replica.
    if (pageHash(String(out.content), out.access as Record<string, unknown>) !== out.hash) throw new PurposeRecordError('hash', 'the hash of the content and access scope');
  }
  return out;
}

/** Which conversation key a type sits under: agent-wide types under PURPOSE_AGENT_KEY, the rest under a project key. */
export function purposeKeyOk(type: PurposeRecordType, conversationKey: unknown): boolean {
  if (AGENT_WIDE_TYPES.has(type)) return conversationKey === PURPOSE_AGENT_KEY || (type === 'purpose-outcome' && isValidConversationKey(conversationKey));
  return isValidConversationKey(conversationKey);
}

/** Canonical JSON: sorted keys at every level, so every machine hashes the same bytes. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}

export function sha256Hex(s: string): string { return crypto.createHash('sha256').update(s).digest('hex'); }

/** A page's address: the hash of its content AND its access scope (§11). */
export function pageHash(content: string, access: Record<string, unknown>): string {
  return sha256Hex(`purpose-page\u0000${canonicalJson(access)}\u0000${content}`);
}

/** The deterministic, event-keyed record key (same shape as Momentum's own keys). */
export function purposeRecordKey(type: PurposeRecordType, conversationKey: string, parts: ReadonlyArray<string>): string {
  const h = crypto.createHash('sha256');
  h.update(`project-momentum\u0000${type}\u0000${conversationKey}`);
  for (const p of parts) h.update(`\u0000${p}`);
  return `${type}:${h.digest('hex').slice(0, 40)}`;
}

// ── The flag, the mode and the capability gate (§1) ─────────────────────────────────────────────────────────────

export type PurposeMode = 'observe' | 'dispatch';

export interface PurposeReviewConfig {
  enabled: boolean;
  mode: PurposeMode;
  dir: string | null;
  standingProjectKey: string | null;
  maxDailyCents: number;
  split: { 'purpose-records': number; 'purpose-daily': number; 'purpose-window': number; 'purpose-self-review': number };
  dailyAt: string;
  windowsAt: string[];
  selfCheckHours: number;
  wakingHours: { start: number; end: number };
}

/** The four model components and their starting split of the daily cap (§12). */
export const PURPOSE_COMPONENTS = ['purpose-records', 'purpose-daily', 'purpose-window', 'purpose-self-review'] as const;
export type PurposeComponent = typeof PURPOSE_COMPONENTS[number];
export const DEFAULT_SPLIT: PurposeReviewConfig['split'] = { 'purpose-records': 100, 'purpose-daily': 250, 'purpose-window': 100, 'purpose-self-review': 50 };
/** The per-call ceiling (a starting value, §12). */
export const PER_CALL_CEILING_CENTS = 30;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Read the built-in review's config. Off unless `builtin.enabled === true`; observe unless `builtin.mode === 'dispatch'`. */
export function readPurposeReviewConfig(config: unknown): PurposeReviewConfig {
  const pm = (config as { projectMomentum?: { purposeReview?: Record<string, unknown> } } | null | undefined)?.projectMomentum?.purposeReview ?? {};
  const b = (pm.builtin && typeof pm.builtin === 'object' ? pm.builtin : {}) as Record<string, unknown>;
  const llm = (pm.llm && typeof pm.llm === 'object' ? pm.llm : {}) as Record<string, unknown>;
  const cap = typeof llm.maxDailyCents === 'number' && Number.isFinite(llm.maxDailyCents) && llm.maxDailyCents >= 0 ? Math.min(llm.maxDailyCents, 100_000) : 500;
  const splitIn = (llm.split && typeof llm.split === 'object' ? llm.split : {}) as Record<string, unknown>;
  const split = { ...DEFAULT_SPLIT };
  for (const c of PURPOSE_COMPONENTS) { const v = splitIn[c]; if (typeof v === 'number' && Number.isFinite(v) && v >= 0) split[c] = v; }
  // The split is a judgment WITHIN the total (§12): never let the parts exceed the hard ceiling.
  const sum = PURPOSE_COMPONENTS.reduce((s, c) => s + split[c], 0);
  if (sum > cap && sum > 0) for (const c of PURPOSE_COMPONENTS) split[c] = Math.floor((split[c] * cap) / sum);
  const sched = (pm.schedule && typeof pm.schedule === 'object' ? pm.schedule : {}) as Record<string, unknown>;
  const dailyAt = typeof sched.dailyAt === 'string' && HHMM.test(sched.dailyAt) ? sched.dailyAt : '21:00';
  const windowsAt = Array.isArray(sched.windowsAt) && sched.windowsAt.every((w) => typeof w === 'string' && HHMM.test(w)) ? (sched.windowsAt as string[]).slice(0, 12) : ['09:00', '13:00', '17:00'];
  const selfCheckHours = typeof sched.selfCheckHours === 'number' && sched.selfCheckHours >= 1 && sched.selfCheckHours <= 24 ? sched.selfCheckHours : 3;
  const wh = (sched.wakingHours && typeof sched.wakingHours === 'object' ? sched.wakingHours : {}) as Record<string, unknown>;
  const whStart = typeof wh.start === 'number' && Number.isInteger(wh.start) && wh.start >= 0 && wh.start <= 23 ? wh.start : 7;
  const whEnd = typeof wh.end === 'number' && Number.isInteger(wh.end) && wh.end >= 1 && wh.end <= 24 ? wh.end : 23;
  return {
    enabled: b.enabled === true,
    mode: b.mode === 'dispatch' ? 'dispatch' : 'observe',
    dir: typeof pm.dir === 'string' && pm.dir.length > 0 ? pm.dir : null,
    standingProjectKey: isValidConversationKey(pm.standingProjectKey) ? pm.standingProjectKey : null,
    maxDailyCents: cap, split, dailyAt, windowsAt, selfCheckHours, wakingHours: { start: whStart, end: whEnd },
  };
}

/**
 * The capability gate (§1): open only while `projectMomentum.enabled` is on, the built-in flag is on, and every pool
 * machine (this one included) advertises the S11 capability. A machine with no advert closes it. Re-read on every use.
 */
export function purposeGateOpen(
  config: { momentumEnabled: boolean; builtinEnabled: boolean },
  machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>,
  self: { machineId: string; advertises: boolean },
): boolean {
  if (!config.momentumEnabled || !config.builtinEnabled || !self.advertises) return false;
  return machines.every((m) => m.machineId === self.machineId || m.stateSyncReceive?.[PURPOSE_REVIEW_CAPABILITY] === true);
}

/** The effective mode: dispatch only when configured AND the pool may publish (§1 Pool size and the lease medium). */
export function effectiveMode(configured: PurposeMode, pool: PoolPosture): PurposeMode {
  return configured === 'dispatch' && pool.mayFinalize ? 'dispatch' : 'observe';
}

export interface PoolPosture {
  /** Counted from the registry's paired machines, never from the reachable peers. */
  size: 'one' | 'several';
  /** A pool of one, or a pool of several with the shared git medium and pushes on. */
  mayFinalize: boolean;
  /** Why it may not, when it may not. */
  reason: 'no-shared-medium' | null;
}

/** §1: pool size from the registry's paired machines; finalize only on a pool of one or with a pushing git medium. */
export function poolPosture(pairedMachineCount: number, medium: { hasNoSharedMedium: boolean; pushesOn: boolean }): PoolPosture {
  if (pairedMachineCount <= 1) return { size: 'one', mayFinalize: true, reason: null };
  if (medium.hasNoSharedMedium || !medium.pushesOn) return { size: 'several', mayFinalize: false, reason: 'no-shared-medium' };
  return { size: 'several', mayFinalize: true, reason: null };
}

// ── momentum-state kinds S11 adds (§11) ─────────────────────────────────────────────────────────────────────────

/** Validate the three S11 `momentum-state` kinds; returns null for a kind that is not S11's. */
export function validatePurposeStateKind(o: Record<string, unknown>): Record<string, unknown> | null {
  if (o.kind === 'cutover') {
    const ok = (o.mode === 'scripts' || o.mode === 'builtin') && iso(o.at) && (o.lastDailySlot === null || o.lastDailySlot === undefined || idv(o.lastDailySlot))
      && (o.standingProjectKey === undefined || o.standingProjectKey === null || convKey(o.standingProjectKey));
    if (!ok) throw new PurposeRecordError('body', 'a cutover record');
    return { kind: 'cutover', mode: o.mode, at: o.at, lastDailySlot: o.lastDailySlot ?? null, ...(o.standingProjectKey ? { standingProjectKey: o.standingProjectKey } : {}) };
  }
  if (o.kind === 'purpose-timezone') {
    if (!(str(64)(o.zone) && num(o.effectiveFrom))) throw new PurposeRecordError('body', 'a purpose-timezone entry');
    return { kind: 'purpose-timezone', zone: o.zone, effectiveFrom: o.effectiveFrom };
  }
  if (o.kind === 'purpose-close-policy') {
    // F22, Open question 2: the owner's verified answer on whether review-proposed closes keep waiting for him.
    if (!((o.policy === 'hold' || o.policy === 'cos-may-close') && num(o.at) && str(120)(o.cardId))) throw new PurposeRecordError('body', 'a purpose-close-policy entry');
    return { kind: 'purpose-close-policy', policy: o.policy, at: o.at, cardId: o.cardId };
  }
  if (o.kind === 'purpose-close-policy-asked') {
    if (!(num(o.at) && str(120)(o.cardId))) throw new PurposeRecordError('body', 'a purpose-close-policy-asked entry');
    return { kind: 'purpose-close-policy-asked', at: o.at, cardId: o.cardId };
  }
  if (o.kind === 'purpose-pool') {
    if (!((o.size === 'one' || o.size === 'several') && num(o.effectiveFrom))) throw new PurposeRecordError('body', 'a purpose-pool entry');
    return { kind: 'purpose-pool', size: o.size, effectiveFrom: o.effectiveFrom, ...(machine(o.machineId) ? { machineId: o.machineId } : {}) };
  }
  return null;
}

/** A writer that refuses every S11 record type while the gate is closed (re-read on each call). Others pass through. */
export function gatedPurposeWrite<R extends { type: string }>(gateOpen: () => boolean, write: (r: R) => { outcome: string }): (r: R) => { outcome: string } {
  return (r) => {
    if (isPurposeRecordType(r.type)) {
      let open = false;
      try { open = gateOpen() === true; } catch { open = false; } // @silent-fallback-ok: an unreadable pool closes the gate, so no S11 record is written
      if (!open) return { outcome: 'gated:projectMomentumPurposeReview' };
    }
    return write(r);
  };
}

/**
 * Local-fence epochs (§1, a machine with no lease coordinator) sit below every lease epoch: once a real lease exists any
 * real-epoch record wins over a local one, and local ones decide only among themselves. This is the one ordering every
 * reader uses, so the two scales are never compared number to number.
 */
export const LOCAL_EPOCH_FLOOR = -1e12;
export function effectiveEpoch(r: { leaseEpoch?: unknown; epoch?: unknown; local?: unknown }): number {
  const e = Number(r.leaseEpoch ?? r.epoch);
  if (!Number.isFinite(e)) return Number.NEGATIVE_INFINITY;
  return r.local === true ? LOCAL_EPOCH_FLOOR + e : e;
}

/** Records per project and slot: keep the highest lease epoch, refuse a lower one than already held (§1). */
export function highestEpochWins<T extends { leaseEpoch?: unknown; local?: unknown }>(rows: ReadonlyArray<T>, keyOf: (r: T) => string, tiedEpochs: ReadonlySet<number> = new Set()): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) {
    const e = Number(r.leaseEpoch);
    if (!Number.isInteger(e)) continue;
    if (r.local !== true && tiedEpochs.has(e)) continue; // a tied lease epoch counts for neither machine (§7 Lease claims)
    const k = keyOf(r);
    const prev = out.get(k);
    if (!prev || effectiveEpoch(prev) < effectiveEpoch(r)) out.set(k, r);
  }
  return out;
}

/**
 * Lease epochs claimed by two different machines (§7): ordinary records under them count for neither. A local-fence
 * claim is never part of a tie: its number is not a lease epoch.
 */
export function tiedEpochs(claims: ReadonlyArray<{ machineId: string; epoch: number; local?: unknown }>): Set<number> {
  const by = new Map<number, Set<string>>();
  for (const c of claims) { if (c.local === true) continue; const s = by.get(c.epoch) ?? new Set<string>(); s.add(c.machineId); by.set(c.epoch, s); }
  return new Set([...by].filter(([, s]) => s.size > 1).map(([e]) => e));
}
