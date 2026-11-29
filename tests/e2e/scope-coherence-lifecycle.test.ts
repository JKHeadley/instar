/**
 * E2E test — Scope Coherence full lifecycle.
 *
 * Tests the complete PRODUCTION path:
 *   Phase 1: Feature is alive (not 503) — routes return 200
 *   Phase 2: Record actions via API, verify depth increases
 *   Phase 3: Scope doc read resets depth
 *   Phase 4: Checkpoint triggers with job context enrichment
 *   Phase 5: Reset returns to clean state
 *   Phase 6: Hook installation verification
 *
 * Initializes the same way server.ts does — no special wiring.
 * Per session (docs/specs/scope-coherence-per-session.md): every route names a
 * sessionId; the files live under .instar/state/scope-coherence/local/ here (no
 * machine identity in this temp agent).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import type { InstarConfig } from '../../src/core/types.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('Scope Coherence E2E lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let state: StateManager;
  const AUTH_TOKEN = 'test-e2e-scope';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'hooks'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });

    state = new StateManager(stateDir);
    const mockSM = createMockSessionManager();

    const config: InstarConfig = {
      projectName: 'test-scope-e2e',
      projectDir: tmpDir,
      stateDir,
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

    server = new AgentServer({
      config,
      sessionManager: mockSM as any,
      state,
    });

    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/scope-coherence-lifecycle.test.ts:82' });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  const SID = 'e2e-session-A';
  const collectorFile = (sid: string) => path.join(stateDir, 'state', 'scope-coherence', 'local', `${sessionKey(sid)}.json`);
  const ageSession = (sid: string) => {
    const f = collectorFile(sid);
    const s = JSON.parse(fs.readFileSync(f, 'utf-8'));
    s.sessionStart = new Date(Date.now() - 600000).toISOString(); // 10 min ago
    fs.writeFileSync(f, JSON.stringify(s));
  };
  const record = (sid: string, toolName: string, toolInput: Record<string, unknown>) =>
    request(app).post('/scope-coherence/record').set(auth()).send({ sessionId: sid, toolName, toolInput });

  // ── Phase 1: Feature is alive ────────────────────────────────────

  describe('Phase 1: Feature is alive (not 503)', () => {
    it('GET /scope-coherence returns 200 with the machine summary shape', async () => {
      const res = await request(app).get('/scope-coherence').set(auth());
      expect(res.status).toBe(200);
      expect(res.body.version).toBe(2);
      expect(res.body.scope).toBe('machine');
      expect(res.body.resolver).toBe('local');
      expect(Array.isArray(res.body.sessions)).toBe(true);
    });

    it('POST /scope-coherence/record returns 200', async () => {
      const res = await record(SID, 'Edit', { file_path: 'src/a.ts' });
      expect(res.status).toBe(200);
    });

    it('GET /scope-coherence/check returns 200', async () => {
      const res = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(res.status).toBe(200);
    });

    it('POST /scope-coherence/reset returns 200', async () => {
      const res = await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      expect(res.status).toBe(200);
    });

    it('GET /context/active-job returns 200', async () => {
      const res = await request(app).get('/context/active-job').set(auth());
      expect(res.status).toBe(200);
    });
  });

  // ── Phase 2: Implementation depth accumulates ────────────────────

  describe('Phase 2: Implementation depth accumulates per session', () => {
    it('tracks depth across Edit/Write/Bash actions, separately per session', async () => {
      await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      await record(SID, 'Edit', { file_path: 'src/a.ts' });
      await record(SID, 'Write', { file_path: 'src/b.ts' });
      await record(SID, 'Bash', { command: 'npm run build --workspace x' });
      await record('e2e-session-B', 'Edit', { file_path: 'src/c.ts' });
      const a = await request(app).get('/scope-coherence').query({ sessionId: SID }).set(auth());
      const b = await request(app).get('/scope-coherence').query({ sessionId: 'e2e-session-B' }).set(auth());
      expect(a.body.implementationDepth).toBe(3);
      expect(b.body.implementationDepth).toBe(1);
    });
  });

  // ── Phase 3: Scope doc read reduces depth ────────────────────────

  describe('Phase 3: Scope document reads reduce depth', () => {
    it('reading a spec reduces depth for that session only', async () => {
      await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      for (let i = 0; i < 12; i++) await record(SID, 'Edit', { file_path: `src/f${i}.ts` });
      await record(SID, 'Read', { file_path: 'docs/specs/SOME-SPEC.md' });
      const res = await request(app).get('/scope-coherence').query({ sessionId: SID }).set(auth());
      expect(res.body.implementationDepth).toBe(2);
      const b = await request(app).get('/scope-coherence').query({ sessionId: 'e2e-session-B' }).set(auth());
      expect(b.body.implementationDepth).toBe(1);
    });
  });

  // ── Phase 4: Checkpoint triggers with active job context ─────────

  describe('Phase 4: Checkpoint triggers with active job context', () => {
    it('checkpoint triggers when depth exceeds threshold (and the GET writes nothing)', async () => {
      await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      for (let i = 0; i < 22; i++) await record(SID, 'Edit', { file_path: `src/f${i}.ts` });
      ageSession(SID);
      const res = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(res.body.trigger).toBe(true);
      expect(res.body.depth).toBe(22);
      expect(res.body.jobContext).toBeNull();
      const again = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(again.body.trigger).toBe(true); // read-only: no cooldown recorded by the GET
    });

    it('enriches checkpoint with active job context', async () => {
      state.set('active-job', {
        slug: 'git-sync',
        name: 'Git Sync',
        description: 'Sync git repos across machines',
        priority: 'medium',
        sessionName: 'job-git-sync-abc',
        triggeredBy: 'cron',
        startedAt: new Date().toISOString(),
      });
      const res = await request(app).get('/scope-coherence/check').query({ sessionId: SID }).set(auth());
      expect(res.body.trigger).toBe(true);
      expect(res.body.jobContext.slug).toBe('git-sync');
      state.delete('active-job');
    });
  });

  // ── Phase 5: Reset returns to clean state ────────────────────────

  describe('Phase 5: Full reset cycle', () => {
    it('reset of one session returns it to zero and leaves the other', async () => {
      await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: SID });
      const res = await request(app).get('/scope-coherence').query({ sessionId: SID }).set(auth());
      expect(res.body.exists).toBe(true);
      expect(res.body.implementationDepth).toBe(0);
      expect(res.body.resetAt).toBeTruthy();
      expect(res.body.checkpointsDismissed).toBe(0);
      const b = await request(app).get('/scope-coherence').query({ sessionId: 'e2e-session-B' }).set(auth());
      expect(b.body.implementationDepth).toBe(1);
    });

    it('a bare reset is refused (no machine-wide reset)', async () => {
      const res = await request(app).post('/scope-coherence/reset').set(auth()).send({});
      expect(res.status).toBe(400);
    });
  });

  // ── Phase 6: Hook installation ───────────────────────────────────

  describe('Phase 6: Hook templates are installable', () => {
    const migrator = () => new PostUpdateMigrator({
      projectDir: tmpDir,
      stateDir,
      port: 4040,
      hasTelegram: false,
      projectName: 'test-scope-e2e',
    });

    it('PostUpdateMigrator generates a per-session scope-coherence-collector.js', () => {
      const content = migrator().getHookContent('scope-coherence-collector');
      expect(content).toContain('Scope Coherence Collector');
      expect(content).toContain('implementationDepth');
      expect(content).toContain('SCOPE_RULES');
      expect(content).toContain("'scope-coherence'");
    });

    it('PostUpdateMigrator generates scope-coherence-checkpoint.js as the no-op Stop body, and the reminder lives in the collector', () => {
      // docs/specs/scope-checkpoint-signal-only.md: the reminder is PostToolUse added context, never a Stop block.
      const content = migrator().getHookContent('scope-coherence-checkpoint');
      expect(content).toContain('Scope Coherence Checkpoint');
      expect(content).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
      expect(content).not.toContain('SCOPE COHERENCE CHECK');
      const collector = migrator().getHookContent('scope-coherence-collector');
      expect(collector).toContain('SCOPE COHERENCE CHECK');
      expect(collector).toContain('active-job');
      expect(collector).toContain('since your first edit');
      expect(collector).toContain('hookSpecificOutput');
    });

    it('migrate() installs both hook files and creates the per-session root', () => {
      const result = migrator().migrate();
      expect(result.upgraded).toContain('hooks/instar/scope-coherence-collector.js (implementation depth tracking)');
      expect(result.upgraded).toContain('hooks/instar/scope-coherence-checkpoint.js (scope zoom-out checkpoint)');
      expect(fs.existsSync(path.join(stateDir, 'hooks', 'instar', 'scope-coherence-collector.js'))).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'hooks', 'instar', 'scope-coherence-checkpoint.js'))).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'state', 'scope-coherence'))).toBe(true);
    });
  });
});
