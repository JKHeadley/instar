/**
 * E2E test — full instar lifecycle from init to running server.
 *
 * Tests the complete user journey:
 *   instar init → configure → server start → health check →
 *   trigger job → relationship tracking → auth enforcement → shutdown
 *
 * Uses real filesystem, real HTTP server (ephemeral port), real scheduler.
 * Mocks tmux sessions via mock-claude script.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { RelationshipManager } from '../../src/core/RelationshipManager.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { loadConfig, ensureStateDir, detectTmuxPath } from '../../src/core/Config.js';
import { createMockClaude, createSampleJobsFile, waitFor } from '../helpers/setup.js';
import type { InstarConfig, JobDefinition } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const tmuxPath = detectTmuxPath();
usePrivateTmuxServer(tmuxPath, 'tests/e2e/lifecycle.test.ts');
const describeMaybe = tmuxPath ? describe : describe.skip;

describeMaybe('E2E: Instar lifecycle', () => {
  let projectDir: string;
  let stateDir: string;
  let mockClaudePath: string;
  let state: StateManager;
  let sessionManager: SessionManager;
  let relationships: RelationshipManager;
  let scheduler: JobScheduler;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  const AUTH_TOKEN = 'e2e-test-token';

  beforeAll(async () => {
    // ── Phase 1: Simulate `instar init` ─────────────────
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-e2e-'));
    stateDir = path.join(projectDir, '.instar');

    // Create directory structure (what init creates)
    const dirs = [
      path.join(stateDir, 'state', 'sessions'),
      path.join(stateDir, 'state', 'jobs'),
      path.join(stateDir, 'logs'),
      path.join(stateDir, 'relationships'),
      path.join(stateDir, 'hooks'),
    ];
    for (const dir of dirs) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Write config.json (what init generates)
    const configJson = {
      projectName: 'e2e-test-project',
      port: 0, // Will use ephemeral port
      authToken: AUTH_TOKEN,
      sessions: {
        maxSessions: 3,
      },
      scheduler: {
        enabled: true,
        maxParallelJobs: 2,
      },
      relationships: {
        maxRecentInteractions: 20,
      },
    };
    fs.writeFileSync(
      path.join(stateDir, 'config.json'),
      JSON.stringify(configJson, null, 2),
    );

    // Write jobs.json with a fast-firing job
    const jobs: JobDefinition[] = [
      {
        slug: 'e2e-health',
        name: 'E2E Health Check',
        description: 'Manually-triggered health check for E2E testing',
        // Keep the manual-trigger subject distinct from the every-second cron
        // subject below. Sharing one slug made a correctly running cron session
        // race the manual API request and trip the per-slug double-run guard.
        schedule: '0 0 0 1 1 *',
        priority: 'high',
        expectedDurationMinutes: 1,
        model: 'haiku',
        enabled: true,
        execute: { type: 'prompt', value: 'Quick health check' },
        tags: ['monitoring'],
      },
      {
        slug: 'e2e-cron',
        name: 'E2E Cron Check',
        description: 'Fast cron check for E2E testing',
        schedule: '* * * * * *', // Every second
        priority: 'high',
        expectedDurationMinutes: 1,
        model: 'haiku',
        enabled: true,
        execute: { type: 'prompt', value: 'Quick cron check' },
        tags: ['monitoring'],
      },
    ];
    const jobsFile = path.join(stateDir, 'jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));

    // Create mock claude
    mockClaudePath = createMockClaude(projectDir);

    // ── Phase 2: Simulate `instar server start` ─────────
    state = new StateManager(stateDir);

    sessionManager = new SessionManager(
      {
        tmuxPath: tmuxPath!,
        claudePath: mockClaudePath,
        projectDir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: ['Session ended'],
      },
      state,
    );

    relationships = new RelationshipManager({
      relationshipsDir: path.join(stateDir, 'relationships'),
      maxRecentInteractions: 20,
    });

    scheduler = new JobScheduler(
      {
        jobsFile,
        enabled: true,
        maxParallelJobs: 2,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      sessionManager,
      state,
      stateDir,
    );
    scheduler.start();

    sessionManager.startMonitoring(500);
    sessionManager.on('sessionComplete', () => {
      scheduler.processQueue();
    });

    const config: InstarConfig = {
      projectName: 'e2e-test-project',
      projectDir,
      stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      sessions: {
        tmuxPath: tmuxPath!,
        claudePath: mockClaudePath,
        projectDir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: ['Session ended'],
      },
      scheduler: {
        jobsFile,
        enabled: true,
        maxParallelJobs: 2,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      users: [],
      messaging: [],
      monitoring: {
        quotaTracking: false,
        memoryMonitoring: false,
        healthCheckIntervalMs: 30000,
      },
      relationships: {
        relationshipsDir: path.join(stateDir, 'relationships'),
        maxRecentInteractions: 20,
      },
    };

    server = new AgentServer({
      config,
      sessionManager,
      state,
      scheduler,
      relationships,
    });
    app = server.getApp();
  });

  afterAll(async () => {
    scheduler?.stop();
    sessionManager?.stopMonitoring();

    // Kill any test tmux sessions
    try {
      const { execSync } = await import('node:child_process');
      const sessions = execSync(`${tmuxPath} list-sessions -F "#{session_name}" 2>/dev/null || true`, {
        encoding: 'utf-8',
      }).trim();
      const ownedPrefix = `${path.basename(projectDir)}-`;
      for (const session of sessions.split('\n').filter(Boolean)) {
        // This suite runs concurrently with other real-tmux E2E files. Scope
        // teardown to this fixture's project prefix; matching generic "e2e-"
        // kills unrelated live sessions and makes their readiness assertions
        // fail nondeterministically under the full repository gate.
        if (session.startsWith(ownedPrefix)) {
          try { execSync(`${tmuxPath} kill-session -t '=${session}'`); } catch {}
        }
      }
    } catch {}

    await server?.stop();
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/e2e/lifecycle.test.ts:200' });
  });

  // ── Phase 3: Verify server health ────────────────────────

  it('health endpoint returns project info', async () => {
    // project field is only included for authenticated callers
    const res = await request(app)
      .get('/health')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.project).toBe('e2e-test-project');
  });

  // ── Phase 4: Auth enforcement ────────────────────────────

  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/status');
    expect(res.status).toBe(401);
  });

  it('accepts authenticated requests', async () => {
    const res = await request(app)
      .get('/status')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body.sessions.max).toBe(3);
    expect(res.body.scheduler.running).toBe(true);
  });

  // ── Phase 5: Session spawn via API ───────────────────────

  it('spawns a session via API', async () => {
    const res = await request(app)
      .post('/sessions/spawn')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`)
      .send({ name: 'e2e-test-session', prompt: 'Hello from E2E test' });

    expect(res.status).toBe(201);
    expect(res.body.tmuxSession).toContain('e2e-test-session');
    expect(res.body.status).toBe('running');

    // Verify session appears in list
    await waitFor(async () => {
      const r = await request(app).get('/status').set('Authorization', `Bearer ${AUTH_TOKEN}`);
      return r.body?.sessions?.running >= 1;
    }, 10_000);
    const statusRes = await request(app)
      .get('/status')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(statusRes.body.sessions.running).toBeGreaterThanOrEqual(1);
  });

  it('delivers the ultracode keyword through the real API → tmux → Claude argv path', async () => {
    const res = await request(app)
      .post('/sessions/spawn')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`)
      .send({ name: 'e2e-ultracode', prompt: 'Inspect this deeply', ultracode: true });

    expect(res.status).toBe(201);
    const argvLog = path.join(projectDir, 'mock-claude-argv.log');
    const spawnedAt = Date.now();
    try {
      // waitFor's third argument is the poll interval in ms; a label there made it poll about every 1 ms.
      await waitFor(() => {
        const output = fs.existsSync(argvLog) ? fs.readFileSync(argvLog, 'utf8') : '';
        return output.includes('ultracode') && output.includes('Inspect this deeply');
      }, 5000);
    } catch (err) {
      // Same wait and same check; on a timeout, say how far the spawn got.
      const output = fs.existsSync(argvLog) ? fs.readFileSync(argvLog, 'utf8') : null;
      const row = state.listSessions().find(s => s.tmuxSession === res.body.tmuxSession);
      const log = output === null ? 'absent'
        : `${output.length} bytes, ultracode ${output.includes('ultracode')}, prompt ${output.includes('Inspect this deeply')}`;
      throw new Error(`ultracode prompt not in mock Claude's log after ${Date.now() - spawnedAt} ms: log ${log}; session ${row ? row.status : 'not recorded'}. ${(err as Error).message}`);
    }
  });

  // ── Phase 6: Job trigger via API ─────────────────────────

  it('triggers a job via API and verifies event log', async () => {
    // Pause the scheduler so cron-spawned sessions don't fill all job slots
    scheduler.pause();

    // End every session this fixture still has running: Phase 5's two API
    // sessions and any every-second cron session. They all share the 3-session
    // budget with the manual trigger below. Waiting for them to finish on their
    // own was a race: when the mock's "Session ended" line is missed under
    // load, a session counts as running until the 15s startup grace. The drain
    // then timed out (CI), or the manual spawn was refused at the session cap
    // and re-queued after the API had already said "triggered", so e2e-health
    // never got a lastRun (Mini). A cron spawn already in flight may still land
    // after this, but one cron session plus the manual run fits both the job
    // slots (2) and the session cap (3).
    for (const session of sessionManager.listRunningSessions()) {
      sessionManager.killSession(session.id);
    }
    expect(sessionManager.listRunningSessions()).toEqual([]);

    // Clear any queued jobs that accumulated while paused, then resume.
    // Without clearing, resume() calls processQueue() which may immediately
    // fill job slots before our trigger call (race condition).
    scheduler.clearQueue();
    scheduler.resume();

    const triggerRes = await request(app)
      .post('/jobs/e2e-health/trigger')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`)
      .send({ reason: 'e2e-test' });

    expect(triggerRes.status).toBe(200);
    expect(triggerRes.body.result).toBe('triggered');

    // "triggered" is returned before the session spawn settles. Prove the
    // manual run really started: the scheduler writes this event only once its
    // session is up. A refused start is stored as a failure, with its reason.
    const started = () => state.queryEvents({ type: 'job_triggered' })
      .some(e => e.summary?.includes('"e2e-health"') && e.summary.includes('e2e-test'));
    await waitFor(() => started() || state.getJobState('e2e-health')?.lastResult === 'failure', 5000);
    expect(started(), `e2e-health did not start: ${JSON.stringify(state.getJobState('e2e-health'))}`).toBe(true);

    // Verify event was logged
    const eventsRes = await request(app)
      .get('/events?since=1')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(eventsRes.status).toBe(200);
    const jobEvents = eventsRes.body.filter((e: any) => e.type === 'job_triggered');
    expect(jobEvents.length).toBeGreaterThanOrEqual(1);
  });

  // ── Phase 7: Cron-triggered job ──────────────────────────

  it('cron triggers jobs automatically', async () => {
    // The e2e-cron job fires every second — wait for it
    await waitFor(
      () => {
        const events = state.queryEvents({ type: 'job_triggered' });
        return events.filter(e => e.summary?.includes('scheduled')).length > 0;
      },
      5000,
    );

    const events = state.queryEvents({ type: 'job_triggered' });
    const scheduledEvents = events.filter(e => e.summary?.includes('scheduled'));
    expect(scheduledEvents.length).toBeGreaterThan(0);
  });

  // ── Phase 8: Relationship tracking ───────────────────────

  it('creates and retrieves relationships through the full stack', async () => {
    // Create a relationship programmatically
    const record = relationships.findOrCreate('E2E User', {
      type: 'telegram',
      identifier: 'e2e-999',
    });
    relationships.recordInteraction(record.id, {
      timestamp: new Date().toISOString(),
      channel: 'telegram',
      summary: 'E2E lifecycle test interaction',
      topics: ['e2e', 'testing'],
    });

    // Verify via API
    const listRes = await request(app)
      .get('/relationships')
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.relationships.some((r: any) => r.name === 'E2E User')).toBe(true);

    // Verify context generation
    const ctxRes = await request(app)
      .get(`/relationships/${record.id}/context`)
      .set('Authorization', `Bearer ${AUTH_TOKEN}`);
    expect(ctxRes.status).toBe(200);
    expect(ctxRes.body.context).toContain('<relationship_context person="E2E User">');
    expect(ctxRes.body.context).toContain('e2e');
    expect(ctxRes.body.context).toContain('E2E lifecycle test interaction');

    // Verify disk persistence
    const filePath = path.join(stateDir, 'relationships', `${record.id}.json`);
    expect(fs.existsSync(filePath)).toBe(true);
    const onDisk = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    expect(onDisk.name).toBe('E2E User');
    expect(onDisk.interactionCount).toBe(1);
  });

  // ── Phase 9: Session lifecycle (spawn → complete) ────────

  it('detects session completion and updates state', { timeout: 45000 }, async () => {
    // Pause the scheduler so cron jobs don't fill session slots
    scheduler.pause();

    // Wait for existing job sessions to complete (mock claude exits after ~2s)
    await waitFor(
      () => sessionManager.listRunningSessions().length < 3,
      20000,
    );

    const session = await sessionManager.spawnSession({
      name: 'e2e-lifecycle-complete',
      prompt: 'echo done',
    });

    // Mock claude sleeps 2s then exits. Once it is really gone, move the recorded start back: the
    // monitor leaves a session alone for its first 15 s, and that wait proves nothing here.
    await waitFor(() => !sessionManager.isSessionAlive(session.tmuxSession), 20000);
    const exited = state.getSession(session.id);
    if (exited?.status === 'running') {
      state.saveSession({ ...exited, startedAt: new Date(Date.now() - 16_000).toISOString() });
    }
    await waitFor(
      () => {
        const saved = state.getSession(session.id);
        return saved?.status === 'completed';
      },
      25000,
    );

    const saved = state.getSession(session.id);
    expect(saved?.status).toBe('completed');
    expect(saved?.endedAt).toBeTruthy();
  });

  // ── Phase 10: Verify state persistence ───────────────────

  it('all state survives to disk', () => {
    // Sessions persisted
    const sessionFiles = fs.readdirSync(path.join(stateDir, 'state', 'sessions'));
    expect(sessionFiles.length).toBeGreaterThan(0);

    // Job state persisted
    const jobState = state.getJobState('e2e-health');
    expect(jobState).not.toBeNull();
    expect(jobState!.lastRun).toBeTruthy();

    // Relationships persisted
    const relFiles = fs.readdirSync(path.join(stateDir, 'relationships'));
    expect(relFiles.length).toBeGreaterThan(0);

    // Events persisted
    const events = state.queryEvents({});
    expect(events.length).toBeGreaterThan(0);
  });
});
