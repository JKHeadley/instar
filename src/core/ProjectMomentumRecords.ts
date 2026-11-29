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
  | 'momentum-state';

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
};

/** Session-writable types. Every other type is refused on every session write route (§7). */
export const SESSION_WRITABLE_TYPES: ReadonlySet<MomentumRecordType> = new Set(['milestone-node', 'momentum-wait']);

export type NodeStatus = 'planned' | 'active' | 'done' | 'dropped';
export type CheckType = 'pr-merged' | 'ci-green' | 'command' | 'doc-published' | 'owner-confirms';
export type EvidenceType = 'pr' | 'ci-run' | 'queue-booking' | 'test-slot' | 'message-ref' | 'quota-reading' | 'commitment';
export type WaitReason = 'quota-throttle' | 'external' | 'internal-turn' | 'other-evidenced';
export type AccountableParty = 'owner' | 'outside-party' | 'other-project' | 'shared-resource' | 'token-pacing';

export const EVIDENCE_TYPES: ReadonlyArray<EvidenceType> = ['pr', 'ci-run', 'queue-booking', 'test-slot', 'message-ref', 'quota-reading', 'commitment'];
const CHECK_TYPES: ReadonlyArray<CheckType> = ['pr-merged', 'ci-green', 'command', 'doc-published', 'owner-confirms'];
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

/** Validate a session-written node revision. Throws MomentumValidationError naming the limit. */
export function validateNodeRevision(raw: unknown): MilestoneNodeRevision {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MomentumValidationError('node', 'must be an object');
  const r = raw as Record<string, unknown>;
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
  if (node.parentId === nodeId) throw new MomentumValidationError('parentId', 'a node cannot be its own parent');
  return node;
}

/** Validate a session-written wait. Evidence comes from the closed typed list only (§4.1). */
/** `dep.` and `idle.` name the fold's synthetic waits; a written wait can never take one (it would shadow the ruling). */
function reservedFree(v: string): string {
  if (v.startsWith('dep.') || v.startsWith('idle.')) throw new MomentumValidationError('waitId', 'must not start with dep. or idle. (reserved for synthetic waits)');
  return v;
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
    && (o.component === 'momentum-wait-check' || o.component === 'momentum-judge')
    && typeof o.reservedCents === 'number' && Number.isFinite(o.reservedCents) && o.reservedCents > 0 && o.reservedCents <= 100
    && (o.usedCents === null || (typeof o.usedCents === 'number' && Number.isFinite(o.usedCents) && o.usedCents >= 0))
    && typeof o.settled === 'boolean';
  if (!ok) throw new MomentumValidationError('body', 'a spend block');
  return { day: o.day, blockId: o.blockId, holder: o.holder, component: o.component, reservedCents: o.reservedCents, usedCents: o.usedCents, settled: o.settled };
}

/** Agent-wide Momentum state under the agent-wide key: the judge outage (§5.3) or a tripwire trip (§10). */
export function validateOutageState(b: unknown): Record<string, unknown> {
  const o = b as Record<string, unknown>;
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
    if (!(num(o.at) && num(o.lastTurnEndAt) && str(o.verdict, 20) && ids(o.stalledNodes, 200) && numOrNull(o.nextAssessmentAt) && fpOk && optStr(o.eventId, 64) && optNum(o.baseLastTurnEndAt) && optNum(o.reassessStep))) throw new MomentumValidationError('body', 'a freshness record');
    return {
      conversationKey: o.conversationKey, at: o.at, lastTurnEndAt: o.lastTurnEndAt, verdict: o.verdict, stalledNodes: o.stalledNodes, nextAssessmentAt: o.nextAssessmentAt,
      ...(o.fingerprints ? { fingerprints: o.fingerprints } : {}), ...(o.baseFingerprints ? { baseFingerprints: o.baseFingerprints } : {}), ...(o.turnFingerprints ? { turnFingerprints: o.turnFingerprints } : {}),
      eventId: o.eventId ?? null, baseLastTurnEndAt: o.baseLastTurnEndAt ?? null, reassessStep: o.reassessStep ?? 0,
    };
  }
  if (type === 'stop-record') {
    if (!(str(o.episodeKey, 200) && num(o.idleStartMs) && num(o.turnEnds) && num(o.lastTurnEndMs) && ids(o.stalledNodes, 200) && numOrNull(o.closedAtMs) && (o.excerpt === null || o.excerpt === undefined || str(o.excerpt, 9 * 1024)))) throw new MomentumValidationError('body', 'a stop record');
    const ref = o.checkpointRef && typeof o.checkpointRef === 'object' ? o.checkpointRef as Record<string, unknown> : null;
    const refOk = ref === null || (str(ref.sessionId, 80) && num(ref.seq) && num(ref.toOffset) && str(ref.sourceMachineId, 128));
    if (!refOk) throw new MomentumValidationError('checkpointRef', 'a transcript checkpoint reference');
    return { conversationKey: o.conversationKey, episodeKey: o.episodeKey, idleStartMs: o.idleStartMs, turnEnds: o.turnEnds, lastTurnEndMs: o.lastTurnEndMs, stalledNodes: o.stalledNodes, wakeIntentId: typeof o.wakeIntentId === 'string' ? o.wakeIntentId : null, closedAtMs: o.closedAtMs, lastEventId: typeof o.lastEventId === 'string' ? o.lastEventId.slice(0, 64) : null, excerpt: o.excerpt ?? null, checkpointRef: ref ? { sessionId: ref.sessionId, seq: ref.seq, toOffset: ref.toOffset, sourceMachineId: ref.sourceMachineId } : null };
  }
  const states = ['minted', 'sent', 'turn-started', 'lost', 'declined', 'refused'];
  if (!(str(o.id, 64) && str(o.episodeKey, 200) && num(o.attempt) && num(o.mintedAt) && num(o.checkBackAt) && typeof o.state === 'string' && states.includes(o.state) && (o.reason === null || o.reason === undefined || str(o.reason, 200)) && (o.refusedAt === undefined || num(o.refusedAt)) && (o.sentAt === undefined || num(o.sentAt)))) throw new MomentumValidationError('body', 'a wake intent');
  return { conversationKey: o.conversationKey, id: o.id, episodeKey: o.episodeKey, attempt: o.attempt, mintedAt: o.mintedAt, checkBackAt: o.checkBackAt, state: o.state, reason: o.reason ?? null, ...(o.refusedAt !== undefined ? { refusedAt: o.refusedAt } : {}), ...(o.sentAt !== undefined ? { sentAt: o.sentAt } : {}) };
}

export const projectMomentumStoreSchema: StoreFieldSchema = {
  knownFields: KNOWN as unknown as ReadonlyArray<string>,
  validate(raw: Readonly<Record<string, unknown>>, ctx: StoreValidateContext): Record<string, unknown> | null {
    void ctx;
    if (raw.op === 'delete') return null; // momentum records are never deleted; compaction is additive (§1 Retention)
    const type = raw.recordType;
    if (typeof type !== 'string' || !(type in WRITERS_BY_TYPE)) return null;
    const writer = raw.writerRole;
    if (typeof writer !== 'string' || !WRITERS_BY_TYPE[type as MomentumRecordType].includes(writer as MomentumWriterRole)) return null;
    // Spend records sit under the fixed agent-wide key, and only they may.
    if (type === 'momentum-spend') { if (raw.conversationKey !== MOMENTUM_SPEND_KEY) return null; }
    else if (raw.conversationKey === MOMENTUM_AGENT_KEY) { if (type !== 'momentum-state') return null; }
    else if (!isValidConversationKey(raw.conversationKey)) return null;
    const body = raw.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    let validatedBody: Record<string, unknown> = body as Record<string, unknown>;
    try {
      // Replicate only the validated shape, so an unknown field never rides along to a future reader.
      if (type === 'milestone-node') validatedBody = validateNodeRevision(body) as unknown as Record<string, unknown>;
      if (type === 'momentum-wait') validatedBody = validateWait(body) as unknown as Record<string, unknown>;
      if (type === 'momentum-spend') validatedBody = validateSpendBlock(body);
      if (type === 'momentum-freshness' || type === 'stop-record' || type === 'wake-intent') validatedBody = validateServerCaptureBody(type, body);
      if (type === 'priority-suggestion' || type === 'priority-suggestion-verdict') validatedBody = validatePriorityBody(type, body);
      if (type === 'momentum-state' && raw.conversationKey === MOMENTUM_AGENT_KEY) validatedBody = validateOutageState(body);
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
