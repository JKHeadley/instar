import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { EvolutionManager } from '../../src/core/EvolutionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const tmpDirs: string[] = [];

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    try {
      SafeFsExecutor.safeRmSync(dir, {
        recursive: true,
        force: true,
        operation: 'tests/integration/evolution-actions-patch-route.test.ts',
      });
    } catch {
      // Test cleanup only.
    }
  }
});

function makeHarness(coordinator?: number, telegram?: unknown): { app: express.Express; evolution: EvolutionManager } {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'evolution-actions-patch-'));
  tmpDirs.push(stateDir);
  const evolution = new EvolutionManager({ stateDir });
  const ctx = {
    config: { authToken: '', stateDir, projectDir: stateDir, port: 0 },
    state: { get: (key: string) => key === 'chief-of-staff-topic' ? coordinator : undefined },
    telegram,
    evolution,
    classReviewStore: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return { app, evolution };
}

function addAction(evolution: EvolutionManager) {
  return evolution.addAction({
    title: 'Original title',
    description: 'Original description',
    priority: 'medium',
  });
}

describe('PATCH /evolution/actions/:id strict update body', () => {
  it('rejects unsupported fields instead of acknowledging a discarded write', async () => {
    const { app, evolution } = makeHarness();
    const action = addAction(evolution);

    const res = await request(app)
      .patch(`/evolution/actions/${action.id}`)
      .send({ title: 'Corrected title' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: 'Unsupported field(s): title',
      unsupportedFields: ['title'],
      supportedFields: ['status', 'resolution', 'autoExpiryHold', 'dueBy'],
    });
    const stored = evolution.listActions({}).find((item) => item.id === action.id);
    expect(stored?.title).toBe('Original title');
  });

  it('still applies supported status and resolution updates', async () => {
    const { app, evolution } = makeHarness();
    const action = addAction(evolution);

    const res = await request(app)
      .patch(`/evolution/actions/${action.id}`)
      .send({ status: 'completed', resolution: 'Verified complete' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, id: action.id, status: 'completed' });
    const stored = evolution.listActions({}).find((item) => item.id === action.id);
    expect(stored?.status).toBe('completed');
    expect(stored?.resolution).toBe('Verified complete');
    expect(stored?.completedAt).toEqual(expect.any(String));
  });

  it('rejects a body with no usable update field', async () => {
    const { app, evolution } = makeHarness();
    const action = addAction(evolution);

    const res = await request(app)
      .patch(`/evolution/actions/${action.id}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Request body must include at least one supported field: status, resolution, autoExpiryHold, dueBy');
    const stored = evolution.listActions({}).find((item) => item.id === action.id);
    expect(stored?.status).toBe('pending');
    expect(stored?.resolution).toBeUndefined();
  });

  it('keeps the missing-action path as a 404 after validating a usable update', async () => {
    const { app } = makeHarness();

    const res = await request(app)
      .patch('/evolution/actions/ACT-999')
      .send({ status: 'in_progress' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Action not found');
  });

  it('keeps invalid status rejected before any write', async () => {
    const { app, evolution } = makeHarness();
    const action = addAction(evolution);

    const res = await request(app)
      .patch(`/evolution/actions/${action.id}`)
      .send({ status: 'implemented' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('"status" must be one of: pending, in_progress, completed, cancelled');
    const stored = evolution.listActions({}).find((item) => item.id === action.id);
    expect(stored?.status).toBe('pending');
  });
});

describe('CMT-1132 action hold and archive routes', () => {
  it('sets, refuses and clears a hold', async () => {
    const { app, evolution } = makeHarness();
    const action = addAction(evolution);
    await request(app).patch(`/evolution/actions/${action.id}`).send({ autoExpiryHold: { reason: ' ' } }).expect(400);
    await request(app).patch(`/evolution/actions/${action.id}`).send({ autoExpiryHold: { reason: 'review 10-30' } }).expect(200);
    expect(evolution.listActions({})[0].autoExpiryHold).toMatchObject({ reason: 'review 10-30' });
    await request(app).patch(`/evolution/actions/${action.id}`).send({ autoExpiryHold: null }).expect(200);
    expect(evolution.listActions({})[0].autoExpiryHold).toBeUndefined();
  });

  it('lists the archive and restores from it', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'evolution-actions-archive-'));
    tmpDirs.push(stateDir);
    const evolution = new EvolutionManager({ stateDir, autoExpiry: { enabled: false, maxAgeDays: 1, dryRun: false } });
    const ctx = { config: { authToken: '', stateDir, projectDir: stateDir, port: 0 }, evolution, classReviewStore: null, startTime: new Date() } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use('/', createRoutes(ctx));

    const action = addAction(evolution);
    const queue = path.join(stateDir, 'state', 'evolution', 'action-queue.json');
    const state = JSON.parse(fs.readFileSync(queue, 'utf8'));
    state.actions[0].createdAt = '2026-01-01T00:00:00.000Z';
    fs.writeFileSync(queue, JSON.stringify(state));
    expect(evolution.runActionAutoExpirySweep()).toMatchObject({ expired: 1 });

    const listed = await request(app).get('/evolution/actions/archive').expect(200);
    expect(listed.body.count).toBe(1);
    expect(listed.body.entries[0].action).toMatchObject({ id: action.id, description: 'Original description' });

    await request(app).post('/evolution/actions/ACT-999/restore').expect(404);
    const restored = await request(app).post(`/evolution/actions/${action.id}/restore`).expect(200);
    expect(restored.body.action).toMatchObject({ id: action.id, status: 'pending' });
    expect(evolution.listActions({}).map((item) => item.id)).toEqual([action.id]);
    await request(app).post(`/evolution/actions/${action.id}/restore`).expect(404);
  });
});

describe('PATCH /evolution/actions/:id and correction class reviews (CMT-2086)', () => {
  it('completing a class-review action marks the process arm shipped and writes no grade (the route has no PIN)', async () => {
    const { ClassReviewStore } = await import('../../src/monitoring/ClassReviewStore.js');
    const { FeatureEvidenceLog, setFeatureEvidenceLog } = await import('../../src/monitoring/FeatureEvidenceLog.js');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'evolution-actions-grade-'));
    tmpDirs.push(stateDir);
    const evidence = new FeatureEvidenceLog({ projectDir: stateDir, machine: 't', instarVersion: 'test' });
    setFeatureEvidenceLog(evidence);
    try {
      const store = new ClassReviewStore({ dbPath: ':memory:', machineId: 't' });
      store.ensureShell({ dedupeKey: 'infra-gap:abc123', correctionId: 'c1', origin: 'operator-attributed' });
      store.fill('infra-gap:abc123', { standardReview: { verdict: 'not-applicable', isPolicyRelaxation: false },
        processReview: { verdict: 'process-gap', proposedDelta: 'p' }, rationale: 'r', confidence: 'high' });
      const evolution = new EvolutionManager({ stateDir });
      const ctx = { config: { authToken: '', stateDir, projectDir: stateDir, port: 0 }, evolution, classReviewStore: store, startTime: new Date() } as unknown as RouteContext;
      const app = express();
      app.use(express.json());
      app.use('/', createRoutes(ctx));
      const action = evolution.addAction({ title: 'fix the gap', description: 'd', priority: 'medium', tags: ['class-review:infra-gap:abc123'] } as any);
      const res = await request(app).patch(`/evolution/actions/${action.id}`).send({ status: 'completed', resolution: 'done' });
      expect(res.status).toBe(200);
      expect(store.get('infra-gap:abc123')?.processOutcome).toBe('shipped');
      const rows = fs.existsSync(evidence.filePath)
        ? fs.readFileSync(evidence.filePath, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.kind === 'outcome')
        : [];
      expect(rows).toHaveLength(0);
    } finally {
      setFeatureEvidenceLog(null);
    }
  });
});

describe('The agent work list', () => {
  it('closes only its own open Telegram reminder and does so once', async () => {
    const row = { id: 'evolution-overdue', sourceContext: 'other', status: 'OPEN' };
    const closed: unknown[] = [];
    const { app } = makeHarness(42, {
      getAttentionItem: (id: string) => id === row.id ? row : undefined,
      clearAttentionCondition: (match: unknown, resolution: string) => {
        closed.push([match, resolution]);
        row.status = 'DONE';
      },
    });
    const run = async () => { expect((await request(app).post('/evolution/actions/work-list')).status).toBe(200); };
    await run();
    expect(closed).toEqual([]);
    row.sourceContext = 'evolution-overdue-check';
    await run();
    await run();
    expect(closed).toEqual([[{ id: row.id }, 'Agents work through these tasks themselves now']]);
  });

  it('shows the work list in session briefs only without a configured coordinator', async () => {
    for (const topic of [undefined, 42]) {
      const { app, evolution } = makeHarness(topic);
      evolution.addAction({ title: 'Repair', description: 'Fixture', dueBy: '2020-01-01' });
      expect((await request(app).post('/evolution/actions/work-list')).status).toBe(200);
      const brief = await request(app).get('/evolution/session-brief').expect(200);
      expect(brief.body.lines.join().includes('/evolution/actions/work-list')).toBe(!topic);
      expect((await request(app).get('/evolution/actions/work-list')).body.actions).toHaveLength(1);
    }
  });

  it('keeps unanswered actions local and accepts only a day or a documented outcome', async () => {
    const { app, evolution } = makeHarness();
    const action = () => evolution.addAction({ title: 'Internal', description: 'Private detail', dueBy: '2020-01-01' });
    const day = action(), done = action(), dropped = action();
    const list = '/evolution/actions/work-list';
    const patch = (id: string, body: object) => request(app).patch('/evolution/actions/' + id).send(body);
    expect((await request(app).post(list)).body.count).toBe(3);
    expect((await request(app).get(list)).body.actions.map((a: { id: string }) => a.id)).toEqual([day.id, done.id, dropped.id]);
    for (const dueBy of ['bad', '2099-02-30', '2001-01-01', '2099', null]) {
      expect((await patch(day.id, { dueBy })).status).toBe(400);
    }
    expect((await patch(done.id, { status: 'completed' })).status).toBe(400);
    expect((await patch(dropped.id, { status: 'cancelled', resolution: ' ' })).status).toBe(400);
    expect((await patch(day.id, { status: 'in_progress' })).status).toBe(200);
    expect((await request(app).get(list)).body.actions).toHaveLength(3);
    expect((await patch(day.id, { dueBy: '2099-03-01' })).status).toBe(200);
    expect((await patch(done.id, { status: 'completed', resolution: 'Verified on release 5' })).status).toBe(200);
    expect((await patch(dropped.id, { status: 'cancelled', resolution: 'Superseded by the new reader' })).status).toBe(200);
    expect((await request(app).get(list)).body.actions).toEqual([]);
    expect((await request(app).post(list)).body.count).toBe(0);
    expect(evolution.listActions().find(a => a.id === day.id)?.dueBy).toBe('2099-03-01');
    expect((await patch(done.id, { status: 'pending' })).status).toBe(200);
    expect((await request(app).post(list)).body.count).toBe(1);
  });

  it('retires both reminder endpoints', async () => {
    const { app } = makeHarness();
    expect((await request(app).get('/evolution/actions/undated-resurfacer')).status).toBe(404);
    expect((await request(app).post('/evolution/actions/undated-resurfacer/pass')).status).toBe(404);
  });
});
