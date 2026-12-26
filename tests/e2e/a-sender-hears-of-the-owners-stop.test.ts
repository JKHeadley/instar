/**
 * Through the real server and its route: another session writes to a conversation the owner
 * stopped. The answer says so, and nothing is started. Sessions and the start are made up.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { MessageRouter } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { resolveSessionTarget } from '../../src/messaging/sessionAddressResolver.js';
import { MessageWaker, OperatorStopTimes, type WakeSession } from '../../src/messaging/wakeForMessage.js';
import { createMockSessionManager } from '../helpers/setup.js';

const TOKEN = 'test-token', HOUR = 60 * 60_000;

describe('POST /messages/send to a conversation without a session', () => {
  let dir: string, server: AgentServer, store: MessageStore, stops: OperatorStopTimes, starts: string[];

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-stop-'));
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    starts = [];
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    const sessions: WakeSession[] = [{
      id: 'old', name: 'part', tmuxSession: 'demo-part', telegramTopicId: 71, status: 'completed',
      startedAt: ago(3 * HOUR), endedAt: ago(HOUR), endedReason: 'sentinel-complete',
    }];
    stops = new OperatorStopTimes(path.join(stateDir, 'state', 'stops.json'));
    const waker = new MessageWaker({
      file: path.join(stateDir, 'state', 'wakes.json'), prefix: 'demo', sessions: () => sessions,
      machineStartMs: () => 0, serverUptimeMs: () => HOUR, project: () => ({ paused: false, closed: false }),
      lastStop: (t) => stops.lastStop(t), operatorWroteAt: () => 0, places: () => ({ max: 40, running: 1 }), tellChief: () => undefined,
      start: () => async (key) => { starts.push(key); return { started: true, reason: 'made up' }; },
    });
    store = new MessageStore(path.join(stateDir, 'messages'));
    await store.initialize();
    const router = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), {
      getForegroundProcess: () => 'bash', isSessionAlive: () => false, hasActiveHumanInput: () => false, sendKeys: () => false,
    }), {
      localAgent: 'demo', localMachine: 'here', serverUrl: 'http://localhost:0', isOwnSession: () => true, waker,
      resolveSession: (target, asOf) => resolveSessionTarget(target, { sessions, prefix: 'demo', asOf, sessionNameForTopic: () => null, isStandingDown: () => false }),
    });
    const config = {
      projectName: 'demo', projectDir: dir, stateDir, port: 0, authToken: TOKEN, requestTimeoutMs: 5000, version: '0.0.1',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {}, users: [],
    } as unknown as InstarConfig;
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state: new StateManager(stateDir), messageRouter: router });
    await server.start();
  });
  afterEach(async () => {
    await server.stop();
    await store.destroy();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/a-sender-hears-of-the-owners-stop.test.ts' });
  });

  const send = () => request(server.getApp()).post('/messages/send').set('Authorization', `Bearer ${TOKEN}`).send({
    from: { agent: 'demo', session: 'demo-sender', machine: 'here' }, to: { agent: 'demo', session: 'demo-part', machine: 'local' },
    type: 'handoff', priority: 'medium', subject: 'A made-up question', body: 'Made-up text',
  });

  it('says that the owner stopped it and when, and starts nothing', async () => {
    stops.record(71);
    const answer = await send();
    expect(answer.status).toBe(201);
    expect(answer.body.notice).toMatch(/The owner stopped this conversation at \d\d:\d\d\. Do not open another session for it; send again after they have written there\. The server will retry/);
    expect(starts).toEqual([]);
  });

  it('says nothing of a stop when there was none', async () => {
    const answer = await send();
    expect(answer.status).toBe(201);
    expect(answer.body.notice).toContain('has not been delivered');
    expect(answer.body.notice).not.toContain('The owner stopped');
    expect(starts).toEqual([]);
  });
});
