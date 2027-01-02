/**
 * The two replicated kinds of User Intent Alignment (docs/specs/user-intent-alignment.md §2, Multi-machine posture).
 *
 *  - `intent-request-record` (store `intentRequests`): request-bearing and pending receipts, reply receipts, state,
 *    merge, episode, cursor, tombstone, spend and pass records. Never pruned (`rotateKeep: 0`), backed up.
 *  - `intent-receipt-record` (store `intentReceipts`): receipts that made no request or promise (coverage only).
 *    Rotating, but its retention outlives the re-judge and catch-up windows.
 *
 * Both are forced on with the feature, never behind a `multiMachine.stateSync.*` flag. Records carry no words in the
 * clear: quotes are sealed blobs. Pure: no fs, no clock, no network.
 */
import crypto from 'node:crypto';
import type { StoreFieldSchema, StoreValidateContext, ReplicatedOp } from '../core/ReplicatedRecordEnvelope.js';
import type { HlcTimestamp } from '../core/HybridLogicalClock.js';
import {
  ASK_KINDS, REQUEST_STATES, type IntentRecord, type SealedBlob, type ReceiptAsk, type PromiseEntry, type EvidenceItem,
} from './types.js';

export const INTENT_REQUEST_KIND = 'intent-request-record';
export const INTENT_REQUEST_STORE = 'intentRequests';
export const INTENT_RECEIPT_KIND = 'intent-receipt-record';
export const INTENT_RECEIPT_STORE = 'intentReceipts';

/** Coverage receipts outlive the 30-day Telegram verification window, the re-judge window and catch-up. */
export const COVERAGE_RETENTION_DAYS = 45;

const B64 = /^[A-Za-z0-9_-]{1,65536}$/;
const ID = /^[A-Za-z0-9_.:@#/+-]{1,300}$/u;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v) && !v.split('/').includes('..');
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO.test(v);
const isNum = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const optIso = (v: unknown): boolean => v === null || v === undefined || isIso(v);
const optId = (v: unknown): boolean => v === null || v === undefined || isId(v);

export function validSealed(v: unknown): v is SealedBlob {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.iv === 'string' && B64.test(s.iv) && typeof s.ct === 'string' && B64.test(s.ct) && typeof s.tag === 'string' && B64.test(s.tag);
}

function validAsk(a: unknown): a is ReceiptAsk {
  if (!a || typeof a !== 'object') return false;
  const x = a as Record<string, unknown>;
  if (!(ASK_KINDS as readonly string[]).includes(x.kind as string)) return false;
  if (!optId(x.requestId) || !optId(x.targetId)) return false;
  if (x.projectTag !== undefined && x.projectTag !== null && !isStr(x.projectTag, 200)) return false;
  if (!optIso(x.dueAt)) return false;
  if (x.sealed !== undefined && !validSealed(x.sealed)) return false;
  if (x.priorityWeight !== undefined && !isNum(x.priorityWeight, 0, 100)) return false;
  return true;
}

function validPromise(p: unknown): p is PromiseEntry {
  if (!p || typeof p !== 'object') return false;
  const x = p as Record<string, unknown>;
  if (!isId(x.requestId) || !optIso(x.dueAt) || typeof x.claim !== 'boolean') return false;
  if (x.sealed !== undefined && !validSealed(x.sealed)) return false;
  if (!optId(x.movedFrom)) return false;
  if (x.commitment !== undefined && x.commitment !== null) {
    const c = x.commitment as Record<string, unknown>;
    if (!isId(c.originMachineId) || !isId(c.id)) return false;
  }
  return true;
}

function validEvidence(e: unknown): e is EvidenceItem {
  if (!e || typeof e !== 'object') return false;
  const x = e as Record<string, unknown>;
  return isId(x.readId) && (x.kind === 'movement' || x.kind === 'outcome') && isStr(x.summary, 400) && typeof x.measured === 'boolean';
}

const arr = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;

/** Validate one typed record (pure). Returns null to reject the whole record. */
export function validateIntentRecord(raw: unknown): IntentRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  switch (r.t) {
    case 'receipt': {
      if (r.repeatCheck !== undefined && r.repeatCheck !== 'practice' && r.repeatCheck !== 'live') return null;
      if (!isId(r.sourceKey) || !['telegram', 'slack', 'app'].includes(r.provider as string)) return null;
      if (!isId(r.conversationKey) || !isId(r.nativeId) || !isIso(r.at)) return null;
      if (!arr(r.aliases, 8) || !r.aliases.every(isId)) return null;
      if (!['verified', 'unproven', 'pending'].includes(r.identity as string)) return null;
      if (r.identityReason !== undefined && !isStr(r.identityReason, 64)) return null;
      if (r.requester !== null && !isId(r.requester)) return null;
      if (r.role !== null && r.role !== 'owner' && r.role !== 'member') return null;
      if (!isStr(r.textHash, 128) || !['pending', 'judged', 'unknown'].includes(r.status as string)) return null;
      if (!isNum(r.attempts, 0, 1000) || typeof r.rejudged !== 'boolean' || typeof r.confined !== 'boolean' || typeof r.backfill !== 'boolean') return null;
      if (!isNum(r.identityPasses, 0, 1000)) return null;
      if (!arr(r.asks, 12) || !r.asks.every(validAsk)) return null;
      if (r.sealedText !== undefined && !validSealed(r.sealedText)) return null;
      if (r.attachment !== undefined && !['waiting', 'read', 'unread'].includes(r.attachment as string)) return null;
      if (r.answersRead !== undefined && !isNum(r.answersRead, 0, 1000)) return null;
      if (r.partOf !== undefined && !isId(r.partOf)) return null;
      if (r.earlier !== undefined && (!arr(r.earlier, 4) || !r.earlier.every((e) => { const x = e as { at?: unknown; asks?: unknown } | null; return !!x && isIso(x.at) && arr(x.asks, 12) && x.asks.every(validAsk); }))) return null;
      return r as unknown as IntentRecord;
    }
    case 'reply': {
      if (!isId(r.sourceKey) || !['telegram', 'slack', 'app'].includes(r.provider as string)) return null;
      if (!isId(r.conversationKey) || !isId(r.nativeId) || !isIso(r.at) || !isStr(r.textHash, 128)) return null;
      if (!['pending', 'judged', 'unknown'].includes(r.status as string) || !isNum(r.attempts, 0, 1000)) return null;
      if (!arr(r.promises, 20) || !r.promises.every(validPromise)) return null;
      if (r.firstPromises !== undefined && r.firstPromises !== null && (!arr(r.firstPromises, 20) || !r.firstPromises.every(validPromise))) return null;
      if (r.sealedText !== undefined && !validSealed(r.sealedText)) return null;
      return r as unknown as IntentRecord;
    }
    case 'state': {
      if (!isId(r.requestId) || !(REQUEST_STATES as readonly string[]).includes(r.state as string)) return null;
      if (!arr(r.evidence, 40) || !r.evidence.every(validEvidence) || !isIso(r.checkedAt)) return null;
      if (!optIso(r.lastOutcomeChangeAt) || !optIso(r.expectedAt)) return null;
      if (r.outcomeHash !== null && !isStr(r.outcomeHash, 128)) return null;
      if (!isStr(r.inputHash, 128)) return null;
      const l = r.link as Record<string, unknown> | undefined;
      if (!l || typeof l !== 'object' || !optId(l.project) || !optId(l.card) || !optId(l.commitment)) return null;
      if (!optId(r.ownerSession)) return null;
      if (r.rank !== null && !isNum(r.rank, 0, 1_000_000)) return null;
      if (r.rankReason !== null && !isStr(r.rankReason, 400)) return null;
      if (typeof r.fallback !== 'boolean') return null;
      if (r.challengeHoldHash !== null && !isStr(r.challengeHoldHash, 128)) return null;
      const w = r.waits as Record<string, unknown> | null | undefined;
      if (w && (!isIso(w.since) || typeof w.listed !== 'boolean')) return null;
      if (r.held !== undefined && typeof r.held !== 'boolean') return null;
      return r as unknown as IntentRecord;
    }
    case 'merge':
      return isId(r.fromId) && isId(r.intoId) && r.fromId !== r.intoId && isIso(r.at) && isStr(r.reason, 400) ? r as unknown as IntentRecord : null;
    case 'episode':
      if (!isId(r.episodeId) || !isId(r.session) || !arr(r.requestIds, 200) || !r.requestIds.every(isId)) return null;
      if (!['pending', 'accepted', 'handed-off', 'no-handler'].includes(r.status as string) || !isNum(r.attempts, 0, 10_000)) return null;
      if (!isIso(r.createdAt) || !isIso(r.updatedAt) || !optId(r.handoffId)) return null;
      return r as unknown as IntentRecord;
    case 'cursor':
      if (!isId(r.machineId) || !['telegram', 'slack', 'app'].includes(r.log as string)) return null;
      if (!optId(r.fileId) || !isNum(r.offset) || !optId(r.lastMessageId) || !optIso(r.coveredFrom) || !optIso(r.unverifiedSince) || !optIso(r.unverifiedUntil) || !isIso(r.updatedAt)) return null;
      return r as unknown as IntentRecord;
    case 'tombstone':
      return isId(r.sourceKey) && isIso(r.at) ? r as unknown as IntentRecord : null;
    case 'spend':
      return isId(r.machineId) && typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && isNum(r.cents, 0, 1e9) ? r as unknown as IntentRecord : null;
    case 'repeat': {
      if (!isId(r.sourceKey) || !isIso(r.at) || typeof r.practice !== 'boolean') return null;
      if ([r.unanswered, r.expired].some(v => v !== undefined && v !== true)) return null;
      if (!arr(r.questions, 2) || !r.questions.every(isIso)) return null;
      if (r.ids !== null && (!arr(r.ids, 5) || !r.ids.every(isId) || new Set(r.ids).size !== r.ids.length)) return null;
      if (!arr(r.days, 6) || !r.days.every(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))) return null;
      if (!arr(r.targets, 2) || !r.targets.every(v => {
        const x = v as Record<string, unknown> | null;
        return x && isId(x.session) && isIso(x.at) && isNum(x.attempts, 0, 3) && Number.isInteger(x.attempts)
          && ['pending', 'sending', 'accepted', 'failed', 'practice'].includes(x.status as string);
      })) return null;
      return r as unknown as IntentRecord;
    }
    case 'pass': {
      if (r.kind !== 'light' && r.kind !== 'full') return null;
      if (!isIso(r.at) || typeof r.ok !== 'boolean' || !optId(r.summaryDocId)) return null;
      if (r.summaryUrl !== null && !isStr(r.summaryUrl, 600)) return null;
      const counts = r.counts as Record<string, unknown>; const metrics = r.metrics as Record<string, unknown>;
      if (!counts || typeof counts !== 'object' || Object.keys(counts).length > 40 || !Object.values(counts).every((v) => isNum(v))) return null;
      if (!metrics || typeof metrics !== 'object' || Object.keys(metrics).length > 40 || !Object.values(metrics).every((v) => v === null || isNum(v, -1e12, 1e12))) return null;
      if (r.error !== undefined && !isStr(r.error, 400)) return null;
      if (r.couldNotCheck !== undefined && !(Array.isArray(r.couldNotCheck) && r.couldNotCheck.length <= 10 && r.couldNotCheck.every((x) => isStr(x, 40)))) return null;
      return r as unknown as IntentRecord;
    }
    default:
      return null;
  }
}

const h = (s: string): string => crypto.createHash('sha256').update(s).digest('hex').slice(0, 40);

/** The record key of a source's receipt. */
export function receiptKeyOf(sourceKey: string): string { return `rc-${h(sourceKey)}`; }

/** The recordKey for a record: one writer per key (the accepting machine or the lease holder). */
export function recordKeyOf(rec: IntentRecord): string {
  switch (rec.t) {
    case 'receipt': return receiptKeyOf(rec.sourceKey);
    case 'reply': return `rp-${h(rec.sourceKey)}`;
    case 'state': return `st-${rec.requestId}`;
    case 'merge': return `mg-${rec.fromId}`;
    case 'episode': return `ep-${rec.episodeId}`;
    case 'cursor': return `cu-${h(`${rec.machineId}\u0000${rec.log}`)}`;
    case 'tombstone': return `tb-${h(rec.sourceKey)}`;
    case 'spend': return `sp-${h(`${rec.machineId}\u0000${rec.day}`)}`;
    case 'repeat': return `rn-${h(rec.sourceKey)}`;
    case 'pass': return `ps-${rec.kind}`;
  }
}

const KNOWN = ['rec'] as const;

function schemaFor(allowed: ReadonlySet<string>): StoreFieldSchema {
  return {
    knownFields: KNOWN as unknown as ReadonlyArray<string>,
    validate(raw: Readonly<Record<string, unknown>>, ctx: StoreValidateContext): Record<string, unknown> | null {
      void ctx;
      const rec = validateIntentRecord(raw.rec);
      if (!rec || !allowed.has(rec.t)) return null;
      if (raw.recordKey !== recordKeyOf(rec)) return null;
      // Single-origin anti-forgery: a machine may only write its own cursor and spend rows.
      if ((rec.t === 'cursor' || rec.t === 'spend') && typeof raw.origin === 'string' && raw.origin !== rec.machineId) return null;
      return { rec };
    },
  };
}

export const intentRequestStoreSchema = schemaFor(new Set(['receipt', 'reply', 'state', 'merge', 'episode', 'cursor', 'tombstone', 'spend', 'pass', 'repeat']));
export const intentReceiptStoreSchema = schemaFor(new Set(['receipt']));

export function buildIntentRecordData(rec: IntentRecord, op: ReplicatedOp = 'put') {
  return (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp): Record<string, unknown> | null => ({
    rec, recordKey: recordKeyOf(rec), hlc, op, origin,
    ...(observed !== undefined ? { observed } : {}),
  });
}

export const INTENT_REQUEST_KIND_REGISTRATION = { kind: INTENT_REQUEST_KIND, store: INTENT_REQUEST_STORE, schema: intentRequestStoreSchema } as const;
export const INTENT_RECEIPT_KIND_REGISTRATION = { kind: INTENT_RECEIPT_KIND, store: INTENT_RECEIPT_STORE, schema: intentReceiptStoreSchema } as const;

/** Is a receipt coverage-only (no request, no pending verdict)? Pending receipts never rotate out. */
export function isCoverageOnly(rec: IntentRecord): boolean {
  return rec.t === 'receipt' && rec.status === 'judged' && rec.asks.every((a) => a.kind === 'conversation');
}
