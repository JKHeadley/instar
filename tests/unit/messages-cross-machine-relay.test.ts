/**
 * messages-reach-renamed-sessions §D (PR-B): cross-machine session messages.
 * Real Ed25519 keys; two in-process MessageRouters; the queue's fetch calls the
 * receiver's relayFromMachine and answers with a real signed ack/nack.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateKeyPairSync as genTestKeyPair } from 'node:crypto';
const TEST_SIGNING_KEY = genTestKeyPair('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { DeliveryRetryManager } from '../../src/messaging/DeliveryRetryManager.js';
import { MessageRouter, signedPayloadOf, canonicalJSON } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { CrossMachineRelayQueue } from '../../src/messaging/CrossMachineRelayQueue.js';
import { conversationElsewhere } from '../../src/messaging/wakeForMessage.js';
import { signRelayAnswer, verifyRelayAnswer, sequenceRefusalMessage, MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER, MACHINE_AUTH_LAST_SEEN_HEADER, __resetPeerFloors } from '../../src/server/machineAuth.js';
import { sign as signWithKey } from '../../src/core/MachineIdentity.js';
import nodeCrypto from 'node:crypto';
import { resolveSessionTarget } from '../../src/messaging/sessionAddressResolver.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

function keys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return { publicPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(), privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}
const A = 'm_a', B = 'm_b';
const K = { [A]: keys(), [B]: keys() };
const idm = (active: string[]) => ({
  isMachineActive: (id: string) => active.includes(id),
  getMachineUrl: () => null,
  getSigningPublicKeyPem: (id: string) => K[id]?.publicPem ?? null,
}) as any;
const sec = () => ({ events: [] as any[], append(e: any) { this.events.push(e); } }) as any;
const tmux = (running: Set<string>, typed: Array<{ s: string; t: string }>) => ({
  getForegroundProcess: () => 'bash',
  isSessionAlive: (s: string) => running.has(s),
  hasActiveHumanInput: () => false,
  sendKeys: (s: string, t: string) => { typed.push({ s, t }); return true; },
  getOutputLineCount: () => 100,
});

describe('cross-machine relay (PR-B)', () => {
  let dirA: string, dirB: string;
  let storeA: MessageStore, storeB: MessageStore;
  let routerA: MessageRouter, routerB: MessageRouter;
  const typedB: Array<{ s: string; t: string }> = [];
  const failuresA: string[] = [];
  const runningB = new Set(['echo-worker']);

  beforeEach(async () => {
    typedB.length = 0; failuresA.length = 0;
    dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'xm-a-'));
    dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'xm-b-'));
    vi.spyOn(os, 'homedir').mockReturnValue(dirA);
    storeA = new MessageStore(dirA); await storeA.initialize();
    storeB = new MessageStore(dirB); await storeB.initialize();
    const sessionsB = [{ id: 'w1', name: 'worker', tmuxSession: 'echo-worker', status: 'running', startedAt: '2020-01-01T00:00:00Z' }];
    routerB = new MessageRouter(storeB, new MessageDelivery(new MessageFormatter(), tmux(runningB, typedB) as any), {
      localAgent: 'echo', localMachine: B, serverUrl: 'http://b',
      isOwnSession: (n) => runningB.has(n),
      resolveSession: (t, asOf) => resolveSessionTarget(t, { sessions: sessionsB, sessionNameForTopic: () => null, isStandingDown: () => false, prefix: 'echo', asOf }),
    }, { identityManager: idm([A, B]), signingKeyPem: K[B].privatePem, nonceStore: {} as any, securityLog: sec() });

    // A's fetch delivers to B's relayFromMachine and answers like the real route.
    const fetchToB = async (_url: string, init: any) => {
      const env = JSON.parse(init.body) as MessageEnvelope;
      const reqNonce = init.headers['X-Nonce'];
      const r = await routerB.relayFromMachine(env, init.headers['X-Machine-Id']);
      const ans = (code?: string) => { const a = { machineId: B, messageId: env.message.id, reqNonce, ...(code ? { code } : {}) }; return { a, sig: signRelayAnswer(a, K[B].privatePem) }; };
      if (r.outcome === 'refused') { const { a, sig } = ans(r.code); return new Response(JSON.stringify({ nack: a, sig, code: r.code }), { status: 409 }); }
      const { a, sig } = ans(); return new Response(JSON.stringify({ ok: true, ack: a, sig }), { status: 200 });
    };
    routerA = new MessageRouter(storeA, new MessageDelivery(new MessageFormatter(), tmux(new Set(), []) as any), {
      localAgent: 'echo', localMachine: A, serverUrl: 'http://a',
      onDeliveryFailure: (_e, reason) => failuresA.push(reason),
      peerAddresses: () => ['http://b.test'],
    }, { identityManager: idm([A, B]), signingKeyPem: K[A].privatePem, nonceStore: {} as any, securityLog: sec() });
    (routerA as any).relayQueue = new CrossMachineRelayQueue({
      ...(routerA as any).relayQueue.deps,
      fetchImpl: fetchToB as any,
    });
    await routerA.startRelayQueue();
    // B answers notices back to A over the same signed protocol.
    const fetchToA = async (_url: string, init: any) => {
      const env = JSON.parse(init.body) as MessageEnvelope;
      const reqNonce = init.headers['X-Nonce'];
      const r = await routerA.relayFromMachine(env, init.headers['X-Machine-Id']);
      const a = { machineId: A, messageId: env.message.id, reqNonce, ...(r.outcome === 'refused' ? { code: r.code } : {}) };
      const sig = signRelayAnswer(a, K[A].privatePem);
      return new Response(JSON.stringify(r.outcome === 'refused' ? { nack: a, sig } : { ok: true, ack: a, sig }), { status: r.outcome === 'refused' ? 409 : 200 });
    };
    (routerB as any).config.peerAddresses = () => ['http://a.test'];
    (routerB as any).relayQueue = new CrossMachineRelayQueue({ ...(routerB as any).relayQueue.deps, fetchImpl: fetchToA as any });
    await routerB.startRelayQueue();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    for (const d of [dirA, dirB]) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/messages-cross-machine-relay.test.ts' });
  });

  const until = async (f: () => Promise<boolean>) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 10)); } };

  it('relayToMachine retries a signed sequence refusal once, and an unsigned 403 still fails (anti-replay §2.5 row 20)', async () => {
    __resetPeerFloors();
    const env = { message: { id: 'm-direct', to: { agent: 'echo', session: 'echo-worker', machine: B } }, transport: { relayChain: [] }, delivery: {} } as any as MessageEnvelope;
    const calls: string[] = [];
    const refusal = (init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      const lastSeen = Number(h['X-Sequence']) + 1_000;
      const msg = sequenceRefusalMessage({ receiverMachineId: B, senderMachineId: A, refusedNonce: h['X-Nonce'],
        bodyHash: nodeCrypto.createHash('sha256').update(String(init.body)).digest('hex'), refusedSequence: Number(h['X-Sequence']), lastSeen });
      return new Response('{}', { status: 403, headers: { [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `${B}.${signWithKey(msg, K[B].privatePem)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) } });
    };
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => { calls.push((init.headers as Record<string, string>)['X-Nonce']); return calls.length === 1 ? refusal(init) : new Response('{}', { status: 200 }); });
    expect(await (routerA as any).relayToMachine(env, 'http://b.test')).toBe(true);
    expect(calls).toHaveLength(2); expect(calls[1]).not.toBe(calls[0]);
    calls.length = 0;
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => { calls.push((init.headers as Record<string, string>)['X-Nonce']); return new Response('{}', { status: 403 }); });
    expect(await (routerA as any).relayToMachine(env, 'http://b.test')).toBe(false);
    expect(calls).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  async function deliveredPair() {
    const { messageId } = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A },
      { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    await until(async () => (await storeA.get(messageId))?.delivery.phase === 'received'
      && (await storeB.get(messageId))?.delivery.phase === 'delivered');
    const received = (await storeB.get(messageId))!;
    expect(received.delivery.phase).toBe('delivered');
    return received;
  }

  it.each(['ordinary', 'expired'])('returns a signed transcript find once without a failure field for an %s delivery', async (kind) => {
    const received = await deliveredPair();
    const send = vi.spyOn((routerB as any).relayQueue as CrossMachineRelayQueue, 'enqueue');
    const manager = new DeliveryRetryManager(storeB, (routerB as any).delivery, {
      agentName: 'echo', readByRecipient: () => true,
      onRead: (letter: MessageEnvelope) => routerB.reportTranscriptRead(letter),
    });
    if (kind === 'expired') received.delivery.expiresAt = Date.now() - 1;
    else received.delivery.transitions.filter(t => t.to === 'delivered').at(-1)!.at = new Date(Date.now() - 360_000).toISOString();
    await storeB.updateEnvelope(received);
    await manager.tick();
    await manager.tick();
    expect(send).toHaveBeenCalledTimes(1);
    const notice = send.mock.calls[0][0];
    expect(JSON.parse(notice.message.body)).toEqual({ arrivedMessageId: received.message.id });
    await until(async () => (await storeB.get(notice.message.id))?.delivery.phase === 'received');
    expect((await storeB.get(notice.message.id))?.delivery.phase).toBe('received');
    expect((await storeA.get(received.message.id))?.delivery.phase).toBe('read');
    await (routerA as any).applyRemoteNotice(notice, B);
    expect((await storeA.get(received.message.id))?.delivery.transitions.filter(t => t.to === 'read')).toHaveLength(1);
    expect(failuresA).toEqual([]);
    expect(typedB).toHaveLength(1);
  });

  it('refuses an arrival for an unknown letter or the wrong destination machine', async () => {
    const received = await deliveredPair();
    const notice = (id: string) => ({ message: { type: 'delivery-notice', body: JSON.stringify({ arrivedMessageId: id }) } });
    expect(await (routerA as any).applyRemoteNotice(notice(crypto.randomUUID()), B)).toBe(false);
    expect(await (routerA as any).applyRemoteNotice(notice(received.message.id), 'other')).toBe(false);
    expect((await storeA.get(received.message.id))?.delivery.phase).toBe('received');
    expect(failuresA).toEqual([]);
  });

  it('keeps one delayed return attempt on disk and stops after a second unreachable result', async () => {
    const received = await deliveredPair();
    const queue = (routerB as any).relayQueue as CrossMachineRelayQueue;
    const send = vi.spyOn(queue, 'enqueue').mockImplementation(() => {});
    received.delivery.phase = 'read';
    expect(typeof routerB.reportTranscriptRead).toBe('function');
    await routerB.reportTranscriptRead(received);
    const notice = send.mock.calls[0][0];
    const away = { kind: 'unreachable', reason: 'offline' };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await (routerB as any).onRelayOutcome(notice, away);
      const waiting = (await storeB.get(notice.message.id))!;
      expect(waiting.delivery).toMatchObject({ phase: 'relaying', attempts: 1 });
      expect(send).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(299_999);
      expect(send).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(send).toHaveBeenCalledTimes(2);
      await (routerB as any).onRelayOutcome(waiting, away);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(send).toHaveBeenCalledTimes(2);
      expect((await storeB.get(notice.message.id))?.delivery.phase).toBe('failed');
      expect((await storeA.get(received.message.id))?.delivery.phase).toBe('received');
      expect(failuresA).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('records an arrival on the archived sender copy without reopening it', async () => {
    const received = await deliveredPair();
    const id = received.message.id;
    await storeA.archiveEnded(id, 'TTL reached after a signed relay ack');
    await (routerA as any).applyRemoteNotice({ message: { body: JSON.stringify({ arrivedMessageId: id }) } }, B);
    expect(await storeA.get(id)).toBeNull();
    expect((await storeA.getArchived(id))?.delivery.phase).toBe('read');
    expect(failuresA).toEqual([]);
  });

  it('never revives a failed letter and keeps the old failure notice meaningful', async () => {
    const received = await deliveredPair();
    const id = received.message.id;
    const apply = (body: object) => (routerA as any).applyRemoteNotice({ message: { body: JSON.stringify(body) } }, B);
    await apply({ aboutMessageId: id, reason: 'gone' });
    await apply({ arrivedMessageId: id });
    expect((await storeA.get(id))?.delivery.phase).toBe('failed');
    expect(failuresA).toHaveLength(1);
  });

  it('a notice with only arrivedMessageId never triggers the older failure path', async () => {
    const received = await deliveredPair();
    const id = received.message.id;
    await (routerA as any).applyRemoteNotice({ message: { body: JSON.stringify({ arrivedMessageId: id }) } }, B);
    expect(['received', 'read']).toContain((await storeA.get(id))?.delivery.phase);
    expect(failuresA).toEqual([]);
  });


  it('recovers the remaining arrival attempt at boot and stops when the sender is still unreachable', async () => {
    const received = await deliveredPair();
    const first = vi.spyOn((routerB as any).relayQueue as CrossMachineRelayQueue, 'enqueue').mockImplementation(() => {});
    received.delivery.phase = 'read';
    await routerB.reportTranscriptRead(received);
    const notice = first.mock.calls[0][0];
    notice.delivery.attempts = 1;
    await storeB.updateDelivery(notice.message.id, notice.delivery);
    const disk = new MessageStore(dirB);
    await disk.initialize();
    expect((await disk.get(notice.message.id))?.delivery).toMatchObject({ phase: 'relaying', attempts: 1 });
    const again = new MessageRouter(disk, (routerB as any).delivery, (routerB as any).config, {
      identityManager: idm([A, B]), signingKeyPem: K[B].privatePem, nonceStore: {} as any, securityLog: sec(),
    });
    const offline = vi.fn(async () => { throw new Error('offline'); });
    const queue = new CrossMachineRelayQueue({ ...(again as any).relayQueue.deps, fetchImpl: offline });
    (again as any).relayQueue = queue;
    const send = vi.spyOn(queue, 'enqueue');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await again.startRelayQueue();
      await vi.waitFor(async () => expect((await disk.get(notice.message.id))?.delivery.phase).toBe('failed'));
      await vi.advanceTimersByTimeAsync(600_000);
      expect(offline).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0].message.id).toBe(notice.message.id);
    } finally { vi.useRealTimers(); }
  });

  it('a session message to another machine is acked (signed), stored there, and typed into the session', async () => {
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    expect(res.phase).toBe('relaying');
    await until(async () => (await storeA.get(res.messageId))?.delivery.phase === 'received');
    expect((await storeA.get(res.messageId))!.delivery.phase).toBe('received');
    await until(async () => typedB.length > 0);
    expect(typedB[0].s).toBe('echo-worker');
    const onB = await storeB.get(res.messageId);
    expect(onB!.delivery.phase).toBe('delivered');
    expect(onB!.delivery.deliveryPending).toBe(false);
  });

  describe('a letter that waited on the computer that led in between', () => {
    let holder: string | null;
    beforeEach(() => {
      holder = null;
      Object.assign((routerA as any).config, {
        resolveSession: () => ({ kind: 'none', reason: 'topic-not-held-here', known: true }),
        waker: { noteSent: () => {}, consider: (e: MessageEnvelope) => { e.delivery.waitsForPlace = true; return 'it waits'; } },
        conversationOn: () => holder,
      });
    });
    const waiting = async () => {
      const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: 'local' }, 'handoff', 'medium', 'S', 'Body');
      expect(res.phase).toBe('received');
      return res.messageId;
    };
    const again = async (id: string) => routerA.redeliverSameAgentLocal((await storeA.get(id))!);

    it('goes on to the computer that has the conversation again and is typed there once, under the same id', async () => {
      const id = await waiting();
      await again(id);
      expect(typedB).toHaveLength(0);
      holder = B;
      await again(id);
      await vi.waitFor(() => expect(typedB).toHaveLength(1), { timeout: 10_000 });
      await vi.waitFor(async () => expect((await storeA.get(id))!.delivery.relayedTo?.machine).toBe(B), { timeout: 10_000 });
      expect((await storeB.get(id))!.message.body).toBe('Body');
      const copy = structuredClone((await storeB.get(id))!);
      expect(await routerB.relayFromMachine(copy, A)).toEqual({ outcome: 'duplicate' });
      expect(typedB).toHaveLength(1);
      expect(failuresA).toEqual([]);
    });

    const refused = () => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
    const cut = () => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_SOCKET' } }));
    type Answer = (url: string, init: any) => Promise<Response>;
    const answers = (router: MessageRouter, make: (there: Answer) => Answer) => {
      const deps = (routerA as any).relayQueue.deps;
      (router as any).relayQueue = new CrossMachineRelayQueue({ ...deps, onOutcome: (router as any).onRelayOutcome.bind(router), fetchImpl: make(deps.fetchImpl) as any });
    };
    const ends = async (id: string, phase: 'received' | 'failed') => {
      await vi.waitFor(async () => expect((await storeA.get(id))!.delivery.phase).toBe(phase), { timeout: 10_000 });
      const left = (await storeA.get(id))!;
      expect(left.message.to.machine, String(left.delivery.failureReason)).toBe(phase === 'received' ? 'local' : B);
      expect(left.delivery.holderPending === true).toBe(phase === 'received');
      expect(failuresA).toHaveLength(phase === 'received' ? 0 : 1);
    };

    it.each([
      ['waits on when nobody answered there', () => refused],
      ['waits on when the server there was only starting', () => async () => new Response('starting', { status: 503 })],
    ] as Array<[string, (there: Answer) => Answer]>)('%s', async (_name, make) => {
      const id = await waiting();
      answers(routerA, make);
      (routerA as any).relayQueue.start();
      holder = B;
      await again(id);
      await ends(id, 'received');
      expect(typedB).toHaveLength(0);
    });

    it.each([
      ['an answer without proof', 0, () => async () => new Response('{}', { status: 200 })],
      ['a connection cut after the letter was stored there', 1, (there) => async (u, i) => { await there(u, i); return cut(); }],
      ['a server that stored it and then stopped waiting', 1, (there) => async (u, i) => { await there(u, i); return new Response('{"error":"Request timeout"}', { status: 408 }); }],
      ['an error page of something in between', 0, () => async () => new Response('bad gateway', { status: 502 })],
      ['a cut connection at one address and nobody at the next', 0, () => (u) => (u.startsWith('http://b.test') ? cut() : refused())],
    ] as Array<[string, number, (there: Answer) => Answer]>)('is not sent or typed again after %s, and its sender is told', async (_name, there, make) => {
      const id = await waiting();
      (routerA as any).config.peerAddresses = () => ['http://b.test', 'http://b2.test'];
      answers(routerA, make);
      (routerA as any).relayQueue.start();
      holder = B;
      await again(id);
      await ends(id, 'failed');
      expect(failuresA[0]).toMatch(/may have arrived|stored it without confirming/);
      await vi.waitFor(() => expect(typedB).toHaveLength(there), { timeout: 10_000 });
    });

    it('is not sent or typed again when a stop here caught it on its way and nobody answers after the start', async () => {
      const id = await waiting();
      (routerA as any).relayQueue = { enqueue: () => {} }; // the server ends while the letter is on its way
      holder = B;
      await again(id);
      expect((await storeA.get(id))!.delivery.phase).toBe('relaying');
      const next = new MessageRouter(storeA, (routerA as any).delivery, (routerA as any).config, { identityManager: idm([A, B]), signingKeyPem: K[A].privatePem, nonceStore: {} as any, securityLog: sec() });
      (next as any).relayQueue = new CrossMachineRelayQueue({ ...(next as any).relayQueue.deps, fetchImpl: refused as any });
      await next.startRelayQueue();
      await ends(id, 'failed');
      expect(failuresA[0]).toContain('may have arrived before a restart here');
    });

    it('is sent once when the read of all stored letters after a start meets it on its way', async () => {
      const id = await waiting();
      let sent = 0;
      let answer!: () => void;
      const held = new Promise<void>((done) => { answer = done; });
      answers(routerA, (there) => async (u, i) => { sent++; await held; return there(u, i); });
      (routerA as any).startedAt = Date.now() + 1;
      let readAll!: () => void;
      const goOn = new Promise<void>((done) => { readAll = done; });
      const all = storeA.queryUnfinishedInbox.bind(storeA);
      let read = false;
      storeA.queryUnfinishedInbox = async (agent: string) => { await goOn; const letters = await all(agent); read = true; return letters; };
      try {
        await routerA.startRelayQueue();
        holder = B;
        await again(id);
        await vi.waitFor(() => expect(sent).toBe(1), { timeout: 10_000 });
        readAll();
        await vi.waitFor(() => expect(read).toBe(true), { timeout: 10_000 });
        await new Promise((done) => setImmediate(done));
        expect((routerA as any).relayQueue.depth()[B]).toBe(1);
      } finally { readAll(); answer(); }
      await vi.waitFor(() => expect(typedB).toHaveLength(1), { timeout: 10_000 });
      expect(sent).toBe(1);
    });

    it('waits here while a stop of the owner holds, and goes on once when the owner writes again', async () => {
      const at = Date.now();
      let wrote = 0;
      holder = B;
      (routerA as any).config.conversationOn = (target: string) => conversationElsewhere({
        topicForListedName: () => 607, ownerUp: () => holder, lastStop: () => at - 10 * 60_000, operatorWroteAt: () => wrote }, target);
      const id = await waiting();
      await again(id);
      expect((await storeA.get(id))!.delivery.phase).toBe('received');
      expect((await storeA.get(id))!.message.to.machine).toBe('local');
      wrote = at;
      await again(id);
      await vi.waitFor(() => expect(typedB).toHaveLength(1), { timeout: 10_000 });
      expect(failuresA).toEqual([]);
    });
  });

  it('a letter the last stop left on its way goes on at once after a start, before the read of all stored letters ends', async () => {
    const off = (routerA as any).relayQueue;
    (routerA as any).relayQueue = { enqueue: () => {} }; // the server ends before the letter leaves
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    expect(res.phase).toBe('relaying');
    const again = new MessageRouter(storeA, (routerA as any).delivery, (routerA as any).config, { identityManager: idm([A, B]), signingKeyPem: K[A].privatePem, nonceStore: {} as any, securityLog: sec() });
    (again as any).relayQueue = new CrossMachineRelayQueue({ ...(again as any).relayQueue.deps, fetchImpl: off.deps.fetchImpl });
    let readAll!: () => void;
    const goOn = new Promise<void>((done) => { readAll = done; });
    const all = storeA.queryUnfinishedInbox.bind(storeA);
    storeA.queryUnfinishedInbox = async (agent: string) => { await goOn; return all(agent); };
    let up = false;
    const started = again.startRelayQueue().then(() => { up = true; });
    try {
      await vi.waitFor(() => expect(up).toBe(true), { timeout: 10_000 });
      await vi.waitFor(() => expect(typedB).toHaveLength(1), { timeout: 10_000 });
    } finally { readAll(); await started; }
  });

  it('a signed relay ack marks the sender copy relayedTo; an archived id is still a duplicate on the receiver', async () => {
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    await until(async () => (await storeA.get(res.messageId))?.delivery.phase === 'received');
    expect((await storeA.get(res.messageId))!.delivery.relayedTo?.machine).toBe(B);
    await until(async () => (await storeB.get(res.messageId))?.delivery.phase === 'delivered');
    const env = (await storeB.get(res.messageId))!;
    await storeB.archiveEnded(res.messageId, 'TTL reached after delivery');
    expect(await storeB.get(res.messageId)).toBeNull();
    expect(await routerB.relayFromMachine(structuredClone(env), A)).toEqual({ outcome: 'duplicate' });
    expect((await routerB.getMessage(res.messageId))!.delivery.phase).toBe('delivered');
  });

  it('a failure notice for a sender copy already archived as relayed moves it to dead-letter and tells the sender', async () => {
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    await until(async () => (await storeA.get(res.messageId))?.delivery.phase === 'received');
    await storeA.archiveEnded(res.messageId, 'TTL reached after a signed relay ack');
    const notice = { message: { id: 'n1', type: 'delivery-notice', body: JSON.stringify({ aboutMessageId: res.messageId, reason: 'session gone' }) } } as any;
    await (routerA as any).applyRemoteNotice(notice, B);
    expect(await storeA.isArchived(res.messageId)).toBe(false);
    expect(fs.existsSync(path.join(dirA, 'dead-letter', `${res.messageId}.json`))).toBe(true);
    expect(failuresA.length).toBe(1);
  });

  it('a stopped role on the receiver fails there and the origin envelope becomes failed via a signed notice', async () => {
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-gone', machine: B }, 'handoff', 'medium', 'S', 'Body');
    await until(async () => (await storeA.get(res.messageId))?.delivery.phase === 'failed');
    const onA = await storeA.get(res.messageId);
    expect(onA!.delivery.phase).toBe('failed');
    expect(onA!.delivery.failureReason).toContain(`refused on ${B}`);
    expect(failuresA.length).toBe(1);
    expect(typedB).toHaveLength(0);
  });

  it('acknowledges a lost reply after expiry without accepting an expired new letter', async () => {
    const mk = (id: string, age: number) => {
      const now = new Date().toISOString();
      const env: any = { schemaVersion: 1, message: { id, from: { agent: 'echo', session: 'session-waits', machine: A }, to: { agent: 'echo', session: 'echo-worker', machine: B }, type: 'handoff', priority: 'low', subject: 'S', body: 'B', createdAt: now, ttlMinutes: 30 }, transport: { relayChain: [A], originServer: 'x', nonce: 'n', timestamp: now, age }, delivery: { phase: 'relaying', transitions: [], attempts: 0 } };
      env.transport.signature = crypto.sign(null, Buffer.from(canonicalJSON(signedPayloadOf(env))), K[A].privatePem).toString('base64');
      env.transport.signedBy = A;
      return env as MessageEnvelope;
    };
    const key = crypto.randomUUID();
    expect(await routerB.relayFromMachine(mk(key, 0), A)).toEqual({ outcome: 'stored' });
    await until(async () => (await storeB.get(key))?.delivery.phase === 'delivered');
    const tooOld = 31 * 60_000;
    expect(await routerB.relayFromMachine(mk(key, tooOld), A)).toEqual({ outcome: 'duplicate' });
    const unknown = crypto.randomUUID();
    expect(await routerB.relayFromMachine(mk(unknown, tooOld), A)).toEqual({ outcome: 'refused', code: 'wait-expired-unseen' });
    expect(await storeB.exists(unknown)).toBe(false);
    vi.spyOn(storeB, 'waitReceipt').mockResolvedValueOnce('unknown');
    expect(await routerB.relayFromMachine(mk(unknown, tooOld), A)).toEqual({ outcome: 'refused', code: 'expired' });
    expect(typedB).toHaveLength(1);
  });

  it('arrival refuses a wrong machine, agent or sender', async () => {
    const mk = (over: any) => {
      const now = new Date().toISOString();
      const env: any = { schemaVersion: 1, message: { id: crypto.randomUUID(), from: { agent: 'echo', session: 's', machine: A }, to: { agent: 'echo', session: 'echo-worker', machine: B }, type: 'info', priority: 'low', subject: 'S', body: 'B', createdAt: now, ttlMinutes: 30, ...over }, transport: { relayChain: [A], originServer: 'x', nonce: 'n', timestamp: now, age: 0 }, delivery: { phase: 'relaying', transitions: [], attempts: 0 } };
      env.transport.signature = crypto.sign(null, Buffer.from(canonicalJSON(signedPayloadOf(env))), K[A].privatePem).toString('base64');
      env.transport.signedBy = A;
      return env as MessageEnvelope;
    };
    expect(await routerB.relayFromMachine(mk({ to: { agent: 'echo', session: 'x', machine: 'm_c' } }), A)).toEqual({ outcome: 'refused', code: 'relay-wrong-machine' });
    expect(await routerB.relayFromMachine(mk({ from: { agent: 'other', session: 's', machine: A } }), A)).toEqual({ outcome: 'refused', code: 'relay-wrong-agent' });
    expect(await routerB.relayFromMachine(mk({}), 'm_c')).toEqual({ outcome: 'refused', code: 'relay-sender-mismatch' });
    const tampered = mk({}); tampered.message.body = 'changed';
    expect(await routerB.relayFromMachine(tampered, A)).toEqual({ outcome: 'refused', code: 'relay-signature-invalid' });
    const ok = mk({});
    expect(await routerB.relayFromMachine(ok, A)).toEqual({ outcome: 'stored' });
    expect(await routerB.relayFromMachine(ok, A)).toEqual({ outcome: 'duplicate' });
  });

  it('freshness: the receiver judges a relayed message by arrival − age − 2×signature window', async () => {
    const res = await routerA.send({ agent: 'echo', session: 'echo-lead', machine: A }, { agent: 'echo', session: 'echo-worker', machine: B }, 'handoff', 'medium', 'S', 'Body');
    await until(async () => typedB.length > 0);
    const onB = await storeB.get(res.messageId);
    const arrived = Date.parse(onB!.delivery.arrivedAt!);
    expect(arrived - onB!.delivery.asOf!).toBeGreaterThanOrEqual(10 * 60_000);
    expect(arrived - onB!.delivery.asOf!).toBeLessThan(10 * 60_000 + 60_000);
  });

  it('signedPayloadOf includes age only when present (older envelopes verify unchanged)', () => {
    const base: any = { message: { id: '1' }, transport: { relayChain: [], originServer: 'o', nonce: 'n', timestamp: 't' } };
    expect('age' in signedPayloadOf(base)).toBe(false);
    expect(signedPayloadOf({ ...base, transport: { ...base.transport, age: 5 } }).age).toBe(5);
  });
});

describe('CrossMachineRelayQueue one pass', () => {
  const env = () => ({ message: { id: 'mid', to: { machine: 'm_t' }, createdAt: new Date().toISOString() }, transport: {} } as any as MessageEnvelope);
  const kp = keys();
  const make = (answers: Array<(nonce: string) => Response | Error>) => {
    let i = 0;
    return new CrossMachineRelayQueue({
      localMachine: 'm_s',
      addressesFor: () => answers.map((_, n) => `http://addr${n}`),
      resignForAttempt: () => {},
      signingKeyPem: TEST_SIGNING_KEY,
      peerPublicKey: () => kp.publicPem,
      onOutcome: async () => {},
      fetchImpl: (async (_u: string, init: RequestInit) => { const nonce = (init.headers as Record<string, string>)['X-Nonce']; const a = answers[i](nonce); i++; if (a instanceof Error) throw a; return a; }) as any,
    });
  };
  const signed = (nonce: string, code?: string) => { const a = { machineId: 'm_t', messageId: 'mid', reqNonce: nonce, ...(code ? { code } : {}) }; return { a, sig: signRelayAnswer(a, kp.privatePem) }; };

  it('a signed sequence refusal is retried on the SAME address, and the ack must bind the retry nonce (anti-replay §2.5 row 19)', async () => {
    __resetPeerFloors();
    const nonces: string[] = [];
    let i = 0;
    const q = new CrossMachineRelayQueue({
      localMachine: 'm_s', addressesFor: () => ['http://addr0', 'http://addr1'], resignForAttempt: () => {},
      signingKeyPem: TEST_SIGNING_KEY, peerPublicKey: () => kp.publicPem, onOutcome: async () => {},
      fetchImpl: (async (_u: string, init: RequestInit) => {
        const h = init.headers as Record<string, string>; nonces.push(h['X-Nonce']);
        if (i++ === 0) {
          const lastSeen = Number(h['X-Sequence']) + 1_000;
          const msg = sequenceRefusalMessage({ receiverMachineId: 'm_t', senderMachineId: 'm_s', refusedNonce: h['X-Nonce'],
            bodyHash: nodeCrypto.createHash('sha256').update(String(init.body)).digest('hex'), refusedSequence: Number(h['X-Sequence']), lastSeen });
          return new Response('{}', { status: 403, headers: { [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `m_t.${signWithKey(msg, kp.privatePem)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) } });
        }
        const { a, sig } = signed(h['X-Nonce']);
        return new Response(JSON.stringify({ ack: a, sig }), { status: 200 });
      }) as any,
    });
    expect(await q.onePass(env())).toMatchObject({ kind: 'received', via: 'http://addr0' });
    expect(nonces).toHaveLength(2);
    expect(nonces[1]).not.toBe(nonces[0]);
  });

  it('an ack bound to the REFUSED first nonce does not verify after a retry', async () => {
    __resetPeerFloors();
    let first = ''; let i = 0;
    const q = new CrossMachineRelayQueue({
      localMachine: 'm_s', addressesFor: () => ['http://addr0'], resignForAttempt: () => {},
      signingKeyPem: TEST_SIGNING_KEY, peerPublicKey: () => kp.publicPem, onOutcome: async () => {},
      fetchImpl: (async (_u: string, init: RequestInit) => {
        const h = init.headers as Record<string, string>;
        if (i++ === 0) {
          first = h['X-Nonce'];
          const lastSeen = Number(h['X-Sequence']) + 1_000;
          const msg = sequenceRefusalMessage({ receiverMachineId: 'm_t', senderMachineId: 'm_s', refusedNonce: h['X-Nonce'],
            bodyHash: nodeCrypto.createHash('sha256').update(String(init.body)).digest('hex'), refusedSequence: Number(h['X-Sequence']), lastSeen });
          return new Response('{}', { status: 403, headers: { [MACHINE_AUTH_SEQUENCE_REFUSAL_HEADER]: `m_t.${signWithKey(msg, kp.privatePem)}`, [MACHINE_AUTH_LAST_SEEN_HEADER]: String(lastSeen) } });
        }
        const { a, sig } = signed(first);
        return new Response(JSON.stringify({ ack: a, sig }), { status: 200 });
      }) as any,
    });
    expect((await q.onePass(env())).kind).not.toBe('received');
  });

  it('unsigned 404, 502 and 530 move on; a verified ack ends the pass', async () => {
    const q = make([
      () => new Response('nope', { status: 404 }),
      () => new Response('{}', { status: 502 }),
      () => new Response('{"error":"x"}', { status: 530 }),
      (n) => { const { a, sig } = signed(n); return new Response(JSON.stringify({ ack: a, sig }), { status: 200 }); },
    ]);
    expect(await q.onePass(env())).toMatchObject({ kind: 'received', via: 'http://addr3' });
  });

  it('a verified nack ends the pass with its code; an unverified one moves on', async () => {
    const q = make([
      () => new Response(JSON.stringify({ nack: { machineId: 'm_t', messageId: 'mid', reqNonce: 'nonce0', code: 'relay-loop' }, sig: 'bad' }), { status: 409 }),
      (n) => { const { a, sig } = signed(n, 'relay-wrong-agent'); return new Response(JSON.stringify({ nack: a, sig }), { status: 409 }); },
    ]);
    expect(await q.onePass(env())).toMatchObject({ kind: 'refused', code: 'relay-wrong-agent' });
  });

  it('ack-less 2xx and timeouts are named as readings, never as proof', async () => {
    const t = new Error('timeout'); t.name = 'TimeoutError';
    const q = make([() => new Response('{"ok":true}', { status: 200 }), () => t]);
    const out = await q.onePass(env());
    expect(out.kind).toBe('unreachable');
    if (out.kind === 'unreachable') {
      expect(out.reason.startsWith('unconfirmed: may have arrived')).toBe(true);
      expect(out.reason).toContain('a server stored it without confirming');
    }
  });

  it('no address fails at once', async () => {
    const q = new CrossMachineRelayQueue({ localMachine: 'm_s', addressesFor: () => [], resignForAttempt: () => {}, signingKeyPem: TEST_SIGNING_KEY, peerPublicKey: () => null, onOutcome: async () => {} });
    expect(await q.onePass(env())).toMatchObject({ kind: 'unreachable', reason: 'no usable address for m_t' });
  });

  it('verifyRelayAnswer binds machine, message and nonce', () => {
    const { a, sig } = signed('n1');
    expect(verifyRelayAnswer(a, sig, 'm_t', 'mid', 'n1', kp.publicPem)).toBe('ack');
    expect(verifyRelayAnswer(a, sig, 'm_x', 'mid', 'n1', kp.publicPem)).toBe(false);
    expect(verifyRelayAnswer(a, sig, 'm_t', 'other', 'n1', kp.publicPem)).toBe(false);
    expect(verifyRelayAnswer(a, sig, 'm_t', 'mid', 'n2', kp.publicPem)).toBe(false);
  });
});

describe('PR-B second-pass fixes', () => {
  it('an envelope re-queued from disk is re-signed with relayChain = [local]', async () => {
    const q = new CrossMachineRelayQueue({
      localMachine: 'm_s', addressesFor: () => [], resignForAttempt: () => {}, signingKeyPem: TEST_SIGNING_KEY, peerPublicKey: () => null, onOutcome: async () => {},
    });
    expect(q).toBeTruthy();
    const src = fs.readFileSync(path.join(__dirname, '../../src/messaging/MessageRouter.ts'), 'utf8');
    const resign = src.slice(src.indexOf('resignForAttempt: (env) => {'), src.indexOf('signingKeyPem: cm.signingKeyPem'));
    expect(resign).toMatch(/env\.transport\.relayChain = \[config\.localMachine\];/);
  });

  it('boot recovery excludes settled outcomes and delegates unfinished work through its exclusive wrapper', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/messaging/MessageRouter.ts'), 'utf8');
    const rec = src.slice(src.indexOf('async recoverPendingRelayed'), src.indexOf('private async applyRemoteNotice'));
    expect(rec).toContain("['delivered', 'read', 'failed', 'expired', 'dead-lettered'].includes(env.delivery.phase)");
    expect(rec).toContain("if (env.delivery.typingStartedAt || env.delivery.phase === 'received') await this.deliverRelayed(env)");
  });
});
