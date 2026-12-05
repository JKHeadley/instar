/**
 * GET /team/people through the full HTTP pipeline. Spec: docs/specs/team-roles-and-access.md §3.10.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ReachablePeople } from '../../src/users/ReachablePeople.js';
import type { InstarConfig } from '../../src/core/types.js';

const token = 'team-people-agent-token';

function boot(dir: string, people?: ReachablePeople, memoryStatus?: () => {
  enabled: boolean; multiPerson: boolean; ownerUserId: string | null; sandboxReady: boolean; blocker: string | null; fix: string | null;
}) {
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'tp', authToken: token }));
  const config = {
    projectName: 'tp', projectDir: dir, stateDir, port: 0, authToken: token, requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [] },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return new AgentServer({
    config, state: new StateManager(stateDir), reachablePeople: people,
    sessionManager: {
      listRunningSessions: () => [], getSession: () => null,
      memoryPrivacyStatus: memoryStatus ?? (() => ({ enabled: false, multiPerson: false, ownerUserId: null, sandboxReady: false, blocker: null, fix: null })),
      memoryAudienceKind: () => 'open',
    } as never,
  }).getApp();
}

describe('GET /team/people', () => {
  let dir: string;
  let app: ReturnType<typeof boot>;
  let bare: ReturnType<typeof boot>;
  let people: ReachablePeople;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-people-routes-'));
    people = new ReachablePeople({
      stateDir: path.join(dir, '.instar'), users: () => [], reachable: () => ({ slackAuthorizedIds: ['U1', 'U2'] }),
      sharedMemoryPeople: () => [], privacyOn: () => false, ownerUserId: () => null, ownerName: () => 'Ann', phones: () => [],
    });
    app = boot(dir, people);
    bare = boot(fs.mkdtempSync(path.join(dir, 'bare-')));
  });
  afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/team-people-routes.test.ts' }));

  it('refuses without the agent token', async () => {
    expect((await request(app).get('/team/people')).status).toBe(401);
  });

  it('lists the people, the count and the privacy state', async () => {
    const res = await request(app).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.privacyOn).toBe(false);
    expect(res.body.people.map((p: { name: string }) => p.name)).toContain('Ann');
    expect(res.body.pool).toBeUndefined();
  });

  it('carries the team settings summary, one line per setting that is off, for the agent token', async () => {
    const res = await request(app).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(Array.isArray(res.body.teamSwitches)).toBe(true);
    // Memory privacy is off on this machine, so its line names this machine with the whole-agent action.
    const privacy = res.body.teamSwitches.find((l: { setting: string }) => l.setting === 'memory-privacy');
    expect(privacy).toMatchObject({ on: false, action: 'turn-on-everywhere', requested: [] });
    expect(privacy.offOn).toHaveLength(1);
    for (const line of res.body.teamSwitches) expect(Object.keys(line).sort()).toEqual(['action', 'offOn', 'on', 'requested', 'setting']);
  });

  it('a pool read with no peers is complete', async () => {
    const res = await request(app).get('/team/people?scope=pool').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.pool).toEqual({ complete: true, failed: [] });
  });

  it('keeps the team privacy switch off when privacy is enabled but effective-framework confinement is unproven', async () => {
    const state = { enabled: true, multiPerson: true, ownerUserId: 'owner', sandboxReady: false, blocker: 'codex-sandbox', fix: 'The Codex confinement probe must pass.' };
    const effective = boot(fs.mkdtempSync(path.join(dir, 'codex-unproven-')), people, () => state);
    const status = await request(effective).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(status.body).toMatchObject({ enabled: true, sandboxReady: false, blocker: 'codex-sandbox' });
    const summary = await request(effective).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(summary.status).toBe(200);
    expect(summary.body.privacyOn).toBe(true);
    expect(summary.body.teamSwitches).toEqual(expect.arrayContaining([expect.objectContaining({ setting: 'memory-privacy', on: false })]));
  });

  it('clears the team privacy switch only when effective-framework confinement is ready', async () => {
    const effective = boot(fs.mkdtempSync(path.join(dir, 'codex-ready-')), people, () => ({
      enabled: true, multiPerson: true, ownerUserId: 'owner', sandboxReady: true, blocker: null, fix: null,
    }));
    const status = await request(effective).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(status.body.sandboxReady).toBe(true);
    const summary = await request(effective).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(summary.status).toBe(200);
    expect(summary.body.teamSwitches.map((line: { setting: string }) => line.setting)).not.toContain('memory-privacy');
  });

  it('says unavailable, not empty, when the tracker is not wired', async () => {
    const res = await request(bare).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(503);
  });
});
