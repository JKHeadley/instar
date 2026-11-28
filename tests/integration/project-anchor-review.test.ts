// safe-fs-allow: test file — SafeFsExecutor used for temporary directory cleanup.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { TEAM_ACCESS_DIR } from '../../src/core/TeamAccessLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const route = '/projects/alignment-anchor-review';
const bearer = { Authorization: 'Bearer fixture-bearer', 'X-Instar-AgentId': 'echo', 'X-Instar-Request': '1' };
const operator = { ...bearer, 'X-Instar-Operator-Session': 'owner-session' };
const at = '2026-11-26T15:00:00Z';
const first = { conversationKey: 'telegram:101', messageId: '201', at };
const alternate = { ...first, messageId: '202' };
const forwarded = { ...first, messageId: '203' };
const otherAuthor = { ...first, messageId: '204' };
const second = { conversationKey: 'telegram:102', messageId: '205', at };
let dir: string;

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-anchor-review-')); });
afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'project-anchor-review-test' }));

function fixture(configure = true, candidates = [{ projectId: "first", sources: [first, alternate] }]) {
  const read = vi.fn((topic: number, id: number, floor: number) => ({
    entry: topic === (id === 205 ? 102 : 101) && floor === Date.parse(at) ? {
      fromUser: true, forwarded: id === 203, telegramUserId: id === 204 ? 56 : 55, timestamp: at, text: `Owner text ${id}`,
    } : null,
  }));
  const projects = [
    { id: 'first', title: 'First project', telegramTopicId: '101', version: 2, status: 'active' },
    { id: 'second', title: 'Second project', telegramTopicId: '102', version: 4, status: 'active' },
  ];
  if (configure) {
    fs.mkdirSync(path.join(dir, 'local'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'local', 'project-anchor-proposals.json'), JSON.stringify({
      version: 1, projects: candidates,
    }));
  }
  const ctx = {
    config: { projectName: 'echo', projectDir: dir, stateDir: dir, port: 0, sessions: {}, scheduler: {} },
    startTime: new Date(), scheduler: null,
    sessionManager: { listRunningSessions: () => [] },
    state: { get: () => undefined, getCoherenceJournal: () => undefined },
    verifyDashboardOperatorSession: (proof: string) => proof === 'owner-session',
    initiativeTracker: { list: () => projects },
    telegram: { getVerifiedOwner: () => 55, findTopicMessage: read },
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(() => 'fixture-bearer', 'echo'));
  app.use(createRoutes(ctx));
  return { app, read };
}

describe('project anchor read-only review route', () => {
  it('requires operator proof and treats a missing manifest as unavailable', async () => {
    const { app, read } = fixture(false);
    const denied = await request(app).get(route).set(bearer);
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('dashboard-operator-session-required');
    expect((await request(app).get(route).set(operator)).status).toBe(503);
    expect((await request(app).post(route).set(bearer).send({ selection: [] })).status).toBe(403);
    expect((await request(app).post(route).set(operator).send({ selection: 'invalid' })).status).toBe(400);
    const item = { projectId: 'first', source: first, included: true };
    expect((await request(app).post(route).set(operator).send({ selection: [item, item] })).status).toBe(400);
    const oversized = [item, { ...item, projectId: 'second' }, { ...item, projectId: 'third' }];
    expect((await request(app).post(route).set(operator).send({ selection: oversized })).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'the bound conversation', nominee: first },
    { label: 'a cross-conversation nominee', nominee: second },
  ])('refuses $label when it is confined, before reading any owner text', async ({ nominee }) => {
    const { app, read } = fixture(true, [{ projectId: 'first', sources: [nominee] }]);
    const confinementDir = path.join(dir, TEAM_ACCESS_DIR);
    fs.mkdirSync(confinementDir, { recursive: true });
    fs.writeFileSync(path.join(confinementDir, 'confined.json'), JSON.stringify({
      entries: [{ ref: nominee.conversationKey }],
    }));
    const initial = await request(app).get(route).set(operator);
    expect(initial.status).toBe(200);
    expect(initial.body).toMatchObject({ rows: [], unavailableProjectCount: 1 });
    const selection = [{ projectId: 'first', source: nominee, included: true }];
    const refresh = await request(app).post(route).set(operator).send({ selection });
    expect(refresh.status).toBe(409);
    expect(refresh.body).toEqual({ error: 'project-anchor-source-unavailable' });
    expect(read).not.toHaveBeenCalled();
  });

  it('distinguishes an empty manifest from an over-budget preview', async () => {
    const empty = fixture(true, []);
    const response = await request(empty.app).get(route).set(operator);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ rows: [], unavailableProjectCount: 0 });
    const overBudget = fixture(true, [{ projectId: 'first', sources: [first, alternate, forwarded] }]);
    expect((await request(overBudget.app).get(route).set(operator)).status).toBe(503);
    expect(overBudget.read).not.toHaveBeenCalled();
  });

  it('reads exact owner sources and refreshes every requested row, including exclusions', async () => {
    const { app } = fixture();
    const initial = await request(app).get(route).set(operator);
    expect(initial.status).toBe(200);
    expect(initial.headers['cache-control']).toBe('no-store');
    expect(initial.body.rows[0]).toMatchObject({
      projectId: 'first', title: 'First project', projectVersion: 2, conversationKey: 'telegram:101',
      purpose: 'Owner text 201', alternatives: [{ purpose: 'Owner text 202', source: alternate }],
    });
    expect(initial.body.rows[0].alternatives).toHaveLength(1);
    const selection = [
      { projectId: 'first', source: alternate, included: false },
    ];
    const refreshed = await request(app).post(route).set(operator).send({ selection });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.reviewId).not.toBe(initial.body.reviewId);
    expect(refreshed.body.rows).toMatchObject(selection);
    expect(refreshed.body.rows.map((row: { purpose: string }) => row.purpose)).toEqual(['Owner text 202']);
    const { app: crossApp } = fixture(true, [{ projectId: 'first', sources: [first, second] }]);
    const crossProject = await request(crossApp).post(route).set(operator).send({
      selection: [{ projectId: 'first', source: second, included: true }],
    });
    expect(crossProject.status).toBe(409);
    const { app: invalidApp } = fixture(true, [{ projectId: 'first', sources: [forwarded, otherAuthor] }]);
    const unavailable = await request(invalidApp).get(route).set(operator);
    expect(unavailable.body).toMatchObject({ rows: [], unavailableProjectCount: 1 });
    const stale = await request(invalidApp).post(route).set(operator).send({
      selection: [{ projectId: 'first', source: forwarded, included: true }],
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe('project-anchor-source-unavailable');
  });
});
