/**
 * GET /updates/held-copy over the real HTTP pipeline (docs/specs/held-in-service-copy.md):
 * 503 when off, auth required, and the status of a real HeldInServiceCopy after a pass.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { HeldInServiceCopy, heldCopyName } from '../../src/core/HeldInServiceCopy.js';
import type { HeldCopyRouteDeps } from '../../src/server/heldCopyRoutes.js';

const AUTH = 'test-held-copy-routes';
const VERSION = '1.3.10-dev.1';

function seedInstall(stateDir: string): void {
  const live = path.join(stateDir, 'shadow-install');
  fs.mkdirSync(path.join(live, 'node_modules', 'instar', 'dist'), { recursive: true });
  fs.writeFileSync(path.join(live, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version: VERSION }));
  fs.writeFileSync(path.join(live, 'node_modules', 'instar', 'dist', 'cli.js'), 'console.log(1)\n');
  fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: VERSION }));
}

function makeServer(tmp: string, deps: (() => HeldCopyRouteDeps | null) | undefined) {
  const stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'hc', agentName: 'HC' }));
  const config: InstarConfig = {
    projectName: 'hc', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.10.3',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  };
  return new AgentServer({ config, sessionManager: createMockSessionManager() as never, state: new StateManager(stateDir), heldCopy: deps });
}

describe('held in-service copy route', () => {
  let tmpOff: string;
  let tmpOn: string;
  let off: AgentServer;
  let on: AgentServer;
  let held: HeldInServiceCopy;

  beforeAll(async () => {
    tmpOff = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-off-'));
    tmpOn = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-on-'));
    off = makeServer(tmpOff, undefined);
    on = makeServer(tmpOn, () => ({ heldCopy: held }));
    const stateDir = path.join(tmpOn, '.instar');
    seedInstall(stateDir);
    held = new HeldInServiceCopy({ stateDir, runningVersion: () => VERSION, processStartedAt: Date.now() - 3_600_000, freeBytes: async () => 100 * 1024 ** 3 });
    await off.start();
    await on.start();
  });

  afterAll(async () => {
    await off.stop();
    await on.stop();
    for (const t of [tmpOff, tmpOn]) SafeFsExecutor.safeRmSync(t, { recursive: true, force: true, operation: 'tests/integration/held-copy-routes.test.ts' });
  });

  it('answers 503 when the feature is off', async () => {
    const res = await request(off.getApp()).get('/updates/held-copy').set({ Authorization: `Bearer ${AUTH}` });
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('turned off');
  });

  it('requires the bearer token', async () => {
    expect((await request(on.getApp()).get('/updates/held-copy')).status).toBe(401);
  });

  it('reports nothing held before a pass, then the verified copy after one', async () => {
    const before = await request(on.getApp()).get('/updates/held-copy').set({ Authorization: `Bearer ${AUTH}` });
    expect(before.status).toBe(200);
    expect(before.body).toMatchObject({ enabled: true, held: false, heldName: null, copies: [] });
    expect((await held.pass()).outcome).toBe('made');
    const after = await request(on.getApp()).get('/updates/held-copy').set({ Authorization: `Bearer ${AUTH}` });
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({ held: true, productMade: true, heldName: heldCopyName(VERSION), lastPass: { outcome: 'made', version: VERSION }, attempts: null });
    expect(after.body.copies).toHaveLength(1);
    expect(JSON.stringify(after.body)).not.toMatch(/[0-9a-f]{64}/); // digests stay private
    expect(after.headers['cache-control']).toBe('no-store');
  });
});
