import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommitmentReplicaStore, type ReplicatedCommitment } from '../../src/core/CommitmentsSync.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

function createMockSessionManager() {
  return { listRunningSessions: () => [], getSession: () => null };
}

describe('Commitments API lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let tracker: CommitmentTracker;
  let server: AgentServer;
  let replicas: CommitmentReplicaStore;
  let stopped = false;
  let app: ReturnType<AgentServer['getApp']>;
  const AUTH = 'test-commitments-lifecycle-e2e';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'commitments-lifecycle-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');

    const config: InstarConfig = {
      projectName: 'commitments-lifecycle-e2e',
      projectDir: tmpDir,
      stateDir,
      port: 0,
      authToken: AUTH,
      requestTimeoutMs: 10000,
      version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [],
      monitoring: {},
      updates: {},
    } as InstarConfig;

    tracker = new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });
    replicas = new CommitmentReplicaStore({ stateDir });
    server = new AgentServer({
      commitmentReplicaStore: replicas,
      config,
      sessionManager: createMockSessionManager() as any,
      state: new StateManager(stateDir),
      commitmentTracker: tracker,
    });
    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    if (!stopped) await server.stop();
    tracker.stop();
    SafeFsExecutor.safeRmSync(tmpDir, {
      recursive: true,
      force: true,
      operation: 'tests/e2e/commitments-api-lifecycle.test.ts',
    });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'commitments-lifecycle-e2e' });

  it('refuses a prose verification method through the live commitment route', async () => {
    const before = tracker.getAll().length;
    const res = await request(app).post('/commitments').set(auth()).send({
      type: 'one-time-action', userRequest: 'Review the research', agentResponse: 'I will review it',
      verificationMethod: 'Review documented evidence',
      followThroughOptOutReason: 'The work awaits research.',
    }).expect(400);
    expect(res.body.error).toContain('verificationMethod');
    expect(tracker.getAll()).toHaveLength(before);
  });

  it('refuses an unverifiable config-change through the live route', async () => {
    const before = tracker.getAll().length;
    const res = await request(app).post('/commitments').set(auth()).send({
      type: 'config-change', userRequest: 'Remove the daily delay', agentResponse: 'I will remove it',
      followThroughOptOutReason: 'legacy record without a deadline',
    }).expect(400);
    expect(res.body.error).toContain('configPath');
    expect(tracker.getAll()).toHaveLength(before);
  });

  it('opens, inspects, delivers, and closes a one-time follow-up commitment', async () => {
    const created = await request(app)
      .post('/commitments')
      .set(auth())
      .send({
        type: 'one-time-action',
        userRequest: 'Follow up on the release gate',
        agentResponse: 'I will follow up once the release gate is clear',
        topicId: 458,
        beaconEnabled: true,
        nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
      })
      .expect(201);

    expect(created.body).toMatchObject({
      type: 'one-time-action',
      status: 'pending',
      userRequest: 'Follow up on the release gate',
      agentResponse: 'I will follow up once the release gate is clear',
      topicId: 458,
      source: 'agent',
      verificationCount: 0,
      violationCount: 0,
    });
    expect(created.body.id).toMatch(/^CMT-\d{3}$/);
    expect(created.body.createdAt).toBeTruthy();

    const id = created.body.id;
    const initialLookup = await request(app)
      .get(`/commitments/${id}`)
      .set(auth())
      .expect(200);
    expect(initialLookup.body.status).toBe('pending');
    expect(initialLookup.body.agentResponse).toBe(created.body.agentResponse);

    const activeBefore = await request(app)
      .get('/commitments?status=active')
      .set(auth())
      .expect(200);
    expect(activeBefore.body.commitments.map((c: any) => c.id)).toContain(id);

    const bare = await request(app).post(`/commitments/${id}/deliver`).set(auth()).send({}).expect(400);
    expect(bare.body.error).toBe('proof-needed');

    const delivered = await request(app)
      .post(`/commitments/${id}/deliver`)
      .set(auth())
      .send({ deliveryMessageId: 'telegram-458-test' })
      .expect(200);

    expect(delivered.body.delivered).toBe(true);
    expect(delivered.body.id).toBe(id);
    expect(delivered.body.commitment.status).toBe('delivered');
    expect(delivered.body.commitment.resolvedAt).toBeTruthy();
    expect(delivered.body.commitment.deliveryMessageId).toBe('telegram-458-test');

    const finalLookup = await request(app)
      .get(`/commitments/${id}`)
      .set(auth())
      .expect(200);
    expect(finalLookup.body.status).toBe('delivered');
    expect(finalLookup.body.resolvedAt).toBe(delivered.body.commitment.resolvedAt);

    const activeAfter = await request(app)
      .get('/commitments?status=active')
      .set(auth())
      .expect(200);
    expect(activeAfter.body.commitments.map((c: any) => c.id)).not.toContain(id);

    const pendingAfter = await request(app).get('/commitments?status=pending').set(auth()).expect(200);
    expect(pendingAfter.body.commitments.map((c: any) => c.id)).not.toContain(id);
    const unknown = await request(app).get('/commitments?status=open').set(auth()).expect(400);
    expect(unknown.body.error).toContain('active, pending');
  });

  // ── C1+C2 "The Agent Carries the Loop" — feature is ALIVE (Testing Integrity
  //    Tier 3): the owner⟂blockedOn fields + the new routes return real results
  //    (not 404/503) through the production AgentServer wiring. ──
  it('C1+C2: owner/blockedOn round-trip + probe + transition routes are alive', async () => {
    const created = await request(app)
      .post('/commitments')
      .set(auth())
      .send({
        type: 'one-time-action',
        userRequest: 'wait on CI to go green',
        agentResponse: 'monitoring CI',
        topicId: 459,
        owner: 'agent',
        blockedOn: 'external',
        beaconEnabled: true,
        nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
      })
      .expect(201);
    expect(created.body.owner).toBe('agent');
    expect(created.body.blockedOn).toBe('external');
    const id = created.body.id;

    // probe route alive — records lastProbe, resets the staleness window.
    const probed = await request(app)
      .post(`/commitments/${id}/probe`)
      .set(auth())
      .send({ checked: 'CI run #99', readinessSignal: 'all green' })
      .expect(200);
    expect(probed.body.probed).toBe(true);
    expect(probed.body.lastProbe.checked).toBe('CI run #99');

    // transition route alive — guarded in-place state change (re-runs the gate).
    const transitioned = await request(app)
      .post(`/commitments/${id}/transition`)
      .set(auth())
      .send({ blockedOn: 'none' })
      .expect(200);
    expect(transitioned.body.transitioned).toBe(true);
    expect(transitioned.body.blockedOn).toBe('none');
    expect(transitioned.body.id).toBe(id); // in place — no close-and-reopen

    // forward gate over HTTP: user-authorization without actionClass → 400.
    await request(app)
      .post('/commitments')
      .set(auth())
      .send({
        type: 'one-time-action',
        userRequest: 'need approval',
        agentResponse: 'awaiting your ok',
        owner: 'user',
        blockedOn: 'user-authorization',
        followThroughOptOutReason: 'Blocked on an explicit user authorization decision.',
      })
      .expect(400);
  });

  it('saves pending replica rows when the server stops', async () => {
    const read = () => new CommitmentReplicaStore({ stateDir }).cursorFor('m_peer').sinceSeq;
    for (const seq of [1, 2]) {
      const row = { id: 'item-' + seq, originMachineId: 'm_peer', lastMutatedSeq: seq } as ReplicatedCommitment;
      replicas.applyPage('m_peer', { incarnation: 'first', replicationSeq: seq, records: [row], nextSinceSeq: seq, done: true });
    }
    const beforeStop = read();
    await server.stop();
    stopped = true;
    expect(beforeStop).toBe(1);
    expect(read()).toBe(2);
    expect(new CommitmentReplicaStore({ stateDir }).allReplicas()[0].records).toHaveLength(2);
  });
});
