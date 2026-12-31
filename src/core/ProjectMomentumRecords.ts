/**
 * Project Momentum record kind `project-momentum-record`
 * (docs/specs/project-momentum-registry-additions.md §1, §3.1, §4.1).
 *
 * This file is pure: types, bounded validators, deterministic record keys and builders.
 * It does no I/O. Every record except `momentum-state` is immutable and event-keyed by
 * conversationKey plus a per-record id. Writers never replace another writer's record.
 *
 * Signal only: nothing in this file makes a decision. Validators refuse malformed or
 * over-cap input and name the limit. They never truncate silently (§1 Bounds).
 */
import crypto from 'node:crypto';
import type { StoreFieldSchema, StoreValidateContext, ReplicatedOp } from './ReplicatedRecordEnvelope.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import { isValidConversationKey } from './ChiefOfStaffStore.js';
import { isPurposeRecordType, validatePurposeBody, purposeKeyOk, validatePurposeStateKind, PURPOSE_RECORD_TYPES, PURPOSE_COMPONENTS, type PurposeRecordType } from './PurposeReviewRecords.js';

export const PROJECT_MOMENTUM_RECORD_KIND = 'project-momentum-record';
export const PROJECT_MOMENTUM_STORE_KEY = 'projectMomentum';

/** The one agent-wide key: `momentum-spend` records belong to no project (spec §1, §4.2). */
export const MOMENTUM_SPEND_KEY = 'momentum:spend';

/** The agent-wide key for Momentum's own state records (the judge outage, §5.3); only `momentum-state` may use it. */
export const MOMENTUM_AGENT_KEY = 'momentum:agent';

/** Who wrote a record. Stamped by the server from the route, never taken from the body (§1). */
export type MomentumWriterRole = 'project-session' | 'judge' | 'server' | 'origin-runner' | 'chief-of-staff' | 'scheduler';

export type MomentumRecordType =
  | 'milestone-node'
  | 'momentum-wait'
  | 'wait-judgment'
  | 'done-judgment'
  | 'check-result'
  | 'stop-record'
  | 'priority-suggestion'
  | 'priority-suggestion-verdict'
  | 'momentum-override'
  | 'momentum-spend'
  | 'momentum-freshness'
  | 'wake-intent'
  | 'momentum-state'
  // S12 (docs/specs/project-momentum-s12-states.md, Version gate): server-only, each with its own body validator,
  // written only while every pool machine advertises `stateSync.projectMomentumS12`.
  | S12RecordType
  // S11 (docs/specs/project-momentum-s11-purpose-review.md §11): server-only, each with its own field table, written only
  // while every pool machine advertises `stateSync.projectMomentumPurposeReview` (PurposeReviewRecords.ts).
  | PurposeRecordType
  // S10 (docs/specs/project-momentum-s10-continuation.md §3, §4.1): server-only, written only while every pool machine
  // advertises `stateSync.projectMomentumS10`.
  | S10RecordType;

/** The record types S10 adds: the receipt (§3) and the replicated read model of a binding's reservation (§4.1). */
export const S10_RECORD_TYPES = ['wake-receipt', 'delivery-reservation'] as const;
export type S10RecordType = typeof S10_RECORD_TYPES[number];
export function isS10RecordType(t: unknown): t is S10RecordType { return typeof t === 'string' && (S10_RECORD_TYPES as ReadonlyArray<string>).includes(t); }

/**
 * The S10 capability (docs/specs/project-momentum-s10-continuation.md, Multi-machine posture). An S12b build refuses the
 * S10 record types (`store-schema-rejected`, the row is skipped) and strips S10's optional fields, so no binding is in
 * S10 mode, and no S10 record or shape is written, until every pool machine advertises it.
 */
export const PROJECT_MOMENTUM_S10_CAPABILITY = 'projectMomentumS10';

/** The S10 version gate: every pool machine, this one included, advertises the S12, S12b and S10 capabilities. */
export function s10GateOpen(machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>, self: { machineId: string; advertises: boolean }): boolean {
  if (!self.advertises) return false;
  return machines.every((m) => m.machineId === self.machineId || (m.stateSyncReceive?.[PROJECT_MOMENTUM_S12_CAPABILITY] === true && m.stateSyncReceive?.[PROJECT_MOMENTUM_S12B_CAPABILITY] === true && m.stateSyncReceive?.[PROJECT_MOMENTUM_S10_CAPABILITY] === true));
}

/**
 * Is this write an S10 shape (an S10 record type, a `delivery-stuck` request, or an `uncertain` wake settlement)? Every one
 * of them is refused by an older peer's receive validator, so each is written only while the S10 gate is open.
 */
export function isS10Shape(r: { type: string; body?: Record<string, unknown> }): boolean {
  if (isS10RecordType(r.type)) return true;
  if (r.type === 'cos-request' && r.body?.cause === 'delivery-stuck') return true;
  if (r.type === 'wake-intent' && r.body?.state === 'uncertain') return true;
  return false;
}

/** A writer that refuses every S10 shape while the S10 gate is closed (re-read on every call). Everything else passes. */
export function gatedS10Write<R extends { type: string; body?: Record<string, unknown> }>(gateOpen: () => boolean, write: (r: R) => { outcome: string }): (r: R) => { outcome: string } {
  return (r) => {
    if (isS10Shape(r)) {
      let open = false;
      try { open = gateOpen() === true; } catch { open = false; } // @silent-fallback-ok: an unreadable pool closes the gate (no S10 shape is written)
      if (!open) return { outcome: 'gated:projectMomentumS10' };
    }
    return write(r);
  };
}

/** The record types S12 adds. None is session-writable; each is written only under the version gate. */
/** S12 record types that belong to no project and sit under the agent-wide key (`momentum:agent`). */
export const AGENT_WIDE_S12_TYPES = ['resource-registry', 'machine-away'] as const;

export const S12_RECORD_TYPES = [
  'owner-card', 'cos-request', 'cos-request-ack', 'machine-away', 'resource-registry', 'source-probe',
  'fix-episode', 'fix-unresolved', 'remedy-not-started', 'fix-wake-delivered', 'handoff-ack', 'owner-reported-done',
] as const;
export type S12RecordType = typeof S12_RECORD_TYPES[number];
export function isS12RecordType(t: unknown): t is S12RecordType { return typeof t === 'string' && (S12_RECORD_TYPES as ReadonlyArray<string>).includes(t); }

/**
 * The capability every pool machine must advertise (in its capacity heartbeat's `stateSyncReceive`) before any S12
 * record type is written. `stateSync.projectMomentum` is advertised by parts 1 to 9 too, so it is not enough: an older
 * peer's receive validator refuses an unknown record type and stalls its stream.
 */
export const PROJECT_MOMENTUM_S12_CAPABILITY = 'projectMomentumS12';

/**
 * The version gate (s12, Version gate): open only when every pool machine, this one included, advertises the S12
 * capability. A machine with no advert at all (an older build, or never heard from) closes it. Re-read before every
 * write of an S12 record type, so a join or an in-place rollback stops new writes at once.
 */
export function s12GateOpen(machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>, self: { machineId: string; advertises: boolean }): boolean {
  if (!self.advertises) return false;
  return machines.every((m) => m.machineId === self.machineId || m.stateSyncReceive?.[PROJECT_MOMENTUM_S12_CAPABILITY] === true);
}

/**
 * The S12b capability (docs/specs/project-momentum-s12-states.md, second half). An S12a build already advertises
 * `projectMomentumS12` but refuses the shapes S12b writes (`resource` evidence, the registry and away records under the
 * agent-wide key, the new request causes, longer card ids) and drops its new optional fields. So every S12b write shape
 * and record is gated on this one too: only an S12b build advertises it.
 */
export const PROJECT_MOMENTUM_S12B_CAPABILITY = 'projectMomentumS12b';

/**
 * The check type `metric-reached` (a milestone a measured number reaches). An older build's validator refuses the type, so
 * a node carrying it is written only while every pool machine, this one included, advertises this capability.
 */
export const PROJECT_MOMENTUM_METRIC_CHECK_CAPABILITY = 'projectMomentumMetricCheck';
export function metricCheckGateOpen(machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>, self: { machineId: string; advertises: boolean }): boolean {
  return self.advertises && machines.every((m) => m.machineId === self.machineId || m.stateSyncReceive?.[PROJECT_MOMENTUM_METRIC_CHECK_CAPABILITY] === true);
}

/** The S12b version gate: every pool machine, this one included, advertises `stateSync.projectMomentumS12b`. */
export function s12bGateOpen(machines: ReadonlyArray<{ machineId: string; stateSyncReceive?: Record<string, boolean> | null }>, self: { machineId: string; advertises: boolean }): boolean {
  if (!self.advertises) return false;
  return machines.every((m) => m.machineId === self.machineId || (m.stateSyncReceive?.[PROJECT_MOMENTUM_S12_CAPABILITY] === true && m.stateSyncReceive?.[PROJECT_MOMENTUM_S12B_CAPABILITY] === true));
}

/**
 * A writer that refuses an S12 record type while the gate is closed (the gate is re-read on every call). Every other
 * record type passes through unchanged.
 */
export function gatedMomentumWrite<R extends { type: string }>(gateOpen: () => boolean, write: (r: R) => { outcome: string }): (r: R) => { outcome: string } {
  return (r) => {
    if (isS12RecordType(r.type)) {
      let open = false;
      try { open = gateOpen() === true; } catch { open = false; } // @silent-fallback-ok: an unreadable pool closes the gate (no new record type is written)
      if (!open) return { outcome: 'gated:projectMomentumS12' };
    }
    return write(r);
  };
}

/** Which writer roles may produce each record type. Anything else is refused at validation. */
export const WRITERS_BY_TYPE: Readonly<Record<MomentumRecordType, ReadonlyArray<MomentumWriterRole>>> = {
  'milestone-node': ['project-session'],
  'momentum-wait': ['project-session'],
  'wait-judgment': ['judge', 'project-session'], // project-session only under a server-recorded outage (§5.3), enforced by the route
  'done-judgment': ['judge', 'project-session'],
  'check-result': ['server', 'origin-runner'],
  'stop-record': ['server'],
  'priority-suggestion': ['chief-of-staff'],
  'priority-suggestion-verdict': ['server'],
  'momentum-override': ['judge', 'scheduler', 'server'],
  'momentum-spend': ['server'],
  'momentum-freshness': ['server'],
  'wake-intent': ['server'],
  'momentum-state': ['server'],
  'owner-card': ['server'],
  'cos-request': ['server'],
  'cos-request-ack': ['server'],
  'machine-away': ['server'],
  'resource-registry': ['server'],
  'source-probe': ['server'],
  'fix-episode': ['server'],
  'fix-unresolved': ['server'],
  'remedy-not-started': ['server'],
  'fix-wake-delivered': ['server'],
  'handoff-ack': ['server'],
  'owner-reported-done': ['server'],
  // S11: every purpose-review record is server-written (the lease holder, or a machine about itself).
  ...(Object.fromEntries(PURPOSE_RECORD_TYPES.map((t) => [t, ['server'] as ReadonlyArray<MomentumWriterRole>])) as unknown as Record<PurposeRecordType, ReadonlyArray<MomentumWriterRole>>),
  'wake-receipt': ['server'],
  'delivery-reservation': ['server'],
};

/** Session-writable types. Every other type is refused on every session write route (§7). */
export const SESSION_WRITABLE_TYPES: ReadonlySet<MomentumRecordType> = new Set(['milestone-node', 'momentum-wait']);

export type NodeStatus = 'planned' | 'active' | 'done' | 'dropped';
export type CheckType = 'pr-merged' | 'ci-green' | 'command' | 'doc-published' | 'owner-confirms' | 'metric-reached';
/**
 * `resource` (s12 §3): a registered resource (`projectMomentum.resources`) by id. Accepted on a session write only while
 * the S12b version gate is open (`validateSessionWait`); an older (S12a or earlier) peer's receive validator refuses it.
 */
export type EvidenceType = 'pr' | 'ci-run' | 'queue-booking' | 'test-slot' | 'message-ref' | 'quota-reading' | 'commitment' | 'resource';
export type WaitReason = 'quota-throttle' | 'external' | 'internal-turn' | 'other-evidenced';
export type AccountableParty = 'owner' | 'outside-party' | 'other-project' | 'shared-resource' | 'token-pacing';

export const EVIDENCE_TYPES: ReadonlyArray<EvidenceType> = ['pr', 'ci-run', 'queue-booking', 'test-slot', 'message-ref', 'quota-reading', 'commitment', 'resource'];
const CHECK_TYPES: ReadonlyArray<CheckType> = ['pr-merged', 'ci-green', 'command', 'doc-published', 'owner-confirms', 'metric-reached'];
const NODE_STATUSES_SESSION: ReadonlyArray<NodeStatus> = ['planned', 'active', 'dropped']; // `done` is derived, never written (§3.1)
const WAIT_REASONS: ReadonlyArray<WaitReason> = ['quota-throttle', 'external', 'internal-turn', 'other-evidenced'];
const ACCOUNTABLE: ReadonlyArray<AccountableParty> = ['owner', 'outside-party', 'other-project', 'shared-resource', 'token-pacing'];

/** Field caps, the same order of magnitude as the Chief of Staff's own field caps. */
export const MOMENTUM_FIELD_CAPS = {
  id: 64,
  title: 200,
  result: 1000,
  objective: 1000,
  note: 1000,
  checkSpec: 1000,
  forecastText: 300,
  dependsOn: 32,
  holds: 64,
  evidence: 16,
  evidenceRef: 300,
} as const;

export interface MomentumCheck {
  type: CheckType;
  /** For `command`, the command line. For the others, the reference it reads (a PR number, a doc id). */
  spec: string;
  /** For `command`, the artifact the check proves (§5.2: the tested artifact is the one the accepted check names). */
  artifact?: string;
}

export interface MilestoneNodeRevision {
  conversationKey: string;
  nodeId: string;
  parentId: string | null;
  title: string;
  result: string;
  check: MomentumCheck;
  target: string;
  forecast: string;
  status: Exclude<NodeStatus, 'done'>;
  confidence: 'low' | 'medium' | 'high';
  dependsOn: string[];
  doneItemId?: string;
  /** The node fixes a known failure: its check is accepted only if it reproduces the failure, then shows it gone (§5.2). */
  isFix?: boolean;
  /**
   * S11 §8: the purpose-review deliverable this node confirms. Session-writable, but the write route accepts it only while
   * the purpose-review capability gate holds; a replica keeps it so every machine sees the same confirmation.
   */
  purposeDeliverableId?: string;
}

export interface EvidenceRef { type: EvidenceType; ref: string }

export interface MomentumWait {
  conversationKey: string;
  waitId: string;
  objective: string;
  accountableParty: AccountableParty;
  reason: WaitReason;
  holds: string[];
  evidence: EvidenceRef[];
  note?: string;
  reviewDeadline: string;
}

export class MomentumValidationError extends Error {
  constructor(readonly field: string, readonly limit: string) {
    super(`project-momentum: ${field} refused (${limit})`);
  }
}

const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function text(v: unknown, field: string, max: number, required = true): string | undefined {
  if (v === undefined || v === null) {
    if (required) throw new MomentumValidationError(field, 'required');
    return undefined;
  }
  if (typeof v !== 'string') throw new MomentumValidationError(field, 'must be a string');
  if (v.length > max) throw new MomentumValidationError(field, `at most ${max} characters`);
  if (CONTROL_RE.test(v)) throw new MomentumValidationError(field, 'no control characters');
  if (required && v.trim() === '') throw new MomentumValidationError(field, 'must not be empty');
  return v;
}

function id(v: unknown, field: string): string {
  if (typeof v !== 'string' || !ID_RE.test(v)) throw new MomentumValidationError(field, 'an id of 1 to 64 letters, digits or . _ : -');
  return v;
}

function oneOf<T extends string>(v: unknown, field: string, allowed: ReadonlyArray<T>): T {
  if (typeof v !== 'string' || !(allowed as ReadonlyArray<string>).includes(v)) {
    throw new MomentumValidationError(field, `one of ${allowed.join(', ')}`);
  }
  return v as T;
}

function isoTime(v: unknown, field: string): string {
  if (typeof v !== 'string' || v.length > 40 || !Number.isFinite(Date.parse(v))) throw new MomentumValidationError(field, 'an ISO date-time');
  return v;
}

function idList(v: unknown, field: string, max: number): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new MomentumValidationError(field, 'must be a list');
  if (v.length > max) throw new MomentumValidationError(field, `at most ${max} entries`);
  const out = v.map((x, i) => id(x, `${field}[${i}]`));
  if (new Set(out).size !== out.length) throw new MomentumValidationError(field, 'no duplicates');
  return out;
}

function conversationKey(v: unknown): string {
  if (!isValidConversationKey(v)) throw new MomentumValidationError('conversationKey', 'a valid conversation key');
  return v;
}

/** s12 §3: the computed remedy step's id prefix (`remedy.<hash16>`). Reserved: no written node may take it. */
export const REMEDY_NODE_PREFIX = 'remedy.';

/**
 * Validate a session-written node revision. Throws MomentumValidationError naming the limit. `remedy.` ids are reserved
 * (s12 §3): the session write route (the default) refuses them; the receive path and the fold pass `allowReserved`, so
 * a replicated or earlier-stored node under that id is accepted and read as an ordinary node.
 */
export function validateNodeRevision(raw: unknown, opts: { allowReserved?: boolean } = {}): MilestoneNodeRevision {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MomentumValidationError('node', 'must be an object');
  const r = raw as Record<string, unknown>;
  if (!opts.allowReserved && typeof r.nodeId === 'string' && r.nodeId.startsWith(REMEDY_NODE_PREFIX)) throw new MomentumValidationError('nodeId', 'must not start with remedy. (reserved for computed remedy steps)');
  if ('checkAccepted' in r) throw new MomentumValidationError('checkAccepted', 'derived by the judge, never written by a session');
  if (r.status === 'done') throw new MomentumValidationError('status', 'done is derived, never written by a session');
  const c = r.check;
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new MomentumValidationError('check', 'must be an object');
  const cr = c as Record<string, unknown>;
  const check: MomentumCheck = {
    type: oneOf(cr.type, 'check.type', CHECK_TYPES),
    spec: text(cr.spec, 'check.spec', MOMENTUM_FIELD_CAPS.checkSpec) as string,
  };
  const artifact = text(cr.artifact, 'check.artifact', MOMENTUM_FIELD_CAPS.evidenceRef, false);
  if (artifact !== undefined) check.artifact = artifact;
  if (check.type === 'command' && !check.artifact) throw new MomentumValidationError('check.artifact', 'required for a command check');
  const nodeId = id(r.nodeId, 'nodeId');
  const dependsOn = idList(r.dependsOn, 'dependsOn', MOMENTUM_FIELD_CAPS.dependsOn);
  if (dependsOn.includes(nodeId)) throw new MomentumValidationError('dependsOn', 'a node cannot depend on itself');
  const node: MilestoneNodeRevision = {
    conversationKey: conversationKey(r.conversationKey),
    nodeId,
    parentId: r.parentId === null || r.parentId === undefined ? null : id(r.parentId, 'parentId'),
    title: text(r.title, 'title', MOMENTUM_FIELD_CAPS.title) as string,
    result: text(r.result, 'result', MOMENTUM_FIELD_CAPS.result) as string,
    check,
    target: isoTime(r.target, 'target'),
    forecast: text(r.forecast, 'forecast', MOMENTUM_FIELD_CAPS.forecastText) as string,
    status: oneOf(r.status, 'status', NODE_STATUSES_SESSION) as Exclude<NodeStatus, 'done'>,
    confidence: oneOf(r.confidence, 'confidence', ['low', 'medium', 'high'] as const),
    dependsOn,
  };
  if (r.doneItemId !== undefined) node.doneItemId = id(r.doneItemId, 'doneItemId');
  if (r.isFix !== undefined) {
    if (typeof r.isFix !== 'boolean') throw new MomentumValidationError('isFix', 'a boolean');
    if (r.isFix) node.isFix = true;
  }
  if (r.purposeDeliverableId !== undefined) node.purposeDeliverableId = id(r.purposeDeliverableId, 'purposeDeliverableId');
  if (node.parentId === nodeId) throw new MomentumValidationError('parentId', 'a node cannot be its own parent');
  return node;
}

/** Validate a session-written wait. Evidence comes from the closed typed list only (§4.1). */
/** `dep.` and `idle.` name the fold's synthetic waits; a written wait can never take one (it would shadow the ruling). */
function reservedFree(v: string): string {
  if (v.startsWith('dep.') || v.startsWith('idle.')) throw new MomentumValidationError('waitId', 'must not start with dep. or idle. (reserved for synthetic waits)');
  return v;
}

/**
 * A session's wait write (the route's validator): `validateWait`, plus the S12 version gate for `resource` evidence
 * (s12 §3): while any pool machine lacks `stateSync.projectMomentumS12`, a session may not write it.
 */
export function validateSessionWait(raw: unknown, opts: { s12GateOpen: () => boolean }): MomentumWait {
  const w = validateWait(raw);
  const i = w.evidence.findIndex((e) => e.type === 'resource');
  if (i >= 0) {
    let open = false;
    try { open = opts.s12GateOpen() === true; } catch { open = false; } // @silent-fallback-ok: an unreadable pool closes the gate, the safe side
    if (!open) throw new MomentumValidationError(`evidence[${i}].type`, 'resource evidence needs every machine on the S12 build');
  }
  return w;
}

export function validateWait(raw: unknown): MomentumWait {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MomentumValidationError('wait', 'must be an object');
  const r = raw as Record<string, unknown>;
  const rawEvidence = r.evidence === undefined ? [] : r.evidence;
  if (!Array.isArray(rawEvidence)) throw new MomentumValidationError('evidence', 'must be a list');
  if (rawEvidence.length > MOMENTUM_FIELD_CAPS.evidence) throw new MomentumValidationError('evidence', `at most ${MOMENTUM_FIELD_CAPS.evidence} entries`);
  const evidence: EvidenceRef[] = rawEvidence.map((e, i) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw new MomentumValidationError(`evidence[${i}]`, 'must be an object');
    const er = e as Record<string, unknown>;
    return {
      type: oneOf(er.type, `evidence[${i}].type`, EVIDENCE_TYPES),
      ref: text(er.ref, `evidence[${i}].ref`, MOMENTUM_FIELD_CAPS.evidenceRef) as string,
    };
  });
  const holds = idList(r.holds, 'holds', MOMENTUM_FIELD_CAPS.holds);
  if (holds.length === 0) throw new MomentumValidationError('holds', 'must name at least one node');
  const wait: MomentumWait = {
    conversationKey: conversationKey(r.conversationKey),
    waitId: reservedFree(id(r.waitId, 'waitId')),
    objective: text(r.objective, 'objective', MOMENTUM_FIELD_CAPS.objective) as string,
    accountableParty: oneOf(r.accountableParty, 'accountableParty', ACCOUNTABLE),
    reason: oneOf(r.reason, 'reason', WAIT_REASONS),
    holds,
    evidence,
    reviewDeadline: isoTime(r.reviewDeadline, 'reviewDeadline'),
  };
  const note = text(r.note, 'note', MOMENTUM_FIELD_CAPS.note, false);
  if (note !== undefined) wait.note = note;
  return wait;
}

/**
 * Acceptance hash over (result, check, doneItemId) (§5.2). Any revision that changes it
 * clears the judge's acceptance, and a check-result counts only when bound to the same hash.
 */
export function acceptanceHash(node: Pick<MilestoneNodeRevision, 'result' | 'check' | 'doneItemId' | 'isFix'>): string {
  // A fix flag changes what the check must prove, so it is part of the hash; absent, the hash is unchanged from S1.
  const parts: unknown[] = [node.result, node.check.type, node.check.spec, node.check.artifact ?? null, node.doneItemId ?? null];
  if (node.isFix === true) parts.push('fix');
  const canon = JSON.stringify(parts);
  return crypto.createHash('sha256').update(canon).digest('hex');
}

/** Deterministic, event-keyed record key: never shared between two writers' records. */
export function momentumRecordKey(type: MomentumRecordType, conversationKey: string, parts: ReadonlyArray<string>): string {
  const h = crypto.createHash('sha256');
  h.update(`project-momentum\u0000${type}\u0000${conversationKey}`);
  for (const p of parts) h.update(`\u0000${p}`);
  return `${type}:${h.digest('hex').slice(0, 40)}`;
}

const KNOWN = ['recordType', 'writerRole', 'conversationKey', 'body'] as const;

/**
 * Envelope-level schema for the journal. The route layer has already validated the body
 * shape for session-written types. Here the type, the writer role per type and the
 * conversation key are re-checked on every replica, so a peer can't land a record that a
 * route would have refused.
 */
/** A `momentum-spend` block body (§4.2), strictly shaped; anything else is refused. */
export function validateSpendBlock(b: unknown): Record<string, unknown> {
  const o = b as Record<string, unknown>;
  const ok = !!o && typeof o === 'object'
    && typeof o.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.day)
    && typeof o.blockId === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(o.blockId)
    && typeof o.holder === 'string' && o.holder.length > 0 && o.holder.length <= 128
    // S11 §12: the purpose review's four components ride the same ledger, counted apart from the judge and wait-check.
    && (o.component === 'momentum-wait-check' || o.component === 'momentum-judge' || (PURPOSE_COMPONENTS as ReadonlyArray<unknown>).includes(o.component))
    && typeof o.reservedCents === 'number' && Number.isFinite(o.reservedCents) && o.reservedCents > 0 && o.reservedCents <= 100
    && (o.usedCents === null || (typeof o.usedCents === 'number' && Number.isFinite(o.usedCents) && o.usedCents >= 0))
    && typeof o.settled === 'boolean';
  if (!ok) throw new MomentumValidationError('body', 'a spend block');
  return { day: o.day, blockId: o.blockId, holder: o.holder, component: o.component, reservedCents: o.reservedCents, usedCents: o.usedCents, settled: o.settled };
}

/** Agent-wide Momentum state under the agent-wide key: the judge outage (§5.3) or a tripwire trip (§10). */
export function validateOutageState(b: unknown): Record<string, unknown> {
  const o = b as Record<string, unknown>;
  // S11 (§11): the cutover, purpose-timezone and purpose-pool kinds.
  if (o && typeof o === 'object') { const s11 = validatePurposeStateKind(o); if (s11) return s11; }
  if (o && typeof o === 'object' && o.kind === 'priority-assessment') {
    // S8: the day's priority assessment ran (one card per assessment; none on a day with nothing to suggest).
    const okA = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && typeof o.at === 'string' && Number.isFinite(Date.parse(o.at))
      && typeof o.suggested === 'number' && Number.isInteger(o.suggested) && o.suggested >= 0 && o.suggested <= 20 && typeof o.couldNotCheck === 'boolean'
      && (o.reviewFolder === undefined || o.reviewFolder === null || (typeof o.reviewFolder === 'string' && /^alignment-\d{8}$/.test(o.reviewFolder)));
    if (!okA) throw new MomentumValidationError('body', 'a priority assessment');
    return { kind: 'priority-assessment', date: o.date, at: o.at, suggested: o.suggested, couldNotCheck: o.couldNotCheck, reviewFolder: o.reviewFolder ?? null };
  }
  if (o && typeof o === 'object' && o.kind === 'heartbeat') {
    // The lease holder's Momentum pass heartbeat (S7): the stopgap resumes waking when it goes missing.
    const okH = typeof o.at === 'string' && Number.isFinite(Date.parse(o.at)) && typeof o.passComplete === 'boolean' && (o.machine === undefined || (typeof o.machine === 'string' && o.machine.length <= 128));
    if (!okH) throw new MomentumValidationError('body', 'a heartbeat');
    return { kind: 'heartbeat', at: o.at, passComplete: o.passComplete, ...(o.machine ? { machine: o.machine } : {}) };
  }
  if (o && typeof o === 'object' && o.kind === 'tripwire') {
    const okT = (o.judgmentType === 'wait' || o.judgmentType === 'done') && typeof o.why === 'string' && o.why.length <= 200 && typeof o.at === 'string' && Number.isFinite(Date.parse(o.at));
    if (!okT) throw new MomentumValidationError('body', 'a tripwire trip');
    return { kind: 'tripwire', judgmentType: o.judgmentType, why: o.why, at: o.at };
  }
  const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const nOrNull = (v: unknown) => v === null || n(v);
  const ok = !!o && typeof o === 'object' && o.kind === 'judge-outage'
    && n(o.streak) && nOrNull(o.openSince) && nOrNull(o.lastProbeAt) && typeof o.frozen === 'boolean' && n(o.outageId)
    && (o.event === 'opened' || o.event === 'closed' || o.event === 'update') && typeof o.at === 'string' && Number.isFinite(Date.parse(o.at));
  if (!ok) throw new MomentumValidationError('body', 'a judge outage state');
  return { kind: 'judge-outage', streak: o.streak, openSince: o.openSince, lastProbeAt: o.lastProbeAt, frozen: o.frozen, outageId: o.outageId, event: o.event, at: o.at };
}

/** S8 priority suggestion and verdict records (§2), strictly shaped. */
export function validatePriorityBody(type: 'priority-suggestion' | 'priority-suggestion-verdict', b: unknown): Record<string, unknown> {
  const o = b as Record<string, unknown>;
  const pr = (v: unknown) => v === 'high' || v === 'normal' || v === 'low';
  const s = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
  const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!o || typeof o !== 'object') throw new MomentumValidationError('body', 'an object');
  if (!isValidConversationKey(o.conversationKey)) throw new MomentumValidationError('conversationKey', 'a project conversation key');
  if (type === 'priority-suggestion') {
    if (!(Number.isInteger(o.order) && (o.order as number) >= 1 && (o.order as number) <= 20 && (o.concernKey === undefined || s(o.concernKey, 32)) && s(o.id, 64) && typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && pr(o.from) && pr(o.to) && o.from !== o.to && s(o.why, 300) && n(o.evidenceAt) && s(o.cardId, 80)
      && (o.reviewSource === null || o.reviewSource === undefined || s(o.reviewSource, 200))
      && (o.reviewFolder === null || o.reviewFolder === undefined || (typeof o.reviewFolder === 'string' && /^alignment-\d{8}$/.test(o.reviewFolder))))) throw new MomentumValidationError('body', 'a priority suggestion');
    return { conversationKey: o.conversationKey, id: o.id, date: o.date, order: o.order, from: o.from, to: o.to, why: o.why, evidenceAt: o.evidenceAt, cardId: o.cardId, concernKey: o.concernKey ?? null, reviewSource: o.reviewSource ?? null, reviewFolder: o.reviewFolder ?? null };
  }
  if (!(s(o.suggestionId, 64) && pr(o.to) && (o.verdict === 'yes' || o.verdict === 'no') && n(o.at))) throw new MomentumValidationError('body', 'a priority verdict');
  return { conversationKey: o.conversationKey, suggestionId: o.suggestionId, to: o.to, verdict: o.verdict, at: o.at };
}

export interface AssessmentState { at: number; count: number; first: number; owner: boolean; chief: boolean; fallback?: boolean }

export function assessmentState(value: unknown): AssessmentState | undefined {
  const v = value as Partial<AssessmentState> | null;
  if (!v || typeof v.at !== 'number' || !Number.isSafeInteger(v.at) ||
      typeof v.first !== 'number' || !Number.isSafeInteger(v.first) || v.first < 0 || v.first > v.at ||
      typeof v.count !== 'number' || !Number.isSafeInteger(v.count) || v.count < 0 ||
      typeof v.owner !== 'boolean' || typeof v.chief !== 'boolean') return undefined;
  return { at: v.at, first: v.first, count: v.count, owner: v.owner, chief: v.chief, ...(v.fallback === true && v.chief ? { fallback: true } : {}) };
}

/** S6 server records (§6, §5.3), strictly shaped: anything else is refused, and only known fields replicate. */
export function validateServerCaptureBody(type: 'momentum-freshness' | 'stop-record' | 'wake-intent', b: unknown): Record<string, unknown> {
  const o = b as Record<string, unknown>;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const numOrNull = (v: unknown) => v === null || num(v);
  const ids = (v: unknown, max: number) => Array.isArray(v) && v.length <= max && v.every((x) => typeof x === 'string' && x.length <= 80);
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  if (!o || typeof o !== 'object') throw new MomentumValidationError('body', 'an object');
  if (type === 'momentum-freshness') {
    const fpMap = (fp: unknown) => fp === undefined || (!!fp && typeof fp === 'object' && !Array.isArray(fp) && Object.keys(fp).length <= 200 && Object.entries(fp as Record<string, unknown>).every(([k, v]) => k.length <= 120 && typeof v === 'string' && v.length <= 200));
    const fpOk = fpMap(o.fingerprints) && fpMap(o.baseFingerprints) && fpMap(o.turnFingerprints);
    const optStr = (v: unknown, max: number) => v === undefined || v === null || str(v, max);
    const optNum = (v: unknown) => v === undefined || v === null || num(v);
    if (!(num(o.at) && num(o.lastTurnEndAt) && str(o.verdict, 20) && ids(o.stalledNodes, 200) && numOrNull(o.nextAssessmentAt) && fpOk && optStr(o.eventId, 64) && optStr(o.fingerprintScope, 64) && optNum(o.baseLastTurnEndAt) && optNum(o.reassessStep))) throw new MomentumValidationError('body', 'a freshness record');
    if (o.releasedNode !== undefined && !str(o.releasedNode, 80)) throw new MomentumValidationError('releasedNode', 'a node id');
    // s12 §6: the drift label could not be decided (an over-bound progress id set). Optional; an older reader drops it.
    if (o.driftLabel !== undefined && o.driftLabel !== null && o.driftLabel !== 'couldnt-check') throw new MomentumValidationError('driftLabel', 'couldnt-check');
    // s12 §3: registered resources the latest turn end referenced (a booking or cancellation record), by id. Optional.
    if (o.resourceRefs !== undefined && !(Array.isArray(o.resourceRefs) && o.resourceRefs.length <= 8 && o.resourceRefs.every((x) => typeof x === 'string' && ID_RE.test(x)))) throw new MomentumValidationError('resourceRefs', 'at most 8 resource ids');
    // s10 §3: the turn this freshness belongs to and whether its receipt was written. Optional; an older reader drops them.
    if (o.turnRef !== undefined && o.turnRef !== null && !str(o.turnRef, 120)) throw new MomentumValidationError('turnRef', 'a turn id of at most 120 characters');
    if (o.turnSeq !== undefined && o.turnSeq !== null && !(Number.isSafeInteger(o.turnSeq) && (o.turnSeq as number) >= 0)) throw new MomentumValidationError('turnSeq', 'a whole number');
    if (o.captureMachineId !== undefined && o.captureMachineId !== null && !(typeof o.captureMachineId === 'string' && S10_MACHINE_RE.test(o.captureMachineId))) throw new MomentumValidationError('captureMachineId', 'a machine id');
    if (o.receiptScan !== undefined && o.receiptScan !== null && !(RECEIPT_SCANS as ReadonlyArray<unknown>).includes(o.receiptScan)) throw new MomentumValidationError('receiptScan', RECEIPT_SCANS.join(' | '));
    return {
      ...(assessmentState(o.assessment) ? { assessment: assessmentState(o.assessment) } : {}),
      ...(o.releasedNode ? { releasedNode: o.releasedNode } : {}),
      conversationKey: o.conversationKey, at: o.at, lastTurnEndAt: o.lastTurnEndAt, verdict: o.verdict, stalledNodes: o.stalledNodes, nextAssessmentAt: o.nextAssessmentAt,
      ...(o.fingerprints ? { fingerprints: o.fingerprints } : {}), ...(o.baseFingerprints ? { baseFingerprints: o.baseFingerprints } : {}), ...(o.turnFingerprints ? { turnFingerprints: o.turnFingerprints } : {}),
      eventId: o.eventId ?? null, fingerprintScope: o.fingerprintScope ?? null, baseLastTurnEndAt: o.baseLastTurnEndAt ?? null, reassessStep: o.reassessStep ?? 0,
      ...(o.driftLabel === 'couldnt-check' ? { driftLabel: 'couldnt-check' } : {}),
      ...(Array.isArray(o.resourceRefs) && o.resourceRefs.length ? { resourceRefs: o.resourceRefs } : {}),
      ...(typeof o.turnRef === 'string' ? { turnRef: o.turnRef } : {}),
      ...(typeof o.turnSeq === 'number' ? { turnSeq: o.turnSeq } : {}),
      ...(typeof o.captureMachineId === 'string' ? { captureMachineId: o.captureMachineId } : {}),
      ...(typeof o.receiptScan === 'string' ? { receiptScan: o.receiptScan } : {}),
    };
  }
  if (type === 'stop-record') {
    if (!(str(o.episodeKey, 200) && num(o.idleStartMs) && num(o.turnEnds) && num(o.lastTurnEndMs) && ids(o.stalledNodes, 200) && numOrNull(o.closedAtMs) && (o.excerpt === null || o.excerpt === undefined || str(o.excerpt, 9 * 1024)))) throw new MomentumValidationError('body', 'a stop record');
    const ref = o.checkpointRef && typeof o.checkpointRef === 'object' ? o.checkpointRef as Record<string, unknown> : null;
    const refOk = ref === null || (str(ref.sessionId, 80) && num(ref.seq) && num(ref.toOffset) && str(ref.sourceMachineId, 128));
    if (!refOk) throw new MomentumValidationError('checkpointRef', 'a transcript checkpoint reference');
    return { conversationKey: o.conversationKey, episodeKey: o.episodeKey, idleStartMs: o.idleStartMs, turnEnds: o.turnEnds, lastTurnEndMs: o.lastTurnEndMs, stalledNodes: o.stalledNodes, wakeIntentId: typeof o.wakeIntentId === 'string' ? o.wakeIntentId : null, closedAtMs: o.closedAtMs, lastEventId: typeof o.lastEventId === 'string' ? o.lastEventId.slice(0, 64) : null, excerpt: o.excerpt ?? null, checkpointRef: ref ? { sessionId: ref.sessionId, seq: ref.seq, toOffset: ref.toOffset, sourceMachineId: ref.sourceMachineId } : null, ...validateS10StopFields(o) };
  }
  // s10 §4.1: `uncertain` settles a wake whose delivery ended `outcome-unknown` (written only under the S10 gate).
  const states = ['minted', 'sent', 'turn-started', 'lost', 'declined', 'refused', 'uncertain'];
  if (!(str(o.id, 64) && str(o.episodeKey, 200) && num(o.attempt) && num(o.mintedAt) && num(o.checkBackAt) && typeof o.state === 'string' && states.includes(o.state) && (o.reason === null || o.reason === undefined || str(o.reason, 200)) && (o.refusedAt === undefined || num(o.refusedAt)) && (o.sentAt === undefined || num(o.sentAt)))) throw new MomentumValidationError('body', 'a wake intent');
  // s10 §7.4: the hold reason before the send, for the stall-to-next-step measure. Optional; an older reader drops it.
  if (o.holdReason !== undefined && o.holdReason !== null && !(HOLD_REASONS as ReadonlyArray<unknown>).includes(o.holdReason)) throw new MomentumValidationError('holdReason', HOLD_REASONS.join(' | '));
  return { conversationKey: o.conversationKey, id: o.id, episodeKey: o.episodeKey, attempt: o.attempt, mintedAt: o.mintedAt, checkBackAt: o.checkBackAt, state: o.state, reason: o.reason ?? null, ...(o.refusedAt !== undefined ? { refusedAt: o.refusedAt } : {}), ...(o.sentAt !== undefined ? { sentAt: o.sentAt } : {}), ...(typeof o.holdReason === 'string' ? { holdReason: o.holdReason } : {}) };
}

// ── S10: receipts, reservations and the S10 stop-record fields (docs/specs/project-momentum-s10-continuation.md) ──

const S10_MACHINE_RE = /^[\w-]{1,128}$/;
/** A delivery id: a wake id (hex), or a Chief of Staff idempotency key (`<conversationKey>:<epoch>:<sequence>`). */
const DELIVERY_ID_RE = /^[A-Za-z0-9_.:@-]{8,300}$/;
export const RECEIPT_SCANS = ['written', 'not-needed', 'unknown'] as const;
/** §4.1: every automated nudge source. */
export const DELIVERY_SOURCES = ['momentum', 'stopgap', 'cos', 'dispatch'] as const;
export type DeliverySource = typeof DELIVERY_SOURCES[number];
/** §4.1: a reservation's states; the last four are terminal. */
export const RESERVATION_STATES = ['reserved', 'delivering', 'delivered', 'inject-failed', 'consumed', 'cancelled', 'outcome-unknown'] as const;
export type ReservationState = typeof RESERVATION_STATES[number];
export const TERMINAL_RESERVATION_STATES: ReadonlySet<ReservationState> = new Set(['inject-failed', 'consumed', 'cancelled', 'outcome-unknown']);
export const BINDING_MODES = ['s7', 's10', 'draining'] as const;
export type BindingMode = typeof BINDING_MODES[number];
/** §4.1 held-unresolved sub-causes, and the repair step reached. */
export const HELD_UNRESOLVED_CAUSES = ['input-present', 'input-unreadable', 'capture-unavailable', 'takeover-unfenced', 'queue-off'] as const;
export const REPAIR_STEPS = ['escalation', 'clear', 'respawn', 'fence-wait', 'queue-off'] as const;
/** §7.4: the hold reason before a send. */
export const HOLD_REASONS = ['none', 'chain', 'repeat-wake-floor', 'restart-backoff', 'held', 'working-hold', 'background-hold', 'owner-turn-hold', 'rollout-unavailable'] as const;
export type HoldReason = typeof HOLD_REASONS[number];
/** §7.4: how an eligible stall closed. */
export const STALL_CLOSES = ['open', 'answered', 'resolved', 'owner-resumed'] as const;

/**
 * s10 §5, §7.4: the optional S10 fields of a stop-record, checked and kept only when present (an older reader drops them).
 * Malformed fields refuse the record, like every other field.
 */
export function validateS10StopFields(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (o.progressThisTurn !== undefined) { if (typeof o.progressThisTurn !== 'boolean') throw new MomentumValidationError('progressThisTurn', 'a boolean'); out.progressThisTurn = o.progressThisTurn; }
  if (o.triggeringTurnId !== undefined && o.triggeringTurnId !== null) { if (!(typeof o.triggeringTurnId === 'string' && o.triggeringTurnId.length <= 120 && !CONTROL_RE.test(o.triggeringTurnId))) throw new MomentumValidationError('triggeringTurnId', 'a turn id'); out.triggeringTurnId = o.triggeringTurnId; }
  if (o.mode !== undefined) { if (o.mode !== 's7' && o.mode !== 's10') throw new MomentumValidationError('mode', 's7 | s10'); out.mode = o.mode; }
  if (o.backgroundHold !== undefined && o.backgroundHold !== null) {
    const b = o.backgroundHold as Record<string, unknown>;
    if (!b || typeof b !== 'object' || (b.kind !== 'subagent' && b.kind !== 'background-task') || !num(b.startedAt) || !num(b.untilMs) || (b.taskKey !== undefined && !(typeof b.taskKey === 'string' && b.taskKey.length <= 80))) throw new MomentumValidationError('backgroundHold', 'a background hold');
    out.backgroundHold = { kind: b.kind, startedAt: b.startedAt, untilMs: b.untilMs, ...(typeof b.taskKey === 'string' ? { taskKey: b.taskKey } : {}) };
  }
  if (o.backgroundLiveAttempt !== undefined && o.backgroundLiveAttempt !== null) { if (!(typeof o.backgroundLiveAttempt === 'string' && o.backgroundLiveAttempt.length <= 300 && !CONTROL_RE.test(o.backgroundLiveAttempt))) throw new MomentumValidationError('backgroundLiveAttempt', 'an attempt key'); out.backgroundLiveAttempt = o.backgroundLiveAttempt; }
  if (o.ownerTurnHoldUntil !== undefined && o.ownerTurnHoldUntil !== null) { if (!num(o.ownerTurnHoldUntil)) throw new MomentumValidationError('ownerTurnHoldUntil', 'a time'); out.ownerTurnHoldUntil = o.ownerTurnHoldUntil; }
  if (o.stall !== undefined && o.stall !== null) {
    const st = o.stall as Record<string, unknown>;
    const ok = !!st && typeof st === 'object' && num(st.turnEndAt) && (STALL_CLOSES as ReadonlyArray<unknown>).includes(st.state)
      && (st.closedAt === undefined || st.closedAt === null || num(st.closedAt))
      && (st.latencyMs === undefined || st.latencyMs === null || num(st.latencyMs))
      && (st.kind === undefined || st.kind === null || st.kind === 'new-turn' || st.kind === 'queued-mid-turn')
      && (st.holdReason === undefined || st.holdReason === null || (HOLD_REASONS as ReadonlyArray<unknown>).includes(st.holdReason))
      && (st.source === undefined || st.source === null || (DELIVERY_SOURCES as ReadonlyArray<unknown>).includes(st.source))
      && (st.outcomeUnknown === undefined || typeof st.outcomeUnknown === 'boolean');
    if (!ok) throw new MomentumValidationError('stall', 'an eligible-stall entry');
    out.stall = {
      turnEndAt: st.turnEndAt, state: st.state,
      ...(num(st.closedAt) ? { closedAt: st.closedAt } : {}), ...(num(st.latencyMs) ? { latencyMs: st.latencyMs } : {}),
      ...(typeof st.kind === 'string' ? { kind: st.kind } : {}), ...(typeof st.holdReason === 'string' ? { holdReason: st.holdReason } : {}),
      ...(typeof st.source === 'string' ? { source: st.source } : {}), ...(st.outcomeUnknown === true ? { outcomeUnknown: true } : {}),
    };
  }
  return out;
}

/** §3 `wake-receipt` and §4.1 `delivery-reservation`: strictly shaped, only the listed fields replicate. */
export function validateS10Body(type: S10RecordType, b: unknown): Record<string, unknown> {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new MomentumValidationError('body', 'an object');
  const o = b as Record<string, unknown>;
  if (!isValidConversationKey(o.conversationKey)) throw new MomentumValidationError('conversationKey', 'a project conversation key');
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const text = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max && !CONTROL_RE.test(v);
  const did = (v: unknown) => typeof v === 'string' && DELIVERY_ID_RE.test(v);
  if (type === 'wake-receipt') {
    const bnd = o.binding as Record<string, unknown> | null;
    const bindingOk = !!bnd && typeof bnd === 'object' && ((bnd.kind === 'codex-rollout' && typeof bnd.rolloutSha === 'string' && /^[0-9a-f]{64}$/.test(bnd.rolloutSha)) || (bnd.kind === 'claude-session' && text(bnd.claudeSessionId, 80)));
    if (!bindingOk) throw new MomentumValidationError('binding', 'a codex-rollout or claude-session binding');
    if (!text(o.framework, 40) || !(typeof o.captureMachineId === 'string' && S10_MACHINE_RE.test(o.captureMachineId)) || !text(o.instarSessionId, 120) || !text(o.turnId, 120)) throw new MomentumValidationError('body', 'a wake receipt');
    if (!(Number.isSafeInteger(o.turnSeq) && (o.turnSeq as number) >= 0) || !num(o.turnEndAt) || !(o.turnOpenedAt === null || o.turnOpenedAt === undefined || num(o.turnOpenedAt)) || !text(o.turnEndEventId, 64) || !num(o.at)) throw new MomentumValidationError('body', 'a wake receipt');
    if (!Array.isArray(o.deliveries) || o.deliveries.length > 8) throw new MomentumValidationError('deliveries', 'at most 8 deliveries');
    const deliveries = (o.deliveries as unknown[]).map((x, i) => {
      const d = x as Record<string, unknown>;
      if (!d || typeof d !== 'object' || !did(d.id) || !(DELIVERY_SOURCES as ReadonlyArray<unknown>).includes(d.source) || !num(d.markerAt) || (d.kind !== 'new-turn' && d.kind !== 'queued-mid-turn')) throw new MomentumValidationError(`deliveries[${i}]`, 'a backed delivery');
      return { id: d.id, source: d.source, markerAt: d.markerAt, kind: d.kind };
    });
    if (!Array.isArray(o.episodeKeys) || o.episodeKeys.length > 8 || !o.episodeKeys.every((k) => text(k, 200))) throw new MomentumValidationError('episodeKeys', 'at most 8 episode keys');
    if (typeof o.linkedProgress !== 'boolean' || (o.scan !== 'complete' && o.scan !== 'unknown') || (o.unknownReason !== undefined && o.unknownReason !== null && !text(o.unknownReason, 60))) throw new MomentumValidationError('body', 'a wake receipt');
    return {
      conversationKey: o.conversationKey, framework: o.framework, binding: bnd!.kind === 'codex-rollout' ? { kind: 'codex-rollout', rolloutSha: bnd!.rolloutSha } : { kind: 'claude-session', claudeSessionId: bnd!.claudeSessionId },
      captureMachineId: o.captureMachineId, instarSessionId: o.instarSessionId, turnId: o.turnId, turnSeq: o.turnSeq, turnOpenedAt: o.turnOpenedAt ?? null, turnEndAt: o.turnEndAt,
      turnEndEventId: o.turnEndEventId, deliveries, episodeKeys: o.episodeKeys, linkedProgress: o.linkedProgress, scan: o.scan, ...(typeof o.unknownReason === 'string' ? { unknownReason: o.unknownReason } : {}), at: o.at,
    };
  }
  if (!(BINDING_MODES as ReadonlyArray<unknown>).includes(o.mode) || !(Number.isSafeInteger(o.generation) && (o.generation as number) >= 0) || !num(o.at) || !(typeof o.ownerMachineId === 'string' && S10_MACHINE_RE.test(o.ownerMachineId))) throw new MomentumValidationError('body', 'a delivery reservation');
  const nullable = (v: unknown, f: (x: unknown) => boolean) => v === null || v === undefined || f(v);
  if (!nullable(o.deliveryId, did) || !nullable(o.source, (v) => (DELIVERY_SOURCES as ReadonlyArray<unknown>).includes(v)) || !nullable(o.state, (v) => (RESERVATION_STATES as ReadonlyArray<unknown>).includes(v)) || !nullable(o.episodeKey, (v) => text(v, 200))) throw new MomentumValidationError('body', 'a delivery reservation');
  if (o.aliases !== undefined && !(Array.isArray(o.aliases) && o.aliases.length <= 2 && o.aliases.every(did))) throw new MomentumValidationError('aliases', 'at most 2 delivery ids');
  if (o.heldUnresolved !== undefined && o.heldUnresolved !== null && !(HELD_UNRESOLVED_CAUSES as ReadonlyArray<unknown>).includes(o.heldUnresolved)) throw new MomentumValidationError('heldUnresolved', HELD_UNRESOLVED_CAUSES.join(' | '));
  if (o.settledAt !== undefined && o.settledAt !== null && !num(o.settledAt)) throw new MomentumValidationError('settledAt', 'a time');
  return {
    ...(typeof o.fencedTakeover === 'string' && HEX32_RE.test(o.fencedTakeover) ? { fencedTakeover: o.fencedTakeover } : {}),
    conversationKey: o.conversationKey, ownerMachineId: o.ownerMachineId, mode: o.mode, generation: o.generation, deliveryId: o.deliveryId ?? null, aliases: Array.isArray(o.aliases) ? o.aliases : [],
    source: o.source ?? null, episodeKey: o.episodeKey ?? null, state: o.state ?? null, ...(typeof o.heldUnresolved === 'string' ? { heldUnresolved: o.heldUnresolved } : {}),
    ...(num(o.settledAt) ? { settledAt: o.settledAt } : {}), at: o.at,
  };
}

/**
 * s10 §4.1 "Never the owner": the lineage of a `delivery-stuck` repair request, derived from the binding and the delivery,
 * so a card built on it can be traced back to it.
 */
export function deliveryStuckLineage(bindingKey: string, deliveryId: string): string {
  return crypto.createHash('sha256').update(`delivery-stuck\u0000${bindingKey}\u0000${deliveryId}`).digest('hex').slice(0, 32);
}

/**
 * s10 §4.1: the `owner-card` validator's lineage refusal. A stuck input box is agent-fixable, so any owner card whose
 * lineage traces to a `cos-request` with cause `delivery-stuck` is refused, whatever its label says. `entries` is the
 * union the writer reads (a lineage can only be traced against the records).
 */
export function ownerCardLineageRefused(entries: ReadonlyArray<{ data: { recordType?: unknown; body?: unknown } }>, card: { lineage?: unknown }): boolean {
  if (typeof card.lineage !== 'string') return false;
  for (const e of entries) {
    if (e.data.recordType !== 'cos-request') continue;
    const b = e.data.body as Record<string, unknown> | undefined;
    if (b && b.cause === 'delivery-stuck' && b.lineage === card.lineage) return true;
  }
  return false;
}

// ── S12: judge answers on wait-judgment records (docs/specs/project-momentum-s12-states.md §0) ──────────────────

export const OWNER_CONFIRM_VALUES = ['confirmed', 'not-confirmed', 'couldnt-check'] as const;
export const OWNER_ACTION_KINDS = ['approval', 'credential', 'instruction'] as const;
export const OWNER_APPROVAL_OPERATIONS = ['spend', 'accept-terms', 'other'] as const;
export const FIX_KINDS = ['book-through-queue', 'handoff-to-owning-session', 'safeguard-in-own-scope'] as const;
export const SECURITY_CATEGORIES = ['credentials', 'permissions-and-trust', 'gates-and-sentinels', 'network-exposure', 'none'] as const;
export type OwnerConfirm = typeof OWNER_CONFIRM_VALUES[number];
export type FixKind = typeof FIX_KINDS[number];
export type SecurityCategory = typeof SECURITY_CATEGORIES[number];

/** Size caps on the judge's answers (s12 Fixed limits: `fixStep` and the one instruction line at most 200 characters). */
export const S12_ANSWER_CAPS = { instruction: 200, fixStep: 200, service: 80, termsRef: 200, amountCents: 10_000_000, expectedMinutes: 24 * 60 } as const;

export interface OwnerAction { kind: typeof OWNER_ACTION_KINDS[number]; service: string; instruction?: string; operation?: typeof OWNER_APPROVAL_OPERATIONS[number]; amountCents?: number; termsRef?: string }
export interface AgentFixable { fixKind: FixKind; fixStep: string; expectedMinutes: number; securityCategory: SecurityCategory }
/** The judge's structured answers on one wait-judgment (s12 §0). Every field optional: an absent answer is unanswered. */
export interface WaitJudgmentAnswers {
  ownerConfirm?: OwnerConfirm;
  /** With `not-confirmed` only: who really has to act. */
  correctedAccountableParty?: AccountableParty;
  ownerAction?: OwnerAction;
  /** null is the judge's explicit "not agent-fixable". */
  agentFixable?: AgentFixable | null;
}
/** The answer fields; any of them on a record not written by the judge is refused (they count only from the judge). */
export const WAIT_JUDGMENT_ANSWER_FIELDS = ['ownerConfirm', 'correctedAccountableParty', 'ownerAction', 'agentFixable'] as const;

/** A service name as the inventory and the evidence name it: no URL, no path, no account. */
const SERVICE_RE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,79}$/;
/** A service name in the closed shape the inventory, the judge and the S12 records use. */
export function isServiceName(v: unknown): v is string { return typeof v === 'string' && SERVICE_RE.test(v); }

function lineText(v: unknown, field: string, max: number): string {
  const t = text(v, field, max) as string;
  if (/[\r\n]/.test(t)) throw new MomentumValidationError(field, 'one line');
  return t;
}

/** Validate the owner action (closed lists and caps). The judge never supplies a URL, a target or an account: any other key is refused. */
export function validateOwnerAction(raw: unknown): OwnerAction {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MomentumValidationError('ownerAction', 'an object');
  const o = raw as Record<string, unknown>;
  const allowed = new Set(['kind', 'service', 'instruction', 'operation', 'amountCents', 'termsRef']);
  for (const k of Object.keys(o)) if (!allowed.has(k)) throw new MomentumValidationError(`ownerAction.${k}`, 'not a field the judge may answer');
  const kind = oneOf(o.kind, 'ownerAction.kind', OWNER_ACTION_KINDS);
  if (typeof o.service !== 'string' || !SERVICE_RE.test(o.service)) throw new MomentumValidationError('ownerAction.service', `a service name of at most ${S12_ANSWER_CAPS.service} characters`);
  const out: OwnerAction = { kind, service: o.service };
  if (kind === 'instruction') out.instruction = lineText(o.instruction, 'ownerAction.instruction', S12_ANSWER_CAPS.instruction);
  else if (o.instruction !== undefined) throw new MomentumValidationError('ownerAction.instruction', 'only for an instruction');
  if (kind === 'approval') {
    out.operation = oneOf(o.operation, 'ownerAction.operation', OWNER_APPROVAL_OPERATIONS);
    if (out.operation === 'spend') {
      if (typeof o.amountCents !== 'number' || !Number.isInteger(o.amountCents) || o.amountCents < 0 || o.amountCents > S12_ANSWER_CAPS.amountCents) throw new MomentumValidationError('ownerAction.amountCents', 'whole cents, required for a spend');
      out.amountCents = o.amountCents;
    }
    if (out.operation === 'accept-terms') out.termsRef = lineText(o.termsRef, 'ownerAction.termsRef', S12_ANSWER_CAPS.termsRef);
  } else if (o.operation !== undefined) throw new MomentumValidationError('ownerAction.operation', 'only for an approval');
  if (out.operation !== 'spend' && o.amountCents !== undefined) throw new MomentumValidationError('ownerAction.amountCents', 'only for a spend');
  if (out.operation !== 'accept-terms' && o.termsRef !== undefined) throw new MomentumValidationError('ownerAction.termsRef', 'only for accepting terms');
  return out;
}

/** Validate the agent-fixable answer (closed lists and caps); null is a valid "not agent-fixable". */
export function validateAgentFixable(raw: unknown): AgentFixable | null {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MomentumValidationError('agentFixable', 'an object or null');
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!['fixKind', 'fixStep', 'expectedMinutes', 'securityCategory'].includes(k)) throw new MomentumValidationError(`agentFixable.${k}`, 'not a field the judge may answer');
  const expected = o.expectedMinutes;
  if (typeof expected !== 'number' || !Number.isFinite(expected) || expected <= 0 || expected > S12_ANSWER_CAPS.expectedMinutes) throw new MomentumValidationError('agentFixable.expectedMinutes', `a number of minutes, 1 to ${S12_ANSWER_CAPS.expectedMinutes}`);
  return {
    fixKind: oneOf(o.fixKind, 'agentFixable.fixKind', FIX_KINDS),
    fixStep: lineText(o.fixStep, 'agentFixable.fixStep', S12_ANSWER_CAPS.fixStep),
    expectedMinutes: expected,
    securityCategory: oneOf(o.securityCategory, 'agentFixable.securityCategory', SECURITY_CATEGORIES),
  };
}

/**
 * The answers a body carries, validated. Throws on the first out-of-list or over-cap answer (the receive path drops the
 * whole record); `lenient` drops each bad answer instead and names it (the judge-output parser: an invalid answer is
 * unanswered, never a card).
 */
export function validateWaitJudgmentAnswers(raw: Record<string, unknown>, opts: { lenient?: boolean } = {}): { answers: WaitJudgmentAnswers; dropped: string[] } {
  const answers: WaitJudgmentAnswers = {};
  const dropped: string[] = [];
  const attempt = (field: string, fn: () => void) => {
    if (raw[field] === undefined) return;
    try { fn(); } catch (e) { if (!opts.lenient) throw e; dropped.push(field); }
  };
  attempt('ownerConfirm', () => { answers.ownerConfirm = oneOf(raw.ownerConfirm, 'ownerConfirm', OWNER_CONFIRM_VALUES); });
  attempt('correctedAccountableParty', () => {
    if (answers.ownerConfirm !== 'not-confirmed') throw new MomentumValidationError('correctedAccountableParty', 'only with ownerConfirm not-confirmed');
    answers.correctedAccountableParty = oneOf(raw.correctedAccountableParty, 'correctedAccountableParty', ACCOUNTABLE);
  });
  attempt('ownerAction', () => {
    if (answers.ownerConfirm !== 'confirmed') throw new MomentumValidationError('ownerAction', 'only for a confirmed owner wait');
    answers.ownerAction = validateOwnerAction(raw.ownerAction);
  });
  attempt('agentFixable', () => { answers.agentFixable = validateAgentFixable(raw.agentFixable); });
  return { answers, dropped };
}

/**
 * The wait-judgment body validator (s12 §0), on write and on receive. Only the structured answers are checked, against
 * their closed lists and caps, and they count only from the judge, so any answer on a record whose writer is not
 * `judge` refuses the record. Every other field passes through as before S12 (a refused record stalls a peer stream).
 */
export function validateWaitJudgmentBody(writerRole: string, b: unknown): Record<string, unknown> {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new MomentumValidationError('body', 'an object');
  const o = b as Record<string, unknown>;
  // Only the new answer fields are checked strictly. The base fields keep the shape every earlier build accepted (the
  // fold already ignores a malformed one): refusing a legitimately judge-written record would stall an older stream.
  const hasAnswer = WAIT_JUDGMENT_ANSWER_FIELDS.some((f) => o[f] !== undefined);
  if (hasAnswer && writerRole !== 'judge') throw new MomentumValidationError('answers', 'owner and fix answers come only from the judge');
  if (hasAnswer) validateWaitJudgmentAnswers(o);
  // s12 §0 provenance (`inventory`) is NOT checked here: like every base field it passes through, so an older or newer
  // build's shape never refuses the record and stalls a stream. The fold reads it only from a judge-written record,
  // through validateInventoryProvenance, and a malformed one is no provenance (no card can rest on it).
  return o;
}

/** The held-access inventory provenance on a judge-written wait-judgment (s12 §0, Provenance). */
export interface InventoryProvenance {
  /** The inventory item names relevant to this wait (`<source>:<service>:<name>`), sorted. */
  items: string[];
  /** SHA-256 over whether each relevant item is present (never read times). */
  digest: string;
  /** Machines read, each with the age of its lead (null = read live this pass). */
  machines: Array<{ machineId: string; ageMs: number | null; lead: boolean }>;
  /** Every machine read live, or (after the 6-hour hold) the readable machines plus aged leads. */
  complete: boolean;
  /** After the away hold: the judge ruled on readable machines plus aged leads (the limitation is stored). */
  limited?: 'aged-leads';
  /** The away machines holding this wait's service during the hold (ownerConfirm is couldnt-check meanwhile). */
  heldBy?: string[];
  promptVersion: string;
}

export function validateInventoryProvenance(raw: unknown): InventoryProvenance {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new MomentumValidationError('inventory', 'an object');
  const items = o.items;
  if (!Array.isArray(items) || items.length > 64 || !items.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 200 && !CONTROL_RE.test(x))) throw new MomentumValidationError('inventory.items', 'at most 64 item names of at most 200 characters');
  if (typeof o.digest !== 'string' || !/^[0-9a-f]{64}$/.test(o.digest)) throw new MomentumValidationError('inventory.digest', 'a SHA-256 hex digest');
  const machines = o.machines;
  if (!Array.isArray(machines) || machines.length > 32 || !machines.every((m) => {
    const r = m as Record<string, unknown> | null;
    return !!r && typeof r === 'object' && typeof r.machineId === 'string' && /^[\w-]{1,64}$/.test(r.machineId) && (r.ageMs === null || (typeof r.ageMs === 'number' && Number.isFinite(r.ageMs) && r.ageMs >= 0)) && typeof r.lead === 'boolean';
  })) throw new MomentumValidationError('inventory.machines', 'at most 32 machines, each with its lead age');
  if (typeof o.complete !== 'boolean') throw new MomentumValidationError('inventory.complete', 'a boolean');
  if (o.limited !== undefined && o.limited !== 'aged-leads') throw new MomentumValidationError('inventory.limited', 'aged-leads');
  if (o.heldBy !== undefined && !(Array.isArray(o.heldBy) && o.heldBy.length <= 32 && o.heldBy.every((x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x)))) throw new MomentumValidationError('inventory.heldBy', 'machine ids');
  if (typeof o.promptVersion !== 'string' || o.promptVersion.length === 0 || o.promptVersion.length > 40) throw new MomentumValidationError('inventory.promptVersion', 'a prompt version');
  return {
    items: items as string[], digest: o.digest, machines: (machines as Array<Record<string, unknown>>).map((m) => ({ machineId: String(m.machineId), ageMs: m.ageMs as number | null, lead: m.lead === true })),
    complete: o.complete, ...(o.limited ? { limited: 'aged-leads' as const } : {}), ...(Array.isArray(o.heldBy) ? { heldBy: o.heldBy as string[] } : {}), promptVersion: o.promptVersion,
  };
}

// ── S12 server-only record bodies ─────────────────────────────────────────────────────────────────────────────

const HEX32_RE = /^[0-9a-f]{32}$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const MACHINE_RE = /^[\w-]{1,64}$/;
type FieldCheck = (v: unknown) => boolean;
const req = (f: FieldCheck) => ({ f, optional: false });
const opt = (f: FieldCheck) => ({ f, optional: true });
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isInt = (min: number, max: number) => (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isStr = (max: number) => (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= max && !CONTROL_RE.test(v);
const isOneOf = (list: ReadonlyArray<string>) => (v: unknown) => typeof v === 'string' && list.includes(v);
const isId = (v: unknown) => typeof v === 'string' && ID_RE.test(v);
const isLineage = (v: unknown) => typeof v === 'string' && HEX32_RE.test(v);
const isIdList = (max: number) => (v: unknown) => Array.isArray(v) && v.length <= max && v.every(isId);

/** Why a request goes to the Chief of Staff session (s12 §2a: approvals, credentials and every escalation). */
export const COS_REQUEST_CAUSES = ['owner-approval', 'owner-credential', 'security-category', 'fix-unresolved', 'handoff-failed', 'handoff-unacknowledged', 'horizon', 'unknown', 'cap-reached', 'owner-not-confirmed', 'recheck-unresolved', 'delivery-stuck'] as const;
export type CosRequestCause = typeof COS_REQUEST_CAUSES[number];
/** A fix episode's stages (s12 §3), each its own immutable record; the newest stage stands. */
export const FIX_EPISODE_STAGES = ['opened', 'fix-wake-sent', 'fix-wake-refused', 'handoff-sent', 'handoff-send-failed', 'handoff-shared', 'escalated', 'recheck-unresolved', 'verified'] as const;
export type FixEpisodeStage = typeof FIX_EPISODE_STAGES[number];

/** One field table per S12 record type: only these fields are kept, each checked; a missing required field refuses the record. */
const S12_BODY_FIELDS: Readonly<Record<S12RecordType, Record<string, { f: FieldCheck; optional: boolean }>>> = {
  'owner-card': { cardId: req(isStr(200)), lineage: req(isLineage), waitId: req(isStr(80)), waitRevision: req(isStr(200)), service: req((v) => typeof v === 'string' && SERVICE_RE.test(v)), state: req(isOneOf(['open', 'closed'])), instruction: opt(isStr(S12_ANSWER_CAPS.instruction)), closeReason: opt(isOneOf(['wait-ended', 'ineligible', 'parked', 'owner-paused', 'feature-off'])), boardCardId: opt((v) => typeof v === 'string' && /^wc_[0-9a-f]{16}$/.test(v)), at: req(isNum) },
  'cos-request': { requestId: req(isId), alarmId: opt(isId), alarmSource: opt(isId), alarmWait: opt(isId), alarmRevision: opt(isId), alarmStale: opt((v) => v === true), alarmRoute: opt(isOneOf(['chief', 'diagnosis'])), alarmSending: opt((v) => v === true), kind: req(isOneOf(['approval', 'credential', 'escalation'])), cause: opt(isOneOf(COS_REQUEST_CAUSES)), service: opt((v) => typeof v === 'string' && SERVICE_RE.test(v)), operation: opt(isOneOf(OWNER_APPROVAL_OPERATIONS)), amountCents: opt(isInt(0, S12_ANSWER_CAPS.amountCents)), termsRef: opt(isStr(S12_ANSWER_CAPS.termsRef)), lineage: req(isLineage), sendAttempts: req(isInt(0, 3)), state: req(isOneOf(['pending', 'sent', 'send-failed', 'fallback-note', 'withdrawn'])), ownerDecisionRequired: opt(isOneOf(['security-trade-off'])), episodeId: opt(isId), fixKind: opt(isOneOf(FIX_KINDS)), resourceId: opt(isId), recipient: opt(isValidConversationKey), sentTo: opt(isValidConversationKey), corrected: opt(isOneOf(ACCOUNTABLE)), sentPass: opt(isInt(0, Number.MAX_SAFE_INTEGER)), subCause: opt(isOneOf(HELD_UNRESOLVED_CAUSES)), step: opt(isOneOf(REPAIR_STEPS)), deliveryId: opt((v) => typeof v === 'string' && DELIVERY_ID_RE.test(v)), at: req(isNum) },
  'cos-request-ack': { requestId: req(isId), byConversation: opt(isValidConversationKey), bySession: opt(isStr(120)), at: req(isNum) },
  'machine-away': { machineId: req((v) => typeof v === 'string' && MACHINE_RE.test(v)), firstFailedAt: req(isNum), joinedAt: opt(isNum), services: opt((v) => Array.isArray(v) && v.length <= 64 && v.every((x) => typeof x === 'string' && SERVICE_RE.test(x))), listingAt: opt(isNum), state: opt(isOneOf(['away', 'back', 'reassessed'])), at: req(isNum) },
  'resource-registry': {
    entries: req((v) => Array.isArray(v) && v.length <= 64 && v.every((e) => {
      const r = e as Record<string, unknown> | null;
      if (!r || typeof r !== 'object' || !isId(r.resourceId) || !isStr(40)(r.kind)) return false;
      const probes = r.probes as Record<string, unknown> | null; const owners = r.owners as Record<string, unknown> | null;
      return !!probes && typeof probes === 'object' && Object.entries(probes).every(([k, p]) => isOneOf(FIX_KINDS)(k) && isStr(80)(p))
        && !!owners && typeof owners === 'object' && Object.entries(owners).every(([k, c]) => isOneOf(FIX_KINDS)(k) && isValidConversationKey(c));
    })),
    digest: req((v) => typeof v === 'string' && HEX64_RE.test(v)), at: req(isNum),
  },
  'source-probe': { lineage: req(isLineage), sourceId: req(isStr(200)), slot: req(isInt(0, Number.MAX_SAFE_INTEGER)), outcome: req(isOneOf(['failed', 'ok'])), reason: opt(isStr(120)), at: req(isNum) },
  'fix-episode': { episodeId: req(isId), lineage: req(isLineage), fixKind: req(isOneOf(FIX_KINDS)), resourceId: req(isId), deadline: req(isNum), probe: req(isStr(80)), registryDigest: req((v) => typeof v === 'string' && HEX64_RE.test(v)), affectedNodes: req(isIdList(MOMENTUM_FIELD_CAPS.holds)), stage: opt(isOneOf(FIX_EPISODE_STAGES)), waitId: opt(isStr(80)), recipient: opt(isValidConversationKey), handoffAttempts: opt(isInt(0, 3)), sharedWith: opt(isId), downgraded: opt((v) => v === true), at: req(isNum) },
  'fix-unresolved': { lineage: req(isLineage), reason: req(isOneOf(['unlisted-resource', 'ambiguous-resource', 'no-typed-evidence', 'security-category', 'invalid-answer', 'recheck-unresolved'])), episodeId: opt(isId), resourceId: opt(isId), at: req(isNum) },
  'remedy-not-started': { lineage: req(isLineage), reason: req(isOneOf(['cap-reached', 'fix-unresolved'])), episodeId: opt(isId), at: req(isNum) },
  'fix-wake-delivered': { episodeId: req(isId), kind: opt(isOneOf(['fix', 'release'])), nodes: opt(isIdList(MOMENTUM_FIELD_CAPS.holds)), wakeKey: opt(isStr(120)), at: req(isNum) },
  'handoff-ack': { episodeId: req(isId), byConversation: opt(isValidConversationKey), bySession: opt(isStr(120)), at: req(isNum) },
  'owner-reported-done': { cardId: req(isStr(200)), lineage: req(isLineage), tapId: opt(isStr(120)), look: opt(isOneOf(['triggered', 'limited'])), at: req(isNum) },
};

/** Validate an S12 server-only record body against its own field table. Only the listed fields replicate. */
export function validateS12Body(type: S12RecordType, b: unknown): Record<string, unknown> {
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new MomentumValidationError('body', 'an object');
  const o = b as Record<string, unknown>;
  const fields = S12_BODY_FIELDS[type];
  const out: Record<string, unknown> = {};
  if (o.conversationKey !== undefined) {
    // The resource registry and away-machine records belong to no project: they sit under the agent-wide key.
    const agentWide = o.conversationKey === MOMENTUM_AGENT_KEY && (AGENT_WIDE_S12_TYPES as ReadonlyArray<string>).includes(type);
    if (!agentWide && !isValidConversationKey(o.conversationKey)) throw new MomentumValidationError('conversationKey', 'a project conversation key');
    out.conversationKey = o.conversationKey;
  }
  for (const [k, spec] of Object.entries(fields)) {
    if (o[k] === undefined || o[k] === null) { if (!spec.optional) throw new MomentumValidationError(k, 'required'); continue; }
    if (!spec.f(o[k])) throw new MomentumValidationError(k, `not a valid ${type} field`);
    out[k] = o[k];
  }
  return out;
}

export const projectMomentumStoreSchema: StoreFieldSchema = {
  knownFields: KNOWN as unknown as ReadonlyArray<string>,
  validate(raw: Readonly<Record<string, unknown>>, ctx: StoreValidateContext): Record<string, unknown> | null {
    if (raw.op === 'delete') return null; // momentum records are never deleted; compaction is additive (§1 Retention)
    const type = raw.recordType;
    if (typeof type !== 'string' || !(type in WRITERS_BY_TYPE)) return null;
    const writer = raw.writerRole;
    if (typeof writer !== 'string' || !WRITERS_BY_TYPE[type as MomentumRecordType].includes(writer as MomentumWriterRole)) return null;
    // Spend records sit under the fixed agent-wide key, and only they may.
    if (type === 'momentum-spend') { if (raw.conversationKey !== MOMENTUM_SPEND_KEY) return null; }
    else if (isPurposeRecordType(type)) { if (!purposeKeyOk(type, raw.conversationKey)) return null; }
    else if (raw.conversationKey === MOMENTUM_AGENT_KEY) { if (type !== 'momentum-state' && !(AGENT_WIDE_S12_TYPES as ReadonlyArray<string>).includes(type)) return null; }
    else if (!isValidConversationKey(raw.conversationKey)) return null;
    const body = raw.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    let validatedBody: Record<string, unknown> = body as Record<string, unknown>;
    try {
      // Replicate only the validated shape, so an unknown field never rides along to a future reader.
      // `remedy.` ids are refused on the session write route only; on receive they are accepted, so a peer's (or an
      // older build's) node under that id never refuses the record and stalls the stream. The fold reads it as ordinary.
      if (type === 'milestone-node') validatedBody = validateNodeRevision(body, { allowReserved: true }) as unknown as Record<string, unknown>;
      if (type === 'momentum-wait') validatedBody = validateWait(body) as unknown as Record<string, unknown>;
      if (type === 'momentum-spend') validatedBody = validateSpendBlock(body);
      if (type === 'momentum-freshness' || type === 'stop-record' || type === 'wake-intent') validatedBody = validateServerCaptureBody(type, body);
      if (type === 'priority-suggestion' || type === 'priority-suggestion-verdict') validatedBody = validatePriorityBody(type, body);
      if (type === 'momentum-state' && raw.conversationKey === MOMENTUM_AGENT_KEY) validatedBody = validateOutageState(body);
      // S12 §0: the judge's answers are checked on receive too; an out-of-list answer drops the whole record.
      if (type === 'wait-judgment') validatedBody = validateWaitJudgmentBody(writer, body);
      if (isS12RecordType(type)) validatedBody = validateS12Body(type, body);
      // S11 §11: the self-describing writers are checked against the entry's origin (the envelope's `origin`, carried
      // on the context); a body naming another machine is refused.
      if (isPurposeRecordType(type)) validatedBody = validatePurposeBody(type, body, ctx.origin ?? (typeof raw.origin === 'string' ? raw.origin : undefined));
      if (isS10RecordType(type)) validatedBody = validateS10Body(type, body);
    } catch {
      // @silent-fallback-ok — a body that fails its validator is refused by contract: the validator returns null and the envelope refuses the row (null drops it)
      return null;
    }
    if ((body as Record<string, unknown>).conversationKey !== undefined && (body as Record<string, unknown>).conversationKey !== raw.conversationKey) return null;
    if (typeof raw.recordKey !== 'string' || !raw.recordKey.startsWith(`${type}:`)) return null;
    return { recordType: type, writerRole: writer, conversationKey: raw.conversationKey, body: validatedBody };
  },
};

export function buildMomentumRecordData(args: {
  type: MomentumRecordType;
  writerRole: MomentumWriterRole;
  conversationKey: string;
  recordKey: string;
  body: Record<string, unknown>;
}) {
  return (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp): Record<string, unknown> | null => {
    if (!WRITERS_BY_TYPE[args.type].includes(args.writerRole)) return null;
    return {
      recordType: args.type,
      writerRole: args.writerRole,
      conversationKey: args.conversationKey,
      body: args.body,
      recordKey: args.recordKey,
      hlc,
      op: 'put' as ReplicatedOp,
      origin,
      ...(observed !== undefined ? { observed } : {}),
    };
  };
}

/** The feature switch: off unless explicitly true (spec §10). No development-agent default. */
export function projectMomentumEnabled(config: unknown): boolean {
  const pm = (config as { projectMomentum?: { enabled?: unknown } } | null | undefined)?.projectMomentum;
  return pm?.enabled === true;
}

export const PROJECT_MOMENTUM_KIND_REGISTRATION = {
  kind: PROJECT_MOMENTUM_RECORD_KIND,
  store: PROJECT_MOMENTUM_STORE_KEY,
  schema: projectMomentumStoreSchema,
} as const;
