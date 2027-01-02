// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier 1 — the order pass (docs/specs/orders-come-back.md, "One pass, unified"):
 * only the lease holder acts; each notice and each list goes once; a stopped
 * assignee is started once a day; refusals are listed, never retried in a loop;
 * copies left on other machines are adopted.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildTopicStartPath } from '../../src/orders/orderBridge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { OrderStore } from '../../src/orders/OrderStore.js';
import { OrderService } from '../../src/orders/OrderService.js';
import { SentLedger, SENT_MAX_ATTEMPTS, SENT_MAX_REFUSALS } from '../../src/orders/SentLedger.js';
import { FollowThroughPass, type FollowThroughDeps, type SessionLocation, type PoolOrderCopy } from '../../src/orders/FollowThroughPass.js';
import { FollowThroughTicker } from '../../src/orders/FollowThroughTicker.js';
import { replayOrder, deriveOrderId } from '../../src/orders/orderModel.js';

const H = 60 * 60_000;
const T0 = Date.parse('2026-12-05T06:00:00Z'); // before the digest hour in UTC
let tmpDir: string;
let tracker: CommitmentTracker;
let now: number;
let sends: Array<{ to: { session: string; machineId: string }; subject: string; body: string }>;
let starts: Array<{ key: string; brief: string }>;
let live: Map<string, SessionLocation>;
let peers: PoolOrderCopy[];
let unreadable: string[];
let holds: boolean;
let startAnswer: { started: boolean; reason: string };
let sendOk: boolean;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orders-pass-'));
  tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
  now = T0;
  sends = []; starts = []; live = new Map(); peers = []; unreadable = []; holds = true;
  startAnswer = { started: true, reason: 'started its session' };
  sendOk = true;
});
afterEach(() => { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/orders-pass.test.ts' }); });

function rig(over: Partial<FollowThroughDeps> = {}) {
  const store = new OrderStore(tracker);
  const svc = new OrderService({ store, selfMachineId: () => 'm_self', leaseHolder: () => 'm_self', conversationKnown: () => true, now: () => now });
  const ledger = new SentLedger(tmpDir, () => now);
  const deps: FollowThroughDeps = {
    now: () => now,
    holdsLease: () => holds,
    selfMachineId: () => 'm_self',
    store,
    ledger,
    stateDir: tmpDir,
    readOrders: async () => ({
      copies: [...store.listLocal().map((l) => ({ block: l.block, machineId: 'm_self', local: true })), ...peers],
      unreadable,
    }),
    locateSession: async (key) => live.get(key) ?? { state: 'none' },
    send: async (to, msg) => { if (!sendOk) return { ok: false, reason: 'down' }; sends.push({ to, ...msg }); return { ok: true }; },
    startConversation: async (key, brief) => { starts.push({ key, brief }); return startAnswer; },
    digestHour: 8,
    timeZone: 'UTC',
    ...over,
  };
  return { svc, store, ledger, pass: new FollowThroughPass(deps) };
}

const order = (over: Record<string, unknown> = {}) => ({
  assignee: 'telegram:2', softDeadlineAt: new Date(T0 + 4 * H).toISOString(), expectedResult: 'filed', kind: 'routine', retryId: 'r1', ...over,
});
const issuer = { session: 'cos', conversationKey: 'telegram:1', verified: true };

describe('FollowThroughPass', () => {
  it('does nothing on a machine that does not hold the lease', async () => {
    holds = false;
    const { svc, pass } = rig();
    await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    const r = await pass.run();
    expect(r.skipped).toBe('not-lease-holder');
    expect(sends).toHaveLength(0);
  });

  it('sends the creation notice once, to the machine running the assignee, and marks the outbox', async () => {
    const { svc, pass, store } = rig();
    const { block } = await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'm_peer' });
    await pass.run();
    await pass.run();
    expect(sends).toHaveLength(1);
    expect(sends[0].to).toEqual({ session: 'a2', machineId: 'm_peer' });
    expect(sends[0].body).toContain(block.orderId);
    expect(store.findLocal(block.orderId)!.block.creationNotice).toBe('sent');
  });

  it('holds the creation notice while the assignee is not running (the session-start fetch covers it)', async () => {
    const { svc, pass, store } = rig();
    const { block } = await svc.create(order(), issuer);
    await pass.run();
    expect(sends).toHaveLength(0);
    expect(store.findLocal(block.orderId)!.block.creationNotice).toBe('pending');
  });

  it('sends due-soon once and overdue once to a running assignee', async () => {
    const { svc, pass } = rig();
    await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    await pass.run(); // created
    now = T0 + 4 * H - 10 * 60_000;
    await pass.run(); await pass.run();
    now = T0 + 4 * H + 60_000;
    await pass.run(); await pass.run();
    expect(sends.map((s) => s.subject)).toEqual([
      expect.stringContaining('new'), expect.stringContaining('due-soon'), expect.stringContaining('overdue'),
    ]);
    expect(starts).toHaveLength(0);
  });

  it('starts a stopped assignee once per day for an overdue order, with the order as brief', async () => {
    const { svc, pass } = rig();
    const { block } = await svc.create(order(), issuer);
    await svc.create(order({ retryId: 'r2' }), issuer);
    now = T0 + 5 * H;
    await pass.run(); await pass.run();
    expect(starts).toHaveLength(1);
    expect(starts[0].key).toBe('telegram:2');
    expect(starts[0].brief).toContain('started because an order it owes is past its date');
    expect(pass.pickupNoteMap().get(block.orderId)).toContain('started');
    now = T0 + 29 * H; // next UTC day
    await pass.run();
    expect(starts).toHaveLength(2);
  });

  it('an overdue app order reaches the shared silent starter once', async () => {
    const assignee = 'app:abcdabcd-abcd-4abc-8abc-abcdabcdabcd';
    const startConversation = buildTopicStartPath({
      sessionForTopic: () => null, isAlive: () => false, claim: () => 'error',
      spawn: async () => {}, respawn: async () => {},
      pickupTarget: key => ({
        session: () => null, stopped: since => Date.parse(since) !== T0,
        standDown: () => null, bindingMatches: () => true, claim: () => 'already-owned',
        spawn: async brief => { starts.push({ key: key.ref, brief }); return true; },
      }),
    });
    const { svc, pass } = rig({ startConversation });
    await svc.create(order({ assignee }), issuer);
    now = T0 + 5 * H;
    await pass.run();
    await pass.run();
    expect(starts).toEqual([{ key: assignee, brief: expect.stringContaining('Internal notice') }]);
    expect(starts[0].brief).toContain('started because an order it owes is past its date');
  });

  it('a refused start is listed with its reason and not retried that day', async () => {
    startAnswer = { started: false, reason: 'no start path for this conversation kind' };
    const { svc, pass } = rig();
    const { block } = await svc.create(order({ assignee: 'app:abcdefgh1' }), issuer);
    now = T0 + 5 * H;
    await pass.run(); await pass.run();
    expect(starts).toHaveLength(1);
    expect(pass.pickupNoteMap().get(block.orderId)).toContain('no start path');
  });

  it('starts nothing while a start is blocked (quota, pause) or the session list cannot be read', async () => {
    const { svc, pass } = rig({ startBlocked: () => 'quota: weekly at 96%' });
    const { block } = await svc.create(order(), issuer);
    now = T0 + 5 * H;
    await pass.run();
    expect(starts).toHaveLength(0);
    expect(pass.pickupNoteMap().get(block.orderId)).toContain('quota');
    const r2 = rig({ locateSession: async () => ({ state: 'unknown', reason: 'm_x could not be read' }) });
    await r2.pass.run();
    expect(starts).toHaveLength(0);
  });

  it('sends one morning list per issuer per day after the hour, and none when nothing needs the issuer', async () => {
    const { svc, pass } = rig();
    await svc.create(order({ softDeadlineAt: new Date(T0 + H).toISOString() }), issuer);
    live.set('telegram:1', { state: 'live', session: 'cos', machineId: 'local' });
    now = T0 + 2 * H + 30 * 60_000; // 08:30 UTC, overdue
    await pass.run(); await pass.run();
    const lists = sends.filter((s) => s.subject.includes('daily list'));
    expect(lists).toHaveLength(1);
    expect(lists[0].to.session).toBe('cos');
    const other = rig();
    sends = [];
    live.set('telegram:9', { state: 'live', session: 'x9', machineId: 'local' });
    await other.svc.create(order({ retryId: 'zz', assignee: 'telegram:3' }), { session: 'x9', conversationKey: 'telegram:9', verified: true });
    now = T0 + 2 * H + 31 * 60_000;
    // telegram:9's order is not overdue: no list for it
    await other.pass.run();
    expect(sends.filter((s) => s.subject.includes('daily list') && s.to.session === 'x9')).toHaveLength(0);
  });

  it('stamps a Chief of Staff copy only once the copy is actually delivered', async () => {
    const { svc, pass, ledger } = rig({ chiefOfStaffKey: () => 'telegram:50' });
    const { block } = await svc.create(order(), issuer);
    now = T0 + 8 * 24 * H + 3 * H; // 09:00 UTC, eight days overdue
    // The Chief of Staff is not running: nothing is copied and nothing is stamped.
    await pass.run();
    expect(sends.filter((s) => s.subject.includes('long overdue'))).toHaveLength(0);
    expect(ledger.shouldSend(`cos7:${block.orderId}`)).toBe(true);
    // Running but the send fails: still not stamped.
    live.set('telegram:50', { state: 'live', session: 'cos-x', machineId: 'local' });
    sendOk = false;
    now += 24 * H;
    await pass.run();
    expect(ledger.shouldSend(`cos7:${block.orderId}`)).toBe(true);
    // Delivered: stamped, and never copied again.
    sendOk = true;
    now += 24 * H;
    await pass.run();
    const copies = sends.filter((s) => s.subject.includes('long overdue'));
    expect(copies).toHaveLength(1);
    expect(copies[0].body).toContain(block.orderId);
    expect(ledger.shouldSend(`cos7:${block.orderId}`)).toBe(false);
    now += 24 * H;
    await pass.run();
    expect(sends.filter((s) => s.subject.includes('long overdue') && s.body.includes('copied once'))).toHaveLength(1);
  });

  it('looks each conversation up once per pass, and skips issuers with nothing to list', async () => {
    const lookups: string[] = [];
    const { svc, pass } = rig({ locateSession: async (key) => { lookups.push(key); return live.get(key) ?? { state: 'none' }; } });
    await svc.create(order({ retryId: 'a' }), issuer);
    await svc.create(order({ retryId: 'b' }), issuer);
    const done = await svc.create(order({ retryId: 'c' }), { session: 'old', conversationKey: 'telegram:7', verified: true });
    await svc.act(done.block.orderId, 'deliver', { evidence: 'filed it' }, { session: 'a2', conversationKey: 'telegram:2', verified: true });
    live.set('telegram:1', { state: 'live', session: 'cos', machineId: 'local' });
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    now = T0 + 3 * 24 * H + 3 * H; // the delivered order closed more than a day ago
    lookups.length = 0;
    await pass.run();
    expect(lookups.filter((k) => k === 'telegram:2')).toHaveLength(1);
    expect(lookups.filter((k) => k === 'telegram:1')).toHaveLength(1);
    expect(lookups).not.toContain('telegram:7');
    // A conversation started during the pass is looked up again, not served the cached "none".
    lookups.length = 0;
    live.delete('telegram:2');
    now += 24 * H;
    const started: string[] = [];
    const r2 = rig({
      locateSession: async (key) => { lookups.push(key); return live.get(key) ?? { state: 'none' }; },
      startConversation: async (key) => { started.push(key); live.set(key, { state: 'live', session: 'a2', machineId: 'local' }); return { started: true, reason: 'started its session' }; },
    });
    await r2.svc.create(order({ retryId: 'd', softDeadlineAt: new Date(now - H).toISOString() }), { session: 'a2', conversationKey: 'telegram:2', verified: true });
    await r2.pass.run();
    expect(started).toEqual(['telegram:2']);
    expect(lookups.filter((k) => k === 'telegram:2').length).toBeGreaterThanOrEqual(2);
    // A new pass looks again (a session may have started or stopped in between).
    lookups.length = 0;
    await pass.run();
    expect(lookups.filter((k) => k === 'telegram:2')).toHaveLength(1);
  });

  const selfNamed = { session: 's', conversationKey: 'telegram:1', verified: false };
  const morningLists = () => sends.filter((s) => s.subject.includes('daily list'));
  const oldRow = { unconfirmed: true, localOnly: true };

  it('sends the morning list to an issuer that only named itself: one a day, orders given on purpose only', async () => {
    const { svc, pass } = rig();
    const early = new Date(T0 + H).toISOString();
    const given = await svc.create(order({ softDeadlineAt: early }), selfNamed);
    const read = await svc.create(order({ softDeadlineAt: early, retryId: 'old' }), selfNamed, oldRow);
    now = T0 + 3 * H; // 09:00, past the hour; the issuer is not running yet
    await pass.run();
    expect(morningLists()).toEqual([]);
    live.set('telegram:1', { state: 'live', session: 's', machineId: 'local' });
    now = T0 + 6 * H; // it runs later the same day: the list comes then
    await pass.run(); await pass.run();
    expect(morningLists()).toHaveLength(1);
    expect(morningLists()[0].to.session).toBe('s');
    expect(morningLists()[0].body).toContain(given.block.orderId);
    expect(morningLists()[0].body).not.toContain(read.block.orderId);
  });

  it('sends no list for rows an older version read out of letters: open, closed by another, or ended', async () => {
    const { svc, pass } = rig();
    await svc.create(order({ retryId: 'old-1' }), selfNamed, oldRow);
    const other = await svc.create(order({ retryId: 'old-2' }), selfNamed, oldRow);
    await svc.act(other.block.orderId, 'withdraw', { reason: 'made up' }, { session: 'z', conversationKey: 'telegram:9', verified: false });
    live.set('telegram:1', { state: 'live', session: 's', machineId: 'local' });
    now = T0 + 6 * H;
    await pass.run();
    now = T0 + 7 * 24 * H + 3 * H;
    await pass.run();
    expect(sends).toEqual([]);
  });

  it('copies no such row to the Chief of Staff, however old it is', async () => {
    const { svc, pass } = rig({ chiefOfStaffKey: () => 'telegram:50' });
    live.set('telegram:50', { state: 'live', session: 'cos-x', machineId: 'local' });
    await svc.create(order({ retryId: 'old-1' }), selfNamed, oldRow);
    const given = await svc.create(order(), selfNamed);
    now = T0 + 8 * 24 * H + 3 * H;
    await pass.run();
    const copies = sends.filter((s) => s.to.session === 'cos-x');
    expect(copies).toHaveLength(1);
    expect(copies[0].body.match(/ord_[0-9a-f]{20}/g)!.every((id) => id === given.block.orderId)).toBe(true);
  });

  it('expires an unconfirmed order after seven days', async () => {
    const { svc, pass, store } = rig();
    const { block } = await svc.create(order({ expectedResult: '' }), issuer, { unconfirmed: true, localOnly: true });
    now = T0 + 7 * 24 * H + 3 * H;
    await pass.run();
    expect(replayOrder(store.findLocal(block.orderId)!.block).state).toBe('expired-unconfirmed');
    expect(starts).toHaveLength(0);
  });

  it('adopts an order held only on another machine and marks the peer copy', async () => {
    const marks: string[] = [];
    const { svc, pass, store } = rig({ markAdoptedOnPeer: async (m, id) => { marks.push(`${m}:${id}`); return true; } });
    const remote = svc.buildBlock(order({ retryId: 'remote1' }), issuer);
    peers = [{ block: remote, machineId: 'm_old', local: false }];
    const r = await pass.run();
    expect(r.adopted).toBe(1);
    expect(store.findLocal(remote.orderId)).not.toBeNull();
    expect(marks).toEqual([`m_old:${remote.orderId}`]);
  });

  it('a copy closed on another machine closes the order here, so nothing starts', async () => {
    const { svc, pass } = rig({ markAdoptedOnPeer: async () => false });
    const { block } = await svc.create(order(), issuer);
    const delivered = { ...block, history: [...block.history, { eventId: 'ev_d', originMachineId: 'm_old', kind: 'deliver' as const, at: new Date(T0 + 4.5 * H).toISOString(), actor: { verified: false }, evidence: 'x' }] };
    peers = [{ block: delivered, machineId: 'm_old', local: false }];
    now = T0 + 5 * H;
    await pass.run();
    // merged copy is closed: nothing started
    expect(starts).toHaveLength(0);
    expect(deriveOrderId('telegram:1', 'r1')).toBe(block.orderId);
  });

  it('does not repeat a notice the previous lease holder already sent', async () => {
    let peerRows: Array<{ key: string; state: 'sent'; attempts: number; at: string }> = [];
    const { svc, pass } = rig({ readPeerLedgers: async () => peerRows });
    const { block } = await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    peerRows = [{ key: `n:${block.orderId}:created`, state: 'sent', attempts: 1, at: new Date(T0).toISOString() }];
    await pass.run();
    expect(sends).toHaveLength(0);
  });

  it('passes when the order was given, so an operator stop after it refuses the start', async () => {
    const seen: Array<string | undefined> = [];
    const { svc, pass } = rig({ startConversation: async (_k, _b, o) => { seen.push(o?.since); return startAnswer; } });
    const { block } = await svc.create(order(), issuer);
    now = T0 + 5 * H;
    await pass.run();
    expect(seen).toEqual([block.createdAt]);
  });

  it('gives up a key after three sends that may have been delivered', async () => {
    sendOk = false;
    const { svc, pass, ledger } = rig();
    const { block } = await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    for (let i = 0; i < SENT_MAX_ATTEMPTS + 2; i++) await pass.run();
    expect(ledger.get(`n:${block.orderId}:created`)?.state).toBe('gave-up');
  });

  it('a refused overdue notice waits and tries again instead of giving up after three passes', async () => {
    let refuse = true;
    const { svc, pass, ledger } = rig({
      send: async (to, msg) => { if (refuse) return { ok: false, reason: 'not delivered', refused: true }; sends.push({ to, ...msg }); return { ok: true }; },
    });
    const { block } = await svc.create(order(), issuer);
    live.set('telegram:2', { state: 'live', session: 'a2', machineId: 'local' });
    now = T0 + 5 * H; // overdue
    const key = `n:${block.orderId}:${new Date(T0 + 4 * H).toISOString()}:overdue`;
    for (let i = 0; i < 6; i++) { await pass.run(); now += 5 * 60_000; }
    const row = ledger.get(key)!;
    expect(row.state).toBe('pending');
    expect(row.attempts).toBe(0);
    expect(row.failures).toBeGreaterThanOrEqual(2);
    // Held while waiting: a pass inside the wait does not send.
    expect(ledger.shouldSend(key)).toBe(false);
    refuse = false;
    now += 7 * H; // past the longest wait
    await pass.run();
    expect(sends.some((m) => m.subject.includes('overdue'))).toBe(true);
    expect(ledger.get(key)?.state).toBe('sent');
  });
});

describe('SentLedger', () => {
  it('gives a key up after SENT_MAX_REFUSALS refused sends, the brake for a router that never accepts', () => {
    let t = T0;
    const l = new SentLedger(tmpDir, () => t);
    let sends = 0;
    // One pass every 5 minutes, every send refused, until the key leaves 'pending'.
    for (let i = 0; i < 5000 && (l.get('n:o:created')?.state ?? 'pending') === 'pending'; i++) {
      if (l.shouldSend('n:o:created') && l.beginAttempt('n:o:created')) { sends++; l.recordFailure('n:o:created'); }
      t += 5 * 60_000;
    }
    expect(sends).toBe(SENT_MAX_REFUSALS);
    expect(l.get('n:o:created')).toMatchObject({ state: 'gave-up', failures: SENT_MAX_REFUSALS });
    expect(l.shouldSend('n:o:created')).toBe(false);
  });

  it('a refused send gives its attempt back and waits 5 minutes, then 10, at most 6 hours', () => {
    let t = T0;
    const l = new SentLedger(tmpDir, () => t);
    expect(l.beginAttempt('n:o:overdue')).toBe(true);
    l.recordFailure('n:o:overdue');
    expect(l.get('n:o:overdue')).toMatchObject({ state: 'pending', attempts: 0, failures: 1 });
    expect(l.shouldSend('n:o:overdue')).toBe(false);
    t += 5 * 60_000;
    expect(l.shouldSend('n:o:overdue')).toBe(true);
    l.beginAttempt('n:o:overdue'); l.recordFailure('n:o:overdue');
    expect(Date.parse(l.get('n:o:overdue')!.holdUntil!) - t).toBe(10 * 60_000);
    for (let i = 0; i < 10; i++) { l.beginAttempt('n:o:overdue'); l.recordFailure('n:o:overdue'); }
    expect(l.get('n:o:overdue')!.failures).toBe(12);
    expect(Date.parse(l.get('n:o:overdue')!.holdUntil!) - t).toBe(6 * H);
    // The wait survives a reload; a later success clears it.
    const again = new SentLedger(tmpDir, () => t);
    expect(again.shouldSend('n:o:overdue')).toBe(false);
    t += 6 * H;
    expect(again.beginAttempt('n:o:overdue')).toBe(true);
    again.markSent('n:o:overdue');
    expect(again.get('n:o:overdue')).toEqual({ key: 'n:o:overdue', state: 'sent', attempts: 1, at: new Date(t).toISOString() });
  });

  it('absorb checks every row and writes the rows it takes to disk', () => {
    const t = T0;
    const l = new SentLedger(tmpDir, () => t);
    l.beginAttempt('d:telegram:1:2026-12-05');
    const at = new Date(t).toISOString();
    const taken = l.absorb([
      { key: 'n:ord_a:created', state: 'sent', attempts: 1, at },                 // good
      { key: 'd:telegram:1:2026-12-05', state: 'pending', attempts: 3, at },      // more attempts than mine: taken
      { key: 'something-else', state: 'sent', attempts: 1, at },                  // not a key this ledger writes
      { key: 'n:ord_b:created', state: 'done', attempts: 1, at },                 // unknown state
      { key: 'n:ord_c:created', state: 'sent', attempts: 99, at },                // attempts past the cap
      { key: 'n:ord_d:created', state: 'sent', attempts: 1.5, at },               // not a whole number
      { key: 'n:ord_e:created', state: 'sent', attempts: 1, at: 'yesterday' },    // unreadable time
      { key: 'n:ord_f:created', state: 'sent', attempts: 1, at: new Date(t + 3 * 24 * H).toISOString() }, // future
      { key: 'n:ord_g:created', state: 'sent', attempts: 1, at: new Date(t - 40 * 24 * H).toISOString() }, // too old
      { key: 'n:ord_h:created', state: 'sent', attempts: 1, at, failures: -1 },   // bad failure count
      { key: 'n:ord_i:created', state: 'constructor', attempts: 0, at },         // an object prototype name, not a state
      null, 'text', 7,
    ]);
    expect(taken).toBe(2);
    expect(l.absorb('not a list')).toBe(0);
    const reloaded = new SentLedger(tmpDir, () => t);
    expect(reloaded.get('n:ord_a:created')?.state).toBe('sent');
    expect(reloaded.get('d:telegram:1:2026-12-05')?.attempts).toBe(3);
    for (const k of ['something-else', 'n:ord_b:created', 'n:ord_c:created', 'n:ord_d:created', 'n:ord_e:created', 'n:ord_f:created', 'n:ord_g:created', 'n:ord_h:created', 'n:ord_i:created']) {
      expect(reloaded.get(k)).toBeNull();
    }
  });

  it('absorb never weakens a row and does not copy a peer wait', () => {
    const t = T0;
    const l = new SentLedger(tmpDir, () => t);
    l.beginAttempt('n:o1:created'); l.markSent('n:o1:created');
    const at = new Date(t).toISOString();
    expect(l.absorb([
      { key: 'n:o1:created', state: 'pending', attempts: 3, at },
      { key: 'n:o2:created', state: 'pending', attempts: 1, at, failures: 2, holdUntil: new Date(t + H).toISOString() },
    ])).toBe(1);
    expect(l.get('n:o1:created')?.state).toBe('sent');
    expect(l.get('n:o2:created')?.holdUntil).toBeUndefined();
    expect(l.shouldSend('n:o2:created')).toBe(true);
  });

  it('survives a reload and drops rows older than 30 days', () => {
    let t = T0;
    const a = new SentLedger(tmpDir, () => t);
    a.beginAttempt('k1'); a.markSent('k1');
    a.beginAttempt('k2');
    const b = new SentLedger(tmpDir, () => t);
    expect(b.get('k1')?.state).toBe('sent');
    expect(b.shouldSend('k2')).toBe(true);
    t = T0 + 31 * 24 * H;
    const c = new SentLedger(tmpDir, () => t);
    expect(c.get('k1')).toBeNull();
  });
});

describe('FollowThroughTicker', () => {
  it('shares one in-flight pass between the timer and the route, and skips when off', async () => {
    let enabled = true;
    const { svc, pass } = rig();
    await svc.create(order(), issuer);
    const ticker = new FollowThroughTicker({ pass, intervalMs: 300_000, skipReason: () => (enabled ? null : 'feature-off') });
    const [a, b] = [ticker.pass(), ticker.pass()];
    expect(a).toBe(b);
    await a;
    enabled = false;
    expect(await ticker.tick()).toBeNull();
    expect(ticker.status().lastSkip).toBe('feature-off');
  });
});

it('asks for a check after another card only when a report was made for that card', async () => {
  const card = { owned: true, card: 'open', project: 'active', due: '2026-12-05' } as const;
  const readHandover = async () => card;
  const { store } = rig();
  const svc = new OrderService({ store, selfMachineId: () => 'm_self', leaseHolder: () => 'm_self',
    conversationKnown: () => true, now: () => now, readHandover });
  const { block } = await svc.create(order({ kind: 'handover', softDeadlineAt: new Date(T0 + 72 * H).toISOString() }), issuer);
  const id = block.orderId;
  const receiver = { session: 'builder', conversationKey: 'telegram:2', verified: true };
  live.set(issuer.conversationKey, { state: 'live', session: 'reviewer', machineId: 'local' });
  const run = () => rig({ readHandover }).pass.run();
  const view = () => new OrderStore(tracker).findLocal(id)?.view;

  // A report made before the first card is linked stays.
  await svc.act(id, 'deliver', { evidence: 'The hinge is fixed.' }, receiver);
  const first = (await svc.act(id, 'take', { workCard: 'm_self:wc_0123456789abcdef' }, receiver)).view.taken!;
  expect(view()?.ready?.evidence).toBe('The hinge is fixed.');
  await run();
  expect(sends).toHaveLength(1);
  await svc.act(id, 'take', { workCard: 'm_self:wc_0123456789abcdef' }, receiver);
  expect(view()?.ready?.evidence).toBe('The hinge is fixed.');
  // Naming the same card again is no new reason to write, also after a restart.
  const before = tracker;
  tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
  await run();
  tracker = before;
  await run();
  expect(sends).toHaveLength(1);

  await svc.act(id, 'take', { workCard: 'm_self:wc_fedcba9876543210' }, receiver);
  expect(view()?.ready).toBeUndefined();
  const sent = sends.length;
  await run();
  expect(sends).toHaveLength(sent);

  const late = { eventId: 'late-report', originMachineId: 'm_self', kind: 'ready' as const, at: new Date(now + 60_000).toISOString(),
    actor: receiver, evidence: 'The hinge is fixed.', assignment: first.eventId };
  await expect(new OrderStore(tracker).appendEvents(id, [late])).rejects.toMatchObject({ code: 'handover-card-changed' });
  const held = new OrderStore(tracker).findLocal(id)!.block;
  expect(replayOrder({ ...held, history: [...held.history, late] }).ready).toBeUndefined();

  await svc.act(id, 'deliver', { evidence: 'The latch is fixed.' }, receiver);
  expect(view()?.ready?.evidence).toBe('The latch is fixed.');
  await run();
  await run();
  expect(sends).toHaveLength(sent + 1);
});

it('says after a day that nobody took a handover, and tells the Chief of Staff when its giver is gone', async () => {
  const readHandover = async () => ({ owned: false, card: 'unlinked', project: 'active', due: null }) as const;
  const { svc } = rig();
  const { block } = await svc.create(order({ kind: 'handover', softDeadlineAt: new Date(T0 + 480 * H).toISOString() }), issuer);
  const review = { session: 'reviewer', conversationKey: issuer.conversationKey, verified: true };
  live.set(issuer.conversationKey, { state: 'live', session: 'reviewer', machineId: 'local' });
  live.set('telegram:9', { state: 'live', session: 'chief', machineId: 'local' });
  const run = () => rig({ readHandover, chiefOfStaffKey: () => 'telegram:9' }).pass.run();
  const told = () => sends.filter(s => s.subject.startsWith('Handover ')).map(s => [s.to.session, s.subject.split(': ')[1]]);
  now += 23 * H;
  await run();
  expect(told()).toEqual([]);
  now += 2 * H;
  await run();
  await run();
  expect(told()).toEqual([['reviewer', 'nobody has taken it yet']]);
  expect(sends.find(s => s.subject.startsWith('Handover '))?.body).toContain('/reassign');

  await svc.act(block.orderId, 'reassign', { assignee: 'telegram:3', reason: 'the potter has the kiln' }, review);
  now += 23 * H;
  await run();
  expect(told()).toHaveLength(1);
  now += 2 * H;
  live.set(issuer.conversationKey, { state: 'unknown', reason: 'the list could not be read' });
  await run();
  expect(told()).toHaveLength(1);
  live.delete(issuer.conversationKey);
  await run();
  await run();
  expect(told()).toEqual([['reviewer', 'nobody has taken it yet'], ['chief', 'nobody has taken it yet']]);
  expect(sends.at(-1)?.body).toContain('telegram:1');
  // The server refuses a move to another project without a reason.
  expect(sends.map(s => s.body).find(b => b.includes('/reassign'))).toMatch(/\/reassign with \{[^}]*"reason"/);
});

it('returns each handover reason once across restarts and waits through an unreadable board', async () => {
  const card = { owned: true, card: 'open', project: 'active', due: '2026-12-05' } as const;
  let current: Awaited<ReturnType<NonNullable<FollowThroughDeps['readHandover']>>> = card;
  const readHandover = async () => current;
  const { store } = rig();
  const svc = new OrderService({ store, selfMachineId: () => 'm_self', leaseHolder: () => 'm_self',
    conversationKnown: () => true, now: () => now, readHandover });
  const { block } = await svc.create(order({ kind: 'handover', softDeadlineAt: new Date(T0 + 72 * H).toISOString() }), issuer);
  const receiver = { session: 'builder', conversationKey: 'telegram:2', verified: true };
  await svc.act(block.orderId, 'take', { workCard: 'm_self:wc_0123456789abcdef' }, receiver);
  live.set(issuer.conversationKey, { state: 'live', session: 'reviewer', machineId: 'local' });
  const run = () => rig({ readHandover }).pass.run();
  await run();
  expect(sends).toEqual([]);
  current = null;
  now += 24 * H;
  await run();
  expect(sends).toEqual([]);
  current = { ...card, card: 'withdrawn' };
  await run();
  tracker = new CommitmentTracker({ stateDir: tmpDir, liveConfig: new LiveConfig(tmpDir), originMachineId: 'm_self' });
  expect(new OrderStore(tracker).findLocal(block.orderId)?.view.taken?.evidence).toBe('m_self:wc_0123456789abcdef');
  await run();
  expect(sends).toHaveLength(2);
  expect(sends.filter(s => s.subject.includes('withdrawn'))).toHaveLength(1);
  expect(sends.filter(s => s.subject.includes('due date'))).toHaveLength(1);
  current = { ...card, project: 'paused' };
  await run();
  current = { ...card, project: 'closed' };
  await run();
  current = { ...card, card: 'done' };
  await run();
  await run();
  expect(sends).toHaveLength(5);
  // A new date is a new reason to come back, also while the card cannot be read.
  await rig().svc.act(block.orderId, 'reschedule', { newTime: new Date(now + 24 * H).toISOString(), reason: 'the kiln arrives later' },
    { session: 'reviewer', conversationKey: issuer.conversationKey, verified: true });
  current = null;
  await run();
  expect(sends).toHaveLength(5);
  now += 48 * H;
  await run();
  await run();
  expect(sends).toHaveLength(6);
  expect(sends[5].subject).toContain('due date');
  // One letter can be forgotten: the morning list keeps naming it until the giver acts.
  now += 2 * H;
  await run();
  expect(sends).toHaveLength(7);
  expect(sends[6]).toMatchObject({ subject: 'Orders you gave: daily list', body: expect.stringContaining(block.orderId) });
  expect(sends.every(s => s.to.session === 'reviewer')).toBe(true);
  expect(new OrderStore(tracker).findLocal(block.orderId)?.view.state).toBe('open');
});

it('notes only the receiver as told, and keeps a report with an estimate on its card', async () => {
  const readHandover = async () => ({ owned: true, card: 'open', project: 'active', due: '2026-12-09' }) as const;
  const { store } = rig();
  const svc = new OrderService({ store, selfMachineId: () => 'm_self', leaseHolder: () => 'm_self',
    conversationKnown: () => true, now: () => now, readHandover });
  const { block } = await svc.create(order({ kind: 'handover', softDeadlineAt: new Date(T0 + 72 * H).toISOString() }), issuer);
  const history = () => new OrderStore(tracker).findLocal(block.orderId)!.block.history;
  const run = () => rig({ readHandover, historyLine: () => 'Three boats took an hour.',
    send: async (to, msg) => { sends.push({ to, ...msg }); return { ok: true, received: true }; } }).pass.run();

  live.set(issuer.conversationKey, { state: 'live', session: 'reviewer', machineId: 'local' });
  now += 25 * H;
  await run();
  expect(sends.map(s => s.to.session)).toEqual(['reviewer']);
  expect(history().some(e => e.kind === 'handed-in')).toBe(false);

  live.set('telegram:2', { state: 'live', session: 'builder', machineId: 'local' });
  await run();
  expect(sends.at(-1)?.to.session).toBe('builder');
  expect(sends.at(-1)?.body).not.toContain('Three boats');
  expect(history().filter(e => e.kind === 'handed-in').map(e => !!e.recordShown)).toEqual([false]);

  const receiver = { session: 'builder', conversationKey: 'telegram:2', verified: true };
  await svc.act(block.orderId, 'take', { workCard: 'm_self:wc_0123456789abcdef' }, receiver);
  await svc.act(block.orderId, 'deliver', { evidence: 'The hinge is fixed.', estimateMinutes: 20 }, receiver);
  expect(new OrderStore(tracker).findLocal(block.orderId)?.view.ready?.evidence).toBe('The hinge is fixed.');
});
