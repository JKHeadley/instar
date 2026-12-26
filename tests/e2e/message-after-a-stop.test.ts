/**
 * A stop covers the messages that were waiting when it came, and none written after it. Three ways
 * lead to the queue: Telegram read by the server (the line of commands/server.ts), Telegram handed
 * over by the forwarding process (the real route), and the app or Slack (the queue is called by its
 * own function). The queue and its file are real; what it would deliver to is a list.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import ts from 'typescript';
import { LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret } from '../../src/core/LifelineIngressSecret.js';
import { PendingInboundStore } from '../../src/core/PendingInboundStore.js';
import { QueueDrainLoop, type QueueDrainLoopDeps } from '../../src/core/QueueDrainLoop.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DEFAULT_HOLD_FOR_STABILITY_CONFIG, DEFAULT_INBOUND_QUEUE_CONFIG } from '../../src/core/inboundQueueConfig.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const TOPIC = 71, KEY = String(TOPIC), OTHER = '72', TOKEN = 'test-token', CHAT = -1001;

const source = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
const from = source.indexOf('telegram.onSentinelStopCustody = (topicId: number): boolean => {');
const to = source.indexOf('const topic = normalizeStopTopicId(topicId);', from);
if (from < 0 || to < 0) throw new Error('the stop of the server that reads Telegram itself was not found');
const serverLine = ts.transpileModule(`${source.slice(from, to)} return true; };`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

describe('a stop and the messages that wait', () => {
  let dir: string, store: PendingInboundStore, loop: QueueDrainLoop, clock: number, boots: number;
  let delivered: string[], dropped: string[], beforeTyping: (() => Promise<unknown>) | null, marked: Set<string>;

  const serverStarts = () => {
    boots++; marked = new Set();
    store = PendingInboundStore.open('demo', dir);
    loop = new QueueDrainLoop({
      store, selfMachineId: 'demo-machine', holdsLease: () => true, holdVerdict: () => 'deliver',
      qcfg: { ...DEFAULT_INBOUND_QUEUE_CONFIG, enabled: true, dryRun: false, minInterPassMs: 0 }, hcfg: { ...DEFAULT_HOLD_FOR_STABILITY_CONFIG, enabled: true },
      isStopped: (key: string) => marked.has(key), // asked by the queue before this change only
      dispatchInbound: async (msg, handover) => {
        if (!handover.commitReceipt()) return { kind: 'handover-refused' };
        await beforeTyping?.();
        if (handover.stopRecheck()) return { kind: 'stopped-before-inject' };
        delivered.push(msg.messageId);
        return { kind: 'local-delivered' };
      },
      forceReplace: async () => true, clearPisRecord: () => undefined, reportPossiblyNotInjected: () => undefined, log: () => undefined, reportDegradation: () => undefined,
      reportLoss: (items) => { dropped.push(...items.map((i) => i.messageId)); },
      now: () => clock, mono: () => clock, bootSessionId: `boot-${boots}`,
    } as QueueDrainLoopDeps);
    loop.onLeaseAcquired(null);
  };
  const serverStartsAgain = () => { store.close(); clock += 1000; serverStarts(); };
  const waits = (id: string, key = KEY) => {
    clock += 1000;
    expect(loop.enqueueLive({ sessionKey: key, messageId: id, payload: `invented text ${id}`, senderEnvelope: null }, 'test').result).toBe('queued');
  };
  const queueRuns = async () => { clock += 1000; await loop.runDrainPass('test'); };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'message-after-stop-'));
    ProcessIntegrity.reset();
    ProcessIntegrity.initialize('1.2.36', null); // without a version the route answers that the server is still starting
    clock = Date.now(); boots = 0; delivered = []; dropped = []; beforeTyping = null;
    serverStarts();
  });
  afterEach(() => {
    ProcessIntegrity.reset();
    store.close();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'message-after-stop:cleanup' });
  });

  const ways: Record<string, () => Promise<unknown>> = {
    'Telegram, read by the server': async () => {
      const telegram = {} as { onSentinelStopCustody: (topicId: number) => boolean };
      new Function('telegram', '_inboundQueue', '_inboundQueueStop', serverLine)(telegram, loop, (key: string) => { marked.add(key); loop.onOperatorStop(key); });
      telegram.onSentinelStopCustody(TOPIC);
    },
    'Telegram, handed over by the forwarding process': async () => {
      const secret = ensureLifelineIngressSecret(dir);
      const app = express();
      app.use(express.json());
      app.use(createRoutes({
        config: { projectName: 'demo', projectDir: dir, stateDir: dir, port: 0, authToken: TOKEN, sessions: {}, scheduler: {} },
        sessionManager: { listRunningSessions: () => [], killSession: () => true }, sentinel: { decideInboundDisposition: async () => ({ disposition: 'kill', category: 'emergency-stop' }) },
        state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], getCoherenceJournal: () => undefined },
        telegram: {
          onTopicMessage: () => undefined, logInboundMessage: () => undefined, getOwnerUserId: () => undefined, getVerifiedOwner: () => 1,
          matchesStopSource: (chat: number) => chat === CHAT, getSessionForTopic: () => null, onSentinelKillSession: () => true,
          sendToTopic: async (topicId: number) => ({ messageId: 1, topicId }),
        },
        dropWaitingMessages: (key: string) => loop.onOperatorStop(key), startTime: new Date(),
        scheduler: null, relationships: null, feedback: null, dispatches: null, updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
        publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null, triageNurse: null, topicMemory: null, discoveryEvaluator: null,
      } as unknown as RouteContext));
      const answer = await request(app).post('/internal/telegram-forward').set('Authorization', `Bearer ${TOKEN}`)
        .set(LIFELINE_SECRET_HEADER, secret)
        .send({ topicId: TOPIC, text: 'stop everything', forwarded: false, fromUserId: 1, fromUsername: 'demo', fromFirstName: 'Demo', messageId: 99, sourceChatId: CHAT, stopProofVersion: 1, timestamp: new Date().toISOString() });
      expect(answer.body).toMatchObject({ ok: true, sentinel: 'emergency-stop' });
    },
    'the app or Slack': async () => { loop.onOperatorStop(KEY); },
  };

  describe.each(Object.entries(ways))('%s', (_way, personStops) => {
    it('a message that was waiting is dropped and reported, it starts nothing', async () => {
      waits('before');
      await personStops();
      await queueRuns();
      expect(delivered).toEqual([]);
      expect(dropped).toEqual(['before']);
    });

    it('a message written after the stop that has to wait is delivered', async () => {
      await personStops();
      waits('after');
      await queueRuns();
      expect(delivered).toEqual(['after']);
      expect(dropped).toEqual([]);
    });

    it('with one message on each side of the stop only the later one is delivered', async () => {
      waits('before');
      await personStops();
      waits('after');
      await queueRuns();
      expect(delivered).toEqual(['after']);
      expect(dropped).toEqual(['before']);
    });

    it('a stop in the moment before a message is typed keeps it back', async () => {
      waits('before');
      beforeTyping = personStops;
      await queueRuns();
      expect(delivered).toEqual([]);
    });

    it('the same holds when the server is started again in between', async () => {
      waits('before');
      await personStops();
      serverStartsAgain();
      waits('after');
      await queueRuns();
      expect(delivered).toEqual(['after']);
      expect(dropped).toEqual(['before']);
    });

    it('another conversation keeps its waiting message', async () => {
      waits('elsewhere', OTHER);
      await personStops();
      await queueRuns();
      expect(delivered).toEqual(['elsewhere']);
    });
  });

  it('the server hands the queue to the route for forwarded stops', () => {
    expect(source).toContain('dropWaitingMessages: (key) => _inboundQueue?.onOperatorStop(key),');
    expect(fs.readFileSync(path.join(process.cwd(), 'src/server/AgentServer.ts'), 'utf8')).toContain('dropWaitingMessages: options.dropWaitingMessages ?? null,');
  });
});
