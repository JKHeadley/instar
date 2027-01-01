import type { TopicSendErrorClass } from '../topicGone.js';
import type { OriginJson } from './CanonicalOrigin.js';

export type OriginEvidenceStatus = 'observed' | 'configured' | 'unknown' | 'not-applicable';
export interface OriginEvidence {
  value: string | null;
  status: OriginEvidenceStatus;
  sourceEventRef: string | null;
  observedAt: number | null;
  reason: string | null;
}
export interface TelegramOriginProducer {
  agentId: string;
  agentName: string;
  originMachineId: string;
  originMachineName: string;
  sessionId: string | null;
  sessionIncarnation: string | null;
  turnId: string | null;
  producerKind: 'session' | 'server-automation' | 'imported-legacy';
  producerId: string;
  harnessId: string | null;
  harnessName: string | null;
  machine: OriginEvidence;
  harness: OriginEvidence;
  model: OriginEvidence;
  authorContributors?: Array<{ model: OriginEvidence; harness: OriginEvidence }>;
  omittedAuthorContributors?: number;
}
/** Who may hold the reply floor. A direct session send proves itself with its
 * credential. An imported queue row names a session only when recovery matched
 * the digest the reply script recorded to a credential this registry issued to
 * a still-live session (attributeLegacy); a row with no digest, a foreign
 * digest, or a dead session stays unattributed and automated. Job sessions
 * are excluded from the server's own session record in both cases. The history
 * row of a recovered send follows the same rule. */
export function sessionAuthored(producer: { producerKind: string; sessionId?: string | null }): boolean {
  return producer.producerKind === 'session' || producer.producerKind === 'imported-legacy' && !!producer.sessionId;
}
export interface OriginDisplaySettings {
  enabled: boolean;
  machine: boolean;
  harness: boolean;
  model: boolean;
}
export interface OriginDisplaySnapshot extends OriginDisplaySettings { version: string; }
export interface OriginDestination {
  version: 1;
  transport: 'bot-api' | 'telegram-web' | 'telegram-mtproto';
  accountId: string;
  chatId: string | null;
  topicId: string | null;
  messageId: string | null;
  inlineMessageId: string | null;
  scheduledMessageId: string | null;
}
export interface TelegramOriginRecord extends TelegramOriginProducer {
  /** Origin-stamped structural notification provenance, signed with the record. */
  notification?: import('../NotificationSelectivityGate.js').OutboundEnvelope;
  /** Custody importer attests unknown legacy authorship, not its own authorship. */
  importedByMachineId?: string;
  legacySnapshotDigest?: string;
  /** Pinned at preparation. A custody/lease move cannot silently authorize the
   * same uncertain operation on another machine. Absent on imported legacy evidence. */
  executionOwnerMachineId?: string;
  childLinks?: Array<{ childId: string; companionOf: string | null }>;
  forwardedFrom?: { chatId: string; messageIds: string[] };
  /** Original retained message origin for an edit; null means legacy/unavailable authorship. */
  revisionOf?: string | null;
  schemaVersion: 'instar-telegram-origin-v1';
  originId: string;
  operationId: string;
  deliveryId: string;
  createdAt: number;
  /** native-conversation-base §3a item 2 — a replacement's original draft time.
   * Sealed in the envelope (never the admission, which the store rebuilds from
   * fixed columns); the execution owner's content check looks back to it. An
   * older receiver keeps the envelope bytes whole and ignores the field. */
  firstPreparedAt?: number;
  operationKind: string;
  destination: OriginDestination;
  contentDigest: string;
  planDigest: string;
  /** Signed execution bounds, materializations and derivation permissions. */
  admissionDigest?: string;
  display: OriginDisplaySnapshot;
  attestation: OriginAttestation | null;
}
export interface OriginAttestation {
  keyId: string;
  keyEpoch: number;
  envelopeDigest: string;
  signature: string;
  signedAt: number;
}
export interface SealedBotRequest {
  /** Protected policy input; committed by the plan, never transmitted to Telegram. */
  policy?: import('./OriginSendPolicy.js').OriginSendPolicyInput;
  /** One bounded derivation may bind reply_parameters to this accepted child. */
  companionOf?: string;
  method: string;
  accountId: string;
  destination: OriginDestination;
  contentType: 'application/json';
  body: string;
  /** Canonical parameters stay separate from byte custody; these refs are signed. */
  multipart?: { boundary: string; wireDigest: string; attachments: OriginAttachmentRef[] };
}
export interface OriginAttachmentRef {
  payloadId: string;
  field: string;
  filename: string;
  mediaType: string;
  digest: string;
  size: number;
}
export interface OriginPreparedChild {
  childId: string;
  materializationId: string;
  request: SealedBotRequest;
  requestDigest: string;
}
/** `accepted-unrecorded`: Telegram accepted (its message id is in hand) but the
 * origin store could not save the receipt; the message WAS delivered. */
export type OriginSendOutcome = 'accepted' | 'accepted-unrecorded' | 'known-failed' | 'outcome-unknown' | 'scheduled' | 'suppressed' | 'held' | 'partial' | 'expired-unresolved';
export interface OriginPlatformReceipt {
  transport: OriginDestination['transport'];
  accountId: string;
  chatId: string | null;
  topicId: string | null;
  messageId: string | null;
  inlineMessageId: string | null;
  scheduledMessageId: string | null;
  acceptedAt: number;
}
export interface OriginLimits {
  maxActiveOperations: number;
  maxActivePayloadBytes: number;
  maxChildren: number;
  deadlineMs: number;
  maxAttempts: number;
}
export const DEFAULT_ORIGIN_LIMITS: Readonly<OriginLimits> = Object.freeze({
  maxActiveOperations: 1000, maxActivePayloadBytes: 256 * 1024 * 1024,
  maxChildren: 100, deadlineMs: 6 * 60 * 60 * 1000, maxAttempts: 9,
});
export interface OriginConfig {
  display?: Partial<OriginDisplaySettings>;
  /** One operator-approved, profile-bound Telegram Web destination outside this
   * agent's own chat. It does not grant raw browser access or a second send path.
   * The decisionRef identifies the recorded operator instruction. */
  browserSendAllowance?: {
    profileId: string; accountId: string; chatId: string; topicId: string | null; decisionRef: string;
  };
  /** Agent-held grant for typed Telegram test groups (docs/specs/telegram-test-groups.md).
   * Gates create only; list and delete act only on groups carrying this agent's marker. */
  testGroups?: {
    profileId: string; accountId: string; bots: { username: string; userId: string }[];
    /** One attribution source marker naming the logged decision. */
    decisionRef: string;
    /** ISO-8601, at most 30 days after it is read. */
    expiresAt: string;
  };
  /** Application permission for the pre-recorded operator-hub outage notice.
   * Omitted means enabled; this never disables ordinary origin recording. */
  outageNotice?: { enabled?: boolean };
  /** a2a-single-agent-identity §4.3 — a reply from a machine that does not hold
   * the lease is FORWARDED to the holder (omitted ⇒ enabled). The durable held
   * state, its reason and the notice are NOT behind this switch. */
  forwardToHolder?: { enabled?: boolean };
  /** native-conversation-base §3b — the outcome route asks the execution owner (default on; read inline). */
  ownerRead?: { enabled?: boolean; budgetMs?: number; cacheEntries?: number };
  limits?: Partial<OriginLimits>;
}
export type BotParameters = { [key: string]: OriginJson };

/** This process could not read its current messaging config (a failed, timed-out
 * or stale observation; e.g. a starved event loop past the reader's deadline), so
 * it cannot choose a destination or sender display. Raised while a send is being
 * prepared, before admission or any network call: nothing was sent, and the send
 * may be retried once config reads again. Never a claim that config is missing.
 * The message stays `origin-display-authority-unavailable` for existing callers. */
export class OriginConfigUnavailableError extends Error {
  readonly retryable = true;
  constructor(readonly reason: string) {
    super('origin-display-authority-unavailable');
    this.name = 'OriginConfigUnavailableError';
  }
}
export class TelegramOriginHoldError extends Error {
  readonly terminalForCallerRetry = true;
  constructor(readonly reason: string, readonly operationId: string | null = null,
    readonly outcome: OriginSendOutcome = 'held',
    /** Set only with `accepted-unrecorded`: Telegram's own message id, and
     * whether the fallback record (OriginUnrecordedReceipts) was written. */
    readonly delivered?: { messageId: string | null; topicId: string | null; fallbackRecorded: boolean }) {
    super(`Telegram message held: ${reason}`);
    this.name = 'TelegramOriginHoldError';
  }
  /** Set on a token-less hold (standby-durable-forward-without-token §9): only this
   * machine has the reply until the sending machine is reachable. */
  custody?: 'this-machine-only';
  /** Set when Telegram refused the message for its topic (`telegram-400`): only the class, never its words. */
  topicRefusal?: TopicSendErrorClass;
  /** S2251 — an update nobody asked for rests and goes out by itself at this time. */
  goesOutAt?: number;
}
/** native-conversation-forwarded-advisory item 5 — an answer named a handed-back reply that is no
 * longer held (it expired, or was already replaced). Nothing is admitted and nothing is sent; the
 * caller is told to read the old reply's recorded outcome (a 409 that names its operation id). */
export class AdvisoryAnswerClosedError extends TelegramOriginHoldError {
  constructor(operationId: string) { super('advisory-answer-closed', operationId, 'held'); this.name = 'AdvisoryAnswerClosedError'; }
}
/** The relay failed before preparing or recording anything (holder unreachable,
 * wrong protocol, owner mismatch at the capabilities step): no operation exists.
 * Used only for reporting (standby-durable-forward-without-token §8, §10); the
 * caller-facing outcome stays as on main, and native-conversation-base slice 3b
 * owns how that outcome is worded. */
export const RELAY_PRE_PREPARE_REASONS: ReadonlySet<string> = new Set(['origin-peer-unreachable', 'origin-peer-protocol-unavailable', 'execution-owner-mismatch']);
/** §8 (standby-durable-forward-without-token): the producer ids of hub posts. Every one is
 * notice-class (see `NOTICE_CLASS_PRODUCERS`), so it is never turned into a durable held reply. */
export type HubNoticeClass = 'attention-hub-post' | 'held-expiry-report';

export function relayNothingPrepared(error: unknown): boolean {
  return error instanceof TelegramOriginHoldError && error.operationId === null && RELAY_PRE_PREPARE_REASONS.has(error.reason);
}

/** a2a-single-agent-identity §4.2 — the forward-to-holder path found, during
 * its lease-settling window, that THIS machine holds the lease after all. The
 * caller sends locally; nothing was forwarded, recorded or held. */
export class OriginForwardSettledLocallyError extends Error {
  constructor() { super('telegram origin forward settled to this machine; send locally'); this.name = 'OriginForwardSettledLocallyError'; }
}
