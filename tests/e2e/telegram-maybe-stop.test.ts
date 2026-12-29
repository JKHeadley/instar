import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { MessageProcessingLedger } from '../../src/messaging/MessageProcessingLedger.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { buildEmergencyStopJudge } from '../../src/core/emergencyStopJudge.js';
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import { ownerOrderBeforeStop } from '../../src/core/ownerOrderBeforeStop.js';
import type { IntelligenceOptions } from '../../src/core/types.js';
import { wireTelegramRouting } from '../../src/commands/server.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes } from '../../src/server/routes.js';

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
  SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'possible-stop:cleanup' });
});

describe.each(['poll', 'forward'])('%s possible stop', road => {
  it.each([
    ['yes', 'no', 'working', 1, warned],
    ['yes', 'no', 'idle', 1, warned],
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
    const ask = vi.fn(async () => {
      if (jev === 'missing') throw new Error('synthetic transport failure');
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
      stateDir, luna: { evaluate }, pickAccount: () => jev === 'no-key' && !backup ? null : ({ accountId: 'a', configHome: '/unused' }), provenance: () => (jev === 'yes' ? { recordDecisionFlushed: async () => 'decision-id' } : null) as never,
    }) });
    vi.unstubAllGlobals();
    telegram = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 1 } as never, stateDir, { suppressLifelineAutoCreate: true });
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
    expect(engines).toEqual(!enabled || jev === 'yes' || (jev === 'no-key' && noVerdict) ? [] : noVerdict ? ['codex-cli', 'claude-code'] : ['codex-cli']);
  });
});
