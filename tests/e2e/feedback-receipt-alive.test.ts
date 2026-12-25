// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 "feature is alive": a booted AgentServer answers POST /feedback with a receipt that names
 * the report number and the running version together, and stores the same two values on disk.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'test-e2e-feedback-receipt';

describe('feedback receipt E2E', () => {
  let tmpDir: string;
  let feedbackFile: string;
  let server: AgentServer;

  beforeAll(async () => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-receipt-e2e-')));
    const stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    feedbackFile = path.join(stateDir, 'feedback.json');
    // Forwarding off: nothing leaves the test.
    const feedbackConfig = { enabled: false, webhookUrl: '', feedbackFile };
    ProcessIntegrity.initialize('1.3.1944', null);
    server = new AgentServer({
      config: {
        projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
        requestTimeoutMs: 10000, version: '0.0.0',
        sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
        scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
        messaging: [], monitoring: {}, updates: {}, feedback: feedbackConfig,
      } as unknown as InstarConfig,
      sessionManager: { listRunningSessions: () => [], getSession: () => null, getRunningSessionPanePids: () => [] } as never,
      state: new StateManager(stateDir),
      feedback: new FeedbackManager(feedbackConfig),
    });
    await server.start();
  });

  afterAll(async () => {
    await server.stop();
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/feedback-receipt-alive.test.ts' });
  });

  it('answers with the number and the running version, and stores both', async () => {
    const res = await request(server.getApp()).post('/feedback').set({ Authorization: `Bearer ${AUTH}` }).send({
      type: 'bug', title: 'Alive receipt', description: 'A booted server names the affected version on the receipt.',
      source: { kind: 'agent' },
    });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/^Report fb-[0-9a-f-]+, filed on Instar 1\.3\.1944\./);
    const stored = JSON.parse(fs.readFileSync(feedbackFile, 'utf-8')) as Array<{ id: string; instarVersion: string }>;
    expect(stored.find((f) => f.id === res.body.id)?.instarVersion).toBe('1.3.1944');
  });
});
