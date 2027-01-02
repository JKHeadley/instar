/**
 * User Intent Alignment — shared types (docs/specs/user-intent-alignment.md).
 *
 * The ledger is a fold over typed records. Receipts and reply receipts are written by the machine that
 * accepted the row; state, merge, episode and pass records by the lease holder. Words never appear in a
 * record in the clear: every quote is sealed under its source's key (SealedQuotes.ts).
 */

/** Ask kinds the intake judge may return (§3). */
export const ASK_KINDS = [
  'new-request', 'more-of', 'check-in', 'challenges-done', 'confirmed-done', 'withdrawal',
  'standing-rule', 'answer-or-approval', 'conversation',
] as const;
export type AskKind = typeof ASK_KINDS[number];

/** Kinds that must name an existing request id from the requester's candidate set. */
export const TARGETED_KINDS: ReadonlySet<AskKind> = new Set(['more-of', 'check-in', 'challenges-done', 'confirmed-done', 'withdrawal']);

/** Request states (§2, §6). */
export const REQUEST_STATES = ['open', 'in-progress', 'landed-not-live', 'stalled', 'done', 'withdrawn', 'standing-rule', 'over', 'unknown'] as const;
export type RequestState = typeof REQUEST_STATES[number];

export type Provider = 'telegram' | 'slack' | 'app';
export type RequesterRole = 'owner' | 'member';

/** An AES-256-GCM sealed blob (base64url parts). */
export interface SealedBlob { iv: string; ct: string; tag: string }

/** The four parts that name one message anywhere (§2 "source key"). */
export interface SourceKeyParts { provider: Provider; account: string; conversation: string; nativeId: string }

/** One judged ask inside a receipt. Words (quotes, priority words, stated timing, reason) are sealed. */
export interface ReceiptAsk {
  kind: AskKind;
  /** The request this ask creates (new-request, standing-rule) — a permanent id derived from the source. */
  requestId?: string;
  /** The request this ask refers to (more-of, check-in, challenges-done, confirmed-done, withdrawal, answer-or-approval); on a new request, the closed one it extends. */
  targetId?: string;
  projectTag?: string | null;
  /** Resolved due time from the stated timing, in the requester's timezone; null when none was stated. */
  dueAt?: string | null;
  /** Sealed { quotes, priorityWords, timing, reason }; for a go-ahead `proposed`, our own words it says yes to; for a message with an attachment `understood`, our own words on what it shows, or `unread`. */
  sealed?: SealedBlob;
  /** Count of priority words (an unsealed ranking fact; the words themselves stay sealed). */
  priorityWeight?: number;
}

export type ReceiptStatus = 'pending' | 'judged' | 'unknown';
export type IdentityStatus = 'verified' | 'unproven' | 'pending';

export interface ReceiptRecord {
  t: 'receipt';
  sourceKey: string;
  provider: Provider;
  conversationKey: string;
  nativeId: string;
  at: string;
  aliases: string[];
  identity: IdentityStatus;
  /** Only messages received while the optional check was on enter its queue. */
  repeatCheck?: 'practice' | 'live';
  identityReason?: string;
  requester: string | null;
  role: RequesterRole | null;
  textHash: string;
  status: ReceiptStatus;
  attempts: number;
  /** The re-judge at the frontier tier has run (§3 floors). */
  rejudged: boolean;
  asks: ReceiptAsk[];
  /** The conversation is confined (memory-privacy): its words never reach an agent-wide output. */
  confined: boolean;
  /** Was this row receipted by catch-up rather than live intake? */
  backfill: boolean;
  identityPasses: number;
  /** The message came with something the judge cannot see. `waiting`: it is judged once our answer shows what that was. */
  attachment?: 'waiting' | 'read' | 'unread';
  /** How many of our answers the judge has already found to say nothing about the attachment. */
  answersRead?: number;
  /** A picture without words sent within seconds of another message of the person is a part of that message (its source key). */
  partOf?: string;
  /** Earlier verdicts, oldest first, when the message was judged again on request. */
  earlier?: Array<{ at: string; asks: ReceiptAsk[] }>;
  /** The whole scrubbed message, sealed under its source key (re-judging reads it; deletion makes it unreadable). */
  sealedText?: SealedBlob;
}

export interface PromiseEntry {
  requestId: string;
  /** Sealed { quote, statedTime } under the reply's source key. */
  sealed?: SealedBlob;
  dueAt: string | null;
  /** A claim of finished work (never counts as an outcome) vs a promise of future work. */
  claim: boolean;
  commitment?: { originMachineId: string; id: string } | null;
  /** The request it stood at before the message was judged again. */
  movedFrom?: string;
}

export interface ReplyRecord {
  t: 'reply';
  sourceKey: string;
  provider: Provider;
  conversationKey: string;
  nativeId: string;
  at: string;
  textHash: string;
  status: ReceiptStatus;
  attempts: number;
  promises: PromiseEntry[];
  /** Absent on legacy replies, null on new captures, original sealed verdict after a second reading. */
  firstPromises?: PromiseEntry[] | null;
  sealedText?: SealedBlob;
}

export interface EvidenceItem { readId: string; kind: 'movement' | 'outcome'; summary: string; measured: boolean }

/** Since when nobody has a request; `listed` once a second daily review found the same. */
export interface Waits { since: string; listed: boolean }

export interface StateRecord {
  t: 'state';
  requestId: string;
  state: RequestState;
  evidence: EvidenceItem[];
  checkedAt: string;
  lastOutcomeChangeAt: string | null;
  outcomeHash: string | null;
  inputHash: string;
  link: { project: string | null; card: string | null; commitment: string | null };
  ownerSession: string | null;
  expectedAt: string | null;
  rank: number | null;
  rankReason: string | null;
  /** The judge failed and a fallback applied. */
  fallback: boolean;
  /** Set when a challenge stalls the request until a read of what he challenged changes. */
  challengeHoldHash: string | null;
  /** Nobody has this request (see `IntentReview.markWaiting`); absent in older records. */
  waits?: Waits | null;
  /** The owner session comes from the file of holders, so it ends with its entry. */
  held?: boolean;
}

export interface MergeRecord { t: 'merge'; fromId: string; intoId: string; at: string; reason: string }

export type EpisodeStatus = 'pending' | 'accepted' | 'handed-off' | 'no-handler';
export interface EpisodeRecord {
  t: 'episode';
  episodeId: string;
  session: string;
  requestIds: string[];
  status: EpisodeStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  handoffId: string | null;
}

export interface CursorRecord {
  t: 'cursor';
  machineId: string;
  log: 'telegram' | 'slack' | 'app';
  fileId: string | null;
  offset: number;
  lastMessageId: string | null;
  coveredFrom: string | null;
  /** This machine's log rotated after this time while rows past the cursor may have been unread: an unverified interval. */
  unverifiedSince?: string | null;
  /** When the latest such rotation was seen: the unverified interval is [unverifiedSince, unverifiedUntil]. */
  unverifiedUntil?: string | null;
  updatedAt: string;
}

export interface TombstoneRecord { t: 'tombstone'; sourceKey: string; at: string }
export interface SpendRecord { t: 'spend'; machineId: string; day: string; cents: number }

export interface PassRecord {
  t: 'pass';
  kind: 'light' | 'full';
  at: string;
  ok: boolean;
  summaryDocId: string | null;
  summaryUrl: string | null;
  counts: Record<string, number>;
  metrics: Record<string, number | null>;
  /** What this pass had no way to read, or failed to read: `releases`. */
  couldNotCheck?: string[];
  error?: string;
}

/** Only identifiers and delivery facts. The original receipts keep the sealed words. */
export interface RepeatRecord {
  t: 'repeat';
  sourceKey: string;
  at: string;
  questions: string[];
  ids: string[] | null;
  /** Both questions came back without a usable answer: not the same as "no repeat". */
  unanswered?: true;
  /** A day passed before this could be asked or told: closed, nothing more is sent. */
  expired?: true;
  practice: boolean;
  days: string[];
  targets: Array<{
    session: string;
    attempts: number;
    at: string;
    status: 'pending' | 'sending' | 'accepted' | 'failed' | 'practice';
  }>;
}

export type IntentRecord =
  | RepeatRecord
  | ReceiptRecord | ReplyRecord | StateRecord | MergeRecord | EpisodeRecord | CursorRecord
  | TombstoneRecord | SpendRecord | PassRecord;

/** A request as the fold presents it (§2). */
export interface IntentRequest {
  id: string;
  aliases: string[];
  requester: string;
  role: RequesterRole;
  createdAt: string;
  conversationKey: string;
  projectTag: string | null;
  standingRule: boolean;
  sources: Array<{ sourceKey: string; kind: AskKind; at: string; conversationKey: string; confined: boolean }>;
  promises: Array<{ replySourceKey: string; at: string; dueAt: string | null; claim: boolean; commitment: { originMachineId: string; id: string } | null }>;
  state: RequestState;
  evidence: EvidenceItem[];
  checkedAt: string | null;
  lastOutcomeChangeAt: string | null;
  link: StateRecord['link'];
  ownerSession: string | null;
  waits: Waits | null;
  expectedAt: string | null;
  rank: number | null;
  rankReason: string | null;
  priorityWeight: number;
  repeats: number;
  checkIns: number;
  challengedAt: string | null;
  confirmedAt: string | null;
  withdrawnAt: string | null;
  dueAt: string | null;
  /** Conversation keys of every source (the audience rule reads this). */
  places: string[];
  confined: boolean;
}
