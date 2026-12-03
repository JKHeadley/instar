/**
 * Integration test — Scope Coherence API routes.
 *
 * Tests the HTTP API for scope coherence tracking:
 * - GET /scope-coherence — machine summary, or per-session detail with ?sessionId=
 * - POST /scope-coherence/record — record tool actions for one session
 * - GET /scope-coherence/check — read-only checkpoint evaluation for one session
 * - POST /scope-coherence/reset — reset one session (no machine-wide reset)
 * - GET /context/active-job — active job context
 *
 * Per session: docs/specs/scope-coherence-per-session.md.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import {
  createTempProject,
  createMockSessionManager,
} from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';
import fs from 'node:fs';
import path from 'node:path';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('Scope Coherence API routes', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  const AUTH_TOKEN = 'test-auth-scope';

  beforeAll(async () => {
    project = createTempProject();
    mockSM = createMockSessionManager();

    const config: InstarConfig = {
      projectName: 'test-scope-project',
      projectDir: project.dir,
      stateDir: project.stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      requestTimeoutMs: 5000,
      version: '0.9.11',
      sessions: {
        claudePath: '/usr/bin/echo',
        maxSessions: 3,
        defaultMaxDurationMinutes: 30,
        protectedSessions: [],
        monitorIntervalMs: 5000,
      },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [],
      monitoring: {},
      updates: {},
      users: [],
    };

    // An abandoned session, idle 3 days, seeded BEFORE start: the start-up sweep must remove it.
    const localDir = path.join(project.stateDir, 'state', 'scope-coherence', 'local');
    fs.mkdirSync(localDir, { recursive: true });
    const stale = path.join(localDir, `${sessionKey('abandoned')}.json`);
    fs.writeFileSync(stale, JSON.stringify({ version: 2, implementationDepth: 7, lastActivity: new Date().toISOString() }));
    const old = new Date(Date.now() - 3 * 24 * 3600 * 1000);
    fs.utimesSync(stale, old, old);

    // This server's start-up sweep is under test, so opt in (the sweep is off under VITEST otherwise).
    process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST = '1';
    server = new AgentServer({
      config,
      sessionManager: mockSM as any,
      state: project.state,
    });

    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    delete process.env.INSTAR_SCOPE_SWEEP_UNDER_TEST;
    await server.stop();
    project.cleanup();
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  const SID = 'route-session-A';
  const record = (sid: unknown, toolName: string, toolInput: Record<string, unknown>) =>
    request(app).post('/scope-coherence/record').set(auth()).send({ sessionId: sid, toolName, toolInput });

  describe('GET /scope-coherence', () => {
    it('returns the machine summary shape without sessionId', async () => {
      const res = await request(app).get('/scope-coherence').set(auth());
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ version: 2, scope: 'machine', resolver: 'local' });
      expect(typeof res.body.truncated).toBe('boolean');
      expect(res.body.counters).toHaveProperty('evictions');
      expect(Array.isArray(res.body.sessions)).toBe(true);
    });

    it('returns exists:false defaults for an unknown session', async () => {
      const res = await request(app).get('/scope-coherence').query({ sessionId: 'never-seen' }).set(auth());
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ exists: false, implementationDepth: 0, sessionStart: null, resetAt: null, lastCheckpointPrompt: null, checkpointsDismissed: 0 });
    });

    it('rejects an over-length sessionId (1,025 bytes)', async () => {
      const res = await request(app).get('/scope-coherence').query({ sessionId: 'x'.repeat(1025) }).set(auth());
      expect(res.status).toBe(400);
    });

    it('rejects an array sessionId', async () => {
      const res = await request(app).get('/scope-coherence?sessionId=a&sessionId=b').set(auth());
      expect(res.status).toBe(400);
    });

    it('the start-up sweep removed the 3-day-idle session without any request', async () => {
      const stale = path.join(project.stateDir, 'state', 'scope-coherence', 'local', `${sessionKey('abandoned')}.json`);
      for (let i = 0; i < 40 && fs.existsSync(stale); i++) await new Promise(r => setTimeout(r, 50));
      expect(fs.existsSync(stale)).toBe(false);
    });
  });

  describe('POST /scope-coherence/record', () => {
    it('records an Edit action and increments depth for that session only', async () => {
      const res = await record(SID, 'Edit', { file_path: 'src/test.ts' });
      expect(res.status).toBe(200);
      expect(res.body.implementationDepth).toBe(1);
      expect(res.body.exists).toBe(true);
      const other = await request(app).get('/scope-coherence').query({ sessionId: 'route-session-B' }).set(auth());
      expect(other.body.exists).toBe(false);
    });

    it('returns 400 when toolName is missing', async () => {
      const res = await request(app).post('/scope-coherence/record').set(auth()).send({ sessionId: SID, toolInput: {} });
      expect(res.status).toBe(400);
    });

    it('returns 400 without a sessionId, or with an object sessionId', async () => {
      expect((await record(undefined, 'Edit', {})).status).toBe(400);
      expect((await record({ a: 1 }, 'Edit', {})).status).toBe(400);
    });

    it('reduces depth when recording a scope doc Read', async () => {
      for (let i = 0; i < 12; i++) await record(SID, 'Edit', { file_path: `src/f${i}.ts` });
      const res = await record(SID, 'Read', { file_path: 'docs/specs/MY-SPEC.md' });
      expect(res.body.implementationDepth).toBe(3); // 13 - 10
    });

    it('a document read for a session with no file writes nothing', async () => {
      const res = await record('reader-only', 'Read', { file_path: 'docs/specs/MY-SPEC.md' });
      expect(res.status).toBe(200);
      expect(res.body.exists).toBe(false);
    });
  });

  describe('GET /scope-coherence/check', () => {
    it('returns trigger=false when below threshold', async () => {
      const res = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(res.status).toBe(200);
      expect(res.body.trigger).toBe(false);
      expect(res.body.skipReason).toBe('below_threshold');
    });

    it('returns 400 without a sessionId', async () => {
      const res = await request(app).get('/scope-coherence/check').set(auth());
      expect(res.status).toBe(400);
    });

    it('returns jobContext=null when no active job', async () => {
      const res = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(res.body.jobContext).toBeNull();
    });
  });

  describe('POST /scope-coherence/reset', () => {
    it('resets one session and leaves another', async () => {
      await record('route-session-B', 'Edit', { file_path: 'src/b.ts' });
      const res = await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      expect(res.status).toBe(200);
      const a = await request(app).get('/scope-coherence').query({ sessionId: SID }).set(auth());
      const b = await request(app).get('/scope-coherence').query({ sessionId: 'route-session-B' }).set(auth());
      expect(a.body.implementationDepth).toBe(0);
      expect(a.body.resetAt).toBeTruthy();
      expect(a.body.lastActivity).toBeTruthy();
      expect(b.body.implementationDepth).toBe(1);
    });

    it('a reset of a session with no files creates none', async () => {
      const res = await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: 'no-files-yet' });
      expect(res.status).toBe(200);
      expect(res.body.files).toEqual({ collector: false, checkpoint: false });
      const d = await request(app).get('/scope-coherence').query({ sessionId: 'no-files-yet' }).set(auth());
      expect(d.body.exists).toBe(false);
    });

    it('a bare reset gets 400, and so does a body with all', async () => {
      expect((await request(app).post('/scope-coherence/reset').set(auth()).send({})).status).toBe(400);
      expect((await request(app).post('/scope-coherence/reset').set(auth()).send({ all: true })).status).toBe(400);
      expect((await request(app).post('/scope-coherence/reset').set(auth()).send({ all: true, sessionId: SID })).status).toBe(400);
    });

    it('requires auth', async () => {
      const res = await request(app).post('/scope-coherence/reset').send({ sessionId: SID });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /context/active-job', () => {
    it('returns active=false when no job is running', async () => {
      const res = await request(app).get('/context/active-job').set(auth());
      expect(res.status).toBe(200);
      expect(res.body.active).toBe(false);
    });

    it('returns job info when a job is active', async () => {
      // Write active-job state directly
      project.state.set('active-job', {
        slug: 'test-job',
        name: 'Test Job',
        description: 'A test job for scope checking',
        priority: 'medium',
        sessionName: 'test-session-abc',
        triggeredBy: 'cron',
        startedAt: new Date().toISOString(),
      });

      const res = await request(app).get('/context/active-job').set(auth());
      expect(res.status).toBe(200);
      expect(res.body.active).toBe(true);
      expect(res.body.job.slug).toBe('test-job');
      expect(res.body.job.name).toBe('Test Job');
      expect(res.body.job.description).toBe('A test job for scope checking');

      // Clean up
      project.state.delete('active-job');
    });
  });

  describe('unreadable machine identity', () => {
    it('GET ?sessionId=, record and reset all answer 503 with the resolver, and the summary reports it', async () => {
      const idDir = path.join(project.stateDir, 'machine');
      fs.mkdirSync(idDir, { recursive: true });
      fs.writeFileSync(path.join(idDir, 'identity.json'), '{not json');
      try {
        const detail = await request(app).get('/scope-coherence').query({ sessionId: SID }).set(auth());
        expect(detail.status).toBe(503);
        expect(detail.body.resolver).toBe('identity-unreadable');
        expect((await record(SID, 'Edit', {})).status).toBe(503);
        expect((await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID })).status).toBe(503);
        const summary = await request(app).get('/scope-coherence').set(auth());
        expect(summary.status).toBe(200);
        expect(summary.body.resolver).toBe('identity-unreadable');
      } finally {
        SafeFsExecutor.safeRmSync(idDir, { recursive: true, force: true, operation: 'tests/integration/scope-coherence-routes.test.ts:identity' });
      }
    });
  });

  describe('wiring integrity', () => {
    it('scope-coherence routes write the per-session file under the server\'s state dir', async () => {
      await record('wiring-session', 'Write', { file_path: 'src/new.ts' });
      const res = await request(app).get('/scope-coherence').query({ sessionId: 'wiring-session' }).set(auth());
      expect(res.body.implementationDepth).toBe(1);
      const file = path.join(project.stateDir, 'state', 'scope-coherence', 'local', `${sessionKey('wiring-session')}.json`);
      expect(JSON.parse(fs.readFileSync(file, 'utf-8')).implementationDepth).toBe(1);
      // The old machine-wide StateManager record is no longer written.
      expect(project.state.get('scope-coherence')).toBeFalsy();
    });
  });
});
