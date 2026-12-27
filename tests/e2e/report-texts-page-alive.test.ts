/**
 * The real server: reports sent to this agent are read with the owner's PIN and never with the
 * agent's own token alone. Every report here is invented; no relay is used.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const OPERATION = 'tests/e2e/report-texts-page-alive.test.ts';
const TOKEN = 'made-up-token';
const FP = 'cd'.repeat(16);

describe('reports sent to this agent, on the real server', () => {
  let dir: string; let server: AgentServer; let feedback: { receiveTexts?: boolean };
  const as = (r: request.Test) => r.set('Authorization', `Bearer ${TOKEN}`);
  const read = (body: object) => as(request(server.getApp()).post('/threadline/report-texts/read')).send(body);
  const shown = async () => (await as(request(server.getApp()).get('/threadline/report-texts'))).body;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-page-'));
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    feedback = {};
    const config = {
      projectName: 'report-page', projectDir: dir, stateDir, port: 0, host: '127.0.0.1', version: '0.0.0', authToken: TOKEN, dashboardPin: '000111', feedback,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 60_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir) } as any);
  });
  afterAll(async () => { await server.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OPERATION }); });

  it('the page is offered while receiving is on, and afterwards as long as a record is there', async () => {
    expect(await shown()).toEqual({ show: false });
    feedback.receiveTexts = true;
    expect(await shown()).toEqual({ show: true });
    feedback.receiveTexts = false;
    const { ReportTextInbox } = await import('../../src/threadline/ReportTextInbox.js');
    const wire = await import('../../src/threadline/reportTextWire.js');
    const words = { title: 'An invented title', text: 'An invented wish for a greener button.', use: 'People read it. An AI does not.', aiMayRead: false };
    const taken = new ReportTextInbox(path.join(dir, '.instar')).take(FP, wire.REPORT_TEXT_OP, { reportId: 'fb-00000001-0a1', ...words, digest: wire.approvalDigest(words), type: 'feature', instarVersion: '9.9.9', expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(taken).toMatchObject({ state: 'kept' });
    expect(await shown()).toEqual({ show: true });
  });

  it('the agent token alone, no token and a wrong PIN get no word of it; the PIN does', async () => {
    const none = await request(server.getApp()).post('/threadline/report-texts/read').send({ pin: '000111' });
    expect(none.status).toBe(401);
    for (const body of [{}, { pin: '999999' }]) {
      const r = await read(body);
      expect(r.status).toBe(403);
      expect(r.text).not.toContain('invented');
    }
    const r = await read({ pin: '000111' });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({ more: false, unreadable: 0, texts: [{ from: FP, reportId: 'fb-00000001-0a1', title: 'An invented title', text: 'An invented wish for a greener button.' }] });
  });
});
