import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';
import { mountNeedsRoutes } from '../../src/server/needsRoutes.js';

it('moves one exact request, shows its revision, and restores it when due or a peer is missing', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inbox-reminder-'));
  let now = Date.now();
  const store = new ConversationReadMarkerStore({ stateDir, now: () => now });
  const items = ['Choose a pot', 'Choose a plant'].map((title, i) => ({
    title, id: 'q' + i, topicId: 123, status: 'OPEN', priority: 'HIGH', category: 'decision', updatedAt: new Date(now).toISOString(),
  }));
  const project = { conversationKey: 'telegram:33', title: 'Garden', lastVerdict: 'waiting-on-user', waitEpisode: '' };
  const projects: typeof project[] = [];
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { res.locals.dashboardScopedSession = req.get('Authorization') === 'Bearer test-owner'; next(); });
  mountNeedsRoutes(app, {
    inboxMarkers: store, now: () => now, agentName: () => 'Garden', machineId: () => 'garden',
    bearerOk: () => false, boardFor: () => ({ status: 503, body: {} }),
    read: async p => p === '/chief-of-staff' ? { status: 200, body: { projects, lease: { live: true, expiresAt: new Date(now + 3600000).toISOString() } } } : p === '/attention?scope=pool&status=OPEN' ? { status: 200, body: { items } } : { status: 503, body: {} },
  });
  const owner = { Authorization: 'Bearer test-owner' };
  const list = async (mode = 'active') => (await request(app).get('/needs?inbox=' + mode).set(owner).expect(200)).body;
  try {
    const first = await list();
    expect(first.count).toBe(2);
    const row = first.items.find((r: { title: string }) => r.title.includes('pot'));
    const change = { ...row.reminder, until: now + 60_000 };
    await request(app).post('/needs/reminder').send(change).expect(403);
    await request(app).post('/needs/reminder').set(owner).send(change).expect(200);
    await request(app).post('/needs/reminder').set(owner).send(change).expect(409);
    expect(await list()).toMatchObject({ count: 1, inbox: { active: 1, later: 1 }, items: [expect.objectContaining({ title: expect.stringContaining('plant') })] });
    expect((await list('later')).items[0].title).toBe(row.title);
    expect((await request(app).get('/needs').set(owner)).body.count).toBe(2);
    store.setCatchUpState('peer', { done: false, cursor: null, lastAttemptAt: now, failures: 1 });
    expect(await list()).toMatchObject({ count: 2, inbox: { available: false } });
    store.setCatchUpState('peer', { done: true, cursor: null, lastAttemptAt: now, failures: 0 });
    items[0].title = 'Choose the larger pot';
    expect((await list()).count).toBe(2);
    items[0].title = 'Choose a pot';
    now = change.until;
    expect((await list()).count).toBe(2);
    projects.push(project);
    const expiring = (await list()).items.find((r: { id: string }) => r.id.includes('cos:expiring'));
    expect(expiring).toBeDefined();
    expect(expiring.reminder).toBeUndefined();
    const question = async () => (await list()).items.find((r: { id: string }) => r.id.includes('cos:waiting:'));
    expect((await question()).reminder).toBeUndefined();
    project.waitEpisode = 'a'.repeat(16);
    const earlier = (await question()).reminder;
    await request(app).post('/needs/reminder').set(owner).send({ ...earlier, until: now + 60000 }).expect(200);
    expect(await question()).toBeUndefined();
    project.waitEpisode = 'b'.repeat(16);
    expect((await question()).reminder.ref).not.toBe(earlier.ref);
  } finally {
    store.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/integration/inbox-reminder.test.ts' });
  }
});
