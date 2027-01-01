/**
 * Server-side tests for PATCH /commitments/:id and GET /commitments/active-context.
 *
 * Stands up an express app with the real router and a minimal RouteContext
 * (only commitmentTracker + auth-bypass wiring) to exercise the validators
 * end-to-end.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function tmpState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt-patch-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ authToken: 'test' }));
  return { dir, cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/commitments-patch-route.test.ts:23' }) };
}

interface Server { url: string; close: () => Promise<void>; }
async function listen(app: express.Express): Promise<Server> {
  return new Promise(resolve => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>(r => srv.close(() => r())),
      });
    });
  });
}

function buildApp(tracker: CommitmentTracker): express.Express {
  const app = express();
  app.use(express.json());
  // Minimal ctx — the routes we exercise only touch commitmentTracker and
  // config.authToken. We provide a stub config object for middleware expectations.
  const ctx: any = {
    commitmentTracker: tracker,
    config: { authToken: 'test', stateDir: '/tmp', port: 0 },
    stateDir: '/tmp',
    // Route modules access various optional subsystems via `ctx` — leave them
    // undefined; the commitments routes we test don't touch them.
  };
  const router = createRoutes(ctx);
  app.use(router);
  return app;
}

describe('PATCH /commitments/:id + active-context', () => {
  let dir: string; let cleanup: () => void;
  let tracker: CommitmentTracker;
  let server: Server;

  beforeEach(async () => {
    ({ dir, cleanup } = tmpState());
    tracker = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir) });
    server = await listen(buildApp(tracker));
  });
  afterEach(async () => { await server.close(); cleanup(); });

  async function api(path: string, init?: RequestInit) {
    const res = await fetch(server.url + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  }

  it('PATCH updates nextUpdateDueAt via mutate surface', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 1, beaconEnabled: true,
      nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    const r = await api(`/commitments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ nextUpdateDueAt: '2099-06-01T00:00:00Z', cadenceMs: 90_000 }),
    });
    expect(r.status).toBe(200);
    expect(r.body.nextUpdateDueAt).toBe('2099-06-01T00:00:00Z');
    expect(r.body.cadenceMs).toBe(90_000);
    // Version must have bumped (CAS invariant).
    expect(typeof r.body.version).toBe('number');
    expect(r.body.version).toBeGreaterThan(0);
  });

  it('PATCH moves the next update only together with the older times, and names those it would leave behind', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y', topicId: 1,
      nextUpdateDueAt: '2099-01-01T00:00:00Z', softDeadlineAt: '2099-01-02T00:00:00Z', checkInAt: '2099-01-03T00:00:00Z', hardDeadlineAt: '2099-09-01T00:00:00Z',
    });
    const patch = (body: unknown) => api(`/commitments/${c.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    const before = tracker.get(c.id);
    const refused = await patch({ nextUpdateDueAt: '2099-06-01T00:00:00Z', priority: 'low' });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toContain('checkInAt is still 2099-01-03T00:00:00Z and softDeadlineAt is still 2099-01-02T00:00:00Z');
    expect(refused.body.error).not.toContain('hardDeadlineAt');
    expect(tracker.get(c.id)).toEqual(before);
    const moved = await patch({ nextUpdateDueAt: '2099-06-01T00:00:00Z', softDeadlineAt: '2099-06-02T00:00:00Z', checkInAt: null });
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({ nextUpdateDueAt: '2099-06-01T00:00:00Z', softDeadlineAt: '2099-06-02T00:00:00Z', everHigh: true });
    expect(moved.body.checkInAt).toBeUndefined();
  });

  it('PATCH sets a new check-in, which gets its own reminder; a sent one holds nothing back', async () => {
    const c = tracker.record({ type: 'one-time-action', userRequest: 'x', agentResponse: 'y', topicId: 1, checkInAt: '2026-01-03T00:00:00Z' });
    await tracker.mutate(c.id, (x) => ({ ...x, checkInReminderSentAt: '2026-01-03T00:01:00Z', checkInReminderAttempts: 1 }));
    const patch = (body: unknown) => api(`/commitments/${c.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    expect((await patch({ nextUpdateDueAt: '2099-01-01T00:00:00Z' })).status).toBe(200);
    expect((await patch({ checkInAt: '2099-01-05' })).status).toBe(400); // a bare date is an hour nobody chose
    expect(tracker.get(c.id)!.checkInReminderSentAt).toBe('2026-01-03T00:01:00Z');
    const moved = await patch({ checkInAt: '2099-01-05T09:00:00Z' });
    expect(moved.body.checkInAt).toBe('2099-01-05T09:00:00Z');
    expect([moved.body.checkInReminderSentAt, moved.body.checkInReminderAttempts]).toEqual([undefined, undefined]);
  });

  it('PATCH rejects unknown fields with 400', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 1, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    const r = await api(`/commitments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'violated' }),
    });
    expect(r.status).toBe(400);
    expect(String(r.body.error)).toMatch(/Unknown field/);
    expect(String(r.body.error)).toContain('answersMessageId');
  });

  it('PATCH rejects clearing all deadline markers when beaconEnabled stays true', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 1, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    const r = await api(`/commitments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ nextUpdateDueAt: null }),
    });
    expect(r.status).toBe(400);
    expect(String(r.body.error)).toMatch(/at least one of nextUpdateDueAt/);
  });

  it('PATCH on terminal commitment returns 409', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 1, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    tracker.deliver(c.id, 'msg-1');
    const r = await api(`/commitments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ cadenceMs: 60_000 }),
    });
    expect(r.status).toBe(409);
  });

  it('PATCH rejects non-numeric cadenceMs', async () => {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 1, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    const r = await api(`/commitments/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ cadenceMs: 'fast' }),
    });
    expect(r.status).toBe(400);
    expect(String(r.body.error)).toMatch(/cadenceMs/);
  });

  it('GET /commitments/active-context emits a bounded <active_commitments> snippet', async () => {
    for (let i = 0; i < 23; i++) {
      tracker.record({
        type: 'one-time-action', userRequest: `r${i}`, agentResponse: `a${i}`,
        topicId: 100 + i, beaconEnabled: true,
        nextUpdateDueAt: '2099-01-01T00:00:00Z',
      });
    }
    const r = await api('/commitments/active-context');
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(23);
    expect(r.body.shown).toBe(20);
    expect(r.body.snippet).toContain('<active_commitments>');
    expect(r.body.snippet).toContain('+ 3 more');
    expect(r.body.snippet).toContain('</active_commitments>');
    // The JSON body should include 20 entries.
    const match = r.body.snippet.match(/\[.*\]/s);
    expect(match).toBeTruthy();
    const arr = JSON.parse(match![0]);
    expect(arr.length).toBe(20);
    // Shape check.
    expect(arr[0]).toHaveProperty('id');
    expect(arr[0]).toHaveProperty('promiseText');
    expect(arr[0]).toHaveProperty('nextUpdateDueAt');
    expect(arr[0]).toHaveProperty('atRisk');
  });
});
