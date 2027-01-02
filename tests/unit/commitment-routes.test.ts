/**
 * API route tests for Commitment Tracking endpoints.
 *
 * Tests cover:
 * - GET /commitments — list all or active
 * - GET /commitments/:id — single lookup
 * - POST /commitments — record new commitment
 * - POST /commitments/:id/deliver — mark commitment delivered
 * - POST /commitments/:id/withdraw — withdraw commitment
 * - POST /commitments/verify — trigger verification
 * - GET /commitments/context — behavioral context for sessions
 * - Disabled state (null tracker)
 * - Input validation
 * - Error handling
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const fakeConfig: InstarConfig = {
  projectName: 'test-project',
  projectDir: '/tmp/test',
  stateDir: '/tmp/test/.instar',
  port: 0,
  sessions: {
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
};

// ── Tests with CommitmentTracker enabled ──────────────────────────

describe('Commitment API routes (enabled)', () => {
  let project: TempProject;
  let tracker: CommitmentTracker;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let liveConfig: LiveConfig;

  beforeAll(() => {
    project = createTempProject();
    // Write config for LiveConfig
    fs.writeFileSync(
      path.join(project.stateDir, 'config.json'),
      JSON.stringify({ updates: { autoApply: true }, sessions: { maxSessions: 3 } }, null, 2)
    );
    liveConfig = new LiveConfig(project.stateDir);
    tracker = new CommitmentTracker({ stateDir: project.stateDir, liveConfig });

    const mockSM = createMockSessionManager();
    server = new AgentServer({
      config: { ...fakeConfig, stateDir: project.stateDir },
      sessionManager: mockSM as any,
      state: project.state,
      commitmentTracker: tracker,
    });
    app = server.getApp();
  });

  afterAll(() => {
    tracker.stop();
    project.cleanup();
  });

  // ── GET /commitments ───────────────────────────────────

  describe('GET /commitments', () => {
    it('returns empty list initially', async () => {
      const res = await request(app).get('/commitments');
      expect(res.status).toBe(200);
      expect(res.body.enabled).toBe(true);
      expect(res.body.commitments).toEqual([]);
    });

    it('returns all commitments', async () => {
      tracker.record({
        type: 'behavioral',
        userRequest: 'Always ask first',
        agentResponse: 'Will do',
        behavioralRule: 'Always ask the user',
      });

      const res = await request(app).get('/commitments');
      expect(res.status).toBe(200);
      expect(res.body.commitments.length).toBeGreaterThanOrEqual(1);
    });

    it('filters by status=active', async () => {
      const c = tracker.record({
        type: 'behavioral',
        userRequest: 'temp rule',
        agentResponse: 'ok',
        behavioralRule: 'temp',
      });
      tracker.withdraw(c.id, 'done');

      const res = await request(app).get('/commitments?status=active');
      expect(res.status).toBe(200);
      // Withdrawn commitment should not appear in active list
      const ids = res.body.commitments.map((c: any) => c.id);
      expect(ids).not.toContain(c.id);
    });
  });

  describe('GET /commitments?status=', () => {
    const rows = async (query: string): Promise<Array<{ id: string; status: string }>> => (await request(app).get(`/commitments${query}`).expect(200)).body.commitments;
    const action = (userRequest: string) => tracker.record({ type: 'one-time-action', userRequest, agentResponse: 'ok', verificationMethod: 'manual' });

    it('a status of the records gives only the rows that have it, also over every machine', async () => {
      const open = action('water the pears');
      const closed = action('water the plums');
      tracker.withdraw(closed.id, 'done');
      for (const scope of ['', '&scope=mesh']) {
        for (const [status, mine, other] of [['pending', open.id, closed.id], ['withdrawn', closed.id, open.id]]) {
          const found = await rows(`?status=${status}${scope}`);
          expect([...new Set(found.map((c) => c.status))]).toEqual([status]);
          expect(found.map((c) => c.id)).toContain(mine);
          expect(found.map((c) => c.id)).not.toContain(other);
        }
      }
      expect((await rows('')).map((c) => c.id)).toEqual(expect.arrayContaining([open.id, closed.id]));
    });

    it.each(['open', 'Active', '', 'active,pending'])('refuses the word "%s" and names the words that exist', async (word) => {
      for (const scope of ['', '&scope=mesh']) {
        const res = await request(app).get(`/commitments?status=${word}${scope}`);
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'status must be one of active, pending, verified, violated, expired, withdrawn, delivered' });
      }
    });
  });

  // ── GET /commitments/:id ───────────────────────────────

  describe('GET /commitments/:id', () => {
    it('returns a commitment by ID', async () => {
      const c = tracker.record({
        type: 'one-time-action',
        userRequest: 'Deploy to staging',
        agentResponse: 'Deploying now',
        verificationMethod: 'manual',
      });

      const res = await request(app).get(`/commitments/${c.id}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(c.id);
      expect(res.body.userRequest).toBe('Deploy to staging');
    });

    it('returns 404 for non-existent ID', async () => {
      const res = await request(app).get('/commitments/CMT-999');
      expect(res.status).toBe(404);
      expect(res.body.error).toContain('not found');
    });
  });

  // ── POST /commitments ──────────────────────────────────

  describe('POST /commitments', () => {
    it('refuses creation with neither PromiseBeacon enrollment nor an explicit opt-out reason', async () => {
      const before = tracker.getAll().length;
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'one-time-action',
          userRequest: 'Do not let this disappear',
          agentResponse: 'I will finish it',
          topicId: 458,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('followThroughOptOutReason');
      expect(tracker.getAll()).toHaveLength(before);
    });

    it('a promise asks about a far deadline even with a nearer update unless the wait is named', async () => {
      const at = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();
      const promise = async (over: object) => {
        const res = await request(app).post('/commitments').send({ type: 'one-time-action', userRequest: 'Water the made-up garden', agentResponse: 'I will', topicId: 459, beaconEnabled: true, ...over });
        expect(res.status).toBe(201);
        return res.body.farDay;
      };
      expect(await promise({ softDeadlineAt: at(23) })).toBeUndefined();
      expect(await promise({ softDeadlineAt: at(25) })).toMatch(/more than 24 hours ahead/);
      expect(await promise({ nextUpdateDueAt: at(4), hardDeadlineAt: at(200) })).toMatch(/more than 24 hours ahead/);
      expect(await promise({ softDeadlineAt: at(25), blockedOn: 'external' })).toBeUndefined();
      expect(await promise({ beaconEnabled: false, followThroughOptOutReason: 'A made-up promise without a day.' })).toBeUndefined();
    });

    it('records a config-change commitment', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'config-change',
          userRequest: 'Set max sessions to 5',
          agentResponse: 'Done, setting max sessions to 5',
          configPath: 'sessions.maxSessions',
          configExpectedValue: 5,
          topicId: 100,
          followThroughOptOutReason: 'Configuration verification is synchronous in this fixture.',
        });

      expect(res.status).toBe(201);
      expect(res.body.id).toMatch(/^CMT-\d{3}$/);
      expect(res.body.type).toBe('config-change');
      expect(res.body.source).toBe('agent');
    });

    it('records a behavioral commitment', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'behavioral',
          userRequest: 'Never auto-commit code',
          agentResponse: 'Understood, I will never auto-commit',
          behavioralRule: 'Never automatically commit code changes',
          followThroughOptOutReason: 'This durable behavioral rule has no scheduled completion.',
        });

      expect(res.status).toBe(201);
      expect(res.body.type).toBe('behavioral');
    });

    it('records the agent-facing one-time follow-up commitment shape', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'one-time-action',
          userRequest: 'Report back when CI is green',
          agentResponse: 'I will report back when CI is green',
          topicId: 458,
          beaconEnabled: true,
          nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
          hardDeadlineAt: null,
        });

      expect(res.status).toBe(201);
      expect(res.body.id).toMatch(/^CMT-\d{3}$/);
      expect(res.body.type).toBe('one-time-action');
      expect(res.body.status).toBe('pending');
      expect(res.body.userRequest).toBe('Report back when CI is green');
      expect(res.body.agentResponse).toBe('I will report back when CI is green');
      expect(res.body.topicId).toBe(458);
      expect(res.body.verificationCount).toBe(0);
      expect(res.body.violationCount).toBe(0);
      expect(res.body.source).toBe('agent');
      expect(res.body.beaconEnabled).toBe(true);
      expect(res.body.nextUpdateDueAt).toBe('2099-01-01T00:00:00.000Z');
      expect(res.body.hardDeadlineAt).toBeNull();
      expect(res.body.followThroughOptOutReason).toBeUndefined();
    });

    it('persists a normalized explicit opt-out reason without auto-enrolling PromiseBeacon', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'one-time-action',
          userRequest: 'Capture a synchronous decision',
          agentResponse: 'I will finish this by Friday',
          topicId: 458,
          followThroughOptOutReason: '  Completed in the same request; no future check is needed.  ',
        });

      expect(res.status).toBe(201);
      expect(res.body.beaconEnabled).toBe(false);
      expect(res.body.followThroughOptOutReason).toBe('Completed in the same request; no future check is needed.');

      const reloaded = new CommitmentTracker({ stateDir: project.stateDir, liveConfig });
      expect(reloaded.get(res.body.id)?.followThroughOptOutReason)
        .toBe('Completed in the same request; no future check is needed.');
      expect(reloaded.get(res.body.id)?.beaconEnabled).toBe(false);
      reloaded.stop();
    });

    it('refuses both enrollment and opt-out, malformed deadlines, and checkInAt-only creation', async () => {
      const base = {
        type: 'one-time-action',
        userRequest: 'Ambiguous follow-through',
        agentResponse: 'I will handle it',
        topicId: 458,
      };

      const both = await request(app).post('/commitments').send({
        ...base,
        beaconEnabled: true,
        nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
        followThroughOptOutReason: 'No schedule.',
      });
      expect(both.status).toBe(400);
      expect(both.body.error).toContain('exactly one');

      const malformed = await request(app).post('/commitments').send({
        ...base,
        beaconEnabled: true,
        nextUpdateDueAt: 'not-a-date',
      });
      expect(malformed.status).toBe(400);
      expect(malformed.body.error).toContain('ISO 8601');

      const checkInOnly = await request(app).post('/commitments').send({
        ...base,
        checkInAt: '2099-01-01T00:00:00.000Z',
      });
      expect(checkInOnly.status).toBe(400);
      expect(checkInOnly.body.error).toContain('followThroughOptOutReason');

      const blankReason = await request(app).post('/commitments').send({
        ...base,
        followThroughOptOutReason: '   ',
      });
      expect(blankReason.status).toBe(400);
      expect(blankReason.body.error).toContain('non-empty');
    });

    it('rejects missing required fields', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({ type: 'behavioral' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('required');
    });

    it('rejects invalid commitment type', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'invalid-type',
          userRequest: 'req',
          agentResponse: 'resp',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('type must be');
    });

    it('rejects the stale follow-up type alias', async () => {
      const res = await request(app)
        .post('/commitments')
        .send({
          type: 'follow-up',
          userRequest: 'Report back',
          agentResponse: 'I will report back',
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('one-time-action');
    });
  });

  // ── POST /commitments/:id/deliver ──────────────────────

  describe('POST /commitments/:id/deliver', () => {
    it('transitions a pending commitment to delivered and removes it from active results', async () => {
      const created = await request(app)
        .post('/commitments')
        .send({
          type: 'one-time-action',
          userRequest: 'Send the summary',
          agentResponse: 'I will send the summary',
          topicId: 458,
          beaconEnabled: true,
          nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
        });

      expect(created.status).toBe(201);
      const id = created.body.id;

      const delivered = await request(app)
        .post(`/commitments/${id}/deliver`)
        .send({ deliveryMessageId: 'telegram-123' });

      expect(delivered.status).toBe(200);
      expect(delivered.body.delivered).toBe(true);
      expect(delivered.body.id).toBe(id);
      expect(delivered.body.commitment.status).toBe('delivered');
      expect(delivered.body.commitment.deliveryMessageId).toBe('telegram-123');
      expect(delivered.body.commitment.resolvedAt).toBeTruthy();
      expect(delivered.body.commitment.version).toBe(1);

      const byId = await request(app).get(`/commitments/${id}`);
      expect(byId.status).toBe(200);
      expect(byId.body.status).toBe('delivered');

      const active = await request(app).get('/commitments?status=active');
      expect(active.status).toBe(200);
      expect(active.body.commitments.map((c: any) => c.id)).not.toContain(id);
    });

    it('closes nothing without a sentence or a message number, says what to send, and keeps the sentence', async () => {
      const created = await request(app).post('/commitments').send({ type: 'one-time-action', userRequest: 'Send the list', agentResponse: 'I will send it', topicId: 458, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00.000Z' });
      expect(created.status).toBe(201);
      const url = `/commitments/${created.body.id}/deliver`;
      for (const body of [{}, { evidence: '  ' }, { deliveryMessageId: '' }]) {
        const res = await request(app).post(url).send(body);
        expect(res.status, JSON.stringify(body)).toBe(400);
        expect(res.body.error).toBe('proof-needed');
        expect(res.body.detail).toContain('"evidence"');
      }
      expect((await request(app).get(`/commitments/${created.body.id}`)).body.status).toBe('pending');

      const done = await request(app).post(url).send({ evidence: 'The list went out in message 12.' });
      expect(done.status).toBe(200);
      expect(done.body.commitment.resolution).toBe('The list went out in message 12.');
      // Closed already: the old answer, not a wish for proof.
      expect((await request(app).post(url).send({})).status).toBe(404);
    });

    it('rejects deliver for unknown commitments', async () => {
      const res = await request(app).post('/commitments/CMT-999/deliver').send({});
      expect(res.status).toBe(404);
    });
  });

  // ── POST /commitments/:id/decide (dashboard Approve / Decline) ─────

  describe('POST /commitments/:id/decide', () => {
    const waiting = () => tracker.record({
      type: 'one-time-action', userRequest: 'run the real-Mac pass', agentResponse: 'I will run it once approved',
      owner: 'user', blockedOn: 'user-authorization', actionClass: 'real-mac-pass', followThroughOptOutReason: 'test',
    } as never);
    it('approve hands the next step back to the agent', async () => {
      const c = waiting();
      expect(c.blockedOn).toBe('user-authorization');
      const res = await request(app).post(`/commitments/${c.id}/decide`).send({ decision: 'approve' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ ok: true, decision: 'approve' });
      const after = tracker.get(c.id)!;
      expect([after.owner, after.blockedOn, after.status]).toEqual(['agent', 'none', 'pending']);
    });
    it('decline withdraws it with the reason', async () => {
      const c = waiting();
      const res = await request(app).post(`/commitments/${c.id}/decide`).send({ decision: 'decline', note: 'not now' });
      expect(res.status).toBe(200);
      const after = tracker.get(c.id)!;
      expect(after.status).toBe('withdrawn');
    });
    it('refuses a promise that is not waiting on the operator, and a bad decision', async () => {
      const c = tracker.record({ type: 'one-time-action', userRequest: 'x', agentResponse: 'y', followThroughOptOutReason: 'test' } as never);
      expect((await request(app).post(`/commitments/${c.id}/decide`).send({ decision: 'approve' })).status).toBe(409);
      expect((await request(app).post(`/commitments/${c.id}/decide`).send({ decision: 'maybe' })).status).toBe(400);
      expect((await request(app).post('/commitments/CMT-nope/decide').send({ decision: 'approve' })).status).toBe(404);
    });
  });

  // ── POST /commitments/:id/withdraw ─────────────────────

  describe('POST /commitments/:id/withdraw', () => {
    it('withdraws a commitment', async () => {
      const c = tracker.record({
        type: 'behavioral',
        userRequest: 'withdrawable',
        agentResponse: 'ok',
        behavioralRule: 'some rule',
      });

      const res = await request(app)
        .post(`/commitments/${c.id}/withdraw`)
        .send({ reason: 'Changed my mind' });

      expect(res.status).toBe(200);
      expect(res.body.withdrawn).toBe(true);

      // Verify it's actually withdrawn
      const check = tracker.get(c.id)!;
      expect(check.status).toBe('withdrawn');
    });

    it('rejects missing reason', async () => {
      const c = tracker.record({
        type: 'behavioral',
        userRequest: 'no-reason-test',
        agentResponse: 'ok',
        behavioralRule: 'rule',
      });

      const res = await request(app)
        .post(`/commitments/${c.id}/withdraw`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('reason');
    });

    it('returns 404 for non-existent commitment', async () => {
      const res = await request(app)
        .post('/commitments/CMT-999/withdraw')
        .send({ reason: 'gone' });

      expect(res.status).toBe(404);
    });
  });

  // ── POST /commitments/verify ───────────────────────────

  describe('POST /commitments/verify', () => {
    it('triggers verification and returns report', async () => {
      const res = await request(app)
        .post('/commitments/verify')
        .send();

      expect(res.status).toBe(200);
      expect(res.body.timestamp).toBeTruthy();
      expect(typeof res.body.active).toBe('number');
      expect(typeof res.body.verified).toBe('number');
      expect(typeof res.body.violated).toBe('number');
      expect(Array.isArray(res.body.violations)).toBe(true);
    });
  });

  // ── GET /commitments/context ───────────────────────────

  describe('GET /commitments/context', () => {
    it('returns behavioral context and health', async () => {
      const res = await request(app).get('/commitments/context');
      expect(res.status).toBe(200);
      expect(res.body.enabled).toBe(true);
      expect(typeof res.body.context).toBe('string');
      expect(res.body.health).toBeTruthy();
      expect(res.body.health.status).toBeTruthy();
    });
  });
});

// ── Tests with CommitmentTracker disabled ─────────────────────────

describe('Commitment API routes (disabled)', () => {
  let project: TempProject;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;

  beforeAll(() => {
    project = createTempProject();
    const mockSM = createMockSessionManager();
    server = new AgentServer({
      config: { ...fakeConfig, stateDir: project.stateDir },
      sessionManager: mockSM as any,
      state: project.state,
      // NO commitmentTracker — disabled state
    });
    app = server.getApp();
  });

  afterAll(() => {
    project.cleanup();
  });

  it('GET /commitments returns enabled: false', async () => {
    const res = await request(app).get('/commitments');
    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(false);
    expect(res.body.commitments).toEqual([]);
  });

  it('POST /commitments returns 404', async () => {
    const res = await request(app)
      .post('/commitments')
      .send({
        type: 'behavioral',
        userRequest: 'req',
        agentResponse: 'resp',
      });
    expect(res.status).toBe(404);
  });

  it('GET /commitments/:id returns 404', async () => {
    const res = await request(app).get('/commitments/CMT-001');
    expect(res.status).toBe(404);
  });

  it('POST /commitments/:id/withdraw returns 404', async () => {
    const res = await request(app)
      .post('/commitments/CMT-001/withdraw')
      .send({ reason: 'test' });
    expect(res.status).toBe(404);
  });

  it('POST /commitments/verify returns 404', async () => {
    const res = await request(app)
      .post('/commitments/verify')
      .send();
    expect(res.status).toBe(404);
  });

  it('GET /commitments/context returns enabled: false', async () => {
    const res = await request(app).get('/commitments/context');
    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(false);
    expect(res.body.context).toBe('');
  });
});
