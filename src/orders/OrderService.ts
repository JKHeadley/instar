/**
 * OrderService — what the order routes do (docs/specs/orders-come-back.md,
 * "Routes", "Who may act", "Where orders live").
 *
 * One writer: every order write goes to the machine holding the agent's writer
 * lease through the signed `order-write` verb. When the holder is unknown,
 * unreachable, or answers without the verb (an older version), the write is
 * stored here instead and the holder adopts it later; a create is never refused
 * for that reason. A forwarded write carries `hop: 1` and is never forwarded
 * again. Reads fan out to every peer.
 *
 * Ordinary actions record the caller without requiring identity. Optional
 * worker timing must match the currently assigned conversation.
 */
import {
  WORK_CARD_LINK, type ReadHandover,
  receipt, orderRun, validEstimate, workerConfirmation, workerEventId, workerProgress, type OrderRun,
  deriveOrderId, newEventId, normalizeConversationKey, cleanOrderText, normalizeRefs, replayOrder, isClosed,
  mergeOrderCopies, buildIssuerDigest, isEmptyDigest, renderIssuerDigest,
  validatePeerBlock, validatePeerEvent, validatePeerPatch, ORDER_CONV_KEY_RE, ORDER_DONE_CHECK_RE, ORDER_FORWARDED_EVENT_KINDS,
  ORDER_KINDS, type OrderBlock, type OrderEvent, type OrderEventKind, type OrderActor, type OrderKind, type OrderView,
} from './orderModel.js';
import { calendarHistory, compareOrders, comparePromises } from './orderCalibration.js';
import { OrderStore, OrderError, type LocalOrder } from './OrderStore.js';
import type { PoolOrderCopy } from './FollowThroughPass.js';

export interface OrderCaller {
  session?: string;
  conversationKey?: string;
  verified: boolean;
}

/** Payload of the signed `order-write` machine-to-machine verb. */
export interface OrderWritePayload {
  op: 'create' | 'events' | 'adopt-mark';
  orderId: string;
  block?: OrderBlock;
  events?: OrderEvent[];
  patch?: { creationNotice?: OrderBlock['creationNotice'] };
  userRequest?: string;
  /** Always 1: a forwarded write is never forwarded again. */
  hop: 1;
  /** The machine where the write originated and the caller was resolved. */
  origin: string;
  /** Set by the receiving handler from the verified envelope; a body value is ignored. */
  verifiedSender?: string;
  adoptedBy?: string;
}

export type ForwardOutcome =
  | { kind: 'applied'; block: OrderBlock }
  | { kind: 'refused'; code: string; message: string; status: number }
  | { kind: 'unreachable'; reason: string };

export interface OrderServiceDeps {
  readHandover?: ReadHandover;
  observe?: (caller: OrderCaller) => OrderRun | undefined;
  store: OrderStore;
  selfMachineId: () => string;
  /** The machine holding the writer lease, or null when unknown. */
  leaseHolder: () => string | null;
  /** Send one order-write to a peer. */
  forward?: (machineId: string, payload: OrderWritePayload) => Promise<ForwardOutcome>;
  /** Every peer's order rows (empty when single-machine). */
  readPeers?: (opts: { ref?: string }) => Promise<{ copies: PoolOrderCopy[]; unreadable: string[] }>;
  /** Is this a conversation this agent knows (or could know)? */
  conversationKnown: (key: string) => boolean;
  /** Ask the lease holder's pass to run now (best effort). */
  triggerPass?: () => void;
  redact?: (text: string) => string;
  now?: () => number;
}

export interface CreateOrderInput {
  assignee?: unknown;
  softDeadlineAt?: unknown;
  expectedResult?: unknown;
  doneCheck?: unknown;
  kind?: unknown;
  project?: unknown;
  subject?: unknown;
  body?: unknown;
  retryId?: unknown;
  requestId?: unknown;
}

const CONV_KEY_RE = ORDER_CONV_KEY_RE;
const DONE_CHECK_RE = ORDER_DONE_CHECK_RE;
/** Orders in one answer to a peer: about 2 MB of real orders (2026-12-25), half of what a signed answer may hold. */
const PEER_PAGE = 2000;

export class OrderService {
  constructor(private readonly d: OrderServiceDeps) {}

  private nowMs(): number { return (this.d.now ?? Date.now)(); }
  private text(raw: unknown): string {
    const t = cleanOrderText(raw);
    // Clean again after redacting: a redaction marker longer than the secret could push the
    // text past the stored cap, and the holder machine would then store a different text.
    return this.d.redact ? cleanOrderText(this.d.redact(t)) : t;
  }

  private observe(caller: OrderCaller): OrderRun {
    try { return orderRun(this.d.observe?.(caller)); }
    catch { return orderRun(undefined); } // @silent-fallback-ok — missing attribution must never stop delivery.
  }

  private snapshot?: { until: number; lookup?: ReturnType<typeof calendarHistory>; shown: Set<string> };

  cacheHistory(read: () => Array<{ block: OrderBlock; view: OrderView }> | undefined) {
    const now = this.nowMs();
    if (this.snapshot && now < this.snapshot.until) return;
    const fresh = { until: now + 180_000, shown: new Set<string>() };
    try {
      const rows = read();
      // A machine that could not be read leaves the last history in place.
      if (rows) this.snapshot = { ...fresh, lookup: calendarHistory(rows, now) };
    } catch { this.snapshot = fresh; /* @silent-fallback-ok — absence of calendar history never prevents a handoff. */ }
  }

  historyLine(key: string, kind?: string, session?: string, preview = false) {
    this.cacheHistory(() => this.d.store.listLocal().filter(o => !o.block.adoptedBy));
    try {
      const line = this.snapshot?.lookup?.(key, kind, this.observe({ session, conversationKey: key, verified: false }));
      if (preview && line && session) this.snapshot?.shown.add(JSON.stringify([key, session]));
      return line;
    } catch { return undefined; /* @silent-fallback-ok — the order still goes out without the history line. */ }
  }

  sawPreview(key: string, session?: string) {
    return !!session && !!this.snapshot && this.nowMs() < this.snapshot.until && this.snapshot.shown.has(JSON.stringify([key, session]));
  }

  async calibration() {
    const { orders, unreadable } = await this.list();
    return { ...compareOrders(orders), promises: comparePromises(this.d.store.promises()), coverage: { complete: !unreadable.length, unreadableMachines: unreadable.length } };
  }

  actorOf(caller: OrderCaller): OrderActor {
    return { session: caller.session, conversationKey: caller.conversationKey, verified: caller.verified };
  }

  /** Build and validate a new order block. Refuses only incomplete records. */
  buildBlock(input: CreateOrderInput, caller: OrderCaller, opts: { unconfirmed?: boolean; sourceMessageId?: string; author?: 'frame-review' } = {}): OrderBlock {
    if (!caller.conversationKey) throw new OrderError('order-unknown-issuer', 'the caller could not be resolved to a conversation', 400);
    const rawAssignee = typeof input.assignee === 'string' ? input.assignee.trim() : '';
    const assignee = CONV_KEY_RE.test(rawAssignee) ? normalizeConversationKey(rawAssignee) : '';
    if (!assignee || !this.d.conversationKnown(assignee)) {
      throw new OrderError('order-unknown-assignee', 'assignee must be a known conversation key (telegram:<topic>, slack:<id>, or an app conversation key)', 400);
    }
    const due = typeof input.softDeadlineAt === 'string' ? Date.parse(input.softDeadlineAt) : NaN;
    if (!Number.isFinite(due)) throw new OrderError('order-missing-date', 'softDeadlineAt must be an ISO date', 400);
    const expectedResult = this.text(input.expectedResult);
    if (!opts.unconfirmed && !expectedResult) throw new OrderError('order-missing-result', 'expectedResult is required', 400);
    const kind = input.kind as OrderKind;
    if (kind === 'handover' && opts.unconfirmed) throw new OrderError('handover-explicit', 'Create a handover directly.');
    if (!opts.unconfirmed && !ORDER_KINDS.includes(kind)) throw new OrderError('order-missing-kind', 'kind must be lever, emergency, routine or handover', 400);
    const project = typeof input.project === 'string' && /^[a-z0-9][a-z0-9-]{0,80}$/.test(input.project) ? input.project : undefined;
    if (kind === 'lever' && !project) throw new OrderError('order-missing-project', 'a lever order needs a project key', 400);
    let doneCheck: string | undefined;
    if (input.doneCheck !== undefined) {
      const dc = this.text(input.doneCheck);
      if (!DONE_CHECK_RE.test(dc)) throw new OrderError('order-bad-done-check', 'doneCheck must be `PR owner/repo#N merged` or `page URL contains "text"`', 400);
      doneCheck = dc;
    }
    const retryId = typeof input.retryId === 'string' && input.retryId.trim() ? input.retryId.trim().slice(0, 200) : newEventId();
    const subjectRaw = (input.subject && typeof input.subject === 'object') ? input.subject as { text?: unknown; refs?: unknown } : undefined;
    const createdAt = new Date(this.nowMs()).toISOString();
    const issuerKey = normalizeConversationKey(caller.conversationKey);
    const orderId = deriveOrderId(issuerKey, retryId);
    const block: OrderBlock = {
      orderId,
      issuer: { conversationKey: issuerKey, ...(caller.session ? { session: caller.session } : {}), verified: caller.verified },
      ...(opts.author ? { author: opts.author } : {}),
      assignee: { conversationKey: assignee },
      expectedResult,
      ...(doneCheck ? { doneCheck } : {}),
      kind: ORDER_KINDS.includes(kind) ? kind : 'routine',
      ...(project ? { project } : {}),
      ...(subjectRaw ? { subject: { ...(subjectRaw.text ? { text: this.text(subjectRaw.text) } : {}), refs: normalizeRefs(subjectRaw.refs) } } : {}),
      ...(input.body !== undefined ? { body: this.text(input.body) } : {}),
      dueAt: new Date(due).toISOString(),
      createdAt,
      ...(opts.unconfirmed ? { unconfirmed: true } : {}),
      ...(opts.sourceMessageId ? { sourceMessageId: opts.sourceMessageId } : {}),
      ...(typeof input.requestId === 'string' ? { requestId: input.requestId.slice(0, 120) } : {}),
      history: [{
        eventId: newEventId(), originMachineId: this.d.selfMachineId(), kind: 'create', at: createdAt, actor: this.actorOf(caller),
      }],
      ...(opts.unconfirmed ? {} : { creationNotice: 'pending' as const }),
    };
    return block;
  }

  /** Record an order on the lease holder (or here, when the holder cannot take it). */
  async create(input: CreateOrderInput, caller: OrderCaller, opts: { unconfirmed?: boolean; sourceMessageId?: string; localOnly?: boolean } = {}): Promise<{ block: OrderBlock; view: OrderView; storedOn: string; forwarded: boolean }> {
    const block = this.buildBlock(input, caller, opts);
    const userRequest = `Order to ${block.assignee.conversationKey}: ${block.expectedResult.slice(0, 200)}`;
    const holder = this.d.leaseHolder();
    const self = this.d.selfMachineId();
    if (!opts.localOnly && holder && holder !== self && this.d.forward) {
      const out = await this.d.forward(holder, { op: 'create', orderId: block.orderId, block, userRequest, hop: 1, origin: self });
      if (out.kind === 'applied') return { block: out.block, view: replayOrder(out.block), storedOn: holder, forwarded: true };
      if (out.kind === 'refused') throw new OrderError(out.code, out.message, out.status);
      // Unreachable or older holder: store here; the holder adopts it later.
    }
    const local = this.d.store.create(block, { userRequest });
    if (self === holder || holder === null) this.d.triggerPass?.();
    return { block: local.block, view: local.view, storedOn: self, forwarded: false };
  }

  /**
   * An order that a letter names is stored before the letter leaves, unconfirmed: a letter that never left gives no
   * order, and sent again it finds the same number. Once it has left, this makes the order count. `told` says that the
   * letter reached its receiver; only then is the separate notice left out.
   */
  async confirmLetter(orderId: string, letter: { messageId: string; told: boolean; received?: boolean; shown?: boolean; session?: string }, caller: OrderCaller): Promise<void> {
    const local = this.d.store.findLocal(orderId);
    if (local && !local.view.unconfirmed) {
      if (letter.received && !local.block.adoptedBy && !isClosed(local.view) &&
          local.view.assigneeKey === local.block.assignee.conversationKey && !workerProgress(local.block).handedIn) {
        await this.d.store.appendEvents(orderId, [receipt(local.block, local.view, this.d.selfMachineId(), this.nowMs(), !!letter.shown)]);
      }
      return;
    }
    if (!local || local.block.adoptedBy) {
      // Another machine took the row over meanwhile: confirmed there, with the ordinary notice.
      await this.act(orderId, 'confirm', { expectedResult: local?.block.expectedResult, kind: local?.block.kind }, caller);
      return;
    }
    await this.d.store.appendEvents(orderId, [{
      eventId: newEventId(), originMachineId: this.d.selfMachineId(), kind: 'confirm', at: new Date(this.nowMs()).toISOString(), actor: this.actorOf(caller), run: this.observe(caller),
    }, ...(letter.received ? [receipt(local.block, local.view, this.d.selfMachineId(), this.nowMs(), !!letter.shown,
      this.observe({ session: letter.session, verified: false }))] : [])], { creationNotice: letter.told ? 'sent' : 'pending', sourceMessageId: letter.messageId });
    this.d.triggerPass?.();
  }

  /**
   * A letter that names the order it answers closes it, with the letter as the evidence. It is the ordinary `deliver`;
   * only here the sender must owe the order and the receiver must have given it, because nobody looks at it again.
   */
  async closeByLetter(orderId: string, letter: { messageId: string; estimateMinutes?: unknown; phase: string; receiverKey: string | null }, caller: OrderCaller): Promise<void | 'ready'> {
    const current = await this.read(orderId);
    if (!current) throw new OrderError('order-not-found', `no order ${orderId}`, 404);
    const { block, view } = current;
    if (!caller.conversationKey || caller.conversationKey !== view.assigneeKey) throw new OrderError('order-not-yours', `order ${orderId} is owed by another conversation than the one that sent the letter`, 409);
    if (letter.receiverKey !== block.issuer.conversationKey) throw new OrderError('order-other-issuer', `the letter did not go to the conversation that gave order ${orderId}`, 409);
    if (letter.phase !== 'delivered' && letter.phase !== 'read') throw new OrderError('order-letter-waiting', `the letter still waits for its reader. Close the order with POST /orders/${orderId}/deliver {"evidence":"letter ${letter.messageId}"}`, 409);
    const result = await this.act(orderId, 'deliver', { evidence: `the result came with letter ${letter.messageId}`, eventId: `letter:${letter.messageId}`, estimateMinutes: letter.estimateMinutes }, caller);
    if (result.block.kind === 'handover') return 'ready';
  }

  private async checkCard(link: string | undefined, receiver: string, taking: boolean) {
    if (!link || !WORK_CARD_LINK.test(link)) {
      throw new OrderError('handover-card-required', 'Name an open work card as MACHINE:wc_… with a due day. An order or promise cannot take its place.');
    }
    const check = await this.d.readHandover?.(link, receiver);
    if (!check || check.card === 'unlinked') throw new OrderError('handover-unknown', 'The card or project could not be read. The order is unchanged.', 503);
    if (!check.owned) throw new OrderError('handover-other-card', 'The card must belong to the receiving conversation or its project.', 409);
    if (!check.due || !/^\d{4}-\d{2}-\d{2}$/.test(check.due) || !Number.isFinite(Date.parse(check.due)) ||
        new Date(check.due).toISOString().slice(0, 10) !== check.due) {
      throw new OrderError('handover-day-required', 'Give the work card a valid due day first.', 409);
    }
    if (check.card === 'withdrawn' || (taking && (check.card !== 'open' || check.project !== 'active'))) {
      throw new OrderError('handover-not-open', 'Choose an open card in an active project.', 409);
    }
  }

  /** Apply an order-write arriving from another machine. Never forwards again. */
  async applyForwarded(p: OrderWritePayload): Promise<ForwardOutcome> {
    try {
      if (p.hop !== 1) return { kind: 'refused', code: 'order-write-bad-hop', message: 'hop must be 1', status: 400 };
      if (p.op === 'create') {
        if (!p.block || p.block.orderId !== p.orderId) return { kind: 'refused', code: 'order-write-bad-block', message: 'block missing', status: 400 };
        // SEC-203: another machine's block gets the same shape checks as a locally built one.
        const checked = validatePeerBlock(p.block, this.nowMs());
        if (!checked.ok) return { kind: 'refused', code: 'order-write-bad-block', message: `block refused: ${checked.reason}`, status: 400 };
        // A forwarded create is a new order: exactly its one create event, never a ready-made history.
        if (checked.value.history.length !== 1 || checked.value.history[0].kind !== 'create') {
          return { kind: 'refused', code: 'order-write-bad-block', message: 'block refused: a forwarded create carries only its create event', status: 400 };
        }
        // The issuer's and the create event's verified flags are the origin's word only when the envelope proved that origin.
        const proven = p.verifiedSender === p.origin;
        const created = checked.value.history[0];
        const block: OrderBlock = {
          ...checked.value,
          issuer: { ...checked.value.issuer, verified: checked.value.issuer.verified && proven },
          history: [proven ? created : { ...created, actor: { ...created.actor, verified: false } }],
        };
        const local = this.d.store.create(block, { userRequest: p.userRequest ?? `Order ${p.orderId}` });
        this.d.triggerPass?.();
        return { kind: 'applied', block: local.block };
      }
      if (p.op === 'events') {
        // An event's verified actor is the origin's word only when the envelope proved that origin.
        const proven = p.verifiedSender === p.origin;
        // SEC-203: each event and the patch are checked and rebuilt before they are stored.
        const checkedEvents: OrderEvent[] = [];
        for (const raw of p.events ?? []) {
          const ev = validatePeerEvent(raw, this.nowMs());
          if (!ev || !ORDER_FORWARDED_EVENT_KINDS.includes(ev.kind)) return { kind: 'refused', code: 'order-write-bad-event', message: 'event refused', status: 400 };
          if (!proven || ev.originMachineId !== p.origin) {
            delete ev.run;
            delete ev.estimateMinutes;
            delete ev.informed;
          }
          if (workerConfirmation(ev) && (!proven || ev.originMachineId !== p.origin || !ev.worker || p.events?.length !== 1 || p.patch)) {
            return { kind: 'refused', code: 'order-write-bad-event', message: 'worker confirmation refused', status: 400 };
          }
          checkedEvents.push(ev);
        }
        const patch = validatePeerPatch(p.patch);
        if (!patch.ok) return { kind: 'refused', code: 'order-write-bad-patch', message: `patch refused: ${patch.reason}`, status: 400 };
        const events = checkedEvents.map((e) => (e.actor.verified && !proven ? { ...e, actor: { ...e.actor, verified: false } } : e));
        const held = this.d.store.findLocal(p.orderId);
        if (held?.block.kind === 'handover') {
          for (const event of events) {
            if (event.kind === 'take' || (event.kind === 'ready' && held.view.taken)) {
              await this.checkCard(event.kind === 'take' ? event.evidence : held.view.taken?.evidence, held.view.assigneeKey, event.kind === 'take');
            }
          }
        }
        const r = await this.d.store.appendEvents(p.orderId, events, patch.value, { patchOnlyWithNewEvents: true });
        if (held?.block.kind === 'handover') this.d.triggerPass?.();
        return { kind: 'applied', block: r.block };
      }
      if (p.op === 'adopt-mark') {
        const machineRe = /^[A-Za-z0-9_-]{1,120}$/;
        if (typeof p.origin !== 'string' || !machineRe.test(p.origin) || (p.adoptedBy !== undefined && (typeof p.adoptedBy !== 'string' || !machineRe.test(p.adoptedBy)))) {
          return { kind: 'refused', code: 'order-write-bad-adopt', message: 'adoptedBy refused', status: 400 };
        }
        const found = this.d.store.findLocal(p.orderId);
        if (!found) return { kind: 'applied', block: { orderId: p.orderId } as OrderBlock };
        const r = await this.d.store.appendEvents(p.orderId, [{
          eventId: `adopt:${p.orderId}:${p.adoptedBy ?? p.origin}`, originMachineId: p.origin, kind: 'adopt',
          at: new Date(this.nowMs()).toISOString(), actor: { verified: true, server: 'order-pass' },
        }], { adoptedBy: p.adoptedBy ?? p.origin });
        return { kind: 'applied', block: r.block };
      }
      return { kind: 'refused', code: 'order-write-bad-op', message: 'unknown op', status: 400 };
    } catch (err) {
      if (err instanceof OrderError) return { kind: 'refused', code: err.code, message: err.message, status: err.status };
      return { kind: 'refused', code: 'order-write-failed', message: err instanceof Error ? err.message : String(err), status: 500 };
    }
  }

  /**
   * One action on an order (deliver, withdraw, reschedule, reassign, confirm,
   * dismiss). Applied where the order lives: here if held here, else the lease
   * holder, else every reachable copy.
   */
  async act(orderId: string, kind: Exclude<OrderEventKind, 'create' | 'adopt' | 'expire-unconfirmed' | 'handed-in' | 'returned' | 'ready'>, body: Record<string, unknown>, caller: OrderCaller): Promise<{ block: OrderBlock; view: OrderView }> {
    const callerEventId = typeof body.eventId === 'string' && /^[\w:-]{4,120}$/.test(body.eventId) ? body.eventId : null;
    // `adopt:` ids are written by the server; a caller holding one could make a later adoption a no-op.
    if (callerEventId && callerEventId.startsWith('adopt:')) throw new OrderError('order-event-id-reserved', 'eventId may not start with "adopt:"', 400);
    const estimateOnly = kind === 'confirm' && body.start !== true && body.expectedResult === undefined && body.estimateMinutes !== undefined;
    const worker = kind === 'confirm' && (body.start === true || estimateOnly);
    if (callerEventId?.startsWith('worker-confirm:') || callerEventId?.startsWith('handed-in:')) throw new OrderError('order-event-id-reserved', 'Reserved worker event id');
    if (worker && body.estimateMinutes !== undefined && !validEstimate(body.estimateMinutes)) {
      throw new OrderError('invalid-estimate', 'estimateMinutes must be a positive safe integer in minutes');
    }
    const ev: OrderEvent = {
      ...(kind === 'deliver' || kind === 'confirm' ? { run: this.observe(caller) } : {}),
      eventId: callerEventId ?? newEventId(),
      originMachineId: this.d.selfMachineId(),
      kind,
      at: new Date(this.nowMs()).toISOString(),
      actor: this.actorOf(caller),
    };
    const reason = this.text(body.reason);
    if (kind === 'take') {
      ev.evidence = typeof body.workCard === 'string' ? body.workCard.trim() : '';
    } else if (kind === 'deliver') {
      const evidence = this.text(body.evidence) || this.text(body.seenAt);
      if (!evidence) throw new OrderError('order-missing-evidence', 'deliver requires evidence', 400);
      ev.evidence = evidence;
    } else if (kind !== 'confirm') {
      if (!reason) throw new OrderError('order-missing-reason', `${kind} requires a reason`, 400);
      ev.reason = reason;
    }
    if (kind === 'reschedule') {
      const t = typeof body.newTime === 'string' ? Date.parse(body.newTime) : NaN;
      if (!Number.isFinite(t)) throw new OrderError('order-missing-date', 'reschedule requires newTime (ISO date)', 400);
      ev.to = new Date(t).toISOString();
    }
    if (kind === 'reassign') {
      const rawTo = typeof body.assignee === 'string' ? body.assignee.trim() : '';
      const to = CONV_KEY_RE.test(rawTo) ? normalizeConversationKey(rawTo) : '';
      if (!to || !this.d.conversationKnown(to)) throw new OrderError('order-unknown-assignee', 'assignee must be a known conversation key', 400);
      ev.to = to;
    }
    const patch: { expectedResult?: string; kind?: OrderKind } = {};
    if (kind === 'confirm' && !worker) {
      const er = this.text(body.expectedResult);
      if (!er) throw new OrderError('order-missing-result', 'confirm requires expectedResult', 400);
      if (!ORDER_KINDS.includes(body.kind as OrderKind)) throw new OrderError('order-missing-kind', 'confirm requires kind', 400);
      patch.expectedResult = er; patch.kind = body.kind as OrderKind;
    }

    const current = await this.read(orderId);
    if (!current) throw new OrderError('order-not-found', `no order ${orderId}`, 404);
    if (current.block.kind === 'handover') {
      // Keep a later action after the card it reviewed even on a tied clock.
      const last = Math.max(...current.block.history.map(e => Date.parse(e.at)));
      if (Date.parse(ev.at) <= last) ev.at = new Date(last + 1).toISOString();
    }
    if (kind === 'take' && current.block.kind !== 'handover') throw new OrderError('order-not-handover', 'Only a handover needs a card.');
    if (current.block.kind === 'handover' && kind === 'deliver') {
      ev.assignment = current.view.taken?.eventId;
      if (caller.conversationKey === current.view.assigneeKey && !this.text(body.seenAt)) ev.kind = 'ready';
      else {
        ev.evidence = this.text(body.seenAt);
        if (!ev.evidence) throw new OrderError('handover-place-required', 'Name where you saw the repair working in seenAt.');
      }
    } else if (kind === 'deliver' && !this.text(body.evidence)) {
      throw new OrderError('order-missing-evidence', 'deliver requires evidence');
    }
    if (worker) {
      if (current.view.unconfirmed || isClosed(current.view)) throw new OrderError('order-not-open', 'Only an open confirmed order can be started', 409);
      if (!caller.session || caller.conversationKey !== current.view.assigneeKey) {
        throw new OrderError('order-not-yours', 'Use the X-Instar-Session-Id header of the current assigned session', 409);
      }
      const { assignment, start, late } = workerProgress(current.block);
      if (callerEventId && current.block.history.some(e =>
        e.eventId === workerEventId('late', assignment, callerEventId) || e.eventId === workerEventId('estimate', assignment, callerEventId))) return current;
      if (callerEventId && start?.eventId === workerEventId('start', assignment, callerEventId)) return current;
      if (start && body.estimateMinutes === undefined) return current;
      ev.worker = estimateOnly || (start && (start.estimateMinutes !== undefined || late)) ? 'estimate' : start ? 'late' : 'start';
      ev.assignment = assignment;
      ev.eventId = workerEventId(ev.worker, assignment, callerEventId ?? newEventId());
    }
    if ((kind === 'confirm' || kind === 'reschedule' || ev.kind === 'deliver') && validEstimate(body.estimateMinutes) &&
        caller.session && caller.conversationKey === current.view.assigneeKey) {
      const { assignment, handedIn, estimates } = workerProgress(current.block);
      ev.assignment = assignment;
      ev.estimateMinutes = body.estimateMinutes;
      ev.informed = !!handedIn?.recordShownAt && Date.parse(handedIn.recordShownAt) <= Date.parse(ev.at);
      ev.revision = estimates.length > 0;
      ev.run ??= this.observe(caller);
    }
    if (callerEventId && !worker) {
      // Events are kept by id, so a repeated id is dropped as a retry. A real retry (same
      // action, same caller, same details) answers with the order as it stands; any other event
      // holding that id is refused, so this action is never silently lost.
      const existing = current.block.history.find((e) => e.eventId === callerEventId);
      if (existing) {
        const sameCaller = existing.kind === ev.kind
          && !existing.actor.server
          && existing.actor.conversationKey === ev.actor.conversationKey
          && existing.actor.session === ev.actor.session
          && existing.to === ev.to && existing.reason === ev.reason && existing.evidence === ev.evidence
          // A confirm's details live on the order, not the event: a retry must carry the same ones.
          && (kind !== 'confirm' || (current.block.expectedResult === patch.expectedResult && current.block.kind === patch.kind));
        if (!sameCaller) throw new OrderError('order-event-id-taken', `eventId ${callerEventId} already names a different event on order ${orderId}`, 409);
        return { block: current.block, view: current.view };
      }
    }
    if (isClosed(current.view)) throw new OrderError('order-closed', `order ${orderId} is ${current.view.state}`, 409);
    if (!worker && (kind === 'confirm' || kind === 'dismiss') && !current.view.unconfirmed) {
      throw new OrderError('order-not-unconfirmed', 'only an order recorded from a message can be confirmed or dismissed', 409);
    }

    if (current.block.kind === 'handover' && (ev.kind === 'take' || (ev.kind === 'ready' && current.view.taken))) {
      await this.checkCard(ev.kind === 'take' ? ev.evidence : current.view.taken?.evidence, current.view.assigneeKey, ev.kind === 'take');
    }
    const local = this.d.store.findLocal(orderId);
    const extra = kind === 'confirm' && !worker ? { ...patch, creationNotice: 'pending' as const } : undefined;
    if (local && !local.block.adoptedBy) {
      const r = await this.d.store.appendEvents(orderId, [ev], extra as never, { patchOnlyWithNewEvents: true });
      if (callerEventId && !worker) this.assertStoredIsOurs(r.block, ev, orderId, kind === 'confirm' ? patch : null);
      if (!worker) this.d.triggerPass?.();
      return { block: r.block, view: r.view };
    }
    // Held elsewhere: forward to the holding machine(s).
    const targets = current.holders.filter((m) => m !== this.d.selfMachineId());
    if (!targets.length || !this.d.forward) throw new OrderError('order-holder-unreachable', `order ${orderId} is held on a machine that cannot be reached`, 503);
    let last: OrderBlock | null = null; const unreachable: string[] = [];
    for (const m of targets) {
      const out = await this.d.forward(m, { op: 'events', orderId, events: [ev], ...(extra ? { patch: extra as never } : {}), hop: 1, origin: this.d.selfMachineId() });
      if (out.kind === 'applied') last = out.block;
      else if (out.kind === 'refused') throw new OrderError(out.code, out.message, out.status);
      else unreachable.push(m);
    }
    if (!last) throw new OrderError('order-holder-unreachable', `order ${orderId} is held on ${unreachable.join(', ')}, which cannot be reached right now`, 503);
    if (callerEventId && !worker) this.assertStoredIsOurs(last, ev, orderId, kind === 'confirm' ? patch : null);
    return { block: last, view: replayOrder(last) };
  }

  /**
   * Two calls with one caller id can both pass the retry check; the store keeps the
   * first event under that id. The call whose event was not the one stored is told
   * (409), never answered as if it applied. An id trimmed out of the history passes.
   */
  private assertStoredIsOurs(block: OrderBlock, ev: OrderEvent, orderId: string, confirm: { expectedResult?: string; kind?: OrderKind } | null): void {
    const stored = block.history.find((e) => e.eventId === ev.eventId);
    if (stored && (stored.kind !== ev.kind || stored.actor.session !== ev.actor.session || stored.actor.conversationKey !== ev.actor.conversationKey
      || stored.to !== ev.to || stored.reason !== ev.reason || stored.evidence !== ev.evidence
      // A confirm's details live on the order: the losing confirm's details were not written.
      || (confirm && (block.expectedResult !== confirm.expectedResult || block.kind !== confirm.kind)))) {
      throw new OrderError('order-event-id-taken', `eventId ${ev.eventId} already names a different event on order ${orderId}`, 409);
    }
  }

  /** The merged view of one order across machines, with the machines that hold a live copy. */
  async read(orderId: string): Promise<{ block: OrderBlock; view: OrderView; holders: string[] } | null> {
    const copies: PoolOrderCopy[] = [];
    const local = this.d.store.findLocal(orderId);
    if (local) copies.push({ block: local.block, machineId: this.d.selfMachineId(), local: true });
    let incomplete = false;
    if (!local || local.block.adoptedBy) {
      const peers = await this.d.readPeers?.({}) ?? { copies: [], unreadable: [] };
      incomplete = peers.unreadable.length > 0;
      copies.push(...peers.copies.filter((c) => c.block.orderId === orderId));
    }
    const live = copies.filter((c) => !c.block.adoptedBy);
    if (!live.length) {
      // A matching adoption marker is evidence of an order even if every peer answered.
      if (incomplete || copies.length) {
        throw new OrderError('order-not-readable', "The machine that keeps this order can't be read yet. Ask again in a minute.", 503);
      }
      return null;
    }
    const block = live.length > 1 ? mergeOrderCopies(live.map((c) => c.block)) : live[0].block;
    return { block, view: replayOrder(block), holders: live.map((c) => c.machineId) };
  }

  /**
   * This machine's rows for a peer's fan-out read: open orders and orders closed
   * in the last 30 days; a ref lookup has no window. Adoption markers included,
   * so the reader can see a copy was adopted.
   */
  localForPeers(ref?: string): OrderBlock[] {
    const cutoff = this.nowMs() - 30 * 24 * 60 * 60_000;
    return this.d.store.listLocal()
      .filter((o) => ref ? !!o.block.subject?.refs.includes(ref) : (o.view.state === 'open' || !o.view.closedAt || Date.parse(o.view.closedAt) >= cutoff))
      .map((o) => o.block);
  }

  /** The same rows in pages, by order id, so the list can grow without one answer growing with it. `after` is the last id of the page before. */
  pageForPeers(after: string, ref?: string, size = PEER_PAGE): { orders: OrderBlock[]; more: boolean } {
    const rest = this.localForPeers(ref).filter((b) => b.orderId > after).sort((a, b) => (a.orderId < b.orderId ? -1 : 1));
    return { orders: rest.slice(0, size), more: rest.length > size };
  }

  /** Every order across machines (local + fan-out), merged by id; adoption markers left out. */
  async list(): Promise<{ orders: Array<{ block: OrderBlock; view: OrderView }>; unreadable: string[] }> {
    const copies: PoolOrderCopy[] = this.d.store.listLocal().map((l: LocalOrder) => ({ block: l.block, machineId: this.d.selfMachineId(), local: true }));
    const peers = await this.d.readPeers?.({}) ?? { copies: [], unreadable: [] };
    copies.push(...peers.copies);
    const byId = new Map<string, OrderBlock[]>();
    for (const c of copies) {
      if (c.block.adoptedBy) continue;
      byId.set(c.block.orderId, [...(byId.get(c.block.orderId) ?? []), c.block]);
    }
    const orders = [...byId.values()].map((bs) => {
      const block = bs.length > 1 ? mergeOrderCopies(bs) : bs[0];
      return { block, view: replayOrder(block) };
    });
    return { orders, unreadable: peers.unreadable };
  }

  /** What one conversation's list says right now (issued by it, and owed by it). */
  async digestFor(conversationKey: string, pickupNotes?: Map<string, string>): Promise<{ text: string | null; issued: number; owed: Array<{ orderId: string; dueAt: string; state: string }>; coverage: { complete: boolean; unreadable: string[] } }> {
    conversationKey = normalizeConversationKey(conversationKey);
    const nowMs = this.nowMs();
    const { orders, unreadable } = await this.list();
    const digest = buildIssuerDigest({ conversationKey, orders, nowMs, sinceMs: nowMs - 24 * 60 * 60_000, pickupNotes, unreadable });
    const owed = orders
      .filter((o) => o.view.state === 'open' && !o.view.unconfirmed && o.view.assigneeKey === conversationKey)
      .map((o) => ({ orderId: o.block.orderId, dueAt: o.view.dueAt, state: Date.parse(o.view.dueAt) <= nowMs ? 'overdue' : 'open' }));
    const issued = orders.filter((o) => o.block.issuer.conversationKey === conversationKey).length;
    return { text: !isEmptyDigest(digest) ? renderIssuerDigest(digest) : null, issued, owed, coverage: digest.coverage };
  }
}
