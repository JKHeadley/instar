// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type express from 'express';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { installDecisionQualityRecorder } from '../../src/core/DecisionQualityRecorderImpl.js';

const AUTH = 'test-e2e-sibling-reach';
const MINI = 'm-mini';
const SELF = 'm-studio';
const FOUR = ['fern@example.org', 'oak@example.org', 'pear@example.org', 'elm@example.org'];

describe('Local outbound review on a paired server', () => {
  const prompts: string[] = [];
  let tmpDir: string;
  let server: AgentServer;
  let app: express.Express;
  let peer: http.Server;
  let peerUrl: string;
  const peerHits: string[] = [];

  beforeAll(async () => {
    installDecisionQualityRecorder({ isRecordingLive: () => true } as never);
    peer = http.createServer((req, res) => {
      peerHits.push(req.url ?? '');
      res.setHeader('Content-Type', 'application/json');
      if (req.headers.authorization !== `Bearer ${AUTH}`) { res.statusCode = 401; res.end('{}'); return; }
      if (req.url === '/subscription-pool') {
        res.end(JSON.stringify({ enabled: true, machineId: MINI, accounts: FOUR.map((e, i) => ({ id: `a${i}`, email: e, provider: 'anthropic', status: 'active', loginCheck: 'ok' })) }));
      } else if (req.url === '/playwright-profiles?view=accounts') {
        res.end(JSON.stringify({ machineId: MINI, view: 'accounts', profiles: [{ id: 'p', accounts: FOUR.map((e) => ({ service: 'google', identity: e, owner: 'operator', lastAsserted: true, lastVerifiedAt: new Date().toISOString() })) }] }));
      } else { res.statusCode = 404; res.end('{}'); }
    });
    await new Promise<void>((r) => peer.listen(0, '127.0.0.1', () => r()));
    peerUrl = `http://127.0.0.1:${(peer.address() as import('node:net').AddressInfo).port}`;

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sibling-reach-e2e-'));
    const stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    const config = {
      projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {},
    } as unknown as InstarConfig;

    server = new AgentServer({
      config,
      sessionManager: { listRunningSessions: () => [], getSession: () => null, clearInjectionTracker: () => {}, on: () => {} } as any,
      state: new StateManager(stateDir),
      telegram: { sendToTopic: async () => ({ ok: true }) } as any,
      meshSelfId: SELF,
      resolvePeerUrls: () => [{ machineId: MINI, url: peerUrl, kind: 'lan' as never }],
      listPoolMachines: () => [{ machineId: SELF }, { machineId: MINI, nickname: 'Mac Mini' }],
      messagingToneGate: new MessagingToneGate({
        evaluate: async (prompt: string) => {
          prompts.push(prompt);
          return JSON.stringify({ pass: false, rule: 'B21_USER_TASK_SUBSTITUTION', issue: 'a procedure', suggestion: 'use the available account' });
        },
      } as never),
    } as any);
    await server.start();
    app = server.getApp();
  }, 120_000);

  afterAll(async () => {
    await server?.stop();
    await new Promise<void>((r) => peer.close(() => r()));
    installDecisionQualityRecorder(null);
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/sibling-machine-reach-lifecycle.test.ts' });
  });

  it('keeps explicit account lookup available and evaluates the reply locally', async () => {
    const pool = await request(app).get('/subscription-pool?scope=pool').set('Authorization', `Bearer ${AUTH}`);
    expect(pool.status).toBe(200);
    expect(pool.body.scope).toBe('pool');
    const reply = await request(app).post('/telegram/reply/812').set('Authorization', `Bearer ${AUTH}`)
      .send({ text: 'Please sign in to the garden portal to renew the membership.' });
    expect(reply.status).toBe(422);
    expect(reply.body.error).toBe('tone-gate-advisory');
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain('=== OTHER MACHINES');
    expect(peerHits).not.toContain('/playwright-profiles?view=accounts');
    expect(pool.body).not.toHaveProperty('siblingReach');
  });
});
