/**
 * OrderStore — this machine's orders, kept as rows in the existing commitment
 * store (docs/specs/orders-come-back.md, "One record").
 *
 * Every write goes through CommitmentTracker: `record()` for a new order (the
 * order block, the opt-out reason and the age-sweep hold in one save) and
 * `mutate()` (single-writer CAS) for every event after that. Events carry an
 * id generated where the write originated, so a retried write is applied once.
 */
import { judge, orderDays } from './dayWaits.js';
import type { CommitmentTracker, Commitment, CommitmentStatus } from '../monitoring/CommitmentTracker.js';
import {
  workerProgress, workerConfirmation, ORDER_HOLD_REASON, ORDER_OPT_OUT_REASON, ORDER_HISTORY_MAX,
  orderExternalKey, replayOrder, isClosed,
  type OrderBlock, type OrderEvent, type OrderView, type OrderState,
} from './orderModel.js';

export class OrderError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) { super(message); }
}

export interface LocalOrder {
  commitment: Commitment;
  block: OrderBlock;
  view: OrderView;
}

const STATUS_FOR: Record<OrderState, CommitmentStatus> = {
  open: 'pending',
  delivered: 'delivered',
  withdrawn: 'withdrawn',
  dismissed: 'withdrawn',
  'expired-unconfirmed': 'expired',
};

export class OrderStore {
  constructor(private readonly tracker: CommitmentTracker) {}

  measureRecent(now: number, machine: string) {
    this.tracker.measureRecentDeliveries(now, machine);
  }

  promises(): Commitment[] { return this.tracker.getAll().filter(c => !c.order); }
  deliveredPromises() {
    return this.tracker.getAll().filter(c => !c.order && c.type === 'one-time-action' && c.status === 'delivered');
  }

  promiseDays() {
    return this.tracker.getAll().flatMap(c => !c.order && c.status === 'delivered' ? (c.days ?? []).map(d => ({ ...d, closedAt: c.resolvedAt ?? undefined })) : []);
  }

  async checkWaits(block: OrderBlock, at: string) {
    const days = orderDays(block.history);
    if (!days.some(d => d.waitsFor && d.waitsFor.kind !== 'none')) return [];
    const reader = await this.tracker.waitReader(days, block.orderId);
    return judge(days, at, reader, block.history.every(e => e.kind !== 'reschedule' || !!e.day || e.to === e.from) &&
      block.history.some(e => e.kind === 'create' && e.day));
  }

  /** Every order row on this machine, newest view of each. */
  listLocal(): LocalOrder[] {
    const out: LocalOrder[] = [];
    for (const c of this.tracker.getAll()) {
      if (!c.order) continue;
      out.push({ commitment: c, block: c.order, view: replayOrder(c.order) });
    }
    return out;
  }

  findLocal(orderId: string): LocalOrder | null {
    for (const c of this.tracker.getAll()) {
      if (c.order?.orderId === orderId) return { commitment: c, block: c.order, view: replayOrder(c.order) };
    }
    return null;
  }

  /**
   * Store a new order (or return the existing row for the same derived id, so a
   * retried create is one order). The block arrives fully built by the caller.
   */
  create(block: OrderBlock, opts: { userRequest: string }): LocalOrder {
    const existing = this.findLocal(block.orderId);
    if (existing) return existing;
    const now = new Date().toISOString();
    const c = this.tracker.record({
      userRequest: opts.userRequest.slice(0, 500),
      agentResponse: `Order ${block.orderId} for ${block.assignee.conversationKey}, due ${block.dueAt}`,
      type: 'one-time-action',
      source: 'agent',
      verificationMethod: 'manual',
      softDeadlineAt: block.dueAt,
      externalKey: orderExternalKey(block.orderId),
      followThroughOptOutReason: ORDER_OPT_OUT_REASON,
      owner: 'agent',
      blockedOn: 'none',
      order: block,
      // An unconfirmed order may not be a deadline at all; it carries no hold and expires.
      ...(block.unconfirmed ? {} : { autoExpiryHold: { reason: ORDER_HOLD_REASON, setAt: now } }),
    });
    const order = c.order ?? block;
    return { commitment: c, block: order, view: replayOrder(order) };
  }

  /**
   * Append events to an order and reproject the commitment row from the replay:
   * status, date, and the hold (cleared once closed). Events already present
   * (by id) are skipped (and, for an order action, its patch too), so a retried
   * write changes nothing.
   */
  async appendEvents(orderId: string, events: OrderEvent[], patch?: Partial<Pick<OrderBlock, 'creationNotice' | 'adoptedBy' | 'expectedResult' | 'kind' | 'sourceMessageId'>>, opts: { patchOnlyWithNewEvents?: boolean } = {}): Promise<LocalOrder> {
    const found = this.findLocal(orderId);
    if (!found) throw new OrderError('order-not-found', `no order ${orderId} on this machine`, 404);
    const updated = await this.tracker.mutate(found.commitment.id, (c) => {
      if (!c.order) return c;
      const have = new Set(c.order.history.map((e) => e.eventId));
      const fresh = events.filter((e) => !have.has(e.eventId));
      // A remote letter may have arrived before the notice that named the order and showed its history.
      const shown = events.find(e => e.kind === 'handed-in' && e.recordShownAt && have.has(e.eventId));
      const history = shown ? c.order.history.map(e => e.kind === 'handed-in' && e.eventId === shown.eventId && !e.recordShownAt
        ? { ...e, recordShown: true, recordShownAt: shown.recordShownAt } : e) : c.order.history;
      // Recheck under the same mutation that appends, including a forwarded start.
      if (fresh.some(workerConfirmation)) {
        const event = fresh[0];
        const view = replayOrder(c.order);
        const { assignment, start, late } = workerProgress(c.order);
        if (fresh.length !== 1 || patch || view.unconfirmed || isClosed(view) || !event.actor.session ||
            event.actor.conversationKey !== view.assigneeKey || assignment !== event.assignment) {
          throw new OrderError('order-worker-changed', 'The order or assignment changed', 409);
        }
        if (event.worker === 'start' && start) return c;
        if (event.worker === 'late' && (!start || start.estimateMinutes !== undefined || late)) return c;
      }
      // For an order action (opts.patchOnlyWithNewEvents) the patch rides with its event:
      // when the event was already present (a retry, or the loser of two simultaneous
      // calls with one id) the patch is not applied either, so the losing call cannot
      // overwrite the details the winning call set. Other writers (adoption marks, the
      // pass stamping creationNotice) keep applying their patch.
      const applyPatch = !opts.patchOnlyWithNewEvents || events.length === 0 || fresh.length > 0;
      const block: OrderBlock = {
        ...c.order,
        ...(applyPatch ? (patch ?? {}) : {}),
        history: [...history, ...fresh].slice(-ORDER_HISTORY_MAX),
      };
      if (applyPatch && patch && 'adoptedBy' in patch && patch.adoptedBy === undefined) delete block.adoptedBy;
      return projectRow(c, block);
    });
    const block = updated.order!;
    return { commitment: updated, block, view: replayOrder(block) };
  }

  /** Replace a local copy's block with a merged one (adoption, copy settlement). */
  async replaceBlock(orderId: string, block: OrderBlock): Promise<LocalOrder> {
    const found = this.findLocal(orderId);
    if (!found) throw new OrderError('order-not-found', `no order ${orderId} on this machine`, 404);
    const updated = await this.tracker.mutate(found.commitment.id, (c) => projectRow(c, block));
    return { commitment: updated, block: updated.order!, view: replayOrder(updated.order!) };
  }
}

/** The commitment row as the order's replay says it should be. */
export function projectRow(c: Commitment, block: OrderBlock): Commitment {
  const view = replayOrder(block);
  const next: Commitment = {
    ...c,
    order: block,
    status: STATUS_FOR[view.state],
    softDeadlineAt: view.dueAt,
  };
  if (isClosed(view) || block.adoptedBy || view.unconfirmed) {
    delete next.autoExpiryHold;
  } else if (!next.autoExpiryHold) {
    next.autoExpiryHold = { reason: ORDER_HOLD_REASON, setAt: new Date().toISOString() };
  }
  if (isClosed(view) && !next.resolvedAt) {
    next.resolvedAt = view.closedAt ?? new Date().toISOString();
    const ev = view.closingEvent;
    if (ev) next.resolution = `${view.state}: ${(ev.evidence ?? ev.reason ?? '').slice(0, 450)}`;
  }
  return next;
}
