/**
 * ChiefOfStaffStore — the `chief-of-staff-record` replicated-store kind (store key
 * `chiefOfStaff`) for the Chief of Staff conversation (docs/specs/chief-of-staff-topic.md).
 *
 * §1.2 of the spec: the substrate merges ONE whole record per key by highest HLC and has
 * no field-wise merge, so every record two machines could write concurrently is an
 * IMMUTABLE, EVENT-KEYED record and every mutable view is DERIVED by folding the union.
 * That is what makes the posture honestly "unified": nothing authoritative lives only in
 * memory or only on one machine, and arrival order cannot change a derived view.
 *
 * Record types carried by this one kind (discriminator `recordType`):
 *   tree              parent link; key = conversationKey; last-writer by HLC; tombstone on unparent
 *   binding           goal/doneDefinition/cadence/linked/initiative; key = conversationKey;
 *                     last-writer by HLC; written ONLY by owner taps; identity = its record HLC
 *   binding-lifecycle closed|reopened|unpark; key = conversationKey:hlc; immutable;
 *                     closed valid iff bindingHlc === winning binding's HLC; reopened/unpark
 *                     valid iff by === 'owner-tap'; agent-unpark (a park is the program's own hold) iff a
 *                     project's or the Chief's session wrote it with a reason
 *   check-event       verdict + evidence hash + progressSeen + highWater; key = conversationKey:hlc
 *   intent            action claim; key = conversationKey:leaseEpoch:sequence; immutable
 *   outcome           transition log; key = intentKey:outcome:<transition>; immutable
 *   renewal           operator check-in; key = renewal:hlc; immutable; machine-signed
 *   graduation        pilot metrics snapshot; key = date
 *   last-tick         loop liveness marker; key = last-tick:<machineId>
 *
 * This module is PURE: schema, builders, transition rules and folds. It performs no I/O
 * and emits nothing. Emission and the §2.4 action protocol land in the follow-on PRs.
 */

import type { StoreFieldSchema, StoreValidateContext, ReplicatedOp } from './ReplicatedRecordEnvelope.js';
import type { HlcTimestamp } from './HybridLogicalClock.js';
import type { ReplicatedPeerStreamReader } from './ReplicatedPeerStreamReader.js';
import crypto from 'node:crypto';
import { compareHlc } from './TopicPinReplicatedStore.js';
import { decodeOwnerNeedsAskIdentity, decodeOwnerNeedsWithdrawal, ownerNeedsAskKey, type OwnerNeedsAskIdentity, type OwnerNeedsWithdrawal } from './OwnerNeedsWithdrawal.js';
import { canonicalHash } from './GraphWitnessTypes.js';
import { CHIEF_SESSION_WRITER, MEASURE_RECORD_EVENTS, PROJECT_SESSION_WRITER, validateMeasureEvent, type MeasureRecordEvent } from './ChiefOfStaffMeasuredItems.js';
import { AGENT_WAIT_EVENT, validateAgentWait, type AgentWait } from './ChiefOfStaffAgentWait.js';
import { resolveDevAgentGate } from './devAgentGate.js';

export { compareHlc };

/** The JournalKind string this store rides (dynamic half of the dual registry; the static
 *  half is CoherenceJournal.JOURNAL_KINDS, which lists 'chief-of-staff-record'). */
export const CHIEF_OF_STAFF_RECORD_KIND = 'chief-of-staff-record';
/** The stateSync config sub-key (`multiMachine.stateSync.chiefOfStaff`). */
export const CHIEF_OF_STAFF_STORE_KEY = 'chiefOfStaff';

/**
 * Whether this machine emits and receives `chief-of-staff-record` (spec §1.2: "the
 * `multiMachine.stateSync.chiefOfStaff` flag is forced on whenever `chiefOfStaff.enabled` is true").
 * It follows the feature switch alone: the Chief of Staff's state — check-ins, bindings, notes,
 * last-tick — is the agent's, never one machine's, so there is no machine-local mode to fall back to.
 * Echo Bugs topic 10000002562 (2026-11-11): the flag was never set, every record was refused
 * 'disabled', and the owner's check-in was saved on no machine at all.
 */
export function chiefOfStaffStoreEnabled(config: { developmentAgent?: boolean; chiefOfStaff?: { enabled?: boolean } } | undefined): boolean {
  return resolveDevAgentGate(config?.chiefOfStaff?.enabled, config);
}

const WITHDRAWAL_RECORD_PREFIX = 'owner-ask-withdrawal:';

export const COS_RECORD_TYPES = [
  'tree', 'binding', 'binding-lifecycle', 'check-event', 'project-inspection', 'intent', 'outcome', 'renewal', 'graduation', 'last-tick', 'note', 'owner-ask-withdrawal', 'chat-group',
] as const;
export type CosRecordType = typeof COS_RECORD_TYPES[number];

/** §2.5 closed verdict set (+ the two record-only states the loop writes). */
export const COS_VERDICTS = [
  'moving', 'moving-under-existing-owner', 'stalled', 'drifting', 'waiting-on-user', 'claims-done', 'done-verified', 'unknown',
] as const;
export type CosVerdict = typeof COS_VERDICTS[number];

/** §2.4 action protocol transitions (the `outcome` transition log). */
export const COS_TRANSITIONS = ['claimed', 'executing', 'started', 'superseded', 'rejected', 'lost', 'aborted'] as const;
export type CosTransition = typeof COS_TRANSITIONS[number];

/** Who may write a transition (§1.2): the ownership machine writes every transition except
 *  `lost`, which only the lease holder writes (and only after a `rejected`). */
export const COS_TRANSITION_WRITER: Readonly<Record<Exclude<CosTransition, 'claimed'>, 'ownership-machine' | 'holder'>> = Object.freeze({
  executing: 'ownership-machine',
  started: 'ownership-machine',
  superseded: 'ownership-machine',
  rejected: 'ownership-machine',
  aborted: 'ownership-machine',
  lost: 'holder',
});

/** Legal transitions, from → to (§1.2 table). `claimed` is the intent record itself.
 *  `lost` is reachable ONLY through `rejected` (the ownership machine's tombstone + ack). */
export const LEGAL_TRANSITIONS: Readonly<Record<CosTransition, ReadonlyArray<CosTransition>>> = Object.freeze({
  claimed: ['executing', 'superseded', 'rejected'],
  executing: ['started', 'rejected', 'aborted'],
  started: ['superseded', 'aborted'],
  superseded: ['aborted'],
  rejected: ['lost'],
  lost: [],
  aborted: [],
});

/** Rank used to pick "the furthest legal transition present" deterministically. Terminal
 *  states rank highest; `lost` outranks `rejected` because it can only follow one. */
const TRANSITION_RANK: Readonly<Record<CosTransition, number>> = Object.freeze({
  claimed: 0, executing: 1, started: 2, superseded: 3, rejected: 4, lost: 5, aborted: 6,
});

export function isLegalTransition(from: CosTransition, to: CosTransition): boolean {
  return LEGAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export const COS_LIFECYCLE_EVENTS = ['closed', 'reopened', 'unpark', 'owner-pause', 'owner-resume', 'owner-word-pause', 'owner-word-resume', 'owner-word-close', 'owner-word-reopen', 'owner-item-check', 'check-requested', 'owner-ask-completed', 'linked-progress',
  // Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §5, §7.2): Momentum's server writes them; an older
  // build stores and ignores them (forward-compatible reader).
  'chain-link', 'background-live', 'background-live-void',
  // cos-measured-done-items (docs/specs/cos-measured-done-items.md §2.2): the Chief's designations, the move notices,
  // reports, the owner's restore and remeasure requests. An older build stores and ignores them (forward-compatible
  // reader), so on such a machine the owner is asked as before (it fails toward visible).
  'agent-item-report', 'item-classification', 'measure-review', 'item-measured', 'move-notice', 'item-owner-decision', 'measure-requested',
  // "Waiting on us until" (ChiefOfStaffAgentWait): an older build stores and ignores it, so there the owner is asked as before.
  'agent-wait',
  // The end of a park this program made, by the project's own session or the Chief's. An older build stores and ignores it.
  'agent-unpark'] as const;
/** The reason an agent gives for ending a park is one line. */
export const UNPARK_REASON_MAX = 300;
/** s10 §7.2: which rule admitted an attempt (the fold's `allowedBy`, persisted on the claim as `admittedBy`). */
export const COS_ADMITTED_BY = ['none', 'chain', 'floor', 'backoff'] as const;
export type CosAdmittedBy = typeof COS_ADMITTED_BY[number];
/** s10 §7.2: a consumed Momentum wake whose turn made an ordered linked change. */
export interface ChainLinkRecord { attemptKey: string; changeKey: string; turnOpenedAt: string | null; turnEndAt: string }
export type CosLifecycleEvent = typeof COS_LIFECYCLE_EVENTS[number];
/** The owner's written word, and the act each one reads as (spec cos-owner-pause-record §3.2a). */
export const OWNER_WORD_EVENTS = { 'owner-word-pause': 'owner-pause', 'owner-word-resume': 'owner-resume', 'owner-word-close': 'closed', 'owner-word-reopen': 'reopened' } as const;
/** Where the rest of a merged project went: one short line. */
export const OWNER_WORD_NOTE_MAX = 200;
/**
 * The one writer of a `linked-progress` lifecycle event (docs/specs/project-momentum-s12-states.md §7): Project
 * Momentum's server, never a session, the Chief of Staff's judge or an owner tap.
 */
export const LINKED_PROGRESS_WRITER = 'project-momentum';
/** A linked change, as Momentum writes it into the Chief of Staff journal (§7): attributed once, by its change key. */
export interface LinkedProgressRecord { changeKey: string; firstObservedAt: string; attemptKey: string | null }
/**
 * The wait facet a check-event may carry (s12 §1). It is never the project's verdict: a check that records it says
 * `moving` and readers render the facet ("all steps waiting", "held: fix in progress", "waiting on you").
 */
export const COS_WAIT_FACETS = ['all-held', 'owner', 'fix-in-progress'] as const;
export type CosWaitFacet = typeof COS_WAIT_FACETS[number];
/** s12 §6 bounds on a check-event's progress evidence ids (the replicated journal's record size caps). */
export const PROGRESS_EVIDENCE_MAX_IDS = 256;
export const PROGRESS_EVIDENCE_MAX_ID_CHARS = 128;
/** The owner's pause on a project (docs/specs/cos-owner-pause-record.md). */
export interface OwnerPauseRecord { who: string; at: string; quote: string; messageRef: string }
/** The owner's own check on one judgment done item (docs/specs/work-door-project-rows.md §3.3). */
export interface OwnerItemCheckRecord { who: string; at: string; messageRef: string; itemId: string; checked: boolean; checkRef: string }

/**
 * What an owner item check is bound to (work-door-project-rows §3.3): the SHA-256 (hex) of the UTF-8 JSON array
 * `[goal, itemId, itemText]`. Changing the goal or the item voids the check.
 */
export function doneItemCheckRef(goal: string, itemId: string, itemText: string): string {
  // JSON array encoding: unambiguous for any text (a newline inside the goal or the text cannot shift a boundary).
  return crypto.createHash('sha256').update(JSON.stringify([goal, itemId, itemText]), 'utf8').digest('hex');
}
/** A done item id as the binding validator bounds one (1–64 characters). */
export const DONE_ITEM_ID_MAX = 64;
/** §3.5: Telegram's own message limit, so a whole owner message always fits. */
export const OWNER_PAUSE_QUOTE_MAX = 4096;
/** Server-produced fields (owner name, parsed marker); the merged reader's bound. */
export const OWNER_PAUSE_FIELD_MAX = 2000;
/** cos-measured-done-items §2.2: the project session's report writer. */
export const AGENT_ITEM_REPORT_WRITER = 'project-session';

export const COS_ACTIONS = ['restart-inject', 'restart-run', 'redirect', 'close', 'mirror-status'] as const;
export type CosAction = typeof COS_ACTIONS[number];

// ── identity surfaces ───────────────────────────────────────────────────────

/** `platform:id` — `conversationSortKey` from the mobile list, the one identity that spans
 *  every conversation kind today (§1.2). Clamped: no paths, no whitespace, bounded. */
const CONVERSATION_KEY_RE = /^(telegram|app|slack|imessage|whatsapp):[A-Za-z0-9_.:-]{1,128}$/;
const MACHINE_ID_RE = /^[\w-]{1,64}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidConversationKey(k: unknown): k is string {
  return typeof k === 'string' && CONVERSATION_KEY_RE.test(k);
}

export function hlcKey(h: HlcTimestamp): string {
  return `${h.physical}.${h.logical}.${h.node}`;
}

export function deriveIntentKey(conversationKey: string, leaseEpoch: number, sequence: number): string | null {
  if (!isValidConversationKey(conversationKey) || !Number.isInteger(leaseEpoch) || leaseEpoch < 0 || !Number.isInteger(sequence) || sequence < 0) return null;
  return `${conversationKey}:${leaseEpoch}:${sequence}`;
}

export function deriveOutcomeKey(intentKey: string, transition: CosTransition): string {
  return `${intentKey}:outcome:${transition}`;
}

// ── schema ──────────────────────────────────────────────────────────────────

const KNOWN_FIELDS = [
  'recordType', 'conversationKey', 'parentConversationKey', 'role', 'deletedAt',
  'goal', 'doneDefinition', 'checkCadenceHours', 'linked', 'initiativeId', 'confirmedBy', 'confirmedAt',
  'event', 'bindingHlc', 'by', 'at', 'who', 'quote', 'messageRef', 'askId', 'itemId', 'itemChecked', 'checkRef',
  'verdict', 'evidenceHash', 'evidenceIds', 'progressSeen', 'netDiffHighWater', 'machine', 'note',
  'action', 'leaseEpoch', 'sequence', 'claimedAt', 'holderSignature', 'intentKey', 'transition', 'writer', 'runId', 'injectId', 'reason',
  'renewedAt', 'renewedVia', 'principal', 'eventRef', 'machineSignature',
  'date', 'metrics', 'decision',
  'tickAt', 'withdrawal', 'completionAsk',
  // Project Momentum S12 (docs/specs/project-momentum-s12-states.md §1, §6, §7).
  'changeKey', 'firstObservedAt', 'attemptKey', 'waitFacet', 'progressEvidenceIds', 'progressEvidenceTruncated',
  // Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md §5, §7.2).
  'turnOpenedAt', 'turnEndAt', 'admittedBy',
  // Chat placements (ChatPlacements.ts): what the agent placed itself, and the owner's own moves. Records of the first
  // build may hold madeByAgent, lastMessage and goneInTelegram; nothing reads them any more.
  'importBatch', 'importKind', 'importBasis', 'madeByAgent', 'lastMessage', 'goneInTelegram', 'noPersonFound', 'undoneParents', 'ownerIntent', 'decidedAt', 'withdraws',
  // Chat groups (foldChatGroups).
  'groupTitle', 'groupChats', 'groupPlace', 'groupRemoved', 'groupRemovalWhy', 'groupRestored', 'inGroup',
] as const;

/** A lifecycle event name a later build may add: one or more lower-case words joined by '-'. */
const UNKNOWN_EVENT_RE = /^[a-z]+(-[a-z]+)*$/;
/** Every prefix a known record's recordKey begins with: the record types, the conversation-key platforms (tree, intent and
 *  outcome keys start with a conversation key), and the lifecycle/check/settle/owner-ask key namespaces. An unknown record
 *  type may not use any of these as its name (CMT-2419). */
const RESERVED_KEY_PREFIXES: ReadonlySet<string> = new Set([
  'tree', 'binding', 'binding-lifecycle', 'check-event', 'project-inspection', 'intent', 'outcome', 'renewal', 'graduation', 'last-tick', 'note', 'owner-ask-withdrawal', 'chat-group',
  'telegram', 'app', 'slack', 'imessage', 'whatsapp', 'lifecycle', 'lc', 'check', 'cos-settle', 'owner-ask-completion',
]);
const KEY_NAMESPACE_RE = /^([a-z]+(?:-[a-z]+)*):/;
/** True when a recordKey sits in a namespace that only an unknown record type may own (CMT-2419). */
function inUnknownNamespace(recordKey: string): boolean {
  const m = KEY_NAMESPACE_RE.exec(recordKey);
  return m !== null && !RESERVED_KEY_PREFIXES.has(m[1]);
}
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO_RE.test(v);
const isMachine = (v: unknown): v is string => typeof v === 'string' && MACHINE_ID_RE.test(v);
const isShortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
export const isHlc = (v: unknown): v is HlcTimestamp => {
  if (!v || typeof v !== 'object') return false;
  const h = v as Record<string, unknown>;
  return Number.isFinite(h.physical) && Number.isInteger(h.logical) && typeof h.node === 'string' && MACHINE_ID_RE.test(h.node);
};

interface DoneItem { id: string; kind: 'deterministic' | 'judgment'; text: string; certify?: 'owner-confirms' | 'agent-may-certify'; personal?: true }

function validateDoneDefinition(v: unknown): DoneItem[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > 64) return null;
  const out: DoneItem[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') return null;
    const it = raw as Record<string, unknown>;
    if (!isShortText(it.id, 64) || !isShortText(it.text, 2000)) return null;
    if (it.kind !== 'deterministic' && it.kind !== 'judgment') return null;
    const item: DoneItem = { id: it.id, kind: it.kind, text: it.text };
    if (it.kind === 'judgment') {
      if (it.certify !== undefined && it.certify !== 'owner-confirms' && it.certify !== 'agent-may-certify') return null;
      item.certify = (it.certify as DoneItem['certify']) ?? 'owner-confirms';
      // cos-measured-done-items §2.1: the owner's own mark that this item is a personal decision; it is never moved.
      // Only an owner-written binding carries it. An older build drops the field (and has no measured path at all).
      if (it.personal !== undefined && it.personal !== true) return null;
      if (it.personal === true) item.personal = true;
    }
    out.push(item);
  }
  return out;
}

function validateLinked(v: unknown): { repos: string[]; branches: string[]; domains: string[] } | null {
  if (!v || typeof v !== 'object') return null;
  const l = v as Record<string, unknown>;
  const list = (x: unknown, max: number, re: RegExp): string[] | null => {
    if (x === undefined) return [];
    if (!Array.isArray(x) || x.length > max) return null;
    const out: string[] = [];
    for (const s of x) { if (typeof s !== 'string' || !re.test(s)) return null; out.push(s); }
    return out;
  };
  const repos = list(l.repos, 16, /^[\w.-]{1,64}\/[\w.-]{1,100}$/);
  const branches = list(l.branches, 32, /^[^\s~^:?*[\\]{1,200}$/);
  const domains = list(l.domains, 16, /^[a-z0-9.-]{1,253}$/i);
  if (!repos || !branches || !domains) return null;
  return { repos, branches, domains };
}

/** Validate the nested binding details used by a read-only batch draft. */
export function validBindingDraftDetails(value: Record<string, unknown>): boolean {
  const allowed = ['conversationKey', 'goal', 'doneDefinition', 'checkCadenceHours', 'linked', 'initiativeId'];
  return Object.keys(value).every((key) => allowed.includes(key)) &&
    (value.initiativeId === undefined || isShortText(value.initiativeId, 128)) &&
    validateDoneDefinition(value.doneDefinition) !== null &&
    !Array.isArray(value.linked) && validateLinked(value.linked) !== null;
}

export const TREE_IMPORT_KINDS = ['project', 'helper', 'handoff', 'test', 'old'] as const;
export type TreeImportKind = (typeof TREE_IMPORT_KINDS)[number];
export const TREE_IMPORT_BASES = ['content', 'creation'] as const;
export type TreeImportBasis = (typeof TREE_IMPORT_BASES)[number];
export const TREE_IMPORT_BATCH_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
/** The most taken-back parents one tree record remembers. */
export const TREE_MEMORY_MAX = 16;

/** The optional placement fields of a tree record. A malformed one is left out; the record itself stays valid. */
export interface TreePlacementFields {
  /** Present only on a record the agent wrote itself. Without it the record is a decision and wins over any import. */
  importBatch?: string;
  importKind?: TreeImportKind;
  importBasis?: TreeImportBasis;
  /** No message of a person was found in the records read up to `checkedAt`. It says nothing about later ones. */
  noPersonFound?: TreeNoPersonFound;
  /** Parents a batch gave this chat and that were taken back (null: marked without a parent). */
  undoneParents?: Array<string | null>;
  /** The owner's own change this record holds, and when he made it (epoch ms): it may be written later than that. */
  ownerIntent?: string;
  decidedAt?: number;
  /** The owner put the chat into the group with this id. A build that does not know the field reads: in no place. */
  inGroup?: string;
  /** This record takes back the owner's change with that id and says nothing else about the chat. */
  withdraws?: string;
}
export interface TreeNoPersonFound { checkedAt: string; source: string }
/** Both parts or nothing: the exact time the records were read to, and one short word that names them. */
export function treeNoPersonFound(raw: unknown): TreeNoPersonFound | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { checkedAt, source, ...rest } = raw as Record<string, unknown>;
  return !Object.keys(rest).length && exactTime(checkedAt) && sourceWord(source) ? { checkedAt, source } : null;
}
const exactTime = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const sourceWord = (v: unknown): v is string => typeof v === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(v);
export function treePlacementFields(raw: Readonly<Record<string, unknown>>): TreePlacementFields {
  const out: TreePlacementFields = {};
  if (typeof raw.importBatch === 'string' && TREE_IMPORT_BATCH_RE.test(raw.importBatch)) {
    out.importBatch = raw.importBatch;
    if ((TREE_IMPORT_KINDS as readonly unknown[]).includes(raw.importKind)) out.importKind = raw.importKind as TreeImportKind;
    if ((TREE_IMPORT_BASES as readonly unknown[]).includes(raw.importBasis)) out.importBasis = raw.importBasis as TreeImportBasis;
    const none = treeNoPersonFound(raw.noPersonFound);
    if (none) out.noPersonFound = none;
  }
  if (Array.isArray(raw.undoneParents)) out.undoneParents = raw.undoneParents.filter((v) => v === null || isValidConversationKey(v)).slice(-TREE_MEMORY_MAX);
  if (typeof raw.ownerIntent === 'string' && SHA256_HEX_RE.test(raw.ownerIntent)) out.ownerIntent = raw.ownerIntent;
  if (typeof raw.decidedAt === 'number' && Number.isSafeInteger(raw.decidedAt) && raw.decidedAt > 0) out.decidedAt = raw.decidedAt;
  if (typeof raw.inGroup === 'string' && CHAT_GROUP_ID_RE.test(raw.inGroup)) out.inGroup = raw.inGroup;
  if (typeof raw.withdraws === 'string' && SHA256_HEX_RE.test(raw.withdraws)) out.withdraws = raw.withdraws;
  return out;
}

/**
 * A group: conversations that belong together and are no project. It names them in one of two forms: `chats`, a list; or
 * `place`, one chat, which then stands for itself and everything under it in the tree at the time of reading.
 * `owner`: the owner made it, named it or put a chat into it; the agent then leaves it alone.
 * `ownTitle`: its title is the owner's, so it stands with one chat or none. An agent's title may tell of a chat that is
 * hidden from the reader: with fewer than two chats to show, it stands only for one from whom none of its chats is hidden.
 */
export interface ChatGroup { id: string; title: string; chats: readonly string[] | null; place: string | null; owner?: true; ownTitle?: true }
export type ChatGroupInput = { title: string; chats: readonly string[] } | { title: string; place: string };
export const CHAT_GROUP_CHATS_MAX = 50;
const CHAT_GROUP_PREFIX = 'chat-group:';
const CHAT_GROUP_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A strict read of a group's own fields; null when they are not exactly one of the two forms. The owner's may be empty and have a longer title. */
export function parseChatGroup(title: unknown, chats: unknown, place: unknown, owner = false): ChatGroupInput | null {
  if (!isShortText(title, owner ? 200 : 120) || !title.trim()) return null;
  if (chats === undefined) return isValidConversationKey(place) ? { title: title.trim(), place: place as string } : null;
  if (place !== undefined || !Array.isArray(chats) || chats.length < (owner ? 0 : 2) || chats.length > CHAT_GROUP_CHATS_MAX) return null;
  return chats.every(isValidConversationKey) && new Set(chats).size === chats.length ? { title: title.trim(), chats: chats as string[] } : null;
}
function removalExplanation(raw: Readonly<Record<string, unknown>>): string | undefined {
  const why = typeof raw.groupRemovalWhy === 'string' ? raw.groupRemovalWhy.trim() : '';
  return raw.groupRemoved === true && why.length >= 8 ? why : undefined;
}
function chatGroupFields(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { ownerIntent, withdraws } = treePlacementFields(raw);
  if (withdraws) return { withdraws };
  if (raw.groupRemoved === true) {
    const why = removalExplanation(raw);
    return { groupRemoved: true, ...(ownerIntent ? { ownerIntent } : why ? { groupRemovalWhy: why } : {}) };
  }
  if (!ownerIntent && raw.groupRestored === true) return { groupRestored: true };
  const group = parseChatGroup(raw.groupTitle, raw.groupChats, raw.groupPlace, !!ownerIntent);
  return group ? { groupTitle: group.title, ...('chats' in group ? { groupChats: group.chats } : { groupPlace: group.place }), ...(ownerIntent ? { ownerIntent } : {}) } : {};
}

export const chiefOfStaffRecordStoreSchema: StoreFieldSchema = {
  knownFields: KNOWN_FIELDS as unknown as ReadonlyArray<string>,
  pathSensitiveFields: ['machine', 'by', 'writer', 'principal', 'role', 'renewedVia'],
  validate(raw: Readonly<Record<string, unknown>>, ctx: StoreValidateContext): Record<string, unknown> | null {
    // A separate namespace lets older readers retain the type without treating a finding as an actionable check.
    const inspection = raw.recordType === 'project-inspection';
    if (inspection !== (typeof raw.recordKey === 'string' && raw.recordKey.startsWith('project-inspection:'))) return null;
    if (inspection && raw.op !== 'put') return null;
    const withdrawalKey = typeof raw.recordKey === 'string' && raw.recordKey.startsWith(WITHDRAWAL_RECORD_PREFIX);
    if (withdrawalKey || raw.recordType === 'owner-ask-withdrawal') {
      if (!withdrawalKey || raw.recordType !== 'owner-ask-withdrawal' || raw.op !== 'put') return null;
      const withdrawal = decodeOwnerNeedsWithdrawal(raw.withdrawal);
      if (!withdrawal || raw.recordKey !== WITHDRAWAL_RECORD_PREFIX + withdrawal.key) return null;
      return { recordType: 'owner-ask-withdrawal', withdrawal };
    }
    const groupKey = typeof raw.recordKey === 'string' && raw.recordKey.startsWith(CHAT_GROUP_PREFIX);
    if (groupKey || raw.recordType === 'chat-group') {
      if (!groupKey || raw.recordType !== 'chat-group' || raw.op !== 'put' || !CHAT_GROUP_ID_RE.test((raw.recordKey as string).slice(CHAT_GROUP_PREFIX.length))) return null;
      // A form this build cannot read (a later one) is kept and shown nowhere: refusing it would stop the writer's whole stream.
      return { recordType: 'chat-group', ...chatGroupFields(raw) };
    }
    const completionKey = typeof raw.recordKey === 'string' && raw.recordKey.startsWith('owner-ask-completion:');
    if (completionKey && (raw.recordType !== 'binding-lifecycle' || raw.event !== 'owner-ask-completed' || raw.op !== 'put')) return null;
    // A namespace outside RESERVED_KEY_PREFIXES belongs to unknown record types only (CMT-2419). No builder writes a known
    // record or a delete there, so one is malformed. Rejecting it here (as any malformed record already is) means an unknown
    // put can never share a key with a known record, in the per-origin peer merge or in any fold reading the union directly.
    if (raw.op === 'delete' || (typeof raw.recordType === 'string' && (COS_RECORD_TYPES as ReadonlyArray<string>).includes(raw.recordType))) {
      if (typeof raw.recordKey === 'string' && inUnknownNamespace(raw.recordKey)) return null;
    }
    if (raw.op === 'delete') {
      // Only `tree` is ever tombstoned (unparent). Everything else is immutable.
      const deletedAt = isIso(raw.deletedAt) ? raw.deletedAt : undefined;
      for (const k of Object.keys(raw)) {
        if (k === 'op' || k === 'deletedAt' || k === 'recordType') continue;
        if ((KNOWN_FIELDS as ReadonlyArray<string>).includes(k)) ctx.countDroppedField();
      }
      return { recordType: 'tree', ...(deletedAt !== undefined ? { deletedAt } : {}), ...treePlacementFields(raw) };
    }
    const type = raw.recordType;
    if (typeof type !== 'string') return null;
    if (!(COS_RECORD_TYPES as ReadonlyArray<string>).includes(type)) {
      // Forward-compatible reader (CMT-2419): a record type this build does not know is stored and IGNORED,
      // never rejected. A rejected entry marks the writer's whole peer stream suspect and stops every later
      // batch at that entry, so one new record type would freeze all Chief of Staff replication from that
      // writer on every older machine (and on every machine after a rollback). Only the bounded type name is
      // kept; every fold selects records by exact recordType, so nothing reads an unknown one.
      // Its key must be namespaced by its own type, and the type must not be a prefix any known record's key uses,
      // so an unknown record can never share a recordKey with (and win over) a known one in latestPerKey or in the
      // per-origin winner the peer reader picks before any fold runs.
      if (type.length > 64 || !UNKNOWN_EVENT_RE.test(type) || RESERVED_KEY_PREFIXES.has(type)) return null;
      if (typeof raw.recordKey !== 'string' || !raw.recordKey.startsWith(`${type}:`)) return null;
      for (const k of Object.keys(raw)) {
        if (k === 'recordType' || k === 'op' || k === 'recordKey') continue;
        if ((KNOWN_FIELDS as ReadonlyArray<string>).includes(k)) ctx.countDroppedField();
      }
      return { recordType: type };
    }
    const ck = raw.conversationKey;
    switch (type as CosRecordType) {
      case 'tree': {
        if (!isValidConversationKey(ck)) return null;
        const parent = raw.parentConversationKey;
        if (parent !== null && parent !== undefined && !isValidConversationKey(parent)) return null;
        const role = raw.role;
        if (role !== undefined && role !== 'chief-of-staff' && role !== 'project' && role !== 'sub-topic') return null;
        return { recordType: type, conversationKey: ck, parentConversationKey: parent ?? null, ...(role !== undefined ? { role } : {}), ...treePlacementFields(raw) };
      }
      case 'binding': {
        if (!isValidConversationKey(ck)) return null;
        if (!isShortText(raw.goal, 4000)) return null;
        const done = validateDoneDefinition(raw.doneDefinition);
        if (!done) return null;
        if (!(typeof raw.checkCadenceHours === 'number' && Number.isFinite(raw.checkCadenceHours) && raw.checkCadenceHours >= 1)) return null;
        const linked = validateLinked(raw.linked);
        if (!linked) return null;
        if (raw.initiativeId !== undefined && !isShortText(raw.initiativeId, 200)) return null;
        if (raw.confirmedBy !== undefined && raw.confirmedBy !== 'owner') return null;
        if (raw.confirmedAt !== undefined && !isIso(raw.confirmedAt)) return null;
        return {
          recordType: type, conversationKey: ck, goal: raw.goal, doneDefinition: done, checkCadenceHours: raw.checkCadenceHours, linked,
          ...(raw.initiativeId !== undefined ? { initiativeId: raw.initiativeId } : {}),
          ...(raw.confirmedBy !== undefined ? { confirmedBy: raw.confirmedBy } : {}),
          ...(raw.confirmedAt !== undefined ? { confirmedAt: raw.confirmedAt } : {}),
        };
      }
      case 'binding-lifecycle': {
        if (!isValidConversationKey(ck)) return null;
        if (typeof raw.event !== 'string') return null;
        if (!isHlc(raw.bindingHlc)) return null;
        if (!isIso(raw.at)) return null;
        // Forward-compatible reader (spec cos-owner-pause-record, Multi-machine posture): an event this build does
        // not know is stored and IGNORED by every fold, never rejected. A rejected record stalls the whole
        // peer stream on an older machine, so rejecting would turn every later addition (and a rollback) into a freeze.
        if (!(COS_LIFECYCLE_EVENTS as ReadonlyArray<string>).includes(raw.event)) {
          if (raw.event.length > 200 || !UNKNOWN_EVENT_RE.test(raw.event) || !isShortText(raw.by, 200)) return null;
          return { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at };
        }
        if (raw.event === 'owner-ask-completed') {
          const ask = decodeOwnerNeedsAskIdentity(raw.completionAsk);
          const epoch = raw.leaseEpoch;
          if (raw.by !== 'owner-tap' || !ask || ask.project !== ck || ask.bindingVersion !== hlcKey(raw.bindingHlc)) return null;
          if (typeof epoch !== 'number' || !Number.isSafeInteger(epoch) || epoch < 1) return null;
          if (raw.op !== 'put' || raw.recordKey !== ownerNeedsCompletionRecordKey(ask)) return null;
          const check = chiefOfStaffRecordStoreSchema.validate({
            ...raw, recordKey: undefined, recordType: 'check-event', verdict: 'done-verified', progressSeen: false, note: 'owner-confirmed',
          }, ctx);
          if (!check) return null;
          return { ...check, recordType: type, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, completionAsk: ask, leaseEpoch: epoch };
        }
        if (raw.event === 'linked-progress') {
          // s12 §7: only Momentum's server writes a linked change. A copy without its change key (stored by an older
          // build, which keeps only the four base fields) is kept and ignored by every fold, never refused.
          if (raw.by !== LINKED_PROGRESS_WRITER) return null;
          const base = { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at };
          if (raw.changeKey === undefined) return base;
          if (typeof raw.changeKey !== 'string' || !SHA256_HEX_RE.test(raw.changeKey) || !isLinkedProgressTime(raw.firstObservedAt)) return null;
          if (raw.attemptKey !== undefined && raw.attemptKey !== null && !isShortText(raw.attemptKey, 300)) return null;
          return { ...base, changeKey: raw.changeKey, firstObservedAt: raw.firstObservedAt, attemptKey: raw.attemptKey ?? null };
        }
        if (raw.event === 'chain-link' || raw.event === 'background-live' || raw.event === 'background-live-void') {
          // s10 §5, §7.2: only Momentum's server writes them, each bound to the attempt it describes.
          if (raw.by !== LINKED_PROGRESS_WRITER || !isShortText(raw.attemptKey, 300)) return null;
          const base = { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at, attemptKey: raw.attemptKey };
          if (raw.event !== 'chain-link') return base;
          if (typeof raw.changeKey !== 'string' || !SHA256_HEX_RE.test(raw.changeKey) || !isIso(raw.turnEndAt) || !(raw.turnOpenedAt === null || raw.turnOpenedAt === undefined || isIso(raw.turnOpenedAt))) return null;
          return { ...base, changeKey: raw.changeKey, turnEndAt: raw.turnEndAt, turnOpenedAt: raw.turnOpenedAt ?? null };
        }
        if (raw.event === 'owner-pause' || raw.event === 'owner-resume') {
          // Only the owner's own tap pauses or resumes (spec cos-owner-pause-record §3.1): never the Chief of Staff.
          if (raw.by !== 'owner-tap') return null;
          if (!isShortText(raw.who, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.quote, OWNER_PAUSE_QUOTE_MAX) || !isShortText(raw.messageRef, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.askId, 64)) return null;
          return { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at, who: raw.who, quote: raw.quote, messageRef: raw.messageRef, askId: raw.askId };
        }
        if (Object.hasOwn(OWNER_WORD_EVENTS, raw.event)) {
          // The owner's own written words are the decision (spec cos-owner-pause-record §3.2a).
          if (raw.by !== 'owner-message' && raw.by !== 'owner-comment') return null;
          const base = { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at };
          // A copy that kept only the base fields (stored by an older build) still decides: the name alone says what.
          if (raw.askId === undefined && raw.quote === undefined) return base;
          if (!isShortText(raw.who, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.quote, OWNER_PAUSE_QUOTE_MAX) || !isShortText(raw.messageRef, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.askId, 64)) return null;
          if (raw.note !== undefined && !isShortText(raw.note, OWNER_WORD_NOTE_MAX)) return null;
          return { ...base, who: raw.who, quote: raw.quote, messageRef: raw.messageRef, askId: raw.askId, ...(raw.note !== undefined ? { note: raw.note } : {}) };
        }
        if (raw.event === 'owner-item-check') {
          // Only the owner's own tap checks a judged done item (work-door-project-rows §3.3): never the Chief of Staff.
          if (raw.by !== 'owner-tap' || typeof raw.itemChecked !== 'boolean' || typeof raw.checkRef !== 'string' || !SHA256_HEX_RE.test(raw.checkRef)) return null;
          if (!isShortText(raw.itemId, DONE_ITEM_ID_MAX) || !isShortText(raw.who, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.messageRef, OWNER_PAUSE_FIELD_MAX) || !isShortText(raw.askId, 64)) return null;
          return { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at, who: raw.who, messageRef: raw.messageRef, askId: raw.askId, itemId: raw.itemId, itemChecked: raw.itemChecked, checkRef: raw.checkRef };
        }
        if ((MEASURE_RECORD_EVENTS as ReadonlyArray<string>).includes(raw.event as string)) {
          // cos-measured-done-items §2.2: every field is checked here; the fold decides what counts (§2.3).
          const v = validateMeasureEvent(raw);
          return v ? { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, at: raw.at, ...v } : null;
        }
        if (raw.event === AGENT_WAIT_EVENT) {
          const base = { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at };
          // A copy that kept only the base fields (stored by an older build) is kept and ignored by the fold, never refused.
          if (raw.itemId === undefined && raw.checkRef === undefined && isShortText(raw.by, 64)) return base;
          const v = validateAgentWait(raw);
          return v ? { ...base, ...v } : null;
        }
        if (raw.event === 'agent-unpark') {
          if (raw.by !== PROJECT_SESSION_WRITER && raw.by !== CHIEF_SESSION_WRITER) return null;
          // A copy without its reason (stored by an older build) is kept and ends no park, never refused.
          return { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at, ...(isShortText(raw.reason, UNPARK_REASON_MAX) ? { reason: raw.reason } : {}) };
        }
        if (raw.by !== 'owner-tap' && raw.by !== 'chief-of-staff') return null;
        // `tapRef` ties a close to the owner's Yes on the project's card. An older build drops it, and an unfit one is
        // dropped here: the close still counts, only the card's "Reopen project" is then not offered.
        // `closeHlc` ties a reopening to the one close it undoes. An unfit one names no close at all (never every close).
        const closeHlc = raw.event === 'reopened' && raw.by === 'owner-tap' && raw.closeHlc !== undefined ? { closeHlc: isHlc(raw.closeHlc) ? raw.closeHlc : raw.bindingHlc } : {};
        const tapRef = raw.event === 'closed' && raw.by === 'owner-tap' && typeof raw.tapRef === 'string' && CARD_TAP_REF_RE.test(raw.tapRef) ? { tapRef: raw.tapRef } : {};
        return { recordType: type, conversationKey: ck, event: raw.event, bindingHlc: raw.bindingHlc, by: raw.by, at: raw.at, ...tapRef, ...closeHlc };
      }
      case 'project-inspection':
      case 'check-event': {
        if (!isValidConversationKey(ck)) return null;
        if (typeof raw.verdict !== 'string' || !(COS_VERDICTS as ReadonlyArray<string>).includes(raw.verdict)) return null;
        if (typeof raw.evidenceHash !== 'string' || !SHA256_HEX_RE.test(raw.evidenceHash)) return null;
        if (!Array.isArray(raw.evidenceIds) || raw.evidenceIds.length > 256 || !raw.evidenceIds.every((x) => isShortText(x, 128))) return null;
        if (typeof raw.progressSeen !== 'boolean') return null;
        if (raw.netDiffHighWater !== undefined && !(Number.isInteger(raw.netDiffHighWater) && (raw.netDiffHighWater as number) >= 0)) return null;
        if (!isMachine(raw.machine)) return null;
        if (!isIso(raw.at)) return null;
        if (raw.note !== undefined && !isShortText(raw.note, 500)) return null;
        let doneItems: Record<string, 'pass' | 'fail' | 'unknown'> | undefined;
        if (raw.doneItems !== undefined) {
          if (!raw.doneItems || typeof raw.doneItems !== 'object' || Array.isArray(raw.doneItems)) return null;
          const entries = Object.entries(raw.doneItems as Record<string, unknown>);
          if (entries.length > 64 || !entries.every(([k, v]) => isShortText(k, 64) && (v === 'pass' || v === 'fail' || v === 'unknown'))) return null;
          doneItems = Object.fromEntries(entries) as Record<string, 'pass' | 'fail' | 'unknown'>;
        }
        // s12 §1: the wait facet, from its closed list; s12 §6: progress evidence ids, bounded (an oversize set is
        // recorded truncated by the writer, never here).
        if (raw.waitFacet !== undefined && !(typeof raw.waitFacet === 'string' && (COS_WAIT_FACETS as ReadonlyArray<string>).includes(raw.waitFacet))) return null;
        if (raw.progressEvidenceIds !== undefined && !(Array.isArray(raw.progressEvidenceIds) && raw.progressEvidenceIds.length <= PROGRESS_EVIDENCE_MAX_IDS && raw.progressEvidenceIds.every((x) => isShortText(x, PROGRESS_EVIDENCE_MAX_ID_CHARS)))) return null;
        if (raw.progressEvidenceTruncated !== undefined && typeof raw.progressEvidenceTruncated !== 'boolean') return null;
        return {
          recordType: type, conversationKey: ck, verdict: raw.verdict, evidenceHash: raw.evidenceHash, evidenceIds: raw.evidenceIds,
          progressSeen: raw.progressSeen, machine: raw.machine, at: raw.at,
          ...(raw.netDiffHighWater !== undefined ? { netDiffHighWater: raw.netDiffHighWater } : {}),
          ...(raw.note !== undefined ? { note: raw.note } : {}),
          ...(doneItems !== undefined ? { doneItems } : {}),
          ...(raw.waitFacet !== undefined ? { waitFacet: raw.waitFacet } : {}),
          ...(raw.progressEvidenceIds !== undefined ? { progressEvidenceIds: raw.progressEvidenceIds } : {}),
          ...(raw.progressEvidenceTruncated !== undefined ? { progressEvidenceTruncated: raw.progressEvidenceTruncated } : {}),
        };
      }
      case 'intent': {
        if (!isValidConversationKey(ck)) return null;
        if (typeof raw.action !== 'string' || !(COS_ACTIONS as ReadonlyArray<string>).includes(raw.action)) return null;
        if (!(Number.isInteger(raw.leaseEpoch) && (raw.leaseEpoch as number) >= 0)) return null;
        if (!(Number.isInteger(raw.sequence) && (raw.sequence as number) >= 0)) return null;
        if (!isIso(raw.claimedAt)) return null;
        if (!isMachine(raw.machine)) return null;
        if (!isShortText(raw.holderSignature, 1024)) return null;
        // s10 §7.2 (internal P3): which rule admitted the attempt, one of four values. An older build strips it.
        if (raw.admittedBy !== undefined && !(typeof raw.admittedBy === 'string' && (COS_ADMITTED_BY as ReadonlyArray<string>).includes(raw.admittedBy))) return null;
        return { recordType: type, conversationKey: ck, action: raw.action, leaseEpoch: raw.leaseEpoch, sequence: raw.sequence, claimedAt: raw.claimedAt, machine: raw.machine, holderSignature: raw.holderSignature, ...(typeof raw.admittedBy === 'string' ? { admittedBy: raw.admittedBy } : {}) };
      }
      case 'outcome': {
        if (!isShortText(raw.intentKey, 300)) return null;
        if (typeof raw.transition !== 'string' || raw.transition === 'claimed' || !(COS_TRANSITIONS as ReadonlyArray<string>).includes(raw.transition)) return null;
        if (raw.writer !== 'ownership-machine' && raw.writer !== 'holder') return null;
        if (!isMachine(raw.machine)) return null;
        if (!isIso(raw.at)) return null;
        if (raw.bindingHlc !== undefined && (raw.transition !== 'executing' || !isHlc(raw.bindingHlc))) return null;
        if (raw.runId !== undefined && !isShortText(raw.runId, 200)) return null;
        if (raw.injectId !== undefined && !isShortText(raw.injectId, 200)) return null;
        if (raw.reason !== undefined && !isShortText(raw.reason, 200)) return null;
        return {
          recordType: type, intentKey: raw.intentKey, transition: raw.transition, writer: raw.writer, machine: raw.machine, at: raw.at,
          ...(raw.bindingHlc !== undefined ? { bindingHlc: raw.bindingHlc } : {}),
          ...(raw.runId !== undefined ? { runId: raw.runId } : {}),
          ...(raw.injectId !== undefined ? { injectId: raw.injectId } : {}),
          ...(raw.reason !== undefined ? { reason: raw.reason } : {}),
        };
      }
      case 'renewal': {
        if (!isIso(raw.renewedAt)) return null;
        if (raw.renewedVia !== 'telegram' && raw.renewedVia !== 'app' && raw.renewedVia !== 'console') return null;
        if (!isShortText(raw.principal, 200)) return null;
        if (raw.eventRef !== undefined && !isShortText(raw.eventRef, 300)) return null;
        if (!isMachine(raw.machine)) return null;
        if (!isShortText(raw.machineSignature, 1024)) return null;
        return { recordType: type, renewedAt: raw.renewedAt, renewedVia: raw.renewedVia, principal: raw.principal, machine: raw.machine, machineSignature: raw.machineSignature, ...(raw.eventRef !== undefined ? { eventRef: raw.eventRef } : {}) };
      }
      case 'graduation': {
        if (typeof raw.date !== 'string' || !DATE_RE.test(raw.date)) return null;
        if (!raw.metrics || typeof raw.metrics !== 'object' || Array.isArray(raw.metrics)) return null;
        if (raw.decision !== 'pass' && raw.decision !== 'incomplete' && raw.decision !== 'fail') return null;
        return { recordType: type, date: raw.date, metrics: raw.metrics, decision: raw.decision };
      }
      case 'last-tick': {
        if (!isMachine(raw.machine)) return null;
        if (!isIso(raw.tickAt)) return null;
        return { recordType: type, machine: raw.machine, tickAt: raw.tickAt };
      }
      case 'note': {
        // §3 / CMT-1416: a sent note or immediate message, so the cadence and the daily cap fold from records on every machine.
        if (!isMachine(raw.machine)) return null;
        if (!isIso(raw.at)) return null;
        if (raw.kind !== 'note' && raw.kind !== 'immediate' && raw.kind !== 'stall') return null;
        if (!Array.isArray(raw.itemKeys) || raw.itemKeys.length > 64 || !raw.itemKeys.every((x) => isShortText(x, 160))) return null;
        if (raw.delivered !== undefined && typeof raw.delivered !== 'boolean') return null;
        if (raw.textHash !== undefined && !(typeof raw.textHash === 'string' && SHA256_HEX_RE.test(raw.textHash))) return null;
        if (raw.receipt !== undefined && !(Number.isSafeInteger(raw.receipt) && (raw.receipt as number) > 0)) return null;
        return { recordType: type, machine: raw.machine, at: raw.at, kind: raw.kind, itemKeys: raw.itemKeys, ...(raw.delivered !== undefined ? { delivered: raw.delivered } : {}), ...(raw.textHash !== undefined ? { textHash: raw.textHash } : {}), ...(raw.receipt !== undefined ? { receipt: raw.receipt } : {}) };
      }
    }
    return null;
  },
};

export const CHIEF_OF_STAFF_KIND_REGISTRATION = {
  kind: CHIEF_OF_STAFF_RECORD_KIND,
  store: CHIEF_OF_STAFF_STORE_KEY,
  schema: chiefOfStaffRecordStoreSchema,
} as const;

export function chiefOfStaffContributingKinds(): string[] {
  return [CHIEF_OF_STAFF_RECORD_KIND];
}

// ── builders (BuildRecordData shape: (hlc, origin, observed?) => data | null) ─

type Build = (hlc: HlcTimestamp, origin: string, observed?: HlcTimestamp) => Record<string, unknown> | null;

function envelope(recordKey: string, hlc: HlcTimestamp, origin: string, observed: HlcTimestamp | undefined, op: ReplicatedOp, fields: Record<string, unknown>): Record<string, unknown> {
  return { ...fields, recordKey, hlc, op, origin, ...(observed !== undefined ? { observed } : {}) };
}

/** Build a separate record after the source writer has authorized and fenced the withdrawal. */
export function buildOwnerNeedsWithdrawal(record: OwnerNeedsWithdrawal): Build {
  const withdrawal = decodeOwnerNeedsWithdrawal(record);
  return (hlc, origin, observed) => withdrawal
    ? envelope(WITHDRAWAL_RECORD_PREFIX + withdrawal.key, hlc, origin, observed, 'put', {
      recordType: 'owner-ask-withdrawal', withdrawal,
    })
    : null;
}

export function buildTreePut(conversationKey: string, parentConversationKey: string | null, role?: 'chief-of-staff' | 'project' | 'sub-topic', placement: TreePlacementFields = {}): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(conversationKey, hlc, origin, observed, 'put', { recordType: 'tree', conversationKey, parentConversationKey, ...(role ? { role } : {}), ...placement });
  };
}

/** Null takes the group back. That is a record like any other: a delete in this namespace is refused by older builds. `ownerIntent`: the owner's own change this record holds. */
export function buildChatGroupPut(id: string, group: ChatGroupInput | null, ownerIntent?: string): Build {
  return (hlc, origin, observed) => CHAT_GROUP_ID_RE.test(id)
    ? envelope(CHAT_GROUP_PREFIX + id, hlc, origin, observed, 'put', { recordType: 'chat-group',
      ...(group ? chatGroupFields({ groupTitle: group.title, ...('chats' in group ? { groupChats: group.chats } : { groupPlace: group.place }), ...(ownerIntent ? { ownerIntent } : {}) }) : { groupRemoved: true, ...(ownerIntent ? { ownerIntent } : {}) }) })
    : null;
}
// These are agent writes. A restore over an owner's definition needs no copy of its title or members.
export function buildGroupChange(id: string, change: { groupRemovalWhy: string } | { groupRestored: true }): Build {
  return (hlc, origin, observed) => CHAT_GROUP_ID_RE.test(id)
    ? envelope(CHAT_GROUP_PREFIX + id, hlc, origin, observed, 'put', { recordType: 'chat-group',
      ...chatGroupFields('groupRemovalWhy' in change ? { groupRemoved: true, groupRemovalWhy: change.groupRemovalWhy } : { groupRestored: true }) })
    : null;
}
/** The owner's change of that group with this id counts as never made. */
export function buildChatGroupUndo(id: string, withdraws: string): Build {
  return (hlc, origin, observed) => CHAT_GROUP_ID_RE.test(id) ? envelope(CHAT_GROUP_PREFIX + id, hlc, origin, observed, 'put', { recordType: 'chat-group', withdraws }) : null;
}

export function buildTreeTombstone(conversationKey: string, deletedAt: string, placement: TreePlacementFields = {}): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(conversationKey, hlc, origin, observed, 'delete', { recordType: 'tree', deletedAt, ...placement });
  };
}

export interface BindingInput {
  conversationKey: string; goal: string; doneDefinition: DoneItem[]; checkCadenceHours: number;
  linked: { repos?: string[]; branches?: string[]; domains?: string[] }; initiativeId?: string; confirmedBy?: 'owner'; confirmedAt?: string;
}

export function buildBindingPut(b: BindingInput): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(b.conversationKey)) return null;
    return envelope(`binding:${b.conversationKey}`, hlc, origin, observed, 'put', { ...b, recordType: 'binding' });
  };
}

/** The id of an owner's tap on a work card. */
const CARD_TAP_REF_RE = /^wc:wc_[0-9a-f]{16}:t:[A-Za-z0-9_.:-]{1,198}$/;

export function buildLifecycleEvent(conversationKey: string, event: CosLifecycleEvent, bindingHlc: HlcTimestamp, by: 'owner-tap' | 'chief-of-staff', at: string, link: { tapRef?: string; closeHlc?: HlcTimestamp } = {}): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event, bindingHlc, by, at, ...link });
  };
}

/** An owner pause / resume (spec cos-owner-pause-record §3.1), written only from the owner's own tap. */
export function buildOwnerPauseEvent(conversationKey: string, event: 'owner-pause' | 'owner-resume', bindingHlc: HlcTimestamp, rec: OwnerPauseRecord, askId: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event, bindingHlc, by: 'owner-tap', at: rec.at, who: rec.who, quote: rec.quote, messageRef: rec.messageRef, askId });
  };
}

/** The owner's written word as the decision (spec cos-owner-pause-record §3.2a): own names, because an older build
 *  refuses a known event from a writer it does not know, and one refused record stalls that machine's whole stream. */
export function buildOwnerWordEvent(conversationKey: string, event: keyof typeof OWNER_WORD_EVENTS, bindingHlc: HlcTimestamp, by: 'owner-message' | 'owner-comment', rec: OwnerPauseRecord, askId: string, note?: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event, bindingHlc, by, at: rec.at, who: rec.who, quote: rec.quote, messageRef: rec.messageRef, askId, ...(note ? { note } : {}) });
  };
}

/**
 * How every reader sees a lifecycle record: the owner's word reads as the same act by the owner, so one set of rules
 * decides what a pause, a resume, a close or a reopening does. The stored record keeps its own name and writer.
 */
export function ownerDecisionView(d: Record<string, unknown>): Record<string, unknown> {
  const event = typeof d.event === 'string' && Object.hasOwn(OWNER_WORD_EVENTS, d.event) ? OWNER_WORD_EVENTS[d.event as keyof typeof OWNER_WORD_EVENTS] : null;
  if (!event || (d.by !== 'owner-message' && d.by !== 'owner-comment')) return d;
  return { ...d, event, by: 'owner-tap', who: d.who ?? 'owner', quote: d.quote ?? 'in your own words', messageRef: d.messageRef ?? d.by, askId: d.askId ?? `${d.event}:${String(d.at)}` };
}

/** When each list of each project was bound, older ones too where the records still hold them. */
function listsOf(entries: UnionEntry[]): Map<string, HlcTimestamp[]> {
  const out = new Map<string, HlcTimestamp[]>();
  for (const { data: d } of entries) {
    const hlc = d.recordType === 'binding' ? hlcOf(d) : null;
    if (hlc && typeof d.conversationKey === 'string') (out.get(d.conversationKey) ?? out.set(d.conversationKey, []).get(d.conversationKey)!).push(hlc);
  }
  return out;
}

/**
 * The lifecycle events of one project, in order, without a reopening that names a close it could not undo when it was
 * written: another close was in force on its list, or the project already had a newer list. It undoes nothing and resets
 * nothing. A reopening that names no close counts always, as before. `lists`: when each list of the project was bound, as
 * far as the records still hold it; a change of the list after a reopening takes nothing from it.
 */
function withoutMissedReopens<E extends { data: Record<string, unknown>; hlc: HlcTimestamp }>(events: E[], lists: HlcTimestamp[]): E[] {
  const listOf = (d: Record<string, unknown>): string => (isHlc(d.bindingHlc) ? hlcKey(d.bindingHlc) : '');
  const inForce = new Map<string, string>();
  return events.filter(({ data: d, hlc }) => {
    if (d.event === 'closed' || d.event === 'owner-ask-completed') inForce.set(listOf(d), hlcKey(hlc));
    else if (d.event === 'reopened' && d.by === 'owner-tap') {
      const listGone = lists.some((l) => isHlc(d.bindingHlc) && compareHlc(l, d.bindingHlc) > 0 && compareHlc(l, hlc) < 0);
      if (isHlc(d.closeHlc) && (listGone || inForce.get(listOf(d)) !== hlcKey(d.closeHlc))) return false;
      inForce.clear();
    }
    return true;
  });
}

/** When the owner last paused, resumed, closed or reopened a project, by tap, phone or word. '' when never. */
export function lastOwnerDecisionTime(entries: UnionEntry[], conversationKey: string): string {
  return lastOwnerDecision(entries, conversationKey).at;
}

function lastOwnerDecision(entries: UnionEntry[], conversationKey: string): { at: string; event: string } {
  let last = { at: '', event: '' };
  const events = entries.flatMap((e) => { const hlc = hlcOf(e.data); return e.data.recordType === 'binding-lifecycle' && e.data.conversationKey === conversationKey && hlc ? [{ data: ownerDecisionView(e.data), hlc }] : []; }).sort((a, b) => compareHlc(a.hlc, b.hlc));
  for (const { data: d } of withoutMissedReopens(events, listsOf(entries).get(conversationKey) ?? [])) {
    if (d.by === 'owner-tap' && ['owner-pause', 'owner-resume', 'closed', 'reopened'].includes(String(d.event)) && isIso(d.at) && d.at > last.at) last = { at: d.at, event: String(d.event) };
  }
  return last;
}

/** Whether the owner paused, resumed, closed or reopened a project after `atMs`: by when it was recorded, because a written word counts from when it was written. */
export function ownerDecidedAfter(entries: UnionEntry[], conversationKey: string, atMs: number): boolean {
  return lastOwnerDecisionTime(entries, conversationKey) !== lastOwnerDecisionTime(entries.filter((e) => (hlcOf(e.data)?.physical ?? 0) <= atMs), conversationKey);
}

/** When the owner resumed or reopened a project, if that is their newest decision about it; else ''. */
export function ownerGoOnTime(entries: UnionEntry[], conversationKey: string): string {
  const last = lastOwnerDecision(entries, conversationKey);
  return last.event === 'owner-resume' || last.event === 'reopened' ? last.at : '';
}

/** Whether this written word has decided already (one message or comment decides once, spec §3.2a). */
export function ownerWordRecorded(entries: UnionEntry[], askId: string): boolean {
  return entries.some((e) => e.data.recordType === 'binding-lifecycle' && e.data.askId === askId && Object.hasOwn(OWNER_WORD_EVENTS, String(e.data.event)));
}

/** The owner checks or unchecks one judgment done item (work-door-project-rows §3.3), written only from the owner's own tap. */
export function buildOwnerItemCheckEvent(conversationKey: string, bindingHlc: HlcTimestamp, rec: OwnerItemCheckRecord, askId: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event: 'owner-item-check', bindingHlc, by: 'owner-tap', at: rec.at, who: rec.who, messageRef: rec.messageRef, askId, itemId: rec.itemId, itemChecked: rec.checked, checkRef: rec.checkRef });
  };
}

/** One measured-item lifecycle event (cos-measured-done-items §2.2). The route stamps `by` from the caller's place
 *  binding or the owner's tap; the fields are validated again by the store validator on every read. */
export function buildMeasureEvent(conversationKey: string, event: MeasureRecordEvent | typeof AGENT_WAIT_EVENT | 'agent-unpark', bindingHlc: HlcTimestamp, fields: Record<string, unknown>): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event, bindingHlc, ...fields });
  };
}

/** "Ask for an update" that could not run at once (work-door-project-rows §3.2): the holder's next tick checks it. */
export function buildCheckRequestedEvent(conversationKey: string, bindingHlc: HlcTimestamp, by: 'owner-tap' | 'chief-of-staff', at: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey)) return null;
    return envelope(`lifecycle:${conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event: 'check-requested', bindingHlc, by, at });
  };
}

export interface CheckEventInput {
  conversationKey: string; verdict: CosVerdict; evidenceHash: string; evidenceIds: string[]; progressSeen: boolean; netDiffHighWater?: number; machine: string; at: string; note?: string;
  /** The deterministic done-item results at this check — the DURABLE baseline the next check's progress detection compares against (never an in-memory map). */
  doneItems?: Record<string, 'pass' | 'fail' | 'unknown'>;
  /** s12 §1: the Momentum wait facet applied before the judge call (the verdict is then `moving`). */
  waitFacet?: CosWaitFacet;
  /** s12 §6: the evidence ids this check saw as progress (bounded; see boundProgressEvidenceIds). */
  progressEvidenceIds?: string[];
  /** s12 §6: the ids were over a bound, so this check's drift label is couldn't-check. */
  progressEvidenceTruncated?: boolean;
}

/**
 * s12 §6: progress evidence ids within the journal's bounds. Over either bound (more than 256 ids, or an id over 128
 * characters) the event records `progressEvidenceTruncated: true`; the ids that fit are kept, never cut mid-id.
 */
export function boundProgressEvidenceIds(ids: ReadonlyArray<string>): { ids: string[]; truncated: boolean } {
  const fit = [...new Set(ids)].filter((x) => typeof x === 'string' && x.length > 0 && x.length <= PROGRESS_EVIDENCE_MAX_ID_CHARS);
  const truncated = fit.length !== new Set(ids).size || fit.length > PROGRESS_EVIDENCE_MAX_IDS;
  return { ids: fit.slice(0, PROGRESS_EVIDENCE_MAX_IDS), truncated };
}

/** Equal observations share a key; differing times survive so the fold can select the earliest. */
function isLinkedProgressTime(value: unknown): value is string {
  return isIso(value) && Number.isFinite(Date.parse(value as string));
}

export function linkedProgressRecordKey(conversationKey: string, bindingHlc: HlcTimestamp, changeKey: string, firstObservedAt: string, attemptKey: string | null = null): string {
  const attemptDigest = attemptKey ? crypto.createHash('sha256').update(attemptKey).digest('hex') : 'none';
  return `lifecycle:${conversationKey}:linked:${hlcKey(bindingHlc)}:${changeKey}:${Date.parse(firstObservedAt)}:${attemptDigest}`;
}

/** s12 §7: Momentum writes a linked change into the Chief of Staff journal, without running or rescheduling a check. */
export function buildLinkedProgressEvent(conversationKey: string, bindingHlc: HlcTimestamp, change: LinkedProgressRecord, at: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey) || !SHA256_HEX_RE.test(change.changeKey) || !isLinkedProgressTime(change.firstObservedAt) || !isIso(at)) return null;
    return envelope(linkedProgressRecordKey(conversationKey, bindingHlc, change.changeKey, change.firstObservedAt, change.attemptKey), hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event: 'linked-progress', bindingHlc, by: LINKED_PROGRESS_WRITER, at, changeKey: change.changeKey, firstObservedAt: change.firstObservedAt, attemptKey: change.attemptKey });
  };
}

/** s10 §7.2: the record key of a chain link, one per consumed attempt. */
export function chainLinkRecordKey(conversationKey: string, attemptKey: string): string { return `lifecycle:${conversationKey}:chain:${crypto.createHash('sha256').update(attemptKey).digest('hex').slice(0, 32)}`; }
/** s10 §5: the record key of a background-live (or its void) event for an attempt. */
export function backgroundLiveRecordKey(conversationKey: string, attemptKey: string, isVoid: boolean): string { return `lifecycle:${conversationKey}:${isVoid ? 'bg-void' : 'bg-live'}:${crypto.createHash('sha256').update(attemptKey).digest('hex').slice(0, 32)}`; }

/** s10 §7.2: Momentum writes a chain link into the Chief of Staff journal (durable before the turn-end trigger runs). */
export function buildChainLinkEvent(conversationKey: string, bindingHlc: HlcTimestamp, link: ChainLinkRecord, at: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey) || !SHA256_HEX_RE.test(link.changeKey) || !isIso(link.turnEndAt) || !isIso(at) || !isShortText(link.attemptKey, 300)) return null;
    return envelope(chainLinkRecordKey(conversationKey, link.attemptKey), hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event: 'chain-link', bindingHlc, by: LINKED_PROGRESS_WRITER, at, attemptKey: link.attemptKey, changeKey: link.changeKey, turnEndAt: link.turnEndAt, turnOpenedAt: link.turnOpenedAt });
  };
}

/** s10 §5: a woken turn ended with a background task live (`background-live`), or that exclusion is voided. */
export function buildBackgroundLiveEvent(conversationKey: string, bindingHlc: HlcTimestamp, attemptKey: string, isVoid: boolean, at: string): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(conversationKey) || !isIso(at) || !isShortText(attemptKey, 300)) return null;
    return envelope(backgroundLiveRecordKey(conversationKey, attemptKey, isVoid), hlc, origin, observed, 'put', { recordType: 'binding-lifecycle', conversationKey, event: isVoid ? 'background-live-void' : 'background-live', bindingHlc, by: LINKED_PROGRESS_WRITER, at, attemptKey });
  };
}

export function buildCheckEvent(c: CheckEventInput, inspectionOnly = false): Build {
  return (hlc, origin, observed) => {
    if (!isValidConversationKey(c.conversationKey)) return null;
    if (inspectionOnly) return envelope(`project-inspection:${c.conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { ...c, recordType: 'project-inspection' });
    return envelope(`check:${c.conversationKey}:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { ...c, recordType: 'check-event' });
  };
}

export function ownerNeedsCompletionRecordKey(ask: OwnerNeedsAskIdentity): string {
  return 'owner-ask-completion:' + ownerNeedsAskKey(ask);
}

/** One durable entry carries both verification and the binding transition. */
export function buildOwnerNeedsCompletion(
  ask: OwnerNeedsAskIdentity,
  bindingHlc: HlcTimestamp,
  leaseEpoch: number,
  check: Pick<CheckEventInput, 'evidenceHash' | 'evidenceIds' | 'netDiffHighWater' | 'machine' | 'at' | 'doneItems'>,
): Build {
  return (hlc, origin, observed) => envelope(ownerNeedsCompletionRecordKey(ask), hlc, origin, observed, 'put', {
    ...check,
    recordType: 'binding-lifecycle',
    conversationKey: ask.project,
    event: 'owner-ask-completed',
    by: 'owner-tap',
    bindingHlc,
    completionAsk: ask,
    leaseEpoch,
  });
}

export interface IntentInput { conversationKey: string; action: CosAction; leaseEpoch: number; sequence: number; claimedAt: string; machine: string; holderSignature: string; /** s10 §7.2: present only while the S10 gate is open. */ admittedBy?: CosAdmittedBy }

export function buildIntent(i: IntentInput): Build {
  return (hlc, origin, observed) => {
    const key = deriveIntentKey(i.conversationKey, i.leaseEpoch, i.sequence);
    if (!key) return null;
    return envelope(key, hlc, origin, observed, 'put', { ...i, recordType: 'intent' });
  };
}

export interface OutcomeInput { intentKey: string; transition: Exclude<CosTransition, 'claimed'>; writer: 'ownership-machine' | 'holder'; machine: string; at: string; runId?: string; injectId?: string; reason?: string; bindingHlc?: HlcTimestamp }

export function buildOutcome(o: OutcomeInput): Build {
  return (hlc, origin, observed) => {
    if (!isShortText(o.intentKey, 300) || o.transition === ('claimed' as string)) return null;
    return envelope(deriveOutcomeKey(o.intentKey, o.transition), hlc, origin, observed, 'put', { ...o, recordType: 'outcome' });
  };
}

export interface RenewalInput { renewedAt: string; renewedVia: 'telegram' | 'app' | 'console'; principal: string; eventRef?: string; machine: string; machineSignature: string }

export function buildRenewal(r: RenewalInput): Build {
  return (hlc, origin, observed) => envelope(`renewal:${hlcKey(hlc)}`, hlc, origin, observed, 'put', { ...r, recordType: 'renewal' });
}

export function buildGraduation(date: string, metrics: Record<string, unknown>, decision: 'pass' | 'incomplete' | 'fail'): Build {
  return (hlc, origin, observed) => DATE_RE.test(date) ? envelope(`graduation:${date}`, hlc, origin, observed, 'put', { recordType: 'graduation', date, metrics, decision }) : null;
}

/** One record per send; `nonce` makes two sends in the same millisecond two records (the caller passes the same key to the emitter). */
export function noteRecordKey(n: { machine: string; at: string; kind: 'note' | 'immediate' | 'stall'; nonce: string }): string { return `note:${n.kind}:${n.at}:${n.machine}:${n.nonce}`; }
export function buildNoteSent(n: { machine: string; at: string; kind: 'note' | 'immediate' | 'stall'; itemKeys: string[]; nonce: string; delivered?: boolean; textHash?: string; receipt?: number }): Build {
  const { nonce, ...rec } = n;
  return (hlc, origin, observed) => isMachine(n.machine) ? envelope(noteRecordKey({ ...n, nonce }), hlc, origin, observed, 'put', { ...rec, recordType: 'note' }) : null;
}

export interface NoteState { lastNoteAt: string | null; immediatesLast24h: number }
/** CMT-1416: the note cadence and the immediate cap, derived from `note` records (never process memory). */
export function foldNoteState(entries: UnionEntry[], now: Date): NoteState {
  let lastNoteAt: string | null = null; let immediates = 0;
  const dayAgo = now.getTime() - 24 * 3_600_000;
  for (const [, w] of latestPerKey(entries)) {
    if (w.data.recordType !== 'note' || !isIso(w.data.at)) continue;
    const at = w.data.at as string;
    if (w.data.kind === 'note') { if (!lastNoteAt || at > lastNoteAt) lastNoteAt = at; }
    else if (w.data.kind === 'immediate' && Date.parse(at) > dayAgo) immediates++;
  }
  return { lastNoteAt, immediatesLast24h: immediates };
}

/** How many daily notes known to be delivered carried this line since `since` (an absent `delivered` is a record from
 *  before that field, written only after a send succeeded). */
export function deliveredNoteCount(entries: UnionEntry[], itemKey: string, since: string): number {
  let n = 0;
  for (const [, w] of latestPerKey(entries)) {
    const d = w.data;
    if (d.recordType === 'note' && d.kind === 'note' && d.delivered !== false && isIso(d.at) && d.at >= since && Array.isArray(d.itemKeys) && d.itemKeys.includes(itemKey)) n++;
  }
  return n;
}

/** True when a note carrying this line was sent, or tried, at or after `since`. */
export function noteTriedSince(entries: UnionEntry[], itemKey: string, since: string): boolean {
  return entries.some(({ data: d }) => d.recordType === 'note' && isIso(d.at) && d.at >= since && Array.isArray(d.itemKeys) && d.itemKeys.includes(itemKey));
}

/** The newest note carrying this line, sent or tried: its nonce and its time. */
export function newestNoteWith(entries: UnionEntry[], itemKey: string): { nonce: string; at: string } | null {
  let newest: { nonce: string; at: string } | null = null;
  for (const { data: d } of entries) {
    if (d.recordType !== 'note' || !isIso(d.at) || !Array.isArray(d.itemKeys) || !d.itemKeys.includes(itemKey) || (newest && d.at <= newest.at)) continue;
    const key = String(d.recordKey); newest = { nonce: key.slice(key.lastIndexOf(':') + 1), at: d.at };
  }
  return newest;
}

export interface NoteAttempt { machine: string; at: string; kind: 'note'; itemKeys: string[]; nonce: string; delivered: boolean; textHash: string; receipt?: number }
/**
 * Daily notes that were held and arrived later, each with the Telegram message id that proves it. One message proves
 * one attempt: an id already on a record is spent, and a message goes to the latest open attempt with the same text
 * made at or before it. Only this machine's attempts, because the conversation history read here is this machine's.
 */
export function lateDeliveries(entries: UnionEntry[], machine: string, rows: Array<{ messageId: number; at: string; textHash: string }>): NoteAttempt[] {
  const open: NoteAttempt[] = []; const spent = new Set<number>();
  for (const [key, w] of latestPerKey(entries)) {
    const d = w.data;
    if (d.recordType !== 'note' || d.kind !== 'note') continue;
    if (typeof d.receipt === 'number') { spent.add(d.receipt); continue; }
    if (d.machine === machine && isIso(d.at) && typeof d.textHash === 'string') open.push({ machine, at: d.at, kind: 'note', itemKeys: d.itemKeys as string[], nonce: key.slice(key.lastIndexOf(':') + 1), delivered: d.delivered !== false, textHash: d.textHash });
  }
  const out: NoteAttempt[] = [];
  for (const r of [...rows].sort((a, b) => a.messageId - b.messageId)) {
    if (spent.has(r.messageId)) continue;
    const hit = open.filter((a) => a.textHash === r.textHash && Date.parse(a.at) <= Date.parse(r.at)).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
    if (!hit) continue;
    spent.add(r.messageId); open.splice(open.indexOf(hit), 1);
    out.push({ ...hit, delivered: true, receipt: r.messageId });
  }
  return out;
}

/** When the owner last acted on a project: confirmed its goal, or tapped anything but "Ask for an update". '' when never. */
export function lastOwnerActionAt(entries: UnionEntry[], conversationKey: string): string {
  let last = '';
  for (const e of entries) {
    if (e.data.conversationKey !== conversationKey) continue;
    const d = ownerDecisionView(e.data);
    const at = d.recordType === 'binding' ? d.confirmedAt : d.recordType === 'binding-lifecycle' && d.by === 'owner-tap' && d.event !== 'check-requested' ? d.at : null;
    if (isIso(at) && at > last) last = at;
  }
  return last;
}

/** When the project's current verdict began (`unknown` checks in between do not end it). '' when never checked. */
export function verdictSince(entries: UnionEntry[], conversationKey: string): string {
  const checks = entries.map((e) => e.data).filter((d) => d.recordType === 'check-event' && d.conversationKey === conversationKey && isIso(d.at) && d.verdict !== 'unknown')
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  let since = '';
  for (const c of checks) { if (c.verdict !== checks[0].verdict) break; since = c.at as string; }
  return since;
}

/** The evidence hash of a check that could not be made: nothing was read, so nothing was hashed. */
export const UNREAD_EVIDENCE_HASH = '0'.repeat(64);
/** A record of a check that could not be made. It is shown, and it is never "the last check". */
export const isUnreadCheck = (d: Record<string, unknown>): boolean => d.recordType === 'check-event' && d.evidenceHash === UNREAD_EVIDENCE_HASH;

/** Trailing `unknown` verdicts for one conversation (newest backwards), for the "can't see" line derived at note time. */
export function trailingUnknownChecks(entries: UnionEntry[], conversationKey: string): number {
  const checks: Array<{ at: string; verdict: string }> = [];
  for (const [, w] of latestPerKey(entries)) if (w.data.recordType === 'check-event' && !isUnreadCheck(w.data) && w.data.conversationKey === conversationKey && isIso(w.data.at)) checks.push({ at: w.data.at as string, verdict: String(w.data.verdict) });
  checks.sort((a, b) => b.at.localeCompare(a.at));
  let n = 0; for (const c of checks) { if (c.verdict === 'unknown') n++; else break; }
  return n;
}

export function buildLastTick(machine: string, tickAt: string): Build {
  return (hlc, origin, observed) => isMachine(machine) ? envelope(`last-tick:${machine}`, hlc, origin, observed, 'put', { recordType: 'last-tick', machine, tickAt }) : null;
}

// ── folds (pure; input = already-envelope-validated records from the union) ──

export interface UnionEntry { data: Record<string, unknown>; origin: string }

/** In these a later record can take an earlier one back, so the newest per machine is not enough. */
const HISTORY_TYPES = ['tree', 'chat-group'] as const;
/** What the streams hold beside this machine's own complete read: the newest record per machine and key, and every tree and group record. */
export function peerUnionEntries(streams: Pick<ReplicatedPeerStreamReader, 'loadAllOriginRecords' | 'loadPeerHistory'>): UnionEntry[] {
  const newest = [...streams.loadAllOriginRecords(CHIEF_OF_STAFF_STORE_KEY).values()].flat().filter((r) => !(HISTORY_TYPES as readonly unknown[]).includes(r.data.recordType));
  return [...newest, ...streams.loadPeerHistory(CHIEF_OF_STAFF_STORE_KEY, HISTORY_TYPES)]
    .map(({ data, envelope: { recordKey, hlc, op }, origin }) => ({ data: { ...data, recordKey, hlc, op, origin }, origin }));
}

function hlcOf(d: Record<string, unknown>): HlcTimestamp | null {
  return isHlc(d.hlc) ? (d.hlc as HlcTimestamp) : null;
}

/** Highest-HLC record per recordKey (put or delete) — the substrate's own merge rule. */
export function latestPerKey(entries: UnionEntry[]): Map<string, { data: Record<string, unknown>; origin: string; hlc: HlcTimestamp }> {
  const winner = new Map<string, { data: Record<string, unknown>; origin: string; hlc: HlcTimestamp }>();
  for (const e of entries) {
    const hlc = hlcOf(e.data);
    const key = typeof e.data.recordKey === 'string' ? e.data.recordKey : null;
    if (!hlc || key === null) continue;
    // A record type this build does not know is stored for forward compatibility and never takes part in a merge.
    if (e.data.op !== 'delete' && !(typeof e.data.recordType === 'string' && (COS_RECORD_TYPES as ReadonlyArray<string>).includes(e.data.recordType))) continue;
    // A known record sitting in a namespace an unknown type may own is never trusted either: an unknown put at that key
    // can displace it in the per-origin peer merge, so counting it would let that displacement silently drop data.
    if (inUnknownNamespace(key)) continue;
    const cur = winner.get(key);
    if (!cur || compareHlc(hlc, cur.hlc) > 0) winner.set(key, { data: e.data, origin: e.origin, hlc });
  }
  return winner;
}

/** Resolve the exact withdrawal from a complete authenticated journal union. */
export function findOwnerNeedsWithdrawal(entries: UnionEntry[], ask: OwnerNeedsAskIdentity): OwnerNeedsWithdrawal | null {
  const key = ownerNeedsAskKey(ask);
  const recordKey = WITHDRAWAL_RECORD_PREFIX + key;
  const matching = entries.filter(({ data }) => data.recordKey === recordKey);
  if (!matching.length) return null;
  const winner = latestPerKey(matching).get(recordKey)?.data;
  const withdrawal = decodeOwnerNeedsWithdrawal(winner?.withdrawal);
  if (winner?.recordType !== 'owner-ask-withdrawal' || winner.op !== 'put' || withdrawal?.key !== key) {
    throw new Error('invalid owner request withdrawal record');
  }
  return withdrawal;
}

export interface OwnerNeedsCompletionReceipt {
  recordKey: string;
  recordedAt: string;
  evidenceHash: string;
  leaseEpoch: number;
}

/** Recover an exact receipt from the authenticated journal. Conflicting records require reconciliation. */
export function findOwnerNeedsCompletion(entries: UnionEntry[], ask: OwnerNeedsAskIdentity): OwnerNeedsCompletionReceipt | null {
  const recordKey = ownerNeedsCompletionRecordKey(ask);
  let receipt: OwnerNeedsCompletionReceipt | null = null;
  let digest: string | null = null;
  for (const { data, origin } of entries) {
    if (data.recordKey !== recordKey) continue;
    const check = chiefOfStaffRecordStoreSchema.validate(data, {
      countDroppedField() {}, countJailReject() {},
    });
    if (!check || !isHlc(data.hlc) || typeof check.leaseEpoch !== 'number' ||
      typeof check.at !== 'string' || typeof check.evidenceHash !== 'string') {
      throw new Error('invalid owner request completion record');
    }

    const candidate = canonicalHash({ check, origin, hlc: data.hlc });
    if (digest !== null && digest !== candidate) throw new Error('conflicting owner request completion records');
    digest = candidate;
    receipt = { recordKey, recordedAt: check.at, evidenceHash: check.evidenceHash, leaseEpoch: check.leaseEpoch };
  }
  return receipt;
}

/** Used only by the journal's fenced reconciliation callback. */
export function confirmsOwnerNeedsDecision(
  intent: UnionEntry, verifiedLocal: readonly UnionEntry[], completePeers: readonly UnionEntry[] | null,
): boolean {
  if (!completePeers) return false;
  const context = { countDroppedField() {}, countJailReject() {} };
  const fingerprint = ({ data, origin }: UnionEntry) => {
    const fields = chiefOfStaffRecordStoreSchema.validate(data, context);
    return fields && isHlc(data.hlc) ? canonicalHash({ fields, origin, hlc: data.hlc }) : null;
  };
  const { data } = intent;
  const withdrawal = decodeOwnerNeedsWithdrawal(data.withdrawal);
  const ask = withdrawal?.ask ?? decodeOwnerNeedsAskIdentity(data.completionAsk);
  if (!ask || typeof data.recordKey !== 'string') return false;

  const withdrawalKey = WITHDRAWAL_RECORD_PREFIX + ownerNeedsAskKey(ask);
  const completionKey = ownerNeedsCompletionRecordKey(ask);
  const expectedKey = withdrawal ? withdrawalKey : completionKey;
  if (data.recordKey !== expectedKey) return false;
  const oppositeKey = withdrawal ? completionKey : withdrawalKey;
  const expected = fingerprint(intent);
  if (!expected || !verifiedLocal.some(entry => entry.data.recordKey === expectedKey && fingerprint(entry) === expected)) return false;

  return [...verifiedLocal, ...completePeers].every(entry => {
    const key = entry.data.recordKey;
    return key !== oppositeKey && (key !== expectedKey || fingerprint(entry) === expected);
  });
}

export interface TreeNode {
  conversationKey: string; parentConversationKey: string | null; role?: 'chief-of-staff' | 'project' | 'sub-topic';
  /** Set when the agent placed this chat itself (ChatPlacements.ts): the batch, and what kind of chat it is. */
  importBatch?: string; importKind?: TreeImportKind; noPersonFound?: TreeNoPersonFound;
}

/** The latest known state of one chat's place, taken-back ones included. `at` is when it was decided. */
export interface TreeWinner { data: Record<string, unknown>; origin: string; hlc: HlcTimestamp; decided: boolean; at: number }

/**
 * The winning tree write per conversation, tombstones included. A decision (every record without `importBatch`) wins
 * over anything the agent placed itself, whatever their times: an older offline choice that arrives later still counts.
 * Between two of the same tier the later one wins, an owner's change by the time he made it and not by its writing.
 * A change he took back counts as never made, so what stood before it stands again as it was.
 */
export function treeWinners(entries: readonly UnionEntry[]): Map<string, TreeWinner> {
  const tree = entries.flatMap((e) => {
    const hlc = e.data.recordType === 'tree' ? hlcOf(e.data) : null, key = e.data.recordKey;
    return hlc && isValidConversationKey(key) ? [{ e, hlc, key: key as string, fields: treePlacementFields(e.data) }] : [];
  });
  const withdrawn = new Set(tree.flatMap(({ key, fields }) => (fields.withdraws ? [`${key} ${fields.withdraws}`] : [])));
  const out = new Map<string, TreeWinner>();
  for (const { e, hlc, key, fields } of tree) {
    if (fields.withdraws || (fields.ownerIntent && withdrawn.has(`${key} ${fields.ownerIntent}`))) continue;
    const decided = fields.importBatch === undefined, at = fields.decidedAt ?? hlc.physical, cur = out.get(key);
    if (!cur || (decided !== cur.decided ? decided : at !== cur.at ? at > cur.at : compareHlc(hlc, cur.hlc) > 0)) out.set(key, { data: e.data, origin: e.origin, hlc, decided, at });
  }
  return out;
}

function treeNodeOf(data: Record<string, unknown>): TreeNode | null {
  const ck = data.conversationKey;
  if (data.op === 'delete' || typeof ck !== 'string') return null;
  const role = data.role, placed = treePlacementFields(data);
  return { conversationKey: ck, parentConversationKey: typeof data.parentConversationKey === 'string' ? data.parentConversationKey : null,
    ...(role === 'chief-of-staff' || role === 'project' || role === 'sub-topic' ? { role } : {}),
    ...(placed.importBatch ? { importBatch: placed.importBatch } : {}), ...(placed.importKind ? { importKind: placed.importKind } : {}),
    ...(placed.noPersonFound ? { noPersonFound: placed.noPersonFound } : {}) };
}

/** §1.1/§1.4: the parent link per conversation (treeWinners; a tombstone removes the node). */
export function foldTreeState(entries: UnionEntry[]): Map<string, TreeNode> {
  const out = new Map<string, TreeNode>();
  for (const w of treeWinners(entries).values()) { const node = treeNodeOf(w.data); if (node) out.set(node.conversationKey, node); }
  return out;
}

/**
 * The last record of each group by the owner, or by the agent. A change the owner took back counts as never made, and so
 * does a removal by an agent that had not seen the owner put a chat into the group, while the chat stands there.
 */
export function latestGroups(entries: readonly UnionEntry[], owner: boolean, winners = treeWinners(entries)): ReturnType<typeof latestPerKey> {
  const groups = entries.flatMap(({ data, origin }) => (data.recordType === 'chat-group' ? [{ data, origin, fields: treePlacementFields(data) }] : []));
  const withdrawn = new Set(groups.flatMap(({ data, fields }) => (fields.withdraws ? [`${data.recordKey} ${fields.withdraws}`] : [])));
  const candidates = groups.filter(({ data, fields }) => !fields.withdraws && !!fields.ownerIntent === owner && !withdrawn.has(`${data.recordKey} ${fields.ownerIntent}`));
  if (owner) return latestPerKey(candidates);

  const holds = new Map<string, HlcTimestamp>();
  for (const { data, hlc } of winners.values()) {
    const id = treePlacementFields(data).inGroup;
    if (!id || data.op === 'delete') continue;
    const key = CHAT_GROUP_PREFIX + id, prior = holds.get(key);
    if (!prior || compareHlc(hlc, prior) > 0) holds.set(key, hlc);
  }
  // Even a later owner undo supersedes the agent's explanation. Ignore a stale
  // removal before choosing the winner so the earlier agent title can stand.
  const decisions = latestPerKey(groups.filter(({ fields }) => fields.ownerIntent || fields.withdraws));
  return latestPerKey(candidates.filter(({ data }) => {
    if (data.groupRemoved !== true) return true;
    const key = String(data.recordKey), held = holds.get(key);
    if (!removalExplanation(data)) return !held;
    const hlc = hlcOf(data), decision = decisions.get(key);
    return !!hlc && (!held || compareHlc(hlc, held) > 0) && (!decision || compareHlc(hlc, decision.hlc) > 0);
  }));
}

/** Owner definitions win unless a subsequent explained agent removal still stands. */
export function chatGroupRecords(entries: readonly UnionEntry[], winners = treeWinners(entries)): Map<string, ChatGroupInput & { owner: boolean }> {
  const out = new Map<string, ChatGroupInput & { owner: boolean }>();
  const agent = latestGroups(entries, false, winners);
  for (const [key, { data }] of new Map([...agent, ...latestGroups(entries, true, winners)])) {
    const removed = agent.get(key)?.data;
    if (removed && removalExplanation(removed)) continue;
    const owner = !!treePlacementFields(data).ownerIntent, group = parseChatGroup(data.groupTitle, data.groupChats, data.groupPlace, owner);
    if (group) out.set(key.slice(CHAT_GROUP_PREFIX.length), { ...group, owner });
  }
  return out;
}

/** The groups that stand, by id. A chat whose place the owner decided is in the group they put it into, and in no other. */
export function foldChatGroups(entries: UnionEntry[]): ChatGroup[] {
  const winners = treeWinners(entries), put = new Map<string, string[]>(), out: ChatGroup[] = [];
  for (const [chat, { data }] of winners) {
    const { inGroup } = treePlacementFields(data);
    if (inGroup && data.op !== 'delete') put.set(inGroup, [...(put.get(inGroup) ?? []), chat]);
  }
  for (const [id, group] of chatGroupRecords(entries, winners)) {
    const own = put.get(id) ?? [];
    out.push({ id, title: group.title, chats: 'chats' in group ? [...group.chats.filter((chat) => !winners.get(chat)?.decided), ...own] : null, place: 'place' in group ? group.place : null,
      ...(group.owner || own.length ? { owner: true as const } : {}), ...(group.owner ? { ownTitle: true as const } : {}) });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The groups the owner removed, each as it would stand without that. */
export function groupsOwnerRemoved(entries: UnionEntry[]): ChatGroup[] {
  const gone = new Set([...latestGroups(entries, true)].flatMap(([key, { data }]) => (data.groupRemoved === true ? [key.slice(CHAT_GROUP_PREFIX.length)] : [])));
  return gone.size ? foldChatGroups(entries.filter(({ data }) => data.groupRemoved !== true)).filter(({ id }) => gone.has(id)) : [];
}

/** Where each chat stands, for the question which chats a group holds now. */
export interface ChatTree { parents: ReadonlyMap<string, string | null>; projects: ReadonlySet<string>; root: string | null }

/** The chat and the ones above it, nearest first. */
function upwards(chat: string, tree: ChatTree): Set<string> {
  const seen = new Set<string>();
  for (let at: string | null = chat; at !== null && !seen.has(at); at = tree.parents.get(at) ?? null) seen.add(at);
  return seen;
}
/** True for a project's own chat and every chat anywhere under one. */
export function inProject(chat: string, tree: ChatTree): boolean { return [...upwards(chat, tree)].some((at) => tree.projects.has(at)); }
/** The chats a group holds now. A chat of a project belongs to the project, so a place that is a project holds none. */
export function chatGroupMembers(group: ChatGroup, tree: ChatTree): string[] {
  const { place } = group;
  const named = place === null ? group.chats ?? [] : [...new Set([place, ...tree.parents.keys()])].filter((chat) => upwards(chat, tree).has(place));
  return named.filter((chat) => chat !== tree.root && !inProject(chat, tree));
}

/** One live `tree` record with the identity of the write that set it (its HLC and origin machine). */
export interface TreeRecord extends TreeNode { hlc: HlcTimestamp; origin: string }

/**
 * The live tree records with their winning write's identity (work-front-doors §3.1: the graph import names
 * the exact record it imported). Same merge rule as foldTreeState; a tombstone removes the record.
 */
export function foldTreeRecords(entries: UnionEntry[]): TreeRecord[] {
  const out: TreeRecord[] = [];
  for (const w of treeWinners(entries).values()) {
    const node = treeNodeOf(w.data);
    if (node) out.push({ ...node, hlc: { physical: w.hlc.physical, logical: w.hlc.logical, node: w.hlc.node }, origin: w.origin });
  }
  return out;
}

export interface BindingState {
  conversationKey: string;
  /** The winning binding record (null when none confirmed). */
  binding: Record<string, unknown> | null;
  bindingHlc: HlcTimestamp | null;
  confirmed: boolean;
  /** Derived from the newest VALID lifecycle event. */
  closed: boolean;
  /** While closed: when the closing was said or recorded, whichever is later (ms). */
  closedAtMs?: number;
  closing?: { hlc: HlcTimestamp; by: 'owner-tap' | 'chief-of-staff'; since: HlcTimestamp };
  /** The `at` of the owner's newest unpark. New work or an agent's end of a park ends it too (foldProjectCheckState). */
  lastUnparkAt: string | null;
  /** The `at` of the newest end of a park by an agent's session. It counts like progress: the weekly count stays. */
  agentUnparkAt?: string;
  /** The owner's pause (spec cos-owner-pause-record): the newest owner pause/resume tap wins; null when not paused. */
  pausedBy: OwnerPauseRecord | null;
  /** The owner's checks on judgment done items (work-door-project-rows §3.3): item id → when and who; only checks whose
   *  goal + item still match, made after the newest owner reopen. */
  ownerChecks: Record<string, { at: string; who: string }>;
  /** cos-measured-done-items: this project's measured-item lifecycle events (and owner reopens), sorted by record HLC,
   *  for `foldMeasuredProject` (the loop applies the clock). */
  measureEvents: Array<{ data: Record<string, unknown>; hlc: HlcTimestamp }>;
  /** The newest "waiting on us until" entry on the current binding and item text; absent when none, ended, or the owner acted. */
  agentWait?: AgentWait;
  /** The newest "Ask for an update" queued for this project (work-door-project-rows §3.2); null when none. */
  lastCheckRequestAt: string | null;
  /** That request's record HLC: compared with the last check-event's HLC, never two machines' wall clocks. */
  lastCheckRequestHlc: HlcTimestamp | null;
  /** The newest owner pause / resume decision's `at` (a Telegram ask older than it no longer applies). */
  lastOwnerDecisionAt: string | null;
}

/**
 * Open/closed per conversation (§1.2): newest lifecycle event wins, but a `closed` event is
 * valid only when its `bindingHlc` equals the winning binding's HLC (a closure verified
 * against an older checklist never overrides a concurrent owner edit), and `reopened` /
 * `unpark` are valid only when written by an owner tap. `agent-unpark` ends only a park, which this program made itself;
 * it is no owner decision and never touches `pausedBy`.
 */
export function foldBindingState(entries: UnionEntry[]): Map<string, BindingState> {
  const latest = latestPerKey(entries);
  const out = new Map<string, BindingState>();
  for (const [key, w] of latest) {
    if (w.data.recordType !== 'binding' || !key.startsWith('binding:')) continue;
    const ck = w.data.conversationKey as string;
    out.set(ck, { conversationKey: ck, binding: w.data, bindingHlc: w.hlc, confirmed: w.data.confirmedBy === 'owner', closed: false, lastUnparkAt: null, pausedBy: null, ownerChecks: {}, measureEvents: [], lastCheckRequestAt: null, lastCheckRequestHlc: null, lastOwnerDecisionAt: null });
  }
  // Lifecycle events are immutable (unique keys), so read them all, not just the latest per key.
  const byConv = new Map<string, Array<{ data: Record<string, unknown>; hlc: HlcTimestamp }>>();
  for (const e of entries) {
    if (e.data.recordType !== 'binding-lifecycle') continue;
    const hlc = hlcOf(e.data); const ck = e.data.conversationKey;
    if (!hlc || typeof ck !== 'string') continue;
    (byConv.get(ck) ?? byConv.set(ck, []).get(ck)!).push({ data: ownerDecisionView(e.data), hlc });
  }
  const lists = listsOf(entries);
  for (const [ck, all] of byConv) {
    const st = out.get(ck);
    if (!st || !st.bindingHlc) continue;
    const events = withoutMissedReopens(all.sort((a, b) => compareHlc(a.hlc, b.hlc)), lists.get(ck) ?? []);
    // Owner pause / resume (spec cos-owner-pause-record §3.1): the newest owner tap wins, by record HLC like every
    // lifecycle event here. Never written by the Chief of Staff; the validator already refuses that.
    // One ask decides once: a second event carrying an askId already seen (a crash between write and ask-delete,
    // or a redelivered callback) is ignored, so it can never re-pause over a later resume.
    const seenAsks = new Set<string>();
    for (const ev of events) {
      const d = ev.data;
      if ((d.event !== 'owner-pause' && d.event !== 'owner-resume') || d.by !== 'owner-tap') continue;
      if (typeof d.askId !== 'string' || seenAsks.has(d.askId)) continue;
      seenAsks.add(d.askId);
      if (isIso(d.at) && (!st.lastOwnerDecisionAt || (d.at as string) > st.lastOwnerDecisionAt)) st.lastOwnerDecisionAt = d.at as string;
      if (d.event === 'owner-resume') { st.pausedBy = null; continue; }
      if (isIso(d.at) && typeof d.who === 'string' && typeof d.quote === 'string' && typeof d.messageRef === 'string') st.pausedBy = { who: d.who, at: d.at, quote: d.quote, messageRef: d.messageRef };
    }
    // Owner item checks (work-door-project-rows §3.3): per item the newest event by record HLC wins; an event counts
    // only while the CURRENT goal and item text give its checkRef (changing either voids it); an askId decides once.
    const goal = String(st.binding?.goal ?? '');
    const items = Array.isArray(st.binding?.doneDefinition) ? st.binding!.doneDefinition as Array<Record<string, unknown>> : [];
    const idCount = new Map<string, number>();
    for (const it of items) if (it && typeof it.id === 'string') idCount.set(it.id, (idCount.get(it.id) ?? 0) + 1);
    const refs = new Map<string, string>();
    // An id used twice cannot be checked on its own (the fold could not tell the two items apart).
    for (const it of items) if (it && typeof it.id === 'string' && it.kind === 'judgment' && idCount.get(it.id) === 1) refs.set(it.id, doneItemCheckRef(goal, it.id, String(it.text ?? '')));
    // A reopen starts the judgments afresh: only checks newer than the newest owner reopen count.
    let reopenedHlc: HlcTimestamp | null = null;
    for (const ev of events) if (ev.data.event === 'reopened' && ev.data.by === 'owner-tap') reopenedHlc = ev.hlc;
    const seenItemAsks = new Set<string>();
    const newestItem = new Map<string, Record<string, unknown>>();
    for (const ev of events) {
      const d = ev.data;
      if (d.event === 'check-requested' && (d.by === 'owner-tap' || d.by === 'chief-of-staff') && isIso(d.at)) {
        if (!st.lastCheckRequestHlc || compareHlc(ev.hlc, st.lastCheckRequestHlc) > 0) { st.lastCheckRequestHlc = ev.hlc; st.lastCheckRequestAt = d.at as string; }
        continue;
      }
      if (d.event !== 'owner-item-check' || d.by !== 'owner-tap' || typeof d.itemId !== 'string' || typeof d.itemChecked !== 'boolean') continue;
      if (reopenedHlc && compareHlc(ev.hlc, reopenedHlc) < 0) continue;
      if (typeof d.askId !== 'string' || seenItemAsks.has(d.askId)) continue;
      seenItemAsks.add(d.askId);
      // Newest per item FIRST (whatever content it was made on), then it counts only if made on the current content:
      // an uncheck under other wording is never skipped, so a withdrawn check cannot come back after a revert.
      newestItem.set(d.itemId, d);
    }
    for (const [itemId, d] of newestItem) {
      if (!d.itemChecked || refs.get(itemId) !== d.checkRef || !isIso(d.at)) continue;
      st.ownerChecks[itemId] = { at: d.at as string, who: typeof d.who === 'string' ? d.who : 'owner' };
    }
    // "Waiting on us until": the newest entry wins. It counts only on this binding and item text, after the newest owner
    // reopen, never on an item the owner has checked, and any tap of the owner's on the item since ends it for good: a check
    // taken back must ask again, not revive the old entry.
    const wait = events.filter((ev) => ev.data.event === AGENT_WAIT_EVENT && typeof ev.data.itemId === 'string').pop();
    const tappedSince = !!wait && events.some((ev) => ev.data.event === 'owner-item-check' && ev.data.by === 'owner-tap' && ev.data.itemId === wait.data.itemId && compareHlc(ev.hlc, wait.hlc) > 0);
    if (wait && !tappedSince && typeof wait.data.until === 'string' && isHlc(wait.data.bindingHlc) && compareHlc(wait.data.bindingHlc as HlcTimestamp, st.bindingHlc) === 0
      && refs.get(wait.data.itemId as string) === wait.data.checkRef && !st.ownerChecks[wait.data.itemId as string] && !(reopenedHlc && compareHlc(wait.hlc, reopenedHlc) < 0)) {
      st.agentWait = { itemId: wait.data.itemId as string, until: wait.data.until, reason: String(wait.data.reason), at: String(wait.data.at) };
    }
    // cos-measured-done-items: hand the measured events (and owner reopens, for the generation) to the pure fold.
    for (const ev of events) {
      const e = ev.data.event;
      if ((MEASURE_RECORD_EVENTS as ReadonlyArray<string>).includes(e as string) || (e === 'reopened' && ev.data.by === 'owner-tap')) st.measureEvents.push(ev);
    }
    let since = st.bindingHlc;
    for (const ev of events) {
      const closesBinding = ev.data.event === 'closed' || ev.data.event === 'owner-ask-completed';
      const valid =
        (closesBinding && isHlc(ev.data.bindingHlc) && compareHlc(ev.data.bindingHlc as HlcTimestamp, st.bindingHlc) === 0) ||
        ((ev.data.event === 'reopened' || ev.data.event === 'unpark') && ev.data.by === 'owner-tap') ||
        (ev.data.event === 'agent-unpark' && typeof ev.data.reason === 'string');
      if (!valid) continue;
      if (closesBinding) {
        st.closed = true;
        st.closedAtMs = Math.max(ev.hlc.physical, Date.parse(String(ev.data.at)) || 0);
        delete st.closing;
        if (ev.data.event === 'closed' && (ev.data.by === 'owner-tap' || ev.data.by === 'chief-of-staff')) {
          st.closing = { hlc: ev.hlc, by: ev.data.by, since };
        }
      } else if (ev.data.event === 'reopened') {
        st.closed = false;
        delete st.closedAtMs;
        delete st.closing;
        if (compareHlc(ev.hlc, since) > 0) since = ev.hlc;
      }
      else if (ev.data.event === 'agent-unpark') { if (isIso(ev.data.at) && (ev.data.at as string) > (st.agentUnparkAt ?? '')) st.agentUnparkAt = ev.data.at as string; }
      else if (ev.data.event === 'unpark' && isIso(ev.data.at) && (!st.lastUnparkAt || (ev.data.at as string) > st.lastUnparkAt)) st.lastUnparkAt = ev.data.at as string;
    }
  }
  return out;
}

/**
 * Lifecycle events this build does not know, counted by name (spec cos-owner-pause-record, Multi-machine posture;
 * maintainer approval condition). The validator keeps them and every fold ignores them, so this count is what makes
 * an older machine skipping a newer machine's events visible instead of silent. Surfaced in the loop's status.
 */
export function unknownLifecycleEvents(entries: UnionEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of entries) {
    const d = e.data;
    if (d.recordType !== 'binding-lifecycle' || typeof d.event !== 'string') continue;
    if ((COS_LIFECYCLE_EVENTS as ReadonlyArray<string>).includes(d.event)) continue;
    out[d.event] = (out[d.event] ?? 0) + 1;
  }
  return out;
}

/** The owner pause/resume event already written for an ask, if any (tap idempotency, spec cos-owner-pause-record §3.2). */
export function ownerPauseEventForAsk(entries: UnionEntry[], askId: string): 'owner-pause' | 'owner-resume' | null {
  for (const e of entries) {
    const d = e.data;
    if (d.recordType === 'binding-lifecycle' && d.askId === askId && (d.event === 'owner-pause' || d.event === 'owner-resume')) return d.event;
  }
  return null;
}

export interface IntentState {
  intentKey: string;
  conversationKey: string;
  action: CosAction;
  leaseEpoch: number;
  sequence: number;
  intentHlc: HlcTimestamp;
  bindingHlc?: HlcTimestamp;
  /** The furthest LEGAL transition reached along a legal chain from `claimed`. */
  state: CosTransition;
  runId?: string;
  injectId?: string;
  /** True when no terminal/settling transition exists: the intent still BLOCKS other producers (§2.4). */
  open: boolean;
}

const SETTLED: ReadonlySet<CosTransition> = new Set<CosTransition>(['started', 'superseded', 'rejected', 'lost', 'aborted']);

/**
 * Per-intent derived state (§1.2): walk the recorded transitions in rank order and accept
 * each only if it is a legal move from the current state AND written by the role allowed to
 * write it (`lost` only by the holder, only after `rejected`; everything else only by the
 * ownership machine). Illegal or wrong-writer transitions are ignored, so write ORDER cannot
 * change the terminal state, and two machines' streams fold identically in any order.
 */
export function foldIntentState(entries: UnionEntry[]): Map<string, IntentState> {
  const latest = latestPerKey(entries);
  const intents = new Map<string, IntentState>();
  for (const [key, w] of latest) {
    if (w.data.recordType !== 'intent') continue;
    intents.set(key, {
      intentKey: key, conversationKey: w.data.conversationKey as string, action: w.data.action as CosAction,
      leaseEpoch: w.data.leaseEpoch as number, sequence: w.data.sequence as number, intentHlc: w.hlc, state: 'claimed', open: true,
    });
  }
  const outcomes = new Map<string, Array<Record<string, unknown>>>();
  for (const [, w] of latest) {
    if (w.data.recordType !== 'outcome') continue;
    const ik = w.data.intentKey as string;
    (outcomes.get(ik) ?? outcomes.set(ik, []).get(ik)!).push(w.data);
  }
  for (const [ik, st] of intents) {
    const list = (outcomes.get(ik) ?? []).slice().sort((a, b) => TRANSITION_RANK[a.transition as CosTransition] - TRANSITION_RANK[b.transition as CosTransition]);
    // Apply in rank order; a transition is accepted only when legal from the current state.
    // Because `lost` requires `rejected` first, and `rejected`/`superseded` require the right
    // predecessor, the rank walk reproduces the only legal chain the records support.
    let progressed = true;
    const pending = new Set(list);
    while (progressed) {
      progressed = false;
      for (const o of Array.from(pending)) {
        const to = o.transition as CosTransition;
        const writerOk = COS_TRANSITION_WRITER[to as Exclude<CosTransition, 'claimed'>] === o.writer;
        if (!writerOk) { pending.delete(o); continue; }
        if (isLegalTransition(st.state, to)) {
          st.state = to;
          if (to === 'executing' && isHlc(o.bindingHlc)) st.bindingHlc = o.bindingHlc;
          if (typeof o.runId === 'string') st.runId = o.runId;
          if (typeof o.injectId === 'string') st.injectId = o.injectId;
          pending.delete(o);
          progressed = true;
        }
      }
    }
    st.open = !SETTLED.has(st.state);
  }
  return intents;
}

export interface CheckStateConfig {
  /** For display and check cadence only. Action, card and notification folds never opt in. */
  includeInspections?: boolean;
  checkCadenceHours: number;
  maxRestartsWithoutProgress: number;
  breakerRestartsPerWeek: number;
  /** The loop leaves ineligible projects on normal check cadence even if they use Momentum. */
  stalledRetries?: boolean;
  momentumObservation?: { at: number; released?: boolean; state: 'stalled' | 'waiting' | 'other'; reason: string };
  /** Deterministic jitter seed (0..1) applied as ±10% to the cadence. */
  jitter?: number;
  /**
   * s12 §7, the repeat-wake floor: set only for a Momentum-enrolled project while `projectMomentum.enabled` is on
   * (null or absent: linked-progress entries are ignored and the pacing is exactly the Chief of Staff's own).
   * `floorHours` is already clamped to [minCadenceHours, 24]; `floorWakesPerWeek` to [0, 28].
   */
  momentum?: {
    floorHours: number; floorWakesPerWeek: number;
    /**
     * s10 §7.2, the progress-chained continuation: set only while the S10 gate is open (null or absent: no chain rule,
     * chain-link and background-live events are ignored, and the result is exactly S12's). `chainedWakesPerDay` is
     * already clamped to [0, 48]; 0 turns the chain off.
     */
    chain?: { chainedWakesPerDay: number } | null;
  } | null;
}

export interface ProjectCheckState {
  conversationKey: string;
  lastCheckAt: string | null;
  lastVerdict: CosVerdict | null;
  lastInspection?: boolean;
  lastEvidenceHash: string | null;
  lastProgressAt: string | null;
  netDiffHighWater: number;
  /** Restart/redirect attempts (started | lost) since the last progress. */
  restartsWithoutProgress: number;
  /** Attempts in the rolling 7-day window ending at `now`, regardless of progress. */
  restartsInWindow: number;
  /** Only for a stalled Momentum project. The third delivered intent identifies this run across ticks and holders. */
  stalledRetry?: { due: string; thirdIntent?: string; reason: string; latestWakeAt?: number };
  parked: boolean;
  breakerTripped: boolean;
  nextCheckAt: string | null;
  nextActionAllowedAt: string | null;
  /** Present only when checks newer than `lastCheckAt` could not read the evidence: the newest of them, and how many. */
  lastUnreadAt?: string;
  unreadInARow?: number;
  /** Done-item results recorded on the newest check (the durable progress baseline); null when the newest check carried none. */
  lastDoneItems: Record<string, 'pass' | 'fail' | 'unknown'> | null;
  /** The newest check-event's record HLC (null when none or unreadable). */
  lastCheckHlc: HlcTimestamp | null;
  /** s12 §1: the wait facet the newest check recorded, or null. */
  lastWaitFacet: CosWaitFacet | null;
  /** s12 §7: the newest linked change counted for this project (null when none, or the floor is off). */
  lastLinkedProgressAt: string | null;
  /** s12 §7: floor-shortened attempts in the rolling 7 days ending at `now`. */
  floorWakesInWindow: number;
  /** s12 §7: `nextActionAllowedAt` is the repeat-wake floor, not the full cadence backoff. */
  floorApplied: boolean;
  /** s10 §7.2: which rule admits the next attempt (`none` with no earlier attempt). Present only with the chain input. */
  allowedBy?: CosAdmittedBy;
  /** s10 §7.2: attempts admitted by the chain in the rolling 24 hours ending at `now` (chain input only). */
  chainedInDay?: number;
}

/** s10 §7.2: the chain links recorded for a project by consumed attempt key (earliest turnEndAt wins on a duplicate). */
export function foldChainLinks(entries: UnionEntry[], conversationKey: string, bindingHlc: HlcTimestamp | null): Map<string, ChainLinkRecord> {
  const out = new Map<string, ChainLinkRecord>();
  for (const { data } of entries) {
    if (data.recordType !== 'binding-lifecycle' || data.event !== 'chain-link' || data.conversationKey !== conversationKey || data.by !== LINKED_PROGRESS_WRITER) continue;
    if (typeof data.attemptKey !== 'string' || typeof data.changeKey !== 'string' || !SHA256_HEX_RE.test(data.changeKey) || !isIso(data.turnEndAt)) continue;
    if (bindingHlc && (!isHlc(data.bindingHlc) || compareHlc(data.bindingHlc, bindingHlc) !== 0)) continue;
    const cur = out.get(data.attemptKey);
    if (!cur || Date.parse(data.turnEndAt as string) < Date.parse(cur.turnEndAt)) out.set(data.attemptKey, { attemptKey: data.attemptKey, changeKey: data.changeKey, turnEndAt: data.turnEndAt as string, turnOpenedAt: isIso(data.turnOpenedAt) ? (data.turnOpenedAt as string) : null });
  }
  return out;
}

/** s10 §5: attempts provisionally excluded by a `background-live` event that no `background-live-void` undid. */
export function foldBackgroundLive(entries: UnionEntry[], conversationKey: string): Set<string> {
  const live = new Set<string>(); const voided = new Set<string>();
  for (const { data } of entries) {
    if (data.recordType !== 'binding-lifecycle' || data.conversationKey !== conversationKey || data.by !== LINKED_PROGRESS_WRITER || typeof data.attemptKey !== 'string') continue;
    if (data.event === 'background-live') live.add(data.attemptKey);
    if (data.event === 'background-live-void') voided.add(data.attemptKey);
  }
  for (const k of voided) live.delete(k);
  return live;
}

/** One observation per change. Conflicting attribution gives no pacing credit. */
export function foldLinkedProgress(entries: UnionEntry[], conversationKey: string, bindingHlc: HlcTimestamp | null): LinkedProgressRecord[] {
  const byKey = new Map<string, LinkedProgressRecord>();
  for (const { data } of entries) {
    if (data.recordType !== 'binding-lifecycle' || data.event !== 'linked-progress' || data.conversationKey !== conversationKey) continue;
    if (data.by !== LINKED_PROGRESS_WRITER || typeof data.changeKey !== 'string' || !SHA256_HEX_RE.test(data.changeKey) || !isLinkedProgressTime(data.firstObservedAt)) continue;
    if (bindingHlc && (!isHlc(data.bindingHlc) || compareHlc(data.bindingHlc, bindingHlc) !== 0)) continue;
    const firstObservedAt = new Date(Date.parse(data.firstObservedAt)).toISOString();
    const attemptKey = typeof data.attemptKey === 'string' ? data.attemptKey : null;
    const cur = byKey.get(data.changeKey);
    byKey.set(data.changeKey, {
      changeKey: data.changeKey,
      firstObservedAt: cur && cur.firstObservedAt < firstObservedAt ? cur.firstObservedAt : firstObservedAt,
      attemptKey: !cur || cur.attemptKey === attemptKey ? attemptKey : null,
    });
  }
  return [...byKey.values()].sort((a, b) => a.firstObservedAt.localeCompare(b.firstObservedAt) || a.changeKey.localeCompare(b.changeKey));
}

const ACTION_ATTEMPT_ACTIONS: ReadonlySet<CosAction> = new Set<CosAction>(['restart-inject', 'restart-run', 'redirect']);

function compareAttemptOrder(a: IntentState, b: IntentState): number {
  return a.leaseEpoch - b.leaseEpoch || a.sequence - b.sequence;
}

export interface LinkedProgressScope {
  key: string;
  attemptKey: string | null;
}

export function linkedProgressScope(entries: UnionEntry[], conversationKey: string, bindingKey: string, excludeIntentKey?: string): LinkedProgressScope {
  // A refusal starts no work. Filter after folding so a later lost outcome still changes the scope.
  const latest = [...foldIntentState(entries).values()]
    .filter((st) => st.conversationKey === conversationKey && st.intentKey !== excludeIntentKey && st.state !== 'rejected' && ACTION_ATTEMPT_ACTIONS.has(st.action))
    .sort(compareAttemptOrder).at(-1);
  const attemptKey = latest?.state === 'started' && latest.bindingHlc && hlcKey(latest.bindingHlc) === bindingKey ? latest.intentKey : null;
  const key = crypto.createHash('sha256').update(JSON.stringify([bindingKey, latest?.intentKey, latest?.state, attemptKey])).digest('hex');
  return { key, attemptKey };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The two whole-union folds `foldProjectCheckState` needs, for a caller that folds many projects from one union. */
export function projectCheckFolds(entries: UnionEntry[]): { intents: Map<string, IntentState>; claims: ReturnType<typeof latestPerKey> } {
  return { intents: foldIntentState(entries), claims: latestPerKey(entries) };
}

/**
 * §2.3/§2.7 derived check state for one conversation. A stalled Momentum project instead
 * counts delivered wakes and schedules checks at its retry deadlines. Elsewhere an "attempt" is an intent for a
 * restart or redirect whose derived state is `started` or `lost`. A progress check-event
 * resets `restartsWithoutProgress`; activity never does. A park (attempts without progress
 * ≥ max, or the breaker: attempts in a rolling 7 days > breakerRestartsPerWeek) ends with new work
 * (progress or a linked change) after the newest attempt, or with an unpark newer than the attempts. `nextActionAllowedAt` doubles with each attempt without progress
 * and is independent of `nextCheckAt`, so a dirty event can bring a CHECK forward but never
 * an ACTION.
 *
 * `shared` is `projectCheckFolds(entries)` for the SAME `entries`: a caller folding many projects from one union
 * passes it so the two whole-union folds run once, not once per project. It is only read here.
 */
export function foldProjectCheckState(entries: UnionEntry[], conversationKey: string, cfg: CheckStateConfig, now: Date, bindingState?: BindingState, shared?: ReturnType<typeof projectCheckFolds>): ProjectCheckState {
  const checks: Array<Record<string, unknown>> = [];
  const unread: string[] = [];
  for (const { data } of entries) {
    if (data.conversationKey !== conversationKey || !isIso(data.at)) continue;
    if (isUnreadCheck(data)) { unread.push(data.at as string); continue; }
    const requestCompletion = data.recordType === 'binding-lifecycle' && data.event === 'owner-ask-completed' &&
      bindingState?.bindingHlc && isHlc(data.bindingHlc) && compareHlc(data.bindingHlc, bindingState.bindingHlc) === 0;
    if (data.recordType === 'check-event' || requestCompletion || (cfg.includeInspections && data.recordType === 'project-inspection')) checks.push(data);
  }
  checks.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const intents = shared?.intents ?? foldIntentState(entries);
  const attempts: Array<IntentState & { at: string; admittedBy: CosAdmittedBy | null }> = [];
  const claims = shared?.claims ?? latestPerKey(entries);
  for (const st of intents.values()) {
    if (st.conversationKey !== conversationKey || !ACTION_ATTEMPT_ACTIONS.has(st.action)) continue;
    if (st.state === 'started' || st.state === 'lost') {
      const claim = claims.get(st.intentKey);
      const at = claim && isIso(claim.data.claimedAt) ? (claim.data.claimedAt as string) : new Date(st.intentHlc.physical).toISOString();
      const ab = claim && typeof claim.data.admittedBy === 'string' && (COS_ADMITTED_BY as ReadonlyArray<string>).includes(claim.data.admittedBy) ? (claim.data.admittedBy as CosAdmittedBy) : null;
      attempts.push({ ...st, at, admittedBy: ab });
    }
  }
  attempts.sort(cfg.momentum ? compareAttemptOrder : (a, b) => a.at.localeCompare(b.at));
  // s10: the chain input (only while the S10 gate is open). Without it, chain links and background-live events are ignored.
  const chainCfg = cfg.momentum?.chain ?? null;
  const chainLinks = chainCfg ? foldChainLinks(entries, conversationKey, bindingState?.bindingHlc ?? null) : new Map<string, ChainLinkRecord>();
  const bgLive = chainCfg ? foldBackgroundLive(entries, conversationKey) : new Set<string>();

  const last = checks.length ? checks[checks.length - 1] : null;
  const unreadSince = unread.filter((at) => !last || at > (last.at as string)).sort();
  let lastProgressAt: string | null = null;
  let highWater = 0;
  for (const c of checks) {
    if (c.progressSeen === true) lastProgressAt = c.at as string;
    if (typeof c.netDiffHighWater === 'number') highWater = Math.max(highWater, c.netDiffHighWater);
  }
  const linked = cfg.momentum ? foldLinkedProgress(entries, conversationKey, bindingState?.bindingHlc ?? null) : [];
  const creditedKeys = new Set(linked.flatMap((change) => change.attemptKey ? [change.attemptKey] : []));
  const followed = (i: number): boolean => {
    const attempt = attempts[i];
    const binding = bindingState?.bindingHlc;
    return attempt.state === 'started' && creditedKeys.has(attempt.intentKey) &&
      !!binding && !!attempt.bindingHlc && compareHlc(attempt.bindingHlc, binding) === 0;
  };
  const lastLinkedProgressAt = linked.at(-1)?.firstObservedAt ?? null;
  const attemptMs = attempts.map((a) => Date.parse(a.at));
  let lastCredited = -1;
  for (let i = 0; i < attempts.length; i++) if (followed(i)) lastCredited = i;
  const ownerUnparkAt = bindingState?.lastUnparkAt ?? null;
  const unparkAt = [ownerUnparkAt, bindingState?.agentUnparkAt].reduce<string | null>((a, b) => b && (!a || b > a) ? b : a, null);
  // A background task can excuse a failed attempt, but cannot undo a delivery.
  const afterProgress = attempts.filter((a, i) => i > lastCredited && (!lastProgressAt || a.at > lastProgressAt) && (!unparkAt || a.at > unparkAt));
  const sinceProgress = afterProgress.filter(a => !bgLive.has(a.intentKey));
  const nowMs = now.getTime();
  // A progress-followed attempt never counts toward the weekly breaker (s12 §7, amending parent §2.7).
  const inWindow = attempts.filter((a, i) => nowMs - Date.parse(a.at) <= WEEK_MS && (!ownerUnparkAt || a.at > ownerUnparkAt) && !followed(i) && !bgLive.has(a.intentKey));
  // Only an enrolled stalled project retries. A redirect belongs to a different action path.
  // A legacy receiver may acknowledge a dropped injection as started, with its reason after the exact intent key.
  const startedRecord = (a: IntentState) => claims.get(deriveOutcomeKey(a.intentKey, 'started'))?.data;
  const delivered = (a: IntentState) => {
    if (a.state !== 'started') return false;
    if (a.bindingHlc && bindingState?.bindingHlc && compareHlc(a.bindingHlc, bindingState.bindingHlc) !== 0) return false;
    // A registry recovery proves registration, not that the session received the brief.
    if (String(startedRecord(a)?.reason ?? '').startsWith('settled-from-registry')) return false;
    return !['duplicate-wake', 'episode-recently-woken', 'turn-running'].some(reason => a.injectId?.endsWith(':' + a.intentKey + ':' + reason));
  };
  const eligible = !!cfg.momentum && cfg.stalledRetries !== false;
  const observation = cfg.momentumObservation;
  const boundary = Math.max(...[lastProgressAt, unparkAt, lastCredited >= 0 ? attempts[lastCredited].at : null]
    .map(at => at ? Date.parse(at) : -Infinity));
  // Eligibility is about the run, not just the latest verdict. A later check can change
  // the verdict without establishing progress. Redirects do not advance the wake counter.
  const hadStall = checks.some(c => c.verdict === 'stalled' && Date.parse(c.at as string) >= boundary);
  const liveStall = observation?.state === 'stalled' && observation.at >= boundary;
  const active = observation ? liveStall : last?.verdict === 'stalled';
  const blocked = bindingState?.pausedBy || bindingState?.closed || last?.verdict === 'waiting-on-user' ||
    last?.waitFacet || observation?.state === 'waiting';
  const letters = eligible ? sinceProgress.filter(delivered) : [];
  const wakes = letters.filter(a => a.action !== 'redirect');
  const retrying = eligible && (liveStall || hadStall || (!!observation && wakes.length > 0)) &&
    (wakes.length > 0 || !sinceProgress.some(a => a.action === 'redirect'));
  const restartsWithoutProgress = retrying ? wakes.length : sinceProgress.length;
  // New work since the newest attempt ends the program's own park. The weekly count stays, so past that limit each sign allows one more attempt.
  const newWork = Math.max(...[lastProgressAt, lastLinkedProgressAt, unparkAt].map(at => at ? Date.parse(at) : -Infinity)) > Math.max(-Infinity, ...attemptMs);
  const breakerTripped = !retrying && !newWork && inWindow.length > cfg.breakerRestartsPerWeek;
  const parked = breakerTripped || (!retrying && !newWork && restartsWithoutProgress >= cfg.maxRestartsWithoutProgress);

  const cadenceMs = cfg.checkCadenceHours * 3_600_000;
  const jitter = cfg.jitter === undefined ? 0 : (Math.min(1, Math.max(0, cfg.jitter)) - 0.5) * 0.2; // ±10%
  let nextCheckAt = last ? new Date(Date.parse(last.at as string) + cadenceMs * (1 + jitter)).toISOString() : null;
  const lastAttempt = attempts.length ? attempts[attempts.length - 1] : null;
  let backoffMs = lastAttempt ? cadenceMs * (retrying ? 1 : Math.pow(2, Math.max(0, restartsWithoutProgress - 1))) : 0;
  // The floor (s12 §7): when the interval since the last attempt holds a linked change, the next attempt is allowed
  // floorHours after it. A floor-shortened attempt is one taken inside the full cadence after a progress-followed
  // attempt; past floorWakesPerWeek of those in 7 days the floor is off (the full cadence, never a park).
  let floorWakesInWindow = 0;
  for (let j = 1; j < attempts.length; j++) {
    if (nowMs - attemptMs[j] > WEEK_MS) continue;
    // s10 §7.2 (GPT r4-4): with the chain input, an attempt that records which rule admitted it counts by that record
    // (`floor` only); one recorded by an older build (no `admittedBy`) is counted by S12's rule.
    if (chainCfg && attempts[j].admittedBy !== null) { if (attempts[j].admittedBy === 'floor') floorWakesInWindow++; continue; }
    if (followed(j - 1) && attemptMs[j] - attemptMs[j - 1] < cadenceMs) floorWakesInWindow++;
  }
  let floorApplied = false;
  if (cfg.momentum && lastAttempt && followed(attempts.length - 1) && floorWakesInWindow < cfg.momentum.floorWakesPerWeek) {
    const floorMs = cfg.momentum.floorHours * 3_600_000;
    if (floorMs < backoffMs) { backoffMs = floorMs; floorApplied = true; }
  }
  let nextActionAllowedAt = lastAttempt ? new Date(Date.parse(lastAttempt.at) + backoffMs).toISOString() : null;
  // s10 §7.2: the progress-chained continuation. The last attempt was a Momentum wake consumed by a backed receipt whose
  // turn made an ordered linked change (a paired `chain-link`), and fewer than `chainedWakesPerDay` chained attempts were
  // taken in the rolling 24 hours ending now: the next attempt is allowed at that receipt's `turnEndAt`.
  let allowedBy: CosAdmittedBy | undefined;
  let chainedInDay: number | undefined;
  if (chainCfg) {
    chainedInDay = attempts.filter((a) => a.admittedBy === 'chain' && nowMs - Date.parse(a.at) <= 24 * 3_600_000 && nowMs >= Date.parse(a.at)).length;
    const binding = bindingState?.bindingHlc;
    const link = lastAttempt?.state === 'started' && binding && lastAttempt.bindingHlc &&
      compareHlc(lastAttempt.bindingHlc, binding) === 0 ? chainLinks.get(lastAttempt.intentKey) : undefined;
    if (lastAttempt && link && chainCfg.chainedWakesPerDay > 0 && chainedInDay < chainCfg.chainedWakesPerDay) {
      nextActionAllowedAt = link.turnEndAt;
      allowedBy = 'chain';
    } else allowedBy = !lastAttempt ? 'none' : floorApplied ? 'floor' : 'backoff';
  }

  // Schedule the check as well as opening the action gate. A failed delivery neither advances the
  // interval nor moves a delivered wake's deadline. A credited attempt retains its floor or chain.
  let stalledRetry: ProjectCheckState['stalledRetry'];
  if (retrying && !blocked && !floorApplied && allowedBy !== 'chain' && (!lastAttempt || !followed(attempts.length - 1))) {
    const deliveryTime = (a: (typeof attempts)[number]) => {
      const at = startedRecord(a)?.at;
      return Date.parse(isIso(at) ? at as string : a.at);
    };
    const lastWake = wakes.reduce((t, a) => Math.max(t, deliveryTime(a)), -Infinity);
    const latest = letters.reduce((t, a) => Math.max(t, deliveryTime(a)), lastWake);
    // Consecutive corrections back off independently. A wake starts the correction
    // sequence over. Corrections never increase the wake count or trigger a notice.
    const corrections = letters.filter(a => a.action === 'redirect' && deliveryTime(a) > lastWake).length;
    const delay = 30 * 60_000 * 2 ** Math.min(3, Math.max(0, wakes.length - 1, corrections));
    // A new episode does not reset the minimum distance. Keep the ordinary
    // retry sequence independent of background work and of refused attempts.
    let deadline = latest + delay;
    if (!observation?.released) {
      for (const a of afterProgress) {
        if (bgLive.has(a.intentKey) && a.action !== 'redirect' && delivered(a)) {
          deadline = Math.max(deadline, deliveryTime(a) + 30 * 60_000);
        }
      }
    }
    nextActionAllowedAt = Number.isFinite(deadline) ? new Date(deadline).toISOString() : null;
    // When a due check could not deliver, avoid scheduling every subsequent tick in the past.
    const checked = last ? Date.parse(last.at as string) : observation?.at ?? nowMs;
    const due = nextActionAllowedAt && (!last || Date.parse(nextActionAllowedAt) > checked)
      ? nextActionAllowedAt : new Date(checked + 30 * 60_000).toISOString();
    const reason = observation?.reason || String(last?.note || 'The last check found no verified change in the work.');
    stalledRetry = { due, reason, ...(Number.isFinite(lastWake) ? { latestWakeAt: lastWake } : {}), ...(active && wakes[2] ? { thirdIntent: wakes[2].intentKey } : {}) };
    if (!nextCheckAt || due < nextCheckAt) nextCheckAt = due;
  }
  return {
    ...(stalledRetry ? { stalledRetry } : {}),
    conversationKey,
    lastCheckAt: last ? (last.at as string) : null,
    // A possible question found by an inspection is not a request for the owner.
    lastVerdict: last?.recordType === 'project-inspection' && last.verdict === 'waiting-on-user' ? 'unknown' : last ? (last.verdict as CosVerdict) : null,
    ...(last?.recordType === 'project-inspection' ? { lastInspection: true } : {}),
    lastEvidenceHash: last ? (last.evidenceHash as string) : null,
    lastProgressAt,
    netDiffHighWater: highWater,
    restartsWithoutProgress,
    restartsInWindow: inWindow.length,
    parked,
    breakerTripped,
    nextCheckAt,
    nextActionAllowedAt,
    lastDoneItems: last && last.doneItems && typeof last.doneItems === 'object' ? (last.doneItems as Record<string, 'pass' | 'fail' | 'unknown'>) : null,
    lastCheckHlc: last ? hlcOf(last) : null,
    lastWaitFacet: last && typeof last.waitFacet === 'string' && (COS_WAIT_FACETS as ReadonlyArray<string>).includes(last.waitFacet) ? (last.waitFacet as CosWaitFacet) : null,
    lastLinkedProgressAt,
    floorWakesInWindow,
    floorApplied,
    ...(unreadSince.length ? { lastUnreadAt: unreadSince.at(-1)!, unreadInARow: unreadSince.length } : {}),
    ...(allowedBy !== undefined ? { allowedBy } : {}),
    ...(chainedInDay !== undefined ? { chainedInDay } : {}),
  };
}

export interface LeaseState {
  /** Latest signature-valid renewal, or null. */
  renewedAt: string | null;
  expiresAt: string | null;
  live: boolean;
  /** Renewals ignored because their time was implausible, or because their signature did not
   *  verify. Only renewals newer than the accepted one are signature-checked (older ones cannot
   *  change the answer), so an invalid renewal older than the accepted one is not counted. */
  ignored: number;
}

/**
 * §1.2/§4 derived operator lease: `expiresAt = max(renewedAt of signature-valid renewals)
 * + operatorLeaseHours`. No stored expiry is ever trusted; no renewals, an unverifiable
 * signature, or a `renewedAt` further in the future than `clockToleranceMs` resolves to
 * EXPIRED (paused), never live.
 */
export function deriveLeaseExpiry(
  entries: UnionEntry[],
  verifySignature: (renewal: Record<string, unknown>) => boolean,
  operatorLeaseHours: number,
  now: Date,
  clockToleranceMs = 2 * 60 * 60 * 1000,
): LeaseState {
  // The answer is the NEWEST signature-valid renewal, so check candidates newest first and
  // stop at the first that verifies. Verifying every renewal ever recorded was O(history) in
  // synchronous key reads and Ed25519 checks on every status call (GET /capabilities runs it
  // at each session start), and it held the Studio's event loop for about a second
  // (2026-11-29 freeze capture). The result is identical: an older renewal can never
  // outrank a newer valid one.
  let ignored = 0;
  const nowMs = now.getTime();
  const candidates: Array<{ t: number; at: string; d: Record<string, unknown> }> = [];
  for (const e of entries) {
    const d = e.data;
    if (d.recordType !== 'renewal' || !isIso(d.renewedAt)) continue;
    const t = Date.parse(d.renewedAt as string);
    if (t - nowMs > clockToleranceMs) { ignored++; continue; }
    candidates.push({ t, at: d.renewedAt as string, d });
  }
  candidates.sort((a, b) => b.t - a.t);
  let best: string | null = null;
  for (const c of candidates) {
    let ok = false;
    try { ok = verifySignature(c.d) === true; } catch { ok = false; }
    if (ok) { best = c.at; break; }
    ignored++;
  }
  if (best === null) return { renewedAt: null, expiresAt: null, live: false, ignored };
  const expiresAt = new Date(Date.parse(best) + operatorLeaseHours * 3_600_000).toISOString();
  return { renewedAt: best, expiresAt, live: Date.parse(expiresAt) > nowMs, ignored };
}

/**
 * A short-lived cache for the renewal verifier's peer-key lookup. The production lookup
 * (`getSigningPublicKeyPem`) reads a key file synchronously on every call; the lease is
 * derived on every Chief of Staff status read. Keys change only on an identity rotation,
 * so a cache of a few seconds removes the repeated reads without holding a rotated key
 * for long: after `ttlMs` the next lookup reads the file again. A missing key (null) is
 * cached for the same time, so a machine with no registered key costs one read per window.
 */
export function cachedKeyLookup(
  lookup: (machineId: string) => string | null | undefined,
  ttlMs = 30_000,
  nowMs: () => number = () => Date.now(),
): (machineId: string) => string | null {
  const cache = new Map<string, { pem: string | null; at: number }>();
  return (machineId: string) => {
    const hit = cache.get(machineId);
    const t = nowMs();
    if (hit && t - hit.at < ttlMs) return hit.pem;
    const pem = lookup(machineId) ?? null;
    cache.set(machineId, { pem, at: t });
    return pem;
  };
}

/** Per-machine last-tick markers (the §2.9 liveness input; classification happens on the
 *  poller's LOCAL monotonic receipt time, never on these wall-clock values). */
export function foldLastTicks(entries: UnionEntry[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const [, w] of latestPerKey(entries)) {
    if (w.data.recordType === 'last-tick' && isMachine(w.data.machine) && isIso(w.data.tickAt)) out.set(w.data.machine as string, w.data.tickAt as string);
  }
  return out;
}
