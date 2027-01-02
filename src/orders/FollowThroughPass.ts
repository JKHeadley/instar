/**
 * FollowThroughPass — one run of the order pass (docs/specs/orders-come-back.md,
 * "One pass, unified" and proposal 1).
 *
 * Runs only on the machine holding the agent's writer lease. Reads every order
 * on every machine (merged by order id), adopts orders left on other machines,
 * and then, per order: expires unconfirmed orders after seven days, sends the
 * creation notice from the outbox, the due-soon and overdue notices, and starts
 * a stopped assignee once per conversation per day. Last, it sends each issuer
 * its morning list. Every send goes through the SentLedger (pending before the
 * send, stamped after, three attempts per key).
 *
 * No session, no model. Nothing here reaches the person: every send is an
 * inter-session message.
 */
/* @self-action-controller: order-follow-through-pass */
import fs from 'node:fs';
import path from 'node:path';
import {
  receipt, workerProgress, replayOrder, mergeOrderCopies, isClosed, isOverdue, isDueSoon, isUnconfirmedExpired,
  buildIssuerDigest, isEmptyDigest, renderIssuerDigest, renderAssigneeNotice, renderHandoverNotice, localDate, localHour,
  daysOverdue, newEventId, ORDER_LOUDER_AFTER_DAYS,
  type OrderBlock, type OrderView, type DigestOrder, type ReadHandover,
} from './orderModel.js';
import type { OrderStore } from './OrderStore.js';
import type { SentLedger } from './SentLedger.js';

export interface PoolOrderCopy {
  block: OrderBlock;
  machineId: string;
  local: boolean;
}

export type SessionLocation =
  | { state: 'live'; session: string; machineId: string }
  | { state: 'none' }
  | { state: 'unknown'; reason: string };

export interface FollowThroughDeps {
  cacheHistory?: (rows: DigestOrder[] | undefined) => void;
  historyLine?: (key: string, kind: string, session: string) => string | undefined;
  readHandover?: ReadHandover;
  now: () => number;
  holdsLease: () => boolean;
  selfMachineId: () => string;
  store: OrderStore;
  ledger: SentLedger;
  stateDir: string;
  /** Local rows plus every peer's order rows; unreadable peers named. */
  readOrders: () => Promise<{ copies: PoolOrderCopy[]; unreadable: string[] }>;
  /** Where the session serving a conversation runs right now. */
  locateSession: (conversationKey: string) => Promise<SessionLocation>;
  /** The other machines' sent-ledger rows, absorbed before sending (spec: Record of sending). */
  readPeerLedgers?: () => Promise<unknown[]>;
  /** One inter-session message. Never person-facing. */
  /**
   * Send one inter-session message. `refused: true` means nothing was delivered (the
   * router answered "not delivered"); a failure without it may have been delivered.
   */
  send: (to: { session: string; machineId: string }, msg: { subject: string; body: string }) => Promise<{ ok: boolean; received?: boolean; reason?: string; refused?: boolean }>;
  /** Start the conversation's session with a brief; refusals carry a plain reason. */
  startConversation?: (conversationKey: string, brief: string, opts?: { since?: string }) => Promise<{ started: boolean; reason: string }>;
  /** Why no session may be started right now (quota pause, owner pause), or null. */
  startBlocked?: (conversationKey: string) => string | null;
  /** Tell a peer its copy was adopted; true once the peer accepted the marker. */
  markAdoptedOnPeer?: (machineId: string, orderId: string) => Promise<boolean>;
  /** The Chief of Staff conversation key, if this agent has one. */
  chiefOfStaffKey?: () => string | null;
  digestHour: number;
  timeZone?: string;
}

export interface FollowThroughReport {
  ranAt: string;
  skipped?: string;
  orders: number;
  adopted: number;
  expired: number;
  noticesSent: number;
  digestsSent: number;
  startsRequested: number;
  startsRefused: number;
  failures: number;
  unreadable: string[];
  errors: string[];
}

const DAY_MS = 24 * 60 * 60_000;

/** At most this many lines per list in the Chief of Staff copy; the rest are named as a count. */
const COS_LIST_MAX_LINES = 50;

export class FollowThroughPass {
  /** orderId → the latest pickup outcome, shown in the issuer's next list. */
  private readonly pickupNotes = new Map<string, string>();
  private readonly lastLivePath: string;

  constructor(private readonly d: FollowThroughDeps) {
    this.lastLivePath = path.join(d.stateDir, 'state', 'follow-through', 'last-live.json');
  }

  /** One pool listing answer per conversation per pass: the listing fans out to every peer,
   *  so a pass that asks again per order and per issuer would repeat that fan-out. */
  private passLocations: Map<string, Promise<SessionLocation>> | null = null;

  private locate(conversationKey: string): Promise<SessionLocation> {
    if (!this.passLocations) return this.d.locateSession(conversationKey);
    let hit = this.passLocations.get(conversationKey);
    if (!hit) { hit = this.d.locateSession(conversationKey); this.passLocations.set(conversationKey, hit); }
    return hit;
  }

  pickupNoteMap(): Map<string, string> {
    return new Map(this.pickupNotes);
  }

  async run(): Promise<FollowThroughReport> {
    const nowMs = this.d.now();
    const report: FollowThroughReport = {
      ranAt: new Date(nowMs).toISOString(), orders: 0, adopted: 0, expired: 0, noticesSent: 0,
      digestsSent: 0, startsRequested: 0, startsRefused: 0, failures: 0, unreadable: [], errors: [],
    };
    if (!this.d.holdsLease()) { report.skipped = 'not-lease-holder'; return report; }
    const locations = new Map<string, Promise<SessionLocation>>();
    this.passLocations = locations;
    try {
      if (this.d.readPeerLedgers) {
        try { this.d.ledger.absorb(await this.d.readPeerLedgers()); } catch { /* @silent-fallback-ok — an unread ledger can repeat at most a capped notice */ }
      }

      const { copies, unreadable } = await this.d.readOrders();
      report.unreadable = unreadable;
      const merged = await this.settleCopies(copies, report);
      report.orders = merged.length;
      this.d.cacheHistory?.(unreadable.length ? undefined : merged);
      const lastLive = this.readLastLive();

      for (const item of merged) {
        try {
          await this.handleOrder(item, nowMs, report);
        } catch (err) {
          report.failures++;
          report.errors.push(`${item.block.orderId}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      try {
        await this.sendDigests(merged, nowMs, report, unreadable, lastLive);
      } catch (err) {
        report.failures++;
        report.errors.push(`digests: ${err instanceof Error ? err.message : String(err)}`);
      }
      this.writeLastLive(lastLive);
      return report;
    } finally {
      if (this.passLocations === locations) this.passLocations = null;
    }
  }

  /**
   * Merge copies of one order by id, adopt copies held only elsewhere into this
   * (the lease holder's) store, and mark peer copies adopted. Adoption markers
   * are left out of everything.
   */
  private async settleCopies(copies: PoolOrderCopy[], report: FollowThroughReport): Promise<Array<{ block: OrderBlock; view: OrderView }>> {
    const byId = new Map<string, PoolOrderCopy[]>();
    for (const c of copies) {
      if (c.block.adoptedBy) continue;
      const list = byId.get(c.block.orderId) ?? [];
      list.push(c);
      byId.set(c.block.orderId, list);
    }
    const out: Array<{ block: OrderBlock; view: OrderView }> = [];
    for (const [orderId, list] of byId) {
      let block = list.length > 1 ? mergeOrderCopies(list.map((c) => c.block)) : list[0].block;
      const local = list.find((c) => c.local);
      const remote = list.filter((c) => !c.local);
      try {
        if (!local) {
          this.d.store.create(block, { userRequest: `Order adopted from ${remote.map((r) => r.machineId).join(', ')}` });
          block = (await this.d.store.replaceBlock(orderId, block)).block;
          report.adopted++;
        } else if (list.length > 1) {
          block = (await this.d.store.replaceBlock(orderId, block)).block;
        }
        for (const r of remote) {
          const ok = await this.d.markAdoptedOnPeer?.(r.machineId, orderId);
          if (ok === false) report.errors.push(`${orderId}: adoption marker not yet accepted by ${r.machineId}`);
        }
      } catch (err) {
        report.errors.push(`${orderId}: adoption failed: ${err instanceof Error ? err.message : String(err)}`);
      }
      // Copies merge as the union of their events, so a close on any reachable copy
      // closes the merged order: a copy that disagrees can never start a session.
      out.push({ block, view: replayOrder(block) });
    }
    return out;
  }

  private async handleOrder(item: { block: OrderBlock; view: OrderView }, nowMs: number, report: FollowThroughReport): Promise<void> {
    let { block, view } = item;
    const id = block.orderId;

    if (isUnconfirmedExpired(block, view, nowMs)) {
      const r = await this.d.store.appendEvents(id, [{
        eventId: newEventId(), originMachineId: this.d.selfMachineId(), kind: 'expire-unconfirmed',
        at: new Date(nowMs).toISOString(), actor: { verified: true, server: 'order-pass' }, reason: 'not confirmed within seven days',
      }]);
      report.expired++;
      block = r.block; view = r.view;
    }
    if (isClosed(view) || view.unconfirmed) return;

    if (block.creationNotice === 'pending') {
      const sent = await this.notify(`n:${id}:created`, 'created', block, view, report);
      if (sent !== null) {
        await this.d.store.appendEvents(id, [], { creationNotice: sent ? 'sent' : 'gave-up' });
      }
    }

    if (block.kind === 'handover') {
      const link = view.taken?.evidence;
      const check = await this.d.readHandover?.(link ?? null, view.assigneeKey);
      // The order's own date needs no card: an unreadable computer must not hide that it passed.
      const reasons: string[] = [];
      if (isOverdue(view, nowMs) || (check?.due && check.due < localDate(nowMs, this.d.timeZone))) reasons.push('the due date has passed');
      if (check?.card === 'withdrawn') reasons.push('the card was withdrawn');
      if (check && check.project !== 'active') reasons.push('the project is ' + check.project);
      if (check?.card === 'done') reasons.push('the card is done and awaits your check');
      else if (view.ready) reasons.push('the receiver reports the repair is ready for your check');
      // Nobody took it: said after one day, not only when its date has passed.
      const given = Date.parse(block.history.filter(e => e.kind === 'reassign').pop()?.at ?? block.history[0]?.at ?? '');
      if (!link && !view.ready && !isOverdue(view, nowMs) && nowMs - given >= 24 * 3_600_000) reasons.push('nobody has taken it yet');
      // Once per reason; a new date, receiver or card starts anew.
      const from = Math.max(0, block.history.map(e => e.kind === 'reschedule' || e.kind === 'reassign' || e.eventId === view.taken?.eventId).lastIndexOf(true));
      for (const reason of reasons) {
        if (block.history.slice(from).some(e => e.kind === 'returned' && e.reason === reason)) continue;
        const key = `n:${id}:handover:${block.history[from]?.eventId}:${reason}`;
        let where = await this.locate(block.issuer.conversationKey);
        // The giver's session has ended: without this the handover would be lost without a word.
        const chief = where.state === 'none' ? this.d.chiefOfStaffKey?.() ?? null : null;
        const forChief = !!chief && chief !== block.issuer.conversationKey;
        if (forChief) where = await this.locate(chief);
        if (where.state !== 'live') break;
        const sent = await this.notify(key, 'overdue', block, view, report, where, { reason, forChief });
        if (sent) await this.d.store.appendEvents(id, [{
          eventId: newEventId(), originMachineId: this.d.selfMachineId(), kind: 'returned',
          at: new Date(nowMs).toISOString(), actor: { verified: true, server: 'order-pass' }, reason,
        }]);
      }
      if (!check || link || view.ready) return;
    }

    if (isDueSoon(block, view, nowMs)) {
      await this.notify(`n:${id}:${view.dueAt}:due-soon`, 'due-soon', block, view, report);
    }

    if (isOverdue(view, nowMs)) {
      const where = await this.locate(view.assigneeKey);
      if (where.state === 'live') {
        await this.notify(`n:${id}:${view.dueAt}:overdue`, 'overdue', block, view, report, where);
      } else if (where.state === 'none') {
        await this.pickUp(block, view, nowMs, report);
      } else {
        this.pickupNotes.set(id, `could not start: the session list could not be read (${where.reason})`);
      }
    }
  }

  /** Returns true when sent, false when given up, null when not attempted this pass. */
  private async notify(key: string, moment: 'created' | 'due-soon' | 'overdue', block: OrderBlock, view: OrderView, report: FollowThroughReport, known?: SessionLocation, review?: { reason: string; forChief: boolean }): Promise<boolean | null> {
    if (!this.d.ledger.shouldSend(key)) {
      const r = this.d.ledger.get(key);
      return r?.state === 'sent' ? true : r?.state === 'gave-up' ? false : null;
    }
    const where = known ?? await this.locate(view.assigneeKey);
    // Not running: the session-start fetch lists what the conversation owes, so nothing is lost.
    if (where.state !== 'live') return null;
    if (!this.d.ledger.beginAttempt(key)) return false;
    const { handedIn, estimates } = workerProgress(block);
    const record = block.kind !== 'handover' && moment === 'created' && !handedIn?.recordShown && !estimates.length
      ? this.d.historyLine?.(view.assigneeKey, block.kind, where.machineId === 'local' ? where.session : '') : undefined;
    const res = await this.d.send({ session: where.session, machineId: where.machineId }, {
      subject: review ? `Handover ${block.orderId}: ${review.reason}` : `Order ${block.orderId}: ${moment === 'created' ? 'new' : moment}`,
      body: review
        ? renderHandoverNotice(block, review.reason, review.forChief)
        : renderAssigneeNotice(moment, block, view, record),
    });
    if (res.ok) {
      this.d.ledger.markSent(key);
      report.noticesSent++;
      if (res.received && !review && (!handedIn || record)) {
        try { await this.d.store.appendEvents(block.orderId, [receipt(block, view, this.d.selfMachineId(), this.d.now(), !!record)]); }
        catch { /* @silent-fallback-ok — the notice went out. An unwritten receipt stays unknown. */ }
      }
      return true;
    }
    // A refused send delivered nothing: it waits and tries again instead of using up an attempt.
    if (res.refused) this.d.ledger.recordFailure(key);
    report.failures++;
    report.errors.push(`${block.orderId} ${moment} notice: ${res.reason ?? 'send failed'}`);
    return null;
  }

  private async pickUp(block: OrderBlock, view: OrderView, nowMs: number, report: FollowThroughReport): Promise<void> {
    const id = block.orderId;
    const date = localDate(nowMs, this.d.timeZone);
    const key = `p:${view.assigneeKey}:${date}`;
    if (!this.d.ledger.shouldSend(key)) return;
    const refuse = (reason: string) => { this.pickupNotes.set(id, `not started: ${reason}`); report.startsRefused++; };
    // An unrelated unreadable peer does not block a start; when the conversation's own
    // machine cannot be read, locateSession already answered `unknown` and nothing starts.
    const blocked = this.d.startBlocked?.(view.assigneeKey) ?? null;
    if (blocked) { refuse(blocked); return; }
    if (!this.d.startConversation) { refuse('no start path for this conversation kind'); return; }
    if (!this.d.ledger.beginAttempt(key)) return;
    report.startsRequested++;
    const res = await this.d.startConversation(view.assigneeKey, renderAssigneeNotice('pickup', block, view), { since: block.createdAt });
    if (res.started) {
      // The conversation now has a session: later lookups in this pass must not reuse "none".
      this.passLocations?.delete(view.assigneeKey);
      this.d.ledger.markSent(key);
      this.pickupNotes.set(id, `the assignee's session was started (${res.reason})`);
    } else {
      // One attempt per assignee per day: a refused start is listed, never retried in a loop.
      this.d.ledger.markSent(key);
      refuse(res.reason);
    }
  }

  private async sendDigests(items: Array<{ block: OrderBlock; view: OrderView }>, nowMs: number, report: FollowThroughReport, unreadable: string[], lastLive: Record<string, string>): Promise<void> {
    const date = localDate(nowMs, this.d.timeZone);
    const hourReached = localHour(nowMs, this.d.timeZone) >= this.d.digestHour;
    // An issuer whose orders all closed before the digest window has nothing to list and
    // nothing overdue, so it is not looked up at all.
    const relevant = (i: { view: OrderView }) => i.view.state === 'open'
      || (typeof i.view.closedAt === 'string' && Date.parse(i.view.closedAt) >= nowMs - DAY_MS);
    const issuers = new Set(items.filter(relevant).map((i) => i.block.issuer.conversationKey));
    const orders: DigestOrder[] = items.map((i) => ({ block: i.block, view: i.view }));
    const cos = this.d.chiefOfStaffKey?.() ?? null;
    const stoppedIssuerOrders: DigestOrder[] = [];
    const louder: DigestOrder[] = [];

    for (const issuer of issuers) {
      const where = await this.locate(issuer);
      if (where.state === 'live') lastLive[issuer] = new Date(nowMs).toISOString();
      const seen = lastLive[issuer] ? Date.parse(lastLive[issuer]) : NaN;
      const mine = orders.filter((o) => o.block.issuer.conversationKey === issuer);
      const oldest = Math.min(...mine.map((o) => Date.parse(o.block.createdAt)).filter(Number.isFinite));
      const goneSince = Number.isFinite(seen) ? seen : oldest;
      if (cos && issuer !== cos && Number.isFinite(goneSince) && nowMs - goneSince >= ORDER_LOUDER_AFTER_DAYS * DAY_MS) {
        stoppedIssuerOrders.push(...mine.filter((o) => isOverdue(o.view, nowMs)));
      }
      for (const o of mine) {
        if (cos && issuer !== cos && isOverdue(o.view, nowMs) && daysOverdue(o.view, nowMs) >= ORDER_LOUDER_AFTER_DAYS) louder.push(o);
      }
      if (!hourReached || where.state !== 'live') continue;
      const key = `d:${issuer}:${date}`;
      if (!this.d.ledger.shouldSend(key)) continue;
      const digest = buildIssuerDigest({ conversationKey: issuer, orders, nowMs, sinceMs: nowMs - DAY_MS, pickupNotes: this.pickupNotes, unreadable });
      if (isEmptyDigest(digest)) continue;
      if (!this.d.ledger.beginAttempt(key)) continue;
      const res = await this.d.send({ session: where.session, machineId: where.machineId }, { subject: 'Orders you gave: daily list', body: renderIssuerDigest(digest) });
      if (res.ok) { this.d.ledger.markSent(key); report.digestsSent++; }
      else {
        if (res.refused) this.d.ledger.recordFailure(key);
        report.failures++; report.errors.push(`digest for ${issuer}: ${res.reason ?? 'send failed'}`);
      }
    }

    if (cos && hourReached && (stoppedIssuerOrders.length || louder.length)) {
      // Each long-overdue order is copied once: its key is stamped only after the copy is
      // actually delivered, so a Chief of Staff that was not running gets it on a later day.
      const lines: string[] = [];
      const copiedKeys: string[] = [];
      for (const o of louder) {
        const key = `cos7:${o.block.orderId}`;
        if (!this.d.ledger.shouldSend(key)) continue;
        if (lines.length >= COS_LIST_MAX_LINES) continue;
        lines.push(`- ${o.block.orderId} from ${o.block.issuer.conversationKey} to ${o.view.assigneeKey}: ${daysOverdue(o.view, nowMs)} days overdue`);
        copiedKeys.push(key);
      }
      const louderLeft = louder.filter((o) => this.d.ledger.shouldSend(`cos7:${o.block.orderId}`)).length - lines.length;
      const stoppedAll = stoppedIssuerOrders.map((o) => `- ${o.block.orderId} from ${o.block.issuer.conversationKey} to ${o.view.assigneeKey}: ${daysOverdue(o.view, nowMs)} days overdue`);
      const stopped = stoppedAll.slice(0, COS_LIST_MAX_LINES);
      const key = `cosd:${date}`;
      const where = await this.locate(cos);
      if ((lines.length || stopped.length) && where.state === 'live' && this.d.ledger.shouldSend(key) && this.d.ledger.beginAttempt(key)) {
        const body = [
          'Order follow-through for the Chief of Staff (fixed list from the order pass).',
          ...(lines.length ? ['Overdue seven days or more (copied once):', ...lines] : []),
          ...(louderLeft > 0 ? [`(${louderLeft} more, listed on a later day)`] : []),
          ...(stopped.length ? ['Orders from a conversation that has stopped:', ...stopped] : []),
          ...(stoppedAll.length > stopped.length ? [`(${stoppedAll.length - stopped.length} more)`] : []),
        ].join('\n');
        const res = await this.d.send({ session: where.session, machineId: where.machineId }, { subject: 'Orders: long overdue or from stopped conversations', body });
        if (res.ok) {
          this.d.ledger.markSent(key);
          for (const k of copiedKeys) this.d.ledger.markSent(k);
          report.digestsSent++;
        } else {
          if (res.refused) this.d.ledger.recordFailure(key);
          report.failures++;
          report.errors.push(`Chief of Staff copy: ${res.reason ?? 'send failed'}`);
        }
      }
    }
  }

  private readLastLive(): Record<string, string> {
    try { return JSON.parse(fs.readFileSync(this.lastLivePath, 'utf-8')) as Record<string, string>; } catch { return {}; /* @silent-fallback-ok — first run */ }
  }

  private writeLastLive(v: Record<string, string>): void {
    try {
      fs.mkdirSync(path.dirname(this.lastLivePath), { recursive: true });
      fs.writeFileSync(this.lastLivePath, JSON.stringify(v), 'utf-8');
    } catch { /* @silent-fallback-ok — an unwritten map only delays the seven-day copy */ }
  }
}
