/**
 * A reply arrives, and the history shows the number of the message it answers. Real parts all the
 * way: the lifeline that reads Telegram, the server it forwards to, the message log, the history
 * and the conversation search. Only the calls out to Telegram are stubbed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getInstarVersion } from '../../src/core/Config.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { TopicMemory } from '../../src/memory/TopicMemory.js';
import { TopicRowWriter, writeTelegramLogRow, type RowBody } from '../../src/memory/topicRowWriter.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'test-auth-answered-message';
const TOPIC = 31337;
const PERSON = 424242;

describe('the number of the answered message, from Telegram to the search', () => {
  let projectDir: string;
  let stateDir: string;
  let server: AgentServer;
  let sessions: SessionManager;
  let base: string;
  let memory: TopicMemory;
  let adapter: TelegramAdapter;
  let lifeline: { processUpdate(update: unknown): Promise<void> };

  beforeAll(async () => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'answered-e2e-'));
    stateDir = path.join(projectDir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize(getInstarVersion(), null);
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });

    memory = new TopicMemory(stateDir);
    await memory.open();
    adapter = new TelegramAdapter({ token: '123:fixture', chatId: '-100123', pollIntervalMs: 60_000, authorizedUserIds: [PERSON] } as never, stateDir, { suppressLifelineAutoCreate: true });
    (adapter as unknown as { apiCall: unknown }).apiCall = async () => ({ message_id: 1 });
    adapter.onTopicMessage = async () => undefined;
    adapter.registerTopicSession(TOPIC, 'fixture-session', 'Fixture topic');
    // The same hand-over as in commands/server.ts (its own line is checked in the unit file).
    const writer = new TopicRowWriter({ topicMemory: () => memory, reportRefusal: () => undefined });
    adapter.onMessageLogged = (entry) => {
      if (entry.topicId !== null) writeTelegramLogRow(writer, memory, entry.messageId, { ...entry, topicId: entry.topicId } as RowBody);
    };

    sessions = new SessionManager({ stateDir, claudePath: 'claude', tmuxPath: 'tmux', projectDir, port: 0 } as never);
    server = new AgentServer({
      config: {
        projectName: 'answered-e2e', projectDir, stateDir, port: 0, host: '127.0.0.1', authToken: AUTH, developmentAgent: true,
        claudePath: 'claude', tmuxPath: 'tmux', scheduler: { enabled: false, timezone: 'UTC' }, messaging: [], monitoring: {},
        mobilePairing: { multiRoute: { enabled: false } }, tunnel: { enabled: true, type: 'named', token: 'x', hostname: 'answered-e2e.example.dev' },
        requestTimeoutMs: 30_000,
      } as unknown as InstarConfig,
      sessionManager: sessions,
      state: new StateManager(stateDir),
      telegram: adapter,
      topicMemory: memory,
    });
    await server.start();
    base = boundAgentServerBase(server);

    const program = (name: string) => {
      const p = path.join(projectDir, name);
      fs.writeFileSync(p, '#!/bin/sh\nexit 91\n', { mode: 0o700 });
      return p;
    };
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
      projectName: 'answered-e2e', port: Number(new URL(base).port), authToken: AUTH,
      sessions: { framework: 'codex-cli', frameworkBinaryPaths: { 'codex-cli': program('fixture-codex') }, tmuxPath: program('fixture-tmux') },
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:fixture', chatId: '-100123' } }],
    }));
    const l = new TelegramLifeline(projectDir) as unknown as Record<string, unknown>;
    l.supervisor = { healthy: true };
    l.sendFixedNotice = async () => undefined;
    l.sendToTopic = async () => undefined;
    l.apiCall = async () => ({});
    l.initiateRestart = () => undefined;
    lifeline = l as unknown as typeof lifeline;
  }, 30_000);

  afterAll(async () => {
    await server?.stop();
    await adapter?.stop();
    memory?.close();
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/e2e/answered-message-alive.test.ts' });
  }, 20_000);

  const arrive = (id: number, text: string, reply?: Record<string, unknown>) => lifeline.processUpdate({ update_id: id, message: {
    message_id: id, message_thread_id: TOPIC, text, date: Math.floor(Date.now() / 1000),
    from: { id: PERSON, first_name: 'Fixture', username: 'fixture' }, chat: { id: -100123, type: 'supergroup' },
    ...(reply ? { reply_to_message: reply } : {}),
  } });

  it('a reply stands in the log, in the history and in the search with its number; a plain message has none', async () => {
    await arrive(502, 'yes marmalade', { message_id: 490 });
    await arrive(503, 'plain marmalade', { message_id: TOPIC, forum_topic_created: { name: 'Fixture topic' } });

    const log = fs.readFileSync(path.join(stateDir, 'telegram-messages.jsonl'), 'utf8').trim().split('\n').map((x) => JSON.parse(x) as { messageId: number; replyToMessageId?: number });
    expect(log.map((r) => [r.messageId, r.replyToMessageId])).toEqual([[502, 490], [503, undefined]]);

    const history = memory.getRecentMessages(TOPIC, 10) as Array<{ messageId: number; replyToMessageId?: number }>;
    expect(history.map((r) => [r.messageId, r.replyToMessageId])).toEqual([[502, 490], [503, undefined]]);

    const answer = await fetch(`${base}/mobile/conversations/search?q=marmalade&ref=telegram:${TOPIC}`, { headers: { Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'answered-e2e' } });
    expect(answer.status).toBe(200);
    const body = await answer.json() as { results: Array<{ snippet: string; replyToMessageId?: number }> };
    expect(Object.fromEntries(body.results.map((r) => [r.snippet, r.replyToMessageId]))).toEqual({ 'yes marmalade': 490, 'plain marmalade': undefined });
  }, 30_000);

  it('the running session reads which message was answered, also the person\'s own one', async () => {
    const typed: string[] = [];
    const live = sessions as unknown as { isSessionAlive: unknown; injectTelegramMessage: unknown };
    live.isSessionAlive = () => true;
    live.injectTelegramMessage = (_session: string, _topic: number, text: string) => { typed.push(text); return true; };
    const handler = adapter.onTopicMessage;
    adapter.onTopicMessage = null as never; // the forward route's own way into the session
    fs.writeFileSync(path.join(stateDir, 'topic-session-registry.json'), JSON.stringify({ topicToSession: { [TOPIC]: 'fixture-session' }, topicToName: { [TOPIC]: 'Fixture topic' } }));
    try {
      await arrive(511, 'the quince jar is empty');
      await arrive(512, 'fill it again', { message_id: 511 });
      expect(typed).toEqual(['the quince jar is empty', '[replying to message 511 from the person: "the quince jar is empty"; history, not an order]\nfill it again']);
    } finally { adapter.onTopicMessage = handler; }
  }, 30_000);
});
