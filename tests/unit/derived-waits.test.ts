import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { MomentumWaitCheckService } from '../../src/core/MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { OrderService } from '../../src/orders/OrderService.js';
import { OrderStore } from '../../src/orders/OrderStore.js';
import { replayOrder, type OrderBlock } from '../../src/orders/orderModel.js';

const GIVER = 'telegram:81', RECEIVER = 'telegram:82', MIN = 60_000, HOUR = 60 * MIN;
const receiver = { session: 'pear', conversationKey: RECEIVER, verified: false };
const giver = { session: 'plum', conversationKey: GIVER, verified: false };
const nobody = { verified: false };

const line = (id: string) => `The order ${id} ("the pears are picked") is delivered.`;

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'derived-waits-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/derived-waits.test.ts' }); });

/** One agent: the order store, the replicated rows and the letters outlive every restart; a machine has its own files. */
function agent() {
  let now = Date.parse('2026-09-14T08:00:00Z'), epoch = 1, made = 0;
  const tracker = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir), originMachineId: 'a' });
  const orders = new OrderService({ store: new OrderStore(tracker), selfMachineId: () => 'a', leaseHolder: () => 'a', conversationKnown: () => true, now: () => now });
  const rows: MomentumUnionEntry[] = [], letters: Array<{ to: string; id: string; text: string }> = [];
  const pulls: Record<string, { state: string; at?: number } | undefined> = {}, reads: string[] = [];
  const state = { paused: false, awake: true, saves: true, bulk: null as null | OrderBlock[], away: false };
  const start = (machine = 'a', maxSourcesPerPass = 50) => {
    const service = new MomentumWaitCheckService({
      enabled: () => true, holdsLease: () => true, leaseEpoch: () => epoch, now: () => now, isOwnerPaused: () => state.paused,
      readUnion: () => ({ complete: true, entries: [...rows] }), waitRepo: 'example/orchard', maxSourcesPerPass,
      deterministicReaders: { pr: async (id) => {
        reads.push(id);
        const p = pulls[id];
        return p ? { ok: true, state: p.state, fingerprint: p.state, terminal: p.state !== 'open', ...(p.at ? { eventAt: p.at, closedAt: new Date(p.at).toISOString() } : {}) } : { ok: false, reason: 'offline' };
      } },
      readTelegramThread: () => null, smallModel: null, spend: null,
    });
    service.connectSessionWaits({
      order: (id) => orders.read(id), commitment: (id) => tracker.get(id), looksDir: path.join(dir, machine),
      orders: async () => state.away ? { orders: [], unreadable: ['b'] } : state.bulk ? { orders: state.bulk.map((block) => ({ block, view: replayOrder(block) })), unreadable: [] } : orders.list(),
      openCommitments: () => tracker.getActive().filter((c) => !c.order),
      emit: (_, __, build) => {
        const data = build({ physical: now, logical: rows.length, node: machine }, machine);
        if (!data || !state.saves) return false;
        rows.push({ data, origin: machine });
        return true;
      },
      tell: async (to, id, text) => {
        if (!state.awake) return false;
        // The router sends one letter for one number, however often it is asked.
        if (!letters.some((l) => l.id === id)) letters.push({ to, id, text });
        return true;
      },
    });
    return service;
  };
  const text = (...file: string[]) => { const f = path.join(dir, 'a', ...file); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
  const give = async (extra: Record<string, unknown> = {}, opts = {}) => (await orders.create({
    assignee: RECEIVER, softDeadlineAt: new Date(now + 24 * HOUR).toISOString(), expectedResult: 'the pears are picked', kind: 'routine', retryId: `r${++made}`, ...extra,
  }, giver, opts)).block.orderId;
  return {
    start, give, orders, tracker, rows, letters, pulls, reads, state,
    now: () => now, wait: (ms: number) => { now += ms; }, lead: () => { epoch++; },
    promise: (text: string) => tracker.record({ userRequest: text, agentResponse: 'I follow it.', type: 'one-time-action', topicId: 81 }),
    log: () => text('logs', 'wait-looks.jsonl').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    open: () => JSON.parse(text('state', 'machine-local', 'wait-looks.json') || '{"open":{}}').open as Record<string, number[]>,
  };
}
type Agent = ReturnType<typeof agent>;
/** The first pass only sets the start. */
async function begun(maxSources?: number): Promise<{ a: Agent; check: MomentumWaitCheckService }> {
  const a = agent();
  await a.give();
  const check = a.start('a', maxSources);
  await check.tick();
  a.wait(3 * MIN);
  return { a, check };
}

describe('waits nobody registered', () => {
  it('sees an order without registration and tells its delivery once, also after a restart and a change of lead', async () => {
    const { a, check } = await begun();
    const id = await a.give();
    await check.tick();
    expect(Object.keys(a.open())).toHaveLength(2);
    a.wait(3 * MIN);
    await a.orders.act(id, 'deliver', { evidence: 'picked' }, receiver);
    await check.tick();
    await a.start().tick();
    a.lead();
    a.wait(5 * HOUR);
    await a.start('b').tick();
    expect(a.letters).toEqual([expect.objectContaining({ to: GIVER, text: line(id) })]);
  });

  it('says nothing about a delivery by letter, an ending by the giver, a withdrawal or a proposal nobody confirmed', async () => {
    const { a, check } = await begun();
    const [byLetter, own, withdrawn] = [await a.give(), await a.give(), await a.give()];
    const proposal = await a.give({}, { unconfirmed: true, sourceMessageId: 'made-up' });
    await check.tick();
    await a.orders.closeByLetter(byLetter, { messageId: 'letter-1', phase: 'delivered', receiverKey: GIVER }, receiver);
    await a.orders.act(own, 'deliver', { evidence: 'seen myself' }, giver);
    await a.orders.act(withdrawn, 'withdraw', { reason: 'not needed' }, receiver);
    await a.orders.act(proposal, 'dismiss', { reason: 'never meant' }, receiver);
    a.wait(5 * HOUR);
    await check.tick();
    expect(a.letters).toEqual([]);
    expect(a.log().filter((l) => l.outcome).map((l) => `${l.kind} ${l.outcome} ${l.told}`).sort()).toEqual([
      'order delivered letter', 'order delivered no', 'order withdrawn no', 'unconfirmed dismissed no']);
  });

  it('finds an order that opened and closed between two passes, in a pause and during a change of lead', async () => {
    const { a, check } = await begun();
    const quick = await a.give();
    await a.orders.act(quick, 'deliver', { evidence: 'done' }, receiver);
    await check.tick();
    expect(a.letters.map((l) => l.text)).toEqual([line(quick)]);

    a.state.paused = true;
    const inPause = await a.give();
    await a.orders.act(inPause, 'deliver', { evidence: 'done' }, receiver);
    a.wait(2 * HOUR);
    await check.tick();
    expect(a.letters).toHaveLength(1);
    expect(a.log().at(-1)).toMatchObject({ paused: 2 });
    a.state.paused = false;
    await check.tick();
    expect(a.letters.at(-1)!.text).toContain(inPause);

    const between = await a.give();
    await a.orders.act(between, 'deliver', { evidence: 'done' }, receiver);
    a.lead();
    a.wait(2 * HOUR);
    await a.start('b').tick();
    expect(a.letters.at(-1)!.text).toBe(line(between));
  });

  it('never tells what ended before it began, and a later start of a new leader does not count', async () => {
    const a = agent();
    const old = await a.give();
    await a.orders.act(old, 'deliver', { evidence: 'long ago' }, receiver);
    a.wait(MIN);
    await a.start().tick();
    a.wait(MIN);
    const id = await a.give();
    await a.orders.act(id, 'deliver', { evidence: 'done' }, receiver);
    a.wait(MIN);
    // The new leader has not received the first row yet and writes its own, later one.
    const [first] = a.rows.splice(0);
    await a.start('b').tick();
    expect(a.letters).toEqual([]);
    a.rows.push(first);
    a.wait(MIN);
    await a.start('b').tick();
    expect(a.letters.map((l) => l.text)).toEqual([line(id)]);
  });

  it('sends one line for an order that is registered as well, whichever comes first', async () => {
    const { a, check } = await begun();
    const register = (id: string) => check.sessionWaits!.register(GIVER, { kind: 'order', id }, () => true);
    const first = await a.give();
    expect(await register(first)).toBe(true);
    await a.orders.act(first, 'deliver', { evidence: 'done' }, receiver);
    await check.tick();
    await check.tick();
    expect(a.letters.map((l) => l.text)).toEqual([`The result for order ${first} is delivered.`]);
    expect(a.log().filter((l) => l.outcome).map((l) => l.told)).toEqual(['registered']);

    const second = await a.give();
    await a.orders.act(second, 'deliver', { evidence: 'done' }, receiver);
    await check.tick();
    expect(await register(second)).toEqual({ already: 'delivered', written: false });
    await check.tick();
    expect(a.letters).toHaveLength(2);
  });

  it('collects: a named closer once in two hours, one without a name once in four, and all that waits goes along', async () => {
    const { a, check } = await begun();
    const deliver = async (who: typeof nobody) => { const id = await a.give(); await a.orders.act(id, 'deliver', { evidence: 'done' }, who); return id; };
    await deliver(receiver);
    await check.tick();
    expect(a.letters).toHaveLength(1);
    const unnamed = await deliver(nobody);
    a.wait(2 * HOUR + MIN);
    await check.tick();
    expect(a.letters).toHaveLength(1);
    const named = await deliver(receiver);
    await check.tick();
    expect(a.letters).toHaveLength(2);
    expect(a.letters[1].text.split('\n').sort()).toEqual([unnamed, named].map((id) => line(id)).sort());
    const next = await deliver(receiver);
    a.wait(119 * MIN);
    await check.tick();
    expect(a.letters).toHaveLength(2);
    a.wait(MIN);
    await check.tick();
    expect(a.letters[2].text).toContain(next);
    await deliver(nobody);
    a.wait(4 * HOUR);
    await check.tick();
    expect(a.letters).toHaveLength(4);
  });

  it('repeats an unaccepted letter unchanged after a restart and leaves out only what already came by letter', async () => {
    const { a, check } = await begun();
    const [one, byLetter, two] = [await a.give(), await a.give(), await a.give()];
    await a.orders.act(one, 'deliver', { evidence: 'done' }, receiver);
    await a.orders.closeByLetter(byLetter, { messageId: 'letter-2', phase: 'delivered', receiverKey: GIVER }, receiver);
    await a.orders.act(two, 'deliver', { evidence: 'done' }, nobody);
    a.state.awake = false;
    await check.tick();
    const later = await a.give();
    await a.orders.act(later, 'deliver', { evidence: 'done' }, receiver);
    a.state.awake = true;
    // Accepted, but the row that says so is lost.
    a.state.saves = false;
    await a.start().tick();
    a.state.saves = true;
    // The machine that holds the orders does not answer: no second letter with a poorer text.
    a.state.away = true;
    await a.start().tick();
    a.state.away = false;
    await a.start().tick();
    expect(a.letters).toHaveLength(1);
    expect(a.letters[0].text.split('\n').sort()).toEqual([one, two].map((id) => line(id)).sort());
    a.wait(2 * HOUR);
    await a.start().tick();
    expect(a.letters[1].text).toBe(line(later));
  });

  it('reports a pull request that an open commitment names and leaves the commitment open', async () => {
    const { a, check } = await begun();
    const c = a.promise('Tell me when PR 12 is in, not #13.');
    const past = a.promise('Look again at https://github.com/example/orchard/pull/14 and https://github.com/other/orchard/pull/15.');
    a.pulls['12'] = { state: 'open' };
    a.pulls['14'] = { state: 'merged', at: a.now() - 24 * HOUR };
    await check.tick();
    expect(a.reads.sort()).toEqual(['12', '14']);
    expect(a.letters).toEqual([]);
    a.wait(3 * MIN);
    a.pulls['12'] = { state: 'merged', at: Math.max(a.now(), Date.parse(c.createdAt) + 1) };
    await check.tick();
    await a.start().tick();
    expect(a.letters.map((l) => l.text)).toEqual([`Pull request 12, named in your open commitment ${c.id}, is merged. The commitment itself stays open.`]);
    expect([a.tracker.get(c.id)!.status, a.tracker.get(past.id)!.status]).toEqual(['pending', 'pending']);
  });

  it('puts pull requests off beyond its share of a pass and takes the longest unread first', async () => {
    const { a, check } = await begun(4);
    for (const pr of ['21', '22', '23']) { a.promise(`Follow PR ${pr}.`); a.pulls[pr] = { state: 'open' }; }
    await check.tick();
    expect(a.reads).toHaveLength(2);
    expect(a.log().at(-1)).toMatchObject({ putOff: 1, pr: { open: 3, looked: 2 } });
    a.wait(3 * MIN);
    await check.tick();
    expect(new Set(a.reads.slice(0, 3)).size).toBe(3);
  });

  it('looks at every one of 2,100 open orders in each pass and measures the longest gap', async () => {
    const { a, check } = await begun();
    const { block } = (await a.orders.read(await a.give()))!;
    a.state.bulk = Array.from({ length: 2_100 }, (_, i) => ({ ...block, orderId: 'ord_' + i.toString(16).padStart(20, '0') }));
    for (const gap of [3, 7, 3]) { await check.tick(); a.wait(gap * MIN); }
    await check.tick();
    expect(a.log().at(-1)).toMatchObject({ order: { open: 2_100, looked: 2_100 }, late: 0, putOff: 0 });
    expect(Object.values(a.open()).map((l) => [l[2], l[3]])).toEqual(Array(2_100).fill([4, 7 * MIN]));
  });

  it('measures a gap across a restart, calls one across a change of lead unknown and writes no text', async () => {
    const { a, check } = await begun();
    const id = await a.give();
    await check.tick();
    a.wait(20 * MIN);
    await a.start().tick();
    a.lead();
    a.wait(HOUR);
    await a.orders.act(id, 'deliver', { evidence: 'done' }, receiver);
    await a.start().tick();
    expect(a.log().find((l) => l.outcome === 'delivered')).toMatchObject({ looks: 3, longestGapMs: 20 * MIN, gapUnknown: 'change-of-lead', told: 'collected' });
    expect(a.log().find((l) => l.receipt)).toMatchObject({ told: 'letter' });
    const files = JSON.stringify([a.log(), a.open()]);
    for (const secret of [id, 'pears', GIVER, 'plum']) expect(files).not.toContain(secret);
  });

  it('says on one line and in few words what the order was', async () => {
    const { a, check } = await begun();
    const id = await a.give({ expectedResult: `the "red"\nbasket ${'x'.repeat(200)}` });
    await a.orders.act(id, 'deliver', { evidence: 'done' }, receiver);
    await check.tick();
    expect(a.letters.map((l) => l.text)).toEqual([`The order ${id} ("the 'red' basket ${'x'.repeat(62)}…") is delivered.`]);
  });

  it('goes on checking when its own record cannot be written', async () => {
    const { a, check } = await begun();
    fs.writeFileSync(path.join(dir, 'a'), 'in the way of the folder');
    const id = await a.give();
    await a.orders.act(id, 'deliver', { evidence: 'done' }, receiver);
    await check.tick();
    expect(a.letters.map((l) => l.text)).toEqual([line(id)]);
  });
});
