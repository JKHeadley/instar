import { resolveOriginStageDeadline, type OriginStageDeadlines } from './OriginStageDeadlines.js';
import { classifyTopicSendError } from '../topicGone.js';
import { categoryForProducer } from '../notificationCategories.js';
import { NotificationSelectivityGate, QuietRecordedError, notificationContext, verifiedReplyEnvelope, isVerifiedReplyEnvelope, verifiedJobEnvelope, isVerifiedJobEnvelope } from '../NotificationSelectivityGate.js';
import type { OutboundEnvelope } from '../NotificationSelectivityGate.js';
// Governed by: Telegram Message Origin Is Mandatory; Its Display Is Optional
// (docs/STANDARDS-REGISTRY.md). Recording and presentation are independent.
import { sealOriginAdmission, validOriginAdmission } from './OriginAdmissionSeal.js';
import { OriginCapacityUnavailable, ORIGIN_CAPACITY_CLEARS_SOON, ORIGIN_LEASE_REFUSAL_REASONS, originCapacityRefusalCause, originLocalRefusalReason } from './OriginEgressCapacity.js';
import { consumeOriginLocalRefusal } from './OriginBotEgress.js';
import { recordTelegramEditRejection } from '../TelegramEditRejection.js';
import type { OriginCapacityAuthority } from './OriginEgressCapacity.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { originSendPolicyInput, validOriginSendPolicyInput, OriginSendPolicyRefusal } from './OriginSendPolicy.js';
import type { OriginSendPolicyInput, OriginSendPolicyAuthority } from './OriginSendPolicy.js';
import { randomUUID, randomBytes, createHash, createPublicKey } from 'node:crypto';
import { unknownAutomationAuthor } from './OriginAutomationAuthor.js';
import { formatForTelegram } from '../TelegramMarkdownFormatter.js';
import { redact } from '../secret-patterns.js';
import type { OriginLegacyAttribution, OriginLegacySnapshot } from './OriginLegacy.js';
import type { OriginAutomationAuthor } from './OriginAutomationAuthor.js';
import { bindBotCompanion } from './OriginBotCompanion.js';
import { nextOriginKnownFailure, nextOriginLeaseLapse, nextOriginLocalRefusal } from './OriginRetry.js';
import { OriginTransportCancelledBeforeNetwork, OriginTransportUnsent, fetchFailureCode } from './OriginTransportCancellation.js';
import { correlateBotReceipt, correlatePartialBotReceipt, replayBotReceipt } from './OriginBotReceipt.js';
import type { OriginBotReceipt } from './OriginBotReceipt.js';
import type { DerivedMaterializationInput, StoredChild } from './StoreTypes.js';
import { canonicalOrigin, originDigest, parseOriginJson, wireDigest } from './CanonicalOrigin.js';
import { planBotOrigin } from './OriginBotPlanner.js';
import { resolveOriginDisplay } from './OriginPresentation.js';
import { attestOrigin, verifyOriginAttestation } from './OriginAttestation.js';
import { AdvisoryAnswerClosedError, DEFAULT_ORIGIN_LIMITS, TelegramOriginHoldError, sessionAuthored } from './types.js';
import type { BotParameters, OriginDisplaySettings, OriginEvidence, OriginLimits, OriginPlatformReceipt, SealedBotRequest, TelegramOriginProducer, TelegramOriginRecord } from './types.js';
import type { OriginSessionRegistry } from './OriginSessionRegistry.js';
import type { OriginUnrecordedReceipts } from './OriginUnrecordedReceipts.js';
import type { RuntimeOriginObserver } from './RuntimeOriginObserver.js';
import type { AdmissionResult, ClaimInput, ClaimResult, ClaimFence, ClaimedChild, EvidenceReceipt, OriginAdmission, OutcomeInput, OutcomeWriteResult, StoredOriginInput, OriginAuditRecord, OriginListQuery, OriginListPage, OriginMetrics } from './StoreTypes.js';
import { mergeDefaults } from '../../core/mergeDefaults.js';
import { HARNESS_NAMES } from '../messageOrigin.js';
import { RestingClosedError, restingDetail } from './OriginRest.js';
import type { OriginRest } from './OriginRest.js';

export interface OriginServiceStore {
  getOperation?(operationId: string): Promise<OriginAuditRecord | null>;
  reserveDiagnostic(input: { originId: string; reason: string }): Promise<boolean>;
  completeDiagnostic(input: { originId: string; diagnosis?: string }): Promise<boolean>;
  getPayload(payloadId: string): Promise<Uint8Array>;
  getChild(childId: string): Promise<StoredChild | null>;
  addMaterialization(input: DerivedMaterializationInput): Promise<boolean>;
  putEvidence(record: StoredOriginInput): Promise<EvidenceReceipt>;
  putVerifiedEvidence(input: { record: StoredOriginInput; verification: import('./StoreTypes.js').OriginAcceptanceVerification }): Promise<EvidenceReceipt>;
  admit(input: OriginAdmission): Promise<AdmissionResult>;
  claim(input: ClaimInput): Promise<ClaimResult>;
  markDispatched(fence: ClaimFence): Promise<boolean>;
  releaseUndispatchedClaim?(fence: ClaimFence & { detail?: 'content-reservation-held' }): Promise<boolean>;
  recordOutcome(input: OutcomeInput): Promise<OutcomeWriteResult>;
  recordOperationState(input: {operationId: string; state: 'held' | 'suppressed' | 'expired' | 'admitted'; now?: number;
    holdReason?: string; holdDetail?: Record<string, unknown> | null}): Promise<boolean>;
  /** native-conversation-forwarded-advisory item 5 — the answer's local supersede (one transaction). */
  supersedeWithAdmission?(input: { operationId: string; admission: OriginAdmission; holdReason?: string | null; holdDetail: Record<string, unknown> | null;
    replacementState?: 'held' | 'admitted'; firstPreparedAt?: number; onlyResting?: { topicId: string } }): Promise<boolean>;
  /** S2251 — hold an admitted update until its planned time, in one store step. */
  restAdmission?(input: { operationId: string; until: number; detail: Record<string, unknown>; checkPassed?: boolean }): Promise<boolean>;
  hasOperationEvent?(input: { eventId: string; metric: string }): Promise<boolean>;
  getOrigin(originId: string): Promise<OriginAuditRecord | null>;
  listOrigins(query?: OriginListQuery): Promise<OriginListPage>;
  getMetrics(): Promise<OriginMetrics>;
}
export interface OriginServiceOptions {
  capacity?: OriginCapacityAuthority;
  /** Fallback record for a Telegram acceptance whose receipt write failed. */
  unrecordedReceipts?: Pick<OriginUnrecordedReceipts, 'append'>;
  sendPolicy?: OriginSendPolicyAuthority;
  /** native-conversation-forwarded-advisory item 7 — an answer superseded its original, or found it closed. */
  onAdvisoryAnswer?: (answer: OriginAdvisoryAnswer) => void | Promise<void>;
  /** S2251 — an update started to rest: the runtime watches for its time and for a person who writes. */
  onRested?: () => void;
  authorizeOrigin?: (record: TelegramOriginRecord) => boolean | Promise<boolean>;
  store: OriginServiceStore;
  sessions: OriginSessionRegistry;
  observer: RuntimeOriginObserver;
  identity: Pick<TelegramOriginProducer, 'agentId' | 'agentName' | 'originMachineId' | 'originMachineName'>;
  signingKey: { keyId: string; keyEpoch: number; privateKey: string };
  ownerBootId: string;
  display: (destination: { accountId: string; chatId: string | null; topicId: string | null }) => {
    agent?: Partial<OriginDisplaySettings>; conversation?: Partial<OriginDisplaySettings>;
  };
  authorize: (request: Readonly<SealedBotRequest>) => boolean | Promise<boolean>;
  /** Translates outbound params before sealing — routes issues-group topic ids to the
   * issues chat (docs/specs/telegram-issues-group.md). Must be idempotent. */
  wireParams?: (params: BotParameters) => BotParameters;
  /** a2a-single-agent-identity §4.2 — names WHY `authorize` refused. When this
   * machine does not hold the serving lease, a refused request is held as
   * `lease-not-held` (durable, forwardable, notifiable) instead of
   * `destination-not-authorized` (a foreign chat — never forwarded). */
  holdsLease?: () => boolean;
  reviewLegacyRecovery?: (text: string) => Promise<boolean>;
  spoolEvidence: (record: StoredOriginInput) => Promise<unknown>;
  peerEvidence?: (record: StoredOriginInput) => Promise<unknown>;
  onHold: (input: { operationId: string; reason: string; producerKind: string; operationKind: string; destination: { accountId: string; chatId: string | null; topicId: string | null }; deadlineAt?: number;
    /** A capacity refusal that clears within seconds: the runtime arms the same short retry as a lease refusal. */
    retrySoon?: true }) => void;
  /** lease-freshness-lapse-retry — an operation completed after its accepted outcome was recorded (first sends and
   * recovery replays both end here, after the in-memory hold is cleared). Observability only; never a gate. */
  onDelivered?: (input: { operationId: string; deliveredAt: number }) => void;
  diagnoseUnknown?: (originId: string, reason: string, signal: AbortSignal) => Promise<string | void>;
  diagnosticMode?: 'local' | 'delegate';
  limits?: Partial<OriginLimits>;
  /**
   * How long each recording stage may take before the service gives up on it. Absent fields
   * keep the defaults (ORIGIN_STAGE_DEADLINES_MS). Read at call time, so a value set on
   * `service.options` after construction takes effect, as `peerEvidence` does.
   *
   * These are real waits on disk commits (the evidence spool opens a SQLite file with
   * synchronous FULL and fsyncs its directory). On a saturated disk a healthy commit can
   * outlast a sub-second budget; tests running beside a full suite set generous values so a
   * slow commit is not reported as a recording outage.
   */
  stageDeadlines?: Partial<OriginStageDeadlines>;
  now?: () => number;
}
export { ORIGIN_STAGE_DEADLINES_MS, ORIGIN_STAGE_DEADLINE_MAX_MS, type OriginStageDeadlines } from './OriginStageDeadlines.js';
interface OriginScope { producer: TelegramOriginProducer; operations: string[]; policy?: OriginSendPolicyInput; policyReviewed?: boolean;
  logicalSendKey?: string; logicalOrdinal?: number;
  /** A session reply sent under the sender's own delivery number: its messages get operation numbers the sender can ask about. */
  reply?: { key: string; sends: number };
  /** native-conversation-forwarded-advisory item 5 — this request answers a handed-back reply. */
  advisoryAnswer?: OriginAdvisoryAnswer;
  /** S2251 — nobody asked for this message: it rests (used once), and the resting update it takes the place of. */
  rest?: OriginRest; replaces?: { operationId: string; topicId: number; settled?: boolean }; }
/** The handed-back reply an answer replaces: the replacement keeps its draft time and deadline. */
export interface OriginAdvisoryAnswer { originalId: string; firstPreparedAt: number; deadlineAt: number; kind: 'complied' | 'acked'; handedBackAt: number;
  /** The one operation prepared as the replacement in this request. */
  preparedId?: string; settled?: 'superseded' | 'closed' }
export interface OriginPreparedBotOperation { record: TelegramOriginRecord; admission: OriginAdmission; }
export type OriginBotTransport = ((request: Readonly<SealedBotRequest>) => Promise<Response>) & {
  prepare?: (request: Readonly<SealedBotRequest>) => Promise<{ send: () => Promise<Response>; valid: () => boolean; cancel: () => void }>;
};
function normalizedModel(value: { value: string | null; status: 'observed' | 'configured' | 'unknown' | 'not-applicable'; sourceEventRef?: string | null; observedAt?: string | number | null; reason?: string | null }) {
  return { value: value.value, status: value.status, sourceEventRef: value.sourceEventRef ?? null,
    observedAt: typeof value.observedAt === 'number' ? value.observedAt : value.observedAt ? Date.parse(value.observedAt) : null, reason: value.reason ?? null };
}
const harnessNames: Readonly<Record<string, string>> = HARNESS_NAMES;
async function within<T>(promise: Promise<T>, timeoutMs: number, controller?: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error('origin-stage-timeout');
        reject(error);
        controller?.abort(error);
      }, timeoutMs);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}
/** Preparation, recording and sole-outbox execution. Evidence copies never grant a claim. */
export class TelegramOriginService {
  public notificationTopicId = (_chatId: string | null, topicId: string | null): number => Number(topicId ?? 1);
  public notificationGate: (Pick<NotificationSelectivityGate, 'route' | 'markAnswered'> & { destination?: NotificationSelectivityGate['destination']; close?: () => Promise<void> }) | null = null;
  /** Resolved from the server's session registry, never from caller metadata. */
  public notificationPromotedUpgradeSession: (sessionId: string | null) => boolean = () => false;
  public notificationJobSession: (sessionId: string | null) => boolean = () => false;
  /** The job this local session runs, from the session record. A caller's claim never reaches here. */
  public notificationJobSlug: (sessionId: string | null) => string | undefined = () => undefined;
  /** The native (Claude Code) session id of a running session from the server's session records,
   * for a reply sent before any hook reported it. Binds it on the observer as a side effect. */
  public resolveNativeSession: (sessionId: string) => string | null = () => null;
  readonly #scope = new AsyncLocalStorage<OriginScope>();
  readonly #producers = new Map<string, TelegramOriginProducer>();
  readonly #automationCredentials = new Map<string, { producer: TelegramOriginProducer; bodyDigest: string; topicId: number; expiresAt: number; logicalSendKey?: string }>();
  readonly #limits: OriginLimits;
  readonly #diagnosed = new Set<string>();
  readonly #firstSendsRunning = new Set<string>();
  readonly #held = new Map<string, { reason: string; since: number; operation: OriginPreparedBotOperation | null }>();
  readonly #expiredHolds = new Map<string, { reason: 'expired-unresolved'; since: number; expiredAt: number }>();
  #expiredHoldTotal = 0;
  #heldBytes = 0;
  #lastMetrics: OriginMetrics | null = null;
  constructor(readonly options: OriginServiceOptions) {
    this.#limits = mergeDefaults(DEFAULT_ORIGIN_LIMITS, options.limits);
    for (const n of Object.values(this.#limits)) if (!Number.isSafeInteger(n) || n <= 0) throw new Error('origin: positive finite limits required');
    this.registerAutomationProducer('telegram-server');
  }
  #now(): number { return this.options.now?.() ?? Date.now(); }
  listAutomationProducerIds(): string[] { return [...this.#producers.keys()].sort(); }
  registerAutomationProducer(producerId: string): void {
    if (!/^[a-z0-9][a-z0-9._/-]{0,127}$/i.test(producerId)) throw new Error('origin: invalid producer ID');
    const now = this.#now();
    const na = { value: null, status: 'not-applicable' as const, sourceEventRef: null, observedAt: null, reason: 'deterministic-automation' };
    this.#producers.set(producerId, { ...this.options.identity, sessionId: null, sessionIncarnation: null, turnId: null,
      producerKind: 'server-automation', producerId, harnessId: null, harnessName: null,
      machine: { value: this.options.identity.originMachineName, status: 'observed', sourceEventRef: 'machine-identity', observedAt: now, reason: null },
      harness: { ...na }, model: { ...na } });
  }
  runAsAutomation<T>(producerId: string, fn: () => T, model?: TelegramOriginProducer['model']): T {
    const registered = this.#producers.get(producerId);
    if (!registered) throw new TelegramOriginHoldError('unregistered-producer');
    return this.#scope.run({ producer: structuredClone({ ...registered, ...(model ? { model } : {}) }), operations: [] }, fn);
  }
  /** One send of a program under a number it chose beforehand (`automationOperationId` names its record), so its
   * outcome can be read later, also after a restart. */
  runAsNumberedAutomation<T>(producerId: string, topicId: number, logicalSendId: string, fn: () => T): T {
    return this.runAsAutomation(producerId, () => this.#scope.run({ ...this.#scope.getStore()!,
      logicalSendKey: this.automationLogicalKey(producerId, topicId, logicalSendId), logicalOrdinal: 0 }, fn));
  }
  /** native-conversation-base §3a item 2 — re-enter the scope of a reply this
   * machine wrote, from its stored record, so a replacement made in a recovery
   * pass stays `producerKind: 'session'` with the original session binding
   * (sealed as server automation it would drop out of every session reader).
   * Refused for anything but this machine's own session reply. */
  runAsRecordedProducer<T>(record: TelegramOriginRecord, fn: () => T): T {
    if (record.producerKind !== 'session' || record.originMachineId !== this.options.identity.originMachineId || record.agentId !== this.options.identity.agentId || !record.sessionId) {
      throw new TelegramOriginHoldError('recorded-producer-unavailable', record.operationId);
    }
    const producer: TelegramOriginProducer = { agentId: record.agentId, agentName: record.agentName, originMachineId: record.originMachineId,
      originMachineName: record.originMachineName, sessionId: record.sessionId, sessionIncarnation: record.sessionIncarnation, turnId: record.turnId,
      producerKind: 'session', producerId: record.producerId, harnessId: record.harnessId, harnessName: record.harnessName,
      machine: structuredClone(record.machine), harness: structuredClone(record.harness), model: structuredClone(record.model),
      ...(record.authorContributors ? { authorContributors: structuredClone(record.authorContributors) } : {}),
      ...(record.omittedAuthorContributors !== undefined ? { omittedAuthorContributors: record.omittedAuthorContributors } : {}) };
    return this.#scope.run({ producer, operations: [] }, fn);
  }
  hasLogicalSendContext(): boolean { return !!this.#scope.getStore()?.logicalSendKey; }
  runAsUnboundAutomation<T>(producerId: string, fn: () => T): T {
    return this.runAsAuthoredAutomation(producerId, unknownAutomationAuthor(), fn);
  }
  runAsAuthoredAutomation<T>(producerId: string, author: OriginAutomationAuthor, fn: () => T): T {
    const registered = this.#producers.get(producerId);
    if (!registered) throw new TelegramOriginHoldError('unregistered-producer');
    const producer = structuredClone({ ...registered, ...author, harnessId: author.harness.value,
      harnessName: author.harness.value ? harnessNames[author.harness.value] ?? author.harness.value : null });
    return this.#scope.run({ producer, operations: [] }, fn);
  }
  private automationLogicalKey(producerId:string,topicId:number,logicalSendId:string):string {
    return originDigest({producerId,topicId,logicalSendId,machineId:this.options.identity.originMachineId,agentId:this.options.identity.agentId});
  }
  /** Read-only identity of the first durable operation in this fixed logical send. */
  automationOperationId(producerId:string,topicId:number,logicalSendId:string):string {
    return originDigest({key:this.automationLogicalKey(producerId,topicId,logicalSendId),ordinal:0});
  }
  /** Private in-process mint. HTTP callers cannot register producers or choose
   * author evidence. The one-use token binds the entire submitted request and
   * destination, expires in 30 seconds, and stores only its hash in memory. */
  issueAutomationReply(producerId: string, topicId: number, body: Record<string, unknown>,
    author: OriginAutomationAuthor = unknownAutomationAuthor(), logicalSendId?: string): string {
    if (!Number.isSafeInteger(topicId) || topicId <= 0) throw new TelegramOriginHoldError('invalid-automation-destination');
    if (logicalSendId !== undefined && (!logicalSendId || logicalSendId.length > 256)) throw new TelegramOriginHoldError('invalid-logical-send-id');
    for (const [key, entry] of this.#automationCredentials) if (entry.expiresAt <= this.#now()) this.#automationCredentials.delete(key);
    if (this.#automationCredentials.size >= 1000) throw new TelegramOriginHoldError('automation-credential-capacity');
    const token = `ioa1_${randomBytes(32).toString('base64url')}`;
    const producer = this.runAsAuthoredAutomation(producerId, author, () => this.currentProducer());
    // Normalize exactly as JSON HTTP serialization (e.g. omitted undefined).
    const bodyDigest = originDigest(JSON.parse(JSON.stringify(body)));
    this.#automationCredentials.set(createHash('sha256').update(token).digest('hex'), {
      producer, bodyDigest, topicId, expiresAt: this.#now() + 30_000,
      ...(logicalSendId ? { logicalSendKey: this.automationLogicalKey(producerId,topicId,logicalSendId) } : {}) });
    return token;
  }
  runWithAutomationReply<T>(token: string, topicId: number, body: Record<string, unknown>, fn: () => T): T {
    const key = createHash('sha256').update(token).digest('hex');
    const entry = this.#automationCredentials.get(key);
    if (!entry || entry.expiresAt <= this.#now() || entry.topicId !== topicId || entry.bodyDigest !== originDigest(body)) {
      throw new TelegramOriginHoldError('invalid-automation-credential');
    }
    this.#automationCredentials.delete(key);
    return this.#scope.run({ producer: entry.producer, operations: [], logicalSendKey: entry.logicalSendKey, logicalOrdinal: 0 }, fn);
  }
  async runWithSessionToken<T>(token: string, fn: () => Promise<T>, deliveryId?: string): Promise<T> {
    const producer = await this.sessionProducer(token);
    return this.#scope.run({ producer, operations: [],
      ...(deliveryId === undefined ? {} : { reply: { key: this.replyKey(producer.producerId, deliveryId), sends: 0 } }) }, fn);
  }
  private replyKey(sessionId: string, deliveryId: string): string {
    return originDigest({ reply: deliveryId, sessionId, machineId: this.options.identity.originMachineId, agentId: this.options.identity.agentId });
  }
  /** Read-only: the operation number of the nth message sent for one reply of the session that holds this credential. */
  replyOperationId(token: string, deliveryId: string, nth: number): string {
    const verified = this.options.sessions.verify(token);
    if (!verified.ok) throw new TelegramOriginHoldError(verified.reason);
    return originDigest({ key: this.replyKey(verified.binding.sessionId, deliveryId), nth });
  }
  /** The session producer a verified origin credential names (machine, harness, model evidence).
   * Shared by the Telegram send scope and the app/Slack recorders (message-origin-all-platforms §2).
   * Throws TelegramOriginHoldError when the credential does not verify or the observer is not bound. */
  async sessionProducer(token: string): Promise<TelegramOriginProducer> {
    const verified = this.options.sessions.verify(token);
    if (!verified.ok) throw new TelegramOriginHoldError(verified.reason);
    const b = verified.binding;
    if (!this.options.observer.get(b.sessionId)?.nativeSessionId) {
      try { this.resolveNativeSession(b.sessionId); } catch { /* @silent-fallback-ok — an unresolved id leaves the model unknown, never a guess */ }
    }
    await this.options.observer.refresh(b.sessionId, { catchUp: true });
    const current = this.options.sessions.verify(token);
    if (!current.ok || current.binding.sessionIncarnation !== b.sessionIncarnation) {
      throw new TelegramOriginHoldError('session-no-longer-authorized');
    }
    const observation = this.options.observer.get(b.sessionId);
    if (!observation || observation.sessionIncarnation !== b.sessionIncarnation) throw new TelegramOriginHoldError('origin-observer-not-bound');
    const now = this.#now();
    const producer: TelegramOriginProducer = { ...this.options.identity, sessionId: b.sessionId,
      sessionIncarnation: b.sessionIncarnation, turnId: observation.turnId,
      producerKind: 'session', producerId: b.sessionId, harnessId: b.harnessId, harnessName: harnessNames[b.harnessId] ?? b.harnessId,
      machine: { value: this.options.identity.originMachineName, status: 'observed', sourceEventRef: 'machine-identity', observedAt: now, reason: null },
      harness: { value: b.harnessId, status: 'observed', sourceEventRef: `session:${b.sessionId}`, observedAt: now, reason: null },
      model: normalizedModel(observation.model) };
    return producer;
  }
  hasProducerContext(): boolean { return this.#scope.getStore() !== undefined; }
  /** Pre-format adapter source fills only a missing policy input. An admitted
   * route's original text, reactions and reviewed state always take precedence. */
  runWithSendPolicyFallback<T>(text: string, fn: () => T): T {
    if (this.#scope.getStore()?.policy) return fn();
    return this.runWithSendPolicyInput(text, undefined, fn);
  }
  runWithSendPolicyInput<T>(text: string, metadata: unknown, fn: () => T): T {
    const scope = this.#scope.getStore();
    if (!scope) throw new TelegramOriginHoldError('producer-context-required');
    return this.#scope.run({ ...scope, policy: originSendPolicyInput(text, metadata), policyReviewed: false }, fn);
  }
  /** Only the existing route authority calls this after its real review passed. */
  markCurrentSendPolicyReviewed(): void {
    const scope = this.#scope.getStore();
    if (scope?.policy) scope.policyReviewed = true;
  }
  /** native-conversation-forwarded-advisory item 5 — bind this request to the handed-back reply it answers. */
  setAdvisoryAnswer(answer: Omit<OriginAdvisoryAnswer, 'preparedId' | 'settled'>): void {
    const scope = this.#scope.getStore();
    if (!scope) throw new TelegramOriginHoldError('producer-context-required');
    scope.advisoryAnswer = { ...answer };
  }
  currentAdvisoryAnswer(): OriginAdvisoryAnswer | null {
    const answer = this.#scope.getStore()?.advisoryAnswer;
    return answer ? { ...answer } : null;
  }
  /** Record how the answer ended (once per request): `superseded` (the replacement now carries the reply) or
   * `closed` (the original was no longer held; nothing was admitted). */
  settleAdvisoryAnswer(outcome: 'superseded' | 'closed'): void {
    const answer = this.#scope.getStore()?.advisoryAnswer;
    if (!answer || answer.settled) return;
    answer.settled = outcome;
    try { void Promise.resolve(this.options.onAdvisoryAnswer?.({ ...answer })).catch(() => undefined); } catch { /* counters never gate */ }
  }
  /** S2251 — the reply route decided that nobody asked for this message. */
  setRest(rest: OriginRest | undefined): void {
    const scope = this.#scope.getStore();
    if (scope) scope.rest = rest;
  }
  currentRest(): OriginRest | undefined { return this.#scope.getStore()?.rest; }
  /** S2251 — this message takes the place of a resting update, at admission. */
  setReplaces(operationId: string, topicId: number): void {
    const scope = this.#scope.getStore();
    if (!scope) throw new TelegramOriginHoldError('producer-context-required');
    scope.replaces = { operationId, topicId };
  }
  currentReplaces(): { operationId: string; topicId: number; settled?: boolean } | undefined { return this.#scope.getStore()?.replaces; }
  /** Put `next` in the place of the resting update, or refuse: one store step decides against the send. */
  async replaceResting(next: OriginPreparedBotOperation, held?: Record<string, unknown>): Promise<void> {
    const replaces = this.#scope.getStore()!.replaces!;
    let replaced: boolean;
    try {
      replaced = this.options.store.supersedeWithAdmission
        ? await within(this.options.store.supersedeWithAdmission({ operationId: replaces.operationId, admission: next.admission,
          holdReason: held ? 'lease-not-held' : null, holdDetail: held ?? null, replacementState: held ? 'held' : 'admitted',
          firstPreparedAt: next.admission.preparedAt, onlyResting: { topicId: String(replaces.topicId) } }), this.#stageDeadline('admitMs')) : false;
    } catch { throw new TelegramOriginHoldError('advisory-answer-unrecorded', next.record.operationId, 'held'); }
    if (!replaced) throw new RestingClosedError(replaces.operationId);
    replaces.settled = true;
  }
  /** An `op:` answer reference is resolved on this machine; it is removed before the policy input is sealed. */
  dropOperationReference(): void {
    const policy = this.#scope.getStore()?.policy;
    const ref = policy?.reaction?.toneAdvisoryDecisionRef;
    if (policy?.reaction && typeof ref === 'string' && /^op:/.test(ref)) {
      const { toneAdvisoryDecisionRef: _dropped, ...rest } = policy.reaction;
      if (Object.keys(rest).length) policy.reaction = rest; else delete policy.reaction;
    }
  }
  currentSendPolicyInput(text: string, metadata?: unknown): OriginSendPolicyInput {
    return structuredClone(this.#scope.getStore()?.policy ?? originSendPolicyInput(text, metadata));
  }
  private requiresSendPolicy(record: TelegramOriginRecord): boolean {
    return record.producerKind === 'session' || record.destination.transport !== 'bot-api' ||
      record.originMachineId !== this.options.identity.originMachineId;
  }
  authorizeSendPolicyDispatch(record: TelegramOriginRecord): void {
    if (!this.requiresSendPolicy(record)) return;
    if (!this.options.sendPolicy) throw new TelegramOriginHoldError('send-policy-unavailable', record.operationId);
    const decision = this.options.sendPolicy.authorizeDispatch(record);
    if (!decision.ok) throw new OriginSendPolicyRefusal(decision, record.operationId);
  }
  async authorizeOriginDispatch(record: TelegramOriginRecord): Promise<void> {
    const local = record.originMachineId === this.options.identity.originMachineId ||
      record.producerKind === 'imported-legacy' && record.importedByMachineId === this.options.identity.originMachineId;
    if (!this.options.authorizeOrigin) {
      if (!local) throw new TelegramOriginHoldError('origin-authority-unavailable', record.operationId);
      return;
    }
    if (!await this.options.authorizeOrigin(record)) throw new TelegramOriginHoldError('origin-authority-revoked', record.operationId);
  }
  async reviewPreparedSendPolicy(operation: OriginPreparedBotOperation): Promise<void> {
    if (!this.requiresSendPolicy(operation.record)) return;
    this.authorizeSendPolicyDispatch(operation.record);
    const first = parseOriginJson(operation.admission.children[0]?.materializations[0]?.requestJson ?? 'null') as unknown as { policy?: unknown };
    if (!validOriginSendPolicyInput(first?.policy)) throw new TelegramOriginHoldError('send-policy-input-unavailable', operation.record.operationId);
    const scope = this.#scope.getStore();
    const alreadyReviewed = scope?.policyReviewed && scope.producer.sessionId === operation.record.sessionId &&
      operation.record.originMachineId === this.options.identity.originMachineId &&
      canonicalOrigin(scope.policy) === canonicalOrigin(first.policy);
    // S2251 — an update that rested here was checked before it rested: its sealed text is not checked twice.
    const reviewedBeforeRest = !alreadyReviewed && operation.record.originMachineId === this.options.identity.originMachineId &&
      await this.options.store.hasOperationEvent?.({ eventId: `${operation.record.operationId}:check-passed`, metric: 'unasked-check-passed' }).catch(() => false);
    if (!alreadyReviewed && !reviewedBeforeRest) {
      const decision = await this.options.sendPolicy!.review(operation.record, structuredClone(first.policy));
      if (!decision.ok) throw new OriginSendPolicyRefusal(decision, operation.record.operationId);
    }
    this.authorizeSendPolicyDispatch(operation.record);
  }
  /** Called only while the caller holds this operation's exclusive outbox
   * claim (`claimToken`), which becomes the reservation's release owner. On a
   * refusal, `releaseClaim` returns the undispatched claim first so the child
   * stays queued for the outbox's own bounded retry. */
  async reservePreparedContent(operation: OriginPreparedBotOperation, claimToken: string, releaseClaim: () => Promise<unknown>): Promise<void> {
    const authority = this.options.sendPolicy;
    if (!authority?.reserveContent || !authority.completeContent) {
      if (this.requiresSendPolicy(operation.record)) throw new TelegramOriginHoldError('content-dedup-unavailable', operation.record.operationId);
      return;
    }
    const first = parseOriginJson(operation.admission.children[0]?.materializations[0]?.requestJson ?? 'null') as unknown as { policy?: unknown };
    if (!validOriginSendPolicyInput(first?.policy)) {
      if (this.requiresSendPolicy(operation.record)) throw new TelegramOriginHoldError('send-policy-input-unavailable', operation.record.operationId);
      return;
    }
    const decision = await authority.reserveContent(operation.record, first.policy, operation.admission.deadlineAt, claimToken);
    if (!decision.ok) {
      await releaseClaim();
      // Only platform acceptance of this content is terminal. Another send
      // still in flight ('content-reservation-pending') leaves this operation
      // queued: if that send fails, this one must still deliver.
      if (decision.reason === 'duplicate-content') {
        // A suppressed fresh operation must never become a delayed duplicate
        // when the content window expires. The outbox owns this terminal state.
        // native-conversation-base §3a item 9 — the one retirement of a reply that
        // remains: the user already has this text. It runs on the execution owner.
        if (!await this.options.store.recordOperationState({ operationId: operation.record.operationId, state: 'suppressed', holdReason: 'duplicate-content' })) {
          throw new TelegramOriginHoldError('duplicate-suppression-unrecorded', operation.record.operationId);
        }
      }
      throw new OriginSendPolicyRefusal(decision, operation.record.operationId);
    }
  }
  /** An execution that ended with no platform acceptance is not a delivery,
   * so it must not suppress a fresh identical send. Nothing is replayed here;
   * the outbox's own retry re-reserves (and is suppressed only if a fresh send
   * of the same text was accepted meanwhile). Release is fenced to the claim
   * token that reserved it, so a losing or stale execution releases nothing. */
  async releasePreparedContent(operation: OriginPreparedBotOperation, claimToken: string): Promise<void> {
    const first = parseOriginJson(operation.admission.children[0]?.materializations[0]?.requestJson ?? 'null') as unknown as { policy?: unknown };
    if (validOriginSendPolicyInput(first?.policy)) await this.options.sendPolicy?.releaseContent?.(operation.record, first.policy, claimToken);
  }
  async completePreparedContent(operation: OriginPreparedBotOperation): Promise<void> {
    const first = parseOriginJson(operation.admission.children[0]?.materializations[0]?.requestJson ?? 'null') as unknown as { policy?: unknown };
    if (validOriginSendPolicyInput(first?.policy)) await this.options.sendPolicy?.completeContent?.(operation.record, first.policy);
  }
  currentProducer(): TelegramOriginProducer {
    const p = this.#scope.getStore()?.producer;
    if (!p) throw new TelegramOriginHoldError('producer-context-required');
    return structuredClone(p);
  }
  forgetTerminalHold(operationId: string): void {
    const held = this.#held.get(operationId);
    if (held?.operation) this.#heldBytes -= held.operation.admission.payloadBytes;
    this.#held.delete(operationId);
    this.#leaseHeldIds.delete(operationId);
  }
  currentOperationIds(): string[] { return [...(this.#scope.getStore()?.operations ?? [])]; }
  /** What this machine can truthfully say about who wrote a queued legacy row.
   * The queue lives in this agent's local state, so the machine is always this
   * one. When the reply script recorded the digest of its session credential
   * and that session is still live here (its current credential, or one it held
   * before a restart re-issue), the session's harness and model are observed
   * exactly as a direct session send would observe them. Attribution only: the
   * row still recovers through the legacy path with its own review. */
  async attributeLegacy(snapshot: OriginLegacySnapshot): Promise<OriginLegacyAttribution> {
    const now = this.#now();
    const machine: OriginEvidence = { value: this.options.identity.originMachineName, status: 'observed',
      sourceEventRef: 'legacy-queue-custody', observedAt: now, reason: null };
    const unattributed: OriginLegacyAttribution = { machine, session: null };
    if (!snapshot.originSessionDigest) return unattributed;
    let binding: ReturnType<OriginSessionRegistry['attributeVerifier']>;
    try { binding = this.options.sessions.attributeVerifier(snapshot.originSessionDigest); } catch { return unattributed; }
    if (!binding) return unattributed;
    try { await this.options.observer.refresh(binding.sessionId, { catchUp: true }); } catch { /* A stale or missing observation leaves the model unknown. */ }
    const observation = this.options.observer.get(binding.sessionId);
    const current = observation && observation.sessionIncarnation === binding.sessionIncarnation ? observation : null;
    return { machine, session: { sessionId: binding.sessionId, sessionIncarnation: binding.sessionIncarnation,
      turnId: current?.turnId ?? null, harnessId: binding.harnessId, harnessName: harnessNames[binding.harnessId] ?? binding.harnessId,
      harness: { value: binding.harnessId, status: 'observed', sourceEventRef: `session:${binding.sessionId}`, observedAt: now, reason: null },
      model: current ? normalizedModel(current.model)
        : { value: null, status: 'unknown', sourceEventRef: null, observedAt: null, reason: 'origin-observer-not-bound' } } };
  }
  prepareImportedLegacy(snapshot: OriginLegacySnapshot, accountId: string, chatId: string,
    attribution?: OriginLegacyAttribution): OriginPreparedBotOperation {
    const unknown = { value: null, status: 'unknown' as const, sourceEventRef: null, observedAt: null, reason: 'legacy-unattributed' };
    const session = attribution?.session ?? null;
    const producer: TelegramOriginProducer = { ...this.options.identity,
      originMachineId: 'legacy-unattributed', originMachineName: attribution ? this.options.identity.originMachineName : 'Unknown (legacy)',
      sessionId: session?.sessionId ?? null, sessionIncarnation: session?.sessionIncarnation ?? null, turnId: session?.turnId ?? null,
      producerKind: 'imported-legacy',
      producerId: 'legacy-pending-relay', harnessId: session?.harnessId ?? null, harnessName: session?.harnessName ?? null,
      machine: attribution ? { ...attribution.machine } : { ...unknown },
      harness: session ? { ...session.harness } : { ...unknown }, model: session ? { ...session.model } : { ...unknown } };
    const safeText = redact(snapshot.text);
    const formatted = snapshot.format === 'HTML' ? { text: safeText, parseMode: 'HTML' }
      : formatForTelegram(safeText, snapshot.format === 'plain' ? 'plain' : 'markdown');
    const operation = this.#scope.run({ producer, operations: [] }, () => this.prepareBot({
      method: 'sendMessage', accountId, operationId: `legacy:${snapshot.deliveryId}`,
      policyInput: originSendPolicyInput(safeText),
      params: { chat_id: chatId, message_thread_id: snapshot.topicId, text: formatted.text,
        ...(formatted.parseMode ? { parse_mode: formatted.parseMode } : {}) },
    }));
    operation.record.createdAt = snapshot.preparedAt;
    operation.record.deliveryId = snapshot.deliveryId;
    operation.record.importedByMachineId = this.options.identity.originMachineId;
    operation.record.legacySnapshotDigest = snapshot.snapshotDigest;
    const { attestation: _old, ...unsigned } = operation.record;
    operation.record.attestation = attestOrigin(unsigned, this.options.signingKey, this.#now());
    operation.admission.preparedAt = snapshot.preparedAt;
    operation.admission.deadlineAt = snapshot.preparedAt + this.#limits.deadlineMs;
    operation.admission.children[0].deliveryId = snapshot.deliveryId;
    const envelopeJson = canonicalOrigin(operation.record);
    operation.admission.record = { ...operation.admission.record, createdAt: snapshot.preparedAt,
      envelopeJson, envelopeDigest: wireDigest(envelopeJson) };
    sealOriginAdmission(operation, this.options.signingKey, this.#now());
    return operation;
  }
  notificationForCurrentProducer(): import('../NotificationSelectivityGate.js').OutboundEnvelope {
    const producer = this.currentProducer();
    // An imported row's provenance is the row's own; the scope recovery happens
    // to run in says nothing about who wrote it.
    const ambient = producer.producerKind === 'imported-legacy' ? undefined : notificationContext.getStore();
    let notification = ambient ?? (sessionAuthored(producer) && !this.notificationJobSession(producer.sessionId)
      ? verifiedReplyEnvelope(producer.producerKind === 'session' ? 'origin-session' : 'imported-origin-session')
      : { origin: 'automated' as const, category: categoryForProducer(producer.producerId), sourceContext: producer.producerId });
    if (producer.producerKind === 'session' && this.notificationPromotedUpgradeSession(producer.sessionId)) return { origin: 'automated', category: 'update-announcement', sourceContext: 'release-upgrade-notify', releaseAudiencePromoted: true };
    if (notification.origin === 'verified-reply' && !isVerifiedReplyEnvelope(notification)) notification = { origin: 'automated', category: 'uncategorized', sourceContext: producer.producerId };
    if (notification.origin === 'automated' && notification.category === 'uncategorized') notification = { ...notification, category: categoryForProducer(producer.producerId) };
    const jobSlug = producer.producerKind === 'session' ? this.notificationJobSlug(producer.sessionId) : undefined;
    // The session's own record names the job, whatever slug the send claimed.
    if (jobSlug && notification.origin === 'automated' && (notification.category === 'job-status' || notification.category === 'uncategorized')) return verifiedJobEnvelope(jobSlug, notification);
    if (notification.verifiedJobSlug !== undefined && !isVerifiedJobEnvelope(notification)) { const { verifiedJobSlug: _unproven, ...rest } = notification; return rest; }
    return notification;
  }
  /** Sealed bytes carry no capability, so every last-hop reader restores it here. Only a mint
   * site can seal the field, and a peer's record arrives attested; a local session outranks it. */
  restoreJobEnvelope(record: TelegramOriginRecord, envelope: OutboundEnvelope | undefined): OutboundEnvelope | undefined {
    if (envelope?.origin !== 'automated' || envelope.category !== 'job-status') return envelope;
    const localSession = record.producerKind === 'session' && record.originMachineId === this.options.identity.originMachineId;
    const jobSlug = (localSession ? this.notificationJobSlug(record.sessionId ?? null) : undefined) ?? envelope.verifiedJobSlug;
    return jobSlug ? verifiedJobEnvelope(jobSlug, envelope) : envelope;
  }
  prepareBot(input: { method: string; accountId: string; params: BotParameters; operationId?: string; executionOwnerMachineId?: string;
    attachments?: import('./OriginMultipart.js').PreparedOriginAttachments; policyInput?: OriginSendPolicyInput;
    /** native-conversation-base §3a item 2 — a replacement: the original's draft time (sealed in the envelope) and deadline. */
    replacement?: { firstPreparedAt: number; deadlineAt: number } }): OriginPreparedBotOperation {
    const producer = this.currentProducer();
    // native-conversation-forwarded-advisory item 5 — the answer's replacement keeps the original's draft time
    // and deadline (3a's carrier). Only the first operation this request prepares is the replacement.
    const answer = this.#scope.getStore()?.advisoryAnswer;
    const answering = !!answer && !answer.preparedId && !input.replacement && !input.method.startsWith('edit');
    if (answering) input = { ...input, replacement: { firstPreparedAt: answer!.firstPreparedAt, deadlineAt: answer!.deadlineAt } };
    let notification = this.notificationForCurrentProducer();
    const addressedTopicId = this.notificationTopicId(input.params.chat_id === undefined ? null : String(input.params.chat_id), input.params.message_thread_id === undefined ? null : String(input.params.message_thread_id));
    const pushDestination = this.notificationGate?.destination?.(notification, addressedTopicId);
    if (pushDestination && !input.method.startsWith('edit')) {
      notification = { ...notification, contextTopicId: addressedTopicId };
      input = { ...input, params: { ...input.params, chat_id: pushDestination.chatId, message_thread_id: pushDestination.topicId } };
    }
    // Translate BEFORE sealing: the lease holder and recovery replay the sealed bytes.
    if (this.options.wireParams) input = { ...input, params: this.options.wireParams(input.params) };
    const destination = { accountId: input.accountId, chatId: input.params.chat_id === undefined ? null : String(input.params.chat_id),
      topicId: input.params.message_thread_id === undefined ? null : String(input.params.message_thread_id) };
    const preferences = this.options.display(destination);
    const display = resolveOriginDisplay(preferences.agent, preferences.conversation);
    const plan = planBotOrigin({ ...input, producer, display, maxChildren: this.#limits.maxChildren });
    // Preserve authored text before footer/splitting. HTTP and relay ingress may
    // carry the original pre-formatter text through a private runtime scope.
    const texts = [input.params.text, input.params.caption].filter((value): value is string => typeof value === 'string');
    if (input.params.media) {
      const media = typeof input.params.media === 'string' ? parseOriginJson(input.params.media) : input.params.media;
      for (const item of Array.isArray(media) ? media : [media]) {
        if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.caption === 'string') texts.push(item.caption);
      }
    }
    const policy = input.policyInput ?? this.currentSendPolicyInput(texts.join('\n\n'));
    if (!validOriginSendPolicyInput(policy)) throw new TelegramOriginHoldError('invalid-send-policy-input');
    // One logical policy input, retained in the first protected materialization.
    plan.children[0].request.policy = structuredClone(policy);
    plan.children[0].requestDigest = wireDigest(canonicalOrigin(plan.children[0].request));
    const scope = this.#scope.getStore();
    const logicalOperationId = scope?.logicalSendKey ? originDigest({ key: scope.logicalSendKey, ordinal: scope.logicalOrdinal ?? 0 }) : undefined;
    if (scope?.logicalSendKey) scope.logicalOrdinal = (scope.logicalOrdinal ?? 0) + 1;
    // A repeated number is refused by the store, so it never sends a second copy.
    const replyOperationId = scope?.reply && input.operationId === undefined && input.method === 'sendMessage' ? originDigest({ key: scope.reply.key, nth: scope.reply.sends++ }) : undefined;
    const now = this.#now(), operationId = input.operationId ?? logicalOperationId ?? replyOperationId ?? randomUUID(), originId = randomUUID();
    const unsigned = { ...producer, notification, schemaVersion: 'instar-telegram-origin-v1' as const, originId, operationId,
      executionOwnerMachineId: input.executionOwnerMachineId ?? this.options.identity.originMachineId,
      childLinks: plan.children.map(child => ({ childId: child.childId, companionOf: child.request.companionOf ?? null })),
      ...(/^(forward|copy)Messages?$/.test(input.method) && input.params.from_chat_id !== undefined
        ? { forwardedFrom: { chatId: String(input.params.from_chat_id),
          messageIds: (Array.isArray(input.params.message_ids) ? input.params.message_ids : [input.params.message_id]).map(String) } } : {}),
      deliveryId: operationId, createdAt: now,
      ...(input.replacement ? { firstPreparedAt: input.replacement.firstPreparedAt } : {}),
      operationKind: input.method, destination: plan.destination,
      contentDigest: plan.contentDigest, planDigest: originDigest(plan.children), display };
    const record: TelegramOriginRecord = { ...unsigned, attestation: attestOrigin(unsigned, this.options.signingKey, now) };
    const envelopeJson = canonicalOrigin(record);
    const stored: StoredOriginInput = { originId, machineId: producer.originMachineId, createdAt: now,
      envelopeJson, envelopeDigest: wireDigest(envelopeJson), harnessId: producer.harnessId ?? 'automation', evidenceStatus: producer.model.status };
    if (input.replacement && (!Number.isSafeInteger(input.replacement.firstPreparedAt) || input.replacement.firstPreparedAt > now ||
      !Number.isSafeInteger(input.replacement.deadlineAt) || input.replacement.deadlineAt <= now)) throw new TelegramOriginHoldError('invalid-replacement');
    const admission: OriginAdmission = { record: stored, operationId, preparedAt: now, deadlineAt: input.replacement ? Math.min(input.replacement.deadlineAt, now + this.#limits.deadlineMs) : now + this.#limits.deadlineMs,
      maxAttempts: this.#limits.maxAttempts, payloadBytes: plan.children.reduce((n, child) => n + Buffer.byteLength(canonicalOrigin(child.request)), 0)
        + (input.attachments?.payloads.reduce((n, payload) => n + payload.size, 0) ?? 0),
      ...(input.attachments ? { payloads: input.attachments.payloads } : {}),
      children: plan.children.map(child => ({ childId: child.childId, deliveryId: child.childId,
        ...(child.request.companionOf ? { allowedDerivations: ['companion-receipt' as const] } : {}),
        destinationJson: canonicalOrigin(child.request.destination), canonicalContentDigest: plan.contentDigest,
        materializations: [{ materializationId: child.materializationId, requestJson: canonicalOrigin(child.request), requestDigest: child.requestDigest }] })) };
    this.#scope.getStore()?.operations.push(operationId);
    if (answering) answer!.preparedId = operationId;
    const operation = { record, admission };
    sealOriginAdmission(operation, this.options.signingKey, now);
    return operation;
  }
  /**
   * The budget for one stage: the caller's value when it is a whole number of milliseconds
   * from 1 to ORIGIN_STAGE_DEADLINE_MAX_MS, otherwise the process default, otherwise the
   * production budget (resolveOriginStageDeadline). A bad value never widens or
   * removes a deadline.
   */
  #stageDeadline(stage: keyof OriginStageDeadlines): number {
    return resolveOriginStageDeadline(stage, this.options.stageDeadlines);
  }
  async #recordEvidence(record: StoredOriginInput): Promise<void> {
    try { await within(this.options.store.putEvidence(record), this.#stageDeadline('storeEvidenceMs')); return; } catch { /* Inert evidence only; a late commit cannot send. */ }
    try { await within(this.options.spoolEvidence(record), this.#stageDeadline('spoolEvidenceMs')); return; } catch { /* Distinct local path can share the same physical disk. */ }
    if (this.options.peerEvidence) {
      try { await within(this.options.peerEvidence(record), this.#stageDeadline('peerEvidenceMs')); return; } catch { /* Peer evidence is inert; all failures hold below. */ }
    }
    throw new TelegramOriginHoldError('all-durable-recording-sinks-unavailable');
  }
  #hold(operation: OriginPreparedBotOperation, reason: string, retrySoon = false): never {
    this.pruneExpiredHolds();
    const id = operation.record.operationId;
    if (!this.#held.has(id)) {
      if (this.#held.size >= this.#limits.maxActiveOperations || this.#heldBytes + operation.admission.payloadBytes > this.#limits.maxActivePayloadBytes) {
        this.options.onHold({ operationId: id, reason: 'held-payload-capacity-unavailable', producerKind: operation.record.producerKind, operationKind: operation.record.operationKind, destination: operation.record.destination });
        throw new TelegramOriginHoldError('held-payload-capacity-unavailable', id);
      }
      this.#heldBytes += operation.admission.payloadBytes;
      this.#held.set(id, { reason, since: this.#now(), operation: structuredClone(operation) });
    } else this.#held.get(id)!.reason = reason;
    // A boundary refusal for the lease is the same fact `lease-not-held` records one gate earlier: both enter the
    // sticky set so the §2(b) hand-back bound does not depend on which gate noticed first.
    if ((reason === 'lease-not-held' || ORIGIN_LEASE_REFUSAL_REASONS.includes(reason)) && this.#leaseHeldIds.size < 10_000) this.#leaseHeldIds.add(id);
    this.options.onHold({ operationId: id, reason, producerKind: operation.record.producerKind, operationKind: operation.record.operationKind, destination: operation.record.destination,
      deadlineAt: operation.admission.deadlineAt, ...(retrySoon ? { retrySoon: true as const } : {}) });
    throw new TelegramOriginHoldError(reason, id);
  }
  /** §4.2 — a refused destination is one of two facts: a foreign chat
   * (`destination-not-authorized`, never forwarded or notified) or a chat this
   * machine may address but cannot serve right now because it does not hold the
   * lease (`lease-not-held`). The second is recorded durably through the
   * existing operation-state writer so a restart, a status read and the
   * recovery tick all see the same reason. */
  async #holdUnauthorized(operation: OriginPreparedBotOperation): Promise<never> {
    if (!this.options.holdsLease || this.options.holdsLease()) return this.#hold(operation, 'destination-not-authorized');
    try { await this.options.store.recordOperationState({ operationId: operation.record.operationId, state: 'held', holdReason: 'lease-not-held' }); }
    catch { /* The in-memory hold below still carries the reason; the durable row keeps its prior state. */ }
    return this.#hold(operation, 'lease-not-held');
  }
  static readonly RECOVERABLE_HOLD_REASONS: readonly string[] = Object.freeze(['all-durable-recording-sinks-unavailable', 'execution-admission-unavailable', 'destination-not-authorized', 'lease-not-held']);
  /** Bounded recovery candidates. Unknown acceptance never enters this list.
   * During a total storage outage these bytes are memory-only; expose that
   * limitation rather than pretending a successful durable queue admission.
   */
  /** held-and-startup-parked-send-release §2 — the in-memory hold reason for an operation, if any. */
  heldReason(operationId: string): string | null { return this.#held.get(operationId)?.reason ?? null; }
  /** Sticky: true once this process held the operation for `lease-not-held`, even if a later hold
   * replaced the reason (a failed admit re-holds it as `execution-admission-unavailable`). */
  wasLeaseHeldInMemory(operationId: string): boolean {
    if (this.#leaseHeldIds.has(operationId)) return true;
    const reason = this.heldReason(operationId);
    return reason === 'lease-not-held' || (reason !== null && ORIGIN_LEASE_REFUSAL_REASONS.includes(reason));
  }
  /** lease-freshness-lapse-retry — the operations still held in memory for one of `reasons`. */
  heldOperationIdsByReason(reasons: readonly string[]): string[] {
    return [...this.#held].filter(([, held]) => reasons.includes(held.reason)).map(([id]) => id);
  }
  readonly #leaseHeldIds = new Set<string>();
  heldOperations(limit = 10): OriginPreparedBotOperation[] {
    this.pruneExpiredHolds();
    const result: OriginPreparedBotOperation[] = [];
    const selected: Array<[string, { reason: string; since: number; operation: OriginPreparedBotOperation | null }]> = [];
    for (const [id, held] of this.#held) {
      if (held.operation && TelegramOriginService.RECOVERABLE_HOLD_REASONS.includes(held.reason)) {
        result.push(structuredClone(held.operation));
        selected.push([id, held]);
        if (result.length >= Math.max(1, Math.min(100, limit))) break;
      }
    }
    // The same first ten unavailable payloads must not starve later work.
    for (const [id, held] of selected) { this.#held.delete(id); this.#held.set(id, held); }
    return result;
  }
  private pruneExpiredHolds(): void {
    for (const [id, held] of this.#held) {
      if (!held.operation || held.operation.admission.deadlineAt > this.#now()) continue;
      this.#heldBytes -= held.operation.admission.payloadBytes;
      this.#held.delete(id); this.#expiredHoldTotal++;
      this.#expiredHolds.set(id, { reason: 'expired-unresolved', since: held.since, expiredAt: held.operation.admission.deadlineAt });
      if (this.#expiredHolds.size > 1000) this.#expiredHolds.delete(this.#expiredHolds.keys().next().value!);
    }
  }
  expiredHeldStatus() {
    return { totalSinceBoot: this.#expiredHoldTotal, retained: [...this.#expiredHolds].map(([operationId, value]) => ({ operationId, ...value })),
      retention: 'last-1000-this-process' as const };
  }
  heldStatus() {
    return [...this.#held].map(([operationId, held]) => ({ operationId, reason: held.reason, since: held.since,
      payloadRetainedInMemory: held.operation !== null, deadlineAt: held.operation?.admission.deadlineAt ?? null }));
  }
  async admit(operation: OriginPreparedBotOperation): Promise<void> {
    if (!validOriginAdmission(operation)) throw new TelegramOriginHoldError('sealed-admission-mismatch', operation.record.operationId);
    await this.recordIntent(operation);
    try {
      const record = operation.record;
      const attestingMachine = record.producerKind === 'imported-legacy' ? record.importedByMachineId : record.originMachineId;
      if (attestingMachine === this.options.identity.originMachineId) {
        if (this.options.authorizeOrigin && !await this.options.authorizeOrigin(record)) return this.#hold(operation, 'origin-authority-unavailable');
        const key = { ...this.options.signingKey, machineId: attestingMachine, agentId: record.agentId,
          publicKey: createPublicKey(this.options.signingKey.privateKey).export({ type: 'spki', format: 'pem' }).toString(),
          validFrom: null, validUntil: null, revokedAt: null };
        const verified = verifyOriginAttestation(record, key, { machineId: attestingMachine, agentId: record.agentId }, this.#now());
        if (!verified.valid) return this.#hold(operation, verified.reason);
        await within(this.options.store.putVerifiedEvidence({ record: operation.admission.record,
          verification: { envelopeDigest: operation.admission.record.envelopeDigest, verifierMachineId: attestingMachine,
            keyId: key.keyId, keyEpoch: key.keyEpoch, keyFingerprint: wireDigest(key.publicKey), verifiedAt: verified.verifiedAt,
            keyStatusAtAcceptance: 'active' } }), this.#stageDeadline('verifiedEvidenceMs'));
      }
      const answer = this.#scope.getStore()?.advisoryAnswer;
      if (answer && answer.preparedId === operation.record.operationId && !answer.settled) {
        // native-conversation-forwarded-advisory item 5 — the original is withdrawn before anything is sent:
        // ONE transaction retires the held row and admits this replacement. Refused = nothing admitted.
        // A supersede that failed or timed out is NOT a recoverable memory hold: a replay outside this
        // request would admit the replacement plainly while the original stays answerable (two sends).
        // If it committed late, the durable replacement is recovered once; if not, nothing was admitted.
        let replaced: boolean;
        try {
          replaced = this.options.store.supersedeWithAdmission
            ? await within(this.options.store.supersedeWithAdmission({ operationId: answer.originalId, admission: operation.admission, holdReason: null, holdDetail: null,
              replacementState: 'admitted', firstPreparedAt: answer.firstPreparedAt }), this.#stageDeadline('admitMs'))
            : false;
        } catch { throw new TelegramOriginHoldError('advisory-answer-unrecorded', operation.record.operationId, 'held'); }
        if (!replaced) { this.settleAdvisoryAnswer('closed'); throw new AdvisoryAnswerClosedError(answer.originalId); }
        this.settleAdvisoryAnswer('superseded');
        return;
      }
      const replaces = this.#scope.getStore()?.replaces;
      if (replaces && !replaces.settled) return await this.replaceResting(operation);
      await within(this.options.store.admit(operation.admission), this.#stageDeadline('admitMs'));
    }
    catch (error) {
      if (error instanceof AdvisoryAnswerClosedError || error instanceof RestingClosedError || (error instanceof TelegramOriginHoldError && error.reason === 'advisory-answer-unrecorded')) throw error;
      return this.#hold(operation, 'execution-admission-unavailable');
    }
  }
  /** Tokenless origins retain evidence only. The authenticated destination
   * credential owner must independently admit the sealed plan to its outbox. */
  async recordIntent(operation: OriginPreparedBotOperation): Promise<void> {
    try { await this.#recordEvidence(operation.admission.record); }
    catch { return this.#hold(operation, 'all-durable-recording-sinks-unavailable'); }
  }
  /** Recovery leaves a send alone while its own first pass is still running. Its
   * policy review can take seconds, and a tick landing inside that window could
   * otherwise judge a reply overtaken and retire it before it was ever tried. */
  isFirstSendRunning(operationId: string): boolean { return this.#firstSendsRunning.has(operationId); }
  async runFirstSend<T>(operationId: string, work: () => Promise<T>): Promise<T> {
    this.#firstSendsRunning.add(operationId);
    try { return await work(); } finally { this.#firstSendsRunning.delete(operationId); }
  }
  async sendBot(input: { method: string; accountId: string; params: BotParameters; attachments?: import('./OriginMultipart.js').PreparedOriginAttachments },
    network: OriginBotTransport): Promise<Response> {
    const operation = this.prepareBot(input);
    return this.runFirstSend(operation.record.operationId, async () => { let stage: ExecutionStage = 'logical-send-lookup'; try {
      if (this.#scope.getStore()?.logicalSendKey) {
        if (!this.options.store.getOperation) throw new TelegramOriginHoldError('logical-send-index-unavailable', operation.record.operationId);
        const existing = await this.options.store.getOperation(operation.record.operationId);
        if (existing) {
          const original = JSON.parse(existing.record.envelopeJson) as TelegramOriginRecord;
          if (original.originMachineId !== operation.record.originMachineId || original.agentId !== operation.record.agentId ||
            original.producerId !== operation.record.producerId || original.operationKind !== operation.record.operationKind ||
            original.contentDigest !== operation.record.contentDigest || canonicalOrigin(original.destination) !== canonicalOrigin(operation.record.destination)) {
            // The old operation's receipt must not resolve a different body.
            throw new TelegramOriginHoldError('logical-send-content-conflict');
          }
          if (existing.operation?.state === 'accepted' && existing.children.length > 0 && existing.children.every(child => child.state === 'accepted')) {
            const primary = existing.children.filter(child => !original.childLinks?.find(link => link.childId === child.childId)?.companionOf).at(-1);
            const receipt = primary && existing.attempts.find(attempt => attempt.childId === primary.childId && attempt.outcome === 'accepted')?.receiptJson;
            if (receipt && existing.children.every(child => existing.attempts.some(attempt => attempt.childId === child.childId && attempt.outcome === 'accepted' && attempt.receiptJson))) {
              const response = replayBotReceipt(JSON.parse(receipt) as OriginBotReceipt);
              response.headers.set('X-Instar-Origin-Id', original.originId);
              return response;
            }
          }
          if (existing.operation?.state === 'suppressed' && existing.operation.holdReason === 'quiet-notification-recorded') {
            const quietId = (existing.operation.holdDetail as { quietId?: unknown } | null)?.quietId;
            if (typeof quietId === 'string') throw new QuietRecordedError({ delivered: false, recorded: true, quietId });
          }
          throw new TelegramOriginHoldError('original-operation-unresolved', operation.record.operationId,
            existing.operation?.state === 'outcome-unknown' ? 'outcome-unknown' : 'held');
        }
      }
      stage = 'bind-revision';
      await this.bindRevision(operation);
      stage = 'admit';
      await this.admit(operation);
      stage = 'rest';
      await this.rest(operation);
      stage = 'execute';
      return await this.executePreparedBot(operation, network);
    } catch (error) {
      if (error instanceof QuietRecordedError || error instanceof TelegramOriginHoldError) throw error;
      // Name where it failed before holding: this catch covers any unexpected failure, and without
      // this line the operator sees only an unknown outcome (two operator sends on 12 Dec 2026 left
      // no cause at all). Only fixed labels are logged, never error text, which may echo private
      // message content. The hold itself is unchanged.
      console.warn(`[telegram-origin] origin-execution-state-unavailable: held ${operation.record.operationId} at ${stage} (${executionFailureCategory(error)})`);
      return this.#hold(operation, 'origin-execution-state-unavailable');
    } });
  }
  /** S2251 — an update nobody asked for is held with its planned time instead of being sent now. It is
   * no failure: it does not enter the in-memory hold list. When it cannot be recorded, it goes at once. */
  private async rest(operation: OriginPreparedBotOperation): Promise<void> {
    const scope = this.#scope.getStore(), rest = scope?.rest;
    if (!scope || !rest || !this.options.store.restAdmission) return;
    scope.rest = undefined;
    const { record } = operation;
    let rested = false;
    try {
      rested = await within(this.options.store.restAdmission({ operationId: record.operationId, until: rest.until, checkPassed: scope.policyReviewed === true,
        detail: restingDetail(record, record.destination.chatId ?? '', rest, record.executionOwnerMachineId ?? null, this.#now()) as unknown as Record<string, unknown> }), this.#stageDeadline('admitMs'));
    } catch { /* A step that was recorded late keeps its place: the claim below then finds it held and sends nothing now. */ }
    if (!rested) return;
    this.options.onRested?.();
    const held = new TelegramOriginHoldError('lease-not-held', record.operationId, 'held');
    held.goesOutAt = rest.until;
    throw held;
  }
  async bindRevision(operation: OriginPreparedBotOperation): Promise<void> {
    const destination = operation.record.destination;
    if (!destination.messageId || !operation.record.operationKind.toLowerCase().includes('edit')) return;
    let revisionOf: string | null = null;
    try {
      const page = await this.options.store.listOrigins({ limit: 1, transport: destination.transport,
        accountId: destination.accountId, chatId: destination.chatId ?? undefined,
        topicId: destination.topicId ?? undefined, messageId: destination.messageId });
      revisionOf = page.records[0]?.record.originId ?? null;
    } catch { /* An unavailable creator remains explicitly unknown; never invent or replace it. */ }
    const { attestation: _old, ...unsigned } = operation.record;
    operation.record = { ...unsigned, revisionOf, attestation: attestOrigin({ ...unsigned, revisionOf }, this.options.signingKey, this.#now()) };
    const envelopeJson = canonicalOrigin(operation.record);
    operation.admission.record.envelopeJson = envelopeJson;
    operation.admission.record.envelopeDigest = wireDigest(envelopeJson);
  }
  /** Shared last-hop policy for Bot API, typed browser writes, and their recovery. */
  completeNotification(record: TelegramOriginRecord): void {
    if (!record.notification?.inboundMirror && (record.notification?.origin === 'verified-reply' || record.notification?.category === 'command-response')) this.notificationGate?.markAnswered(record.notification?.contextTopicId ?? this.notificationTopicId(record.destination.chatId, record.destination.topicId));
  }
  async classifyPreparedNotification(operation: OriginPreparedBotOperation, stored: OriginAuditRecord): Promise<void> {
    if (stored.operation?.state === 'suppressed' && stored.operation.holdReason === 'quiet-notification-recorded') {
      const quietId = stored.operation.holdDetail?.quietId;
      if (typeof quietId === 'string') throw new QuietRecordedError({ delivered: false, recorded: true, quietId });
    }
    // A durable quiet disposition is terminal. Recovery and mesh delivery both
    // pass here, so neither can resurrect a suppressed automated notice.
    if (this.notificationGate && !/(^|\.)edit/.test(operation.record.operationKind) && !stored.children.some(child => child.state === 'accepted')) {
      const topicId = operation.record.notification?.contextTopicId ?? this.notificationTopicId(operation.record.destination.chatId, operation.record.destination.topicId);
      let envelope = operation.record.notification;
      // Older signed records retain the reply floor for genuine session authors.
      // An imported row keeps it only when its sealed record names the session
      // recovery attributed it to; an unattributed import never gains it here.
      const sessionReply = !this.notificationJobSession(operation.record.sessionId)
        && !(operation.record.producerKind === 'imported-legacy' && operation.record.sessionId === null)
        && (envelope?.origin === 'verified-reply' || !envelope && operation.record.producerKind === 'session');
      if (sessionReply) envelope = verifiedReplyEnvelope('origin-session');
      else if (envelope?.origin === 'verified-reply') envelope = { ...envelope, origin: 'automated', category: 'job-status' };
      if (envelope && operation.record.originMachineId !== this.options.identity.originMachineId) envelope = { ...envelope, relayedOrigin: true };
      // Restore the local capability after tagging peer provenance.
      if (sessionReply) envelope = verifiedReplyEnvelope('relayed-origin-session');
      else envelope = this.restoreJobEnvelope(operation.record, envelope);
      const request = parseOriginJson(operation.admission.children[0]?.materializations[0]?.requestJson ?? '{}') as { policy?: { text?: string }; body?: string };
      const body = JSON.parse(request.body ?? '{}') as { text?: string; caption?: string };
      const routed = await this.notificationGate.route(topicId, request.policy?.text ?? body.text ?? body.caption ?? '', envelope, operation.record.operationId);
      if (routed.receipt) {
        if (!await this.options.store.recordOperationState({ operationId: operation.record.operationId, state: 'suppressed',
          holdReason: 'quiet-notification-recorded', holdDetail: { quietId: routed.receipt.quietId } })) {
          throw new TelegramOriginHoldError('quiet-disposition-unrecorded', operation.record.operationId);
        }
        this.forgetTerminalHold(operation.record.operationId);
        throw new QuietRecordedError(routed.receipt);
      }
    }
  }
  async executePreparedBot(operation: OriginPreparedBotOperation,
    network: OriginBotTransport): Promise<Response> {
    // Detach caller-owned input before any await. The stored claim below must
    // match this same snapshot, including every materialization's exact bytes.
    operation = structuredClone(operation);
    if (operation.record.executionOwnerMachineId !== this.options.identity.originMachineId) {
      throw new TelegramOriginHoldError('execution-owner-mismatch', operation.record.operationId);
    }
    const plannedChildren = operation.admission.children.map(child => ({ childId: child.childId,
      materializationId: child.materializations[0]?.materializationId,
      request: parseOriginJson(child.materializations[0]?.requestJson ?? 'null'),
      requestDigest: child.materializations[0]?.requestDigest }));
    if (originDigest(plannedChildren) !== operation.record.planDigest) return this.#hold(operation, 'sealed-plan-mismatch');
    const stored = await this.options.store.getOrigin(operation.record.originId);
    if (!stored || stored.record.envelopeJson !== canonicalOrigin(operation.record) ||
      stored.operation?.operationId !== operation.record.operationId) return this.#hold(operation, 'stored-origin-mismatch');
    await this.classifyPreparedNotification(operation, stored);
    if (stored.children.some(child => child.state !== 'accepted')) await this.reviewPreparedSendPolicy(operation);
    // Any platform acceptance (stored or in this run) keeps the reservation:
    // part of this content may be visible to the user.
    let platformAccepted = stored.children.some(child => child.state === 'accepted');
    // The claim token under which THIS execution holds the content reservation.
    let reservedBy: string | null = null;
    // The platform accepted every child, even if a local receipt write failed:
    // an observed acceptance is a delivery for dedup purposes.
    let acceptedAll = false;
    let last: Response | null = null;
    try {
      for (const child of operation.admission.children) {
        let materialization = child.materializations[0];
        let request = parseOriginJson(materialization.requestJson) as unknown as SealedBotRequest;
        Object.freeze(request.destination);
        Object.freeze(request);
        if (wireDigest(materialization.requestJson) !== materialization.requestDigest || canonicalOrigin(request.destination) !== child.destinationJson ||
          request.accountId !== operation.record.destination.accountId) return this.#hold(operation, 'sealed-request-mismatch');
        const existing = stored.children.find(row => row.childId === child.childId);
        if (existing?.state === 'accepted') {
          const receiptJson = stored.attempts.find(a => a.childId === child.childId && a.outcome === 'accepted')?.receiptJson;
          if (!receiptJson) return this.#hold(operation, 'accepted-child-receipt-unavailable');
          if (!request.companionOf) last = replayBotReceipt(JSON.parse(receiptJson) as OriginBotReceipt);
          continue;
        }
        if (request.companionOf) {
          materialization = await bindBotCompanion(this.options.store, operation, child, request);
          request = parseOriginJson(materialization.requestJson) as unknown as SealedBotRequest;
          Object.freeze(request.destination); Object.freeze(request);
        }
        if (operation.record.producerKind === 'imported-legacy') {
          if (!this.options.reviewLegacyRecovery) return this.#hold(operation, 'legacy-review-unavailable');
          const body = JSON.parse(request.body);
          if (!await this.options.reviewLegacyRecovery(String(body.text ?? ''))) return this.#hold(operation, 'legacy-review-rejected');
        }
        if (!await this.options.authorize(request)) return this.#holdUnauthorized(operation);
        await this.authorizeOriginDispatch(operation.record);
        this.authorizeSendPolicyDispatch(operation.record);
        let prepared: Awaited<ReturnType<NonNullable<OriginBotTransport['prepare']>>> | undefined;
        try { prepared = await network.prepare?.(request); }
        catch (error) { if (error instanceof OriginCapacityUnavailable) return this.#hold(operation, error.message); throw error; }
        const claim = await this.options.store.claim({ childId: child.childId, materializationId: materialization.materializationId,
          ownerBootId: this.options.ownerBootId, leaseMs: 60_000 });
        if (claim.status !== 'claimed') return this.#hold(operation, `outbox-${claim.reason}`);
        if (claim.child.originId !== operation.record.originId || claim.child.operationId !== operation.record.operationId || claim.child.materialization.requestJson !== materialization.requestJson) return this.#hold(operation, 'claim-request-mismatch');
        // Reserve only under the exclusive claim: a contender that lost the
        // claim never touches the winner's reservation.
        await this.reservePreparedContent(operation, claim.child.claimToken, async () => {
          prepared?.cancel();
          await this.options.store.releaseUndispatchedClaim?.({ ...claim.child, detail: 'content-reservation-held' });
        });
        reservedBy = claim.child.claimToken;
        // Ownership may be revoked while the durable claim transaction runs.
        if (!await this.options.authorize(request)) return this.#holdUnauthorized(operation);
        this.authorizeSendPolicyDispatch(operation.record);
        if (prepared && !prepared.valid()) {
          prepared.cancel();
          await this.options.store.releaseUndispatchedClaim?.(claim.child);
          // The commonest capacity hold measured on 2026-09-21 (incident_wedge_sentinel_1ms_tick_telegram_holds);
          // it writes no outcome row, so this line is its only record.
          console.warn(`[telegram-origin] credential-capacity-unavailable: start permit expired before send for ${operation.record.operationId}`);
          return this.#hold(operation, 'credential-capacity-unavailable');
        }
        if (!await this.options.store.markDispatched(claim.child)) return this.#hold(operation, 'stale-dispatch-fence');
        await this.authorizeOriginDispatch(operation.record);
        this.authorizeSendPolicyDispatch(operation.record);
        let response: Response;
        try { response = prepared ? await prepared.send() : await network(Object.freeze(request)); }
        catch (error) {
          const localRefusal = consumeOriginLocalRefusal(error, request);
          if (localRefusal || error instanceof OriginTransportCancelledBeforeNetwork || error instanceof OriginTransportUnsent) {
            // lease-freshness-lapse-retry — the reason names what the refusing evaluation observed, never an
            // inferred cause: the lease reasons only when the capacity's cause was `lease-not-held`.
            const reason = localRefusal ? originLocalRefusalReason(error)
              : error instanceof OriginTransportUnsent ? 'telegram-connect-failed' : 'telegram-request-cancelled-before-network';
            const leaseRefusal = localRefusal && ORIGIN_LEASE_REFUSAL_REASONS.includes(reason);
            const capacityCause = localRefusal && !leaseRefusal ? originCapacityRefusalCause(error) : null;
            const clearsSoon = capacityCause !== null && capacityCause !== 'unexplained' && ORIGIN_CAPACITY_CLEARS_SOON.includes(capacityCause);
            if (capacityCause !== null) {
              // One line per capacity refusal: the operation id and the refusing evaluation's cause. No token, no chat, no text.
              console.warn(`[telegram-origin] ${reason} (${capacityCause}): held ${operation.record.operationId} at the network boundary — retried in ${clearsSoon ? 'about 2 s' : 'about 30 s'}`);
            }
            if (error instanceof OriginTransportUnsent) {
              console.warn(`[telegram-origin] connect failed before request for ${operation.record.operationId}: ${error.code}`);
            }
            if (leaseRefusal) {
              // One line per lease refusal: the operation id, the coordinator's verdict and two durations. No token, no chat, no text.
              const freshness = error instanceof OriginCapacityUnavailable ? error.refusal?.leaseFreshness ?? null : null;
              const measured = freshness
                ? `lease verdict ${freshness.verdict}, ${freshness.msSinceConfirmedRenewal === null ? "no confirmed lease renewal in this process" : `${freshness.msSinceConfirmedRenewal} ms since the last confirmed lease renewal`} (lease lifetime ${freshness.ttlMs} ms)`
                : 'lease verdict unknown, renewal gap unknown';
              console.warn(`[telegram-origin] ${reason}: held ${operation.record.operationId} at the network boundary; ${measured} — retried within seconds once the lease is held again`);
            }
            // Only a request-bound proof from the egress closure returns budget.
            // A crash without that proof remains uncertain on recovery.
            const nextAttemptAt = leaseRefusal || clearsSoon
              ? nextOriginLeaseLapse(this.#now(), operation.admission.deadlineAt)
              : localRefusal
              ? nextOriginLocalRefusal(this.#now(), operation.admission.deadlineAt)
              : nextOriginKnownFailure({ attempt: claim.child.attemptNumber,
              maxAttempts: operation.admission.maxAttempts, deadlineAt: operation.admission.deadlineAt, now: this.#now() });
            await this.options.store.recordOutcome({ ...claim.child, outcome: 'known-failed', reason,
              ...(localRefusal ? { localRefusal: true } : {}),
              ...(nextAttemptAt === undefined ? {} : { nextAttemptAt }) });
            return this.#hold(operation, reason, clearsSoon && nextAttemptAt !== undefined);
          }
          // The reason stays the stable class name; the network error itself is
          // written to the log so the cause of an unknown outcome is never invisible.
          console.warn(`[telegram-origin] send outcome unknown for ${operation.record.operationId}: ${describeTransportFailure(error)}`);
          await this.#outcomeUnknown(operation, claim.child, 'transport-acceptance-unknown');
          throw new TelegramOriginHoldError('transport-acceptance-unknown', operation.record.operationId, 'outcome-unknown');
        }
        type BotResponse = { ok?: boolean; result?: unknown; error_code?: unknown; description?: unknown; parameters?: { retry_after?: unknown } };
        let parsed: BotResponse | null = null;
        try { parsed = JSON.parse(await response.clone().text()) as BotResponse; } catch { /* No concrete receipt; never infer success from HTTP alone. */ }
        const receipt = correlateBotReceipt(request, parsed?.result, this.#now());
        if (response.ok && parsed?.ok === true) platformAccepted = true;
        if (response.ok && parsed?.ok === true && receipt) {
          acceptedAll = child === operation.admission.children.at(-1);
          let saved: OutcomeWriteResult;
          try { saved = await this.options.store.recordOutcome({ ...claim.child, outcome: 'accepted', receiptJson: canonicalOrigin(receipt) }); }
          catch { throw this.#acceptedUnrecorded(operation, claim.child, receipt); }
          if (!saved.recorded) throw this.#acceptedUnrecorded(operation, claim.child, receipt);
          if (!request.companionOf) last = response;
        } else if (response.status >= 400 && response.status < 500 && parsed?.ok === false) {
          const retryAfter = parsed.parameters?.retry_after;
          const nextAttemptAt = response.status === 429 ? nextOriginKnownFailure({ attempt: claim.child.attemptNumber,
            maxAttempts: operation.admission.maxAttempts, deadlineAt: operation.admission.deadlineAt, now: this.#now(),
            minimumDelayMs: Number.isSafeInteger(retryAfter) && Number(retryAfter) > 0 ? Number(retryAfter) * 1000 : 0 }) : undefined;
          const saved = await this.options.store.recordOutcome({ ...claim.child, outcome: 'known-failed', reason: `telegram-${response.status}`,
            ...(nextAttemptAt === undefined ? {} : { nextAttemptAt }) });
          const error = new TelegramOriginHoldError(`telegram-${response.status}`, operation.record.operationId, 'known-failed');
          if (response.status === 400) error.topicRefusal = classifyTopicSendError(String(parsed.description ?? '')) ?? undefined;
          // Telegram's own description is the only record of WHY a send was refused; without it a run of
          // telegram-400 refusals in one topic (2026-11-27, topic 2) could not be diagnosed from any log.
          console.warn(`[telegram-origin] Telegram refused ${operation.record.operationId} (${request.method}, status ${response.status}): ${describeTelegramRefusal(parsed?.description)}; request ${describeRequestShape(request.body)}`);
          if (saved.recorded) recordTelegramEditRejection(error, response.status, parsed, {
            method: request.method, accountId: request.accountId, params: JSON.parse(request.body),
          });
          throw error;
        } else {
          const partial = response.ok && parsed?.ok === true ? correlatePartialBotReceipt(request, parsed.result, this.#now()) : null;
          const reason = partial ? 'partial-platform-receipt' : 'response-without-correlated-receipt';
          await this.#outcomeUnknown(operation, claim.child, reason, partial ?? undefined);
          throw new TelegramOriginHoldError(reason, operation.record.operationId, 'outcome-unknown');
        }
      }
      if (!last) return this.#hold(operation, 'empty-prepared-plan');
    } catch (error) {
      if (acceptedAll) await this.completePreparedContent(operation);
      else if (reservedBy && !platformAccepted) await this.releasePreparedContent(operation, reservedBy);
      throw error;
    }
    await this.completePreparedContent(operation);
    this.completeNotification(operation.record);
    const held = this.#held.get(operation.record.operationId);
    if (held?.operation) this.#heldBytes -= held.operation.admission.payloadBytes;
    this.#held.delete(operation.record.operationId);
    // lease-freshness-lapse-retry — delivery bound to the recorded receipt: every accepted outcome above returned
    // `recorded: true` (an unrecorded one threw). Observability only; a listener failure never changes the result.
    try { this.options.onDelivered?.({ operationId: operation.record.operationId, deliveredAt: this.#now() }); }
    catch (listenerError) { console.warn('[telegram-origin] delivery listener failed', listenerError instanceof Error ? listenerError.name : 'unknown-error'); }
    const headers = new Headers(last.headers); headers.set('X-Instar-Origin-Id', operation.record.originId);
    return new Response(last.body, { status: last.status, statusText: last.statusText, headers });
  }
  async recordSuppressed(input: { method: string; accountId: string; params: BotParameters }, reason: string): Promise<string> {
    const operation = this.prepareBot(input);
    await this.admit(operation);
    await this.options.store.recordOperationState({ operationId: operation.record.operationId, state: 'suppressed', holdReason: 'recorded-by-caller',
      ...(reason ? { holdDetail: { callerReason: reason } } : {}) });
    return operation.record.originId;
  }
  /**
   * Telegram accepted (its receipt names the message) but the store refused or
   * failed the write. The message WAS delivered, so this is never "outcome
   * unknown": capture the receipt in the fallback record for the recovery tick
   * to fold back in, and tell the caller plainly so it does not resend.
   */
  #acceptedUnrecorded(operation: OriginPreparedBotOperation, child: ClaimedChild, receipt: OriginBotReceipt): TelegramOriginHoldError {
    const receiptJson = canonicalOrigin(receipt);
    let fallbackRecorded = false;
    try {
      if (this.options.unrecordedReceipts) {
        this.options.unrecordedReceipts.append({ operationId: operation.record.operationId, originId: operation.record.originId,
          childId: child.childId, attemptId: child.attemptId, receiptJson, messageId: receipt.messageId,
          chatId: receipt.chatId, topicId: receipt.topicId, at: this.#now() });
        fallbackRecorded = true;
      }
    } catch { /* the disk refused too: the caller is still told Telegram accepted it */ }
    return new TelegramOriginHoldError('receipt-persistence-unavailable', operation.record.operationId, 'accepted-unrecorded',
      { messageId: receipt.messageId, topicId: receipt.topicId, fallbackRecorded });
  }
  async #outcomeUnknown(operation: OriginPreparedBotOperation, fence: ClaimFence, reason: string, receipt?: OriginBotReceipt): Promise<void> {
    try { await this.options.store.recordOutcome({ ...fence, outcome: 'outcome-unknown', reason,
      ...(receipt ? { receiptJson: canonicalOrigin(receipt) } : {}) }); }
    catch {
      const previous = this.#held.get(operation.record.operationId);
      if (previous?.operation) this.#heldBytes -= previous.operation.admission.payloadBytes;
      if (previous || this.#held.size < this.#limits.maxActiveOperations) {
        this.#held.set(operation.record.operationId, { reason: 'receipt-store-unavailable', since: this.#now(), operation: null });
      }
    }
    if (operation.record.producerKind === 'session') this.options.onHold({ operationId: operation.record.operationId,
      reason, producerKind: 'session', operationKind: operation.record.operationKind, destination: operation.record.destination });
    this.requestDiagnosis(operation.record.originId, reason);
  }
  requestDiagnosis(originId: string, reason: string): void {
    const diagnoseUnknown = this.options.diagnoseUnknown;
    if (diagnoseUnknown && !this.#diagnosed.has(originId) && this.#diagnosed.size < 32) {
      this.#diagnosed.add(originId);
      void (async () => {
        const consult = () => {
          const controller = new AbortController();
          return within(diagnoseUnknown(originId, reason, controller.signal), 30_000, controller);
        };
        if (this.options.diagnosticMode === 'delegate') {
          await consult();
          return; // The receiving supervisor owns the single durable consult.
        }
        if (!await this.options.store.reserveDiagnostic({ originId, reason })) return;
        let diagnosis: string | void;
        try { diagnosis = await consult(); }
        catch { diagnosis = undefined; }
        await this.options.store.completeDiagnostic({ originId,
          ...(typeof diagnosis === 'string' && Buffer.byteLength(diagnosis) <= 8192 ? { diagnosis } : {}) });
      })().catch(() => {
        console.warn('[telegram-origin] diagnostic unavailable; receipt remains unknown');
      }).finally(() => { this.#diagnosed.delete(originId); });
    }
  }
  async metrics(): Promise<OriginMetrics | { sampledAt: number | null; stale: true; coverage: 'unknown'; counts: Record<string, number> | null; liveHeld: number }> {
    try { this.#lastMetrics = await this.options.store.getMetrics(); return this.#lastMetrics; }
    catch { return { sampledAt: this.#lastMetrics?.sampledAt ?? null, stale: true, coverage: 'unknown',
      counts: this.#lastMetrics?.counts ?? null, liveHeld: this.#held.size }; }
  }
}

/** One line naming a failed network call: its message and error code, never a credential. */
/** Where the first send was when an unexpected failure reached the catch-all hold. */
export type ExecutionStage = 'logical-send-lookup' | 'bind-revision' | 'admit' | 'rest' | 'execute';

/**
 * A fixed category for an unexpected failure. It never reads the error's name, message, cause,
 * stack or code, and never converts the thrown value to a string (that can throw, or echo private
 * message text), so it cannot fail and cannot leak.
 */
export function executionFailureCategory(error: unknown): 'type-error' | 'range-error' | 'syntax-error' | 'error' | 'non-error-thrown' {
  if (error instanceof TypeError) return 'type-error';
  if (error instanceof RangeError) return 'range-error';
  if (error instanceof SyntaxError) return 'syntax-error';
  if (error instanceof Error) return 'error';
  return 'non-error-thrown';
}

function describeTransportFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const code = fetchFailureCode(error);
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
  return [message, code ? `code=${code}` : null, cause && cause !== message ? `cause=${cause}` : null]
    .filter(Boolean).join(' ').replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot<redacted>').slice(0, 300);
}

/**
 * Telegram's refusal description for the log: Telegram's own API wording (for example
 * "Bad Request: message thread not found"), bounded to 160 characters, single line, with
 * anything shaped like a bot token redacted. Not a string from our request.
 */
export function describeTelegramRefusal(description: unknown): string {
  if (typeof description !== 'string' || !description.trim()) return 'no description';
  return description.replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot<redacted>').replace(/\d{6,}:[A-Za-z0-9_-]{20,}/g, '<redacted>')
    .replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160);
}

const SHAPE_TEXT_KEYS = new Set(['text', 'caption']);
const SHAPE_ENTITY_KEYS = new Set(['entities', 'caption_entities']);
// String values printed as written: ids, modes and switches only. Every other string shows its length.
const SHAPE_STRING_VALUE_KEYS = new Set(['chat_id', 'from_chat_id', 'message_thread_id', 'direct_messages_topic_id', 'message_id',
  'message_ids', 'inline_message_id', 'parse_mode', 'business_connection_id', 'message_effect_id']);
// Objects whose number and true/false fields are ids and switches, never text: shown one level deep.
const SHAPE_SCALAR_OBJECT_KEYS = new Set(['reply_parameters', 'link_preview_options']);
/**
 * The refused request's shape for the log: every parameter name (cleaned), with text, caption and
 * any string outside a small key allowlist (ids, modes) replaced by its length, entities as
 * type@offset+length, numbers and booleans as their value, reply and link-preview settings one
 * level deep, and any other object or array named only by its type. Never message text.
 */
export function describeRequestShape(body: unknown): string {
  let params: Record<string, unknown>;
  try { params = typeof body === 'string' ? JSON.parse(body) as Record<string, unknown> : {}; }
  catch { return 'unparseable'; } // @silent-fallback-ok: the log names an unparseable body instead of failing the refusal path
  if (!params || typeof params !== 'object' || Array.isArray(params)) return 'unparseable';
  const parts = Object.keys(params).sort().map((rawKey) => {
    const value = params[rawKey];
    const key = rawKey.replace(/[^a-z_]/g, '').slice(0, 32) || '<key>';
    if (SHAPE_TEXT_KEYS.has(key)) return `${key}=<${typeof value === 'string' ? value.length : typeof value}>`;
    if (SHAPE_ENTITY_KEYS.has(key) && Array.isArray(value)) {
      return `${key}=[${value.slice(0, 20).map((e) => {
        if (!e || typeof e !== 'object') return '<invalid>';
        const entity = e as { type?: unknown; offset?: unknown; length?: unknown };
        return `${String(entity.type).replace(/[^a-z_]/g, '').slice(0, 24)}@${Number(entity.offset)}+${Number(entity.length)}`;
      }).join(',')}${value.length > 20 ? ',...' : ''}]`;
    }
    if (SHAPE_SCALAR_OBJECT_KEYS.has(key) && value && typeof value === 'object' && !Array.isArray(value)) {
      const inner = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k.replace(/[^a-z_]/g, '').slice(0, 32)}=${typeof v === 'number' || typeof v === 'boolean' ? v : `<${typeof v}>`}`);
      return `${key}={${inner.join(',')}}`;
    }
    if (typeof value === 'number' || typeof value === 'boolean') return `${key}=${value}`;
    if (typeof value === 'string') {
      return SHAPE_STRING_VALUE_KEYS.has(rawKey) && /^[A-Za-z0-9_@:.-]{1,40}$/.test(value) ? `${key}=${value}` : `${key}=<string:${value.length}>`;
    }
    return `${key}=<${Array.isArray(value) ? 'array' : typeof value}>`;
  });
  return parts.join(' ').slice(0, 600);
}
