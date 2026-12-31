/**
 * A message for a conversation whose machine is away, production wiring shape: the real queue on a
 * real SQLite store, draining through the real router over the real ownership registry.
 * It is kept as long as the absence lasts and given in once: here when the lease holder has taken the
 * conversation over, or on its own machine when that one is back.
 */
import { it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PendingInboundStore } from '../../src/core/PendingInboundStore.js';
import * as queue from '../../src/core/QueueDrainLoop.js';
import { DEFAULT_INBOUND_QUEUE_CONFIG, DEFAULT_HOLD_FOR_STABILITY_CONFIG } from '../../src/core/inboundQueueConfig.js';
import { SessionRouter } from '../../src/core/SessionRouter.js';
import { PlacementExecutor } from '../../src/core/PlacementExecutor.js';
import { SessionOwnershipRegistry, InMemorySessionOwnershipStore, takeOverActiveRecord } from '../../src/core/SessionOwnershipRegistry.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MachineCapacity } from '../../src/core/types.js';

const HERE = 'm_lead';
const THERE = 'm_garden';
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'absent-machine-e2e-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/message-waits-for-absent-machine.test.ts' }); });

function world() {
  let clock = Date.parse('2026-06-01T07:00:00Z');
  let thereOnline = false;
  let answerLost = false;
  let n = 0;
  const nonces = new Set<string>();
  const reg = new SessionOwnershipRegistry({ store: new InMemorySessionOwnershipStore(), seenNonce: (k) => nonces.has(k), recordNonce: (k) => nonces.add(k) });
  reg.cas({ type: 'place', machineId: THERE }, { sessionKey: '7', sender: HERE, nonce: 'p' });
  reg.cas({ type: 'claim', machineId: THERE }, { sessionKey: '7', sender: HERE, nonce: 'c' });
  const cap = (machineId: string, online: boolean): MachineCapacity => ({ machineId, online, clockSkewStatus: 'ok', loadAvg: 1, activeSessionCount: 1, maxSessions: 10, memPressure: 'low', capabilities: ['sessions'] }) as unknown as MachineCapacity;
  const online = (m: string): boolean => m === HERE || thereOnline;
  const givenIn: string[] = [];
  const payloads: string[] = [];
  const received = new Set<string>();
  const losses: string[] = [];
  const tie = { preferredMachine: THERE, pinned: true };
  let loop: queue.QueueDrainLoop | null = null;
  const router = new SessionRouter({
    selfMachineId: HERE,
    placement: new PlacementExecutor(),
    machineRegistry: () => [cap(HERE, true), cap(THERE, thereOnline)],
    resolveOwnership: (sk) => {
      const r = reg.read(sk);
      return r ? { owner: r.ownerMachineId, epoch: r.ownershipEpoch, status: r.status === 'released' ? null : r.status } : { owner: null, epoch: 0, status: null };
    },
    isMachineAlive: online,
    ownerSupportsForward: () => true,
    casClaimOwnership: (sk, m) => ({ ok: reg.cas({ type: 'place', machineId: m }, { sessionKey: sk, sender: HERE, nonce: `p${++n}` }).ok, epoch: reg.read(sk)?.ownershipEpoch ?? 0 }),
    confirmClaim: (sk, m) => { reg.cas({ type: 'claim', machineId: m }, { sessionKey: sk, sender: HERE, nonce: `c${++n}` }); },
    // The other machine as it is: a message id it has already received is not given in again.
    deliverMessage: async (target, env) => {
      const first = !received.has(env.messageId);
      if (first) { received.add(env.messageId); givenIn.push(`${target}:${env.messageId}`); }
      if (answerLost) { thereOnline = false; throw new Error('no answer'); }
      return { accepted: first ? 'queued' : 'duplicate', messageId: env.messageId } as never;
    },
    handleLocally: async () => {},
    spawnOnMachine: async () => { throw new Error('never placed on a third machine'); },
    queueMessage: (m, reason) => loop!.enqueueLive({ sessionKey: m.sessionKey, messageId: m.messageId, payload: String(m.payload), topicMetadata: m.topicMetadata }, reason).result as 'queued' | 'already-queued' | 'refused',
    raiseAttention: () => {},
    markOwnerSuspect: () => {},
    sleep: async () => {},
  });
  const route = (messageId: string) => router.route({ sessionKey: '7', messageId, payload: 'are the pears ripe?', topicMetadata: tie });
  const store = PendingInboundStore.open('echo', fs.mkdtempSync(path.join(dir, 'w-')));
  loop = new queue.QueueDrainLoop({
    store,
    qcfg: { ...DEFAULT_INBOUND_QUEUE_CONFIG, enabled: true, dryRun: false },
    hcfg: { ...DEFAULT_HOLD_FOR_STABILITY_CONFIG, enabled: false },
    selfMachineId: HERE,
    holdsLease: () => true,
    ownerAway: (sk) => queue.conversationMachineAway({ owner: reg.ownerOf(sk), tiedTo: tie.preferredMachine, self: HERE, online }),
    dispatchInbound: async (msg, handover) => {
      const out = await route(msg.messageId);
      if (out.action === 'queued' || out.action === 'placement-blocked') return { kind: 'un-routable', reason: out.detail ?? out.action };
      if (out.action !== 'handled-locally') return { kind: 'remote-delivered' };
      if (!handover.commitReceipt()) return { kind: 'handover-refused' };
      givenIn.push(`${HERE}:${msg.messageId}`);
      payloads.push(msg.payload);
      return { kind: 'local-delivered' };
    },
    forceReplace: (msg) => router.forceReplace({ sessionKey: msg.sessionKey, messageId: msg.messageId, payload: msg.payload, topicMetadata: tie }),
    holdVerdict: () => 'deliver',
    clearPisRecord: () => {},
    reportLoss: (_items, reason) => { losses.push(reason); },
    reportPossiblyNotInjected: () => {},
    log: () => {},
    reportDegradation: () => {},
    now: () => clock,
    mono: () => clock,
    bootSessionId: 'boot-1',
  });
  loop.onLeaseAcquired(null);
  return {
    route, reg, givenIn, payloads, losses, loop, store,
    minutes: async (m: number) => { for (let t = 0; t < m * 4; t++) { clock += 15_000; await loop!.tick(); } },
    thereIsBack: () => { thereOnline = true; answerLost = false; },
    cutOffWhileItTakesTheNext: () => { thereOnline = true; answerLost = true; },
  };
}

it.each([
  ['the lease holder has taken the conversation over', HERE],
  ['its own machine is back', THERE],
])('three hours away, then %s: two messages, each given in once, in order, nothing reported lost', async (_, answeredOn) => {
  const w = world();
  for (const id of ['tg-1', 'tg-2']) expect(await w.route(id)).toMatchObject({ action: 'queued', acked: true });
  await w.minutes(180);
  expect({ givenIn: w.givenIn, losses: w.losses }).toEqual({ givenIn: [], losses: [] });

  if (answeredOn === HERE) {
    expect(takeOverActiveRecord(w.reg, '7', THERE, HERE, 'taken')?.ok).toBe(true);
    await w.loop.onOwnershipTransition('7');
  } else w.thereIsBack();
  await w.minutes(30);
  expect(w.givenIn).toEqual([`${answeredOn}:tg-1`, `${answeredOn}:tg-2`]);
  expect(w.losses).toEqual([]);
  w.store.close();
});

it.each([
  ['its owner is away', { owner: THERE }, true],
  ['it has no owner and is tied to a machine that is away', { owner: null, tiedTo: THERE }, true],
  ['it was taken over here, although its tie names the machine that is away', { owner: HERE, tiedTo: THERE }, false],
  ['it has neither owner nor tie', { owner: null }, false],
])('a conversation waits only while its machine is away: %s', (_, where, away) => {
  expect(queue.conversationMachineAway).toBeTypeOf('function');
  expect(queue.conversationMachineAway({ ...where, self: HERE, online: (m) => m === HERE })).toBe(away);
});

it('that machine was only cut off and had taken the message: not given in there again, and here only with the line that asks to look first', async () => {
  for (const takenOver of [false, true]) {
    const w = world();
    w.cutOffWhileItTakesTheNext();
    expect(await w.route('tg-1')).toMatchObject({ action: 'queued', acked: true });
    await w.minutes(60);
    if (takenOver) {
      expect(takeOverActiveRecord(w.reg, '7', THERE, HERE, 'taken')?.ok).toBe(true);
      await w.loop.onOwnershipTransition('7');
    } else w.thereIsBack();
    await w.minutes(30);
    expect(w.givenIn).toEqual(takenOver ? [`${THERE}:tg-1`, `${HERE}:tg-1`] : [`${THERE}:tg-1`]);
    expect(w.payloads).toEqual(takenOver ? [`${queue.WAITED_LINE}\nare the pears ripe?`] : []);
    expect(w.losses).toEqual([]);
    w.store.close();
  }
});

it('a stop of the person ends the wait also when the outcome of the stop stays unknown', () => {
  const source = fs.readFileSync(new URL('../../src/commands/server.ts', import.meta.url), 'utf8');
  const recorder = source.slice(source.indexOf('telegram.onSentinelStopRecord = '));
  expect(recorder.slice(0, recorder.indexOf('\n      };'))).toContain('_inboundQueue?.onOperatorStop(String(topicId))');
});
