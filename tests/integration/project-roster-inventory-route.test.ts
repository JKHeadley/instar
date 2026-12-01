/**
 * GET /projects/roster-inventory through the production route table with real auth and a real
 * JSON-backed registry (docs/specs/project-roster-shadow-inventory.md).
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const dirs: string[] = [];
const headers = { Authorization: 'Bearer fixture-bearer', 'X-Instar-Request': '1' };
const endpoint = '/projects/roster-inventory';

afterEach(() => {
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'project-roster-inventory-test' });
});

type Bindings = Array<{ conversationKey: string; initiativeId: string | null; bindingHlc: unknown; goal: string; title?: string }> | null;

async function fixture(opts: { roster?: () => Bindings; noLoop?: boolean; corrupt?: string; authToken?: string; coordinator?: unknown; peers?: () => unknown[] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roster-inventory-'));
  dirs.push(dir);
  if (opts.corrupt !== undefined) fs.writeFileSync(path.join(dir, 'initiatives.json'), opts.corrupt);
  const tracker = new InitiativeTracker(dir);
  if (opts.corrupt === undefined) {
    await tracker.create({ id: 'momentum', kind: 'project', title: 'Project Momentum', description: 'd', phases: [{ id: 'p', name: 'P' }] });
    await tracker.update('momentum', { telegramTopicId: '150870' });
    await tracker.create({ id: 'disk', kind: 'project', title: 'Disk Space', description: 'd', phases: [{ id: 'p', name: 'P' }] });
    await tracker.update('disk', { telegramTopicId: '140571' });
    await tracker.create({ id: 'a-task', kind: 'task', title: 'A task', description: 'd', phases: [{ id: 'p', name: 'P' }] });
  }
  const roster = opts.roster ?? (() => [{ conversationKey: 'telegram:150870', initiativeId: 'momentum', bindingHlc: { physical: 1, logical: 0, node: 'm_a' }, goal: 'Keep projects moving' }]);
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => opts.authToken ?? 'fixture-bearer', 'echo'));
  app.use(createRoutes({
    config: { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, sessions: {}, scheduler: {}, authToken: opts.authToken ?? 'fixture-bearer' },
    startTime: new Date(), scheduler: null, initiativeTracker: tracker,
    chiefOfStaffLoop: opts.noLoop ? null : { rosterBindingsComplete: roster },
    coordinator: opts.coordinator ?? { enabled: false },
    meshSelfId: 'm_self',
    resolvePeerUrls: opts.peers ?? (() => []),
    sessionManager: { listRunningSessions: () => [] },
    state: { get: () => undefined, getCoherenceJournal: () => undefined },
  } as unknown as RouteContext));
  return { app, tracker };
}

describe('GET /projects/roster-inventory', () => {
  it('joins the registry with the roster, reads projects only, and is not shadowed by /projects/:id', async () => {
    const { app } = await fixture();
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body.authority).toBe('none');
    expect(r.body.complete).toBe(true);
    const byKey = Object.fromEntries(r.body.rows.map((x: { conversationKey: string; class: string }) => [x.conversationKey, x.class]));
    expect(byKey['telegram:150870']).toBe('both');
    expect(byKey['telegram:140571']).toBe('registry-only');
    expect(JSON.stringify(r.body.rows)).not.toContain('a-task');
    expect(r.body.coverage.registry).toMatchObject({ state: 'current', store: 'json' });
  });

  it('a failed roster read gives unknown-source rows and complete: false, never registry-only', async () => {
    const { app } = await fixture({ roster: () => null });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body.complete).toBe(false);
    expect(r.body.counts['registry-only']).toBe(0);
    const byKey = Object.fromEntries(r.body.rows.map((x: { conversationKey: string; class: string }) => [x.conversationKey, x.class]));
    expect(byKey['telegram:150870']).toBe('unknown-source');
    expect(byKey['telegram:140571']).toBe('unknown-source');
    expect(r.body.coverage.roster).toEqual({ state: 'failed', reason: 'roster-failed' });
  });

  it('with the Chief of Staff off, the roster is reported off', async () => {
    const { app } = await fixture({ noLoop: true });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body.coverage.roster).toEqual({ state: 'off', reason: 'chief-of-staff-off' });
    expect(r.body.complete).toBe(false);
  });

  it.each(['{ not json', '{}', 'null'])('a registry file holding %s is reported as failed, never as an empty list', async (corrupt) => {
    const { app } = await fixture({ corrupt });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.status).toBe(200);
    expect(r.body.coverage.registry).toMatchObject({ state: 'failed', reason: 'registry-load-failed' });
    expect(r.body.counts['roster-only']).toBe(0);
    expect(r.body.rows.find((x: { conversationKey: string }) => x.conversationKey === 'telegram:150870')?.class).toBe('unknown-source');
    expect(r.body.complete).toBe(false);
  });

  it('a healthy empty inventory is complete', async () => {
    const { app, tracker } = await fixture({ roster: () => [] });
    await tracker.remove('momentum'); await tracker.remove('disk');
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body.complete).toBe(true);
    expect(r.body.rows).toEqual([]);
  });

  it('refuses anything but the master bearer', async () => {
    const { app } = await fixture();
    expect((await request(app).get(endpoint)).status).toBe(401);
    expect((await request(app).get(endpoint).set({ Authorization: 'Bearer dst_not-the-master' })).status).not.toBe(200);
    expect((await request(app).get(endpoint).set({ ...headers, Authorization: 'Bearer wrong' })).status).not.toBe(200);
  });

  it('fails closed when no master token is configured', async () => {
    const { app } = await fixture({ authToken: '' });
    const r = await request(app).get(endpoint).set({ 'X-Instar-Request': '1' });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('master-token-not-configured');
  });

  it('on a single machine, scope=local is a full answer from this machine', async () => {
    const { app } = await fixture();
    const r = await request(app).get(`${endpoint}?scope=local`).set(headers);
    expect(r.body.coverage.holder.code).toBe('self');
    expect(r.body.complete).toBe(true);
    expect(r.body.rows.map((x: { class: string }) => x.class).sort()).toEqual(['both', 'registry-only']);
  });

  const standby = (holder: string | null) => ({ enabled: true, holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: holder, leaseEpoch: 7 }) });

  it('on a standby, a forwarded request keeps roster rows but never answers from the local registry', async () => {
    const { app } = await fixture({ coordinator: standby('m_holder'), roster: () => [
      { conversationKey: 'telegram:150870', initiativeId: 'momentum', bindingHlc: null, goal: 'g' },
      { conversationKey: 'slack:C1', initiativeId: null, bindingHlc: null, goal: 'g' },
    ] });
    const r = await request(app).get(`${endpoint}?scope=local`).set(headers);
    expect(r.body.coverage.holder).toMatchObject({ code: 'holder-not-self', machineId: 'm_holder', epoch: 7 });
    expect(r.body.coverage.registry).toMatchObject({ state: 'failed', reason: 'holder-not-self' });
    const byKey = Object.fromEntries(r.body.rows.map((x: { conversationKey: string; class: string }) => [x.conversationKey, x.class]));
    expect(byKey['telegram:150870']).toBe('unknown-source');
    expect(byKey['slack:C1']).toBe('not-comparable');
    expect(r.body.counts['registry-only']).toBe(0);
    expect(r.body.complete).toBe(false);
  });

  it('on a standby whose holder cannot be resolved, nothing is reported as current', async () => {
    const { app } = await fixture({ coordinator: standby('m_holder') });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body.coverage.holder.code).toBe('holder-unresolvable');
    expect(r.body.complete).toBe(false);
  });

  it('a lease that names this machine but is not held here is never forwarded to itself', async () => {
    const { app } = await fixture({ coordinator: standby('m_self') });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body.coverage.holder.code).toBe('self-lease-not-held');
    const expired = await fixture({ coordinator: { ...standby('m_self'), isLeaseHolderLive: () => false } });
    expect((await request(expired.app).get(endpoint).set(headers)).body.coverage.holder.code).toBe('holder-expired');
  });

  it('with no holder at all, the machine answers for itself', async () => {
    const { app } = await fixture({ coordinator: standby(null) });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body.coverage.holder.code).toBe('none');
    expect(r.body.coverage.registry.state).toBe('current');
  });

  it('a standby whose holder lease has expired answers locally and says so', async () => {
    const { app } = await fixture({ coordinator: { ...standby('m_holder'), isLeaseHolderLive: () => false } });
    const r = await request(app).get(endpoint).set(headers);
    expect(r.body.coverage.holder.code).toBe('holder-expired');
    expect(r.body.coverage.registry.state).toBe('current');
  });

  it('forwarding shares a per-minute budget and refuses past it with 429', async () => {
    const { app } = await fixture({ coordinator: standby('m_holder') });
    const statuses: number[] = [];
    for (let i = 0; i < 13; i++) statuses.push((await request(app).get(endpoint).set(headers)).status);
    expect(statuses.slice(0, 12).every((x) => x === 200)).toBe(true);
    expect(statuses[12]).toBe(429);
  });
});
