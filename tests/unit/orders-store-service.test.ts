// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier 1 — orders on the real commitment store (docs/specs/orders-come-back.md):
 * the row shape, retry dedupe, the actions, the one-writer forward and its
 * local fallback, and the verified-issuer rule for forwarded writes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import { FollowThroughPass } from '../../src/orders/FollowThroughPass.js';
import { SentLedger } from '../../src/orders/SentLedger.js';
import Database from 'better-sqlite3';
import { UsageLedger } from '../../src/monitoring/UsageLedger.js';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { OrderStore, OrderError } from '../../src/orders/OrderStore.js';
import { OrderService, type OrderServiceDeps, type ForwardOutcome } from '../../src/orders/OrderService.js';
import { ORDER_OPT_OUT_REASON, replayOrder, mergeOrderCopies, validatePeerEvent, closeOrderLine } from '../../src/orders/orderModel.js';

let tmpDir: string;
let tracker: CommitmentTracker;
const NOW = Date.parse('2026-12-05T12:00:00Z');
const due = new Date(NOW + 4 * 60 * 60_000).toISOString();
const issuer = { session: 'echo-cos', conversationKey: 'telegram:1', verified: true };

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-store-'));
  tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/orders-store-service.test.ts' });
});

function service(over: Partial<OrderServiceDeps> = {}) {
  const store = new OrderStore(tracker);
  const svc = new OrderService({
    store,
    selfMachineId: () => 'm_self',
    leaseHolder: () => 'm_self',
    conversationKnown: (k) => k.startsWith('telegram:'),
    now: () => NOW,
    ...over,
  });
  return { store, svc };
}

const input = { assignee: 'telegram:2', softDeadlineAt: due, expectedResult: 'report filed', kind: 'routine', retryId: 'r1' };

describe('creating an order', () => {
  it('stores a commitment row with no topic, the opt-out, the hold and the external key', async () => {
    const { svc } = service();
    const out = await svc.create(input, issuer);
    const row = tracker.getAll().find((c) => c.order?.orderId === out.block.orderId)!;
    expect(row).toBeDefined();
    expect(row.topicId).toBeUndefined();
    expect(row.followThroughOptOutReason).toBe(ORDER_OPT_OUT_REASON);
    expect(row.autoExpiryHold?.reason).toBe('open order');
    expect(row.externalKey).toBe(`order:${out.block.orderId}`);
    expect(row.softDeadlineAt).toBe(due);
    expect(out.block.creationNotice).toBe('pending');
    expect(out.block.issuer).toEqual({ conversationKey: 'telegram:1', session: 'echo-cos', verified: true });
  });

  it('a retried create with the same retry id is one order', async () => {
    const { svc } = service();
    const a = await svc.create(input, issuer);
    const b = await svc.create(input, issuer);
    expect(b.block.orderId).toBe(a.block.orderId);
    expect(tracker.getAll().filter((c) => c.order)).toHaveLength(1);
  });

  it('refuses only incomplete records, each with its code', async () => {
    const { svc } = service();
    await expect(svc.create({ ...input, assignee: 'telegram:x' }, issuer)).rejects.toMatchObject({ code: 'order-unknown-assignee' });
    await expect(svc.create({ ...input, softDeadlineAt: 'soon' }, issuer)).rejects.toMatchObject({ code: 'order-missing-date' });
    await expect(svc.create({ ...input, expectedResult: '' }, issuer)).rejects.toMatchObject({ code: 'order-missing-result' });
    await expect(svc.create({ ...input, kind: 'lever' }, issuer)).rejects.toMatchObject({ code: 'order-missing-project' });
    await expect(svc.create(input, { verified: false })).rejects.toMatchObject({ code: 'order-unknown-issuer' });
    await expect(svc.create({ ...input, doneCheck: 'whenever' }, issuer)).rejects.toMatchObject({ code: 'order-bad-done-check' });
  });

  it('an unconfirmed order carries no hold and no notice', async () => {
    const { svc } = service();
    const out = await svc.create({ ...input, expectedResult: '', kind: undefined }, issuer, { unconfirmed: true, sourceMessageId: 'msg1', localOnly: true });
    const row = tracker.getAll().find((c) => c.order?.orderId === out.block.orderId)!;
    expect(row.autoExpiryHold).toBeUndefined();
    expect(out.block.creationNotice).toBeUndefined();
    expect(out.view.unconfirmed).toBe(true);
  });
});

describe('an order that a letter names', () => {
  const held = async (over: Partial<OrderServiceDeps> = {}) => {
    const { svc, store } = service(over);
    const { block } = await svc.create(input, issuer, { unconfirmed: true, localOnly: true });
    return { svc, store, id: block.orderId };
  };

  it.each([[true, 'sent'], [false, 'pending']] as const)('counts once its letter has left; told %s leaves the notice %s', async (told, notice) => {
    const { svc, store, id } = await held();
    await svc.confirmLetter(id, { messageId: 'msg-1', told }, issuer);
    // The same letter sent again changes nothing.
    await svc.confirmLetter(id, { messageId: 'msg-2', told: !told }, issuer);
    const row = store.findLocal(id)!;
    expect(row.view).toMatchObject({ state: 'open', unconfirmed: false });
    expect(row.block).toMatchObject({ creationNotice: notice, sourceMessageId: 'msg-1', expectedResult: 'report filed', kind: 'routine' });
    expect(row.block.history.map((e) => e.kind)).toEqual(['create', 'confirm']);
    expect(row.commitment.autoExpiryHold?.reason).toBe('open order');
  });

  it('that another machine took over meanwhile is confirmed there, with the ordinary notice', async () => {
    const forward = vi.fn(async (): Promise<ForwardOutcome> => ({ kind: 'applied', block: theirs }));
    const { svc, store, id } = await held({
      forward,
      readPeers: async () => ({ copies: [{ block: theirs, machineId: 'm_holder', local: false }], unreadable: [] }),
    });
    const theirs = store.findLocal(id)!.block;
    await store.appendEvents(id, [], { adoptedBy: 'm_holder' });
    await svc.confirmLetter(id, { messageId: 'msg-1', told: true }, issuer);
    expect(forward).toHaveBeenCalledWith('m_holder', expect.objectContaining({ op: 'events', events: [expect.objectContaining({ kind: 'confirm' })], patch: expect.objectContaining({ creationNotice: 'pending' }) }));
  });
});

describe('acting on an order', () => {
  it('deliver needs evidence, closes the row and drops the hold; a closed order answers 409', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    await expect(svc.act(block.orderId, 'deliver', {}, issuer)).rejects.toMatchObject({ code: 'order-missing-evidence' });
    const done = await svc.act(block.orderId, 'deliver', { evidence: 'PR 12 merged' }, { conversationKey: 'telegram:2', verified: false });
    expect(done.view.state).toBe('delivered');
    const row = tracker.getAll().find((c) => c.order?.orderId === block.orderId)!;
    expect(row.status).toBe('delivered');
    expect(row.autoExpiryHold).toBeUndefined();
    await expect(svc.act(block.orderId, 'withdraw', { reason: 'x' }, issuer)).rejects.toMatchObject({ code: 'order-closed', status: 409 });
  });

  it('reschedule needs a reason and a time, moves the row date and counts a move', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    await expect(svc.act(block.orderId, 'reschedule', { newTime: due }, issuer)).rejects.toMatchObject({ code: 'order-missing-reason' });
    const later = new Date(NOW + 30 * 60 * 60_000).toISOString();
    const out = await svc.act(block.orderId, 'reschedule', { newTime: later, reason: 'waiting on CI' }, issuer);
    expect(out.view.dueAt).toBe(later);
    expect(out.view.moves).toBe(1);
    expect(tracker.getAll().find((c) => c.order?.orderId === block.orderId)!.softDeadlineAt).toBe(later);
  });

  it('a retried action with the same event id is applied once', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const later = new Date(NOW + 30 * 60 * 60_000).toISOString();
    await svc.act(block.orderId, 'reschedule', { newTime: later, reason: 'a', eventId: 'ev_same_1' }, issuer);
    const out = await svc.act(block.orderId, 'reschedule', { newTime: later, reason: 'a', eventId: 'ev_same_1' }, issuer);
    expect(out.view.moves).toBe(1);
  });

  it('a repeated event id that names a different action is refused, not silently dropped', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const later = new Date(NOW + 30 * 60 * 60_000).toISOString();
    const evenLater = new Date(NOW + 32 * 60 * 60_000).toISOString();
    await svc.act(block.orderId, 'reschedule', { newTime: later, reason: 'a', eventId: 'ev_same_2' }, issuer);
    // Same id, different time: a different event.
    await expect(svc.act(block.orderId, 'reschedule', { newTime: evenLater, reason: 'a', eventId: 'ev_same_2' }, issuer))
      .rejects.toMatchObject({ code: 'order-event-id-taken', status: 409 });
    // Same id, different caller.
    await expect(svc.act(block.orderId, 'reschedule', { newTime: later, reason: 'a', eventId: 'ev_same_2' }, { session: 'other', conversationKey: 'telegram:9', verified: true }))
      .rejects.toMatchObject({ code: 'order-event-id-taken' });
    // Same id, different kind: a deliver must not vanish behind the reschedule's id.
    await expect(svc.act(block.orderId, 'deliver', { evidence: 'done', eventId: 'ev_same_2' }, issuer))
      .rejects.toMatchObject({ code: 'order-event-id-taken' });
    // The id of the creation event cannot be reused either.
    const createId = block.history[0].eventId;
    await expect(svc.act(block.orderId, 'withdraw', { reason: 'x', eventId: createId }, issuer))
      .rejects.toMatchObject({ code: 'order-event-id-taken' });
    const view = (await svc.read(block.orderId))!.view;
    expect(view.state).toBe('open');
    expect(view.dueAt).toBe(later);
  });

  it('a retry of an action that closed the order answers with the order instead of order-closed', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    await svc.act(block.orderId, 'deliver', { evidence: 'PR merged', eventId: 'ev_deliver_1' }, issuer);
    const again = await svc.act(block.orderId, 'deliver', { evidence: 'PR merged', eventId: 'ev_deliver_1' }, issuer);
    expect(again.view.state).toBe('delivered');
  });

  it('two simultaneous calls with one event id and different details: the one not stored is refused', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const a = new Date(NOW + 30 * 60 * 60_000).toISOString();
    const b = new Date(NOW + 32 * 60 * 60_000).toISOString();
    const results = await Promise.allSettled([
      svc.act(block.orderId, 'reschedule', { newTime: a, reason: 'a', eventId: 'ev_race_1' }, issuer),
      svc.act(block.orderId, 'reschedule', { newTime: b, reason: 'b', eventId: 'ev_race_1' }, issuer),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')[0]).toMatchObject({ reason: { code: 'order-event-id-taken' } });
  });

  it('an order action whose event is already present does not apply its patch either', async () => {
    const { svc, store } = service();
    const { block } = await svc.create(input, issuer);
    const first = block.history[0];
    await store.appendEvents(block.orderId, [first], { expectedResult: 'overwritten by a duplicate' }, { patchOnlyWithNewEvents: true });
    expect(store.findLocal(block.orderId)!.block.expectedResult).toBe('report filed');
    // Other writers keep applying their patch: an empty-event stamp and an adoption mark.
    await store.appendEvents(block.orderId, [], { creationNotice: 'sent' }, { patchOnlyWithNewEvents: true });
    expect(store.findLocal(block.orderId)!.block.creationNotice).toBe('sent');
    await store.appendEvents(block.orderId, [first], { expectedResult: 'adoption-style write' });
    expect(store.findLocal(block.orderId)!.block.expectedResult).toBe('adoption-style write');
  });

  it('a caller may not use an event id the server reserves for adoption', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    await expect(svc.act(block.orderId, 'withdraw', { reason: 'x', eventId: `adopt:${block.orderId}:m_self` }, issuer))
      .rejects.toMatchObject({ code: 'order-event-id-reserved', status: 400 });
  });

  it('confirm and dismiss apply only to an unconfirmed order; confirm queues the notice and restores the hold', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    await expect(svc.act(block.orderId, 'confirm', { expectedResult: 'x', kind: 'routine' }, issuer)).rejects.toMatchObject({ code: 'order-not-unconfirmed' });
    const u = await svc.create({ ...input, retryId: 'msg2', expectedResult: '' }, issuer, { unconfirmed: true, localOnly: true });
    const c = await svc.act(u.block.orderId, 'confirm', { expectedResult: 'report filed', kind: 'routine' }, issuer);
    expect(c.view.unconfirmed).toBe(false);
    expect(c.block.creationNotice).toBe('pending');
    expect(tracker.getAll().find((r) => r.order?.orderId === u.block.orderId)!.autoExpiryHold).toBeDefined();
  });

  it('nothing is refused on identity: an unverified stranger may withdraw, and the actor is recorded', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const out = await svc.act(block.orderId, 'withdraw', { reason: 'superseded' }, { session: 'someone', verified: false });
    expect(out.view.state).toBe('withdrawn');
    expect(out.block.history.at(-1)!.actor).toEqual({ session: 'someone', conversationKey: undefined, verified: false });
  });
});

describe('one writer', () => {
  it('forwards a create to the lease holder and stores nothing here when it applies', async () => {
    const forward = vi.fn(async (_m: string, p: { block?: unknown }): Promise<ForwardOutcome> => ({ kind: 'applied', block: p.block as never }));
    const { svc } = service({ leaseHolder: () => 'm_holder', forward });
    const out = await svc.create(input, issuer);
    expect(forward).toHaveBeenCalledWith('m_holder', expect.objectContaining({ op: 'create', hop: 1, origin: 'm_self' }));
    expect(out.forwarded).toBe(true);
    expect(out.storedOn).toBe('m_holder');
    expect(tracker.getAll().filter((c) => c.order)).toHaveLength(0);
  });

  it('stores locally when the holder cannot be reached or lacks the verb, never refusing', async () => {
    const forward = vi.fn(async (): Promise<ForwardOutcome> => ({ kind: 'unreachable', reason: 'mesh 403 no-handler' }));
    const { svc } = service({ leaseHolder: () => 'm_holder', forward });
    const out = await svc.create(input, issuer);
    expect(out.forwarded).toBe(false);
    expect(out.storedOn).toBe('m_self');
    expect(tracker.getAll().filter((c) => c.order)).toHaveLength(1);
  });

  it('passes a store refusal from the holder back to the caller', async () => {
    const forward = vi.fn(async (): Promise<ForwardOutcome> => ({ kind: 'refused', code: 'order-unknown-assignee', message: 'no', status: 400 }));
    const { svc } = service({ leaseHolder: () => 'm_holder', forward });
    await expect(svc.create(input, issuer)).rejects.toBeInstanceOf(OrderError);
  });

  it('a forwarded create keeps verified only when the proven sender is the origin', async () => {
    const { svc } = service();
    const b1 = svc.buildBlock({ ...input, retryId: 'f1' }, issuer);
    const ok = await svc.applyForwarded({ op: 'create', orderId: b1.orderId, block: b1, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer' });
    expect(ok.kind === 'applied' && ok.block.issuer.verified).toBe(true);
    const b2 = svc.buildBlock({ ...input, retryId: 'f2' }, issuer);
    const forged = await svc.applyForwarded({ op: 'create', orderId: b2.orderId, block: b2, hop: 1, origin: 'm_peer', verifiedSender: 'm_other' });
    expect(forged.kind === 'applied' && forged.block.issuer.verified).toBe(false);
  });

  it('a forwarded event keeps a verified actor only when the proven sender is the origin', async () => {
    const { svc, store } = service();
    const { block } = await svc.create({ ...input, retryId: 'ev1' }, issuer);
    const at = new Date(NOW + 60_000).toISOString();
    const e = (id: string) => ({ eventId: id, originMachineId: 'm_peer', kind: 'reschedule' as const, at, actor: { conversationKey: 'telegram:1', verified: true }, to: new Date(NOW + 864e5).toISOString(), reason: 'x' });
    await svc.applyForwarded({ op: 'events', orderId: block.orderId, events: [e('ev_forged')], hop: 1, origin: 'm_peer', verifiedSender: 'm_other' });
    await svc.applyForwarded({ op: 'events', orderId: block.orderId, events: [e('ev_proven')], hop: 1, origin: 'm_peer', verifiedSender: 'm_peer' });
    const hist = store.findLocal(block.orderId)!.block.history;
    expect(hist.find((h) => h.eventId === 'ev_forged')!.actor.verified).toBe(false);
    expect(hist.find((h) => h.eventId === 'ev_proven')!.actor.verified).toBe(true);
  });

  it('refuses a forwarded block that fails the same shape checks as a local one (SEC-203)', async () => {
    const { svc, store } = service();
    const base = svc.buildBlock({ ...input, retryId: 's1' }, issuer);
    const send = (block: unknown) => svc.applyForwarded({ op: 'create', orderId: base.orderId, block: block as never, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer' });
    for (const bad of [
      { ...base, assignee: { conversationKey: 'not a key' } },
      { ...base, issuer: { conversationKey: 'telegram:0', verified: true } },
      { ...base, kind: 'urgent' },
      { ...base, dueAt: 'tomorrow' },
      { ...base, createdAt: new Date(NOW + 60 * 60_000).toISOString() },
      { ...base, doneCheck: 'trust me' },
      { ...base, history: [] },
      { ...base, history: [{ ...base.history[0], kind: 'teleport' }] },
    ]) {
      const out = await send(bad);
      expect(out.kind).toBe('refused');
    }
    expect(store.findLocal(base.orderId)).toBeNull();
  });

  it('stores only known fields from a forwarded block and keeps createdAt at or before now (SEC-203)', async () => {
    const { svc, store } = service();
    const base = svc.buildBlock({ ...input, retryId: 's2' }, issuer);
    const out = await svc.applyForwarded({
      op: 'create', orderId: base.orderId, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer',
      block: { ...base, createdAt: new Date(NOW + 2 * 60_000).toISOString(), injected: 'x', expectedResult: 'done\u0007 now' } as never,
    });
    expect(out.kind).toBe('applied');
    const stored = store.findLocal(base.orderId)!.block as unknown as Record<string, unknown>;
    expect(stored.injected).toBeUndefined();
    expect(stored.expectedResult).toBe('done now');
    expect(Date.parse(stored.createdAt as string)).toBeLessThanOrEqual(NOW);
  });

  it('accepts a forwarded order whose requestId is free text, as buildBlock allows', async () => {
    const { svc, store } = service();
    const b = svc.buildBlock({ ...input, retryId: 's4', requestId: 'weekly report #3 / Dec' }, issuer);
    const out = await svc.applyForwarded({ op: 'create', orderId: b.orderId, block: b, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer' });
    expect(out.kind).toBe('applied');
    expect(store.findLocal(b.orderId)!.block.requestId).toBe('weekly report #3 / Dec');
  });

  it('a forwarded create carries only its create event, and an unproven sender cannot vouch for it', async () => {
    const { svc, store } = service();
    const b = svc.buildBlock({ ...input, retryId: 's5' }, issuer);
    const withdraw = { eventId: 'ev_forged', originMachineId: 'm_peer', kind: 'withdraw', at: new Date(NOW).toISOString(), actor: { conversationKey: 'telegram:1', verified: true }, reason: 'x' };
    const forged = await svc.applyForwarded({ op: 'create', orderId: b.orderId, block: { ...b, history: [...b.history, withdraw] } as never, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer' });
    expect(forged.kind).toBe('refused');
    const unproven = await svc.applyForwarded({ op: 'create', orderId: b.orderId, block: b, hop: 1, origin: 'm_peer', verifiedSender: 'm_other' });
    expect(unproven.kind).toBe('applied');
    expect(store.findLocal(b.orderId)!.block.history[0].actor.verified).toBe(false);
  });

  it('the events op takes only order actions, never create, adopt or expire events', async () => {
    const { svc } = service();
    const { block } = await svc.create({ ...input, retryId: 's6' }, issuer);
    for (const kind of ['create', 'adopt', 'expire-unconfirmed']) {
      const out = await svc.applyForwarded({ op: 'events', orderId: block.orderId, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer', events: [{ eventId: `ev_${kind}`, originMachineId: 'm_peer', kind, at: new Date(NOW).toISOString(), actor: { verified: true, server: 'order-pass' } }] } as never);
      expect(out.kind).toBe('refused');
    }
  });

  it('an adoption mark with a malformed origin is refused', async () => {
    const { svc } = service();
    const { block } = await svc.create({ ...input, retryId: 's7' }, issuer);
    const out = await svc.applyForwarded({ op: 'adopt-mark', orderId: block.orderId, hop: 1, origin: 'm holder; x' as never, adoptedBy: 'm_holder' });
    expect(out.kind).toBe('refused');
  });

  it('refuses forwarded events and patches outside the allowed shape (SEC-203)', async () => {
    const { svc, store } = service();
    const { block } = await svc.create({ ...input, retryId: 's3' }, issuer);
    const at = new Date(NOW + 60_000).toISOString();
    const ev = { eventId: 'ev_ok', originMachineId: 'm_peer', kind: 'reschedule' as const, at, actor: { conversationKey: 'telegram:1', verified: true }, to: new Date(NOW + 864e5).toISOString() };
    const write = (over: Record<string, unknown>) => svc.applyForwarded({ op: 'events', orderId: block.orderId, hop: 1, origin: 'm_peer', verifiedSender: 'm_peer', events: [ev], ...over } as never);
    expect((await write({ patch: { assignee: { conversationKey: 'telegram:9' } } })).kind).toBe('refused');
    expect((await write({ patch: { kind: 'urgent' } })).kind).toBe('refused');
    expect((await write({ events: [{ ...ev, at: new Date(NOW + 60 * 60_000).toISOString() }] })).kind).toBe('refused');
    expect((await write({ events: [{ ...ev, actor: { verified: 'yes' } }] })).kind).toBe('refused');
    expect(store.findLocal(block.orderId)!.block.history.some((h) => h.eventId === 'ev_ok')).toBe(false);
    expect((await write({ patch: { creationNotice: 'sent' } })).kind).toBe('applied');
    expect(store.findLocal(block.orderId)!.block.creationNotice).toBe('sent');
  });

  it('refuses a forwarded write that is not hop 1', async () => {
    const { svc } = service();
    const b = svc.buildBlock(input, issuer);
    const out = await svc.applyForwarded({ op: 'create', orderId: b.orderId, block: b, hop: 2 as 1, origin: 'm_peer' });
    expect(out.kind).toBe('refused');
  });

  it('an adoption mark turns the local copy into a marker left out of every list', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const out = await svc.applyForwarded({ op: 'adopt-mark', orderId: block.orderId, hop: 1, origin: 'm_holder', adoptedBy: 'm_holder' });
    expect(out.kind).toBe('applied');
    expect((await svc.list()).orders).toHaveLength(0);
    const row = tracker.getAll().find((c) => c.order?.orderId === block.orderId)!;
    expect(row.order!.adoptedBy).toBe('m_holder');
    expect(row.autoExpiryHold).toBeUndefined();
  });

  it('lists across machines, merging copies by id and naming unreadable peers', async () => {
    const { svc, store } = service();
    const { block } = await svc.create(input, issuer);
    const peerCopy = { ...block, history: [...block.history, { eventId: 'ev_peer', originMachineId: 'm_peer', kind: 'deliver' as const, at: new Date(NOW + 1000).toISOString(), actor: { verified: false }, evidence: 'done' }] };
    const { svc: svc2 } = service({ readPeers: async () => ({ copies: [{ block: peerCopy, machineId: 'm_peer', local: false }], unreadable: ['m_dark'] }) });
    void store;
    const out = await svc2.list();
    expect(out.orders).toHaveLength(1);
    expect(replayOrder(out.orders[0].block).state).toBe('delivered');
    expect(out.unreadable).toEqual(['m_dark']);
  });
});

describe('digest for a conversation', () => {
  it('shows what the conversation owes and its overdue orders', async () => {
    let now = NOW;
    const { svc } = service({ now: () => now });
    const { block } = await svc.create(input, issuer);
    now = NOW + 5 * 60 * 60_000;
    const mine = await svc.digestFor('telegram:1');
    expect(mine.text).toContain(block.orderId);
    const owed = await svc.digestFor('telegram:2');
    expect(owed.owed).toEqual([{ orderId: block.orderId, dueAt: due, state: 'overdue' }]);
    expect(owed.text).toBeNull();
  });
});

describe('the list another machine reads', () => {
  it('in pages gives every order once, also when one is added between two pages', async () => {
    const { svc } = service();
    for (let i = 0; i < 5; i++) await svc.create({ ...input, retryId: `p${i}` }, issuer);
    const before = svc.localForPeers().map((b) => b.orderId).sort();
    const got: string[] = [];
    let page = svc.pageForPeers('', undefined, 2);
    expect(page.orders).toHaveLength(2);
    await svc.create({ ...input, retryId: 'late' }, issuer);
    for (;;) {
      got.push(...page.orders.map((b) => b.orderId));
      if (!page.more) break;
      page = svc.pageForPeers(got[got.length - 1], undefined, 2);
    }
    expect(new Set(got).size).toBe(got.length);
    expect(got).toEqual(expect.arrayContaining(before));
  });
});

describe('elapsed time since the worker started', () => {
  const worker = { session: 'orchard', conversationKey: input.assignee, verified: true };
  function setup() {
    let now = NOW;
    let model = 'sample-one';
    const triggerPass = vi.fn();
    const { svc, store } = service({ now: () => now, triggerPass,
      observe: () => ({ framework: 'sample', model, runType: 'interactive' }) });
    return { svc, store, triggerPass, advance: () => { now += 60_000; }, change: () => { model = 'sample-two'; } };
  }
  const requestStart = (svc: OrderService, id: string, estimateMinutes?: number) =>
    svc.act(id, 'confirm', { start: true, estimateMinutes }, worker);
  const begin = async (svc: OrderService, id: string, estimateMinutes?: number) => {
    const result = requestStart(svc, id, estimateMinutes);
    await expect(result).resolves.toMatchObject({ block: { orderId: id } });
    return result;
  };
  const done = (svc: OrderService, id: string) => svc.act(id, 'deliver', { evidence: 'planted' }, worker);

  function ledger(series: number[][], origin = NOW) {
    const dbPath = path.join(tmpDir, 'server-data', 'usage-ledger.db');
    const usage = new UsageLedger({ dbPath, machineId: 'm_self', agentId: 'garden', agentHomes: [tmpDir] });
    try {
      series.forEach((_, i) => usage.recordBinding({ sessionId: 'plot' + i, framework: i ? 'codex-cli' : 'claude-code',
        sessionKind: 'interactive', cwd: tmpDir, topicId: '2', jobSlug: null, runId: null, accountId: null, validFrom: origin }));
    } finally { usage.close(); }
    const db = new Database(dbPath);
    try {
      const insert = db.prepare(`INSERT INTO usage_events
        (observation_id, grain, ts, source, framework, machine_id, session_id, session_kind, topic_id, status)
        VALUES (?, 'request', ?, ?, ?, 'm_self', ?, 'interactive', ?, 'counted')`);
      series.forEach((points, i) => points.forEach((m, k) => insert.run(i + '-' + k, origin + m * 60_000,
        i ? 'codex-rollout' : 'claude-transcript', i ? 'codex-cli' : 'claude-code', 'plot' + i, i ? null : '2')));
    } finally { db.close(); }
    return dbPath;
  }

  async function pass(minutes: number, origin = NOW) {
    const now = () => origin + minutes * 60_000;
    const report = await new FollowThroughPass({
      now, stateDir: tmpDir, store: new OrderStore(tracker), ledger: new SentLedger(tmpDir, now),
      holdsLease: () => false, selfMachineId: () => 'm_self', digestHour: 9,
      readOrders: async () => { throw new Error('unexpected pool read'); },
      locateSession: async () => ({ state: 'none' }), send: async () => ({ ok: false }),
    }).run();
    expect(report).toMatchObject({ skipped: 'not-lease-holder', failures: 0 });
  }

  const closingOf = async (svc: OrderService, id: string) => (await svc.read(id))!.view.closingEvent!;

  it('freezes two stretches around a long quiet build and keeps three clocks through replay', async () => {
    const file = ledger([[0, 5, 50, 52]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    advance();
    await begin(svc, block.orderId, 7);
    for (let i = 1; i < 52; i++) advance();
    await done(svc, block.orderId);
    await pass(54);
    const closing = await closingOf(svc, block.orderId);
    const timing = { calendarMinutes: 52, elapsedMinutes: 51, countedOnceMinutes: 7, observedMinutes: 7, coverage: 'observed', sharedWith: 0 };
    expect(closing).toMatchObject({ timing });
    expect(validatePeerEvent(closing, NOW + 52 * 60_000)).toMatchObject({ timing });
    const db = new Database(file);
    try { db.prepare('UPDATE usage_events SET topic_id = ?').run('9'); } finally { db.close(); }
    tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
    await pass(60);
    const reloaded = service().svc;
    for (let n = 0; n < 2; n++) expect((await reloaded.read(block.orderId))?.view.closingEvent).toMatchObject({ timing });
  });

  it('unites overlapping sessions and gives simultaneous deliveries one interval', async () => {
    ledger([[0, 1, 4], [2, 6]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    await begin(svc, block.orderId, 3);
    advance();
    const second = await svc.create({ ...input, retryId: 'second' }, issuer);
    for (let i = 1; i < 6; i++) advance();
    for (const id of [block.orderId, second.block.orderId]) {
      await done(svc, id);
    }
    await pass(8);
    for (const id of [block.orderId, second.block.orderId]) {
      expect(await closingOf(svc, id)).toMatchObject({ timing: { observedMinutes: id === block.orderId ? 6 : 5, sharedWith: 1 } });
    }
    expect((await svc.calibration()).groups[0]).toMatchObject({ observedMinutes: { count: 0 },
      sharedUpperBoundMinutes: { count: 2 }, observedGapShare: { count: 0 }, countedOnceMinutes: { count: 1 } });
  });

  it('counts a missing ledger sample without turning it into zero activity', async () => {
    ledger([[]]);
    const { svc } = setup();
    const { block } = await svc.create(input, issuer);
    await done(svc, block.orderId);
    await pass(2);
    expect(await closingOf(svc, block.orderId)).toMatchObject({ timing: { observedMinutes: 'unknown', coverage: 'no rows' } });
    expect((await svc.calibration()).groups[0]).toMatchObject({ unknownActivity: 1, observedGapShare: { count: 0 } });
  });

  it('rejects one event and a surviving suffix after pruning as evidence of a gap', async () => {
    ledger([[1, 2]]);
    const { svc, advance } = setup();
    const a = await svc.create(input, issuer);
    const b = await svc.create({ ...input, retryId: 'suffix' }, issuer);
    advance();
    await done(svc, a.block.orderId);
    await pass(3);
    expect(await closingOf(svc, a.block.orderId)).toMatchObject({ timing: { observedMinutes: 'unknown', coverage: 'too few events' } });
    advance();
    await done(svc, b.block.orderId);
    await pass(4);
    expect(await closingOf(svc, b.block.orderId)).toMatchObject({ timing: { observedMinutes: 'unknown', coverage: 'partial' } });
  });

  it('counts a late first request and a quiet end as gaps, and scores them without a recorded start', async () => {
    ledger([[0, 1, 40, 44]]);
    const { svc, advance } = setup();
    for (let i = 0; i < 10; i++) advance();
    const { block } = await svc.create(input, issuer);
    await svc.act(block.orderId, 'confirm', { estimateMinutes: 2 }, worker);
    for (let i = 10; i < 60; i++) advance();
    await done(svc, block.orderId);
    await pass(62);
    expect(await closingOf(svc, block.orderId)).toMatchObject({ timing: {
      calendarMinutes: 50, elapsedMinutes: 'unknown', observedMinutes: 4, coverage: 'observed', sharedWith: 0 } });
    expect((await svc.calibration()).groups[0]).toMatchObject({ noStart: 1, countedOnceToEstimate: { early: { count: 1 } } });
  });

  it('does not borrow local rows for an order delivered on another machine', async () => {
    ledger([[0, 1]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    advance();
    const out = await svc.applyForwarded({ op: 'events', orderId: block.orderId, hop: 1, origin: 'peer', verifiedSender: 'peer',
      events: [{ eventId: 'other', kind: 'deliver', actor: worker, at: new Date(NOW + 60_000).toISOString(),
        evidence: 'picked', originMachineId: 'peer' }] });
    expect(out.kind).toBe('applied');
    await pass(3);
    expect(await closingOf(svc, block.orderId)).not.toHaveProperty('timing');
    expect((await svc.calibration()).groups[0]).toMatchObject({ countedUnknownReasons: { 'not recorded': 1 } });
  });

  it('separates legacy estimates and scores individual observations against work estimates', async () => {
    ledger([Array.from({ length: 10 }, (_, i) => [i * 20, i * 20 + 2, i * 20 + 10, i * 20 + 12]).flat()]);
    const { svc, advance } = setup();
    for (let i = 0; i < 10; i++) {
      const { block } = await svc.create({ ...input, retryId: 'bed' + i }, issuer);
      await begin(svc, block.orderId, 2);
      for (let n = 0; n < 12; n++) advance();
      await done(svc, block.orderId);
      for (let n = 0; n < 8; n++) advance();
    }
    await pass(200);
    expect(svc.historyLine(input.assignee, 'routine', worker.session)).toContain('10 estimates made within five observed minutes, median allocated activity / estimate 2.00');
    expect((await svc.calibration()).groups[0]).toMatchObject({ calendarMinutes: { median: 12 }, observedMinutes: { median: 4 },
      observedGapShare: { median: 1 - 4 / 12 }, estimateAtStart: { medianRatio: 6 },
      countedOnceToEstimate: { early: { median: 2 }, unspecified: { count: 0 } } });
    const first = tracker.getAll().find(c => c.order)!;
    await tracker.mutate(first.id, c => ({ ...c, order: { ...c.order!, history: c.order!.history.map(e => ({ ...e, estimateKind: undefined })) } }));
    expect((await svc.calibration()).groups[0]).toMatchObject({ countedOnceToEstimate: { early: { count: 9 }, unspecified: { count: 1 } } });
  });

  it('measures a promise from creation even when blocker tracking is disabled', async () => {
    const promise = tracker.record({ type: 'one-time-action', topicId: 2, userRequest: 'Count seedlings', agentResponse: 'Counting seedlings',
      verificationMethod: 'manual' });
    const origin = Date.parse(promise.createdAt);
    ledger([[0, 3]], origin);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(origin + 3 * 60_000);
      tracker.deliver(promise.id);
      await pass(5, origin);
      expect(tracker.getAll().find(c => c.id === promise.id)).toMatchObject({ timing: {
        calendarMinutes: 3, elapsedMinutes: 'unknown', observedMinutes: 3, countedOnceMinutes: 3 } });
      expect(await service().svc.calibration()).toMatchObject({ localPromises: { delivered: 1, observedMinutes: { count: 1 } } });
    } finally { vi.useRealTimers(); }
  });

  it('waits for ingestion and measures a short delivery without the lease only once', async () => {
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    advance();
    await done(svc, block.orderId);
    await pass(2);
    expect(await closingOf(svc, block.orderId)).not.toHaveProperty('timing');
    ledger([[0, 0.5, 1]]);
    await pass(5);
    const first = await closingOf(svc, block.orderId);
    expect(first).toMatchObject({ timing: { countedOnceMinutes: 1 } });
    await pass(10);
    expect(await closingOf(svc, block.orderId)).toEqual(first);
  });

  it('counts disjoint activity for two open orders even across a stretch at delivery', async () => {
    ledger([[0, 3, 5, 7]]);
    const { svc, advance } = setup();
    const a = await svc.create(input, issuer);
    const b = await svc.create({ ...input, retryId: 'other' }, issuer);
    for (let i = 0; i < 4; i++) advance();
    await done(svc, a.block.orderId);
    for (let i = 0; i < 3; i++) advance();
    await done(svc, b.block.orderId);
    await pass(10);
    expect(await closingOf(svc, a.block.orderId)).toMatchObject({ timing: { countedOnceMinutes: 3, sharedWith: 1 } });
    expect(await closingOf(svc, b.block.orderId)).toMatchObject({ timing: { countedOnceMinutes: 3, observedMinutes: 7 } });
  });

  it('keeps only the last interval of a long order around five shorter deliveries', async () => {
    ledger([Array.from({ length: 13 }, (_, i) => i)]);
    const { svc, advance } = setup();
    const long = await svc.create(input, issuer);
    for (let i = 0; i < 5; i++) {
      const short = await svc.create({ ...input, retryId: 'pot' + i }, issuer);
      advance();
      advance();
      await done(svc, short.block.orderId);
    }
    await pass(12);
    advance();
    advance();
    await done(svc, long.block.orderId);
    await pass(15);
    expect(await closingOf(svc, long.block.orderId)).toMatchObject({ timing: {
      calendarMinutes: 12, observedMinutes: 12, sharedWith: 5, countedOnceMinutes: 2 } });
  });

  it('excludes activity before the assignment reached the session', async () => {
    ledger([[0, 1, 4, 21, 23]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer, { unconfirmed: true });
    for (let i = 0; i < 20; i++) advance();
    await svc.confirmLetter(block.orderId, { messageId: 'tray', told: true, received: true, shown: true, session: worker.session }, issuer);
    for (let i = 0; i < 4; i++) advance();
    await done(svc, block.orderId);
    await pass(26);
    expect(await closingOf(svc, block.orderId)).toMatchObject({ timing: { calendarMinutes: 24, countedOnceMinutes: 2 } });
  });

  it('keeps ten near-delivery estimates without starts out of the early history', async () => {
    ledger([Array.from({ length: 101 }, (_, i) => i)]);
    const { svc, advance } = setup();
    for (let i = 0; i < 10; i++) {
      const { block } = await svc.create({ ...input, retryId: 'seed' + i }, issuer);
      for (let j = 0; j < 9; j++) advance();
      await svc.act(block.orderId, 'confirm', { estimateMinutes: 5 }, worker);
      advance();
      await done(svc, block.orderId);
    }
    await pass(102);
    expect((await svc.calibration()).groups[0]).toMatchObject({ noStart: 10,
      countedOnceToEstimate: { early: { count: 0 }, late: { count: 10, median: 2 } } });
    expect(svc.historyLine(input.assignee, 'routine', worker.session)).toContain('0 estimates made within five observed minutes, too few to say');
  });

  it('says in the history line how many compared estimates may overlap other work', async () => {
    ledger([Array.from({ length: 41 }, (_, i) => i)]);
    const { svc, advance } = setup();
    for (let i = 0; i < 10; i++) {
      const one = await svc.create({ ...input, retryId: 'pot' + i }, issuer);
      const two = await svc.create({ ...input, retryId: 'tray' + i }, issuer);
      await begin(svc, one.block.orderId, 2);
      await begin(svc, two.block.orderId, 2);
      for (let n = 0; n < 3; n++) advance();
      await done(svc, one.block.orderId);
      advance();
      await done(svc, two.block.orderId);
    }
    await pass(42);
    expect(svc.historyLine(input.assignee, 'routine', worker.session)).toContain(
      '20 estimates made within five observed minutes, 20 may overlap other work, median allocated activity / estimate 1.00');
  });

  it('includes exactly five active minutes and counts missing evidence apart', async () => {
    ledger([[0, 4, 6]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    for (let i = 0; i < 5; i++) advance();
    await svc.act(block.orderId, 'confirm', { estimateMinutes: 3 }, worker);
    advance();
    await done(svc, block.orderId);
    advance();
    const next = await svc.create({ ...input, retryId: 'empty' }, issuer);
    await svc.act(next.block.orderId, 'confirm', { estimateMinutes: 3 }, worker);
    advance();
    await done(svc, next.block.orderId);
    await pass(10);
    expect((await svc.calibration()).groups[0]).toMatchObject({
      countedOnceToEstimate: { early: { count: 1 }, late: { count: 0 }, missingActivity: { unknown: 1 } } });
  });

  it('uses a promise as the previous delivery and leaves expired measurements absent', async () => {
    ledger([[0, 2, 4, 6]]);
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(NOW);
      const p = tracker.record({ type: 'one-time-action', topicId: 2, userRequest: 'Sort bulbs',
        agentResponse: 'Sorting bulbs', verificationMethod: 'manual' });
      vi.setSystemTime(NOW + 4 * 60_000);
      tracker.deliver(p.id);
      for (let i = 0; i < 6; i++) advance();
      await done(svc, block.orderId);
      await pass(1446);
      expect(tracker.getAll().find(c => c.id === p.id)).not.toHaveProperty('timing');
      expect(await closingOf(svc, block.orderId)).toMatchObject({ timing: { countedOnceMinutes: 2 } });
    } finally { vi.useRealTimers(); }
  });

  it('accepts safe estimates beyond a year and rejects unsafe integers', async () => {
    const { svc } = setup();
    const { block } = await svc.create(input, issuer);
    await expect(requestStart(svc, block.orderId, Number.MAX_SAFE_INTEGER + 1)).rejects.toMatchObject({ status: 400 });
    expect((await begin(svc, block.orderId, 525601)).block.history.at(-1)?.estimateMinutes).toBe(525601);
  });

  it('checks both edges of the estimate interval across conflicting copies and preserves tied starts', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    advance();
    const first = (await begin(svc, id)).block;
    advance();
    const late = (await begin(svc, id, 4)).block.history.at(-1)!;
    advance();
    const delivery = (await done(svc, id)).block.history.at(-1)!;
    for (const minute of [0, 1, 2, 3, 4]) {
      const branch = { ...first, history: [...first.history, { ...late, at: new Date(NOW + minute * 60_000).toISOString() }] };
      const closed = { ...first, history: [...first.history, delivery] };
      const block = mergeOrderCopies([closed, branch]);
      vi.spyOn(svc, 'list').mockResolvedValue({ orders: [{ block, view: replayOrder(block) }], unreadable: [] });
      expect((await svc.calibration()).groups[0].estimateAfterStart.count).toBe(minute >= 1 && minute <= 3 ? 1 : 0);
    }
    const block = { ...first, history: [...first.history, { ...delivery, at: first.history.at(-1)!.at }] };
    vi.spyOn(svc, 'list').mockResolvedValue({ orders: [{ block, view: replayOrder(block) }], unreadable: [] });
    expect((await svc.calibration()).groups[0]).toMatchObject({ measured: 1, noStart: 0 });
  });

  it('excludes changed and unknown estimate labels even when the delivery matches the start', async () => {
    for (const model of ['sample-two', 'unknown']) {
      const { svc, advance } = setup();
      const { block: { orderId: id } } = await svc.create({ ...input, retryId: model }, issuer);
      await begin(svc, id);
      advance();
      const middle = service({ now: () => NOW + 60_000, observe: () => ({ model, framework: 'sample', runType: 'interactive' }) });
      await begin(middle.svc, id, 4);
      advance();
      await done(svc, id);
      const { block, view } = (await svc.read(id))!;
      vi.spyOn(svc, 'list').mockResolvedValue({ orders: [{ block, view }], unreadable: [] });
      expect((await svc.calibration()).groups[0]).toMatchObject({ model: 'sample-one',
        modelChanged: model === 'unknown' ? 0 : 1, unknownRun: model === 'unknown' ? 1 : 0, estimateAfterStart: { count: 0 } });
    }
  });

  it('scopes a reused start id to the assignment after a transfer back', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    const start = (estimateMinutes: number) => svc.act(id, 'confirm', { start: true, eventId: 'garden', estimateMinutes }, worker);
    await expect(start(2)).resolves.toMatchObject({ block: { orderId: id } });
    for (const assignee of ['telegram:3', input.assignee]) {
      advance();
      await svc.act(id, 'reassign', { assignee, reason: 'rotation' }, issuer);
    }
    advance();
    await start(7);
    await start(9);
    const events = (await svc.read(id))!.block.history.filter(e => e.worker);
    expect(events.map(e => e.estimateMinutes)).toEqual([2, 7]);
    expect(events[0].eventId).not.toBe(events[1].eventId);
  });

  it('counts stripped markers apart from absent starts and separates missing from different closers', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    await begin(svc, id, 2);
    advance();
    const { block } = await done(svc, id);
    const stripped = { ...block, history: block.history.map(e => e.worker ? { ...e, worker: undefined, assignment: undefined, estimateMinutes: undefined } : e) };
    const missing = { ...block, history: block.history.map(e => e.kind === 'deliver' ? { ...e, actor: { verified: false } } : e) };
    const different = { ...block, history: block.history.map(e => e.kind === 'deliver' ? { ...e, actor: issuer } : e) };
    for (const copy of [stripped, missing, different]) {
      vi.spyOn(svc, 'list').mockResolvedValue({ orders: [{ block: copy, view: replayOrder(copy) }], unreadable: [] });
      expect((await svc.calibration()).groups[0]).toMatchObject({ noStart: 0, startUnreadable: Number(copy === stripped),
        unknownDuration: Number(copy === stripped), otherCloser: Number(copy === different), closerUnknown: Number(copy === missing),
        elapsed: { count: 0 }, estimateAtStart: { count: 0 } });
    }
  });

  it('excludes stripped starts of former workers and markers after delivery while preserving ambiguous ties', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    const first = (await begin(svc, id)).block.history.at(-1)!;
    const marker = { ...first, worker: undefined, assignment: undefined };
    advance();
    const next = { ...worker, conversationKey: 'telegram:3', session: 'field' };
    const transfer = await svc.act(id, 'reassign', { assignee: next.conversationKey, reason: 'rotation' }, issuer);
    advance();
    const closed = await svc.act(id, 'deliver', { evidence: 'harvest' }, next);
    const history = closed.block.history.filter(e => e.eventId !== first.eventId);
    const ambiguous = { ...marker, actor: { verified: false } };
    const transferAt = transfer.block.history.at(-1)!.at;
    const end = closed.view.closingEvent!.at;
    const variants = [
      [marker, 0], [{ ...marker, at: transferAt }, 0], [ambiguous, 0],
      [{ ...ambiguous, at: transferAt, assignment: id }, 0],
      [{ ...ambiguous, at: new Date(Date.parse(end) + 1).toISOString() }, 0],
      [{ ...ambiguous, at: transferAt }, 1], [{ ...ambiguous, at: end }, 1],
    ] as const;
    for (const [event, unreadable] of variants) {
      const block = mergeOrderCopies([{ ...closed.block, history }, { ...closed.block, history: [event] }]);
      vi.spyOn(svc, 'list').mockResolvedValue({ orders: [{ block, view: replayOrder(block) }], unreadable: [] });
      expect((await svc.calibration()).groups[0]).toMatchObject({ startUnreadable: unreadable, noStart: 1 - unreadable });
    }
  });

  it('labels one comparable case apart from ten other orders and caches the calendar medians', async () => {
    const { svc, store, advance } = setup();
    for (let i = 0; i < 11; i++) {
      const { block } = await svc.create({ ...input, retryId: 'tray-' + i, kind: i ? 'routine' : 'emergency' }, issuer);
      await begin(svc, block.orderId, 2);
      advance();
      await done(svc, block.orderId);
    }
    const read = vi.spyOn(store, 'listLocal');
    expect(typeof svc.historyLine).toBe('function');
    const rare = svc.historyLine(input.assignee, 'emergency', worker.session);
    expect(rare).toContain('emergency, interactive, sample-one, sample');
    expect(rare).toContain('1 case so far, too few to say, 0 estimates made within five observed minutes, too few to say. All orders here, 11 cases');
    const line = svc.historyLine(input.assignee, 'routine', worker.session);
    expect(line).toContain('10 cases, median 1.0 min given to delivered');
    expect(line).toContain('before the original due date');
    expect(line).not.toContain('calendar/estimate');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('shows the long cases beside the median and keeps the history when a machine cannot be read', async () => {
    const { svc, advance } = setup();
    for (let i = 0; i < 12; i++) {
      const { block } = await svc.create({ ...input, retryId: 'bed-' + i }, issuer);
      await begin(svc, block.orderId, 2);
      for (let n = 0; n < (i < 9 ? 1 : 40 + i); n++) advance();
      await done(svc, block.orderId);
    }
    expect(typeof svc.cacheHistory).toBe('function');
    svc.cacheHistory(() => undefined);
    const line = svc.historyLine(input.assignee, 'routine', worker.session);
    expect(line).toContain('12 cases, median 1.0 min given to delivered, one in four 49.0 min or more, one in ten 50.0 min or more');
    for (let n = 0; n < 4; n++) advance();
    svc.cacheHistory(() => undefined);
    expect(svc.historyLine(input.assignee, 'routine', worker.session)).toBe(line);
  });

  it('retains one receipt across reload and counts a peer delivery without inventing a start', async () => {
    const { svc } = setup();
    const { block } = await svc.create(input, issuer, { unconfirmed: true });
    const sent = { messageId: 'tray', told: true, received: true, shown: true, session: worker.session };
    await svc.confirmLetter(block.orderId, sent, issuer);
    tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
    const { svc: holder } = service();
    await holder.confirmLetter(block.orderId, sent, issuer);
    const local = (await holder.read(block.orderId))!.block;
    expect(local.history.filter(e => String(e.kind) === 'handed-in')).toHaveLength(1);
    const peer = service({ store: new OrderStore(new CommitmentTracker({ stateDir: path.join(tmpDir, 'peer'),
      liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_peer' })), selfMachineId: () => 'm_peer',
      readPeers: async () => ({ copies: [{ machineId: 'm_self', local: false, block: (await holder.read(block.orderId))!.block }], unreadable: [] }),
      forward: (_machine, payload) => holder.applyForwarded({ ...payload, verifiedSender: 'm_peer' }) }).svc;
    await peer.act(block.orderId, 'reschedule', { newTime: due, reason: 'weather', estimateMinutes: 6 }, worker);
    await peer.act(block.orderId, 'deliver', { evidence: 'sprouted', estimateMinutes: 9 }, worker);
    expect((await holder.calibration()).groups[0]).toMatchObject({ handedIn: 1, measured: 0, noStart: 1,
      informed: 1, beforeDelivery: 1, laterEstimates: 1, atDelivery: 1, calendarAgainstFirst: { count: 1 } });
  });

  it('names the session header and real order id in the optional start instruction', () => {
    const line = closeOrderLine('ord_orchard').split('Close it')[0];
    expect(line).toContain('/orders/ord_orchard/confirm');
    expect(line).toContain('X-Instar-Session-Id: $INSTAR_SESSION_ID');
    expect(line).toContain('estimateMinutes');
  });

  it('records elapsed time without inferring a missing estimate from the deadline', async () => {
    const { svc, advance, triggerPass } = setup();
    const { block } = await svc.create(input, issuer);
    advance();
    triggerPass.mockClear();
    const first = await begin(svc, block.orderId);
    expect(first.block.history.at(-1)).toMatchObject({ worker: 'start', at: new Date(NOW + 60_000).toISOString() });
    expect(first.block).toMatchObject({ expectedResult: block.expectedResult, dueAt: due, creationNotice: block.creationNotice });
    expect(triggerPass).not.toHaveBeenCalled();
    advance();
    await done(svc, block.orderId);
    expect((await svc.calibration()).groups[0]).toMatchObject({ measured: 1, noEstimate: 1, estimateAtStart: { count: 0 } });
  });

  it('keeps the first late estimate apart and never restarts the clock', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    await begin(svc, id);
    advance();
    await begin(svc, id, 3);
    advance();
    const again = await begin(svc, id, 7);
    expect(again.block.history.filter(e => e.worker && e.worker !== 'estimate').map(e => e.estimateMinutes)).toEqual([undefined, 3]);
    expect(again.block.history.at(-1)).toMatchObject({ worker: 'estimate', estimateMinutes: 7 });
    await done(svc, id);
    expect((await svc.calibration()).groups[0]).toMatchObject({ estimateAfterStart: { count: 1, status: 'too few' }, estimateAtStart: { count: 0 } });
  });

  it('records both models when a closing letter delivers after a model change', async () => {
    const { svc, advance, change } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    await begin(svc, id, 4);
    change();
    advance();
    await svc.closeByLetter(id, { messageId: 'fruit', phase: 'delivered', receiverKey: issuer.conversationKey }, worker);
    const view = await svc.calibration();
    expect(view.groups[0]).toMatchObject({ model: 'sample-one', modelChanged: 1, estimateAtStart: { count: 0 } });
    expect((await svc.read(id))!.view.closingEvent?.run?.model).toBe('sample-two');
  });

  it('keeps the originating stamps through a real forwarded delivery', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    const localStart = (await svc.create({ ...input, retryId: 'pear' }, issuer)).block.orderId;
    const remote = service({ store: new OrderStore(new CommitmentTracker({ stateDir: path.join(tmpDir, 'peer'), liveConfig: new LiveConfig(path.join(tmpDir, 'peer')), originMachineId: 'peer' })),
      now: () => NOW + 60_000, selfMachineId: () => 'peer', leaseHolder: () => 'm_self',
      observe: () => ({ framework: 'sample', model: 'remote', runType: 'job' }),
      readPeers: async () => ({ copies: [id, localStart].map(key => ({ block: svc.localForPeers().find(b => b.orderId === key)!, machineId: 'm_self', local: false })), unreadable: [] }),
      forward: (_, payload) => svc.applyForwarded({ ...payload, verifiedSender: 'peer' }),
    }).svc;
    await begin(svc, localStart, 3);
    const started = await begin(remote, id, 2);
    expect(started.block.history.at(-1)).toMatchObject({ worker: 'start', run: { model: 'remote' } });
    advance();
    const out = await done(remote, id);
    expect(out.view.closingEvent).toMatchObject({ originMachineId: 'peer', run: { model: 'remote', runType: 'job' } });
    await done(remote, localStart);
    expect((await svc.calibration()).groups).toEqual(expect.arrayContaining([
      expect.objectContaining({ measured: 1, estimateAtStart: expect.objectContaining({ count: 1 }), model: 'remote' }),
      expect.objectContaining({ measured: 1, modelChanged: 1, model: 'sample-one' }),
    ]));
  });

  it('leaves withdrawals out and counts a delivery with no start once', async () => {
    const { svc } = setup();
    const { block } = await svc.create(input, issuer);
    await begin(svc, block.orderId, 2);
    await svc.act(block.orderId, 'withdraw', { reason: 'rain' }, issuer);
    await done(svc, (await svc.create({ ...input, retryId: 'next' }, issuer)).block.orderId);
    expect(await svc.calibration()).toMatchObject({ delivered: 1, groups: [{ noStart: 1, measured: 0, model: 'sample-one' }] });
  });

  it('starts afresh after a transfer back but preserves unchanged assignments and deadline moves', async () => {
    const { svc, advance } = setup();
    const { block: { orderId: id } } = await svc.create(input, issuer);
    await begin(svc, id, 4);
    const move = (assignee: string) => svc.act(id, 'reassign', { assignee, reason: 'rotation' }, issuer);
    advance();
    await move(input.assignee);
    await svc.act(id, 'reschedule', { newTime: due, reason: 'weather' }, issuer);
    expect((await begin(svc, id, 2)).block.history.filter(e => e.worker === 'start')).toHaveLength(1);
    advance();
    await move('telegram:3');
    await expect(requestStart(svc, id)).rejects.toMatchObject({ status: 409 });
    advance();
    await move(input.assignee);
    advance();
    await done(svc, id);
    expect((await svc.calibration()).groups[0]).toMatchObject({ noStart: 1, estimateAtStart: { count: 0 } });
  });

  it('withholds the median through nine samples and compares ten against the original estimates', async () => {
    const { svc, advance } = setup();
    for (let i = 0; i < 10; i++) {
      const { block: { orderId: id } } = await svc.create({ ...input, retryId: 'plot-' + i }, issuer);
      await begin(svc, id, 2);
      advance();
      await begin(svc, id, 8);
      await done(svc, id);
      if (i === 8) expect((await svc.calibration()).groups[0].estimateAtStart).toEqual({ count: 9, status: 'too few' });
    }
    expect((await svc.calibration()).groups[0].estimateAtStart).toMatchObject({ count: 10, medianRatio: 0.5, medianElapsedMinutes: 1 });
  });

  it('keeps worker confirms out of proposal replay and the choice of terms when merging', async () => {
    const { svc, advance } = setup();
    const { block } = await svc.create(input, issuer, { unconfirmed: true, localOnly: true });
    await expect(requestStart(svc, block.orderId)).rejects.toMatchObject({ status: 409 });
    advance();
    const issued = await svc.act(block.orderId, 'confirm', { expectedResult: 'seedlings', kind: 'emergency' }, issuer);
    expect(issued.block.history.at(-1)?.run?.model).toBe('sample-one');
    advance();
    const started = await begin(svc, block.orderId, 10);
    const stale = { ...block, history: [...block.history, started.block.history.at(-1)!] };
    expect(replayOrder(stale).unconfirmed).toBe(true);
    expect(mergeOrderCopies([stale, issued.block])).toMatchObject({ expectedResult: 'seedlings', kind: 'emergency' });
  });

  it('drops invalid peer labels and leaves a missing stamp unknown', async () => {
    const { svc } = service();
    const { block } = await svc.create(input, issuer);
    const started = (await begin(svc, block.orderId, 1)).block.history.at(-1)!;
    const received = validatePeerEvent({ ...started, run: { model: 'invalid label', runType: 'secret' },
      estimateMinutes: -4 }, NOW);
    expect(received?.run).toEqual({ framework: 'unknown', model: 'unknown', runType: 'unknown' });
    expect(received?.estimateMinutes).toBeUndefined();
    expect(validatePeerEvent({ ...started, assignment: '' }, NOW)).toBeNull();
    const legacy = validatePeerEvent({ eventId: started.eventId, originMachineId: started.originMachineId,
      at: started.at, actor: started.actor, kind: 'confirm' }, NOW);
    expect(legacy?.worker).toBeUndefined();
    await done(svc, block.orderId);
    expect((await svc.calibration()).groups[0]).toMatchObject({ unknownRun: 1, measured: 1, estimateAtStart: { count: 0 } });
  });
});
