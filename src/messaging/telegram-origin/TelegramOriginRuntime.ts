import { QuietRecordedError } from '../NotificationSelectivityGate.js';
import { randomUUID } from 'node:crypto';
import { DegradationReporter } from '../../monitoring/DegradationReporter.js';
import { OriginStore } from './OriginStore.js';
import { OriginSessionRegistry } from './OriginSessionRegistry.js';
import type { OriginSessionBinding, OriginSessionLifecycle } from './OriginSessionRegistry.js';
import { RuntimeOriginObserver } from './RuntimeOriginObserver.js';
import { TelegramOriginService } from './TelegramOriginService.js';
import type { OriginPreparedBotOperation } from './TelegramOriginService.js';
import type { OriginServiceOptions } from './TelegramOriginService.js';
import { TelegramOriginOutageNotifier } from './TelegramOriginOutageNotifier.js';
import type { OutageNoticeState, OutagePolicyProjection } from './TelegramOriginOutageNotifier.js';
import { prepareOriginOutageNotice } from './OriginOutagePreparation.js';
import { registerOriginBot, requirePreparedOriginEgress } from './OriginBotEgress.js';
import { telegramFetch } from '../telegram-egress.js';
import { originMessageHistoryText } from './ForwardedDeliveryHistory.js';
import type { OriginStoreOptions } from './StoreTypes.js';
import { callOriginNotice, listenOriginNotices, originCapacityClient } from './OriginNoticeIpc.js';
import { OriginEgressCapacity, ORIGIN_CAPACITY_WINDOW_MS, ORIGIN_LEASE_REFUSAL_REASONS, CREDENTIAL_CAPACITY_UNAVAILABLE } from './OriginEgressCapacity.js';
import type { OriginCapacityAuthority, LeaseFreshness } from './OriginEgressCapacity.js';
import { LEASE_LAPSE_FALLBACK_LIFETIME_MS, LEASE_LAPSE_RETRY_SCHEDULE_MS } from './OriginRetry.js';
import { parseOriginJson } from './CanonicalOrigin.js';
import type { TelegramOriginRecord } from './types.js';
import type { OriginSendPolicyAuthority } from './OriginSendPolicy.js';
import type { OriginBrowserExecutor } from './OriginBrowserExecutor.js';
import type { BrowserDestination, BrowserJson } from './BrowserTypes.js';
import { OriginPoolAudit } from './OriginPoolAudit.js';
import { assessOriginActivation, type OriginEnrollmentSnapshot } from './OriginActivation.js';
import { verifyHistoricalOriginAttestation } from './OriginAttestation.js';
import type { OriginVerificationKey } from './OriginAttestation.js';
import { OriginUnrecordedReceipts } from './OriginUnrecordedReceipts.js';
import { heldExpiryReportDue } from './TokenlessNoticeBrakes.js';
import { definiteSessionLine, deliveryNoticeFailure, isStaleRelease, lateDeliverySessionBatch, lateLineForParseMode, lateRecoveredReplyNotice, LATE_REPLY_THRESHOLD_MS, ownerUnstatedSessionLine, retirementSessionLine, STALE_HELD_RELEASE_MS, uncertainSessionLine } from './SessionDeliveryNotice.js';
import type { RetireResult, RetirementReason, RetirementRow } from './OriginStoreBackend.js';
import type { DefiniteFailureCause } from './SessionDeliveryNotice.js';
import { LATE_ENTRY_AFTER_MS } from './ReplyEntryWords.js';
import { forwardExpiryArm } from './OriginForwardToHolder.js';
import type { HeldForwardDetail } from './OriginForwardToHolder.js';
import { escapeOriginFooter, originFooter } from './OriginPresentation.js';
import type { HeldOperationRow } from './StoreTypes.js';
import { OriginSendPolicyRefusal, originSendPolicyInput } from './OriginSendPolicy.js';
import type { OriginSendPolicyDecision } from './OriginSendPolicy.js';
import { classifyPolicyRefusal } from './OriginPolicyClassifier.js';
import { advisoryReference, advisorySessionLine, readPolicyVerdict } from './OriginPolicyVerdict.js';
import type { PolicyVerdict } from './OriginPolicyVerdict.js';
import { AUTHOR_ENDED_REASON, REST_WATCH_ROWS, isResting, personWroteLine, restUntil } from './OriginRest.js';
import type { RestSource } from './OriginRest.js';

/** How long an origin keeps full detail in the hot tables; the archive holds it after that. */
const HOT_DETAIL_MS = 7 * 24 * 60 * 60_000;
const DEFAULT_AUDIT_RETENTION_DAYS = 365;
const MIN_AUDIT_RETENTION_DAYS = 30;
const RETENTION_TICK_BUDGET_MS = 500;
const RETENTION_STEP_SLOW_MS = 250;
const RETENTION_STEP_QUICK_MS = 100;
/** The scan raises reader-visible notices; recovery running more often must not raise them faster. */
const SESSION_EXCEPTION_SCAN_INTERVAL_MS = 5 * 60_000;
const RETENTION_BATCHES = { fold: { min: 200, max: 2000 }, compact: { min: 4, max: 32 }, purge: { min: 10, max: 50 } };
/** A mistyped setting must never read as "delete all history". */
export function auditRetentionDays(value: unknown): number {
  return Number.isSafeInteger(value) && (value as number) >= MIN_AUDIT_RETENTION_DAYS ? value as number : DEFAULT_AUDIT_RETENTION_DAYS;
}

export interface TelegramOriginRuntimeOptions {
  storage: OriginStoreOptions;
  identity: OriginServiceOptions['identity'];
  signingKey: OriginServiceOptions['signingKey'];
  bot: { token?: string; accountId: string; chatId?: string };
  additionalBots?: Array<{ token: string; accountId: string; producerId: string }>;
  isSessionLive?: (binding: OriginSessionBinding) => boolean;
  /** Omitted by automation-only processes such as the lifeline. */
  attachSessionLifecycle?: (lifecycle: OriginSessionLifecycle) => void;
  display: OriginServiceOptions['display'];
  authorize: OriginServiceOptions['authorize'];
  wireParams?: OriginServiceOptions['wireParams'];
  authorizeOrigin?: OriginServiceOptions['authorizeOrigin'];
  resolveOriginKey?: (machineId: string, epoch?: number) => OriginVerificationKey | null;
  reviewLegacyRecovery?: OriginServiceOptions['reviewLegacyRecovery'];
  /** A peer's forwarded reply this holder just delivered: record it in this
   * machine's topic history. History only — never a send, never a gate. */
  onForwardedDelivered?: (row: import('./ForwardedDeliveryHistory.js').ForwardedDeliveryRow) => void;
  peerEvidence?: OriginServiceOptions['peerEvidence'];
  diagnoseUnknown: NonNullable<OriginServiceOptions['diagnoseUnknown']>;
  diagnosticMode?: OriginServiceOptions['diagnosticMode'];
  /** Existing operator notification authority; never derive the hub from the held recipient. */
  alertDestinations: () => Array<{ id: string; chatId: string; topicId: string | null }>;
  getAlertPolicy: (destinationId: string) => OutagePolicyProjection | null;
  onNoticeState: (state: OutageNoticeState) => void;
  /** Test seam for the identical worker implementation, built in an isolated directory. */
  workerUrl?: URL;
  noticeProcess?: { role: 'owner' | 'client'; socketPath: string };
  /** Test seam for the quiet interval a new capacity owner waits out before it sends (defaults to
   * ORIGIN_CAPACITY_WINDOW_MS). The server's boot never passes it. */
  capacityQuietMs?: number;
  /** Independently refreshed credential-owner lease, not origin-store health. */
  ownsCapacityLease?: () => boolean;
  /** lease-freshness-lapse-retry — the lease coordinator's one-snapshot verdict and renewal gap. When present it is
   * the capacity's lease read (permission and reason from the same sample) and sizes the retry budget's lifetime.
   * Absent on hosts without a lease coordinator (the Lifeline). */
  leaseFreshness?: () => LeaseFreshness | null;
  /** lease-freshness-lapse-retry — the never-silent send-hold record: `held` when a reply is refused at the boundary
   * for the lease, `delivered` for every completed operation (the store matches by operation id). Assigned late by
   * the server once never-silent is built; absent ⇒ nothing is recorded. Observability only, never a gate. */
  sendHoldIncidents?: {
    held: (input: { operationId: string; reason: string; chatId: string | null; topicId: string | null; heldAt: number; deadlineAt: number }) => void;
    delivered: (input: { operationId: string; deliveredAt: number }) => void;
  };
  /** Test seam for the lease retry steps (defaults to LEASE_LAPSE_RETRY_SCHEDULE_MS). */
  leaseLapseRetryScheduleMs?: ReadonlyArray<number>;
  /** a2a-single-agent-identity §4 — the serving lease. Feeds the service's
   * `lease-not-held` hold reason and the holder-side `submit` check. */
  holdsLease?: () => boolean;
  /** §4.2 — recovery of a held FORWARDED operation (execution owner ≠ self).
   * Wired by the server; absent ⇒ such rows are retained, never executed here. */
  forwardRecovery?: (operation: OriginPreparedBotOperation, row: import('./StoreTypes.js').HeldOperationRow) => Promise<'resolved' | 'sent' | 'settled' | 'retained' | 'skipped' | 'retired'>;
  /** A scheduling hint only. Recovery still checks the current route at dispatch. */
  forwardLeaseRoute?: () => 'self' | 'peer' | 'settling';
  /** standby-durable-forward-without-token §2 — ONE reachability check per recovery pass, before any
   * per-row reservation or attempt. `false` ⇒ every forwarded row is skipped this pass with no
   * write at all (its ladder is NOT advanced: no attempt was made). Absent ⇒ always reachable. */
  forwardTickReachable?: () => Promise<boolean>;
  /** §4.2 — a held forward reached its deadline: report it ONCE, honestly. */
  onHeldForwardExpired?: (row: import('./StoreTypes.js').HeldOperationRow) => Promise<void> | void;
  /** §4.2 — a DIRECT-path `lease-not-held` hold (owner = this machine, no forward
   * detail) was observed for the first time: the server sends the notice/item. */
  onLeaseHoldObserved?: (row: import('./StoreTypes.js').HeldOperationRow) => Promise<void> | void;
  /** Every refresh: the replies this machine holds because it does not lead. `complete` is false when the read filled its page. */
  onHeldRows?: (rows: import('./StoreTypes.js').HeldOperationRow[], complete: boolean) => void;
  /** Mirror a recovered, receipt-confirmed Bot API message into topic history.
   * native-conversation-base §3a item 2 — `firstPreparedAt` and `lateMarkedAt` travel beside `preparedAt`. */
  onRecoveredMessage?: (input: { operationId: string; chatId: string; threadId: number | null; messageId: number; text: string; acceptedAt: number; preparedAt: number; producerKind: string; sessionId?: string | null;
    firstPreparedAt?: number; lateMarkedAt?: number | null }) => Promise<void> | void;
  /** native-conversation-base §3a items 5, 7, 8 — type one line into the running session
   * bound to a reply on THIS machine. True only when the line was injected. */
  injectSessionLine?: (binding: OriginSessionBinding, text: string) => Promise<boolean> | boolean;
  /** The person's message a late reply was written after, from this machine's own log; null when it is not certain. */
  followedMessage?: (destination: { chatId?: string | null; topicId?: string | null }, firstPreparedAt: number) => import('./SessionDeliveryNotice.js').FollowedMessage | null;
  /** S2251 — the setting and the conversation facts that decide whether an update was asked for. Absent: nothing rests. */
  rest?: RestSource;
  /** S2251 — an update rested, its author ended, and the check then only had a hint: send it once with that hint acknowledged. */
  sendForEndedAuthor?: (input: { topicId: number; text: string; detail: Partial<HeldForwardDetail> }) => Promise<unknown>;
  /** §3a item 8 — the hub-only attention item for a reply handed back to its author (once per operation). */
  raiseHandBackItem?: (row: HeldOperationRow, told: boolean) => Promise<void> | void;
  /** A reply still waiting for the machine that sends, half an hour after it was written (once per operation). */
  raiseHeldLate?: (row: HeldOperationRow) => Promise<void> | void;
  /** held-and-startup-parked-send-release §4 — the hub item for retired replies whose author
   * could not be told (one per topic per pass, with a count). */
  raiseRetirementItem?: (input: { topicId: string | null; count: number; cause: 'parked-at-startup' | 'queued-unsent' | 'held-lease' | 'overtaken' | null; reason: RetirementReason;
    uncertain: boolean; operationIds: string[]; mixedCauses?: boolean; writtenAt?: number }) => Promise<void> | void;
  /** Close that item: a newer reply arrived in the conversation. */
  clearRetirementItem?: (topicId: string | null) => Promise<void> | void;
  /** §4 — every retirement, on every path: clear the held-topic item, resolve token-less debt. */
  onRetired?: (input: { operationId: string; topicId: string | null }) => Promise<void> | void;
  /** §3a item 7 — one record-only item per topic (`telegram-origin-unresolved:<topicId>`) while unresolved rows remain. */
  syncUnresolvedTopics?: (counts: ReadonlyMap<string, number>) => Promise<void> | void;
  onSessionDeliveryHeld?: (input: { source: 'live' | 'scan'; operationId: string; reason: string; chatId: string | null; threadId: number | null; state?: string; uncertain?: boolean; preparedAt?: number; firstPreparedAt?: number; acceptedAt?: number | null; outOfOrder?: boolean;
    /** The session that wrote the reply has been told what became of it. */ told?: boolean }) => Promise<void> | void;
  /** Synchronous diagnostics, independent of worker/transport authority. */
  readDetectorHealth?: () => Record<string, unknown>;
}

/** One credential-owner process. Both server and lifeline use this initialization
 * path; the serving/polling lease decides which one may execute, not this object.
 */
export class TelegramOriginRuntime {
  auditVerification(row: import('./StoreTypes.js').OriginAuditRecord) {
    try {
      const record = JSON.parse(row.record.envelopeJson) as TelegramOriginRecord;
      const machineId = record.producerKind === 'imported-legacy' ? record.importedByMachineId : record.originMachineId;
      const key = machineId && record.attestation && this.options.resolveOriginKey?.(machineId, record.attestation.keyEpoch);
      return { ...row, currentVerification: key ? verifyHistoricalOriginAttestation(record, key, row.acceptanceVerification ?? null)
        : { signatureValid: null, keyStatus: 'unknown', signedDuringKnownValidity: 'unknown', acceptedVerifiedAt: row.acceptanceVerification?.verifiedAt ?? null,
          verificationBeforeRevocation: 'unknown' } };
    } catch { return { ...row, currentVerification: { signatureValid: null, keyStatus: 'unknown', signedDuringKnownValidity: 'unknown',
      acceptedVerifiedAt: null, verificationBeforeRevocation: 'unknown' } }; }
  }
  /** Attached to the existing route authority after route initialization. A
   * covered send before attachment is held by the service, never fail-open. */
  attachSendPolicy(authority: OriginSendPolicyAuthority): void { this.service.options.sendPolicy = authority; }
  /** Set by production enrollment, independently of the durable origin worker. */
  enrollment: OriginEnrollmentSnapshot | null = null;
  enrollmentPeerTransport?: import('./OriginProductionEnrollment.js').OriginEnrollmentPeerTransport;
  private retentionRunning = false;
  private retentionAttemptedAt = 0;
  private retentionSucceededAt: number | null = null;
  private retentionUnavailable = false;
  private readonly retentionBatch = { fold: RETENTION_BATCHES.fold.min, compact: RETENTION_BATCHES.compact.min, purge: RETENTION_BATCHES.purge.min };
  poolAudit?: import('./OriginPoolAudit.js').OriginPoolAudit;
  /** native-conversation-base §3b — asks the execution owner for the outcome route. Absent on a machine with no mesh. */
  ownerReader?: import('./OriginOwnerRead.js').OriginOwnerReader;
  readonly browsers = new Map<string, { executor: OriginBrowserExecutor;
    resolvePeer: (destination: BrowserDestination) => Promise<{ [key: string]: BrowserJson }>;
    /** Typed test-group operations (docs/specs/telegram-test-groups.md); Web K profiles only. */
    testGroups?: import('./TelegramTestGroups.js').TelegramTestGroups }>();
  readonly ownerBootId = randomUUID();
  readonly observer = new RuntimeOriginObserver();
  readonly sessions: OriginSessionRegistry;
  readonly service: TelegramOriginService;
  /** Telegram acceptances whose receipt write failed (held-reply outcome lookup). */
  readonly unrecordedReceipts: OriginUnrecordedReceipts;
  readonly notifier: TelegramOriginOutageNotifier;
  readonly capacity: OriginCapacityAuthority;
  private capacityOwner?: OriginEgressCapacity;
  private capacityReadyAt = 0;
  private readonly unregister: () => void;
  private closed = false;
  private lastWorkerReopenAt = 0;
  private recovering = false;
  /** Resolves when the running recovery pass ends (the operator retire waits on it). */
  #passDone: Promise<void> = Promise.resolve();
  #endPass: (() => void) | null = null;
  private beginPass(): void { this.recovering = true; this.#passDone = new Promise(resolve => { this.#endPass = resolve; }); }
  private endPass(): void { this.recovering = false; const end = this.#endPass; this.#endPass = null; end?.(); }
  private importingLegacy = false;
  private stopNoticeIpc?: () => Promise<void>;
  private remoteNotices = new Map<string, OutageNoticeState>();
  /** lease-freshness-lapse-retry — the one armed retry episode (step index into the schedule), if any. */
  #leaseRetry: { timer: ReturnType<typeof setTimeout>; step: number } | null = null;
  /** Wall-clock times of the timer wakes in the current lifetime window (the rolling budget: four per lifetime). */
  #leaseRetryWakes: number[] = [];
  /** How many wakes a timer may spend per lease lifetime, whatever they observed. */
  static readonly LEASE_RETRY_WAKES_PER_LIFETIME = 4;
  private constructor(readonly options: TelegramOriginRuntimeOptions, public store: OriginStore, public spool: OriginStore) {
    requirePreparedOriginEgress();
    if (options.noticeProcess?.role === 'client') {
      const client = originCapacityClient(options.noticeProcess.socketPath);
      this.capacity = {
        reserve: async accountId => this.closed ? null : client.reserve(accountId),
        consume: async grant => !this.closed && await client.consume(grant) && !this.closed,
      };
    }
    else {
      this.capacity = this.capacityOwner = new OriginEgressCapacity({ ownerBootId: this.ownerBootId,
        accountIds: () => [options.bot, ...(options.additionalBots ?? [])].filter(bot => bot.token).map(bot => bot.accountId),
        ownsLease: options.ownsCapacityLease ?? (() => !options.noticeProcess),
        leaseFreshness: options.leaseFreshness, quietMs: options.capacityQuietMs });
      // The same steady clock the capacity measures its quiet interval by.
      this.capacityReadyAt = performance.now() + (options.capacityQuietMs ?? ORIGIN_CAPACITY_WINDOW_MS);
    }
    this.poolAudit = new OriginPoolAudit({ shardIds: () => [options.identity.originMachineId], readShard: (_, query) => this.store.listOrigins(query),
      readShardMetrics: machineId => this.store.getFederatedMetrics(machineId) });
    this.sessions = new OriginSessionRegistry({ stateDir: options.storage.stateDir,
      agentId: options.identity.agentId, machineId: options.identity.originMachineId, isSessionLive: options.isSessionLive });
    this.unrecordedReceipts = new OriginUnrecordedReceipts(options.storage.stateDir);
    this.service = new TelegramOriginService({ store, sessions: this.sessions, observer: this.observer,
      unrecordedReceipts: this.unrecordedReceipts,
      identity: options.identity, signingKey: options.signingKey, ownerBootId: this.ownerBootId,
      display: options.display, authorize: options.authorize, wireParams: options.wireParams, holdsLease: options.holdsLease, spoolEvidence: record => this.spool.putEvidence(record),
      authorizeOrigin: options.authorizeOrigin,
      capacity: this.capacity,
      reviewLegacyRecovery: options.reviewLegacyRecovery,
      peerEvidence: options.peerEvidence, diagnoseUnknown: options.diagnoseUnknown,
      diagnosticMode: options.diagnosticMode,
      // native-conversation-forwarded-advisory item 7 — an answer to a handed-back reply, counted once.
      onAdvisoryAnswer: answer => this.countAdvisoryAnswer({ operationId: answer.originalId,
        kind: answer.settled === 'closed' ? 'refused' : answer.kind, handedBackAt: answer.handedBackAt }),
      // lease-freshness-lapse-retry — every completed operation is reported; the never-silent store matches by id.
      onRested: () => this.noteRested(),
      onDelivered: ({ operationId, deliveredAt }) => {
        try { this.options.sendHoldIncidents?.delivered({ operationId, deliveredAt }); }
        catch (error) { console.warn('[telegram-origin] send-hold record unavailable', error instanceof Error ? error.name : 'unknown-error'); }
      },
      onHold: ({ operationId, reason, producerKind, operationKind, destination, deadlineAt, retrySoon }) => {
        const leaseRefusal = ORIGIN_LEASE_REFUSAL_REASONS.includes(reason);
        if (leaseRefusal || reason === CREDENTIAL_CAPACITY_UNAVAILABLE) {
          this.recordSendHold({ operationId, reason, destination, deadlineAt });
        }
        // A capacity refusal that clears within seconds (retrySoon) takes the same short retry: its next attempt is 2 s away.
        if (leaseRefusal || retrySoon) this.armLeaseLapseRetry();
        // A lease refusal is expected to clear within seconds and must not post "a reply needs delivery attention"
        // before any self-heal ran (Self-Heal Before Notify); a hold that persists is reported by the five-minute
        // durable scan (record-only) and handed back at the §2(b) bound.
        if (producerKind === 'session' && operationKind === 'sendMessage' && !leaseRefusal && reason !== 'lease-not-held' && reason !== 'destination-not-authorized' && reason !== 'original-operation-unresolved') {
          const uncertain = reason === 'transport-acceptance-unknown' || reason === 'response-without-correlated-receipt' || reason === 'partial-platform-receipt';
          // Only an originating conversational session's first send owns a live notice.
          // Recovery and holder-side mesh submissions can report the same old
          // session record; their durable provenance is not a new conversation.
          let source: 'live' | 'scan' = 'scan';
          try {
            const producer = this.service.isFirstSendRunning(operationId) && this.service.hasProducerContext()
              ? this.service.currentProducer() : null;
            if (producer?.producerKind === 'session' && !this.service.notificationJobSession(producer.sessionId)) source = 'live';
          } catch (error) {
            // Optional notice eligibility must not replace the original outcome.
            console.warn('[telegram-origin] notice capability unavailable; recording only', error instanceof Error ? error.name : 'unknown-error');
          }
          Promise.resolve(options.onSessionDeliveryHeld?.({ source, operationId, reason, chatId: destination.chatId,
            threadId: destination.topicId === null ? null : Number(destination.topicId), state: uncertain ? 'outcome-unknown' : 'held', uncertain }))
            .catch(error => console.warn('[telegram-origin] session delivery notice unavailable', deliveryNoticeFailure(error)));
        }
        if (!['all-durable-recording-sinks-unavailable', 'execution-admission-unavailable',
          'origin-execution-state-unavailable', 'held-payload-capacity-unavailable'].includes(reason)) return;
        for (const destination of options.alertDestinations()) {
          if (options.noticeProcess?.role === 'client') {
            void callOriginNotice(options.noticeProcess.socketPath, destination.id, 'request')
              .then(state => { this.remoteNotices.set(destination.id, state); options.onNoticeState(state); })
              .catch(() => {
                const state: OutageNoticeState = { alertDestinationId: destination.id, notificationAttempted: false,
                  notificationOutcome: 'unavailable', reason: 'notice-owner-ipc-unavailable', generation: null,
                  materializationId: null, updatedAt: Date.now() };
                this.remoteNotices.set(destination.id, state); options.onNoticeState(state);
              });
          } else this.notifier.requestHoldNotice(destination.id);
        }
      },
    });
    this.notifier = new TelegramOriginOutageNotifier({ ownerBootId: this.ownerBootId,
      capacity: this.capacity,
      getPolicy: options.getAlertPolicy, onState: options.onNoticeState,
      prepareFixedNotice: async id => {
        const destination = options.alertDestinations().find(d => d.id === id);
        if (!destination) throw new Error('origin-notice: destination revoked');
        return prepareOriginOutageNotice(this.service, { ...destination, accountId: options.bot.accountId });
      },
      reserveNotice: input => this.store.reserveNotice(input),
      persistOutcome: async (reservation, state, response) => {
        const result = await this.store.recordNoticeOutcome({ ...reservation,
          materializationId: state.materializationId ?? reservation.materializations[0].materializationId,
          outcome: state.notificationOutcome === 'accepted' ? 'accepted' : state.notificationOutcome === 'known-failed' ? 'known-failed'
            : state.notificationOutcome === 'suppressed' ? 'suppressed' : 'outcome-unknown',
          ...(response ? { receiptJson: response } : {}),
        });
        if (!result.recorded) throw new Error(`origin-notice: ${result.reason}`);
      },
      sendOnce: (request, capability) => {
        if (!options.bot.token) throw new Error('origin-source-has-no-transport-credential');
        return telegramFetch(`https://api.telegram.org/bot${options.bot.token}/${request.method}`,
        { method: 'POST', headers: { 'Content-Type': request.contentType }, body: request.body,
          networkTimeoutMs: 10_000 }, capability);
      },
    });
    // A tokenless source prepares and records evidence but owns no Bot API door.
    const unregister: Array<() => void> = [];
    try {
      const accounts = [options.bot, ...(options.additionalBots ?? [])].filter(bot => bot.token);
      if (accounts.length > 16 || new Set(accounts.map(bot => bot.accountId)).size !== accounts.length ||
        new Set(accounts.map(bot => bot.token)).size !== accounts.length) throw new Error('origin-credential-enrollment-conflict');
      if (options.bot.token) unregister.push(registerOriginBot(options.bot.token, options.bot.accountId, this.service));
      for (const bot of options.additionalBots ?? []) unregister.push(registerOriginBot(bot.token, bot.accountId, this.service, bot.producerId));
    } catch (error) { for (const release of unregister.reverse()) release(); throw error; }
    this.unregister = () => { for (const release of unregister.reverse()) release(); };
  }

  static async open(options: TelegramOriginRuntimeOptions): Promise<TelegramOriginRuntime> {
    const store = await OriginStore.openForRuntime(options.storage, undefined, options.workerUrl);
    let spool: OriginStore | undefined, runtime: TelegramOriginRuntime | undefined;
    try {
      spool = await OriginStore.openForRuntime(options.storage, 'spool', options.workerUrl);
      runtime = new TelegramOriginRuntime(options, store, spool);
      if (options.attachSessionLifecycle) {
        if (!options.isSessionLive) throw new Error('origin-session-liveness-required');
        await runtime.sessions.initialize();
        for (const binding of runtime.sessions.listBindings()) {
          if (options.isSessionLive(binding)) runtime.observer.track(binding);
          else await runtime.sessions.revoke(binding.sessionId);
        }
      }
      const lifecycle: OriginSessionLifecycle = {
        issue: async (launch, held) => {
          if (runtime!.closed) throw new Error('origin-runtime-closed');
          const token = await runtime!.sessions.issue(launch, held);
          runtime!.observer.track(runtime!.sessions.getBinding(launch.sessionId)!);
          return token;
        },
        bindNative: (sessionId, nativeId) => runtime!.observer.bindNative(sessionId, nativeId),
        revoke: sessionId => { runtime!.observer.untrack(sessionId); return runtime!.sessions.revoke(sessionId); },
      };
      // Prepare the existing hub's exact notice while storage is known healthy,
      // before session credentials permit ordinary preparation.
      try { await runtime.confirmRecordingHealthy(); }
      catch { console.warn('[telegram-origin] recording unavailable at boot; ordinary sends held and no old notice permit restored'); }
      if (options.noticeProcess?.role === 'owner') {
        runtime.stopNoticeIpc = await listenOriginNotices(options.noticeProcess.socketPath, runtime.notifier,
          () => options.alertDestinations().map(d => d.id), runtime.capacity);
      }
      options.attachSessionLifecycle?.(lifecycle);
      runtime.observer.start();
      try { await runtime.importLegacyQueue(); }
      catch { console.warn('[telegram-origin] legacy import unavailable; legacy redrive stays disabled'); }
      // A replacement owner cannot overlap old, still-valid credits. Keep the
      // quiet interval before exposing a ready runtime; IPC fails closed meanwhile.
      // One millisecond more: a timer may end up to 1 ms before the steady clock says so.
      const quietLeftMs = Math.ceil(runtime.capacityReadyAt - performance.now()) + 1;
      if (quietLeftMs > 1) await new Promise(resolve => setTimeout(resolve, quietLeftMs));
      return runtime;
    } catch (error) {
      if (runtime) await runtime.close();
      else { await store.close(); await spool?.close(); }
      throw error;
    }
  }

  async confirmRecordingHealthy(): Promise<void> {
    if (this.closed) throw new Error('origin-runtime-closed');
    await this.store.healthTransaction();
    await this.store.registerOwner({ ownerBootId: this.ownerBootId, machineId: this.options.identity.originMachineId });
    if (this.options.bot.token && this.options.noticeProcess?.role !== 'client') await this.notifier.recordingRecovered(this.options.alertDestinations().map(d => d.id));
  }
  /** Synchronous worker health for /health and status; never touches the worker. */
  storageHealth() { return { store: this.store.health(), spool: this.spool.health() }; }
  async status() {
    if (this.options.noticeProcess?.role === 'client') {
      for (const destination of this.options.alertDestinations()) {
        try { this.remoteNotices.set(destination.id, await callOriginNotice(this.options.noticeProcess.socketPath, destination.id, 'status')); }
        catch { this.remoteNotices.delete(destination.id); }
      }
    }
    let detectorHealth: Record<string, unknown>;
    try { detectorHealth = this.options.readDetectorHealth?.() ?? { sources: { state: 'unavailable', reason: 'detector-health-not-attached' }, canaries: { state: 'unavailable', reason: 'detector-canaries-not-attached' } }; }
    catch { detectorHealth = { state: 'unavailable', reason: 'detector-health-unavailable' };
      DegradationReporter.getInstance().report({ feature: 'telegram-origin.detector-health', primary: 'Read detector diagnostics',
        fallback: 'Return explicit unavailable health', reason: 'Detector health projection failed', impact: 'Diagnostics are unavailable; no delivery authority changed.' }); }
    return { detectorHealth, storage: this.storageHealth(), activation: assessOriginActivation(this.closed ? null : this.enrollment), metrics: await this.service.metrics(),
      browserRecovery: await this.store.getBrowserRecoveryStates().then(states => ({ coverage: 'complete', states }))
        .catch(() => ({ coverage: 'unknown', states: null })),
      retention: { running: this.retentionRunning, succeededAt: this.retentionSucceededAt, unavailable: this.retentionUnavailable },
      held: await this.heldStatusWithDurable(),
      heldForward: this.heldForwardHealth(),
      expiredHolds: this.service.expiredHeldStatus(),
      // §3b — owner-read latency for the 2026-11-25 review; a missing counter reads unknown, never zero.
      ownerRead: this.ownerReader?.stats() ?? { state: 'unknown', reason: 'owner-read-not-wired' },
      // §3a — per machine, read by the 2026-11-25 review (CMT-056). Unreadable reads unknown, never zero.
      heldReplies: await this.heldReplyCounters(),
      browsers: [...this.browsers].map(([profileId, browser]) => ({ profileId, ...browser.executor.broker.readStatus() })),
      notices: this.options.alertDestinations().map(d => this.remoteNotices.get(d.id) ?? this.notifier.getState(d.id)) };
  }
  /** native-conversation-base §3a review counters, from the store's keyed operation events. */
  async heldReplyCounters(): Promise<Record<string, number> | { state: 'unknown'; reason: string }> {
    try {
      const counts = (await this.store.getMetrics()).counts ?? {};
      const read = (metric: string) => counts[metric] ?? 0;
      return { lateDeliveries: read('late-delivery'), recoveredUnderThreshold: read('recovered-under-threshold'), lateUnmarked: read('late-unmarked'),
        ownerUnstated: read('owner-unstated'), definiteNoSession: read('definite-no-session'), neverHandedBack: read('never-handed-back'),
        // native-conversation-forwarded-advisory item 7 — read at the 2026-11-25 review (G-2).
        advisoryHandedBack: read('advisory-handed-back'), advisoryLineSent: read('advisory-line'), advisoryNoSession: read('advisory-no-session'),
        advisoryComplied: read('advisory-complied'), advisoryAcked: read('advisory-acked'), advisoryAnswerRefused: read('advisory-answer-refused'),
        advisoryExpiredUnanswered: read('advisory-expired-unanswered'), advisoryUnmatchedReply: read('advisory-unmatched-reply'),
        policyRefusedHandedBack: read('policy-refused-handed-back'),
        advisoryAnswerDelayCount: read('advisory-complied') + read('advisory-acked'), advisoryAnswerDelaySumSeconds: read('advisory-answer-delay-s') };
    } catch { return { state: 'unknown', reason: 'origin-store-unavailable' }; }
  }
  /**
   * The phone's Messages summary inputs (docs/specs/mobile-native-phones-messages.md): exactly the
   * held, heldForward, expiredHolds, activation and metrics values status() returns, without the
   * notice sockets, browser, detector, storage and retention reads the phone does not use.
   */
  async deliverySummaryInputs() {
    const held = await this.#heldWithDurable();
    return { held: held.rows, heldComplete: held.complete, heldForward: this.heldForwardHealth(), expiredHolds: this.service.expiredHeldStatus(),
      activation: assessOriginActivation(this.closed ? null : this.enrollment), metrics: await this.service.metrics() };
  }
  /** §4.2 — the in-memory held map is a CACHE of the store: durable held rows
   * (with their reason) are listed beside it, deduped on operation id. */
  async heldStatusWithDurable(): Promise<Array<Record<string, unknown>>> {
    return (await this.#heldWithDurable()).rows;
  }
  /** The held rows, and whether the durable read was complete: false when it failed or filled its
   * 200-row page (more may exist), so a count built from the rows is then a lower bound. */
  async #heldWithDurable(): Promise<{ rows: Array<Record<string, unknown>>; complete: boolean }> {
    const limit = 200;
    const memory = this.service.heldStatus() as Array<Record<string, unknown> & { operationId: string }>;
    let durable: import('./StoreTypes.js').HeldOperationRow[] = [];
    let complete = true;
    try { durable = await this.store.listHeldOperations({ limit, advisory: 'exclude' }); complete = durable.length < limit; } catch { durable = []; complete = false; } // @silent-fallback-ok — not silent: `complete: false` reaches the phone summary, which marks the count incomplete; the store reports its own health
    const seen = new Set(memory.map(row => row.operationId));
    const rows: Array<Record<string, unknown>> = memory.map(row => {
      const match = durable.find(d => d.operationId === row.operationId);
      return match ? { ...row, hold_reason: match.holdReason, durable: true, topicId: match.destination.topicId, holder: match.executionOwnerMachineId, deadlineAt: match.deadlineAt, producerKind: match.producerKind } : row;
    });
    for (const row of durable) {
      if (seen.has(row.operationId) || row.state !== 'held' || isResting(row, Date.now())) continue;
      rows.push({ operationId: row.operationId, reason: row.holdReason, hold_reason: row.holdReason, since: Math.max(row.preparedAt, row.firstPreparedAt ?? 0),
        payloadRetainedInMemory: false, durable: true, deadlineAt: row.deadlineAt, topicId: row.destination.topicId,
        holder: row.executionOwnerMachineId, recovery: row.recovery, producerKind: row.producerKind });
    }
    return { rows, complete };
  }

  #heldForward: { count: number; sessionReplies: number; automaticMessages: number; otherMessages: number; topics: string[]; oldestSince: number | null; observedAt: number | null; expiredUnreported: number } =
    { count: 0, sessionReplies: 0, automaticMessages: 0, otherMessages: 0, topics: [], oldestSince: null, observedAt: null, expiredUnreported: 0 };
  #heldForwardRefreshedAt = 0;
  #sessionExceptionCursor: { afterPreparedAt: number; afterOperationId: string } | null = null;
  #reportingSessionExceptions = false;
  #sessionExceptionScannedAt = 0;
  /** Direct-path lease holds already reported (bounded: pruned to the live held set). */
  #observedLeaseHolds = new Set<string>();
  /** `/health → telegramOrigin.heldForward` — a synchronous read of the last
   * refresh (never a live query on the health path). */
  heldForwardHealth() { return { ...this.#heldForward, topics: [...this.#heldForward.topics] }; }
  /** Refresh the held-forward summary and report expiries once. Bounded to
   * one store read per `minIntervalMs` unless forced (a fresh hold forces). */
  async refreshHeldForward(input: { force?: boolean; minIntervalMs?: number } = {}): Promise<void> {
    if (this.closed) return;
    const now = Date.now();
    if (!input.force && now - this.#heldForwardRefreshedAt < (input.minIntervalMs ?? 30_000)) return;
    this.#heldForwardRefreshedAt = now;
    let rows: import('./StoreTypes.js').HeldOperationRow[];
    // native-conversation-forwarded-advisory item 3 — a row handed back with an advisory waits for its
    // author, not for delivery: it is left out of this lookup and carried by its own scan below.
    try { rows = await this.store.listHeldOperations({ holdReason: 'lease-not-held', limit: 500, advisory: 'exclude' }); }
    catch { return; /* The last known summary stands; the store reports its own health. */ }
    // native-conversation-base §3a item 7 — a row with `ownerVerdict` is ended, not held: it
    // stays `held` only to keep its text, and is left out of every "will still be delivered" count.
    // S2251 — an update that rests waits for its planned time: it is not held up.
    const held = rows.filter(row => row.state === 'held' && !isResting(row, now) && !(row.holdDetail as { ownerVerdict?: unknown } | null)?.ownerVerdict);
    const expired = rows.filter(heldExpiryReportDue);
    const unresolved = new Map<string, number>();
    for (const row of held) {
      const unstated = (row.holdDetail as { ownerUnstated?: { settled?: unknown } } | null)?.ownerUnstated;
      if (unstated?.settled === true && row.destination.topicId !== null) unresolved.set(row.destination.topicId, (unresolved.get(row.destination.topicId) ?? 0) + 1);
    }
    try { await this.options.syncUnresolvedTopics?.(unresolved); } catch { /* re-synced on the next refresh */ }
    // Direct-path holds (sealed owner = this machine, no forward detail) are
    // reported once each; the forward path reports its own holds at hold time.
    const liveIds = new Set(held.map(row => row.operationId));
    for (const id of this.#observedLeaseHolds) if (!liveIds.has(id)) this.#observedLeaseHolds.delete(id);
    for (const row of held) {
      const detail = row.holdDetail as { kind?: string; reportedAt?: number } | null;
      const planned = restUntil(row.holdDetail), overdue = planned !== null && now - planned > LATE_REPLY_THRESHOLD_MS;
      const direct = (!row.executionOwnerMachineId || row.executionOwnerMachineId === this.options.identity.originMachineId) && (detail?.kind !== 'forward-to-holder' || overdue);
      // The report marker is DURABLE (on the row), so a restart never repeats the notice.
      if (!direct || detail?.reportedAt || this.#observedLeaseHolds.has(row.operationId)) continue;
      this.#observedLeaseHolds.add(row.operationId);
      try { await this.options.onLeaseHoldObserved?.(row); }
      catch { this.#observedLeaseHolds.delete(row.operationId); continue; /* reported again on the next refresh, never silently dropped */ }
      // An update that rested keeps its text and planned time beside the marker.
      try { await (planned !== null ? this.store.mergeHoldDetail({ operationId: row.operationId, patch: { reportedAt: now } })
        : this.store.recordOperationState({ operationId: row.operationId, state: 'held', holdDetail: { kind: 'direct-lease-hold', reportedAt: now } })); }
      catch { /* the in-memory set still dedupes this process; a restart may repeat the notice once */ }
    }
    try { this.options.onHeldRows?.(held, rows.length < 500); } catch { /* told on the next refresh */ }
    const sessionReplies = held.filter(row => row.producerKind === 'session').length;
    const automaticMessages = held.filter(row => row.producerKind === 'server-automation').length;
    this.#heldForward = { count: held.length, sessionReplies, automaticMessages, otherMessages: held.length - sessionReplies - automaticMessages,
      topics: [...new Set(held.map(row => row.destination.topicId).filter((t): t is string => t !== null))],
      oldestSince: held.length ? Math.min(...held.map(row => Math.max(row.preparedAt, row.firstPreparedAt ?? 0))) : null, observedAt: now, expiredUnreported: expired.length };
    for (const row of held) {
      if (this.closed) return;
      if (!this.options.raiseHeldLate || now - (row.firstPreparedAt ?? row.preparedAt) < LATE_ENTRY_AFTER_MS) continue;
      if ((row.holdDetail as { ownerUnstated?: { settled?: unknown } } | null)?.ownerUnstated?.settled === true) continue; // its own entry, above
      try { await this.raiseEntryOnce(row, 'held-late-item', this.options.raiseHeldLate); } catch { continue; /* raised again on the next refresh */ }
    }
    for (const row of expired) {
      if (this.closed) return;
      try { await this.handBackExpiredForward(row, now); }
      catch { continue; /* Not marked: reported again on the next refresh, never silently dropped. */ }
    }
    await this.runAdvisoryScan(now);
  }
  /** native-conversation-forwarded-advisory items 3 and 4 — the separate scan for rows handed back with an
   * advisory (forward rows and this machine's own outbox rows alike): their one session line while held,
   * and their deadline line once they expired. Bounded to 100 rows per pass, oldest first. */
  async runAdvisoryScan(now = Date.now()): Promise<void> {
    let rows: HeldOperationRow[];
    try { rows = await this.store.listHeldOperations({ limit: 100, advisory: 'only' }); } catch { return; }
    for (const row of rows) {
      if (this.closed) return;
      try {
        if (row.state === 'held') await this.handAdvisory(row);
        else await this.handBackExpiredAdvisory(row, now);
      } catch { continue; /* retried on the next pass */ }
    }
  }
  /** Item 4 — the advisory line, once per operation, retried each pass until recorded. No live session:
   * nothing is injected and the row waits (counted once). A row with no session author gets no line. */
  async handAdvisory(row: Pick<HeldOperationRow, 'operationId' | 'producerKind' | 'originMachineId' | 'sessionId' | 'harnessId' | 'deadlineAt' | 'policyVerdict'>): Promise<void> {
    const verdict = readPolicyVerdict(row.policyVerdict ?? null);
    if (verdict?.class !== 'advisory') return;
    const binding = this.authorBinding(row);
    if (!binding) return;
    const text = advisorySessionLine({ operationId: await this.originalOperationId(row.operationId), rule: verdict.rule, suggestion: verdict.suggestion,
      deadlineAt: row.deadlineAt, ref: advisoryReference(verdict, row.operationId) });
    const sent = await this.sessionLine({ operationId: row.operationId, binding, text, key: 'advisory-line' });
    if (sent !== 'no-session') return;
    await this.countOnce(row.operationId, 'advisory-no-session');
    await this.sendForEndedAuthor(row.operationId, verdict);
  }
  /** S2251 — an update rested on this machine, its author ended meanwhile, and the sending machine only had a
   * hint: nobody is left to answer it, so the update is sent once with the hint acknowledged. The answer path
   * withdraws the held row and admits the new one in one store step. A refusal never comes here. */
  private async sendForEndedAuthor(operationId: string, verdict: PolicyVerdict): Promise<void> {
    if (!this.options.sendForEndedAuthor || !await this.store.hasOperationEvent({ eventId: `${operationId}:rested`, metric: 'unasked-rested' })) return;
    const row = await this.store.getOperation(operationId), op = row?.operation;
    const detail = op?.holdDetail as Partial<HeldForwardDetail> | null | undefined;
    if (!row || op?.state !== 'held' || op.deadlineAt <= Date.now() || typeof detail?.text !== 'string' || !Number.isSafeInteger(detail.topicId)) return;
    const record = JSON.parse(row.record.envelopeJson) as TelegramOriginRecord;
    const { kindMetadata } = detail, metadata = { ...kindMetadata, toneAdvisoryAck: verdict.rule, toneAdvisoryAckReason: AUTHOR_ENDED_REASON,
      toneAdvisoryDecisionRef: advisoryReference(verdict, operationId) };
    // One try for each held update; a second hint on the sent copy ends as a handed-back message does today.
    if (kindMetadata?.toneAdvisoryAckReason === AUTHOR_ENDED_REASON) return;
    if (!await this.store.recordOperationEvent({ eventId: `${operationId}:author-ended`, metric: 'unasked-author-ended' })) return;
    const { text, topicId } = detail as { text: string; topicId: number };
    try {
      await this.service.runAsRecordedProducer(record, () => this.service.runWithSendPolicyInput(text, metadata, async () => {
        this.service.setAdvisoryAnswer({ originalId: operationId, firstPreparedAt: op.firstPreparedAt ?? op.preparedAt, deadlineAt: op.deadlineAt, kind: 'acked', handedBackAt: verdict.at });
        this.service.dropOperationReference();
        await this.options.sendForEndedAuthor!({ topicId, text, detail: { ...detail, kindMetadata: metadata } });
      }));
    } catch (error) { console.warn('[telegram-origin] update of an ended session retained', operationId, error instanceof Error ? error.name : 'unknown-error'); }
  }
  /** The advisory row reached its deadline unanswered: one definite line (cause deadline) that also says
   * "If you already sent a revised version, do nothing.", the hub item, and the row marked reported. */
  private async handBackExpiredAdvisory(row: HeldOperationRow, now: number): Promise<void> {
    await this.countOnce(row.operationId, 'advisory-expired-unanswered');
    const binding = this.authorBinding(row);
    if (!binding) { await this.raiseHandBackOnce(row, false); await this.store.markHoldExpiryReported({ operationId: row.operationId, now }); return; }
    const first = row.firstPreparedAt ?? row.preparedAt;
    const text = definiteSessionLine({ operationId: await this.originalOperationId(row.operationId), ageMs: now - first, cause: 'deadline', advisoryExpired: true });
    const sent = await this.sessionLine({ operationId: row.operationId, binding, text });
    await this.raiseHandBackOnce(row, sent === 'sent' || sent === 'already');
    if (sent === 'sent' || sent === 'already' || row.preparedAt < now - HOT_DETAIL_MS) { await this.store.markHoldExpiryReported({ operationId: row.operationId, now }); return; }
    await this.countOnce(row.operationId, 'definite-no-session');
  }
  /** native-conversation-forwarded-advisory item 2 — the outbound check refused a reply in this machine's
   * custody. A verdict on the text (`advisory` / `refused`) ends this machine's copy in the SAME
   * conditional transition that records it: a reply written elsewhere is `suppressed` (its author holds
   * the live copy); one written here is `held` (`tone-advisory`, answerable) or `suppressed`
   * (`policy-refused`). `retain` (no verdict) changes nothing. A write that loses (claimed, dispatched,
   * an earlier verdict) changes nothing either, and the caller answers custody. */
  async endForPolicy(record: Pick<TelegramOriginRecord, 'operationId' | 'originMachineId' | 'producerKind'>, decision: Extract<OriginSendPolicyDecision, { ok: false }>): Promise<{ ended: boolean; verdict: PolicyVerdict | null }> {
    const self = this.options.identity.originMachineId;
    const verdict = classifyPolicyRefusal(decision, self, Date.now());
    if (!verdict) return { ended: false, verdict: null };
    const authoredHere = record.originMachineId === self;
    const advisory = verdict.class === 'advisory';
    const state: 'held' | 'suppressed' = authoredHere && advisory ? 'held' : 'suppressed';
    const ended = await this.store.recordOperationState({ operationId: record.operationId, state, holdReason: advisory ? 'tone-advisory' : 'policy-refused',
      policyVerdict: verdict as unknown as Record<string, unknown> }).catch(() => false);
    if (!ended) return { ended: false, verdict };
    this.service.forgetTerminalHold(record.operationId);
    if (authoredHere) await this.countOnce(record.operationId, advisory ? 'advisory-handed-back' : 'policy-refused-handed-back');
    else await this.countOnce(record.operationId, advisory ? 'advisory-copy-ended' : 'policy-refused-copy-ended');
    return { ended: true, verdict };
  }
  /** native-conversation-forwarded-advisory item 5 — the one lookup for an answer: this machine's
   * verdict-bearing rows (outbox and forward alike) for this session and topic, matched by the
   * per-operation answer reference (the gate's `decisionRef`, or `op:<that row's own id>`). */
  async findAdvisoryAnswer(input: { sessionId: string; topicId: number | null; ref: string }): Promise<{ operationId: string; state: string; deadlineAt: number;
    firstPreparedAt: number; preparedAt: number; executionOwnerMachineId: string | null; verdict: PolicyVerdict } | null> {
    const rows = await this.store.listAdvisoryRows({ originMachineId: this.options.identity.originMachineId, sessionId: input.sessionId,
      topicId: input.topicId === null ? null : String(input.topicId) });
    for (const row of rows) {
      const verdict = readPolicyVerdict(row.policyVerdict);
      if (verdict?.class !== 'advisory') continue;
      if (advisoryReference(verdict, row.operationId) === input.ref) return { ...row, verdict };
    }
    return null;
  }
  /** True when this session has a reply to this topic still held for its answer (the unmatched-reply counter). */
  async hasHeldAdvisory(input: { sessionId: string; topicId: number | null }): Promise<boolean> {
    const rows = await this.store.listAdvisoryRows({ originMachineId: this.options.identity.originMachineId, sessionId: input.sessionId,
      topicId: input.topicId === null ? null : String(input.topicId), limit: 20 }).catch(() => []);
    return rows.some(row => row.state === 'held' && readPolicyVerdict(row.policyVerdict)?.class === 'advisory');
  }
  /** Item 7 — count an answer (once per handed-back operation) with its delay; or a refused / unmatched one. */
  async countAdvisoryAnswer(input: { operationId: string; kind: 'complied' | 'acked' | 'refused' | 'unmatched'; handedBackAt?: number }): Promise<void> {
    const metric = input.kind === 'complied' ? 'advisory-complied' : input.kind === 'acked' ? 'advisory-acked' : input.kind === 'refused' ? 'advisory-answer-refused' : 'advisory-unmatched-reply';
    const eventId = input.kind === 'unmatched' ? `${input.operationId}:${metric}:${randomUUID()}` : `${input.operationId}:${metric}`;
    try {
      const recorded = await this.store.recordOperationEvent({ eventId, metric });
      if (recorded && (input.kind === 'complied' || input.kind === 'acked') && input.handedBackAt !== undefined) {
        await this.store.recordOperationSum({ eventId: `${input.operationId}:answer-delay`, metric: 'advisory-answer-delay-s', amount: Math.max(0, Math.round((Date.now() - input.handedBackAt) / 1000)) });
      }
    } catch { /* counters never gate */ }
  }
  /** The session read this operation's verdict synchronously (the reply script printed it): no advisory line
   * later. Only that key: the deadline line (`session-line`) still comes if the session never answers. */
  async noteVerdictAnsweredInline(operationId: string): Promise<void> {
    await this.store.recordOperationEvent({ eventId: `${operationId}:advisory-line`, metric: 'advisory-line' }).catch(() => false);
  }
  /** native-conversation-base §3a item 8 — the forward-expiry carrier. The hub item
   * is raised once under its own keyed event; `hold_expiry_reported_at` is written
   * only after the session line was injected (or for a row with no session author
   * here). With no running session the row is picked up again on each pass, until
   * it is older than the purge horizon, where it is counted `neverHandedBack`. */
  private async handBackExpiredForward(row: HeldOperationRow, now: number): Promise<void> {
    const binding = this.authorBinding(row);
    if (!binding) { await this.raiseHandBackOnce(row, false); await this.store.markHoldExpiryReported({ operationId: row.operationId, now }); return; }
    const arm = forwardExpiryArm(row);
    const first = row.firstPreparedAt ?? row.preparedAt;
    const shown = await this.originalOperationId(row.operationId);
    const text = arm.arm === 'uncertain' ? uncertainSessionLine({ operationId: shown, ageMs: now - first })
      : definiteSessionLine({ operationId: shown, ageMs: now - first, cause: arm.cause });
    const sent = await this.sessionLine({ operationId: row.operationId, binding, text });
    await this.raiseHandBackOnce(row, sent === 'sent' || sent === 'already');
    if (sent === 'sent' || sent === 'already') { await this.store.markHoldExpiryReported({ operationId: row.operationId, now }); return; }
    if (arm.arm === 'definite' && arm.cause !== 'refused') await this.countOnce(row.operationId, 'definite-no-session');
    if (row.preparedAt < now - HOT_DETAIL_MS) {
      await this.store.markHoldExpiryReported({ operationId: row.operationId, now });
      await this.countOnce(row.operationId, 'never-handed-back');
    }
  }
  /** The hub item for a reply handed back, once per operation (`<operationId>:handback-item`),
   * recorded only after it was raised, so a failed raise is raised again next pass. */
  private async raiseHandBackOnce(row: HeldOperationRow, told: boolean): Promise<void> {
    await this.raiseEntryOnce(row, 'handback-item', async () => { await (this.options.raiseHandBackItem ?? this.options.onHeldForwardExpired)?.(row, told); });
  }
  /** No entry when a newer reply arrived in the same conversation: the person has the newer answer. */
  private async raiseEntryOnce(row: HeldOperationRow, metric: string, raise: (row: HeldOperationRow) => Promise<void> | void): Promise<void> {
    const key = { eventId: `${row.operationId}:${metric}`, metric };
    if (await this.store.hasOperationEvent(key)) return;
    if (!await this.store.newerReplyArrived(row.operationId)) await raise(row);
    await this.store.recordOperationEvent(key);
  }
  /** The reply's author binding when it was written by a session on THIS machine. */
  private authorBinding(row: Pick<HeldOperationRow, 'producerKind' | 'originMachineId' | 'sessionId' | 'harnessId'>): OriginSessionBinding | null {
    if (row.producerKind !== 'session' || row.originMachineId !== this.options.identity.originMachineId || !row.sessionId) return null;
    return { sessionId: row.sessionId, harnessId: row.harnessId ?? '' } as OriginSessionBinding;
  }
  /** One counted event per operation (`lateUnmarked`, `definiteNoSession`, …) for the 2026-11-25 review. */
  private async countOnce(operationId: string, metric: string): Promise<void> {
    try { await this.store.recordOperationEvent({ eventId: `${operationId}:${metric}`, metric }); } catch { /* counters never gate */ }
  }
  /** §3a items 7, 8 — one session line per operation, whichever carrier reaches it
   * first (`<operationId>:session-line`). Recorded only after it was injected, so a
   * line injected but not recorded is injected again; never one recorded but not sent. */
  async sessionLine(input: { operationId: string; binding: OriginSessionBinding; text: string; key?: 'session-line' | 'late-line' | 'advisory-line' | 'retire-line' | 'rest-line' }): Promise<'sent' | 'already' | 'no-session' | 'failed'> {
    const key = input.key ?? 'session-line';
    const eventId = `${input.operationId}:${key}`;
    if (await this.store.hasOperationEvent({ eventId, metric: key }).catch(() => false)) return 'already';
    if (!this.options.injectSessionLine || !this.options.isSessionLive?.(input.binding)) return 'no-session';
    let injected = false;
    try { injected = await this.options.injectSessionLine(input.binding, input.text) === true; } catch { injected = false; }
    if (!injected) return 'failed';
    await this.store.recordOperationEvent({ eventId, metric: key }).catch(() => false);
    return 'sent';
  }
  /** §3a item 7 — the owner's verdict: the definite line in the same forward pass, and the hub item. */
  async handOwnerVerdict(row: HeldOperationRow, verdict: { failure: DefiniteFailureCause; refusedBy?: 'policy'; rule?: string }): Promise<void> {
    const raise = async (told: boolean) => { try { await this.raiseHandBackOnce(row, told); } catch { /* raised again by the forward-expiry pass */ } };
    const binding = this.authorBinding(row);
    if (!binding) { await raise(false); return; }
    const now = Date.now(), first = row.firstPreparedAt ?? row.preparedAt;
    const sent = await this.sessionLine({ operationId: row.operationId, binding,
      text: definiteSessionLine({ operationId: await this.originalOperationId(row.operationId), ageMs: now - first, cause: verdict.failure,
        ...(verdict.refusedBy === 'policy' ? { policyRule: verdict.rule ?? 'unknown-rule' } : {}) }) });
    await raise(sent === 'sent' || sent === 'already');
    if (verdict.refusedBy === 'policy') await this.countOnce(row.operationId, 'policy-refused-handed-back');
    if (sent === 'no-session' && verdict.failure !== 'refused') await this.countOnce(row.operationId, 'definite-no-session');
  }
  /** §3a item 7 — a second reasonless ending: one session line (the item is per topic, from the refresh). */
  async handOwnerUnstated(row: HeldOperationRow): Promise<void> {
    await this.countOnce(row.operationId, 'owner-unstated');
    const binding = this.authorBinding(row);
    if (binding) await this.sessionLine({ operationId: row.operationId, binding, text: ownerUnstatedSessionLine(await this.originalOperationId(row.operationId)) });
    await this.refreshHeldForward({ force: true });
  }
  async countLateUnmarked(operationId: string): Promise<void> { await this.countOnce(operationId, 'late-unmarked'); }
  /** §3a item 5 — late deliveries noted during a pass; one line per session per pass. */
  #lateNotes: Array<{ operationId: string; binding: OriginSessionBinding; deliveredAfterMs: number; marked: boolean }> = [];
  /** Every reply delivered through recovery is counted with its delay; a late one is noted for its author. */
  private async noteRecoveredDelivery(input: { operationId: string; reportedId: string; record: Pick<TelegramOriginRecord, 'producerKind' | 'originMachineId' | 'sessionId' | 'harnessId'>;
    firstPreparedAt: number; acceptedAt: number; marked: boolean }): Promise<void> {
    const delay = input.acceptedAt - input.firstPreparedAt;
    if (!Number.isFinite(delay)) return;
    await this.countOnce(input.reportedId, delay > LATE_REPLY_THRESHOLD_MS ? 'late-delivery' : 'recovered-under-threshold');
    if (delay <= LATE_REPLY_THRESHOLD_MS) return;
    const binding = this.authorBinding(input.record);
    if (binding) this.#lateNotes.push({ operationId: input.reportedId, binding, deliveredAfterMs: delay, marked: input.marked });
  }
  /** A forward delivered by recovery: follow its successors to the accepted copy. */
  private async noteForwardDelivery(row: HeldOperationRow, operation: OriginPreparedBotOperation): Promise<void> {
    try {
      let audit = await this.store.getOperation(row.operationId);
      for (let hop = 0; hop < 8 && audit?.operation?.state === 'superseded'; hop++) {
        const next = (audit.operation.holdDetail as { supersededBy?: unknown } | null)?.supersededBy;
        if (typeof next !== 'string') return;
        audit = await this.store.getOperation(next);
      }
      if (!audit?.operation) return;
      const accepted = audit.attempts.filter(a => a.outcome === 'accepted').map(a => a.resolvedAt ?? a.createdAt);
      if (!accepted.length) return;
      const record = JSON.parse(audit.record.envelopeJson) as TelegramOriginRecord;
      const detail = row.holdDetail as { authoredPreparedAt?: unknown } | null;
      const first = audit.operation.firstPreparedAt ?? record.firstPreparedAt ?? (typeof detail?.authoredPreparedAt === 'number' ? detail.authoredPreparedAt : row.preparedAt);
      await this.noteRecoveredDelivery({ operationId: audit.operation.operationId, reportedId: await this.originalOperationId(row.operationId),
        record: record.producerKind === 'session' ? record : operation.record, firstPreparedAt: first, acceptedAt: Math.max(...accepted), marked: !!audit.operation.lateMarkedAt });
    } catch { /* a missed line is a missed courtesy, never a send */ }
  }
  /** The id the session was given: walk `supersedes` back to the first operation of the chain. */
  private async originalOperationId(operationId: string): Promise<string> {
    let current = operationId;
    for (let hop = 0; hop < 8; hop++) {
      const audit = await this.store.getOperation(current).catch(() => null);
      const previous = (audit?.operation?.holdDetail as { supersedes?: unknown } | null)?.supersedes;
      if (typeof previous !== 'string' || previous === current) break;
      current = previous;
    }
    return current;
  }
  private async flushLateNotes(): Promise<void> {
    const notes = this.#lateNotes.splice(0);
    const bySession = new Map<string, typeof notes>();
    for (const note of notes) {
      const key = `${note.binding.sessionId}\u0000${note.binding.harnessId}`;
      bySession.set(key, [...bySession.get(key) ?? [], note]);
    }
    for (const group of bySession.values()) {
      const fresh: typeof group = [];
      for (const note of group) if (!await this.store.hasOperationEvent({ eventId: `${note.operationId}:late-line`, metric: 'late-line' }).catch(() => false)) fresh.push(note);
      const text = lateDeliverySessionBatch(fresh);
      if (!text || !this.options.injectSessionLine || !this.options.isSessionLive?.(group[0].binding)) continue;
      let injected = false;
      try { injected = await this.options.injectSessionLine(group[0].binding, text) === true; } catch { injected = false; }
      if (!injected) continue;
      for (const note of fresh) await this.store.recordOperationEvent({ eventId: `${note.operationId}:late-line`, metric: 'late-line' }).catch(() => false);
    }
  }
  /** §3a item 2 — the author is the execution owner: replace a late, unmarked session
   * reply with one whose first line says so, `admitted`, and send it in this pass.
   * Single-part replies only; anything else goes out as it is, counted `lateUnmarked`. */
  private async markLateDirect(operation: OriginPreparedBotOperation): Promise<OriginPreparedBotOperation> {
    const record = operation.record;
    if (record.producerKind !== 'session' || record.operationKind !== 'sendMessage' || record.originMachineId !== this.options.identity.originMachineId) return operation;
    const audit = await this.store.getOperation(record.operationId).catch(() => null);
    const op = audit?.operation;
    if (!op || op.lateMarkedAt || op.state !== 'admitted') return operation;
    const now = Date.now(), first = op.firstPreparedAt ?? record.firstPreparedAt ?? op.preparedAt;
    const line = lateRecoveredReplyNotice(first, now);
    if (!line || op.deadlineAt <= now) return operation;
    if (await this.store.hasOperationEvent({ eventId: `${record.operationId}:late-unmarked`, metric: 'late-unmarked' }).catch(() => true)) return operation;
    try {
      if (operation.admission.children.length !== 1 || audit!.attempts.some(a => a.outcome !== 'known-failed')) throw new Error('late-mark-shape');
      const request = JSON.parse(operation.admission.children[0].materializations[0].requestJson) as { method?: string; body?: string; policy?: import('./OriginSendPolicy.js').OriginSendPolicyInput };
      const params = JSON.parse(request.body ?? '{}') as import('./types.js').BotParameters;
      if (request.method !== 'sendMessage' || typeof params.text !== 'string') throw new Error('late-mark-shape');
      const footer = originFooter(record, record.display);
      const tail = footer ? `\n\n${escapeOriginFooter(footer, typeof params.parse_mode === 'string' ? params.parse_mode : undefined)}` : '';
      const authored = tail && params.text.endsWith(tail) ? params.text.slice(0, -tail.length) : params.text;
      const prepare = (lateLine: string) => this.service.runAsRecordedProducer(record, () => this.service.prepareBot({ method: 'sendMessage', accountId: record.destination.accountId,
        params: { ...params, text: `${lateLineForParseMode(lateLine, params.parse_mode)}\n\n${authored}` }, executionOwnerMachineId: this.options.identity.originMachineId,
        policyInput: request.policy ?? originSendPolicyInput(authored), replacement: { firstPreparedAt: first, deadlineAt: op.deadlineAt } }));
      const followed = this.options.followedMessage?.(record.destination, first) ?? null;
      let next = prepare(lateRecoveredReplyNotice(first, now, followed) ?? line);
      // The longer line must never cost the mark: a reply that then needs a second part takes the short one.
      if (followed && next.admission.children.length !== 1) next = prepare(line);
      if (next.admission.children.length !== 1) throw new Error('late-mark-part-limit');
      this.service.authorizeSendPolicyDispatch(next.record);
      await this.service.recordIntent(next);
      if (!await this.store.supersedeWithAdmission({ operationId: record.operationId, admission: next.admission, holdReason: null, holdDetail: null,
        replacementState: 'admitted', firstPreparedAt: first, lateMarkedAt: now })) throw new Error('late-mark-supersede-refused');
      return next;
    } catch {
      await this.countLateUnmarked(record.operationId);
      return operation;
    }
  }
  #localLeaseSeen = false;
  private waitingForLease(row: import('./StoreTypes.js').HeldOperationRow, now: number): boolean {
    const detail = row.holdDetail;
    return detail?.kind === 'forward-to-holder' && detail.lastAttempt === 'unsettled' && detail.machineId === null
      && (detail.reason === 'lease-settling-self-unconfirmed' || detail.reason === 'lease-settling-no-holder')
      && !isStaleRelease({ firstPreparedAt: row.firstPreparedAt ?? null, preparedAt: row.preparedAt, holdDetail: detail }, now)
      && this.options.forwardLeaseRoute?.() === 'settling';
  }

  /** S2251 — true while an update may be resting here; read from the store once after a start. */
  #restWatch = true;
  #restSeen = 0;
  /** Resting updates whose author already has the line: not looked at again. */
  readonly #restTold = new Set<string>();
  noteRested(): void { this.#restWatch = true; this.#restSeen++; }
  /** S2251 — driven by the 5 s boot tick: tell the author of a resting update that a person wrote, and start the
   * recovery pass when one this machine sends has reached its time (a forwarded one goes with the ladder above). */
  async tendResting(now = Date.now()): Promise<void> {
    if (this.closed || !this.#restWatch) return;
    const seen = this.#restSeen;
    let rows: HeldOperationRow[];
    try { rows = (await this.store.listHeldOperations({ holdReason: 'lease-not-held', limit: 500, advisory: 'exclude' })).filter(row => row.state === 'held' && restUntil(row.holdDetail) !== null); }
    catch { return; /* read again on the next tick */ }
    if (!rows.length && seen === this.#restSeen) { this.#restWatch = false; this.#restTold.clear(); }
    for (const row of rows) {
      const detail = row.holdDetail as unknown as HeldForwardDetail, until = detail.restUntil!;
      if (until <= now || detail.lastAttempt !== 'resting' || this.#restTold.has(row.operationId)) continue;
      const binding = this.authorBinding(row);
      if (!binding) continue;
      let wrote = false;
      try { wrote = !!this.options.rest?.history(detail.topicId, REST_WATCH_ROWS)?.rows.some(message => message.fromUser && message.at > detail.at); } catch { /* asked again on the next tick */ }
      if (!wrote) continue;
      const told = await this.sessionLine({ operationId: row.operationId, binding, key: 'rest-line',
        text: personWroteLine({ operationId: row.operationId, until, topicId: detail.topicId, text: detail.text }) }).catch(() => undefined);
      if (told === 'sent' || told === 'already') this.#restTold.add(row.operationId);
    }
    const own = this.options.identity.originMachineId, serves = !this.options.holdsLease || this.options.holdsLease();
    if (rows.some(row => row.executionOwnerMachineId === own && restUntil(row.holdDetail)! <= now && (row.recovery?.nextAttemptAt ?? 0) <= now)
      && (serves || this.options.forwardRecovery)) await this.recoverHeld();
  }
  /** §4.2 — the quick retry ladder for held FORWARDS, driven by the 5 s boot
   * tick: a held forward whose recorded next step is due is re-forwarded
   * (or resolved at the old holder's receipt). Bounded, single-flight with
   * `recoverHeld`, scheduling only — the holder re-runs its full gate. */
  async runForwardLadder(now = Date.now()): Promise<{ processed: number; recovered: number }> {
    if (this.closed || this.recovering || !this.options.forwardRecovery) return { processed: 0, recovered: 0 };
    this.beginPass();
    let processed = 0, recovered = 0;
    try {
      const tick: { reachable?: boolean } = {};
      let due: Array<{ admission: import('./StoreTypes.js').OriginAdmission; row: import('./StoreTypes.js').HeldOperationRow }> = [];
      const route = this.options.forwardLeaseRoute?.();
      // Only the first tick back may bring an unattempted forward ahead of its due time.
      // A failed read cannot consume that edge. A restart reads the durable send marker.
      const leaseRoute = route === 'self' && this.#localLeaseSeen ? undefined : route;
      try { due = await this.store.heldForwardAdmissions({ now, limit: 10, leaseRoute }); }
      catch { return { processed, recovered }; }
      this.#localLeaseSeen = route === 'self';
      for (const { admission, row } of due) {
        if (this.closed) break;
        const operation = { record: parseOriginJson(admission.record.envelopeJson) as unknown as TelegramOriginRecord, admission };
        if (!operation.record.executionOwnerMachineId || operation.record.executionOwnerMachineId === this.options.identity.originMachineId) continue;
        try {
          if (this.waitingForLease(row, now) || !await this.forwardTickGate(tick)) continue;
          processed++;
          if (!await this.allowQueuedRecovery(operation)) continue;
          const outcome = await this.options.forwardRecovery(operation, row);
          if (outcome === 'sent' || outcome === 'resolved') { recovered++; await this.noteForwardDelivery(row, operation); }
        } catch (error) {
          console.warn('[telegram-origin] forward ladder retained operation', row.operationId, error instanceof Error ? error.name : 'unknown-error');
        }
      }
      if (processed) await this.refreshHeldForward({ force: true });
      await this.flushLateNotes();
      return { processed, recovered };
    } finally { this.endPass(); }
  }
  /** Existing runtime maintenance tick owns cleanup and archival; this never
   * dispatches or grants retry authority. Work is bounded and off-event-loop. */
  async maintainRetention(now = Date.now(), scope: 'all' | 'expiry-only' = 'all'): Promise<void> {
    if (this.closed || this.retentionRunning || now - this.retentionAttemptedAt < 60_000) return;
    this.retentionAttemptedAt = now; this.retentionRunning = true;
    try {
      if (scope === 'expiry-only') { await this.store.cleanupPayloads(now); this.retentionSucceededAt = now; this.retentionUnavailable = false; return; }
      const started = Date.now(), inBudget = () => Date.now() - started < RETENTION_TICK_BUDGET_MS;
      const before = now - HOT_DETAIL_MS;
      let keepOperations: string[];
      try { keepOperations = this.unrecordedReceipts.pending({ requireReadable: true }).map(entry => entry.operationId); }
      catch { return; } // Without this list a receipt still to fold in could lose its attempt row.
      // One request per step, awaited, so a queued admit waits for one step at most.
      await this.store.cleanupPayloads(now);
      const fold = inBudget() ? await this.paced('fold', limit => this.store.foldMetricEvents({ before, limit })) : { folded: 0, more: true };
      if (inBudget()) await this.store.archive({ before, limit: 100, minRecords: 100, flushBefore: before - HOT_DETAIL_MS, now, keepOperations });
      if (inBudget()) await this.paced('compact', limit => this.store.compactArchives({ limit }));
      // The fold reads operation rows, so a backlog there keeps them in place.
      if (inBudget() && !fold.more) await this.paced('purge', limit => this.store.purgeArchived({ before, limit, keepOperations }));
      if (inBudget()) await this.store.expireAudit({ before: now - auditRetentionDays(this.options.storage.auditRetentionDays) * 24 * 60 * 60_000 });
      // held-and-startup-parked-send-release §3 — reported retirement audit rows leave with the origin audit horizon.
      if (inBudget()) await this.store.purgeRetirements({ before: now - auditRetentionDays(this.options.storage.auditRetentionDays) * 24 * 60 * 60_000 });
      this.retentionSucceededAt = now; this.retentionUnavailable = false;
    } catch { this.retentionUnavailable = true; }
    finally { this.retentionRunning = false; }
  }
  /** Batch sizes follow what this disk just managed, so a cold or busy store takes
   * smaller steps instead of one that overruns a queued admit's budget. */
  private async paced<T>(step: keyof typeof RETENTION_BATCHES, run: (limit: number) => Promise<T>): Promise<T> {
    const { min, max } = RETENTION_BATCHES[step], limit = this.retentionBatch[step], started = Date.now();
    const result = await run(limit), ms = Date.now() - started;
    this.retentionBatch[step] = ms > RETENTION_STEP_SLOW_MS ? Math.max(min, Math.floor(limit / 2)) : ms < RETENTION_STEP_QUICK_MS ? Math.min(max, limit * 2) : limit;
    return result;
  }
  /** Fold Telegram acceptances whose receipt write failed back into the store.
   * The attempt becomes reconcilable once its claim was reaped to
   * outcome-unknown; until then it stays pending for the next tick. */
  async reconcileUnrecordedReceipts(): Promise<number> {
    let folded = 0;
    let pending: ReturnType<OriginUnrecordedReceipts['pending']>;
    try { pending = this.unrecordedReceipts.pending(); } catch { return 0; }
    for (const entry of pending.slice(0, 50)) {
      try {
        if (await this.store.reconcileReceipt({ childId: entry.childId, attemptId: entry.attemptId, receiptJson: entry.receiptJson, outcome: 'accepted' })) {
          this.unrecordedReceipts.markReconciled(entry.operationId, entry.childId);
          folded++;
        }
      } catch { return folded; } // the store is still down: try again next tick
    }
    return folded;
  }
  /** lease-freshness-lapse-retry — a reply was refused at the network boundary because this machine did not hold
   * the lease. Record it (never-silent send holds, when wired) and arm the bounded retry episode. */
  private recordSendHold(input: { operationId: string; reason: string; destination: { chatId: string | null; topicId: string | null }; deadlineAt?: number }): void {
    try {
      this.options.sendHoldIncidents?.held({ operationId: input.operationId, reason: input.reason, chatId: input.destination.chatId,
        topicId: input.destination.topicId, heldAt: Date.now(), deadlineAt: input.deadlineAt ?? Date.now() });
    } catch (error) { console.warn('[telegram-origin] send-hold record unavailable', error instanceof Error ? error.name : 'unknown-error'); }
  }
  private leaseLifetimeMs(): number {
    try { return this.options.leaseFreshness?.()?.ttlMs ?? LEASE_LAPSE_FALLBACK_LIFETIME_MS; }
    catch { return LEASE_LAPSE_FALLBACK_LIFETIME_MS; }
  }
  private leaseRetrySchedule(): ReadonlyArray<number> {
    const schedule = this.options.leaseLapseRetryScheduleMs;
    return schedule && schedule.length ? schedule : LEASE_LAPSE_RETRY_SCHEDULE_MS;
  }
  /** One episode at a time; a new one starts only while wakes remain in the rolling per-lifetime budget. */
  private armLeaseLapseRetry(): void {
    if (this.closed || this.#leaseRetry) return;
    const now = Date.now(), lifetime = this.leaseLifetimeMs();
    this.#leaseRetryWakes = this.#leaseRetryWakes.filter(at => now - at < lifetime);
    if (this.#leaseRetryWakes.length >= TelegramOriginRuntime.LEASE_RETRY_WAKES_PER_LIFETIME) return; // the sentinel pass carries it
    this.scheduleLeaseRetryStep(0);
  }
  private scheduleLeaseRetryStep(step: number): void {
    const schedule = this.leaseRetrySchedule();
    const timer = setTimeout(() => { void this.leaseRetryWake(step); }, schedule[step]);
    timer.unref?.();
    this.#leaseRetry = { timer, step };
  }
  /** One wake: read the lease once; when held, run the pass (after any pass already running); the last step
   * always ends the episode. Never sends anything itself. */
  private async leaseRetryWake(step: number): Promise<void> {
    if (this.closed) { this.#leaseRetry = null; return; }
    const schedule = this.leaseRetrySchedule();
    const now = Date.now(), lifetime = this.leaseLifetimeMs();
    this.#leaseRetryWakes = [...this.#leaseRetryWakes.filter(at => now - at < lifetime), now];
    let held = true;
    try { held = this.options.holdsLease?.() ?? true; } catch { held = false; }
    if (held) {
      const deadline = Date.now() + 30_000;
      while (this.recovering && Date.now() < deadline) {
        await Promise.race([this.#passDone, new Promise(resolve => setTimeout(resolve, 1000))]);
      }
      if (this.closed) { this.#leaseRetry = null; return; }
      try { await this.recoverHeld(); }
      catch (error) { console.warn('[telegram-origin] lease retry pass held:', error instanceof Error ? error.message : 'unavailable'); }
    }
    if (this.closed) { this.#leaseRetry = null; return; }
    const remaining = this.service.heldOperationIdsByReason(ORIGIN_LEASE_REFUSAL_REASONS).length;
    const last = step >= schedule.length - 1;
    if (remaining === 0 || last) {
      this.#leaseRetry = null;
      if (remaining > 0) {
        const elapsed = schedule.slice(0, step + 1).reduce((sum, ms) => sum + ms, 0);
        console.warn(held
          ? `[telegram-origin] lease retry: ${remaining} lease-held reply(ies) remain after ${Math.round(elapsed / 1000)} s with the lease held; the regular recovery pass carries them`
          : `[telegram-origin] lease retry: lease still not held after ${Math.round(elapsed / 1000)} s; the regular recovery pass takes over`);
      }
      return;
    }
    this.scheduleLeaseRetryStep(step + 1);
  }
  /** Test and health seam: the armed episode's step, or null. */
  leaseRetryState(): { step: number } | null { return this.#leaseRetry ? { step: this.#leaseRetry.step } : null; }

  /** Called by the existing recovery scheduler, never by a second retry loop.
   * One bounded worker reopen per fifteen minutes; replay uses the original
   * operation, children, bytes, deadline, and claims rather than minting a send.
   */
  async recoverHeld(): Promise<{ processed: number; recovered: number }> {
    if (this.closed || this.recovering) return { processed: 0, recovered: 0 };
    this.beginPass();
    let processed = 0, recovered = 0;
    try {
      // Healthy workers may be holding another operation's receipt transaction.
      // Never replace them merely because a queue drain was requested. A store
      // restarts its own failed generations with bounded backoff; this
      // fifteen-minute reopen is only the slower path once it has given up.
      if (this.store.needsReplacement() || this.spool.needsReplacement()) {
        const mayReopen = Date.now() - this.lastWorkerReopenAt >= 15 * 60_000;
        if (!mayReopen && this.store.needsReplacement()) return { processed, recovered };
        if (mayReopen) {
          this.lastWorkerReopenAt = Date.now();
          if (this.store.needsReplacement()) {
            const replacement = await OriginStore.openReplacement(this.store, this.options.storage, undefined, this.options.workerUrl);
            if (this.closed) { await replacement.close(); return { processed, recovered }; }
            this.store = replacement; this.service.options.store = replacement;
          }
          if (this.spool.needsReplacement()) {
            try {
              const replacement = await OriginStore.openReplacement(this.spool, this.options.storage, 'spool', this.options.workerUrl);
              if (this.closed) { await replacement.close(); return { processed, recovered }; }
              this.spool = replacement;
            } catch {
              // Primary custody still permits a safe drain; a failed inert
              // fallback must not freeze already admitted work for 15 minutes.
              console.warn('[telegram-origin] evidence spool remains unavailable');
            }
          }
        }
      }
      // A store still inside its own bounded restart policy is not replaced;
      // this tick only asks for its next attempt now.
      if (this.spool.isUnavailable() && !this.spool.needsReplacement()) {
        await this.spool.restartNow().catch(() => console.warn('[telegram-origin] evidence spool remains unavailable'));
      }
      if (this.store.isUnavailable() && !this.store.needsReplacement()) await this.store.restartNow();
      const held = this.service.heldOperations();
      await this.confirmRecordingHealthy();
      await this.importLegacyQueue();
      await this.store.reapAbandoned();
      await this.reconcileUnrecordedReceipts();
      for (const origin of await this.store.undiagnosedOrigins()) this.service.requestDiagnosis(origin.originId, origin.reason);
      const admitted = await this.store.takeRecoverableAdmissions();
      const candidates = new Map(admitted.map(admission => [admission.operationId, {
        operation: { record: parseOriginJson(admission.record.envelopeJson) as unknown as TelegramOriginRecord, admission },
        admitted: true,
      }]));
      for (const operation of held) if (!candidates.has(operation.record.operationId)) {
        candidates.set(operation.record.operationId, { operation, admitted: false });
      }
      // Each source contributes at most ten, so a full durable batch cannot
      // permanently hide work retained only in the bounded memory hold buffer.
      const forwardTick: { reachable?: boolean } = {};
      for (const candidate of candidates.values()) {
        if (this.closed) break;
        const { operation } = candidate;
        if (this.service.isFirstSendRunning(operation.record.operationId)) continue;
        if (await this.handBackOvertaken(operation)) continue;
        if (await this.withholdHistoricalDeliveryNotice(operation)) continue;
        if (operation.record.destination.transport !== 'bot-api') {
          const candidates = [...this.browsers.values()].filter(browser =>
            browser.executor.options.accountId === operation.record.destination.accountId &&
            browser.executor.options.transport === operation.record.destination.transport);
          if (candidates.length !== 1) continue; // Missing/ambiguous enrollment is a hold, never a profile guess.
          try {
            if (!candidate.admitted) await this.service.admit(operation);
            if (!await this.store.reserveRecoveryAttempt({ operationId: operation.record.operationId })) continue;
            processed++;
            await candidates[0].executor.execute(operation); recovered++;
          } catch (error) {
            if (error instanceof QuietRecordedError) { this.service.forgetTerminalHold(operation.record.operationId); continue; }
            // native-conversation-forwarded-advisory item 2 — a verdict on the text ends this machine's copy.
            if (error instanceof OriginSendPolicyRefusal) { await this.endForPolicy(operation.record, error.decision).catch(() => null); continue; }
            console.warn('[telegram-origin] browser recovery retained operation', operation.record.operationId,
              error instanceof Error ? error.name : 'unknown-error');
          }
          continue;
        }
        if (operation.record.executionOwnerMachineId && operation.record.executionOwnerMachineId !== this.options.identity.originMachineId) {
          // §4.2 — a held FORWARDED operation is re-forwarded to the holder (or
          // resolved at the old holder), never executed through this machine's
          // credential: its sealed execution owner is another machine.
          if (!this.options.forwardRecovery) continue;
          try {
            const audit = await this.store.getOperation(operation.record.operationId);
            if (!audit?.operation) continue;
            const row: import('./StoreTypes.js').HeldOperationRow = { operationId: operation.record.operationId, originId: audit.record.originId,
              state: audit.operation.state === 'expired' ? 'expired' : 'held', holdReason: audit.operation.holdReason ?? null, holdDetail: audit.operation.holdDetail ?? null,
              preparedAt: audit.operation.preparedAt, deadlineAt: audit.operation.deadlineAt, executionOwnerMachineId: operation.record.executionOwnerMachineId,
              destination: { accountId: operation.record.destination.accountId, chatId: operation.record.destination.chatId, topicId: operation.record.destination.topicId },
              recovery: audit.recovery ?? null, expiryReportedAt: null, producerKind: operation.record.producerKind,
              // S2251 — the planned time of an update that rested: without it this pass would call it late.
              firstPreparedAt: audit.operation.firstPreparedAt ?? null };
            // §2: an unreachable holder skips the row before the reservation.
            if (this.waitingForLease(row, Date.now()) || !await this.forwardTickGate(forwardTick)) continue;
            if (!await this.store.reserveRecoveryAttempt({ operationId: operation.record.operationId })) continue;
            processed++;
            if (!await this.allowQueuedRecovery(operation)) continue;
            const outcome = await this.options.forwardRecovery(operation, row);
            if (outcome === 'sent' || outcome === 'resolved') { recovered++; await this.noteForwardDelivery(row, operation); }
          } catch (error) {
            if (error instanceof QuietRecordedError) { this.service.forgetTerminalHold(operation.record.operationId); continue; }
            console.warn('[telegram-origin] forward recovery retained operation', operation.record.operationId,
              error instanceof Error ? error.name : 'unknown-error');
          }
          continue;
        }
        const owners = [this.options.bot, ...(this.options.additionalBots ?? [])].filter(bot =>
          bot.token && bot.accountId === operation.record.destination.accountId);
        if (owners.length !== 1) continue;
        let sending = operation;
        try {
        if (!candidate.admitted) await this.service.admit(operation);
        // §4.2 — a DIRECT-path `lease-not-held` row (durably `held`, owner = this
        // machine) is replayable only once this machine holds the lease again:
        // re-admit it (the claim fence admits `admitted|partial` only) and let the
        // ordinary replay below run `authorize` afresh. Still not the holder → wait.
        if (candidate.admitted) {
          const audit = await this.store.getOperation(operation.record.operationId).catch(() => null);
          if (audit?.operation?.holdReason === 'lease-not-held') {
            // §2(b) — the age check runs on the held row first, so a machine that never regains the
            // lease still hands a stale hold back at the bound (not only at the 6-hour deadline).
            if (await this.staleAtSendSite(operation, true)) continue;
            if (this.options.holdsLease && !this.options.holdsLease()) {
              // S2251 — the serving moved to another machine while an update rested here, and may stay there:
              // the forward path replaces the row with one for that machine, in one store step.
              if (restUntil(audit.operation.holdDetail) === null || !this.options.forwardRecovery) continue;
              if (!await this.store.reserveRecoveryAttempt({ operationId: operation.record.operationId })) continue;
              processed++;
              const op = audit.operation, row: HeldOperationRow = { operationId: operation.record.operationId, originId: audit.record.originId, state: 'held', holdReason: op.holdReason ?? null,
                holdDetail: op.holdDetail ?? null, preparedAt: op.preparedAt, deadlineAt: op.deadlineAt, executionOwnerMachineId: operation.record.executionOwnerMachineId ?? null,
                destination: { accountId: operation.record.destination.accountId, chatId: operation.record.destination.chatId, topicId: operation.record.destination.topicId },
                recovery: audit.recovery ?? null, expiryReportedAt: null, producerKind: operation.record.producerKind, firstPreparedAt: op.firstPreparedAt ?? null };
              const outcome = await this.options.forwardRecovery(operation, row);
              if (outcome === 'sent' || outcome === 'resolved') { recovered++; await this.noteForwardDelivery(row, operation); }
              continue;
            }
            // held-and-startup-parked-send-release §2 — re-admission keeps the durable lease-hold marker.
            if (!await this.store.readmitLeaseHold({ operationId: operation.record.operationId })) continue;
            this.#observedLeaseHolds.delete(operation.record.operationId);
          }
        }
        // §2(b) — the age check at the send site, for a reply ever held for the lease or
        // imported from the startup queue: past the bound it is retired and handed back.
        if (await this.staleAtSendSite(operation)) continue;
        // lease-freshness-lapse-retry — a reply refused at the boundary for the lease waits for the lease
        // (the capacity would refuse it again): no store write, no review-ladder step, exactly like `lease-not-held`.
        if (ORIGIN_LEASE_REFUSAL_REASONS.includes(this.service.heldReason(operation.record.operationId) ?? '')
          && this.options.holdsLease && !this.options.holdsLease()) continue;
        // Pre-claim holds used to re-run paid review on every recovery tick.
        // Reserve in the same durable owner before entering either review or
        // transport. Memory-held candidates pass this gate too; a missing or
        // timed-out reservation leaves the payload queued and spends no review.
        // native-conversation-base §3a item 2 — a late, unmarked session reply is replaced
        // (`admitted`) with its first line saying so, and the replacement is sent now.
        sending = await this.markLateDirect(operation);
        if (!await this.store.reserveRecoveryAttempt({ operationId: sending.record.operationId })) continue;
        processed++;
        const request = JSON.parse(sending.admission.children[0].materializations[0].requestJson);
        if (!await this.allowQueuedRecovery(sending)) continue;
        const response = await telegramFetch(`https://api.telegram.org/bot${owners[0].token}/${request.method}`,
          { method: 'POST', headers: { 'Content-Type': request.contentType }, body: request.body,
            networkTimeoutMs: 10_000 }, undefined, sending);
        if (request.method === 'sendMessage') {
          try {
            const receipt = await response.json() as { ok?: boolean; result?: { message_id?: number; date?: number } };
            const body = JSON.parse(request.body) as { chat_id?: string | number; message_thread_id?: number; text?: string };
            if (receipt.ok && Number.isSafeInteger(receipt.result?.message_id) && typeof body.text === 'string' && body.chat_id != null) {
              const settled = await this.store.getOperation(sending.record.operationId).catch(() => null);
              const firstPreparedAt = settled?.operation?.firstPreparedAt ?? sending.record.firstPreparedAt ?? sending.admission.preparedAt;
              const lateMarkedAt = settled?.operation?.lateMarkedAt ?? null;
              const acceptedAt = Number.isSafeInteger(receipt.result?.date) ? receipt.result!.date! * 1000 : Date.now();
              await this.options.onRecoveredMessage?.({ operationId: sending.record.operationId,
                chatId: String(body.chat_id), threadId: body.message_thread_id ?? null,
                messageId: receipt.result!.message_id!,
                text: originMessageHistoryText(request, { firstPreparedAt, lateMarkedAt,
                  footer: originFooter(sending.record, sending.record.display) }) ?? body.text,
                acceptedAt,
                preparedAt: sending.admission.preparedAt, producerKind: sending.record.producerKind, sessionId: sending.record.sessionId, firstPreparedAt, lateMarkedAt });
              await this.noteRecoveredDelivery({ operationId: sending.record.operationId, reportedId: operation.record.operationId, record: sending.record,
                firstPreparedAt, acceptedAt, marked: !!lateMarkedAt });
            }
          } catch (error) {
            console.warn('[telegram-origin] recovered message history unavailable', operation.record.operationId,
              error instanceof Error ? error.name : 'unknown-error');
          }
        }
        recovered++;
        } catch (error) {
          if (error instanceof QuietRecordedError) { this.service.forgetTerminalHold(operation.record.operationId); continue; }
          // native-conversation-forwarded-advisory item 2 — the holder's outbox recovery: a verdict on the
          // text ends this machine's copy (never reviewed again); a `retain` refusal is retried as before.
          if (error instanceof OriginSendPolicyRefusal) {
            const ended = await this.endForPolicy(sending.record, error.decision).catch(() => null);
            if (ended?.ended) continue;
          }
          // One held operation must not starve unrelated queued destinations.
          // The service/store retains the authoritative fence and outcome.
          console.warn('[telegram-origin] recovery retained operation', operation.record.operationId,
            error instanceof Error ? error.name : 'unknown-error');
        }
      }
      await this.flushLateNotes();
      await this.reportRetirements().catch(() => undefined);
      await this.refreshHeldForward({ force: true });
      // Notice I/O cannot hold up the outbox drain. The scan is repeatable and
      // uses a cursor so an old or busy topic cannot permanently hide a loss.
      void this.reportSessionDeliveryExceptions();
      return { processed, recovered };
    } finally { this.endPass(); }
  }
  /** Historical notice automation has no authority to resume a conversation. */
  private async withholdHistoricalDeliveryNotice(operation: OriginPreparedBotOperation): Promise<boolean> {
    // A never-silent notice that this machine sends has its own retries, which read what became of the last try: a second
    // carrier here could bring the same line twice, or bring it after the answer. One sent through another machine is
    // still carried here; its author sees it as under way and sends no second one.
    const elsewhere = !!operation.record.executionOwnerMachineId && operation.record.executionOwnerMachineId !== this.options.identity.originMachineId;
    const retriedByAuthor = operation.record.producerId === 'never-silent-notice' && !elsewhere;
    if (operation.record.producerKind !== 'server-automation' || (operation.record.producerId !== 'reply-delivery-notice' && !retriedByAuthor)) return false;
    if (this.service.isFirstSendRunning(operation.record.operationId)) return true;
    // A foreign holder may have dispatched since our snapshot. Withhold it
    // intact until the existing expiry; local queued state cannot prove remote
    // non-delivery, and a read before suppression would still race the holder.
    if (elsewhere) return true;
    try {
      if (await this.store.recordOperationState({ operationId: operation.record.operationId, state: 'suppressed', holdReason: 'historical-notice-retired' })) {
        this.service.forgetTerminalHold(operation.record.operationId);
        console.info('[telegram-origin] retired historical delivery notice', { operationId: operation.record.operationId });
      }
    } catch (error) {
      console.warn('[telegram-origin] historical notice retirement retained', error instanceof Error ? error.name : 'unknown-error');
    }
    // A failed transition or a stale snapshot must never fall through to send.
    return true;
  }
  /** §2 — the pass-scoped reachability answer, read once per pass on the first forwarded row. */
  private async forwardTickGate(tick: { reachable?: boolean }): Promise<boolean> {
    if (!this.options.forwardTickReachable) return true;
    if (tick.reachable === undefined) {
      try { tick.reachable = await this.options.forwardTickReachable(); }
      catch { tick.reachable = false; } // @silent-fallback-ok — an unreachable or failed step answers "unreachable"/"unknown", never success
    }
    return tick.reachable;
  }
  /** Shared gate for direct recovery and both forward retry schedulers.
   * native-conversation-base §3a item 1 — a later timestamp no longer ends a
   * queued reply (the causal rule is the only rule): no timestamp comparison is
   * computed here. The one retirement left is the historical delivery notice,
   * which is never a reply; a reply's own retirement is the execution owner's
   * content check, which fires only on platform acceptance of the same text. */
  private async allowQueuedRecovery(operation: OriginPreparedBotOperation): Promise<boolean> {
    return !await this.withholdHistoricalDeliveryNotice(operation);
  }
  private async reportSessionDeliveryExceptions(): Promise<void> {
    if (this.#reportingSessionExceptions || !this.options.onSessionDeliveryHeld || this.closed) return;
    if (Date.now() - this.#sessionExceptionScannedAt < SESSION_EXCEPTION_SCAN_INTERVAL_MS) return;
    this.#sessionExceptionScannedAt = Date.now();
    this.#reportingSessionExceptions = true;
    try {
      const rows = await this.store.listSessionDeliveryExceptions({ ...this.#sessionExceptionCursor ?? {}, limit: 100 });
      this.#sessionExceptionCursor = rows.length === 100
        ? { afterPreparedAt: rows[99].preparedAt, afterOperationId: rows[99].operationId } : null;
      for (const row of rows) {
        if (this.closed) break;
        // §3a item 7 — a settled reasonless ending is unresolved, not ended: its session
        // line and per-topic item carry it; the scan raises no per-operation notice for it.
        // 3g item 6 — a copy this machine ended for the outbound check belongs to its author's machine
        // when another machine wrote it: that machine carries its line and notice.
        // A reply held for its author's answer is not "delayed by delivery": its own line carries it.
        const foreignPolicyEnding = row.state === 'suppressed' && row.originMachineId !== this.options.identity.originMachineId;
        const awaitingAnswer = row.state === 'held' && readPolicyVerdict(row.policyVerdict ?? null)?.class === 'advisory';
        // The session first: the entry says whether it knows.
        let told = false;
        try { told = await this.scanSessionLine(row); } catch { /* retried on the next scan */ }
        if (!row.ownerUnstated && !foreignPolicyEnding && !awaitingAnswer) {
          try { await this.options.onSessionDeliveryHeld({ ...row, source: 'scan', told }); }
          catch (error) { console.warn('[telegram-origin] session delivery notice retry retained', deliveryNoticeFailure(error)); }
        }
      }
      for (const topicId of await this.store.answeredRetirementTopics()) await this.options.clearRetirementItem?.(topicId);
    } catch (error) { console.warn('[telegram-origin] session delivery exception scan unavailable',
      error instanceof Error ? error.name : 'unknown-error'); }
    finally { this.#reportingSessionExceptions = false; }
  }

  /** native-conversation-base §3a item 8 — the existing scan is the carrier for a row
   * this machine both wrote and sent (or whose forward the owner settled unknown).
   * Session lines go only to replies authored here; the arm is never the state alone.
   * True when the author has been told. */
  private async scanSessionLine(row: { operationId: string; state: string; uncertain: boolean; preparedAt: number; firstPreparedAt?: number;
    originMachineId?: string | null; sessionId?: string | null; harnessId?: string | null; failure?: DefiniteFailureCause | null; ownerUnstated?: boolean;
    policyVerdict?: Record<string, unknown> | null; deadlineAt?: number }): Promise<boolean> {
    const binding = this.authorBinding({ producerKind: 'session', originMachineId: row.originMachineId ?? null, sessionId: row.sessionId ?? null, harnessId: row.harnessId ?? null });
    if (!binding) return false;
    const policy = readPolicyVerdict(row.policyVerdict ?? null);
    // native-conversation-forwarded-advisory item 4 — a reply written and held here with an advisory.
    if (policy?.class === 'advisory' && row.state === 'held' && row.deadlineAt !== undefined) {
      await this.handAdvisory({ operationId: row.operationId, producerKind: 'session', originMachineId: row.originMachineId ?? null, sessionId: row.sessionId ?? null,
        harnessId: row.harnessId ?? null, deadlineAt: row.deadlineAt, policyVerdict: row.policyVerdict ?? null });
      return false;
    }
    const now = Date.now(), ageMs = now - (row.firstPreparedAt ?? row.preparedAt);
    const shown = row.ownerUnstated || row.uncertain || ['outcome-unknown', 'known-failed', 'expired', 'suppressed'].includes(row.state) ? await this.originalOperationId(row.operationId) : row.operationId;
    let text: string | null = null, definite: DefiniteFailureCause | null = null;
    if (row.ownerUnstated) text = ownerUnstatedSessionLine(shown);
    else if (row.uncertain || row.state === 'outcome-unknown') text = uncertainSessionLine({ operationId: shown, ageMs });
    else if ((row.state === 'known-failed' || row.state === 'expired') && row.failure) { definite = row.failure; text = definiteSessionLine({ operationId: shown, ageMs, cause: row.failure,
      ...(policy?.class === 'advisory' && row.state === 'expired' ? { advisoryExpired: true } : {}) }); }
    // 3g item 6 — a reply written here and refused by the outbound check on recovery: one definite line.
    else if (row.state === 'suppressed' && row.failure === 'refused' && policy?.class === 'refused') {
      definite = 'refused'; text = definiteSessionLine({ operationId: shown, ageMs, cause: 'refused', policyRule: policy.rule });
    }
    if (!text) return false;
    const sent = await this.sessionLine({ operationId: row.operationId, binding, text });
    if (sent === 'no-session' && definite && definite !== 'refused') await this.countOnce(row.operationId, 'definite-no-session');
    return sent === 'sent' || sent === 'already';
  }
  /** A reply that got stuck before its start is not sent after a newer one of ours: its author decides.
   * An unreadable answer skips this pass rather than send it unchecked. */
  private async handBackOvertaken(operation: OriginPreparedBotOperation): Promise<boolean> {
    if (operation.record.producerKind !== 'session') return false;
    const id = operation.record.operationId;
    const overtaken = await this.store.overtakenAfterReturn(id).catch(() => null);
    if (overtaken) await this.retireStale(id, 'overtaken');
    return overtaken !== false;
  }
  /** held-and-startup-parked-send-release §2(b) — true when the candidate was retired here instead of sent. */
  private async staleAtSendSite(operation: OriginPreparedBotOperation, heldForLease = false): Promise<boolean> {
    const record = operation.record, id = record.operationId;
    const imported = record.producerKind === 'imported-legacy';
    const memoryLease = this.service.wasLeaseHeldInMemory(id);
    const leaseHeld = heldForLease || memoryLease || await this.store.wasLeaseHeld(id).catch(() => false);
    if (!imported && !leaseHeld) return false;
    const audit = await this.store.getOperation(id).catch(() => null);
    const op = audit?.operation;
    // Could not read the row: skip this pass rather than send a lease-held or imported reply unchecked.
    if (!op) return true;
    if (!isStaleRelease({ firstPreparedAt: op.firstPreparedAt ?? record.firstPreparedAt ?? null, preparedAt: op.preparedAt, holdDetail: op.holdDetail ?? null }, Date.now())) return false;
    if (memoryLease || heldForLease) await this.store.markLeaseHeld(id).catch(() => undefined);
    // A refused retirement is never "sent anyway": the row is left for the next pass.
    await this.retireStale(id, imported ? 'parked-at-startup' : 'held-lease');
    return true;
  }
  /** §2 — the automatic retirement (import, send site, forward recovery). Runs inside a recovery
   * pass, so it never takes the pass single-flight; it goes straight to the store. */
  async retireStale(operationId: string, cause: 'parked-at-startup' | 'held-lease' | 'overtaken'): Promise<RetireResult> {
    let result: RetireResult;
    try { result = await this.store.retireHeldOperation({ operationId, reason: 'stale-hold-handed-back', actor: 'system:stale-bound', cause }); }
    catch { return { retired: false, refusal: 'store-unavailable' }; }
    if (result.retired) await this.notifyRetired(operationId, result.topicId);
    return result;
  }
  /** §5 — the operator's retire by id. Waits for a running recovery pass (at most 30 s) and holds
   * the single-flight while it writes, so it never interleaves with a pass. */
  async retireHeld(input: { operationId: string; actor: string; note?: string | null; supersededBy?: string | null }): Promise<RetireResult | { retired: false; refusal: 'recovery-busy' }> {
    const deadline = Date.now() + 30_000;
    while (this.recovering) {
      const left = deadline - Date.now();
      if (left <= 0) return { retired: false, refusal: 'recovery-busy' };
      await Promise.race([this.#passDone, new Promise(resolve => setTimeout(resolve, Math.min(left, 1000)))]);
    }
    this.beginPass();
    try {
      const result = await this.store.retireHeldOperation({ operationId: input.operationId, reason: 'retired-by-operator', actor: input.actor,
        note: input.note ?? null, supersededBy: input.supersededBy ?? null });
      if (result.retired) { this.service.forgetTerminalHold(input.operationId); await this.notifyRetired(input.operationId, result.topicId); }
      return result;
    } finally { this.endPass(); }
  }
  /** §3 — the holder retired a reply this machine forwarded: end it and record the retirement in one transaction. */
  async recordHolderRetired(operationId: string, reason: RetirementReason, machineId: string, detail: Record<string, unknown> | null): Promise<boolean> {
    const ok = await this.store.recordHolderRetirement({ operationId, reason, holderMachineId: machineId, detail });
    if (ok) await this.notifyRetired(operationId, (await this.store.getRetirement(operationId).catch(() => null))?.topicId ?? null);
    return ok;
  }
  private async notifyRetired(operationId: string, topicId: string | null): Promise<void> {
    this.service.forgetTerminalHold(operationId);
    try { await this.options.onRetired?.({ operationId, topicId }); } catch { /* the held summary refresh carries it */ }
  }
  /** §4 — tell the author of each retired reply (session line), else one hub item per topic.
   * Bounded: 20 due rows per pass; a failed try backs off; after 20 tries it is given up and
   * reported through DegradationReporter, never silently dropped. */
  async reportRetirements(now = Date.now()): Promise<number> {
    let rows: RetirementRow[];
    try { rows = await this.store.unreportedRetirements({ now, limit: 20 }); } catch { return 0; }
    let reported = 0;
    const hub = new Map<string, { rows: RetirementRow[]; uncertain: boolean }>();
    for (const row of rows) {
      if (this.closed) break;
      try {
        const audit = await this.store.getOperation(row.operationId);
        const record = audit ? JSON.parse(audit.record.envelopeJson) as TelegramOriginRecord : null;
        const uncertain = row.priorLastAttempt === 'outcome-unknown' || row.priorLastAttempt === 'local-sent';
        const binding = record ? this.retirementAuthor(record) : null;
        if (record && record.producerKind !== 'imported-legacy' && record.originMachineId !== this.options.identity.originMachineId) {
          // A reply another machine wrote: that machine's author reads the reason through its receipt.
          if (await this.store.markRetirementReport({ operationId: row.operationId, outcome: 'author-elsewhere', now })) { reported++; await this.notifyRetired(row.operationId, row.topicId); }
          continue;
        }
        const shown = binding ? await this.originalOperationId(row.operationId) : row.operationId;
        const text = retirementSessionLine({ operationId: shown, ageMs: row.ageMs, reason: row.reason, cause: row.cause, uncertain, actor: row.actor });
        const sent = binding ? await this.sessionLine({ operationId: row.operationId, binding, text, key: 'retire-line' }) : 'no-session';
        if (sent === 'sent' || sent === 'already') {
          // Cleanup is driven from the committed row too, so a crash between the retirement and its
          // first cleanup is healed here (every cleanup step is idempotent).
          if (await this.store.markRetirementReport({ operationId: row.operationId, outcome: 'session-line', now })) { reported++; await this.notifyRetired(row.operationId, row.topicId); }
          continue;
        }
        // Stopped on purpose, or followed by a newer reply that arrived: with its session gone the record is
        // enough; a session that runs but did not take the line is asked again, so its author still hears of it.
        if (row.reason === 'retired-by-operator' || await this.store.newerReplyArrived(row.operationId)) {
          if (sent === 'failed') { await this.failRetirementReport(row, now); continue; }
          if (await this.store.markRetirementReport({ operationId: row.operationId, outcome: 'record-only', now })) { reported++; await this.notifyRetired(row.operationId, row.topicId); }
          continue;
        }
        const key = row.topicId ?? 'none';
        const group = hub.get(key) ?? { rows: [], uncertain: false };
        group.rows.push(row); group.uncertain ||= uncertain;
        // No reply text on the hub item: the hub has no per-conversation read check (the text route does).
        hub.set(key, group);
      } catch { await this.failRetirementReport(row, now); }
    }
    for (const [topicId, group] of hub) {
      try {
        const mixed = new Set(group.rows.map(r => `${r.reason}:${r.cause ?? ''}`)).size > 1;
        await this.options.raiseRetirementItem?.({ topicId: topicId === 'none' ? null : topicId, count: group.rows.length, cause: group.rows[0].cause, mixedCauses: mixed,
          reason: group.rows[0].reason, uncertain: group.uncertain, operationIds: group.rows.map(r => r.operationId), writtenAt: group.rows[0].retiredAt - group.rows[0].ageMs });
        if (!this.options.raiseRetirementItem) throw new Error('retirement-item-unwired');
        for (const row of group.rows) if (await this.store.markRetirementReport({ operationId: row.operationId, outcome: 'attention-item', now })) { reported++; await this.notifyRetired(row.operationId, row.topicId); }
      } catch { for (const row of group.rows) await this.failRetirementReport(row, now); }
    }
    return reported;
  }
  private async failRetirementReport(row: RetirementRow, now: number): Promise<void> {
    if (row.reportAttempts + 1 < 20) { await this.store.markRetirementReport({ operationId: row.operationId, outcome: null, now }).catch(() => false); return; }
    await this.store.markRetirementReport({ operationId: row.operationId, outcome: 'given-up', now }).catch(() => false);
    await this.countOnce(row.operationId, 'retirement-never-handed-back');
    try {
      DegradationReporter.getInstance().report({ feature: 'telegram-origin.retirement-handback', primary: 'Tell the author (or the attention list) that a held reply was not sent',
        fallback: 'The reply stays unsent; its text and audit row remain readable by operation id',
        reason: `hand-back for ${row.operationId} failed 20 times`, impact: 'Nobody was told that this reply was held back.' });
    } catch { /* reporting only */ }
  }
  /** The retired reply's author on THIS machine: a session reply written here, or an imported row attributed to a session. */
  private retirementAuthor(record: TelegramOriginRecord): OriginSessionBinding | null {
    if (record.producerKind === 'imported-legacy') {
      if (record.importedByMachineId !== this.options.identity.originMachineId || !record.sessionId) return null;
      return { sessionId: record.sessionId, harnessId: record.harnessId ?? '' } as OriginSessionBinding;
    }
    return this.authorBinding(record);
  }
  async importLegacyQueue(): Promise<number> {
    if (this.closed || this.importingLegacy || !this.options.bot.token || !this.options.bot.chatId) return 0;
    this.importingLegacy = true;
    let imported = 0;
    try {
      for (const snapshot of await this.store.legacyCandidates()) {
        // One row that cannot be prepared (e.g. an issues-group topic on a machine
        // without issuesChatId) must not block the rest of the queue.
        let operation: ReturnType<TelegramOriginService['prepareImportedLegacy']>;
        // Label the row with what this machine can truthfully say about its
        // author (always its own machine; the session when the reply script
        // recorded its credential digest). A failed lookup degrades to unknown.
        const attribution = await this.service.attributeLegacy(snapshot).catch(() => undefined);
        try { operation = this.service.prepareImportedLegacy(snapshot, this.options.bot.accountId, this.options.bot.chatId, attribution); }
        catch (error) { console.warn(`[telegram-origin] legacy row not imported: ${error instanceof Error ? error.message : String(error)}`); continue; }
        const result = await this.store.importLegacy({ snapshot, admission: operation.admission, staleBefore: Date.now() - STALE_HELD_RELEASE_MS });
        if (result === 'stale-retired') { await this.notifyRetired(operation.record.operationId, Number.isSafeInteger(snapshot.topicId) ? String(snapshot.topicId) : null); continue; }
        if (result) imported++;
      }
      return imported;
    } finally { this.importingLegacy = false; }
  }
  async close(): Promise<void> {
    await this.service.notificationGate?.close?.();
    if (this.closed) return;
    this.closed = true; this.observer.stop(); this.notifier.close(); this.unregister();
    if (this.#leaseRetry) { clearTimeout(this.#leaseRetry.timer); this.#leaseRetry = null; }
    this.capacityOwner?.close();
    const results = await Promise.allSettled([
      ...[...this.browsers.values()].map(browser => browser.executor.close()),
      this.stopNoticeIpc?.(), this.store.retireNoticeOwner(this.ownerBootId),
    ]);
    results.push(...await Promise.allSettled([this.store.close(), this.spool.close()]));
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failures.length === 1) throw failures[0].reason;
    if (failures.length) throw new AggregateError(failures.map(r => r.reason), 'Origin cleanup incomplete');
  }
}
