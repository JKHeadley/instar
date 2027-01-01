import { MomentumWaitCheckService } from '../../src/core/MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
/**
 * Unit tests for MessageRouter — message sending, routing, and ACKs.
 *
 * Tests:
 * - Send creates envelope with correct fields
 * - Message ID generation (UUID v4)
 * - Default TTL assignment per message type
 * - Broadcast fan-out
 * - Acknowledge updates delivery state
 * - Rate limiting enforcement
 * - Deduplication on relay
 * - Echo prevention (cannot send to self)
 * - Delivery state monotonic transitions
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageRouter, UNKNOWN_AGENT_REASON } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import type { AgentMessage, MessageEnvelope, SendMessageOptions } from '../../src/messaging/types.js';
import { DEFAULT_TTL } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// ── Helpers ──────────────────────────────────────────────────────

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-router-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/message-router.test.ts:35' });
}

// Mock tmux ops that always succeed
function createMockTmuxOps() {
  return {
    getForegroundProcess: vi.fn().mockReturnValue('bash'),
    isSessionAlive: vi.fn().mockReturnValue(true),
    hasActiveHumanInput: vi.fn().mockReturnValue(false),
    sendKeys: vi.fn().mockReturnValue(true),
    getOutputLineCount: vi.fn().mockReturnValue(100),
  };
}

// ── Tests ────────────────────────────────────────────────────────

describe('MessageRouter', () => {
  let tmpDir: string;
  let store: MessageStore;
  let delivery: MessageDelivery;
  let router: MessageRouter;

  beforeEach(async () => {
    tmpDir = createTempDir();
    // send() reads the agent registry (a locked file under the home folder) and drops undeliverable
    // envelopes under ~/.instar/messages. Point both at this test's folder, so the test never takes
    // the real machine registry's lock (it raced the live server and parallel test files) and never
    // writes into the real home.
    vi.spyOn(os, 'homedir').mockReturnValue(tmpDir);
    vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', path.join(tmpDir, '.instar'));
    store = new MessageStore(tmpDir);
    await store.initialize();

    const formatter = new MessageFormatter();
    delivery = new MessageDelivery(formatter, createMockTmuxOps() as any);
    router = new MessageRouter(store, delivery, {
      localAgent: 'my-agent',
      localMachine: 'my-machine',
      serverUrl: 'http://localhost:3000',
    });
  });

  afterEach(async () => {
    await store.destroy();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    cleanup(tmpDir);
  });

  it('reopens a run after closure and recovers an accepted result across a lost close and restart', async () => {
    const entries: MomentumUnionEntry[] = [];
    const tmux = createMockTmuxOps();
    let status = 'completed:failure', lost = true;
    const target = { kind: 'ci-run' as const, id: '21' };
    const start = async () => {
      const disk = new MessageStore(tmpDir);
      await disk.initialize();
      const r = new MessageRouter(disk, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const service = new MomentumWaitCheckService({
        enabled: () => true, holdsLease: () => true, isOwnerPaused: () => false,
        readUnion: () => ({ complete: true, entries }), waitRepo: 'example/orchard',
        deterministicReaders: { 'ci-run': async () => ({ ok: true, fingerprint: status, state: status, terminal: true }) },
        readTelegramThread: () => null, smallModel: null, spend: null,
      });
      service.connectSessionWaits?.({
        order: async () => null as never, commitment: () => null,
        tell: (_, id, line) => r.sendWaitResult({ session: 'orchard', machineId: 'local' }, id, line),
        emit: (_, __, build) => {
          const data = build({ physical: Date.now(), logical: entries.length, node: 'a' }, 'a');
          if (!data || (lost && entries.length === 1)) return false;
          entries.push({ data, origin: 'a' });
          return true;
        },
      });
      return service;
    };
    let check = await start();
    const file = () => check.sessionWaits?.register('telegram:81', target, () => true);
    expect(await file()).toBe(true);
    await check.tick();
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    expect(entries).toHaveLength(1);
    lost = false;
    check = await start();
    await check.tick();
    expect(entries).toHaveLength(2);
    expect(await file()).toEqual({ already: 'failure', written: true });
    expect(await file()).toEqual({ already: 'failure', written: true });
    expect(entries).toHaveLength(3);
    await check.tick();
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    status = 'completed:success';
    entries.push(entries[0]);
    check = await start();
    await check.tick();
    await check.tick();
    expect(tmux.sendKeys).toHaveBeenCalledTimes(2);
    expect(tmux.sendKeys.mock.calls.map(call => call[1])).toEqual([expect.stringContaining('failure'), expect.stringContaining('success')]);
  });

  it('an untyped queued report that expires gets one replacement on the next pass', async () => {
    const tmux = createMockTmuxOps();
    tmux.hasActiveHumanInput.mockReturnValueOnce(true);
    const save = vi.spyOn(store, 'save');
    const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
    });
    const send = () => r.sendPromiseReport?.({ session: 'orchard', machineId: 'local' }, 'winter', 'Pack the pears');
    expect(await send()).toBe(false);
    const id = save.mock.calls[0][0].message.id;
    const queued = (await store.get(id))!.delivery;
    expect(queued.phase).toBe('queued');
    expect(await send()).toBe(false);
    await store.deadLetter(id, 'TTL expired');
    expect(await send()).toBe(true);
    expect(await send()).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('a changed quote after a lost receipt still produces one report that cannot wake a session', async () => {
    const tmux = createMockTmuxOps();
    const save = vi.spyOn(store, 'save');
    const send = (words: string) => new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
    }).sendPromiseReport?.({ session: 'orchard', machineId: 'local' }, 'autumn', words);
    expect(await send('Sort the pears')).toBe(true);
    expect(await send('Sort the ripe pears')).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].message).toMatchObject({ type: 'handoff', report: true });
  });

  it('retries a refused wait after the session returns but never repeats uncertain typing', async () => {
    const tmux = createMockTmuxOps();
    let alive = false;
    const open = () => new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000', isOwnSession: () => alive,
    });
    const send = (id: string) => open().sendWaitResult?.({ session: 'orchard', machineId: 'local' }, id, 'The build passed.');
    expect(await send('first')).toBe(false);
    alive = true;
    expect(await send('first')).toBe(true);
    expect(await send('first')).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    tmux.sendKeys.mockReturnValueOnce(false);
    await send('uncertain');
    expect(await send('uncertain')).toBe('uncertain');
    expect(tmux.sendKeys).toHaveBeenCalledTimes(2);
  });

  it('delivers concurrent wait results once, survives a lost close, and accepts a changed revision', async () => {
    const tmux = createMockTmuxOps();
    const open = () => new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
    });
    const to = { session: 'orchard', machineId: 'local' };
    const send = (r: MessageRouter, revision = 'one') => r.sendWaitResult?.(to, 'seed/' + revision, 'The build passed.');
    const first = open();
    expect(await Promise.all([send(first), send(first)])).toEqual([true, true]);
    expect(await send(open())).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    expect(await send(open(), 'two')).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(2);
  });

  it('keeps a wait retryable when peer generation is unavailable before sending', async () => {
    const tmux = createMockTmuxOps();
    const save = vi.spyOn(store, 'save');
    const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      generationBindingEnabled: () => true, peerSessionGeneration: async () => { throw Error('unavailable'); },
    });
    const send = (machineId: string) => r.sendWaitResult?.({ machineId, session: 'orchard' }, 'seed/again', 'The build passed.');
    expect(await send('nearby')).toBe(false);
    expect(save).not.toHaveBeenCalled();
    expect(await send('local')).toBe(true);
    expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
  });

  it('retries a signed peer refusal at the current destination and reuses an uncertain envelope', async () => {
    for (const machineId of ['garden', 'local']) {
      const prior = { message: { to: { machine: 'garden', session: 'orchard' } },
        delivery: { phase: 'failed', failureReason: 'refused on garden: offline' } } as MessageEnvelope;
      const look = vi.spyOn(router, 'getMessage').mockResolvedValueOnce(prior).mockResolvedValueOnce(null);
      const send = vi.spyOn(router, 'send').mockResolvedValue({ phase: 'received', messageId: 'test' });
      expect(await router.sendWaitResult?.({ machineId, session: 'orchard' }, 'fruit', 'Ready')).toBe(true);
      expect(look.mock.calls[1][0]).not.toBe(look.mock.calls[0][0]);
      expect(send).toHaveBeenCalledTimes(1);
      send.mockRestore();
      look.mockRestore();
    }
    const env = { message: { to: { machine: 'garden', session: 'orchard' } },
      delivery: { phase: 'failed', failureReason: 'timed out' } } as MessageEnvelope;
    vi.spyOn(router, 'getMessage').mockResolvedValue(env);
    const onePass = vi.fn().mockResolvedValue({ kind: 'received' });
    Object.assign(router, { relayQueue: { onePass } });
    expect(await router.sendWaitResult?.({ machineId: 'garden', session: 'orchard' }, 'plum', 'Ready')).toBe(true);
    expect(onePass).toHaveBeenCalledWith(env);
  });

  it('delivers once after a lost relay reply and a move to a different address', async () => {
    for (const [machineId, session] of [['local', 'orchard'], ['garden', 'new-orchard']]) {
      const accepted = new Set<string>();
      let first: string | undefined;
      const look = vi.spyOn(router, 'getMessage').mockImplementation(async id => {
        first ??= id;
        if (id === first) return { message: { to: { machine: 'garden', session: 'orchard' } },
          delivery: { phase: 'failed', failureReason: 'not reachable now' } } as MessageEnvelope;
        return accepted.has(id) ? { message: { to: { machine: machineId, session } }, delivery: { phase: 'received' } } as MessageEnvelope : null;
      });
      const send = vi.spyOn(router, 'send').mockImplementation(async () => {
        const id = look.mock.calls.at(-1)![0];
        accepted.add(id);
        return { phase: 'received', messageId: id };
      });
      const attempt = () => router.sendWaitResult?.({ machineId, session }, 'fruit', 'Ready');
      expect(await attempt()).toBe(true);
      expect(await attempt()).toBe(true);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][1]).toMatchObject({ machine: machineId, session });
      send.mockRestore();
      look.mockRestore();
    }
  });

  it('records uncertain expiry separately and renews only a proven miss at the receiver', async () => {
    for (const code of ['expired', 'wait-expired-unseen']) {
      const entries: MomentumUnionEntry[] = [];
      const service = new MomentumWaitCheckService({
        enabled: () => true, holdsLease: () => true, isOwnerPaused: () => false,
        readUnion: () => ({ complete: true, entries }), waitRepo: 'example/orchard',
        deterministicReaders: { pr: async () => ({ ok: true, fingerprint: 'merged', state: 'merged', terminal: true }) },
        readTelegramThread: () => null, smallModel: null, spend: null,
      });
      service.connectSessionWaits?.({
        order: async () => null as never, commitment: () => null,
        tell: (_, id, line) => router.sendWaitResult({ session: 'orchard', machineId: 'garden' }, id, line),
        emit: (_, __, build) => {
          const data = build({ physical: Date.now(), logical: entries.length, node: 'a' }, 'a');
          if (!data) return false;
          entries.push({ data, origin: 'a' });
          return true;
        },
      });
      const prior = { message: { to: { machine: 'garden', session: 'orchard' } },
        delivery: { phase: 'failed', failureReason: 'not reachable now' } } as MessageEnvelope;
      const look = vi.spyOn(router, 'getMessage').mockResolvedValueOnce(prior).mockResolvedValueOnce(null);
      const send = vi.spyOn(router, 'send').mockResolvedValue({ phase: 'received', messageId: 'test' });
      const onePass = vi.fn().mockResolvedValue({ kind: 'refused', code });
      Object.assign(router, { relayQueue: { onePass } });
      expect(await service.sessionWaits?.register('telegram:81', { kind: 'pr', id: '44' }, () => true)).toBe(true);
      await service.tick();
      await service.tick();
      expect(onePass).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(code === 'expired' ? 0 : 1);
      expect(entries[1].data.body).toMatchObject({ closed: true, uncertain: code === 'expired' });
      look.mockRestore();
      send.mockRestore();
    }
  });

  it('never takes an internal wait id from ordinary send options', async () => {
    const send = () => router.send(
      { agent: 'my-agent', session: 'session-waits', machine: 'local' },
      { agent: 'my-agent', session: 'orchard', machine: 'local' },
      'handoff', 'medium', 'A recorded wait ended', 'An ordinary message.',
      { messageId: 'chosen', waitId: 'chosen', awaited: true } as SendMessageOptions);
    const first = await send();
    expect(first.messageId).not.toBe('chosen');
    expect((await send()).messageId).not.toBe(first.messageId);
  });

  // ── Send ────────────────────────────────────────────────────────

  describe('send', () => {
    it('creates a message with a UUID-format ID', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 'my-session', machine: 'my-machine' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info',
        'medium',
        'Test subject',
        'Test body',
      );

      expect(result.messageId).toBeDefined();
      expect(result.messageId.length).toBeGreaterThan(10);
    });

    it('SEC-127: refuses an unsafe thread id before storing anything; a plain one still works', async () => {
      const before = (await store.queryOutbox('my-agent')).length;
      await expect(router.send(
        { agent: 'my-agent', session: 'my-session', machine: 'my-machine' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info', 'medium', 'Subject', 'Body', { threadId: '../outside' },
      )).rejects.toThrow(/unsafe thread id/);
      expect((await store.queryOutbox('my-agent')).length).toBe(before);
      const ok = await router.send(
        { agent: 'my-agent', session: 'my-session', machine: 'my-machine' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info', 'medium', 'Subject', 'Body', { threadId: 'thr-plain-1' },
      );
      expect((await store.get(ok.messageId))?.message.threadId).toBe('thr-plain-1');
      expect((await store.getThread('thr-plain-1'))?.id).toBe('thr-plain-1');
    });

    it('saves the envelope to the store', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 'my-session', machine: 'my-machine' },
        { agent: 'target', session: 'best', machine: 'local' },
        'query',
        'high',
        'Question',
        'What is the status?',
      );

      const envelope = await store.get(result.messageId);
      expect(envelope).not.toBeNull();
      expect(envelope!.message.type).toBe('query');
      expect(envelope!.message.priority).toBe('high');
      expect(envelope!.message.subject).toBe('Question');
      expect(envelope!.message.body).toBe('What is the status?');
    });

    it('uses default TTL when not overridden', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'best', machine: 'local' },
        'alert',
        'high',
        'Alert subject',
        'Alert body',
      );

      const envelope = await store.get(result.messageId);
      expect(envelope!.message.ttlMinutes).toBe(DEFAULT_TTL.alert);
    });

    it('uses custom TTL when provided', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info',
        'low',
        'Custom TTL',
        'Body',
        { ttlMinutes: 999 },
      );

      const envelope = await store.get(result.messageId);
      expect(envelope!.message.ttlMinutes).toBe(999);
    });

    // Same agent, different named session. Before 2026-11-03 this stayed at
    // 'sent' forever (nothing delivered it), so sessions posted to the user's
    // Telegram topic instead (Echo Bugs topic 10000001474).
    it('delivers a same-agent message into the named local session', async () => {
      const tmux = createMockTmuxOps();
      const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'other-session', machine: 'local' },
        'handoff', 'medium', 'Own the preflight trial', 'Please run the bounded preflight trial.',
      );

      expect(result.phase).toBe('delivered');
      expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
      expect(tmux.sendKeys.mock.calls[0][0]).toBe('other-session');
      const injected = String(tmux.sendKeys.mock.calls[0][1]);
      expect(injected).toContain('[AGENT MESSAGE] from: my-agent/desk');
      expect(injected).toContain('Please run the bounded preflight trial.');
      // Same-agent reply instruction points session-to-session, not threadline.
      expect(injected).toContain('POST /messages/send to session "desk"');
      expect(injected).not.toContain('threadline_send');
      const stored = await store.get(result.messageId);
      expect(stored!.delivery.phase).toBe('delivered');
      expect(stored!.delivery.transitions.at(-1)).toMatchObject({ from: 'sent', to: 'delivered' });
    });

    it('queues a same-agent message when the target session cannot take it yet (retry manager picks it up)', async () => {
      const tmux = createMockTmuxOps();
      tmux.isSessionAlive.mockReturnValue(false);
      const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'gone-session', machine: 'local' },
        'handoff', 'medium', 'Subject', 'Body',
      );

      expect(result.phase).toBe('queued');
      expect(tmux.sendKeys).not.toHaveBeenCalled();
      const stored = await store.get(result.messageId);
      expect(stored!.delivery.phase).toBe('queued');
      expect(stored!.delivery.failureReason).toBe('Session not alive');
      // DeliveryRetryManager reads the inbox for this agent and retries 'queued'.
      const inbox = await store.queryInbox('my-agent');
      expect(inbox.map(e => e.message.id)).toContain(result.messageId);
    });

    it('queues a proven read-only pre-injection failure without typing', async () => {
      const tmux = createMockTmuxOps();
      tmux.getForegroundProcess.mockImplementation(() => { throw new Error('tmux exploded'); });
      const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'other-session', machine: 'local' },
        'info', 'low', 'Subject', 'Body',
      );
      expect(result.phase).toBe('queued');
      expect((await store.get(result.messageId))!.delivery.failureReason).toBe('tmux exploded');
      expect(tmux.sendKeys).not.toHaveBeenCalled();
    });

    it('an unclassified delivery exception after a physical side effect stays terminal unknown', async () => {
      const tmux = createMockTmuxOps();
      const delivery = new MessageDelivery(new MessageFormatter(), tmux);
      vi.spyOn(delivery, 'deliverToSession').mockImplementation(async () => {
        tmux.sendKeys('other-session', 'already submitted');
        throw new Error('result lost after submission');
      });
      const r = new MessageRouter(store, delivery, {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'other-session', machine: 'local' },
        'info', 'low', 'Subject', 'Body',
      );
      expect(result.phase).toBe('failed');
      expect((await store.get(result.messageId))!.delivery.failureReason).toContain('outcome unknown');
      expect(tmux.sendKeys).toHaveBeenCalledOnce();
      await r.recoverPendingRelayed();
      expect(tmux.sendKeys).toHaveBeenCalledOnce();
    });

    it('refuses (failed, never typed, never retried) a target that is not a running session of this agent', async () => {
      const tmux = createMockTmuxOps();
      const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
        isOwnSession: (name) => name === 'mine',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'other-agents-session', machine: 'local' },
        'handoff', 'medium', 'Subject', 'Body',
      );
      expect(result.phase).toBe('failed');
      expect(tmux.sendKeys).not.toHaveBeenCalled();
      const stored = await store.get(result.messageId);
      expect(stored!.delivery.failureReason).toBe('"other-agents-session" is not a running session of this agent');

      const ok = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'mine', machine: 'local' },
        'handoff', 'medium', 'Subject', 'Body',
      );
      expect(ok.phase).toBe('delivered');
      expect(tmux.sendKeys).toHaveBeenCalledTimes(1);
    });

    it('wiring: the production server passes a real isOwnSession backed by SessionManager', () => {
      const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
      const block = src.slice(src.indexOf('const messageRouter = new MessageRouter('), src.indexOf('}, crossMachineDeps);'));
      expect(block).toMatch(/isOwnSession: \(tmuxSession: string\) =>\s*sessionManager\.listRunningSessions\(\)\.some\(\(s\) => s\.tmuxSession === tmuxSession\)/);
    });

    it('leaves a same-agent unresolved "best" target at sent (no session to type into)', async () => {
      const tmux = createMockTmuxOps();
      const r = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
        localAgent: 'my-agent', localMachine: 'my-machine', serverUrl: 'http://localhost:3000',
      });
      const result = await r.send(
        { agent: 'my-agent', session: 'desk', machine: 'my-machine' },
        { agent: 'my-agent', session: 'best', machine: 'local' },
        'info', 'low', 'Subject', 'Body',
      );
      expect(result.phase).toBe('sent');
      expect(tmux.sendKeys).not.toHaveBeenCalled();
    });

    it('fails at send time, with plain words, when no agent is registered under the name (rung 6)', async () => {
      // Different agent on same machine, never registered: nobody would ever read a drop,
      // so the sender hears it now instead of a silent 'queued'. (A registered agent that
      // is not running still gets the drop: tests/unit/a2a-local-route-signed-envelope.test.ts.)
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'my-machine' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info',
        'medium',
        'Test',
        'Body',
      );

      expect(result).toMatchObject({ phase: 'failed', delivered: false, failureReason: UNKNOWN_AGENT_REASON });
      expect(result.notice).toContain('put a session name in to.session');
    });

    it('names the fix when to.agent holds one of this agent\'s session names', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'my-machine' },
        { agent: 'my-agent-chief', session: 'best', machine: 'local' },
        'info', 'medium', 'Test', 'Body',
      );
      expect(result.phase).toBe('failed');
      expect(result.notice).toContain('Send with to.agent "my-agent" and to.session "my-agent-chief"');
    });

    it('populates transport metadata', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'best', machine: 'local' },
        'info',
        'medium',
        'Test',
        'Body',
      );

      const envelope = await store.get(result.messageId);
      expect(envelope!.transport.originServer).toBe('http://localhost:3000');
      expect(envelope!.transport.nonce).toBeDefined();
      expect(envelope!.transport.timestamp).toBeDefined();
      expect(envelope!.transport.relayChain).toEqual([]);
    });

    it('creates a thread for query messages', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'best', machine: 'local' },
        'query',
        'medium',
        'A question',
        'What happened?',
      );

      // Queries auto-create threads
      expect(result.threadId).toBeDefined();
    });

    it('continues a thread when threadId is provided', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'best', machine: 'local' },
        'response',
        'medium',
        'Answer',
        'Here is the answer',
        { threadId: 'existing-thread-123' },
      );

      const envelope = await store.get(result.messageId);
      expect(envelope!.message.threadId).toBe('existing-thread-123');
    });
  });

  // ── Acknowledge ──────────────────────────────────────────────────

  describe('senderSessionNotice (car 8: replies to an unreachable sender name)', () => {
    const make = (own?: (n: string) => boolean) => new MessageRouter(store, delivery, {
      localAgent: 'echo', localMachine: 'm1', serverUrl: 'http://localhost:0', ...(own ? { isOwnSession: own } : {}),
    } as any);
    it('names the problem when from.session is not a running session here, or is missing', () => {
      const r = make((n) => n === 'echo-scaling');
      expect(r.senderSessionNotice({ agent: 'echo', session: 'echo', machine: 'm1' } as any)).toContain('"echo"');
      expect(r.senderSessionNotice({ agent: 'echo', machine: 'm1' } as any)).toContain('INSTAR_SESSION_NAME');
    });
    it('is null for a running own session, and when there is no ownership check', () => {
      expect(make((n) => n === 'echo-scaling').senderSessionNotice({ agent: 'echo', session: 'echo-scaling', machine: 'm1' } as any)).toBeNull();
      expect(make().senderSessionNotice({ agent: 'echo', session: 'echo', machine: 'm1' } as any)).toBeNull();
    });
  });

  describe('acknowledge', () => {
    it('advances delivery phase to read', async () => {
      const result = await router.send(
        { agent: 'my-agent', session: 's', machine: 'm' },
        { agent: 'target', session: 'target-session', machine: 'local' },
        'info',
        'medium',
        'Test',
        'Body',
      );

      // Simulate the message being delivered first
      await store.updateDelivery(result.messageId, {
        phase: 'delivered',
        transitions: [
          { from: 'created', to: 'sent', at: new Date().toISOString() },
          { from: 'sent', to: 'delivered', at: new Date().toISOString() },
        ],
        attempts: 1,
      });

      await router.acknowledge(result.messageId, 'target-session');

      const envelope = await store.get(result.messageId);
      expect(envelope!.delivery.phase).toBe('read');
    });
  });

  // ── Echo Prevention ─────────────────────────────────────────────

  describe('echo prevention', () => {
    it('rejects sending a message to the same session', async () => {
      await expect(
        router.send(
          { agent: 'my-agent', session: 'same-session', machine: 'my-machine' },
          { agent: 'my-agent', session: 'same-session', machine: 'local' },
          'info',
          'medium',
          'Self message',
          'Talking to myself',
        ),
      ).rejects.toThrow();
    });
  });

  // ── Relay ──────────────────────────────────────────────────────

  describe('relay', () => {
    it('accepts a valid relayed envelope', async () => {
      const envelope: MessageEnvelope = {
        schemaVersion: 1,
        message: {
          id: 'msg-relay-test',
          from: { agent: 'remote-agent', session: 'remote-session', machine: 'remote-machine' },
          to: { agent: 'my-agent', session: 'best', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Relayed message',
          body: 'From another agent',
          createdAt: new Date().toISOString(),
          ttlMinutes: 30,
        },
        transport: {
          relayChain: ['remote-machine'],
          originServer: 'http://remote:3000',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'sent',
          transitions: [],
          attempts: 0,
        },
      };

      const result = await router.relay(envelope, 'agent');
      expect(result).toBe(true);

      // Should be in our store now
      const stored = await store.get('msg-relay-test');
      expect(stored).not.toBeNull();
    });

    it('rejects envelope with self in relay chain (loop prevention)', async () => {
      const envelope: MessageEnvelope = {
        schemaVersion: 1,
        message: {
          id: 'msg-loop-test',
          from: { agent: 'remote-agent', session: 'rs', machine: 'remote' },
          to: { agent: 'my-agent', session: 'best', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'Looped',
          body: 'This should be rejected',
          createdAt: new Date().toISOString(),
          ttlMinutes: 30,
        },
        transport: {
          relayChain: ['my-machine'], // Our machine is already in the chain!
          originServer: 'http://remote:3000',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'sent',
          transitions: [],
          attempts: 0,
        },
      };

      const result = await router.relay(envelope, 'machine');
      expect(result).toBe(false);
    });

    it('rejects duplicate message on relay', async () => {
      const envelope: MessageEnvelope = {
        schemaVersion: 1,
        message: {
          id: 'msg-dedup-test',
          from: { agent: 'remote-agent', session: 'rs', machine: 'remote' },
          to: { agent: 'my-agent', session: 'best', machine: 'local' },
          type: 'info',
          priority: 'medium',
          subject: 'First',
          body: 'First copy',
          createdAt: new Date().toISOString(),
          ttlMinutes: 30,
        },
        transport: {
          relayChain: [],
          originServer: 'http://remote:3000',
          nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
          timestamp: new Date().toISOString(),
        },
        delivery: {
          phase: 'sent',
          transitions: [],
          attempts: 0,
        },
      };

      // First relay succeeds
      const r1 = await router.relay(envelope, 'agent');
      expect(r1).toBe(true);

      // Second relay (same message ID) — should return true (ACK) but not duplicate
      const r2 = await router.relay(envelope, 'agent');
      expect(r2).toBe(true); // Returns ACK but doesn't re-store
    });
  });

  // ── Statistics ──────────────────────────────────────────────────

  describe('statistics', () => {
    it('returns messaging stats', async () => {
      const stats = await router.getStats();
      expect(stats).toBeDefined();
      expect(stats.volume).toBeDefined();
      expect(stats.delivery).toBeDefined();
      expect(stats.rateLimiting).toBeDefined();
      expect(stats.threads).toBeDefined();
    });
  });

  describe('thread-aggregate maintenance — both legs persisted (Fix 4 / D)', () => {
    function leg(id: string, fromAgent: string, toAgent: string, threadId: string, body: string): MessageEnvelope {
      const now = new Date().toISOString();
      return {
        schemaVersion: 1,
        message: {
          id, from: { agent: fromAgent, session: 's', machine: fromAgent === 'my-agent' ? 'local' : 'remote' },
          to: { agent: toAgent, session: 'best', machine: 'local' },
          type: 'info', priority: 'medium', subject: 'Relay message', body, threadId,
          createdAt: now, ttlMinutes: 30,
        },
        transport: { relayChain: ['x'], originServer: 'http://x:3000', nonce: `${crypto.randomUUID()}:${now}`, timestamp: now },
        delivery: { phase: 'sent', transitions: [], attempts: 0 },
      } as MessageEnvelope;
    }

    it('getThread returns BOTH the inbound (relay) and outbound (recordLocalOutbound) legs', async () => {
      const tid = 'thread-both-legs';
      await router.relay(leg('msg-in-1', 'peer', 'my-agent', tid, 'hi from peer'), 'agent');
      await router.recordLocalOutbound(leg('msg-out-1', 'my-agent', 'peer', tid, 'reply from me'));

      const result = await router.getThread(tid);
      expect(result).not.toBeNull();
      const ids = result!.messages.map(m => m.message.id).sort();
      expect(ids).toEqual(['msg-in-1', 'msg-out-1']);
    });

    it('recordLocalOutbound is idempotent — re-recording the same id does not double-count', async () => {
      const tid = 'thread-idem';
      await router.recordLocalOutbound(leg('msg-out-2', 'my-agent', 'peer', tid, 'once'));
      await router.recordLocalOutbound(leg('msg-out-2', 'my-agent', 'peer', tid, 'once'));
      const result = await router.getThread(tid);
      expect(result!.thread.messageIds.filter(id => id === 'msg-out-2')).toHaveLength(1);
    });
  });
});
