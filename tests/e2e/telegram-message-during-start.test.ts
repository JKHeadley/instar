/** A message that arrives while its conversation's session is starting reaches that session: once, in order, after the first. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { SpawningTopicsRegistry } from '../../src/core/SpawningTopicsRegistry.js';
import { PendingInjectStore, sweepPendingInjects } from '../../src/core/PendingInjectStore.js';
import { wireTelegramRouting, isStartupReply } from '../../src/commands/server.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { Message } from '../../src/core/types.js';
import { deliverMaybeStop, maybeStopText } from '../../src/core/maybeStop.js';
import { SESSION_HISTORY_MESSAGE_CHARS } from '../../src/memory/TopicMemory.js';
import { RESPAWN_COLLISION_NOTICE } from '../../src/messaging/ColdStartFallbackReply.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const fixture = vi.hoisted(() => ({ dir: '' }));
vi.mock('../../src/messaging/shared/telegramInboundFiles.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/messaging/shared/telegramInboundFiles.js')>()),
  getTelegramInboundDir: () => path.join(fixture.dir, 'inbound'),
}));
vi.mock('../../src/core/IdentityRenderer.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/core/IdentityRenderer.js')>(),
  ensureFrameworkIdentityFile: vi.fn(() => null),
}));

const topicId = 2723;
const STARTING = 'Session is still starting up — please wait a moment.';
let telegram: TelegramAdapter;
/** Sessions by name; `pending` = its own first message is not typed yet. */
let sessions: Map<string, { alive: boolean; pending: boolean }>;
/** What each session got, in order: the message it was started with, then what was typed. */
let got: Array<[session: string, text: string]>;
let starts: Array<{ prompt: string; ready: () => void; fail: () => void }>;
let said: string[];
let registered: string | null;

beforeEach(() => {
  fixture.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'during-start-'));
  fs.mkdirSync(path.join(fixture.dir, 'inbound'));
  sessions = new Map(); got = []; starts = []; said = []; registered = null;
  telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 1 } as never, fixture.dir, { suppressLifelineAutoCreate: true });
  vi.spyOn(telegram, 'getSessionForTopic').mockImplementation(() => registered);
  vi.spyOn(telegram, 'registerTopicSession').mockImplementation((_topic: number, name: string) => { registered = name; });
  vi.spyOn(telegram, 'resolveTopicName').mockResolvedValue('Lantern walk');
  vi.spyOn(telegram, 'sendToTopic').mockImplementation(async (_topic: number, text: string) => { said.push(text); return { topicId, messageId: 900 + said.length }; });
});
afterEach(async () => {
  await telegram.stop();
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(fixture.dir, { recursive: true, force: true, operation: 'during-start:cleanup' });
});

type HoldTopic = (mode?: 'retry') => () => void;

function wire(paneText = '', capture?: (hold: HoldTopic) => void, startupPending = () => false) {
  const manager = {
    listRunningSessions: () => [],
    isSessionAlive: (name: string) => sessions.get(name)?.alive === true,
    isFirstMessagePending: (name: string) => sessions.get(name)?.pending === true,
    isStartupDeliveryPending: startupPending,
    requiresCodexGenerationRespawn: () => false,
    checkSessionWorkState: async () => 'idle',
    captureOutput: () => paneText,
    clearSessionFrameworkCache: () => {},
    registerMemoryInboundFile: () => {},
    memoryAudienceKind: () => 'owner',
    sendKey: () => true,
    injectTelegramMessage: (name: string, _topic: number, text: string) => { got.push([name, text]); return true; },
    spawnInteractiveSession: (prompt: string, _name: string, options: { startupDelivery?: { holdTopic: HoldTopic } }) => new Promise<string>((resolve, reject) => {
      if (options.startupDelivery) capture?.(options.startupDelivery.holdTopic);
      const name = `lantern-${starts.length + 1}`;
      const file = /Read (\S+) —/.exec(prompt)?.[1];
      starts.push({
        prompt: file ? fs.readFileSync(file, 'utf8') : prompt,
        ready: () => { sessions.set(name, { alive: true, pending: true }); resolve(name); },
        fail: () => reject(new Error('the invented program did not start')),
      });
    }),
  };
  wireTelegramRouting(telegram, manager as unknown as SessionManager);
  return manager;
}

const write = (messageId: number, text: string): Promise<void> => (telegram as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate({
  update_id: messageId, message: { message_id: messageId, message_thread_id: topicId, text, date: Math.floor(Date.now() / 1000),
    from: { id: 1, first_name: 'Mira' }, chat: { id: -1001, type: 'supergroup' } },
});
const started = (n: number) => vi.waitFor(() => expect(starts).toHaveLength(n), { timeout: 10_000 });
/** Long enough for a hand-over that must not happen to show itself. */
const settle = () => new Promise((r) => setTimeout(r, 600)); // fixed-wait-ok: proves that no second message follows

describe('a message during the start of a session', () => {
  it.each([
    ['no session yet', null, ''],
    ['a session that ended', 'old', ''],
    ['a conversation that got too long', 'old', 'conversation too long'],
  ] as const)('%s: two messages reach the new session once, in order, after its own first message', async (_place, old, pane) => {
    registered = old;
    wire(pane);
    await write(1, 'Which lantern is blue?');
    await started(1);
    await write(2, 'And which one is green?');
    await write(3, 'The red one can stay.');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    await settle();
    expect(got).toEqual([]); // its own first message is not typed yet
    sessions.get('lantern-1')!.pending = false;
    await vi.waitFor(() => expect(got).toEqual([['lantern-1', 'And which one is green?'], ['lantern-1', 'The red one can stay.']]), { timeout: 10_000 });
    await settle();
    expect(got).toHaveLength(2);
    expect(starts).toHaveLength(1);
    expect(said.filter((t) => t === STARTING)).toHaveLength(1); // once for a start, not once for each message
    expect(said).not.toContain(RESPAWN_COLLISION_NOTICE);
  });

  it('keeps the original message number during the retry and hands over later arrivals in order', async () => {
    let hold: HoldTopic | undefined;
    wire('', start => { hold = start; });
    const route = telegram.onTopicMessage!;
    let first!: Message;
    telegram.onTopicMessage = async (message, tap) => { first ??= message; return route(message, tap); };
    await write(1, 'First lantern');
    await started(1);
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    expect(hold).toBeDefined();
    sessions.get('lantern-1')!.alive = false;
    const marks = vi.spyOn(SpawningTopicsRegistry.prototype, 'add');
    const release = hold!('retry');
    expect(marks).toHaveBeenCalledWith(topicId, 1, 'retry');
    // A second copy reaches the router while the replacement owns the original.
    await route(first);
    await write(2, 'Second lantern');
    await write(3, 'Third lantern');
    expect(got).toEqual([]);
    expect(starts).toHaveLength(1);
    sessions.set('lantern-1', { alive: true, pending: true });
    release();
    await settle();
    expect(got).toEqual([]);
    sessions.get('lantern-1')!.pending = false;
    await vi.waitFor(() => expect(got).toEqual([
      ['lantern-1', 'Second lantern'], ['lantern-1', 'Third lantern'],
    ]), { timeout: 10_000 });
    await settle();
    expect(got).toHaveLength(2);
    expect(starts).toHaveLength(1);
  });

  it.each([
    ['reports an interrupted start after a sender follow-up and an automatic notice', false],
    ['skips the interrupted start notice after an agent reply', true],
  ] as const)('%s', async (_title, answered) => {
    const store = new PendingInjectStore(fixture.dir);
    const now = Date.now();
    store.record({ tmuxSession: 'lantern', initialMessage: 'Which lantern?', telegramTopicId: topicId,
      createdAt: new Date(now - 4000).toISOString(), retryPending: true, doNotReplay: true });
    telegram.logInboundMessage({ topicId, messageId: 2, text: 'The one by the gate.', timestamp: new Date(now - 3000).toISOString() });
    const destination = { chatId: '-1001', threadId: topicId };
    telegram.logRecoveredOriginMessage({ ...destination, messageId: 3, acceptedAt: now - 2000,
      producerKind: 'automation', text: 'The lantern inventory is updating.' });
    if (answered) telegram.logRecoveredOriginMessage({ ...destination, messageId: 4, acceptedAt: now - 1000,
      producerKind: 'session', text: 'The blue lantern is by the gate.' });
    const history = telegram.getTopicHistory(topicId);
    expect(history.map(row => row.provenance)).toEqual(answered ? ['user', 'automation', 'agent'] : ['user', 'automation']);
    const notice = vi.fn(async (_topic: number, _since: string) => {});
    const result = await sweepPendingInjects(store, {
      sessionAlive: () => false, reportLoss: vi.fn(), redeliver: vi.fn(), interruptedRetry: notice,
      topicHistory: topic => telegram.getTopicHistory(topic).filter(isStartupReply),
    });
    expect(result.deadSession).toEqual(['lantern']);
    expect(notice).toHaveBeenCalledTimes(answered ? 0 : 1);
    expect(store.list().records).toEqual([]);
  });

  it('waits for a delayed retry after a dead start and hands the kept message over once', async () => {
    let hold: HoldTopic | undefined;
    let pending = true;
    const manager = wire('', start => { hold = start; }, () => pending);
    await write(1, 'First lantern');
    await started(1);
    await write(2, 'Second lantern');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.alive = false;
    await new Promise(resolve => setTimeout(resolve, 1000)); // fixed-wait-ok: allow four handover polls before the retry
    // Finish any competing start before failing so its handover cannot reach the next fixture.
    if (starts.length > 1 || !hold) {
      pending = false;
      if (starts[1]) {
        starts[1].ready();
        sessions.get('lantern-2')!.pending = false;
        await vi.waitFor(() => expect(registered).toBe('lantern-2'));
      } else {
        sessions.set('lantern-1', { alive: true, pending: false });
      }
      await settle();
      expect(starts).toHaveLength(1);
      expect(hold).toBeDefined();
      return;
    }
    const release = hold('retry');
    pending = false;
    const retry = manager.spawnInteractiveSession(starts[0].prompt, 'lantern', {});
    starts[1].ready();
    registered = await retry;
    await settle();
    expect(got).toEqual([]);
    sessions.get(registered)!.pending = false;
    release();
    await vi.waitFor(() => expect(got).toEqual([['lantern-2', 'Second lantern']]), { timeout: 10_000 });
    await settle();
    expect(starts).toHaveLength(2);
    expect(got).toHaveLength(1);
  });

  it('only types the message missing from the original history after a retry', async () => {
    let named!: (name: string) => void;
    vi.mocked(telegram.resolveTopicName).mockReturnValueOnce(new Promise(r => { named = r; }));
    vi.spyOn(telegram, 'getTopicName').mockReturnValue(null as never);
    let hold: HoldTopic | undefined;
    wire('', start => { hold = start; });
    const first = write(1, 'First lantern');
    await vi.waitFor(() => expect(telegram.resolveTopicName).toHaveBeenCalled());
    await write(2, 'Second lantern');
    named('Lantern walk');
    await first;
    await started(1);
    expect(starts[0].prompt).toContain('Second lantern');
    await write(3, 'Third lantern');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.alive = false;
    // Even without a retry hook, let the original handover drain before asserting.
    const release = hold?.('retry');
    sessions.set('lantern-1', { alive: true, pending: false });
    release?.();
    await vi.waitFor(() => expect(got).toContainEqual(['lantern-1', 'Third lantern']), { timeout: 10_000 });
    await settle();
    expect(hold).toBeDefined();
    expect(got).toEqual([['lantern-1', 'Third lantern']]);
  });

  it('a message that arrives while the kept ones are being handed over goes behind them', async () => {
    wire();
    await write(1, 'Which lantern is blue?');
    await started(1);
    await write(2, 'second');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    await write(3, 'third');
    expect(got).toEqual([]);
    sessions.get('lantern-1')!.pending = false;
    await vi.waitFor(() => expect(got.map(([, t]) => t)).toEqual(['second', 'third']), { timeout: 10_000 });
  });

  it('what the history of the start holds in full is not typed again; the same words in another message are', async () => {
    let named!: (name: string) => void;
    vi.mocked(telegram.resolveTopicName).mockReturnValueOnce(new Promise((r) => { named = r; }));
    vi.spyOn(telegram, 'getTopicName').mockReturnValue(null as never);
    wire();
    const long = 'x'.repeat(SESSION_HISTORY_MESSAGE_CHARS + 1);
    const first = write(1, 'Which lantern is blue?');
    await vi.waitFor(() => expect(telegram.resolveTopicName).toHaveBeenCalled());
    await write(2, 'Bring matches.');
    await write(3, long);
    named('Lantern walk');
    await first;
    await started(1);
    expect(starts[0].prompt).toContain('Bring matches.');
    await write(4, 'Bring matches.');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.pending = false;
    await vi.waitFor(() => expect(got.map(([, t]) => t)).toEqual([long, 'Bring matches.']), { timeout: 10_000 });
    await settle();
    expect(got).toHaveLength(2);
  });

  it('a message that is more than its own words is typed although the history holds them', async () => {
    let named!: (name: string) => void;
    vi.mocked(telegram.resolveTopicName).mockReturnValueOnce(new Promise((r) => { named = r; }));
    vi.spyOn(telegram, 'getTopicName').mockReturnValue(null as never);
    wire();
    const route = telegram.onTopicMessage!;
    let mark: (message: Message) => void = () => {};
    telegram.onTopicMessage = async (message, tap) => { mark(message); return route(message, tap); };
    const first = write(1, 'Which lantern is blue?');
    await vi.waitFor(() => expect(telegram.resolveTopicName).toHaveBeenCalled());
    await write(2, 'Bring matches.');
    let warned = '';
    mark = (message) => { deliverMaybeStop(message); warned = maybeStopText(message, message.content); };
    await write(3, 'Hold on, leave it.');
    mark = (message) => { message.metadata = { ...message.metadata, replyToText: 'Shall I light it?' }; };
    await write(4, 'Yes, that one.');
    mark = (message) => { message.metadata = { ...message.metadata, ledgerSignedByAgent: 'north' }; };
    await write(5, 'The wind is calm.');
    mark = () => {};
    named('Lantern walk');
    await first;
    await started(1);
    for (const words of ['Bring matches.', 'Hold on, leave it.', 'Yes, that one.', 'The wind is calm.']) expect(starts[0].prompt).toContain(words);
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.pending = false;
    await vi.waitFor(() => expect(got.map(([, t]) => t)).toEqual([warned, '[replying to your earlier message: "Shall I light it?"]\nYes, that one.', 'The wind is calm.']), { timeout: 10_000 });
    expect(warned).not.toBe('Hold on, leave it.');
    await settle();
    expect(got).toHaveLength(3);
  });

  it('a start that fails keeps both: the first of them starts the session again, the other follows', async () => {
    wire();
    await write(1, 'Which lantern is blue?');
    await started(1);
    await write(2, 'And which one is green?');
    await write(3, 'The red one can stay.');
    starts[0].fail();
    await started(2);
    expect(starts[1].prompt).toContain('And which one is green?');
    expect(got).toEqual([]);
    starts[1].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-2'));
    sessions.get('lantern-2')!.pending = false;
    // The history of the second start was read after both had arrived, so it holds the last one.
    await settle();
    expect(starts[1].prompt).toContain('The red one can stay.');
    expect(got).toEqual([]);
    expect(starts).toHaveLength(2);
    expect(said.length).toBeGreaterThan(2); // the failed start was said as before
  });

  it('a session that dies before its first message is typed: the kept message starts the next one at once', async () => {
    wire();
    await write(1, 'Which lantern is blue?');
    await started(1);
    await write(2, 'And which one is green?');
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.alive = false; // its first message stays pending
    await started(2);
    expect(starts[1].prompt).toContain('And which one is green?');
    expect(got).toEqual([]);
  });

  it.each([['a tapped answer', true, {}], ['an app message', 'app', {}], ['the repeat of the server', false, { replay: true }]] as const)('%s is not kept', async (_who, tap, metadata) => {
    wire();
    await write(1, 'Which lantern is blue?');
    await started(1);
    const outcome = await telegram.onTopicMessage!({
      id: 'tg-2', userId: '1', content: 'Green.', channel: { type: 'telegram', identifier: String(topicId) }, receivedAt: new Date().toISOString(),
      metadata: { messageThreadId: topicId, telegramUserId: 1, firstName: 'Mira', ...metadata },
    } as Message, tap);
    expect(outcome).toBe(tap ? 'failed' : undefined);
    starts[0].ready();
    await vi.waitFor(() => expect(registered).toBe('lantern-1'));
    sessions.get('lantern-1')!.pending = false;
    await settle();
    expect(got).toEqual([]);
  });
});
