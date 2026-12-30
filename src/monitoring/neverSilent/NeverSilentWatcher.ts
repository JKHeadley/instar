/**
 * NeverSilentWatcher — the overdue sweep, judgment, action and telling loop
 * (docs/specs/never-silent-conversation.md §3.1–§3.5).
 *
 * Every inbound message to a conversation is an obligation (NeverSilentStore). On each
 * tick, every obligation past its notice deadline is looked at: evidence is gathered
 * (screen since the message, the engine's own login answer, pool facts), the judge on a
 * DIFFERENT engine decides why it is silent, the deterministic policy decides what may be
 * done, and the person is told — by fixed templates, through Instar's own send path, with
 * no LLM. Telling never waits on the judge or the action: a judge that throws, hangs or
 * is switched off still yields the waiting notice.
 *
 * All I/O is injected. Never throws out of tick().
 */
import type { TapAnswer } from '../../messaging/settledCard.js';
import crypto from 'node:crypto';
import { timedSync } from '../timedSync.js';
import { REJECTED_REPLY_NOTICE_AFTER_MS } from './NeverSilentStore.js';
import type { NeverSilentStore, Incident, Obligation, ConversationPlatform, SilenceClass, PendingNotice, PendingNoticeRender, PushBatch, OutcomeRow } from './NeverSilentStore.js';
import { NOBODY_ASKED, type ConversationSilenceJudge, type SilenceVerdict } from './ConversationSilenceJudge.js';
import { decideNeverSilentAction, renderNotice, ASK_BUTTON_TEXT, engineName, STALE_LOGIN_HOLD_MS, STALE_LOGIN_WAIT_REASON, type NeverSilentAction } from './NeverSilentPolicy.js';

/** Shown when the waiting messages were signed by more than one agent (one label frames the whole re-drive). */
export const MIXED_AGENTS_LABEL = 'unknown-agent';

/**
 * SEC-183: a re-drive that carries an agent-signed message. Instar's own instruction (`preamble`)
 * stays OUTSIDE the label and only the waiting messages (`body`) are framed as agent-written,
 * the same split the live respawn path uses (SEC-106 decision 7).
 */
export interface LabelledRedrive {
  preamble: string;
  body: string;
  label: { signedByAgent: string; senderName?: string };
}

/** Why a never-silent notice did not go out. Bounded labels only, never message text. */
export type NoticeUndeliveredReason = 'no-adapter' | 'held-quiet' | 'no-message-id' | 'target-gone' | 'topic-closed' | 'chat-not-found';
const NOTICE_UNDELIVERED_REASONS: ReadonlySet<string> = new Set<NoticeUndeliveredReason>(['no-adapter', 'held-quiet', 'no-message-id', 'target-gone', 'topic-closed', 'chat-not-found']);
export interface NoticeUndelivered { undelivered: NoticeUndeliveredReason }

/** What became of an earlier try, as its send record says. `not-sent` is the only answer that allows a new one. */
export type NoticeSendOutcome = { state: 'delivered'; id: string } | { state: 'pending' | 'unknown' | 'not-sent' };

/** Result of a second-route push (docs/specs/never-silent-notice-delivery.md §2.3). */
export interface OwnerPushResult { outcome: 'accepted' | 'queued' | 'fanned' | 'unconfirmed' | 'unrouted'; reason?: string }

// ── Delivery constants (never-silent-notice-delivery §2.2, §2.3, §9) ──────────
/** Quick attempts at 0 s, 30 s and 90 s after the first. */
export const QUICK_RETRY_GAPS_MS = [30_000, 60_000];
/** `no-adapter` gets one retry after this wait (an adapter can come back after a reconnect). */
export const NO_ADAPTER_WAIT_MS = 60_000;
/** A person who has waited this long hears one line, whether or not the session could be looked at. */
export const WAITING_LINE_AFTER_MS = 5 * 60_000;
/** A notice that did not get out is tried about every minute for an hour, then at the late spacing. */
export const NOTICE_RETRY_GAP_MS = 60_000;
export const NOTICE_RETRY_FOR_MS = 60 * 60_000;
/** A try whose outcome stays open this long counts as unknown: not sent again, told on the phone. */
export const OUTCOME_OPEN_FOR_MS = 10 * 60_000;
export const LATE_SPACING_START_MS = 10 * 60_000;
export const LATE_SPACING_MAX_MS = 6 * 60 * 60_000;
export const LATE_ATTEMPTS_PER_PLATFORM_PER_SWEEP = 5;
export const BRAKE_FAILURES = 3;
export const BRAKE_WINDOW_MS = 2 * 60_000;
export const BRAKE_AUTO_CLEAR_MS = 10 * 60_000;
export const NOTICE_SEND_DEADLINE_MS = 15_000;
export const PUSH_DISPATCH_DEADLINE_MS = 20_000;
export const PUSH_PER_CONVERSATION_WINDOW_MS = 6 * 60 * 60_000;
export const PUSH_DAILY_CEILING = 6;
export const PUSH_NOT_READY_CUTOFF_MS = 10 * 60_000;
/** Failures that say the transport is failing (they feed the brake); per-chat answers never do. */
const TRANSPORT_REASONS = (r: string): boolean => r.startsWith('threw:') || r === 'no-receipt' || r === 'no-message-id' || r === 'no-adapter';
/** Answers that will not change on a retry: straight to the second route. */
const NON_RETRYABLE = new Set(['held-quiet', 'topic-closed', 'target-gone', 'chat-not-found']);

export interface NeverSilentConfig {
  enabled: boolean;
  /** Judge on (off ⇒ every incident is `undetermined` and told). */
  judge: boolean;
  /** Automatic actions (swap / engine move). Off until measured (§3.7). */
  actions: boolean;
  frameworkFallback: boolean;
  confidenceFloor: number;
  /** Notice deadline for a new message (ms). */
  noticeAfterMs: number;
}

export interface SessionFacts {
  tmuxSession: string;
  framework: string | null;
  accountId: string | null;
  configHome: string | null;
  alive: boolean;
  startedAt: number | null;
}

export interface NeverSilentDeps {
  reserveWaitingLine?: (platform: ConversationPlatform, key: string) => boolean;
  store: NeverSilentStore;
  config: () => NeverSilentConfig;
  judge: ConversationSilenceJudge | null;
  resolveSession: (platform: ConversationPlatform, key: string) => SessionFacts | null;
  /**
   * With no session here: is the waiting message held in this machine's inbound queue for
   * the other machine that runs the conversation? Returns that machine's id, or null.
   * Absent ⇒ never (single-machine installs).
   */
  awaitingMachine?: (platform: ConversationPlatform, key: string) => string | null;
  capturePane: (tmuxSession: string) => string | null;
  /** Is a look under way, or due, that may find a used-up account behind this silence and say so itself? */
  reasonLookOpen?: (platform: ConversationPlatform, key: string) => boolean;
  authStatus: (framework: string | null, configHome: string | null) => Promise<{ loggedIn: boolean | null; detail?: string } | null>;
  accountFacts: (accountId: string | null) => { id: string | null; status: string | null; loginCheck: string | null; statusCause?: string | null } | null;
  healthyByFramework: () => Record<string, number>;
  sameEngineHealthy: (framework: string | null, excludeAccountId: string | null) => boolean;
  /** An engine other than `stuck`, not in `tried`, with a signed-in account (and an available door). */
  fallbackEngine: (platform: ConversationPlatform, stuck: string | null, tried: string[]) => string | null;
  hints: (pane: string) => string[];
  /** The operator chose this conversation's engine (a non-system pin). */
  isPinned: (platform: ConversationPlatform, key: string) => boolean;
  /** Protected sessions are never moved or swapped. */
  isProtected: (tmuxSession: string) => boolean;
  /** Pool funnel: a judged login failure counts as the CLI sighting (§3.3 a, §3.6). */
  /** Returns the pool's own answer (e.g. marked / already-held / credential-unreadable) for the log. */
  observeLoginExpired: (configHome: string, tmuxSession: string) => Promise<string | void | { reason: string; probe?: 'ok' | 'refused' | 'pending' | 'inconclusive' }>;
  /** Spec stale-process-login-expired: is an in-place refresh in progress or still possible for this session? */
  inPlaceRefreshPossible?: (tmuxSession: string, accountId: string | null) => boolean;
  swap: (session: SessionFacts) => Promise<{ swapped: boolean; reason?: string }>;
  /**
   * Move the conversation to `target` and restart its session there carrying the waiting
   * messages (`redriveText`), the same path as the /route switch. Returns the engine it left.
   */
  applyFallback: (platform: ConversationPlatform, key: string, target: string, by: 'automatic' | 'tap', redriveText: string, labelled?: LabelledRedrive) => Promise<{ ok: boolean; from: string | null; fromUpdatedBy: string | null; reason?: string }>;
  /** Undo this feature's move once the original login works (only if nobody changed it since), restoring who set it. */
  restoreFallback: (platform: ConversationPlatform, key: string, from: string | null, fromUpdatedBy: string | null) => Promise<boolean>;
  /**
   * Send a notice. Returns the platform message id, or why it was not delivered: an object with a
   * bounded reason, or null when the sender cannot say. The watcher logs the reason on the
   * notice-undelivered row so an unknown outcome is never invisible (CMT-2078).
   */
  sendNotice: (platform: ConversationPlatform, key: string, text: string, button?: { text: string; data: string }, sendId?: string, kind?: PendingNotice['kind']) => Promise<string | null | NoticeUndelivered>;
  /** What became of the try with this number. Null = this platform keeps no record of a send. */
  noticeOutcome?: (platform: ConversationPlatform, key: string, sendId: string) => Promise<NoticeSendOutcome | null>;
  repairStarted: (accountId: string | null) => boolean;
  accountHealthy: (accountId: string) => boolean;
  /**
   * Another machine has provably taken this conversation (ownership active there and no inbound
   * message queued here), so this machine stops speaking for it (§2.3). Absent ⇒ never.
   */
  handedOff?: (platform: ConversationPlatform, key: string) => boolean;
  /** Second route: one push to the owner's phones for a batch (§2.3). Absent ⇒ every push is `unrouted: no-push-route`. */
  notifyOwner?: (batch: PushBatch) => Promise<OwnerPushResult>;
  /** Cheap readiness for an `unrouted` notice's re-check: push on, credentials, a phone or a peer. */
  pushReadiness?: () => boolean;
  /** One measured outcome per notice (§2.4), written to the feature-evidence log with `subject`. */
  recordOutcome?: (row: OutcomeRow) => void;
  /** A bug signal (e.g. `held-quiet` after the floor fix), reported once per process. */
  reportDegradation?: (what: string, detail: string) => void;
  log?: (event: Record<string, unknown>) => void;
  now?: () => number;
}

const ASK_PREFIX = 'ns:m:';
export function askCallbackData(nonce: string): string { return `${ASK_PREFIX}${nonce}`; }
export function parseAskCallback(data: string): string | null {
  const m = /^ns:m:([0-9a-f]{24})$/.exec(data);
  return m ? m[1]! : null;
}

/** First judge call is free; later ones wait 60 s, doubling, up to 10 minutes (spend bound, No Unbounded Loops). */
export const JUDGE_BACKOFF_BASE_MS = 60_000;
export const JUDGE_BACKOFF_MAX_MS = 10 * 60_000;
/** A new silence this soon after a move back asks instead of moving again (the repair did not hold). */
export const RESTORE_FLAP_WINDOW_MS = 6 * 60 * 60_000;

/** "It's still being worked on", or "still running" when nobody could be asked, is told only this long after the message arrived; every other notice keeps its own deadline. */
export const WORKING_NOTICE_AFTER_MS = 10 * 60_000;
/** A working session that is missing this long has stopped. A shorter gap is a restart or a move. */
export const STOPPED_AFTER_MS = 60_000;

const NOT_LOOKED_YET = 'not-looked-yet';
const RECEIPT_ONLY = 'receipt-only';
/** A screen that changed this recently shows a session at work: a standby line that says so is still true. */
export const WORK_SHOWN_FOR_MS = 60_000;
/** The five-minute line waits at most this long for a look that may name the reason. */
export const REASON_LOOK_MAX_MS = 2 * 60_000;
/** After a mere receipt, this long without a sign of work brings one line. */
export const RECEIPT_QUIET_MS = 10 * 60_000;
/** A session that works on for this long after its receipt is no longer watched for it. */
export const RECEIPT_WATCH_FOR_MS = 6 * 60 * 60_000;

export class NeverSilentWatcher {
  private readonly inflight = new Set<string>();
  /** Since when a conversation's session has been missing (in memory: a restart only waits one minute more). */
  private readonly missingSince = new Map<string, number>();
  /** One recovery at a time per conversation: the sweep and a tap queue behind each other. */
  private readonly locks = new Map<string, Promise<unknown>>();
  /** Notices with a try under way (the sweep and the five-minute check never try the same one side by side). */
  private readonly trying = new Set<string>();
  /** Tries whose send outlived the wait for it: what it came to, once it ends. */
  private readonly late = new Map<string, NoticeSendOutcome>();
  private withLock<T>(k: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(k) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.locks.set(k, next.catch(() => undefined));
    return next;
  }
  private readonly now: () => number;
  constructor(private readonly d: NeverSilentDeps) {
    this.now = d.now ?? (() => Date.now());
  }

  // ── Inputs from the message logs ────────────────────────────────────────────

  onInbound(platform: ConversationPlatform, key: string, inboundMessageId: string, text: string, senderName?: string): void {
    const cfg = this.d.config();
    if (!cfg.enabled) return;
    try { this.d.store.accept({ platform, conversationKey: key, inboundMessageId, text, senderName, deadlineMs: cfg.noticeAfterMs }); }
    catch (err) { this.log({ event: 'accept-failed', platform, key, error: String(err) }); }
  }

  /**
   * SEC-183: the ingress point that owns the signed label (SEC-106) says this inbound message was
   * written by an agent through a person's account. Never derived from message text.
   */
  onSignedInbound(platform: ConversationPlatform, key: string, inboundMessageId: string, signedByAgent: string): void {
    if (!this.d.config().enabled) return;
    try { this.d.store.labelSigned(platform, key, inboundMessageId, signedByAgent); }
    catch (err) { this.log({ event: 'label-failed', platform, key, error: String(err) }); }
  }

  /**
   * A delivered agent reply (not a standby, not Instar's own notice). A mere receipt closes the case like any reply, but the
   * conversation stays under watch until the result is there.
   */
  onReply(platform: ConversationPlatform, key: string, receipt = false): void {
    if (!this.d.config().enabled) return;
    try {
      const closed = this.d.store.recordReply(platform, key, this.now(), receipt);
      if (closed.length) {
        const inc = this.d.store.openIncident(platform, key);
        if (inc && this.d.store.openFor(platform, key).length === 0) this.d.store.closeIncident(inc.id, 'answered');
      }
    } catch (err) { this.log({ event: 'reply-failed', platform, key, error: String(err) }); }
  }

  onStandby(platform: ConversationPlatform, key: string): void {
    if (!this.d.config().enabled) return;
    const seen = this.screens.get(`${platform}:${key}`);
    if (seen) seen.changedAt = this.now(); // the person just heard something: the ten minutes begin anew
    try { this.d.store.recordStandby(platform, key); } catch { /* @silent-fallback-ok — worst case a waiting notice is also sent */ }
  }

  /** The line that names a used-up account is out: the waiting messages are told, and no line without a reason follows. */
  onReasonTold(platform: ConversationPlatform, key: string): void {
    if (this.d.config().enabled) this.safe(() => this.d.store.markCovered(this.d.store.openFor(platform, key).map((o) => o.id), 'waiting'), undefined);
  }

  // ── The sweep ───────────────────────────────────────────────────────────────

  async tick(): Promise<void> {
    const cfg = this.d.config();
    if (!cfg.enabled) return;
    this.sweepStartedAt = this.now();
    this.lateTriesThisSweep.clear();
    this.flushEvidenceOutbox();
    try { await this.replayUnfinishedBatches(); } catch (err) { this.log({ event: 'replay-failed', error: String(err) }); }
    try { await this.retryDue(); } catch (err) { this.log({ event: 'retry-sweep-failed', error: String(err) }); }
    let groups: ReturnType<NeverSilentStore['overdueConversations']> = [];
    try { groups = this.d.store.overdueConversations(this.now()); } catch (err) { this.log({ event: 'sweep-failed', error: String(err) }); }
    for (const g of groups) {
      const k = `${g.platform}:${g.conversationKey}`;
      if (this.inflight.has(k)) continue;
      this.inflight.add(k);
      try { await this.withLock(k, () => this.handleConversation(g.platform, g.conversationKey, cfg)); }
      catch (err) { this.log({ event: 'handle-failed', platform: g.platform, key: g.conversationKey, error: String(err) }); }
      finally { this.inflight.delete(k); }
    }
    try { await this.restoreMoved(); } catch (err) { this.log({ event: 'restore-failed', error: String(err) }); }
    try { await this.dispatchPushBatch(); } catch (err) { this.log({ event: 'push-dispatch-failed', error: String(err) }); }
  }

  /**
   * The five-minute check. It has its own timer and asks no judge and no login check, so nothing that hangs for one
   * conversation keeps a waiting person without a line. It also carries a notice that did not get out.
   */
  async waitingPass(): Promise<void> {
    if (!this.d.config().enabled) return;
    this.lateTriesThisSweep.clear();
    // The look at the screens comes first, so that a notice tried again below knows about it too.
    const waiting = this.d.store.overdueConversations(this.now());
    const keys = new Set(waiting.map((g) => `${g.platform}:${g.conversationKey}`));
    for (const k of this.waitingScreens.keys()) if (!keys.has(k)) this.waitingScreens.delete(k);
    for (const g of waiting) if (g.obligations.some((o) => o.standbySeenAt !== undefined)) this.lookForWork(g.platform, g.conversationKey);
    await Promise.all(this.d.store.incidentsWithPending()
      .map((i) => this.retryIncident(i.id).catch((err) => this.log({ event: 'retry-failed', incident: i.id, error: String(err) }))));
    await Promise.all(waiting.map((g) => this.tellWaiting(g.platform, g.conversationKey)
      .catch((err) => this.log({ event: 'handle-failed', platform: g.platform, key: g.conversationKey, error: String(err) }))));
    await this.watchReceipts();
  }

  /** When the screen last changed of a session whose message is still open after a standby line. In memory: a restart only waits a minute more. */
  private readonly waitingScreens = new Map<string, { screen: string; changedAt: number }>();

  /** Looks at the session's screen and notes when it changed. Words on a still screen are no work. */
  private lookForWork(platform: ConversationPlatform, key: string): void {
    const k = `${platform}:${key}`, session = this.safe(() => this.d.resolveSession(platform, key), null);
    const screen = session?.alive ? this.safe(() => this.d.capturePane(session.tmuxSession), null) : null;
    if (!screen) { this.waitingScreens.delete(k); return; }
    const now = crypto.createHash('sha256').update(screen).digest('hex');
    if (this.waitingScreens.get(k)?.screen !== now) this.waitingScreens.set(k, { screen: now, changedAt: this.now() });
  }
  /** A standby line says that the session is at work. That stands for five minutes, and after them for as long as the screen showed work within the last minute.
   *  And a look that may name the reason goes first, for two minutes at most. */
  private standbyHolds(platform: ConversationPlatform, key: string, open: Obligation[]): boolean {
    if (this.now() - Math.min(...open.map((o) => o.acceptedAt)) < WAITING_LINE_AFTER_MS + REASON_LOOK_MAX_MS
      && this.safe(() => this.d.reasonLookOpen?.(platform, key) ?? false, false)) return true;
    const heard = open.flatMap((o) => o.standbySeenAt ?? []);
    const seen = this.waitingScreens.get(`${platform}:${key}`);
    return heard.length > 0 && (this.now() - Math.max(...heard) < WAITING_LINE_AFTER_MS || (!!seen && this.now() - seen.changedAt < WORK_SHOWN_FOR_MS));
  }

  /** When the screen of a session under watch last changed. In memory: after a restart the ten minutes begin anew. */
  private readonly screens = new Map<string, { screen: string; changedAt: number }>();

  /** A receipt came and nothing after it. A session that shows work gets no line; one that shows none for ten minutes gets one. */
  private async watchReceipts(): Promise<void> {
    const groups = new Map<string, Obligation[]>();
    for (const o of this.d.store.receiptsOnly()) groups.set(`${o.platform}:${o.conversationKey}`, [...(groups.get(`${o.platform}:${o.conversationKey}`) ?? []), o]);
    for (const k of this.screens.keys()) if (!groups.has(k)) this.screens.delete(k);
    await Promise.all([...groups].map(([k, rows]) => this.watchReceipt(k, rows).catch((err) => this.log({ event: 'handle-failed', key: k, error: String(err) }))));
  }

  private async watchReceipt(k: string, rows: Obligation[]): Promise<void> {
    const { platform, conversationKey: key } = rows[0]!, t = this.now(), receiptAt = Math.max(...rows.map((o) => o.closedAt ?? 0));
    if (t - receiptAt >= RECEIPT_WATCH_FOR_MS) { this.d.store.endReceiptWatch(platform, key); return; }
    // A newer message of the person has its own line; another machine that leads the conversation speaks itself.
    if (this.d.store.openFor(platform, key).length || this.safe(() => this.d.handedOff?.(platform, key) ?? false, false)) return;
    const session = this.safe(() => this.d.resolveSession(platform, key), null);
    if (!session && this.safe(() => this.d.awaitingMachine?.(platform, key) ?? null, null)) return;
    const screen = session?.alive ? this.safe(() => this.d.capturePane(session.tmuxSession), null) || null : '';
    const seen = this.screens.get(k);
    if (screen === null) {
      // Whether it works cannot be seen: no line, and the ten minutes begin anew once it can.
      if (seen?.screen !== 'unknown') this.log({ event: 'receipt-work-unknown', platform, key });
      this.screens.set(k, { screen: 'unknown', changedAt: t });
      return;
    }
    const now = crypto.createHash('sha256').update(screen).digest('hex');
    if (seen?.screen !== now) { this.screens.set(k, { screen: now, changedAt: t }); return; }
    if (t - Math.max(receiptAt, seen.changedAt) < RECEIPT_QUIET_MS) return;
    const incident = this.d.store.ensureIncident(platform, key, {
      sessionName: session?.tmuxSession ?? null, framework: session?.framework ?? null, accountId: session?.accountId ?? null,
    });
    if (incident.pending?.waiting || incident.pending?.status) return;
    await this.firstSend(platform, key, incident, 'waiting', `waiting|${RECEIPT_ONLY}`, { silenceClass: 'undetermined', waitingReason: RECEIPT_ONLY });
  }

  private async tellWaiting(platform: ConversationPlatform, key: string): Promise<void> {
    const t = this.now(), open = this.d.store.openFor(platform, key);
    if (!open.some((o) => t - o.acceptedAt >= WAITING_LINE_AFTER_MS)) return;
    // Whatever the person already saw since the oldest open message counts: one line, not two.
    if (open.some((o) => o.coveredBy.length) || this.standbyHolds(platform, key, open)) return;
    // A refused answer has its own, later line; an answer that is only held is on its way.
    if (open.some((o) => o.replyRejectedAt !== undefined)) return;
    if (this.d.store.openSendHolds().some((h) => h.platform === platform && h.conversationKey === key && t - h.heldAt < WAITING_LINE_AFTER_MS)) return;
    // Another machine leads the conversation, or runs it while its message waits here: that machine speaks.
    if (this.safe(() => this.d.handedOff?.(platform, key) ?? false, false)) return;
    const session = this.safe(() => this.d.resolveSession(platform, key), null);
    if (!session && this.safe(() => this.d.awaitingMachine?.(platform, key) ?? null, null)) return;
    const incident = this.d.store.ensureIncident(platform, key, {
      sessionName: session?.tmuxSession ?? null, framework: session?.framework ?? null, accountId: session?.accountId ?? null,
    });
    if (incident.pending?.waiting || incident.pending?.status) return;
    await this.firstSend(platform, key, incident, 'waiting', `waiting|${NOT_LOOKED_YET}`, { silenceClass: 'undetermined', waitingReason: NOT_LOOKED_YET });
  }

  private async handleConversation(platform: ConversationPlatform, key: string, cfg: NeverSilentConfig): Promise<void> {
    const session = this.safe(() => timedSync('NeverSilentWatcher.resolveSession', () => this.d.resolveSession(platform, key)), null);
    const open = this.d.store.openFor(platform, key);
    if (!open.length) return;
    const incident = this.d.store.ensureIncident(platform, key, {
      sessionName: session?.tmuxSession ?? null, framework: session?.framework ?? null, accountId: session?.accountId ?? null,
    });

    // A rejection is a receipt fact, not an inference about the engine. Never
    // replay the withheld text or swap accounts to get around its authority.
    if (this.rejectedNoticeDue(open)) {
      if (incident.silenceClass !== 'outbound-review') this.d.store.updateIncident(incident.id, {
        silenceClass: 'outbound-review', confidence: 1, judgeRoute: 'structural',
        evidence: 'An outbound reply was rejected; no later reply delivery was recorded.', action: 'tell',
      });
      await this.sendStatus(platform, key, incident, open, {
        silenceClass: 'outbound-review', action: 'tell', outcome: null, target: null,
      });
      return;
    }
    if (open.at(-1)?.replyRejectedAt !== undefined) return;
    const { verdict, revision } = await this.judgeSafely(incident, session, open, cfg);
    let decision: { action: NeverSilentAction; reason: string; target?: string } = { action: 'tell', reason: 'no verdict' };
    let loginProbe: 'ok' | 'refused' | 'pending' | 'inconclusive' | undefined;
    {
      if (verdict.silenceClass === 'engine-login' && verdict.confidence >= cfg.confidenceFloor && !verdict.truncated && session?.configHome) {
        try {
          const r = await this.d.observeLoginExpired(session.configHome, session.tmuxSession);
          if (r && typeof r === 'object') loginProbe = r.probe;
          this.log({ event: 'pool-observed', incident: incident.id, result: typeof r === 'string' ? r : r && typeof r === 'object' ? r.reason : 'ok' });
        } catch { this.log({ event: 'pool-observed', incident: incident.id, result: 'error' }); }
      }
      decision = decideNeverSilentAction({
        silenceClass: verdict.silenceClass,
        confidence: verdict.confidence,
        truncated: verdict.truncated,
        actionsSinceMessage: verdict.actionsSinceMessage,
        pinned: this.safe(() => this.d.isPinned(platform, key), true),
        actionsEnabled: cfg.actions,
        frameworkFallbackEnabled: cfg.frameworkFallback,
        confidenceFloor: cfg.confidenceFloor,
        sameEngineHealthy: this.safe(() => this.d.sameEngineHealthy(session?.framework ?? null, session?.accountId ?? null), false),
        fallbackEngine: this.safe(() => this.d.fallbackEngine(platform, session?.framework ?? null, [session?.framework ?? '', ...incident.triedFrameworks].filter(Boolean)), null),
        swapTried: incident.attempts > 0,
        protectedSession: !!session && this.safe(() => this.d.isProtected(session.tmuxSession), true),
        recentlyRestored: (() => { const at = this.d.store.lastRestoreAt(platform, key); return at !== null && this.now() - at < RESTORE_FLAP_WINDOW_MS; })(),
        loginProbe,
        inPlaceRefreshPossible: !!session && this.safe(() => this.d.inPlaceRefreshPossible?.(session.tmuxSession, session.accountId ?? null) ?? false, false),
        staleHoldExpired: incident.staleLoginWaitStartedAt !== undefined && this.now() - incident.staleLoginWaitStartedAt >= STALE_LOGIN_HOLD_MS,
      });
    }
    const cls: SilenceClass = verdict.silenceClass;

    if (decision.action === 'wait' && decision.reason === STALE_LOGIN_WAIT_REASON) {
      // A stale-login restart is under way: the persisted clock starts at the first hold-off.
      if (incident.staleLoginWaitStartedAt === undefined) this.d.store.updateIncident(incident.id, { staleLoginWaitStartedAt: this.now() });
      await this.sendWaitingIfUncovered(platform, key, incident, open, 'engine-login', 'restarting-sign-in');
      return;
    }
    if (decision.action === 'wait') {
      // Still working: only the waiting notice, and only when no standby line already covered it.
      if (session?.alive) await this.sendWaitingIfUncovered(platform, key, incident, open, 'working-slow');
      return;
    }

    let outcome: 'started' | 'succeeded' | 'refused' | 'exhausted' | null = null;
    let askReason: 'pinned' | 'replay' | undefined;
    const current = this.d.store.getIncident(incident.id) ?? incident;
    const alreadyActed = current.action === decision.action && current.outcome !== null && current.actedRevision === revision;
    if (!alreadyActed && session) {
      if (decision.action === 'swap') {
        const r = await this.safeAsync(() => this.d.swap(session), { swapped: false, reason: 'swap threw' });
        outcome = r.swapped ? 'succeeded' : 'refused';
        this.d.store.updateIncident(incident.id, { attempts: incident.attempts + 1 });
      } else if (decision.action === 'fallback' && decision.target) {
        outcome = await this.moveConversation(platform, key, incident, decision.target, 'automatic');
      } else if (decision.action === 'ask-fallback' && decision.target) {
        askReason = this.safe(() => this.d.isPinned(platform, key), true) ? 'pinned' : 'replay';
        outcome = 'started';
      }
    } else if (alreadyActed) {
      outcome = current.outcome as typeof outcome;
      if (decision.action === 'ask-fallback') askReason = this.safe(() => this.d.isPinned(platform, key), true) ? 'pinned' : 'replay';
    }
    this.d.store.updateIncident(incident.id, { action: decision.action, outcome, actedRevision: revision });

    if (cls === 'undetermined' || cls === 'other') {
      if (verdict.route !== NOBODY_ASKED) await this.sendWaitingIfUncovered(platform, key, incident, open, cls);
      else if (session?.alive) await this.sendWaitingIfUncovered(platform, key, incident, open, cls, NOBODY_ASKED);
      return;
    }
    await this.sendStatus(platform, key, incident, open, {
      silenceClass: cls, action: decision.action, outcome, target: decision.target ?? null, askReason,
    });
  }

  private async judgeSafely(incident: Incident, session: SessionFacts | null, open: Obligation[], cfg: NeverSilentConfig): Promise<{ verdict: SilenceVerdict; revision: string }> {
    const verdict = await this.judgeOnce(incident, session, open, cfg);
    return { verdict: verdict.v, revision: verdict.revision };
  }

  private async judgeOnce(incident: Incident, session: SessionFacts | null, open: Obligation[], cfg: NeverSilentConfig): Promise<{ v: SilenceVerdict; revision: string }> {
    const pane = session ? (this.safe(() => this.d.capturePane(session.tmuxSession), null) ?? '') : '';
    const auth = session ? await this.safeAsync(() => this.d.authStatus(session.framework, session.configHome), null) : null;
    const account = this.safe(() => this.d.accountFacts(session?.accountId ?? null), null);
    // No session here can mean the message is held for the machine that runs the conversation,
    // not that a session stopped (fb-faa9d074-e09: "the session stopped running" for one that never began).
    const awaiting = session ? null : this.safe(() => this.d.awaitingMachine?.(incident.platform, incident.conversationKey) ?? null, null);
    const revision = crypto.createHash('sha256').update(JSON.stringify({
      pane, auth, account: account?.status, check: account?.loginCheck, s: session?.tmuxSession, st: session?.startedAt, open: open.map((o) => o.id), aw: awaiting,
    })).digest('hex').slice(0, 16);
    // Unchanged evidence reuses the last verdict (no new call), except a working-slow one, which is
    // re-judged — but never sooner than the backoff allows, whatever changed on screen.
    const n = incident.judgeCount ?? 0;
    const wait = n === 0 ? 0 : Math.min(JUDGE_BACKOFF_BASE_MS * 2 ** (n - 1), JUDGE_BACKOFF_MAX_MS);
    // A session that was working (or that nobody could be asked about) and is missing now: no model is asked. After a minute it has stopped; until then it may be restarting.
    const k = `${incident.platform}:${incident.conversationKey}`;
    if (session?.alive) this.missingSince.delete(k);
    else if (!this.missingSince.has(k)) this.missingSince.set(k, this.now());
    const missing = (incident.silenceClass === 'working-slow' || incident.judgeRoute === NOBODY_ASKED) && !session?.alive;
    const stopped = missing && this.now() - this.missingSince.get(k)! >= STOPPED_AFTER_MS;
    const inBackoff = missing ? !stopped
      : incident.silenceClass !== 'outbound-review' && !!incident.silenceClass && incident.lastJudgedAt !== undefined && this.now() - incident.lastJudgedAt < wait;
    if (inBackoff || (!stopped && incident.evidenceRevision === revision && incident.silenceClass && incident.silenceClass !== 'working-slow' && incident.silenceClass !== 'outbound-review')) {
      return { revision: incident.evidenceRevision ?? revision, v: {
        silenceClass: incident.silenceClass!, confidence: incident.confidence ?? 0, route: incident.judgeRoute ?? 'cached',
        evidence: incident.evidence ?? '', truncated: incident.cachedVerdict?.truncated ?? false,
        actionsSinceMessage: incident.cachedVerdict?.actionsSinceMessage ?? 'unknown', calls: 0,
      } };
    }
    if (!session && awaiting) {
      const v: SilenceVerdict = { silenceClass: 'waiting-for-machine', confidence: 1, route: 'structural', evidence: `message held for machine ${awaiting}`, truncated: false, actionsSinceMessage: 'none', calls: 0 };
      this.recordVerdict(incident, v, revision);
      return { v, revision };
    }
    if (!session || stopped) {
      const v: SilenceVerdict = { silenceClass: 'crashed', confidence: 1, route: 'structural', evidence: session ? 'the session is no longer running' : 'no session for this conversation', truncated: false, actionsSinceMessage: 'unknown', calls: 0 };
      this.recordVerdict(incident, v, revision);
      return { v, revision };
    }
    if (!cfg.judge || !this.d.judge) {
      const v: SilenceVerdict = { silenceClass: 'undetermined', confidence: 0, route: 'judge-off', evidence: 'judge switched off', truncated: false, actionsSinceMessage: 'unknown', calls: 0 };
      this.recordVerdict(incident, v, revision);
      return { v, revision };
    }
    const oldest = open.reduce((m, o) => Math.min(m, o.acceptedAt), Number.POSITIVE_INFINITY);
    this.d.store.updateIncident(incident.id, { lastJudgedAt: this.now(), judgeCount: n + 1 });
    let v: SilenceVerdict;
    try {
      v = await this.d.judge.judge({
        framework: session.framework,
        authStatus: auth,
        account,
        healthyByFramework: this.safe(() => this.d.healthyByFramework(), {}),
        timing: { acceptedAt: Number.isFinite(oldest) ? oldest : this.now(), now: this.now(), sessionAlive: session.alive, startedFirstTurn: null },
        pane,
        hints: this.safe(() => this.d.hints(pane), []),
      });
    } catch (err) {
      v = { silenceClass: 'undetermined', confidence: 0, route: 'error', evidence: `judge threw: ${String(err).slice(0, 120)}`, truncated: false, actionsSinceMessage: 'unknown', calls: 0 };
    }
    this.recordVerdict(incident, v, revision);
    return { v, revision };
  }

  private recordVerdict(incident: Incident, v: SilenceVerdict, revision: string): void {
    this.d.store.updateIncident(incident.id, {
      silenceClass: v.silenceClass, confidence: v.confidence, judgeRoute: v.route, evidence: v.evidence, evidenceRevision: revision,
      cachedVerdict: { truncated: v.truncated, actionsSinceMessage: v.actionsSinceMessage },
    });
    this.log({ event: 'verdict', incident: incident.id, class: v.silenceClass, confidence: v.confidence, route: v.route, truncated: v.truncated, actions: v.actionsSinceMessage, calls: v.calls });
  }

  /** The waiting messages, re-delivered into the moved conversation with the "why it is late" instruction. */
  buildRedriveText(incident: Incident, target: string, open: Obligation[]): string {
    const { header, bodies } = this.redriveParts(incident, target, open);
    return [header, '', ...bodies].join('\n');
  }

  /**
   * SEC-183: the labelled form of the re-drive, or null when no waiting message was agent-signed
   * (then the re-drive is byte-identical to before). If ANY waiting message was signed, the whole
   * body is framed as agent-written: a person's message read as an agent's loses authority, which
   * is safe; an agent's message read as the person's gains it, which is the SEC-106 class. With
   * more than one signing agent the label cannot name one, so it says `unknown-agent`.
   */
  buildLabelledRedrive(incident: Incident, target: string, open: Obligation[]): LabelledRedrive | null {
    const withText = open.filter((o) => o.text);
    const agents = [...new Set(withText.map((o) => o.signedByAgent).filter((a): a is string => typeof a === 'string' && a.length > 0))];
    if (agents.length === 0) return null;
    const { header, bodies } = this.redriveParts(incident, target, open);
    const signer = agents.length === 1 ? agents[0] : MIXED_AGENTS_LABEL;
    const senders = [...new Set(withText.map((o) => o.senderName).filter((n): n is string => typeof n === 'string' && n.length > 0))];
    return {
      preamble: header,
      body: bodies.join('\n'),
      label: { signedByAgent: signer, ...(senders.length === 1 ? { senderName: senders[0] } : {}) },
    };
  }

  private redriveParts(incident: Incident, target: string, open: Obligation[]): { header: string; bodies: string[] } {
    const why = incident.silenceClass === 'engine-login'
      ? `the ${engineName(incident.framework)} sign-in ran out`
      : incident.silenceClass === 'usage-or-subscription-wall'
        ? `the ${engineName(incident.framework)} account hit its usage limit`
        : 'the previous session stopped';
    const header = `[Instar: ${open.length > 1 ? 'these messages' : 'this message'} waited without an answer because ${why}. `
      + `This conversation now runs on ${engineName(target)}. Begin your reply with one short line saying why it is late, then answer. `
      + 'If something here was already answered in this conversation, say so in one line instead of answering it again.]';
    const bodies = open.filter((o) => o.text).map((o) => (open.length > 1 && o.senderName ? `${o.senderName}: ${o.text}` : o.text!));
    return { header, bodies };
  }

  private async moveConversation(platform: ConversationPlatform, key: string, incident: Incident, target: string, by: 'automatic' | 'tap'): Promise<'succeeded' | 'refused'> {
    const open = this.d.store.openFor(platform, key);
    const text = this.buildRedriveText(incident, target, open);
    const labelled = this.buildLabelledRedrive(incident, target, open);
    const r = await this.safeAsync(() => (labelled
      ? this.d.applyFallback(platform, key, target, by, text, labelled)
      : this.d.applyFallback(platform, key, target, by, text)), { ok: false, from: null, fromUpdatedBy: null, reason: 'move threw' });
    if (!r.ok) {
      this.log({ event: 'fallback-refused', incident: incident.id, target, reason: r.reason });
      return 'refused';
    }
    const tried = [...new Set([...incident.triedFrameworks, ...(incident.framework ? [incident.framework] : [])])];
    this.d.store.updateIncident(incident.id, {
      fallback: { from: r.from, fromUpdatedBy: r.fromUpdatedBy, to: target, appliedAt: this.now(), by },
      triedFrameworks: tried,
    });
    // The waiting messages went into the new session: each gets a fresh notice deadline there.
    for (const o of open) this.d.store.markRedriven(o.id, this.now(), this.d.config().noticeAfterMs);
    this.log({ event: 'fallback-applied', incident: incident.id, from: r.from, to: target, by, redriven: open.length });
    return 'succeeded';
  }

  private async sendWaitingIfUncovered(platform: ConversationPlatform, key: string, incident: Incident, open: Obligation[], cls: SilenceClass, waitingReason?: PendingNoticeRender['waitingReason']): Promise<void> {
    const uncovered = open.filter((o) => !o.coveredBy.includes('waiting'));
    if (!uncovered.length || this.standbyHolds(platform, key, open)) return;
    const render: PendingNoticeRender = { silenceClass: cls, ...(waitingReason ? { waitingReason } : {}) };
    // A waiting notice already in flight carries on through its record (its retry re-renders it).
    const fresh = this.d.store.getIncident(incident.id) ?? incident;
    const slow = cls === 'working-slow' || waitingReason === NOBODY_ASKED;
    const revision = `waiting|${waitingReason === NOBODY_ASKED ? waitingReason : cls}`;
    if (fresh.pending?.waiting) { this.updatePendingRender(fresh, 'waiting', revision, render); return; }
    // Most answers of a working session arrive within ten minutes. Nothing is marked as told here, so the next sweep looks
    // again, and a session that stops before then is told about.
    if (slow && uncovered.every((o) => this.now() - o.acceptedAt < WORKING_NOTICE_AFTER_MS)) return;
    await this.firstSend(platform, key, fresh, 'waiting', revision, render);
  }

  private async sendStatus(platform: ConversationPlatform, key: string, incident: Incident, open: Obligation[],
    s: { silenceClass: SilenceClass; action: NeverSilentAction; outcome: 'started' | 'succeeded' | 'refused' | 'exhausted' | null; target: string | null; askReason?: 'pinned' | 'replay' }): Promise<void> {
    const revision = `${s.silenceClass}|${s.action}|${s.outcome ?? ''}`;
    const fresh = this.d.store.getIncident(incident.id) ?? incident;
    const alreadySent = fresh.notices.some((n) => n.kind === 'status' && n.revision === revision);
    const uncovered = open.filter((o) => !o.coveredBy.includes('status'));
    if (alreadySent && !uncovered.length) return;
    const count = alreadySent ? uncovered.length : open.length;
    let button: { text: string; data: string } | undefined;
    if (s.action === 'ask-fallback' && s.target) {
      // Already tapped (or closed): the person answered; never offer a second button.
      if (fresh.ask && fresh.ask.state !== 'open') return;
      if (fresh.ask && fresh.ask.state === 'open') {
        // One open ask per incident; a later message joins it rather than asking again.
        if (alreadySent) return;
      }
      const nonce = fresh.ask?.state === 'open' ? fresh.ask.nonce : crypto.randomBytes(12).toString('hex');
      button = { text: ASK_BUTTON_TEXT(s.target), data: askCallbackData(nonce) };
      this.d.store.updateIncident(incident.id, { ask: { nonce, state: 'open', sentAt: this.now(), target: s.target } });
    }
    void count; void button;
    const render: PendingNoticeRender = { silenceClass: s.silenceClass, action: s.action, outcome: s.outcome, target: s.target, ...(s.askReason ? { askReason: s.askReason } : {}) };
    const latest = this.d.store.getIncident(incident.id) ?? fresh;
    // A newer revision replaces a pending status notice, keeping its attempts and first-attempt time (§2.1).
    if (latest.pending?.status) { this.updatePendingRender(latest, 'status', revision, render); return; }
    await this.firstSend(platform, key, latest, 'status', revision, render);
  }

  // ── Delivery: retry, park, second route, one outcome (never-silent-notice-delivery) ──

  private sweepStartedAt = 0;
  private readonly lateTriesThisSweep = new Map<ConversationPlatform, number>();
  /** Transport failures per platform (in memory: a restart clears the brake, which only speeds routing). */
  private readonly brakeFailures = new Map<ConversationPlatform, Array<{ at: number; key: string }>>();
  private readonly brakeSetAt = new Map<ConversationPlatform, number>();
  private readonly platformOkAt = new Map<ConversationPlatform, number>();
  /** Notices that became push-bound during this sweep: sent as one batch at its end. */
  private readonly pushBound: Array<{ incidentId: string; kind: 'waiting' | 'status' }> = [];
  private readonly reported = new Set<string>();

  /** A reader-visible send on this platform succeeded (egress hook): the channel works. */
  onPlatformSendOk(platform: ConversationPlatform): void {
    this.platformOkAt.set(platform, this.now());
    if (this.brakeSetAt.has(platform)) {
      this.brakeSetAt.delete(platform);
      this.brakeFailures.delete(platform);
      this.log({ event: 'brake-cleared', platform, by: 'send-ok' });
    }
  }

  /** Is the per-platform brake set? Clears itself after BRAKE_AUTO_CLEAR_MS. */
  brakeSet(platform: ConversationPlatform): boolean {
    const at = this.brakeSetAt.get(platform);
    if (at === undefined) return false;
    if (this.now() - at >= BRAKE_AUTO_CLEAR_MS) {
      this.brakeSetAt.delete(platform);
      this.brakeFailures.delete(platform);
      this.log({ event: 'brake-cleared', platform, by: 'timeout' });
      return false;
    }
    return true;
  }

  private noteSendResult(platform: ConversationPlatform, key: string, reason: string | null): void {
    if (reason === null) { this.onPlatformSendOk(platform); return; }
    if (!TRANSPORT_REASONS(reason)) return;
    const t = this.now();
    const list = (this.brakeFailures.get(platform) ?? []).filter((f) => t - f.at < BRAKE_WINDOW_MS);
    list.push({ at: t, key });
    this.brakeFailures.set(platform, list);
    const distinct = new Set(list.map((f) => f.key)).size;
    if (distinct >= BRAKE_FAILURES && !this.brakeSetAt.has(platform)) {
      this.brakeSetAt.set(platform, t);
      this.log({ event: 'brake-set', platform, failures: list.length });
    }
  }

  private rejectedNoticeDue(open: Obligation[]): boolean {
    // Older versions reopened answered records after clearing their text.
    return open.some(row => row.replyRejectedAt !== undefined && row.text !== null &&
      !row.coveredBy.length &&
      this.now() >= Math.max(row.deadlineAt, row.acceptedAt + REJECTED_REPLY_NOTICE_AFTER_MS));
  }

  private renderPending(incident: Incident, p: Pick<PendingNotice, 'kind' | 'revision' | 'render'>, open: Obligation[]): { text: string; covered: Obligation[]; button?: { text: string; data: string } } | null {
    if (p.render.waitingReason === RECEIPT_ONLY) {
      const rows = this.d.store.receiptsOnly().filter((o) => o.platform === incident.platform && o.conversationKey === incident.conversationKey);
      if (!rows.length || open.length) return null;
      return { covered: rows, text: renderNotice({ kind: 'waiting', count: rows.length, silenceClass: 'undetermined', framework: incident.framework, action: null, outcome: null, waitingReason: RECEIPT_ONLY }) };
    }
    if (p.render.silenceClass === 'outbound-review') {
      if (!this.rejectedNoticeDue(open)) return null;
    } else if (open.at(-1)?.replyRejectedAt !== undefined || this.rejectedNoticeDue(open)) return null;
    if (p.kind === 'waiting') {
      const covered = open.filter((o) => !o.coveredBy.includes('waiting'));
      if (!covered.length || this.standbyHolds(incident.platform, incident.conversationKey, open)) return null;
      const text = renderNotice({ kind: 'waiting', count: covered.length, silenceClass: p.render.silenceClass, framework: incident.framework, action: null, outcome: null,
        ...(p.render.waitingReason ? { waitingReason: p.render.waitingReason } : {}) });
      return { text, covered };
    }
    const alreadySent = incident.notices.some((n) => n.kind === 'status' && n.revision === p.revision);
    const uncovered = open.filter((o) => !o.coveredBy.includes('status'));
    if (!open.length || (alreadySent && !uncovered.length)) return null;
    const count = alreadySent ? uncovered.length : open.length;
    let button: { text: string; data: string } | undefined;
    if (p.render.action === 'ask-fallback' && p.render.target && incident.ask?.state === 'open') {
      button = { text: ASK_BUTTON_TEXT(p.render.target), data: askCallbackData(incident.ask.nonce) };
    }
    const text = renderNotice({
      kind: 'status', count, silenceClass: p.render.silenceClass, framework: incident.framework, action: (p.render.action ?? null) as NeverSilentAction,
      outcome: p.render.outcome ?? null, target: p.render.target ?? null, repairStarted: this.safe(() => this.d.repairStarted(incident.accountId), false), askReason: p.render.askReason,
    });
    return { text, covered: open, ...(button ? { button } : {}) };
  }

  private updatePendingRender(incident: Incident, kind: 'waiting' | 'status', revision: string, render: PendingNoticeRender): void {
    const p = incident.pending?.[kind];
    if (!p || (p.revision === revision && JSON.stringify(p.render) === JSON.stringify(render))) return;
    // Keeps attempts and first-attempt time: a flipping revision never restarts the budget (§2.1).
    p.revision = revision; p.render = render;
    this.d.store.commit();
    this.log({ event: 'notice-revised', incident: incident.id, kind, revision });
  }

  private async firstSend(platform: ConversationPlatform, key: string, incident: Incident, kind: 'waiting' | 'status', revision: string, render: PendingNoticeRender): Promise<void> {
    const open = this.d.store.openFor(platform, key);
    const r = this.renderPending(incident, { kind, revision, render }, open);
    if (!r) return;
    if (kind === 'waiting' && this.d.reserveWaitingLine?.(platform, key) === false) return;
    const noticeKey = this.d.store.nextNoticeKey(incident.id, kind);
    // The brake also covers first attempts: a backlog during an outage goes straight to the push (§2.2).
    if (this.brakeSet(platform)) {
      const p = this.newPending(noticeKey, kind, revision, render, r.covered, 'platform-degraded');
      delete p.conversation.sendId; p.conversation.attempts = 0; p.conversation.state = 'parked'; p.conversation.parkedByBrake = true;
      this.setPending(incident.id, kind, p);
      this.log({ event: 'notice-parked', incident: incident.id, kind, reason: 'platform-degraded' });
      this.becomePushBound(incident.id, kind);
      return;
    }
    // Intent before dispatch (§2.1): the record exists before the first send goes out.
    const p = this.newPending(noticeKey, kind, revision, render, r.covered, 'in-flight');
    this.setPending(incident.id, kind, p);
    const sent = await this.deliverNotice(platform, key, r.text, r.button, p);
    if (!('reason' in sent)) {
      this.noteSendResult(platform, key, null);
      this.markDelivered(incident, kind, revision, r.covered, sent.id);
      this.writeOutcome(incident.id, kind, noticeKey, 'fired', 'notice-sent', { kind, attempts: 1, late: false, covered: r.covered.length });
      this.setPending(incident.id, kind, undefined);
      return;
    }
    this.noteSendResult(platform, key, sent.reason);
    this.d.store.delivery().counters.firstAttemptFailures++;
    this.d.store.commit();
    this.log({ event: 'notice-undelivered', incident: incident.id, kind, revision, reason: sent.reason, attempt: 1 });
    this.afterFailedAttempt(incident.id, kind, sent.reason);
  }

  private newPending(noticeKey: string, kind: 'waiting' | 'status', revision: string, render: PendingNoticeRender, covered: Obligation[], reason: string): PendingNotice {
    const t = this.now();
    return {
      noticeKey, kind, revision, render, obligations: covered.map((o) => o.id),
      conversation: { state: 'retrying', attempts: 1, sendId: `${noticeKey}:1`, firstAttemptAt: t, nextAttemptAt: t, lastAttemptAt: t, lastReason: reason },
      phone: { state: 'none' },
    };
  }

  private setPending(incidentId: string, kind: 'waiting' | 'status', p: PendingNotice | undefined): void {
    const inc = this.d.store.getIncident(incidentId);
    if (!inc) return;
    const pending = { ...(inc.pending ?? {}) };
    if (p) pending[kind] = p; else delete pending[kind];
    this.d.store.updateIncident(incidentId, { pending });
  }

  private markDelivered(incident: Incident, kind: 'waiting' | 'status', revision: string, covered: Obligation[], messageId: string): void {
    this.d.store.markCovered(covered.map((o) => o.id), kind);
    this.d.store.appendNotice(incident.id, { kind, revision, messageId, at: this.now(), covered: covered.map((o) => o.id) });
    this.log({ event: 'notice-sent', incident: incident.id, kind, revision, covered: covered.length });
    this.endReceiptIncident(incident.id, revision);
  }

  /** The incident of a receipt line has no open message to close it: it ends with the line, or when the result comes first. */
  private endReceiptIncident(incidentId: string, revision: string): void {
    const inc = this.d.store.getIncident(incidentId);
    if (inc && revision === `waiting|${RECEIPT_ONLY}` && !this.d.store.openFor(inc.platform, inc.conversationKey).length) this.d.store.closeIncident(incidentId, 'answered');
  }

  /** After a failed conversation attempt: schedule the next quick try, or park and route (§2.2). */
  private afterFailedAttempt(incidentId: string, kind: 'waiting' | 'status', reason: string): void {
    const inc = this.d.store.getIncident(incidentId);
    const p = inc?.pending?.[kind];
    if (!inc || !p) return;
    const c = p.conversation;
    c.lastReason = reason; c.lastAttemptAt = this.now();
    if (reason === 'held-quiet' && !this.reported.has('held-quiet')) {
      this.reported.add('held-quiet');
      this.safe(() => this.d.reportDegradation?.('NeverSilent.heldQuiet', 'a never-silent notice was held as quiet; the never-silent floor was missed'), undefined);
    }
    // A try that may have arrived is not repeated here either: the phone is told instead.
    if (reason === 'target-gone' || reason === 'outcome-unknown') {
      // A deleted topic is never tried again; the push below is a courtesy (§2.2). Its messages are covered
      // for this kind here, so the regular sweep does not start the same notice again.
      c.state = 'gone';
      this.d.store.markCovered(p.obligations, kind);
      this.log({ event: 'notice-parked', incident: incidentId, kind, reason });
      this.becomePushBound(incidentId, kind);
      return;
    }
    // Tried about every minute for the first hour; an answer that will not change on a retry is not.
    const everyMinute = !NON_RETRYABLE.has(reason) && reason !== 'no-adapter' && this.now() - c.firstAttemptAt < NOTICE_RETRY_FOR_MS;
    if (c.state === 'parked') {
      if (everyMinute) { c.nextAttemptAt = this.now() + NOTICE_RETRY_GAP_MS; this.d.store.commit(); return; }
      c.lateSpacingMs = Math.min((c.lateSpacingMs ?? LATE_SPACING_START_MS) * 2, LATE_SPACING_MAX_MS);
      c.nextAttemptAt = this.now() + c.lateSpacingMs;
      this.d.store.commit();
      return;
    }
    const quick = !NON_RETRYABLE.has(reason) && (reason === 'no-adapter' ? c.attempts < 2 : c.attempts <= QUICK_RETRY_GAPS_MS.length);
    if (quick) {
      c.nextAttemptAt = this.now() + (reason === 'no-adapter' ? NO_ADAPTER_WAIT_MS : QUICK_RETRY_GAPS_MS[c.attempts - 1]!);
      this.d.store.commit();
      return;
    }
    c.state = 'parked';
    c.lateSpacingMs = LATE_SPACING_START_MS;
    c.nextAttemptAt = this.now() + (everyMinute ? NOTICE_RETRY_GAP_MS : LATE_SPACING_START_MS);
    this.d.store.commit();
    this.log({ event: 'notice-parked', incident: incidentId, kind, reason });
    this.becomePushBound(incidentId, kind);
  }

  /** Decide the phone route for a parked or non-retryable notice (§2.3). */
  private becomePushBound(incidentId: string, kind: 'waiting' | 'status'): void {
    const inc = this.d.store.getIncident(incidentId);
    const p = inc?.pending?.[kind];
    if (!inc || !p || p.phone.state !== 'none') return;
    const reason = p.conversation.lastReason;
    // A deleted topic: its own outcome whatever the push does (the push is a courtesy).
    if (reason === 'target-gone') this.writeOutcome(incidentId, kind, p.noticeKey, 'held', 'notice-target-gone', { kind, lastReason: reason });
    // A slow but working session never buzzes a phone (parent §3.4).
    if (kind === 'waiting' && p.render.silenceClass === 'working-slow' && !p.render.waitingReason) {
      p.phone = { state: 'suppressed', reason: 'working-slow', at: this.now() };
      this.d.store.commit();
      this.writeOutcome(incidentId, kind, p.noticeKey, 'held', 'notice-slow-not-routed', { kind, lastReason: reason });
      return;
    }
    p.phone = { state: 'dispatching', pushBoundAt: this.now() };
    this.d.store.commit();
    this.pushBound.push({ incidentId, kind });
  }

  /** Re-try due notices, under each conversation's lock (§2.2 "Retries run outside judging"). */
  private async retryDue(): Promise<void> {
    for (const inc of this.d.store.incidentsWithPending()) {
      const k = `${inc.platform}:${inc.conversationKey}`;
      if (this.inflight.has(k)) continue;
      this.inflight.add(k);
      try { await this.withLock(k, () => this.retryIncident(inc.id)); }
      catch (err) { this.log({ event: 'retry-failed', incident: inc.id, error: String(err) }); } // @silent-fallback-ok — logged here, and the incident stays open for the next sweep
      finally { this.inflight.delete(k); }
    }
  }

  /**
   * One more try, after the outcome of the last one was read: delivered = done, still under way = wait, unknown = the
   * person may have it, so it is never sent again. Only a try that provably did not go out is followed by a new one.
   */
  private async nextTry(platform: ConversationPlatform, key: string, incidentId: string, kind: 'waiting' | 'status', p: PendingNotice): Promise<({ id: string } | { reason: string }) & { covered: Obligation[] } | null> {
    const c = p.conversation;
    const covered = (): Obligation[] => this.d.store.byIds(p.obligations);
    this.trying.add(p.noticeKey);
    try {
      if (c.sendId) {
        const last = this.late.get(c.sendId) ?? await this.safeAsync(async () => await this.d.noticeOutcome?.(platform, key, c.sendId!) ?? null, { state: 'pending' as const });
        if (last?.state === 'delivered') { this.late.delete(c.sendId); return { id: last.id, covered: covered() }; }
        if (last?.state === 'pending' && this.now() - c.lastAttemptAt < OUTCOME_OPEN_FOR_MS) {
          c.nextAttemptAt = this.now() + NOTICE_RETRY_GAP_MS; this.d.store.commit(); return null;
        }
        if (last && last.state !== 'not-sent') return { reason: 'outcome-unknown', covered: [] };
      }
      // The answer or a standby line may have arrived while the outcome was read.
      const inc = this.d.store.getIncident(incidentId), r = inc && !inc.closedAt && inc.pending?.[kind] === p ? this.renderPending(inc, p, this.d.store.openFor(platform, key)) : null;
      if (!r) return null;
      if (kind === 'waiting' && this.d.reserveWaitingLine?.(platform, key) === false) {
        c.nextAttemptAt = this.now() + NOTICE_RETRY_GAP_MS;
        this.d.store.commit();
        return null;
      }
      c.attempts += 1; c.lastAttemptAt = this.now(); c.parkedByBrake = false;
      if (c.sendId) this.late.delete(c.sendId);
      c.sendId = `${p.noticeKey}:${c.attempts}`;
      p.obligations = r.covered.map((o) => o.id);
      this.d.store.commit(); // intent before dispatch (§2.1)
      return { ...await this.deliverNotice(platform, key, r.text, r.button, p), covered: r.covered };
    } finally { this.trying.delete(p.noticeKey); }
  }

  private async retryIncident(incidentId: string): Promise<void> {
    for (const kind of ['status', 'waiting'] as const) {
      const inc = this.d.store.getIncident(incidentId);
      const p = inc?.pending?.[kind];
      if (!inc || inc.closedAt || !p || this.trying.has(p.noticeKey)) continue;
      const { platform, conversationKey: key } = inc;
      // A finished record (deleted topic, or handed off) stays on the incident until its messages close, so the
      // regular sweep finds it and never starts the same notice again; it is not tried again.
      if (p.conversation.state === 'gone' && p.conversation.handedOff
        && !this.safe(() => this.d.handedOff?.(platform, key) ?? false, false)) {
        // The other machine no longer provably holds it (gone dark, or it came back): this machine speaks again.
        this.d.store.uncover(p.obligations, kind);
        this.setPending(inc.id, kind, undefined);
        this.log({ event: 'hand-off-undone', incident: inc.id, kind });
        continue;
      }
      if (p.conversation.state === 'gone' && p.phone.state !== 'dispatching') continue;
      if (this.safe(() => this.d.handedOff?.(platform, key) ?? false, false)) {
        if (!p.outcome) this.writeOutcome(inc.id, kind, p.noticeKey, 'held', 'notice-handed-off', { kind });
        // "Sends nothing" (§2.3): covered for its kind here, and the record kept as finished.
        this.d.store.markCovered(p.obligations, kind);
        p.conversation.state = 'gone';
        p.conversation.handedOff = true;
        if (p.phone.state === 'dispatching') p.phone = { ...p.phone, state: 'suppressed', reason: 'handed-off' };
        this.d.store.commit();
        this.log({ event: 'notice-dropped', incident: inc.id, kind, reason: 'handed-off' });
        continue;
      }
      const open = this.d.store.openFor(platform, key);
      const r = this.renderPending(inc, p, open);
      if (!r) {
        this.setPending(inc.id, kind, undefined);
        this.log({ event: 'notice-dropped', incident: inc.id, kind, reason: open.length ? 'covered' : 'answered' });
        this.endReceiptIncident(inc.id, p.revision);
        continue;
      }
      // Phone route re-checks: an unrouted notice whose push may now work; a push not ready yet.
      if (p.phone.state === 'unrouted') {
        // Only a change from not-ready to ready re-tries the push: an unrouted result while "ready" never loops.
        const ready = this.safe(() => this.d.pushReadiness?.() ?? false, false);
        if (ready && p.phone.readyWhenUnrouted === false) {
          p.phone = { state: 'dispatching', pushBoundAt: this.now(), reason: 'readiness-recheck' };
          this.d.store.commit();
          this.pushBound.push({ incidentId: inc.id, kind });
        } else if (p.phone.readyWhenUnrouted !== ready) {
          p.phone.readyWhenUnrouted = ready;
          this.d.store.commit();
        }
      }
      // A notice routed to the phone whose batch was never persisted (a restart mid-sweep) is routed again.
      if (p.phone.state === 'dispatching' && !this.pushBound.some((b) => b.incidentId === inc.id && b.kind === kind)) {
        const live = p.phone.dispatchId ? this.d.store.delivery().batches.some((b) => b.dispatchId === p.phone.dispatchId && !b.result) : false;
        if (!live) this.pushBound.push({ incidentId: inc.id, kind });
      }
      const c = p.conversation;
      if (c.state === 'delivered' || c.state === 'gone') continue;
      const t = this.now();
      let due = c.nextAttemptAt <= t;
      if (c.state === 'parked') {
        const brakeOn = this.brakeSet(platform);
        if (c.parkedByBrake && !brakeOn) due = true;
        const okAt = this.platformOkAt.get(platform);
        if (!due && okAt !== undefined && okAt > c.lastAttemptAt && t - c.lastAttemptAt >= LATE_SPACING_START_MS) due = true;
        if (brakeOn) due = false;
        if (due) {
          const n = this.lateTriesThisSweep.get(platform) ?? 0;
          if (n >= LATE_ATTEMPTS_PER_PLATFORM_PER_SWEEP) continue;
          this.lateTriesThisSweep.set(platform, n + 1);
        }
      } else if (this.brakeSet(platform)) {
        // Quick retries skip while the brake is set: park and route now (§2.2).
        c.state = 'parked'; c.parkedByBrake = true; c.lateSpacingMs = LATE_SPACING_START_MS;
        c.nextAttemptAt = t + LATE_SPACING_START_MS; c.lastReason = 'platform-degraded';
        this.d.store.commit();
        this.becomePushBound(inc.id, kind);
        continue;
      }
      if (!due) continue;
      const sent = await this.nextTry(platform, key, inc.id, kind, p);
      if (!sent) continue;
      if (!('reason' in sent)) {
        this.noteSendResult(platform, key, null);
        const latest = this.d.store.getIncident(inc.id) ?? inc;
        this.markDelivered(latest, kind, p.revision, sent.covered, sent.id);
        const lp = latest.pending?.[kind] ?? p;
        if (!lp.outcome) this.writeOutcome(inc.id, kind, p.noticeKey, 'fired', 'notice-sent', { kind, attempts: c.attempts, late: c.state === 'parked' });
        else { this.d.store.delivery().counters.lateDelivered++; this.d.store.commit(); }
        // The conversation got it; a push still in flight keeps its own result.
        if (lp.phone.state === 'dispatching') { lp.conversation.state = 'delivered'; this.d.store.commit(); }
        else this.setPending(inc.id, kind, undefined);
        continue;
      }
      this.noteSendResult(platform, key, sent.reason);
      this.log({ event: 'notice-retry-failed', incident: inc.id, kind, reason: sent.reason, attempt: c.attempts });
      this.afterFailedAttempt(inc.id, kind, sent.reason);
    }
  }

  /** Send this sweep's push-bound notices as one batch (§2.3). */
  private async dispatchPushBatch(): Promise<void> {
    if (!this.pushBound.length) return;
    const bound = this.pushBound.splice(0);
    const t = this.now();
    const d = this.d.store.delivery();
    const day = new Date(t).toISOString().slice(0, 10);
    if (d.daily.day !== day) d.daily = { day, count: 0 };
    const members: PushBatch['members'] = [];
    for (const b of bound) {
      const inc = this.d.store.getIncident(b.incidentId);
      const p = inc?.pending?.[b.kind];
      if (!inc || !p || p.phone.state !== 'dispatching') continue;
      if (this.safe(() => this.d.handedOff?.(inc.platform, inc.conversationKey) ?? false, false)) continue; // next retry pass closes it
      const ck = `${inc.platform}:${inc.conversationKey}`;
      const brake = this.brakeSet(inc.platform);
      const prior = d.pushes[ck] ?? (brake ? d.pushes[`outage:${inc.platform}`] : undefined);
      if (prior && t - prior.at < PUSH_PER_CONVERSATION_WINDOW_MS && prior.dispatchId !== undefined) {
        const earlier = d.batches.find((x) => x.dispatchId === prior.dispatchId);
        if (earlier && !earlier.result) { this.pushBound.push(b); continue; } // wait for its result
        if (earlier?.result?.outcome === 'unrouted') {
          p.phone = { state: 'unrouted', dispatchId: prior.dispatchId, at: t, reason: earlier.result.reason ?? 'earlier-unrouted', readyWhenUnrouted: this.safe(() => this.d.pushReadiness?.() ?? false, false) };
          this.d.store.commit();
          this.writeOutcome(inc.id, b.kind, p.noticeKey, 'error', 'notice-unrouted', { kind: b.kind, lastReason: p.conversation.lastReason, routeReason: p.phone.reason ?? null });
          continue;
        }
        p.phone = { state: 'suppressed', dispatchId: prior.dispatchId, at: t, reason: 'recent-push' };
        this.d.store.commit();
        this.writeOutcome(inc.id, b.kind, p.noticeKey, 'held', 'notice-owner-suppressed', { kind: b.kind, lastReason: p.conversation.lastReason });
        continue;
      }
      members.push({ incidentId: inc.id, kind: b.kind, noticeKey: p.noticeKey, platform: inc.platform, conversationKey: inc.conversationKey });
    }
    if (!members.length) return;
    if (d.daily.count >= PUSH_DAILY_CEILING) {
      for (const m of members) {
        const p = this.d.store.getIncident(m.incidentId)?.pending?.[m.kind];
        if (!p) continue;
        p.phone = { state: 'over-ceiling', at: t, reason: 'daily-ceiling' };
        this.d.store.commit();
        this.writeOutcome(m.incidentId, m.kind, p.noticeKey, 'error', 'notice-unrouted', { kind: m.kind, lastReason: p.conversation.lastReason, routeReason: 'daily-ceiling' });
      }
      return;
    }
    const platforms = new Set(members.map((m) => m.platform));
    const outage = platforms.size === 1 && this.brakeSet(members[0]!.platform) ? members[0]!.platform : undefined;
    const batch: PushBatch = { dispatchId: crypto.randomBytes(8).toString('hex'), createdAt: t, members, ...(outage ? { platformOutage: outage } : {}) };
    // Persist the batch and its records before sending (crash-safe, §2.3).
    d.batches.push(batch);
    d.daily.count += 1;
    for (const m of members) {
      d.pushes[`${m.platform}:${m.conversationKey}`] = { at: t, dispatchId: batch.dispatchId };
      const p = this.d.store.getIncident(m.incidentId)?.pending?.[m.kind];
      if (p) p.phone = { ...p.phone, state: 'dispatching', dispatchId: batch.dispatchId };
    }
    if (outage) d.pushes[`outage:${outage}`] = { at: t, dispatchId: batch.dispatchId };
    this.d.store.commit();
    await this.sendBatch(batch, false);
  }

  /** Boot: a batch persisted but never resolved is sent again with the same dispatch id (§2.3). */
  private async replayUnfinishedBatches(): Promise<void> {
    const d = this.d.store.delivery();
    for (const b of d.batches.filter((x) => !x.result)) {
      if (this.replayed.has(b.dispatchId)) continue;
      this.replayed.add(b.dispatchId);
      await this.sendBatch(b, true);
    }
  }
  private readonly replayed = new Set<string>();

  private async sendBatch(batch: PushBatch, replay: boolean): Promise<void> {
    let r: OwnerPushResult;
    if (!this.d.notifyOwner) r = { outcome: 'unrouted', reason: 'no-push-route' };
    else {
      r = await this.withDeadline(this.safeAsync(() => this.d.notifyOwner!(batch), { outcome: 'unconfirmed', reason: 'push-threw' } as OwnerPushResult),
        PUSH_DISPATCH_DEADLINE_MS, { outcome: 'unconfirmed', reason: 'push-deadline' });
    }
    // A deduped send cannot say what the first one achieved: never counted as accepted (§2.3).
    if (r.outcome === 'accepted' && r.reason === 'deduped') r = { outcome: 'unconfirmed', reason: replay ? 'replay-deduped' : 'deduped' };
    const t = this.now();
    const notReady = r.outcome === 'unrouted' && r.reason === 'push-not-ready';
    const d = this.d.store.delivery();
    if (notReady) {
      // Not an outcome at first: tried again next sweep, until the 10-minute cutoff (§2.3).
      let anyLeft = false;
      for (const m of batch.members) {
        const p = this.d.store.getIncident(m.incidentId)?.pending?.[m.kind];
        if (!p || p.outcome) continue;
        if (t - (p.phone.pushBoundAt ?? t) >= PUSH_NOT_READY_CUTOFF_MS) {
          p.phone = { ...p.phone, state: 'unrouted', at: t, reason: 'push-not-ready', readyWhenUnrouted: false };
          this.d.store.commit();
          this.writeOutcome(m.incidentId, m.kind, p.noticeKey, 'error', 'notice-unrouted', { kind: m.kind, lastReason: p.conversation.lastReason, routeReason: 'push-not-ready' });
        } else anyLeft = true;
      }
      if (anyLeft) { this.replayed.delete(batch.dispatchId); return; } // stays unfinished: replayed next sweep
    }
    batch.result = { outcome: r.outcome, ...(r.reason ? { reason: r.reason } : {}), at: t };
    if (r.outcome === 'unrouted') {
      // An unrouted push must not suppress the readiness re-check for its conversations.
      for (const m of batch.members) {
        const k = `${m.platform}:${m.conversationKey}`;
        if (d.pushes[k]?.dispatchId === batch.dispatchId) delete d.pushes[k];
      }
      d.daily.count = Math.max(0, d.daily.count - 1);
    }
    this.d.store.commit();
    this.log({ event: 'push-result', dispatchId: batch.dispatchId, members: batch.members.length, outcome: r.outcome, reason: r.reason ?? null, replay });
    for (const m of batch.members) {
      const inc = this.d.store.getIncident(m.incidentId);
      const p = inc?.pending?.[m.kind];
      if (!p || p.noticeKey !== m.noticeKey) continue;
      p.phone = { ...p.phone, state: r.outcome, at: t, ...(r.reason ? { reason: r.reason } : {}),
        ...(r.outcome === 'unrouted' ? { readyWhenUnrouted: this.safe(() => this.d.pushReadiness?.() ?? false, false) } : {}) };
      this.d.store.commit();
      if (p.outcome) {
        if (r.outcome === 'accepted' && p.outcome.kind !== 'notice-target-gone') { d.counters.lateTold++; this.d.store.commit(); }
      } else {
        const reasonFor = { accepted: 'notice-owner-told', queued: 'notice-owner-queued', fanned: 'notice-owner-fanned', unconfirmed: 'notice-owner-fanned', unrouted: 'notice-unrouted' } as const;
        this.writeOutcome(m.incidentId, m.kind, p.noticeKey, r.outcome === 'unrouted' ? 'error' : 'held', reasonFor[r.outcome],
          { kind: m.kind, lastReason: p.conversation.lastReason, routeReason: r.reason ?? null, dispatchId: batch.dispatchId });
      }
      // Nothing left to do on either route: the record is finished.
      // Delivered on both routes: finished. A `gone` record is kept (see retryIncident) until its messages close.
      if (p.conversation.state === 'delivered') this.setPending(m.incidentId, m.kind, undefined);
    }
  }

  /**
   * Record a notice's one outcome (immutable) and its evidence row atomically, then append the row
   * and clear the outbox entry (§2.4). A crash can repeat a row (same subject), never lose one.
   */
  private writeOutcome(incidentId: string, kind: 'waiting' | 'status' | null, noticeKey: string, evKind: OutcomeRow['kind'], reason: string, ctx: Record<string, string | number | boolean | null>): void {
    const d = this.d.store.delivery();
    if (kind) {
      const p = this.d.store.getIncident(incidentId)?.pending?.[kind];
      if (p?.outcome) return;
      if (p) p.outcome = { kind: reason, at: this.now() };
    }
    const row: OutcomeRow = { subject: noticeKey, kind: evKind, reason, context: { incident: incidentId, ...ctx } };
    d.evidenceOutbox.push(row);
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const bucket = (d.outcomeDays[day] ??= {});
    bucket[reason] = (bucket[reason] ?? 0) + 1;
    this.d.store.commit();
    this.log({ event: 'notice-outcome', incident: incidentId, noticeKey, outcome: reason });
    this.flushEvidenceOutbox();
  }

  private flushEvidenceOutbox(): void {
    const d = this.d.store.delivery();
    if (!d.evidenceOutbox.length) return;
    const rows = [...d.evidenceOutbox];
    for (const row of rows) {
      try { this.d.recordOutcome?.(row); } catch { return; /* @silent-fallback-ok — the row stays in the outbox and is appended on the next sweep */ }
      d.evidenceOutbox.splice(d.evidenceOutbox.indexOf(row), 1);
    }
    this.d.store.commit();
  }

  private withDeadline<T>(p: Promise<T>, ms: number, onTimeout: T): Promise<T> {
    return new Promise<T>((resolve) => {
      const timer = setTimeout(() => resolve(onTimeout), ms);
      (timer as { unref?: () => void }).unref?.();
      p.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(onTimeout); });
    });
  }

  // ── The one-tap ask (Frontloaded Decision 2) ────────────────────────────────

  /** Returns the short text shown to the person who tapped. Idempotent; never throws. */
  /**
   * Answers the tap at once (Telegram's callback answer expires in seconds, and a sweep may hold
   * the conversation's lock while it judges), then makes the move under the lock. A move that
   * fails reopens the ask and tells the person in the conversation. Idempotent; never throws.
   */
  async handleAskTap(nonce: string, fromIsOwner: boolean): Promise<TapAnswer> {
    if (!fromIsOwner) return 'Only the owner can move this conversation.';
    const inc = this.d.store.incidentByAskNonce(nonce);
    if (!inc || !inc.ask) return 'That button is no longer active.';
    if (inc.ask.state === 'tapped') return `Already moving it to ${engineName(inc.ask.target)}.`;
    const answeredItself = 'Not needed any more: this conversation answered by itself.';
    if (inc.ask.state !== 'open' || inc.closedAt) return { text: 'Nothing to move: this conversation has answered since.', line: answeredItself };
    const target = inc.ask.target;
    if (!target) return 'That button is no longer active.';
    this.d.store.updateIncident(inc.id, { ask: { ...inc.ask, state: 'tapped', tappedAt: this.now() } });
    const k = `${inc.platform}:${inc.conversationKey}`;
    // The card keeps its button until the move has succeeded: after a failed move it is the only way to ask again.
    const later = this.withLock(k, async () => {
      const fresh = this.d.store.getIncident(inc.id) ?? inc;
      // The conversation may have answered while the tap waited for the lock: never move it then.
      if (fresh.closedAt || this.d.store.openFor(fresh.platform, fresh.conversationKey).length === 0) {
        this.d.store.updateIncident(inc.id, { ask: { ...(fresh.ask ?? inc.ask!), state: 'closed' } });
        return answeredItself;
      }
      const outcome = await this.moveConversation(fresh.platform, fresh.conversationKey, fresh, target, 'tap');
      if (outcome !== 'succeeded') {
        this.d.store.updateIncident(inc.id, { ask: { ...(fresh.ask ?? inc.ask!), state: 'open' } });
        const text = `I couldn't move this conversation to ${engineName(target)} just now. It stays where it is and I'll tell you here when it's fixed.`;
        const sent = await this.deliverNotice(fresh.platform, fresh.conversationKey, text);
        if ('reason' in sent) this.log({ event: 'notice-undelivered', incident: inc.id, kind: 'move-failed', reason: sent.reason });
        return null;
      }
      this.d.store.updateIncident(inc.id, { action: 'fallback', outcome: 'succeeded' });
      return `You said yes. This conversation was moved to ${engineName(target)}.`;
    }).catch(() => null);
    this.pendingTaps.add(later);
    return { text: `Moving this conversation to ${engineName(target)}. It will answer here shortly.`, later };
  }

  private readonly pendingTaps = new Set<Promise<unknown>>();
  /** Resolves when every queued tap has finished (tests and orderly shutdown). */
  async settle(): Promise<void> {
    while (this.pendingTaps.size) {
      const all = [...this.pendingTaps];
      await Promise.all(all);
      for (const p of all) this.pendingTaps.delete(p);
    }
  }

  // ── Moving back after the original login is repaired ────────────────────────

  private async restoreMoved(): Promise<void> {
    for (const inc of this.d.store.movedIncidents()) {
      if (!inc.accountId || !this.safe(() => this.d.accountHealthy(inc.accountId!), false)) continue;
      if (this.d.store.openFor(inc.platform, inc.conversationKey).length) continue; // never mid-answer
      const ok = await this.safeAsync(() => this.d.restoreFallback(inc.platform, inc.conversationKey, inc.fallback!.from, inc.fallback!.fromUpdatedBy ?? null), false);
      if (ok) {
        this.d.store.updateIncident(inc.id, { fallback: { ...inc.fallback!, restoredAt: this.now() } });
        this.log({ event: 'fallback-restored', incident: inc.id });
      }
    }
  }

  // ── helpers ─────────────────────────────────────────────────────────────────

  private safe<T>(fn: () => T, fallback: T): T {
    try { return fn(); } catch { return fallback; /* @silent-fallback-ok — a failed lookup takes the conservative value; telling still happens */ }
  }
  /** Send one notice and name why it did not go out, as a bounded label (CMT-2078). Never throws. */
  private async deliverNotice(platform: ConversationPlatform, key: string, text: string, button?: { text: string; data: string }, p?: PendingNotice): Promise<{ id: string } | { reason: string }> {
    const sendId = p?.conversation.sendId, held = !p || this.trying.has(p.noticeKey);
    if (p) this.trying.add(p.noticeKey);
    try {
      // A 15-second deadline (§2.2); a send that throws keeps its own error name below.
      const timeout = Symbol('timeout');
      const r = await new Promise<Awaited<ReturnType<NeverSilentDeps['sendNotice']>> | typeof timeout>((resolve, reject) => {
        const timer = setTimeout(() => { if (sendId) this.late.set(sendId, { state: 'pending' }); resolve(timeout); }, NOTICE_SEND_DEADLINE_MS);
        (timer as { unref?: () => void }).unref?.();
        const send = this.d.sendNotice(platform, key, text, button, sendId, p?.kind);
        send.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
        // Past the deadline the send itself goes on: until it ends, its outcome is open.
        if (sendId) void send.then((v) => {
          if (!this.late.delete(sendId)) return;
          if (typeof v === 'string' && v) this.late.set(sendId, { state: 'delivered', id: v });
        }, () => { this.late.delete(sendId); });
      });
      if (r === timeout) return { reason: 'threw:TimeoutError' };
      if (typeof r === 'string' && r) return { id: r };
      if (r && typeof r === 'object') return { reason: NOTICE_UNDELIVERED_REASONS.has(r.undelivered) ? r.undelivered : 'unknown-reason' };
      return { reason: 'no-receipt' };
    } catch (err) {
      // @silent-fallback-ok — the failure is logged by the caller as notice-undelivered with this reason
      const name = err instanceof Error && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(err.name) ? err.name : 'Error';
      return { reason: `threw:${name}` };
    } finally { if (p && !held) this.trying.delete(p.noticeKey); }
  }
  private async safeAsync<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try { return await fn(); } catch { return fallback; /* @silent-fallback-ok — a failed action is recorded as refused; telling still happens */ }
  }
  private log(event: Record<string, unknown>): void {
    try { this.d.log?.({ at: new Date(this.now()).toISOString(), ...event }); } catch { /* @silent-fallback-ok — logging never breaks the sweep */ }
  }
}
