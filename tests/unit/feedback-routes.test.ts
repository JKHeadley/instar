vi.mock('../../src/core/canonicalFeedback.js', async (original) => ({
  ...await original<typeof import('../../src/core/canonicalFeedback.js')>(),
  CANONICAL_FEEDBACK_URL: 'https://example.com/feedback',
}));

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

describe('Feedback Routes', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let feedback: FeedbackManager;
  let updateChecker: UpdateChecker;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;

  const fakeConfig: InstarConfig & { feedback: NonNullable<InstarConfig['feedback']> } = {
    projectName: 'test-project',
    projectDir: '/tmp/test',
    stateDir: '/tmp/test/.instar',
    port: 0,
    version: '0.1.9',
    sessions: {
      projectName: 'test-project',
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/bin/claude',
      projectDir: '/tmp/test',
      maxSessions: 3,
      protectedSessions: [],
      completionPatterns: [],
    },
    scheduler: {
      jobsFile: '',
      enabled: false,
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
      relationshipsDir: '/tmp/test/.instar/relationships',
      maxRecentInteractions: 20,
    },
    feedback: {
      enabled: true,
      webhookUrl: 'https://example.com/feedback',
      feedbackFile: '',
    },
  };

  // Every webhook POST in this file is answered offline here, so no test can reach the
  // configured example.com webhook, even one that adds a forward without its own stub or
  // that throws before putting a per-test stub back. Tests that need an answer stub over it.
  const realFetch = globalThis.fetch;

  beforeAll(() => {
    globalThis.fetch = (async () => { throw new Error('offline (feedback-routes fixture)'); }) as typeof fetch;
    project = createTempProject();
    mockSM = createMockSessionManager();

    // Point feedback file to temp dir
    fakeConfig.feedback.feedbackFile = path.join(project.stateDir, 'feedback.json');
    fs.mkdirSync(path.join(project.stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(project.stateDir, 'state', 'feedback-consent.json'), JSON.stringify({
      version: 1, decision: 'yes', decidedAt: new Date(0).toISOString(),
    }));

    feedback = new FeedbackManager(fakeConfig.feedback);
    updateChecker = new UpdateChecker(project.stateDir);
    // check() queries the npm registry; on CI that call can hang past the 10s
    // test timeout. These tests cover the route, not the registry, so answer
    // with a fixed result.
    vi.spyOn(updateChecker, 'check').mockResolvedValue({
      currentVersion: '1.0.0',
      latestVersion: '1.0.0',
      updateAvailable: false,
      checkedAt: new Date().toISOString(),
    });

    server = new AgentServer({
      config: fakeConfig,
      sessionManager: mockSM as any,
      state: project.state,
      feedback,
      updateChecker,
    });
    app = server.getApp();
  });

  afterAll(() => {
    globalThis.fetch = realFetch;
    project.cleanup();
  });

  describe('POST /feedback', () => {
    it('rejects missing title', async () => {
      const res = await request(app)
        .post('/feedback')
        .send({ description: 'Something broke' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('title');
    });

    it('rejects missing description', async () => {
      const res = await request(app)
        .post('/feedback')
        .send({ title: 'Bug report' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('description');
    });

    it('accepts valid feedback', async () => {
      // Mock fetch for webhook
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockRejectedValue(new Error('offline'));

      const res = await request(app)
        .post('/feedback')
        .send({
          type: 'bug',
          title: 'Server crashes',
          description: 'The server crashes when I start it.',
          context: 'Error: EADDRINUSE',
        });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.id).toMatch(/^fb-/);

      global.fetch = originalFetch;
    });

    it('defaults type to "other" for invalid types', async () => {
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockRejectedValue(new Error('offline'));

      const res = await request(app)
        .post('/feedback')
        .send({
          type: 'invalid-type',
          title: 'Test invalid type handling',
          description: 'Testing that an invalid feedback type defaults to other correctly',
        });

      expect(res.status).toBe(201);

      global.fetch = originalFetch;
    });

    it('includes agent metadata in feedback', async () => {
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockRejectedValue(new Error('offline'));

      await request(app)
        .post('/feedback')
        .send({
          type: 'feature',
          title: 'Need something new in the system',
          description: 'We need a feature that provides detailed agent metadata tracking',
        });

      // Check that the stored feedback has system info
      const items = feedback.list();
      const last = items[items.length - 1];
      expect(last.agentName).toBe('test-project');
      expect(last.instarVersion).toBe('0.1.9');
      expect(last.nodeVersion).toBeTruthy();
      expect(last.os).toBeTruthy();

      global.fetch = originalFetch;
    });
  });

  describe('POST /feedback receipt', () => {
    // Only this block's fetch spy is put back: the file's update-check stub must stay in place.
    let fetchSpy: { mockRestore: () => void } | undefined;
    afterEach(() => {
      ProcessIntegrity.reset();
      fetchSpy?.mockRestore();
    });

    it('names the report number and the running version together when stored only', async () => {
      // The running version, not the configured 0.1.9, is what the report was filed on.
      ProcessIntegrity.initialize('1.3.1944', null);
      fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
      const res = await request(app).post('/feedback').send({
        type: 'bug', title: 'Receipt stored only', description: 'The receipt must name the affected version.',
      });
      expect(res.status).toBe(201);
      expect(res.body.instarVersion).toBe('1.3.1944');
      expect(res.body.forwarded).toBe(false);
      expect(res.body.message).toBe(`Report ${res.body.id}, filed on Instar 1.3.1944. Not delivered yet. This machine tries again by itself.`);
      expect(feedback.get(res.body.id)?.instarVersion).toBe('1.3.1944');
    });

    it('says that a report stays here when it may not be sent, and promises no later sending', async () => {
      const consent = path.join(project.stateDir, 'state', 'feedback-consent.json');
      const saved = fs.readFileSync(consent, 'utf8');
      fs.writeFileSync(consent, saved.replace('"yes"', '"no"'));
      try {
        const res = await request(app).post('/feedback').send({
          type: 'bug', title: 'Receipt of a kept report', description: 'The receipt must say that nothing is sent.',
        });
        expect(res.status).toBe(201);
        expect(res.body.message).toMatch(/\. Kept on this machine and not sent\.$/);
        expect((await request(app).get(`/feedback/${res.body.id}`)).body.delivery).toEqual({ state: 'stays-here', text: 'Kept on this machine and not sent.' });
      } finally {
        fs.writeFileSync(consent, saved);
      }
    });

    it('names them on a forwarded report and claims no fix', async () => {
      ProcessIntegrity.initialize('1.3.1944', null);
      fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
      const res = await request(app).post('/feedback').send({
        type: 'bug', title: 'Receipt forwarded', description: 'The receipt must name the affected version.',
      });
      expect(res.status).toBe(201);
      expect(res.body.forwarded).toBe(true);
      expect(res.body.message).toBe(`Report ${res.body.id}, filed on Instar 1.3.1944. Feedback submitted and forwarded upstream.`);
      expect(res.body.message).not.toMatch(/fixed/i);
    });

    it('says the version is not known instead of showing 0.0.0', async () => {
      ProcessIntegrity.initialize('0.0.0', null);
      fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
      const res = await request(app).post('/feedback').send({
        type: 'bug', title: 'Receipt without a version', description: 'The receipt must not invent a version.',
      });
      expect(res.status).toBe(201);
      expect(res.body.instarVersion).toBeNull();
      expect(res.body.message).toContain(`Report ${res.body.id}, filed on Instar (version not known).`);
    });
  });

  describe('GET /feedback', () => {
    it('returns feedback list', async () => {
      const res = await request(app).get('/feedback');
      expect(res.status).toBe(200);
      expect(res.body.feedback).toBeInstanceOf(Array);
      expect(res.body.feedback.length).toBeGreaterThan(0);
    });
  });

  describe('GET /feedback/:id', () => {
    it('answers with one receipt that keeps storage, delivery and fix apart', async () => {
      const item = feedback.list().find((i) => i.title === 'Need something new in the system')!;
      const res = await request(app).get(`/feedback/${item.id}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: item.id, title: item.title, instarVersion: '0.1.9', storage: { state: 'stored-here' }, delivery: { state: 'waiting' }, fix: { state: 'not-confirmed' } });
      expect(res.body.description).toBeUndefined();
    });

    it('says a number was not found here instead of guessing', async () => {
      const res = await request(app).get('/feedback/fb-00000000-000');
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('report-not-found');
      expect(res.body.message).toContain('another machine');
    });

    it('refuses what cannot be a report number', async () => {
      const res = await request(app).get('/feedback/not%20a%20number');
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('report-number-invalid');
    });
  });

  describe('POST /feedback/retry', () => {
    it('retries queued feedback through the webhook and persists successful delivery', async () => {
      const webhook = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('fixture offline'));
      try {
        const submission = await request(app).post('/feedback').send({
          type: 'bug',
          title: 'Feedback queued for retry',
          description: 'The first delivery attempt failed.',
        });
        expect(submission.status).toBe(201);
        const pendingIds = feedback.list().filter(item => !item.forwarded).map(item => item.id);
        expect(pendingIds).toContain(submission.body.id);

        webhook.mockClear();
        webhook.mockImplementation(async () => new Response(null, { status: 204 }));
        const res = await request(app).post('/feedback/retry');

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, retried: pendingIds.length, succeeded: pendingIds.length });
        const attemptedIds = webhook.mock.calls.map(([url, options]) => {
          expect(url).toBe(fakeConfig.feedback.webhookUrl);
          expect(options?.method).toBe('POST');
          return JSON.parse(String(options?.body)).feedbackId;
        });
        expect(attemptedIds.sort()).toEqual(pendingIds.sort());
        expect(feedback.list().filter(item => !item.forwarded)).toEqual([]);
      } finally {
        webhook.mockRestore();
      }
    });
  });

  describe('GET /updates', () => {
    it('returns update info', async () => {
      const res = await request(app).get('/updates');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('currentVersion');
      expect(res.body).toHaveProperty('latestVersion');
      expect(res.body).toHaveProperty('updateAvailable');
      expect(res.body).toHaveProperty('checkedAt');
    });
  });

  describe('GET /updates/last', () => {
    it('returns last check info or message', async () => {
      const res = await request(app).get('/updates/last');
      expect(res.status).toBe(200);
      // Either has checkedAt (previous check exists) or message (no check yet)
      expect(
        res.body.checkedAt || res.body.message
      ).toBeTruthy();
    });
  });
});
