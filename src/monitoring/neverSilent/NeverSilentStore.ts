/**
 * Never-Silent Conversation (docs/specs/never-silent-conversation.md §3.1, §3.4, §4).
 *
 * The durable record of every inbound message still owed an answer ("obligation"),
 * and of every silence incident opened for a conversation. One JSON file per agent,
 * written atomically, mode 0600 (it holds the waiting message text so a recovery can
 * re-drive it into a replacement session — it never leaves this machine).
 *
 * States (§3.1): pending → answered | told-pending → answered | released.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type ConversationPlatform = 'telegram' | 'slack';
export type ObligationState = 'pending' | 'told-pending' | 'answered' | 'released';

export interface Obligation {
  id: string;
  platform: ConversationPlatform;
  conversationKey: string;
  inboundMessageId: string;
  /** The waiting message, kept only so a recovery can re-drive it. Cleared when the obligation closes. */
  text: string | null;
  senderName?: string;
  /**
   * SEC-183: the agent that SIGNED this message when it came through a person's account (the
   * ingress label, SEC-106). Set only from in-process ingress state, never from message text, so
   * an engine-move re-drive frames the message as agent-written exactly as the live path did.
   */
  signedByAgent?: string;
  acceptedAt: number;
  deadlineAt: number;
  state: ObligationState;
  /** A standby line (PresenceProxy) was delivered for this conversation after acceptance (§3.4 waiting notice). */
  standbySeenAt?: number;
  /** A conversational reply was rejected after acceptance; no withheld content is stored. */
  replyRejectedAt?: number;
  /** Notice kinds that already covered this obligation. */
  coveredBy: Array<'waiting' | 'status'>;
  incidentId?: string;
  /** Re-delivered into a replacement session after an engine move. */
  redrivenAt?: number;
  closedAt?: number;
  closedReason?: string;
  /** Answered by a mere receipt so far: it counts as answered, and is only watched for a session that then falls silent. */
  receiptOnly?: true;
}

export type SilenceClass =
  | 'engine-login'
  | 'usage-or-subscription-wall'
  | 'startup-dialog'
  | 'crashed'
  | 'working-slow'
  | 'message-not-delivered'
  /** Structural only (never a judge answer): the message is held for the other machine that runs the conversation. */
  | 'waiting-for-machine'
  /** Structural receipt fact, never a model judgment or an engine-recovery trigger. */
  | 'outbound-review'
  | 'other'
  | 'undetermined';

export interface IncidentNotice {
  kind: 'waiting' | 'status';
  /** Status notices are deduped per state revision (class + action + outcome). */
  revision: string;
  messageId: string | null;
  at: number;
  covered: string[];
}

/**
 * One notice that did not go out on its first try (docs/specs/never-silent-notice-delivery.md §2.1).
 * Render inputs only, never the text or the ask nonce: every attempt re-renders from current state.
 */
export interface PendingNoticeRender {
  silenceClass: SilenceClass;
  action?: string | null;
  outcome?: 'started' | 'succeeded' | 'refused' | 'exhausted' | null;
  target?: string | null;
  askReason?: 'pinned' | 'replay';
  waitingReason?: 'restarting-sign-in' | 'nobody-asked' | 'not-looked-yet' | 'receipt-only';
}
export type PhoneRouteState = 'none' | 'dispatching' | 'accepted' | 'queued' | 'fanned' | 'unconfirmed' | 'suppressed' | 'over-ceiling' | 'unrouted';
export interface PendingNotice {
  noticeKey: string;
  kind: 'waiting' | 'status';
  revision: string;
  render: PendingNoticeRender;
  obligations: string[];
  conversation: {
    state: 'retrying' | 'parked' | 'delivered' | 'gone';
    attempts: number;
    firstAttemptAt: number;
    nextAttemptAt: number;
    lastAttemptAt: number;
    lastReason: string;
    /** Late-attempt spacing (10 min doubling to 6 h) once parked. */
    lateSpacingMs?: number;
    /** Parked only because the per-platform brake was set: tried as soon as it clears. */
    parkedByBrake?: boolean;
    /** The last try's own number, stored before it goes out: its outcome is read before any new try. */
    sendId?: string;
    /** `gone` because another machine took the conversation (undone when that stops being true). */
    handedOff?: boolean;
  };
  phone: { state: PhoneRouteState; dispatchId?: string; at?: number; reason?: string; pushBoundAt?: number; /** Push readiness when last judged unrouted: a re-check fires only on a no→yes change. */ readyWhenUnrouted?: boolean };
  /** The one measured outcome (immutable once set, §2.4). */
  outcome?: { kind: string; at: number };
}

/** A persisted second-route push batch (crash-safe dispatch, §2.3). */
export interface PushBatch {
  dispatchId: string;
  createdAt: number;
  members: Array<{ incidentId: string; kind: 'waiting' | 'status'; noticeKey: string; platform: ConversationPlatform; conversationKey: string }>;
  platformOutage?: ConversationPlatform;
  result?: { outcome: 'accepted' | 'queued' | 'fanned' | 'unconfirmed' | 'unrouted'; reason?: string; at: number };
}

/** An evidence row stored atomically with its outcome, appended, then cleared (§2.4). */
export interface OutcomeRow {
  subject: string;
  kind: 'fired' | 'held' | 'error';
  reason: string;
  context: Record<string, string | number | boolean | null>;
}

export interface DeliveryState {
  /** Last second-route push per conversation (`platform:key`) or platform outage (`outage:platform`). */
  pushes: Record<string, { at: number; dispatchId: string }>;
  daily: { day: string; count: number };
  batches: PushBatch[];
  evidenceOutbox: OutcomeRow[];
  counters: { lateDelivered: number; lateTold: number; firstAttemptFailures: number };
  /** Outcome counts per UTC day (14 kept): the incidents summary (§2.4). */
  outcomeDays: Record<string, Record<string, number>>;
}

export interface Incident {
  id: string;
  platform: ConversationPlatform;
  conversationKey: string;
  openedAt: number;
  sessionName: string | null;
  framework: string | null;
  accountId: string | null;
  silenceClass: SilenceClass | null;
  confidence: number | null;
  judgeRoute: string | null;
  evidence: string | null;
  evidenceRevision: string | null;
  /** Verdict fields kept so an unchanged evidence revision reuses the verdict without a call. */
  cachedVerdict?: { truncated: boolean; actionsSinceMessage: 'none' | 'read-only' | 'some' | 'unknown' };
  action: string | null;
  /** The evidence revision the current action was taken on (one action per revision). */
  actedRevision?: string | null;
  outcome: string | null;
  notices: IncidentNotice[];
  /** Pinned-conversation one-tap ask (Frontloaded Decision 2). */
  ask?: { nonce: string; state: 'open' | 'tapped' | 'closed'; sentAt: number; tappedAt?: number; target: string | null };
  /** A framework move this feature made, so it can be undone when the original login is repaired. */
  fallback?: { from: string | null; fromUpdatedBy: string | null; to: string; appliedAt: number; by: 'automatic' | 'tap'; restoredAt?: number };
  /** Judge backoff (No Unbounded Loops): when the last judge call was made and how many were made. */
  lastJudgedAt?: number;
  judgeCount?: number;
  /** Framework the conversation already moved away from in this incident (breaker, §3.3). */
  triedFrameworks: string[];
  attempts: number;
  /** When this incident first held off for a stale-login restart (persisted, so a restart cannot reset the 3-minute cap). */
  staleLoginWaitStartedAt?: number;
  /** Notices that did not go out on the first try, one slot per kind (never-silent-notice-delivery §2.1). */
  pending?: { waiting?: PendingNotice; status?: PendingNotice };
  /** Sequence for this incident's notice keys. */
  noticeSeq?: number;
  closedAt?: number;
  closedReason?: string;
}

/**
 * lease-freshness-lapse-retry — one of this machine's own replies held at the Telegram send boundary because the
 * machine did not hold the lease at that moment. A count beside the incidents, never an incident: the silence judge,
 * the notices and the actions never see it. One row per operation; the per-refusal record is the server log line.
 */
export interface SendHold {
  id: string;
  platform: ConversationPlatform;
  conversationKey: string;
  operationId: string;
  /** `credential-capacity-unavailable`, `lease-freshness-lapsed`, or `lease-not-held-at-send`. */
  reason: string;
  heldAt: number;
  /** The operation's own deadline; an undelivered row past it is closed as unobserved. */
  deadlineAt: number;
  deliveredAt?: number;
  closedAt?: number;
  /** `delivered-after-hold` (a recorded Telegram receipt) or `hold-unobserved-past-deadline` (this store saw no delivery; it claims none). */
  closedReason?: 'delivered-after-hold' | 'hold-unobserved-past-deadline';
}

interface FileShape {
  schema: 'never-silent/1';
  obligations: Obligation[];
  incidents: Incident[];
  /** Additive (files from before this list load with it empty; an older reader carries it along untouched). */
  sendHolds?: SendHold[];
  /** Additive: second-route and outcome bookkeeping (never-silent-notice-delivery). */
  delivery?: DeliveryState;
}

const emptyDelivery = (): DeliveryState => ({
  pushes: {}, daily: { day: '', count: 0 }, batches: [], evidenceOutbox: [],
  counters: { lateDelivered: 0, lateTold: 0, firstAttemptFailures: 0 },
  outcomeDays: {},
});
const MAX_BATCHES = 200;

const RETAIN_CLOSED_MS = 7 * 24 * 60 * 60_000;
const MAX_CLOSED_OBLIGATIONS = 500;
const MAX_CLOSED_INCIDENTS = 200;
/** Closed send holds are history, not state; the same figure the judged incidents use. */
const MAX_CLOSED_SEND_HOLDS = 200;

export class NeverSilentStore {
  private data: FileShape = { schema: 'never-silent/1', obligations: [], incidents: [] };
  private readonly file: string;

  constructor(stateDir: string, private readonly now: () => number = () => Date.now()) {
    this.file = path.join(stateDir, 'state', 'never-silent.json');
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.file)) return;
      const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8')) as FileShape;
      if (parsed && parsed.schema === 'never-silent/1' && Array.isArray(parsed.obligations) && Array.isArray(parsed.incidents)) {
        this.data = parsed;
        if (!Array.isArray(this.data.sendHolds)) this.data.sendHolds = [];
        const d = this.data.delivery;
        if (!d || typeof d !== 'object') this.data.delivery = emptyDelivery();
        else {
          const e = emptyDelivery();
          this.data.delivery = {
            pushes: d.pushes && typeof d.pushes === 'object' ? d.pushes : e.pushes,
            daily: d.daily && typeof d.daily.count === 'number' ? d.daily : e.daily,
            batches: Array.isArray(d.batches) ? d.batches : e.batches,
            evidenceOutbox: Array.isArray(d.evidenceOutbox) ? d.evidenceOutbox : e.evidenceOutbox,
            counters: { ...e.counters, ...(d.counters ?? {}) },
            outcomeDays: d.outcomeDays && typeof d.outcomeDays === 'object' ? d.outcomeDays : {},
          };
        }
      }
    } catch {
      // @silent-fallback-ok — an unreadable file starts empty; the corrupt copy is kept beside it for audit
      try { fs.copyFileSync(this.file, `${this.file}.corrupt-${this.now()}`); } catch { /* best effort */ }
    }
  }

  private flush(): void {
    this.prune();
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  private prune(): void {
    const cutoff = this.now() - RETAIN_CLOSED_MS;
    const open = this.data.obligations.filter((o) => o.state === 'pending' || o.state === 'told-pending');
    const closed = this.data.obligations
      .filter((o) => !(o.state === 'pending' || o.state === 'told-pending') && (o.closedAt ?? 0) >= cutoff)
      .slice(-MAX_CLOSED_OBLIGATIONS);
    this.data.obligations = [...closed, ...open].sort((a, b) => a.acceptedAt - b.acceptedAt);
    const openInc = this.data.incidents.filter((i) => !i.closedAt);
    const closedInc = this.data.incidents.filter((i) => i.closedAt && i.closedAt >= cutoff).slice(-MAX_CLOSED_INCIDENTS);
    this.data.incidents = [...closedInc, ...openInc].sort((a, b) => a.openedAt - b.openedAt);
    this.closeExpiredSendHolds();
    const holds = this.data.sendHolds ?? [];
    const openHolds = holds.filter((h) => !h.closedAt);
    const closedHolds = holds.filter((h) => h.closedAt && h.closedAt >= cutoff).slice(-MAX_CLOSED_SEND_HOLDS);
    this.data.sendHolds = [...closedHolds, ...openHolds].sort((a, b) => a.heldAt - b.heldAt);
    const d = this.data.delivery;
    if (d) {
      const pushCutoff = this.now() - 24 * 60 * 60_000;
      for (const [k, v] of Object.entries(d.pushes)) if (v.at < pushCutoff) delete d.pushes[k];
      const days = Object.keys(d.outcomeDays).sort();
      for (const day of days.slice(0, Math.max(0, days.length - 14))) delete d.outcomeDays[day];
      // Unfinished batches are kept (they are replayed); finished ones are history.
      const unfinished = d.batches.filter((b) => !b.result);
      const finished = d.batches.filter((b) => b.result).slice(-MAX_BATCHES);
      d.batches = [...finished, ...unfinished].sort((a, b) => a.createdAt - b.createdAt);
    }
  }

  /** Second-route and outcome bookkeeping. Mutate it, then call `commit()`. */
  delivery(): DeliveryState {
    if (!this.data.delivery) this.data.delivery = emptyDelivery();
    return this.data.delivery;
  }

  /** Persist the current state in one atomic write. */
  commit(): void { this.flush(); }

  /** Open incidents holding a notice that did not go out on its first try. */
  incidentsWithPending(): Incident[] {
    return this.data.incidents.filter((i) => !i.closedAt && (i.pending?.waiting || i.pending?.status));
  }

  /** Allocate the next notice key for an incident (persisted with the next write). */
  nextNoticeKey(incidentId: string, kind: 'waiting' | 'status'): string {
    const inc = this.data.incidents.find((i) => i.id === incidentId);
    const n = (inc?.noticeSeq ?? 0) + 1;
    if (inc) inc.noticeSeq = n;
    return `${incidentId}:${kind}:${n}`;
  }

  /** An undelivered send hold past its operation deadline: this store saw no delivery, so it claims none either way. */
  private closeExpiredSendHolds(): boolean {
    const now = this.now();
    let changed = false;
    for (const h of this.data.sendHolds ?? []) {
      if (h.closedAt || h.deadlineAt > now) continue;
      h.closedAt = now; h.closedReason = 'hold-unobserved-past-deadline'; changed = true;
    }
    return changed;
  }

  /** lease-freshness-lapse-retry — a reply held at the send boundary for capacity or lease (idempotent on the operation id). */
  recordSendHold(platform: ConversationPlatform, conversationKey: string, input: { operationId: string; reason: string; heldAt: number; deadlineAt: number }): SendHold {
    const holds = this.data.sendHolds ?? (this.data.sendHolds = []);
    const existing = holds.find((h) => h.operationId === input.operationId && !h.closedAt);
    if (existing) return existing;
    const row: SendHold = { id: `nsh-${crypto.randomBytes(6).toString('hex')}`, platform, conversationKey,
      operationId: input.operationId, reason: input.reason, heldAt: input.heldAt, deadlineAt: input.deadlineAt };
    holds.push(row);
    this.flush();
    return row;
  }

  /** The held reply's accepted outcome was recorded: close the row with the delivery time. No write when no open row matches. */
  recordSendHoldDelivered(operationId: string, deliveredAt: number): SendHold | null {
    const row = (this.data.sendHolds ?? []).find((h) => h.operationId === operationId && !h.closedAt);
    if (!row) return null;
    row.deliveredAt = deliveredAt; row.closedAt = deliveredAt; row.closedReason = 'delivered-after-hold';
    this.flush();
    return row;
  }

  openSendHolds(): SendHold[] { return (this.data.sendHolds ?? []).filter((h) => !h.closedAt); }

  static obligationId(platform: ConversationPlatform, conversationKey: string, inboundMessageId: string): string {
    return `${platform}:${conversationKey}:${inboundMessageId}`;
  }

  /** SEC-183: labels that arrived before their message was logged (ingress and the log hook race). */
  private readonly pendingLabels = new Map<string, { label: string; at: number }>();
  private static readonly PENDING_LABEL_MAX = 256;
  private static readonly PENDING_LABEL_TTL_MS = 10 * 60_000;

  private takePendingLabel(id: string): string | null {
    const p = this.pendingLabels.get(id);
    this.pendingLabels.delete(id);
    if (!p || this.now() - p.at > NeverSilentStore.PENDING_LABEL_TTL_MS) return null;
    return p.label;
  }

  /**
   * SEC-183: record that an inbound message was agent-signed. The caller is the ingress point that
   * owns the label (SEC-106 decision 2a); the label reaches the obligation whichever of the two
   * (this call or the log hook's accept) comes first. A label is only ever added, never removed.
   */
  labelSigned(platform: ConversationPlatform, conversationKey: string, inboundMessageId: string, signedByAgent: string): void {
    if (typeof signedByAgent !== 'string' || !signedByAgent) return;
    const id = NeverSilentStore.obligationId(platform, conversationKey, inboundMessageId);
    const existing = this.data.obligations.find((o) => o.id === id);
    if (existing) {
      if (existing.signedByAgent === signedByAgent) return;
      existing.signedByAgent = signedByAgent;
      this.flush();
      return;
    }
    const now = this.now();
    for (const [k, v] of this.pendingLabels) if (now - v.at > NeverSilentStore.PENDING_LABEL_TTL_MS) this.pendingLabels.delete(k);
    while (this.pendingLabels.size >= NeverSilentStore.PENDING_LABEL_MAX) {
      const oldest = this.pendingLabels.keys().next().value;
      if (oldest === undefined) break;
      this.pendingLabels.delete(oldest);
    }
    this.pendingLabels.set(id, { label: signedByAgent, at: now });
  }

  /** Accept an inbound message (idempotent on its id). */
  accept(input: { platform: ConversationPlatform; conversationKey: string; inboundMessageId: string; text: string; senderName?: string; deadlineMs: number; at?: number }): Obligation {
    const id = NeverSilentStore.obligationId(input.platform, input.conversationKey, input.inboundMessageId);
    const existing = this.data.obligations.find((o) => o.id === id);
    if (existing) return existing;
    const at = input.at ?? this.now();
    const earlyLabel = this.takePendingLabel(id);
    const ob: Obligation = {
      id,
      platform: input.platform,
      conversationKey: input.conversationKey,
      inboundMessageId: input.inboundMessageId,
      text: input.text,
      ...(input.senderName ? { senderName: input.senderName } : {}),
      ...(earlyLabel ? { signedByAgent: earlyLabel } : {}),
      acceptedAt: at,
      deadlineAt: at + input.deadlineMs,
      state: 'pending',
      coveredBy: [],
    };
    this.data.obligations.push(ob);
    this.flush();
    return ob;
  }

  /** A refused send can only delay a reminder for an unanswered inbound. */
  recordRejectedReply(platform: ConversationPlatform, conversationKey: string, deadlineMs: number): Obligation | null {
    const row = [...this.data.obligations].reverse().find(o => o.platform === platform && o.conversationKey === conversationKey);
    if (!row || (row.state !== 'pending' && row.state !== 'told-pending')) return null;
    if (row.replyRejectedAt !== undefined) return row;
    row.replyRejectedAt = this.now();
    row.deadlineAt = row.acceptedAt + Math.max(deadlineMs, REJECTED_REPLY_NOTICE_AFTER_MS);
    this.flush();
    return row;
  }

  /**
   * A substantive agent reply was delivered in the conversation: it answers every open
   * obligation accepted before it (§3.1 honest limit — "answered" means a reply went out
   * after the message, not that it addressed every point).
   */
  recordReply(platform: ConversationPlatform, conversationKey: string, at: number = this.now(), receipt = false): Obligation[] {
    const closed: Obligation[] = [];
    if (!receipt) this.endReceiptWatch(platform, conversationKey); // the result is here
    for (const o of this.data.obligations) {
      if (o.platform !== platform || o.conversationKey !== conversationKey) continue;
      if (o.state !== 'pending' && o.state !== 'told-pending') continue;
      if (o.acceptedAt > at) continue;
      o.state = 'answered';
      o.closedAt = at;
      o.closedReason = 'reply-delivered';
      if (receipt) o.receiptOnly = true;
      delete o.replyRejectedAt;
      o.text = null;
      closed.push(o);
    }
    if (closed.length) this.flush();
    return closed;
  }

  /** Messages that so far got a mere receipt. */
  receiptsOnly(): Obligation[] { return this.data.obligations.filter((o) => o.receiptOnly); }

  endReceiptWatch(platform: ConversationPlatform, conversationKey: string): void {
    const rows = this.receiptsOnly().filter((o) => o.platform === platform && o.conversationKey === conversationKey);
    for (const o of rows) delete o.receiptOnly;
    if (rows.length) this.flush();
  }

  /** A standby line was delivered in the conversation (counts as the waiting notice, §3.4). */
  recordStandby(platform: ConversationPlatform, conversationKey: string, at: number = this.now()): void {
    let changed = false;
    for (const o of this.openFor(platform, conversationKey)) {
      if (o.acceptedAt <= at && !o.standbySeenAt) { o.standbySeenAt = at; changed = true; }
    }
    if (changed) this.flush();
  }

  /** The user or operator deliberately ended the session. */
  release(platform: ConversationPlatform, conversationKey: string, reason: string): void {
    this.endReceiptWatch(platform, conversationKey);
    let changed = false;
    for (const o of this.openFor(platform, conversationKey)) {
      o.state = 'released'; o.closedAt = this.now(); o.closedReason = reason; o.text = null; changed = true;
    }
    if (changed) this.flush();
  }

  /** The person no longer needs an answer to these messages. The others of the conversation stay open. */
  releaseMessages(platform: ConversationPlatform, conversationKey: string, inboundMessageIds: string[], reason: string): void {
    const gone = this.openFor(platform, conversationKey).filter((o) => inboundMessageIds.includes(o.inboundMessageId));
    if (gone.length === 0) return;
    for (const o of gone) { o.state = 'released'; o.closedAt = this.now(); o.closedReason = reason; o.text = null; }
    this.flush();
    const incident = this.openIncident(platform, conversationKey);
    if (incident && this.openFor(platform, conversationKey).length === 0) this.closeIncident(incident.id, reason);
  }

  openFor(platform: ConversationPlatform, conversationKey: string): Obligation[] {
    return this.data.obligations.filter((o) => o.platform === platform && o.conversationKey === conversationKey
      && (o.state === 'pending' || o.state === 'told-pending'));
  }

  /** Each message of a person this machine saw, never one an agent signed, and the last answer this machine knows of in that conversation. */
  personMessages(): Array<{ conversationKey: string; at: number; waiting: boolean; answeredAt?: number }> {
    // Only an answer: releasing one message leaves the others of the conversation open.
    const answered = new Map<string, number>();
    for (const o of this.data.obligations) if (o.state === 'answered' && o.closedAt) answered.set(o.conversationKey, Math.max(o.closedAt, answered.get(o.conversationKey) ?? 0));
    return this.data.obligations.filter((o) => !o.signedByAgent).map((o) => ({
      conversationKey: o.conversationKey, at: o.acceptedAt, waiting: o.state === 'pending' || o.state === 'told-pending',
      ...(answered.has(o.conversationKey) ? { answeredAt: answered.get(o.conversationKey) } : {}),
    }));
  }

  byIds(ids: string[]): Obligation[] { return this.data.obligations.filter((o) => ids.includes(o.id)); }

  /** Every open obligation past its notice deadline, grouped per conversation. */
  overdueConversations(at: number = this.now()): Array<{ platform: ConversationPlatform; conversationKey: string; obligations: Obligation[] }> {
    const groups = new Map<string, { platform: ConversationPlatform; conversationKey: string; obligations: Obligation[] }>();
    for (const o of this.data.obligations) {
      if (o.state !== 'pending' && o.state !== 'told-pending') continue;
      if (o.deadlineAt > at) continue;
      const k = `${o.platform}:${o.conversationKey}`;
      const g = groups.get(k) ?? { platform: o.platform, conversationKey: o.conversationKey, obligations: [] };
      g.obligations.push(o);
      groups.set(k, g);
    }
    return [...groups.values()];
  }

  markCovered(ids: string[], kind: 'waiting' | 'status'): void {
    for (const o of this.data.obligations) {
      if (!ids.includes(o.id)) continue;
      if (!o.coveredBy.includes(kind)) o.coveredBy.push(kind);
      delete o.receiptOnly; // told: not again
      if (o.state === 'pending') o.state = 'told-pending';
    }
    this.flush();
  }

  /** Undo `markCovered` for one kind (a hand-off that stopped being true: this machine speaks again). */
  uncover(ids: string[], kind: 'waiting' | 'status'): void {
    let changed = false;
    for (const o of this.data.obligations) {
      if (!ids.includes(o.id) || !o.coveredBy.includes(kind)) continue;
      o.coveredBy = o.coveredBy.filter((k) => k !== kind);
      if (o.state === 'told-pending' && o.coveredBy.length === 0) o.state = 'pending';
      changed = true;
    }
    if (changed) this.flush();
  }

  openIncident(platform: ConversationPlatform, conversationKey: string): Incident | null {
    return this.data.incidents.find((i) => i.platform === platform && i.conversationKey === conversationKey && !i.closedAt) ?? null;
  }

  ensureIncident(platform: ConversationPlatform, conversationKey: string, seed: Pick<Incident, 'sessionName' | 'framework' | 'accountId'>): Incident {
    const open = this.openIncident(platform, conversationKey);
    if (open) return open;
    const inc: Incident = {
      id: `nsi-${crypto.randomBytes(6).toString('hex')}`,
      platform,
      conversationKey,
      openedAt: this.now(),
      sessionName: seed.sessionName,
      framework: seed.framework,
      accountId: seed.accountId,
      silenceClass: null,
      confidence: null,
      judgeRoute: null,
      evidence: null,
      evidenceRevision: null,
      action: null,
      outcome: null,
      notices: [],
      triedFrameworks: [],
      attempts: 0,
    };
    this.data.incidents.push(inc);
    this.flush();
    return inc;
  }

  updateIncident(id: string, patch: Partial<Incident>): Incident | null {
    const inc = this.data.incidents.find((i) => i.id === id);
    if (!inc) return null;
    Object.assign(inc, patch);
    this.flush();
    return inc;
  }

  getIncident(id: string): Incident | null {
    return this.data.incidents.find((i) => i.id === id) ?? null;
  }

  appendNotice(id: string, notice: IncidentNotice): void {
    const inc = this.data.incidents.find((i) => i.id === id);
    if (!inc) return;
    inc.notices.push(notice);
    this.flush();
  }

  /** The waiting message was re-delivered; it gets a fresh notice deadline on the new session. */
  markRedriven(obligationId: string, at: number, deadlineMs: number): void {
    const o = this.data.obligations.find((x) => x.id === obligationId);
    if (!o) return;
    o.redrivenAt = at;
    o.deadlineAt = at + deadlineMs;
    this.flush();
  }

  incidentByAskNonce(nonce: string): Incident | null {
    return this.data.incidents.find((i) => i.ask?.nonce === nonce) ?? null;
  }

  closeIncident(id: string, reason: string): void {
    const inc = this.data.incidents.find((i) => i.id === id);
    if (!inc || inc.closedAt) return;
    inc.closedAt = this.now();
    inc.closedReason = reason;
    if (inc.ask && inc.ask.state === 'open') inc.ask.state = 'closed';
    this.flush();
  }

  /** The most recent move-back for a conversation (flap guard: a repair that did not hold). */
  lastRestoreAt(platform: ConversationPlatform, conversationKey: string): number | null {
    let at: number | null = null;
    for (const i of this.data.incidents) {
      if (i.platform !== platform || i.conversationKey !== conversationKey || !i.fallback?.restoredAt) continue;
      at = Math.max(at ?? 0, i.fallback.restoredAt);
    }
    return at;
  }

  /** Incidents with a framework move still in place (candidates to move back after repair). */
  movedIncidents(): Incident[] {
    return this.data.incidents.filter((i) => i.fallback && !i.fallback.restoredAt);
  }

  snapshot(): { obligations: Obligation[]; incidents: Incident[]; sendHolds: SendHold[]; delivery: { counters: DeliveryState['counters']; daily: DeliveryState['daily']; outcomes14d: Record<string, number>; unfinishedBatches: number; recentBatches: PushBatch[] } } {
    // A read also settles send holds past their deadline (a quiet agent may not write for hours); it flushes only
    // when something was closed.
    if (this.closeExpiredSendHolds()) this.flush();
    return {
      // The waiting text never leaves the store through a read surface.
      obligations: this.data.obligations.map((o) => ({ ...o, text: null })),
      sendHolds: (this.data.sendHolds ?? []).map((h) => ({ ...h })),
      // The ask nonce is a tap credential: never served (never-silent-notice-delivery §2.1).
      incidents: this.data.incidents.map((i) => ({ ...i, ...(i.ask ? { ask: { ...i.ask, nonce: '' } } : {}) })),
      delivery: (() => {
        const d = this.data.delivery ?? emptyDelivery();
        const outcomes14d: Record<string, number> = {};
        for (const day of Object.values(d.outcomeDays)) for (const [k, n] of Object.entries(day)) outcomes14d[k] = (outcomes14d[k] ?? 0) + n;
        return { counters: { ...d.counters }, daily: { ...d.daily }, outcomes14d, unfinishedBatches: d.batches.filter((b) => !b.result).length,
          recentBatches: d.batches.slice(-20).map((b) => ({ ...b, members: b.members.map((m) => ({ ...m })) })) };
      })(),
    };
  }
}

export const REJECTED_REPLY_NOTICE_AFTER_MS = 30 * 60_000;
