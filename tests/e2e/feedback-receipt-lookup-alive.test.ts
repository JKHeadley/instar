// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 "feature is alive": a booted development agent answers GET /feedback/:id from its own list
 * AND from the maintainers' intake it runs, through the production wiring of both. The example is the
 * real case behind this route: a report received long ago that has left the capped local list.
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

const AUTH = 'test-e2e-feedback-receipt-lookup';

describe('feedback receipt lookup E2E', () => {
  let tmpDir: string;
  let intakeFile: string;
  let server: AgentServer;
  const get = (id: string) => request(server.getApp()).get(`/feedback/${id}`).set({ Authorization: `Bearer ${AUTH}` });

  beforeAll(async () => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'feedback-lookup-e2e-')));
    const stateDir = path.join(tmpDir, '.instar');
    const storeDir = path.join(stateDir, 'state', 'feedback-factory', 'store');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.mkdirSync(storeDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e' }));
    intakeFile = path.join(storeDir, 'feedback.jsonl');
    fs.writeFileSync(intakeFile, JSON.stringify({ feedbackId: 'fb-135e3043-add', title: 'The lead does not stay', description: 'a sufficiently long description', type: 'bug', status: 'processing', instarVersion: '1.3.1944', sourceIp: '203.0.113.1', receivedAt: '2026-11-21T09:54:18Z' }) + '\n');
    const feedbackFile = path.join(stateDir, 'feedback.json');
    const base = { type: 'bug', description: 'Details', agentName: 'e2e', instarVersion: '1.3.2000', nodeVersion: 'v24.0.0', os: 'darwin arm64', submittedAt: '2026-12-01T00:00:00Z' };
    fs.writeFileSync(feedbackFile, JSON.stringify([{ ...base, id: 'fb-aaaaaaaa-aaa', title: 'Waiting report', forwarded: false }]));
    // Sending is switched off: nothing leaves the test.
    const feedbackConfig = { enabled: false, webhookUrl: '', feedbackFile };
    server = new AgentServer({
      config: {
        projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, developmentAgent: true,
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
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/feedback-receipt-lookup-alive.test.ts' });
  });

  it('finds a received report that is no longer in the local list, and claims no fix without a running version', async () => {
    ProcessIntegrity.reset();
    const res = await get('FB-135e3043-ADD');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 'fb-135e3043-add', instarVersion: '1.3.1944', storage: { state: 'not-in-list' }, delivery: { state: 'received' }, fix: { state: 'not-confirmed' } });
    expect(JSON.stringify(res.body)).not.toContain('203.0.113.1');
  });

  it('says which version fixed it, from the release notes installed beside the server', async () => {
    const pkg = path.join(tmpDir, 'package.json');
    const install = (version: string) => fs.writeFileSync(pkg, JSON.stringify({ name: 'instar', version }));
    try {
      install('1.3.1951');
      ProcessIntegrity.initialize('1.3.1951', pkg);
      expect((await get('fb-135e3043-add')).body.fix.state).toBe('not-confirmed');
      install('1.3.2471'); // an update lands on disk while 1.3.1951 keeps running
      expect((await get('fb-135e3043-add')).body.fix).toMatchObject({ state: 'starts-with-restart', text: expect.stringContaining('The fix is installed (Instar 1.3.1952') });
      ProcessIntegrity.initialize('1.3.2471', pkg); // the restart
      expect((await get('fb-135e3043-add')).body.fix).toEqual({ state: 'fixed-here', text: 'Fixed in Instar 1.3.1952, according to its release note. This machine runs 1.3.2471, which includes it.' });
      expect((await get('fb-aaaaaaaa-aaa')).body.fix.state).toBe('not-confirmed');
    } finally {
      ProcessIntegrity.reset();
    }
  });

  it('finds a report in the local list that was never delivered', async () => {
    const res = await get('fb-aaaaaaaa-aaa');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ instarVersion: '1.3.2000', storage: { state: 'stored-here' }, delivery: { state: 'off' }, fix: { state: 'not-confirmed' } });
  });

  it('sees a report another process received after the boot', async () => {
    fs.appendFileSync(intakeFile, JSON.stringify({ feedbackId: 'fb-bbbbbbbb-bbb', title: 'Later report', description: 'a sufficiently long description', type: 'bug', status: 'unprocessed', instarVersion: '1.3.2100' }) + '\n');
    const res = await get('fb-bbbbbbbb-bbb');
    expect(res.status).toBe(200);
    expect(res.body.instarVersion).toBe('1.3.2100');
  });

  it('never says "not found" while received rows are still unread', async () => {
    const row = (id: string) => JSON.stringify({ feedbackId: id, title: 'Many reports', description: 'a sufficiently long description', type: 'bug', status: 'unprocessed' }) + '\n';
    const many = Array.from({ length: 600 }, (_, i) => row(`fb-cccccccc-${String(i).padStart(3, '0')}`)).join('');
    fs.appendFileSync(intakeFile, many + row('fb-dddddddd-ddd'));
    const first = await get('fb-dddddddd-ddd');
    expect(first.status).toBe(503);
    expect(first.body.error).toBe('intake-unreadable');
    expect((await get('fb-dddddddd-ddd')).status).toBe(200);
    expect((await get('fb-eeeeeeee-eee')).status).toBe(404);
  });

  it('says "try again" when the received reports cannot be read, and still answers from the local list', async () => {
    fs.truncateSync(intakeFile, 0); // the store refuses a file shorter than what it already read
    const res = await get('fb-eeeeeeee-eee');
    expect(res.status).toBe(503);
    expect(res.body.message).toContain('Try again');
    const stored = await get('fb-aaaaaaaa-aaa');
    expect(stored.status).toBe(200);
    expect(stored.body.delivery.state).toBe('off');
  });

  it('refuses a caller without the token', async () => {
    expect((await request(server.getApp()).get('/feedback/fb-135e3043-add')).status).toBe(401);
  });
});
