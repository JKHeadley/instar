import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import type { OrderBlock } from '../../src/orders/orderModel.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

function createMockSessionManager() {
  return { listRunningSessions: () => [], getSession: () => null };
}

/** An order between two of our own sessions: the only kind of row that ends by its age. */
const ORDER: OrderBlock = {
  orderId: 'ord_example', issuer: { conversationKey: 'telegram:1', verified: true }, assignee: { conversationKey: 'telegram:2' },
  expectedResult: 'example result', kind: 'routine', dueAt: '2026-06-01T12:00:00.000Z', createdAt: '2026-06-01T08:00:00.000Z', history: [],
};

describe('Commitment auto-expiry API lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let tracker: CommitmentTracker;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  const AUTH = 'test-commitment-auto-expiry-e2e';
  const now = new Date('2026-07-10T12:00:00.000Z');

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'commitment-auto-expiry-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');

    const config: InstarConfig = {
      projectName: 'commitment-auto-expiry-e2e',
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

    tracker = new CommitmentTracker({
      stateDir,
      liveConfig: new LiveConfig(stateDir),
      autoExpiry: { enabled: true, maxAgeDays: 21, sweepIntervalMs: 21_600_000, dryRun: false },
    });
    server = new AgentServer({
      config,
      sessionManager: createMockSessionManager() as any,
      state: new StateManager(stateDir),
      commitmentTracker: tracker,
    });
    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    tracker.stop();
    SafeFsExecutor.safeRmSync(tmpDir, {
      recursive: true,
      force: true,
      operation: 'tests/e2e/commitment-auto-expiry-api-lifecycle.test.ts',
    });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'commitment-auto-expiry-e2e' });

  it('removes an auto-expired commitment from the active API view while preserving the record', async () => {
    const created = await request(app)
      .post('/commitments')
      .set(auth())
      .send({
        type: 'one-time-action',
        userRequest: 'Merge old PR when CI goes green',
        agentResponse: 'I will merge when CI is green',
        topicId: 458,
        beaconEnabled: true,
        nextUpdateDueAt: '2099-01-01T00:00:00.000Z',
      })
      .expect(201);

    const id = created.body.id;
    const old = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    await tracker.mutate(id, c => ({ ...c, createdAt: old, order: ORDER }));

    expect(tracker.sweepAutoExpiry(now).expired).toBe(1);

    const active = await request(app)
      .get('/commitments?status=active')
      .set(auth())
      .expect(200);
    expect(active.body.commitments.map((c: any) => c.id)).not.toContain(id);

    const lookup = await request(app)
      .get(`/commitments/${id}`)
      .set(auth())
      .expect(200);
    expect(lookup.body.status).toBe('expired');
    expect(lookup.body.resolution).toBe('auto-expired after 30 days with no recorded activity; outcome unknown (not confirmed completed). Re-open it if it still matters.');
    // CMT-1118: the sweep's ids are on the durable review ledger.
    const ledgerRows = fs.readFileSync(path.join(stateDir, 'logs', 'commitments-auto-expiry.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(ledgerRows.at(-1)).toMatchObject({ dryRun: false, expired: 1, items: [{ id, class: 'no-activity' }] });
  });

  it('CMT-1132: a hold set over the API keeps a row out of the sweep until it is cleared', async () => {
    const created = await request(app)
      .post('/commitments')
      .set(auth())
      .send({ type: 'one-time-action', userRequest: 'Rotate token in 2027', agentResponse: 'I will', followThroughOptOutReason: 'long-range duty' })
      .expect(201);
    const id = created.body.id;
    // A hold-only PATCH works even on a row whose beacon shape a beacon PATCH would refuse.
    await tracker.mutate(id, c => ({ ...c, beaconEnabled: true, topicId: undefined, order: ORDER }));
    await tracker.mutate(id, c => ({ ...c, createdAt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString() }));

    await request(app).patch(`/commitments/${id}`).set(auth()).send({ autoExpiryHold: 'yes' }).expect(400);
    await request(app).patch(`/commitments/${id}`).set(auth()).send({ autoExpiryHold: { reason: '   ' } }).expect(400);
    const held = await request(app).patch(`/commitments/${id}`).set(auth()).send({ autoExpiryHold: { reason: 'due 2027-09' } }).expect(200);
    expect(held.body.autoExpiryHold).toMatchObject({ reason: 'due 2027-09', setAt: expect.any(String) });
    expect(tracker.sweepAutoExpiry(now).expired).toBe(0);
    expect((await request(app).get(`/commitments/${id}`).set(auth()).expect(200)).body.autoExpiryHold.reason).toBe('due 2027-09');

    await request(app).patch(`/commitments/${id}`).set(auth()).send({ autoExpiryHold: null }).expect(200);
    expect(tracker.sweepAutoExpiry(now).expired).toBe(1);
  });

  it('a promise stays in the active view however old it is, and one that ended by time comes back when it is reopened', async () => {
    const created = await request(app).post('/commitments').set(auth())
      .send({ type: 'one-time-action', userRequest: 'Water the example plants', agentResponse: 'I will', followThroughOptOutReason: 'no date was named' })
      .expect(201);
    const id = created.body.id;
    await tracker.mutate(id, c => ({ ...c, createdAt: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString() }));
    expect(tracker.sweepAutoExpiry(now)).toMatchObject({ expired: 0, leftOpen: { 'opted-out': 1 } });
    const activeIds = async () => (await request(app).get('/commitments?status=active').set(auth()).expect(200)).body.commitments.map((c: any) => c.id);
    expect(await activeIds()).toContain(id);

    // As an earlier version left it: ended by its age, long ago.
    await tracker.mutate(id, c => ({ ...c, status: 'expired', resolvedAt: '2026-01-05T12:00:00.000Z', resolution: 'auto-expired', softDeadlineAt: '2026-01-04T12:00:00.000Z', checkInAt: '2026-01-04T12:00:00.000Z' }));
    expect(await activeIds()).not.toContain(id);
    const back = await request(app).post(`/commitments/${id}/reopen`).set(auth()).send({ reason: 'the plants still need water' }).expect(200);
    expect(back.body).toMatchObject({ reopened: true, commitment: { status: 'pending', priorClosures: [{ status: 'expired', resolution: 'auto-expired' }] } });
    // Its old time is named for the caller, and no longer makes the open promise late.
    expect(back.body.deadlinePassed).toEqual(['checkInAt', 'softDeadlineAt']);
    expect(back.body.redate).toContain('new checkInAt, softDeadlineAt');
    expect(back.body.commitment.softDeadlineAt).toBeUndefined();
    expect(await activeIds()).toContain(id);
  });
});
