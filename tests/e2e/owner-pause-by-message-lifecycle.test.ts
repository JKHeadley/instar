// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * E2E lifecycle: the owner writes "Please pause the Garden Planner project" in ANOTHER conversation
 * (docs/specs/cos-owner-pause-record.md §3.2b). A real booted AgentServer, the real Telegram adapter with its real log,
 * the real source check and a real ChiefOfStaffLoop: the project is paused, its work is ended, and the conversation they
 * wrote in goes on. The same sentence forwarded from someone else does nothing. Telegram itself is never reached.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { AspInboundClassifier } from '../../src/core/AspInboundClassifier.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, type ChiefOfStaffLoopDeps } from '../../src/core/ChiefOfStaffLoop.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, foldBindingState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'test-e2e-owner-pause';
const OWNER = 4242;
const CHAT = -100123;
const GARDEN = 71;
const KITES = 72;

describe('the owner pauses a project from another conversation, end to end', () => {
  let dir: string; let server: AgentServer; let secret: string;
  const entries: UnionEntry[] = []; const ended: string[] = []; const told: string[] = []; const routed: string[] = [];
  const killed: string[] = []; const judge = vi.fn(async () => ({ disposition: 'kill', category: 'emergency-stop', reason: 'judged' }));
  let id = 500;
  const forward = (text: string, forwarded = false) => request(server.getApp()).post('/internal/telegram-forward')
    .set({ Authorization: `Bearer ${AUTH}`, [LIFELINE_SECRET_HEADER]: secret })
    .send({ topicId: KITES, text, forwarded, fromUserId: OWNER, fromUsername: 'o', fromFirstName: 'Owner', messageId: ++id, sourceChatId: CHAT, stopProofVersion: 1, timestamp: new Date().toISOString() });
  const paused = () => !!foldBindingState(entries).get(`telegram:${GARDEN}`)?.pausedBy;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-pause-e2e-'));
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    // The source check knows the owner by name from here.
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'e2e', threadline: { ownerName: 'Owner' } }));
    ProcessIntegrity.reset(); ProcessIntegrity.initialize('0.0.0', null);
    secret = ensureLifelineIngressSecret(stateDir)!;

    const telegram = new TelegramAdapter({ token: 'test-token-123', chatId: String(CHAT), pollIntervalMs: 100, ownerUserId: OWNER, authorizedUserIds: [OWNER] } as never, stateDir);
    vi.spyOn(telegram as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall').mockImplementation(async () => ({ ok: true, message_id: 1 }));
    telegram.registerTopicSession(GARDEN, 'garden-session', 'Garden Planner');
    telegram.registerTopicSession(KITES, 'kite-session', 'Kite Club');
    telegram.onTopicMessage = ((m: { content: string }) => { routed.push(m.content); }) as never;
    telegram.onSentinelKillSession = ((name: string) => { killed.push(name); return true; }) as never;
    // As the server does: every logged message gets its verdict on who wrote it.
    const classifier = new AspInboundClassifier({ ledgerPath: path.join(stateDir, 'asp-classifications.jsonl'), resolvePublicKey: () => null, onlyRecordTagged: false });
    telegram.onMessageLogged = ((e: { fromUser: boolean }) => { if (e.fromUser) classifier.classify(e as never); }) as never;
    // The log holds an earlier line: a search for later words must reach behind the order.
    telegram.logInboundMessage({ messageId: 1, topicId: KITES, text: 'hello', telegramUserId: OWNER, forwarded: false, timestamp: new Date(Date.now() - 60_000).toISOString() });

    let clock = 1; let seq = 0;
    const emit = (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => {
      const hlc: HlcTimestamp = { physical: ++clock, logical: 0, node: 'm1' };
      const data = build(hlc, 'm1'); const v = data && chiefOfStaffRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} });
      if (!v) return { outcome: 'dropped' };
      entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm1' }, origin: 'm1' });
      return { outcome: 'emitted', seq: ++seq };
    };
    const names = () => telegram.getAllTopicMappings().flatMap((m) => (m.topicName ? [{ key: `telegram:${m.topicId}`, name: m.topicName }] : []));
    const loop = new ChiefOfStaffLoop({
      now: () => Date.now(), machineId: 'm1', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
      journal: { emit, loadUnion: () => entries.slice(), readDashboard: async () => ({ complete: entries.slice(), recent: entries.slice() }), awaitDurable: async () => {} },
      verifyRenewal: () => false, gather: async () => { throw new Error('not exercised here'); }, judge: async () => null,
      protocol: { claim: async () => ({ outcome: 'rejected', reason: 'e2e' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => false },
      projectTitle: () => 'Garden Planner', mirrorInitiativeStatus: () => {}, sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => 'x', localHour: () => 8,
      pauseAsk: {
        receivesCallbacks: () => true, asksEnabled: () => true, ownerName: () => 'Owner', olderMachines: () => [], conversationName: () => 'Garden Planner',
        store: { load: () => ({}), save: () => {} }, send: async () => { throw new Error('nobody is asked'); },
        conversations: names, loggedAt: (conversation: string, messageId: string) => telegram.searchLog({ topicId: Number(conversation), messageId: Number(messageId), limit: 1 })[0]?.timestamp ?? null,
        endWork: (key: string) => { ended.push(key); return 'ended'; }, tell: async (key: string, text: string) => { told.push(`${key} ${text}`); return true; },
      },
    } as unknown as ChiefOfStaffLoopDeps);
    emit(`binding:telegram:${GARDEN}`, buildBindingPut({ conversationKey: `telegram:${GARDEN}`, goal: 'Plan the garden', checkCadenceHours: 24, doneDefinition: [{ id: 'd', kind: 'judgment', text: 'done' }], linked: { repos: [], branches: [], domains: [] }, confirmedBy: 'owner', confirmedAt: '2026-11-01T00:00:00.000Z' } as never) as never);

    const config = {
      projectName: 'e2e', projectDir: dir, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.0.0', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: { promptGate: { ownerId: OWNER } }, updates: {},
    } as unknown as InstarConfig;
    server = new AgentServer({
      config, state: new StateManager(stateDir), telegram, chiefOfStaffLoop: loop, sentinel: { decideInboundDisposition: judge } as never,
      sessionManager: { listRunningSessions: () => [], getSession: () => null, getCachedRunningSessions: () => ({ count: 0, sessions: [] }) } as never,
    });
    await server.start();
  }, 30_000);

  afterAll(async () => {
    await server?.stop();
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/owner-pause-by-message-lifecycle.test.ts' });
  }, 15_000);

  it('a forwarded sentence pauses nothing', async () => {
    expect((await forward('Please pause the Garden Planner project', true)).status).toBe(200);
    expect([paused(), ended, told]).toEqual([false, [], []]);
  });

  it('a project only mentioned beside a judged stop: nothing is entered or ended, and the message arrives', async () => {
    expect((await forward('STOP, you are deleting the Garden Planner folder!')).status).toBe(200);
    expect([paused(), ended, killed, judge.mock.calls.length]).toEqual([false, [], [], 1]);
    expect(routed.at(-1)).toContain('STOP, you are deleting the Garden Planner folder!');
  });

  it('their own sentence pauses the project, ends its work, and this conversation goes on', async () => {
    const asked = judge.mock.calls.length;
    expect((await forward('Please pause the Garden Planner project')).status).toBe(200);
    expect([paused(), ended, killed, judge.mock.calls.length]).toEqual([true, [`telegram:${GARDEN}`], [], asked]);
    expect(told[0]).toMatch(new RegExp(`^telegram:${KITES} Garden Planner is paused, as you wrote`));
    expect(routed.at(-1)).toContain('Please pause the Garden Planner project');
  });
});
