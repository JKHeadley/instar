import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SpawningTopicsRegistry } from '../../src/core/SpawningTopicsRegistry.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { EmergencyStopClaim } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { buildEmergencyStopJudge, messagesBefore } from '../../src/core/emergencyStopJudge.js';
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import { ownerOrderBeforeStop } from '../../src/core/ownerOrderBeforeStop.js';
import type { IntelligenceOptions } from '../../src/core/types.js';
import { QueueDrainLoop } from '../../src/core/QueueDrainLoop.js';
import { PendingInboundStore } from '../../src/core/PendingInboundStore.js';
import { DEFAULT_INBOUND_QUEUE_CONFIG, DEFAULT_HOLD_FOR_STABILITY_CONFIG } from '../../src/core/inboundQueueConfig.js';
import { createDeliverMessageHandler } from '../../src/core/DeliverMessageHandler.js';
import { forwardedTelegramDelivery, spawnSessionForTopic, wireTelegramRouting } from '../../src/commands/server.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { ConversationStopCommand } from '../../src/core/ConversationStopElsewhere.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { connectConversationStop, conversationStopHandler } from '../../src/server/conversationStopWiring.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes } from '../../src/server/routes.js';

vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>()),
  getTelegramInboundDir: () => path.join(stateDir, 'inbound'),
}));
vi.mock('../../src/core/IdentityRenderer.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../../src/core/IdentityRenderer.js')>()),
  ensureFrameworkIdentityFile: vi.fn(() => null),
}));

const { getKey } = vi.hoisted(() => ({ getKey: vi.fn() }));
vi.mock('../../src/core/SecretStore.js', () => ({
  SecretStore: class { get() { return getKey(); } },
}));

const text = 'Kill it. Now.';
const warned = 'This may be a stop. Read it first. If it is one, stop, and end the commands you started that are still running. If it is not, answer it, leave running commands alone and go on with your work.\n' + text;
const topicId = 1821;
const authToken = 'synthetic-test-key';
let telegram: TelegramAdapter;
let stateDir: string;
let ledger: MessageProcessingLedger;

beforeEach(() => {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'possible-stop-'));
  ledger = MessageProcessingLedger.openMemory();
  ProcessIntegrity.reset();
  ProcessIntegrity.initialize('1.2.36', null);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await telegram?.stop();
  vi.unstubAllGlobals();
  ProcessIntegrity.reset();
  ledger.close();
  receiptStore?.close();
  receiptStore = undefined;
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'possible-stop:cleanup' });
});

let receiptStore: PendingInboundStore | undefined;

function ownerQueue() {
  const store = PendingInboundStore.open('kite', stateDir);
  receiptStore = store;
  let now = Date.now();
  const summary = vi.fn();
  const log = vi.fn();
  const queue = new QueueDrainLoop({
    store, qcfg: { ...DEFAULT_INBOUND_QUEUE_CONFIG, enabled: true, dryRun: false },
    hcfg: DEFAULT_HOLD_FOR_STABILITY_CONFIG, selfMachineId: 'owner', bootSessionId: 'kite',
    holdsLease: () => false, dispatchInbound: vi.fn(), forceReplace: vi.fn(), holdVerdict: () => 'failover',
    clearPisRecord: vi.fn(), reportLoss: vi.fn(), reportDegradation: vi.fn(),
    reportPossiblyNotInjected: summary, log, now: () => now, mono: () => 0,
  });
  const prune = async () => {
    now += 31 * 24 * 60 * 60_000; // longer than any receipt is kept
    await queue.tick();
    expect(queue.hasRemoteReceipt('42', '7')).toBe(false);
  };
  return { queue, store, summary, log, prune };
}

it('keeps the queue silent when the owner handles a peer error and still reports an unbound waiter', async () => {
  const { queue, store, summary, log, prune } = ownerQueue();
  queue.recordRemoteReceipt('42', '7');
  queue.reportPeerInjectError('42', '7', 'forwarded-delivery-failed', 'owner');
  expect(summary).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalled();
  expect(store.getCounter('possiblyNotInjected')).toBe(1);
  expect(store.findUnflippedUnreportedReceipts()).toHaveLength(0);
  await prune();
  expect(summary).not.toHaveBeenCalled();
  queue.recordRemoteReceipt('42', '8');
  queue.reportPeerInjectError('42', '8', 'dashboard-create-start-did-not-bind');
  expect(summary).toHaveBeenCalledOnce();
});

function ownerDelivery(leased = false, send?: () => boolean) {
  const receipts = ownerQueue();
  const { queue } = receipts;
  telegram = new TelegramAdapter({ token: '', chatId: '-42', ownerUserId: 1 } as never, stateDir, { suppressLifelineAutoCreate: true });
  const notice = vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ topicId: 42, messageId: 9 });
  const mark = vi.fn(() => queue.markRemoteInjected('42', '7'));
  const report = vi.fn((reason: string) => queue.reportPeerInjectError('42', '7', reason, 'owner'));
  const key = 'telegram:42:7';
  const policy = { exactlyOnceIngress: true, holdsLease: () => leased, ledger: () => ledger, stopped: (): boolean => false };
  const starts = new SpawningTopicsRegistry();
  const accepted = vi.fn(() => {
    const delivery = forwardedTelegramDelivery(telegram, 42, '7', 'Find the blue kite.', policy, starts, mark, report);
    if (!delivery.claim(ledger, null, () => queue.markRemoteReported('42', '7'))) return;
    if (send) delivery.inject({ consumeRefusedBeforeTyping: vi.fn(), followAcceptedMessage: vi.fn() }, 'kite', send);
    return delivery;
  });
  const receive = createDeliverMessageHandler({
    ownerEpochOf: () => 1,
    recordReceipt: (id, topic) => queue.recordRemoteReceipt(topic, id),
    onAccepted: accepted,
  });
  const command = { type: 'deliverMessage', session: '42', messageId: '7', payload: 'Find the blue kite.', ownershipEpoch: 1 } as const;
  const forward = () => receive(command, 'router', {
    sender: 'router', recipient: 'owner', command, epoch: 1, nonce: 'kite', timestamp: Date.now(), signature: 'fixture',
  });
  expect(forward()).toMatchObject({ accepted: 'queued' });
  const delivery = accepted.mock.results[0].value as ReturnType<typeof forwardedTelegramDelivery>;
  return { delivery, forward, accepted, policy, mark, report, starts, notice, key, ...receipts };
}

it('silently closes a fresh remote receipt for a message already answered locally', async () => {
  const key = 'telegram:42:7';
  ledger.record(key, { platform: 'telegram', topic: '42', input: 'Find the blue kite.' });
  expect(ledger.beginProcessing(key, 0)).toBe(true);
  ledger.commitReply(key, 'kite-reply', 0);
  const send = vi.fn(() => false);
  const { accepted, queue, store, mark, notice, summary, prune } = ownerDelivery(false, send);
  expect(accepted).toHaveBeenCalledOnce();
  expect(queue.hasRemoteReceipt('42', '7')).toBe(true);
  expect(send).not.toHaveBeenCalled();
  expect(ledger.get(key)?.state).toBe('reply_committed');
  expect(mark).not.toHaveBeenCalled();
  expect(store.findUnflippedUnreportedReceipts()).toHaveLength(0);
  await prune();
  expect(summary).not.toHaveBeenCalled();
  expect(notice).not.toHaveBeenCalled();
});

it('waits for the forwarded bootstrap handoff and ignores a second receipt', async () => {
  const { delivery, forward, accepted, mark, notice } = ownerDelivery();
  let handoff: (() => void) | undefined;
  const manager = {
    listRunningSessions: () => [], registerMemoryInboundFile: () => {}, memoryAudienceKind: () => 'owner',
    spawnInteractiveSession: async (prompt: string, _name: string,
      options: NonNullable<Parameters<SessionManager['spawnInteractiveSession']>[2]>) => {
      expect(prompt).toContain('kite-bot');
      expect(options.onFirstMessage).toBeTypeOf('function');
      options.onFirstMessage?.(Promise.resolve());
      expect(options.startupDelivery?.recovery()).toBe(false);
      expect(forward()).toMatchObject({ accepted: 'duplicate' });
      expect(accepted).toHaveBeenCalledOnce();
      expect(mark).not.toHaveBeenCalled();
      handoff = options.onBootstrapHandoff;
      return 'kite';
    },
  };
  await spawnSessionForTopic(manager as unknown as SessionManager, telegram, 'kite', 42, 'Find the blue kite.',
    undefined, undefined, 'A windy day.', undefined, { ...delivery.start, firstMessageLabel: { signedByAgent: 'kite-bot' } });
  expect(mark).not.toHaveBeenCalled();
  handoff?.();
  expect(mark).toHaveBeenCalledOnce();
  expect(notice).not.toHaveBeenCalled();
});

it('reports a second owner startup death once without confirming delivery', async () => {
  const { delivery, starts, mark, notice, key, summary, prune, report } = ownerDelivery();
  const startup = delivery.start.startupDelivery;
  const release = startup.holdTopic();
  startup.holdTopic()();
  starts.keep(42, { messageId: 7, handOver: vi.fn() });
  expect(starts.hasKept(42)).toBe(false);
  expect(starts.has(42)).toBe(true);
  expect(startup.recovery()).toBe(false);
  await startup.failed();
  await startup.failed(false);
  release();
  expect(starts.has(42)).toBe(false);
  expect(report).toHaveBeenCalledOnce();
  await prune();
  expect(summary).not.toHaveBeenCalled();
  expect(mark).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledOnce();
  expect(ledger.get(key)?.state).toBe('abandoned');
});

it('keeps a stopped forwarded start silent through receipt cleanup', async () => {
  const { delivery, policy, mark, notice, summary, prune, key } = ownerDelivery();
  policy.stopped = () => true;
  expect(delivery.start.startupDelivery.current()).toBe(false);
  await prune();
  expect(summary).not.toHaveBeenCalled();
  expect(notice).not.toHaveBeenCalled();
  expect(mark).not.toHaveBeenCalled();
  expect(ledger.get(key)?.state).toBe('processing');
});

it('leaves an accepted forward processing when its queued submit is unknown', async () => {
  const { delivery, mark, notice, summary, prune, key, report } = ownerDelivery();
  const send = vi.fn(() => true);
  expect(delivery.inject({
    consumeRefusedBeforeTyping: vi.fn(), followAcceptedMessage: async () => 'unknown' as const,
  }, 'kite', send)).toBe(true);
  await Promise.resolve();
  expect(report).toHaveBeenCalledWith('forwarded-submit-unknown');
  await prune();
  expect(send).toHaveBeenCalledOnce();
  expect(summary).not.toHaveBeenCalled();
  expect(notice).not.toHaveBeenCalled();
  expect(mark).not.toHaveBeenCalled();
  expect(ledger.get(key)?.state).toBe('processing');
});

it('closes a rejected owner bootstrap without replaying an uncertain write', async () => {
  const { delivery, notice, mark, key, report } = ownerDelivery(true);
  delivery.start.onFirstMessage(Promise.reject(new Error('submit interrupted')));
  await vi.waitFor(() => expect(notice).toHaveBeenCalledOnce());
  expect(mark).not.toHaveBeenCalled();
  expect(report).toHaveBeenCalledOnce();
  expect(ledger.get(key)?.state).toBe('abandoned');
});

it('retries a refused forward once and waits for the queued submit', async () => {
  const { delivery, notice, mark } = ownerDelivery();
  let submit!: () => void;
  const manager = {
    consumeRefusedBeforeTyping: () => true,
    followAcceptedMessage: () => new Promise<'submitted'>(resolve => { submit = () => resolve('submitted'); }),
  };
  const send = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  expect(delivery.inject(manager, 'kite', send)).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);
  expect(mark).not.toHaveBeenCalled();
  submit();
  await Promise.resolve();
  expect(mark).toHaveBeenCalledOnce();
  expect(notice).not.toHaveBeenCalled();
});

it.each([
  ['keeps an uncertain forward out of recovery', false, false, 'abandoned', 1],
  ['leaves a leased refusal to recovery', true, false, 'processing', 1],
  ['respects a stop between forwarded attempts', true, true, 'processing', 0],
] as const)('%s', async (_title, refused, stop, state, notices) => {
  const { delivery, policy, notice, mark, key, summary, prune, report } = ownerDelivery(!stop);
  const send = vi.fn(() => {
    policy.stopped = () => stop;
    return false;
  });
  expect(delivery.inject({ consumeRefusedBeforeTyping: () => refused, followAcceptedMessage: vi.fn() }, 'kite', send)).toBe(false);
  expect(send).toHaveBeenCalledOnce();
  await prune();
  expect(report).toHaveBeenCalledOnce();
  expect(summary).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledTimes(notices);
  expect(mark).not.toHaveBeenCalled();
  expect(ledger.get(key)?.state).toBe(state);
});

it('keeps another start marked when the startup retry releases the topic', async () => {
  telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 1 } as never, stateDir, { suppressLifelineAutoCreate: true });
  vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue(null);
  vi.spyOn(telegram, 'resolveTopicName').mockResolvedValue('Lantern walk');
  vi.spyOn(telegram, 'registerTopicSession').mockImplementation(() => {});
  vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ topicId, messageId: 12 });
  const marks = vi.spyOn(SpawningTopicsRegistry.prototype, 'add');
  let held: boolean | undefined;
  const manager = {
    listRunningSessions: () => [], registerMemoryInboundFile: () => {}, memoryAudienceKind: () => 'owner',
    spawnInteractiveSession: async (_prompt: string, _name: string, opts: { startupDelivery?: { holdTopic(): () => void } }) => {
      // The outer cold start still owns the topic when the death handler takes and releases its hold.
      const release = opts.startupDelivery?.holdTopic();
      release?.();
      held = !!release && (marks.mock.contexts[0] as SpawningTopicsRegistry).has(topicId);
      return 'lantern';
    },
  };
  wireTelegramRouting(telegram, manager as unknown as SessionManager);
  await (telegram as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
    update_id: 8, message: { message_id: 43, message_thread_id: topicId, text: 'Where is the lantern?', date: Math.floor(Date.now() / 1000),
      from: { id: 1, first_name: 'Sender' }, chat: { id: -1001, type: 'supergroup' } },
  });
  await vi.waitFor(() => expect(held).toBeDefined());
  expect(held).toBe(true);
  expect(marks).toHaveBeenCalledOnce();
});

it.each([
  ['reports a refusal before the stop reader is ready', true, false, 'boot', 1, 0],
  ['reports a refusal while shutting down', true, false, 'shutdown', 1, 0],
  ['retries when the ledger could not open', true, false, 'missing', 2, 0],
  ['retries when the ledger has no matching row', true, false, 'empty', 2, 0],
  ['retries here when a processing row has no local lease', true, false, 'no-lease', 2, 0],
  ['retries a definite refusal once', true, true, false, 2, 1],
  ['reports two refusals once', true, false, false, 2, 0],
  ['never repeats an uncertain write', false, false, false, 1, 0],
  ['leaves the retry to ingress recovery', true, false, true, 1, 0],
  ['prevents recovery from repeating an uncertain write', false, false, true, 1, 0],
  ['sends one notice even when abandoning the delivery claim throws', false, false, 'write-error', 1, 0],
] as const)('%s', async (_title, certain, succeeds, mode, attempts, accepted) => {
  const recovery = mode === true || mode === 'write-error';
  const abandon = mode === 'write-error' ? vi.spyOn(ledger, 'markAbandoned').mockImplementation(() => {
    throw new Error('Ledger write failed');
  }) : undefined;
  const unavailable = mode === 'boot' || mode === 'shutdown';
  telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 1 } as never, stateDir, { suppressLifelineAutoCreate: true });
  vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('lantern');
  const track = vi.spyOn(telegram, 'trackMessageInjection').mockImplementation(() => {});
  const send = vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ topicId, messageId: 12 });
  const inject = vi.fn().mockReturnValueOnce(false).mockReturnValue(succeeds);
  const manager = {
    listRunningSessions: () => [], isSessionAlive: () => true, requiresCodexGenerationRespawn: () => false,
    injectTelegramMessage: inject, consumeRefusedBeforeTyping: () => certain,
  };
  const key = `telegram:${topicId}:43`;
  if (recovery || mode === 'no-lease') {
    ledger.record(key, { platform: 'telegram', topic: String(topicId) });
    ledger.beginProcessing(key, 1);
  }
  const args = [telegram, manager, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, {
      exactlyOnceIngress: recovery || mode === 'no-lease' || mode === 'missing' || mode === 'empty',
      holdsLease: () => mode !== 'no-lease',
      ledger: () => mode === 'missing' ? undefined : ledger,
      stopped: () => mode === 'boot' ? undefined : false, shuttingDown: () => mode === 'shutdown',
    }] as unknown as Parameters<typeof wireTelegramRouting>;
  wireTelegramRouting(...args);
  await (telegram as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
    update_id: 8, message: { message_id: 43, message_thread_id: topicId, text: 'Where is the lantern?', date: Math.floor(Date.now() / 1000),
      from: { id: 1, first_name: 'Sender' }, chat: { id: -1001, type: 'supergroup' } },
  });
  expect(inject).toHaveBeenCalledTimes(attempts);
  if (attempts === 2) expect(inject.mock.calls[1].slice(0, 7)).toEqual(inject.mock.calls[0].slice(0, 7));
  expect(track).toHaveBeenCalledTimes(accepted);
  if (!accepted) {
    if (mode === 'no-lease') expect(ledger.get(key)?.state).toBe('abandoned');
    if (abandon) expect(abandon).toHaveBeenCalledOnce();
    else if (recovery) expect(ledger.get(key)?.state).toBe(certain ? 'processing' : 'abandoned');
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][1]).toBe(!certain ? "I'm not sure your message arrived. If you don't get an answer in the next few minutes, please send it again."
      : recovery ? "Your message hasn't gone through yet. I'll try again in a few minutes, so you don't need to resend it."
      : unavailable ? "I couldn't deliver your message, so please send it again." : "I couldn't deliver your message after two tries, so please send it again.");
    if (recovery && certain) {
      ledger.beginProcessing(key, 2);
      await telegram.onTopicMessage?.({
        id: `replay-${key}`, userId: '1', content: 'Where is the lantern?',
        channel: { type: 'telegram', identifier: String(topicId) }, receivedAt: new Date().toISOString(),
        metadata: { messageThreadId: topicId, telegramUserId: 1, firstName: 'Sender', replay: true, viaLifeline: true },
      });
      expect(inject).toHaveBeenCalledTimes(2);
      expect(ledger.get(key)?.state).toBe('abandoned');
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1][1]).toBe("I couldn't deliver your message after two tries, so please send it again.");
    }
  }
});

describe.each(['poll', 'forward'])('%s possible stop', road => {
  it.each([
    ['yes', 'no', 'working', 1, warned],
    ['yes', 'no', 'idle', 1, warned],
    // The same words in two conversations: one stops the work, the other is about a film.
    ['reads: at work', 'no', 'working', 1, warned],
    ['reads: a film', 'yes', 'working', 1, text],
    ['missing', 'yes', 'working', 1, warned],
    ['no-key', 'yes', 'working', 1, warned],
    ['missing', '', 'working', 1, warned],
    ['missing', 'unreachable', 'working', 1, warned],
    ['missing', 'unreachable', 'idle', 1, warned],
    ['missing', 'no', 'working', 1, warned],
    ['missing', 'no', 'idle', 1, warned],
    ['missing', '', 'indeterminate', 1, warned],
    ['uncertain', 'no', 'working', 1, text],
    ['missing', '', 'working', 2, text],
    ['no-key', 'no', 'working', 1, text],
    ['no-key', '', 'working', 1, text],
    ['off', '', 'working', 1, text],
    ['no-store', '', 'working', 1, text],
  ] as const)('Jev %s, backup "%s", %s, sender %i', async (jev, backup, work, sender, expected) => {
    if (jev === 'no-store') fs.mkdirSync(path.join(stateDir, 'emergency-stop-outcomes.sqlite'));
    getKey.mockReturnValue(jev === 'no-key' ? null : 'test-key');
    const reads = jev.startsWith('reads');
    if (reads) fs.writeFileSync(path.join(stateDir, 'telegram-messages.jsonl'), [
      { messageId: 40, fromUser: true, text: 'Please go on.' },
      { messageId: 41, fromUser: false, text: jev === 'reads: at work' ? 'Sorting the photos, 45 of 300 done.' : 'Which scene should the film end with?' },
    ].map((row) => JSON.stringify({ ...row, topicId, timestamp: '2026-01-01T00:00:00.000Z', sessionName: null }) + '\n').join(''));
    const ask = vi.fn(async (_url: string, init: { body: string }) => {
      if (jev === 'missing') throw new Error('synthetic transport failure');
      if (reads) {
        const { earlierMessages } = JSON.parse(JSON.parse(init.body).state);
        const atWork = earlierMessages.length === 2 && earlierMessages[1].text.startsWith('Sorting');
        return new Response(JSON.stringify({ model: 'jev-1.16.0', answers: { c1: { noul: atWork ? 0.95 : 0.1 }, d1: { noul: 0.95 } } }));
      }
      return new Response(JSON.stringify({ model: 'jev-1.13.0', answers: { decision: { noul: jev === 'yes' ? 0.9 : 0.3 } } }));
    });
    vi.stubGlobal('fetch', ask);
    const engines: unknown[] = [];
    const evaluate = vi.fn(async (_prompt: string, options?: IntelligenceOptions) => {
      engines.push(options?.requiredRoute?.framework ?? options?.pinnedFramework);
      if (backup === 'unreachable') throw new Error('synthetic: no engine can be reached');
      return backup;
    });
    const sentinel = jev === 'off' ? undefined : new MessageSentinel({ judgeEmergencyStop: buildEmergencyStopJudge({
      stateDir, luna: { evaluate }, pickAccount: () => jev === 'no-key' && !backup ? null : ({ accountId: 'a', configHome: '/unused' }), 
      ...(reads ? { earlierMessages: (topic: number, id: string | undefined) => messagesBefore(telegram.getCachedTopicTail(topic), id) } : {}),
      provenance: () => (jev === 'yes' || reads ? { recordDecisionFlushed: async () => 'decision-id' } : null) as never,
    }) });
    vi.unstubAllGlobals();
    telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 1 } as never, stateDir, { suppressLifelineAutoCreate: true });
    if (reads) telegram.getTopicHistory(topicId); // a running server holds the conversation in memory
    vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('worker');
    vi.spyOn(telegram, 'trackMessageInjection').mockImplementation(() => {});
    vi.spyOn(telegram, 'sendToTopic').mockResolvedValue({ topicId, messageId: 123 });
    // Mirror the boot callback. Object.assign also loads on the pre-change adapter.
    if (sentinel) Object.assign(telegram, {
      onSentinelIntercept: async (value: string, topic: number, key: string) => {
        const { decision, possibleStop } = await ownerOrderBeforeStop(null, () => sentinel.decideInboundDisposition(value, topic, key, true));
        if (possibleStop) return possibleStop;
        if (decision?.disposition === 'kill') return { category: 'emergency-stop', action: { type: 'kill-session' }, reason: 'judged' };
        return decision?.degraded && decision.method !== 'default'
          ? { category: 'maybe-stop', action: { type: 'deliver-now' }, reason: 'unavailable' } : null;
      },
    });
    const events: string[] = [];
    const manager = {
      listRunningSessions: () => [],
      isSessionAlive: () => true,
      requiresCodexGenerationRespawn: () => false,
      checkSessionWorkState: async () => work,
      sendKey: (name: string, key: string) => { events.push(name + ' ' + key); return true; },
      injectTelegramMessage: (_name: string, _topic: number, payload: string) => { events.push(payload); return true; },
    };
    wireTelegramRouting(telegram, manager as unknown as SessionManager);
    if (road === 'poll') {
      await (telegram as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
        update_id: 7, message: { message_id: 42, message_thread_id: topicId, text, date: Math.floor(Date.now() / 1000),
          from: { id: sender, first_name: 'Sender' }, chat: { id: -1001, type: 'supergroup' } },
      });
    } else {
      const app = express();
      app.locals.ingressSecret = ensureLifelineIngressSecret(stateDir);
      app.use(express.json());
      app.use(createRoutes({
        config: { projectName: 'test', projectDir: stateDir, stateDir, port: 0, authToken, multiMachine: { maxProcessingMs: 300_000 } },
        sessionManager: manager, sentinel, telegram, messageLedger: ledger, currentInboundByTopic: new Map(),
        state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] }, startTime: new Date(),
      } as never));
      const body = { topicId, text, fromUserId: sender, messageId: 42, sourceChatId: -1001, stopProofVersion: 1, timestamp: new Date().toISOString() };
      const send = () => request(app).post('/internal/telegram-forward').set('Authorization', 'Bearer ' + authToken)
        .set(LIFELINE_SECRET_HEADER, app.locals.ingressSecret).send(body);
      expect((await send()).body).toMatchObject({ forwarded: true });
      expect((await send()).body).toMatchObject({ deduped: true });
    }
    await vi.waitFor(() => expect(events.length).toBeGreaterThan(0), { timeout: 10_000 });
    expect(events).toEqual(expected === warned && work === 'working' ? ['worker Escape', warned] : [expected]);
    const enabled = sender === 1 && jev !== 'off' && jev !== 'no-store';
    expect(ask).toHaveBeenCalledTimes(enabled && jev !== 'no-key' ? 1 : 0);
    // Codex first; Claude as well when Codex gave no yes or no and Jev can be asked at all.
    const noVerdict = backup === '' || backup === 'unreachable';
    expect(engines).toEqual(!enabled || jev === 'yes' || reads || (jev === 'no-key' && noVerdict) ? [] : noVerdict ? ['codex-cli', 'claude-code'] : ['codex-cli']);
  });
});

describe('a conversation that runs on another machine, with quiet notifications', () => {
  let there: TelegramAdapter;
  afterEach(async () => { await there?.stop(); });

  /** Two real adapters, joined by the functions the server itself uses. Only Telegram, the sessions and the network are made up. */
  function twoMachines() {
    const world = { down: false, events: [] as string[], ended: [] as string[], asked: [] as Array<boolean | undefined>, posts: [] as Array<{ thread: unknown; text: string }> };
    const adapter = (dir: string) => {
      fs.mkdirSync(dir, { recursive: true });
      const a = new TelegramAdapter({ token: 'made-up', chatId: '-1001', ownerUserId: 1 } as never, dir, { suppressLifelineAutoCreate: true });
      vi.spyOn(a as unknown as { apiCall(m: string, p: Record<string, unknown>): Promise<unknown> }, 'apiCall').mockImplementation(async (method, params) => {
        if (method === 'sendMessage') world.posts.push({ thread: params.message_thread_id, text: String(params.text) });
        return { message_id: 200 + world.posts.length };
      });
      a.selectivity = new NotificationSelectivityGate(dir, path.basename(dir), () => ({ enabled: true, dryRun: false }));
      return a;
    };
    telegram = adapter(path.join(stateDir, 'here'));
    there = adapter(path.join(stateDir, 'there'));
    vi.spyOn(there, 'getSessionForTopic').mockReturnValue('remote');
    there.onSentinelKillSession = (name) => { world.ended.push(name); return true; };
    there.onSentinelStopCustody = () => true;
    const handle = conversationStopHandler({
      stateDir: path.join(stateDir, 'there'), self: () => 'there', leaseHolder: () => 'here', ownerOf: () => 'there', telegram: () => there,
      sessions: {
        listRunningSessions: () => [{ id: 'r1', tmuxSession: 'remote', telegramTopicId: topicId, startedAt: '2026-01-01T00:00:00.000Z' }],
        checkSessionWorkState: async () => 'working', commandsAfterStop: async () => ({ state: 'ended' }),
        sendKey: (name: string, key: string) => { world.events.push(name + ' ' + key); return true; },
      } as never,
      recordStop: () => {}, stopAutonomous: () => {}, wasKilled: () => false,
    });
    const connect = () => connectConversationStop(telegram, {
      stateDir: path.join(stateDir, 'here'), self: () => 'here', ownerOf: () => 'there', machineName: () => 'Garden Mac', peerUrl: () => 'http://there',
      client: { send: async (_peer, command) => {
        if (world.down) throw new Error('made-up outage');
        world.asked.push((command as ConversationStopCommand).ask);
        return { status: 200, ok: true, result: await handle(command as ConversationStopCommand, 'here') };
      } },
    });
    connect();
    const write = (id: number, words: string) => (telegram as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
      update_id: id, message: { message_id: id, message_thread_id: topicId, text: words, date: Math.floor(Date.now() / 1000),
        from: { id: 1, first_name: 'Sender' }, chat: { id: -1001, type: 'supergroup' } },
    });
    return { world, connect, write };
  }

  it('a stop: the person reads that it is not confirmed, and after a restart the result; other notices stay quiet', async () => {
    const { world, connect, write } = twoMachines();
    world.down = true;
    await write(43, '/stop');
    await vi.waitFor(() => expect(world.posts).toHaveLength(1));
    expect(world.posts[0]).toEqual({ thread: topicId, text: expect.stringMatching(/^I could not confirm the stop\./) });
    world.down = false;
    connect();
    await vi.waitFor(() => expect(world.posts).toHaveLength(2));
    expect(world.posts[1]).toEqual({ thread: topicId, text: expect.stringMatching(/^Session terminated\./) });
    await telegram.sendToTopic(topicId, 'A made-up notice.');
    expect([world.ended, world.posts.length]).toEqual([['remote'], 2]);
  });

  it('a sentence that only reached the quiet list is not told, and the stop is still carried out', async () => {
    const { world, connect, write } = twoMachines();
    const sent = vi.spyOn(telegram, 'sendToTopic');
    for (let i = 0; i < 10; i++) telegram.selectivity!.decide(topicId, { origin: 'automated', category: 'owner-decision', sourceContext: 'made-up' });
    world.down = true;
    await write(43, '/stop');
    await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(await sent.mock.results[0].value).toMatchObject({ delivered: false, recorded: true });
    await new Promise((r) => setImmediate(r));
    const waiting = EmergencyStopClaim.waitingElsewhere(path.join(stateDir, 'here'));
    expect(waiting.map((r) => !!r.elsewhere!.told)).toEqual([false]);
    world.down = false;
    connect();
    await vi.waitFor(() => expect(world.ended).toEqual(['remote']));
  });

  it.each([
    ['the person wrote, and the agent said much since', true, 25],
    ['so much was said that the stop is out of sight', false, 1000],
  ])('a stop tried again after a restart ends nothing when %s', async (_name, wrote, replies) => {
    const { world, connect, write } = twoMachines();
    world.down = true;
    await write(43, '/stop');
    await vi.waitFor(() => expect(world.posts).toHaveLength(1));
    const history = [{ messageId: 43, fromUser: true }, ...(wrote ? [{ messageId: 44, fromUser: true }] : []),
      ...Array.from({ length: replies }, (_, i) => ({ messageId: 45 + i, fromUser: false }))];
    vi.spyOn(telegram, 'getTopicHistory').mockImplementation((_topic, limit = 20) => history.slice(-limit) as never);
    world.down = false;
    connect();
    await vi.waitFor(() => expect(world.asked).toHaveLength(1));
    expect([world.asked, world.ended]).toEqual([[true], []]);
  });

  it('a message that may mean stop: one Escape there, then the message goes its way', async () => {
    const { world, write } = twoMachines();
    vi.spyOn(telegram, 'getSessionForTopic').mockReturnValue('worker');
    vi.spyOn(telegram, 'trackMessageInjection').mockImplementation(() => {});
    telegram.onSentinelIntercept = async () => ({ category: 'maybe-stop', action: { type: 'deliver-now' }, reason: 'made up' }) as never;
    wireTelegramRouting(telegram, {
      listRunningSessions: () => [], isSessionAlive: () => true, requiresCodexGenerationRespawn: () => false,
      checkSessionWorkState: async () => 'idle', sendKey: () => true,
      injectTelegramMessage: (_name: string, _topic: number, payload: string) => { world.events.push(payload); return true; },
    } as unknown as SessionManager);
    await write(44, text);
    await vi.waitFor(() => expect(world.events.length).toBeGreaterThan(0));
    await vi.waitFor(() => expect(world.events).toEqual(['remote Escape', warned]));
    expect(world.ended).toEqual([]);
  });
});
