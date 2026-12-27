import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';
import { mountProjectsRoutes } from '../../src/server/workProjectsRoutes.js';

it('settles a verified result across machines and undoes it without changing the project', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'inbox-settle-'));
  const now = Date.now();
  const row = { key: 'telegram:33', title: 'Garden', closing: 'first', binding: 'bound', by: 'owner-tap' as const,
    closedAt: new Date(now - 500).toISOString() };
  let reopened = false;
  const original = { ...row };
  const machine = (name: string) => {
    const inboxMarkers = new ConversationReadMarkerStore({ stateDir: path.join(root, name) });
    const app = express();
    app.use(express.json());
    app.use((_req, res, next) => { res.locals.dashboardScopedSession = true; next(); });
    let reads = 0;
    mountProjectsRoutes(app, { projects: () => [], verifiedClosings: () => { reads++; return reopened ? [] : [row]; }, inboxMarkers, bearerOk: () => false,
      boardFor: () => ({ status: 200, body: { lanes: [{ lane: 'waiting-on-you', cards: [] }] } }) });
    return { app, inboxMarkers, reads: () => reads, read: async () => (await request(app).get('/work/projects').set('X-Instar-Inbox', '1').expect(200)).body.settlements[0] };
  };
  const a = machine('a');
  const b = machine('b');
  try {
    expect((await request(a.app).get('/work/projects').expect(200)).body).not.toHaveProperty('settlements');
    const choice = await a.read();
    expect(await a.read()).toEqual(choice);
    expect(a.reads()).toBe(1);
    const change = { ...choice, throughMs: now - 1000 };
    await request(a.app).post('/work/projects/settle').send(change).expect(200);
    expect(a.reads()).toBe(2);
    b.inboxMarkers.ingestReplicatedAll(a.inboxMarkers.exportPage(null).records);
    const current = await b.read();
    expect(current.throughMs).toBe(change.throughMs);
    await request(b.app).post('/work/projects/settle').send(change).expect(409);
    await request(b.app).post('/work/projects/settle').send({ ...current, throughMs: null }).expect(200);
    a.inboxMarkers.ingestReplicatedAll(b.inboxMarkers.exportPage(null).records);
    expect((await a.read()).throughMs).toBeNull();
    expect(row).toEqual(original);
    const next = await a.read();
    reopened = true;
    await request(a.app).post('/work/projects/settle').send({ ...next, throughMs: now - 1000 }).expect(409);
  } finally {
    a.inboxMarkers.stop();
    b.inboxMarkers.stop();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/inbox-settle.test.ts' });
  }
});
