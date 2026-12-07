/**
 * Feature-is-alive proof for the route-start record (CMT-2919): an AgentServer built on its production
 * path writes state/route-starts.log, and a request through the real HTTP stack appears in it as a start
 * and a finish, readable from the file alone, without asking the server.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { parseRouteStartRecord, ROUTE_START_FILE } from '../../src/monitoring/RouteStartRecord.js';

const servers: AgentServer[] = [];
const dirs: string[] = [];
afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/route-start-record-alive.test.ts' });
});

async function boot(extra: Record<string, unknown> = {}) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'rsr-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const config = {
    projectName: 'rsr-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, ...extra,
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir) });
  servers.push(server);
  return { server, file: path.join(stateDir, 'state', ROUTE_START_FILE) };
}

describe('route-start record — production wiring', () => {
  it('records a real request start and finish in a file read without the server', async () => {
    const { server, file } = await boot();
    await request(server.getApp()).get('/health?x=secret-value').expect(200);
    const { events, unfinished } = parseRouteStartRecord(fs.readFileSync(file, 'utf8'));
    const start = events.find((e) => e.kind === 'S' && e.detail === 'GET /health');
    expect(start).toBeDefined();
    expect(events.find((e) => e.kind === 'F' && e.request === start!.request)?.detail).toMatch(/^200 \d+$/);
    expect(unfinished.some((e) => e.request === start!.request)).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).not.toContain('secret-value');
    // Mounted before auth: a refused request is recorded too, and a capability page's credential never is.
    await request(server.getApp()).get('/jobs').expect(401);
    await request(server.getApp()).get('/secrets/drop/plain-words-credential');
    const after = fs.readFileSync(file, 'utf8');
    expect(parseRouteStartRecord(after).events.some((e) => e.kind === 'S' && e.detail === 'GET /jobs')).toBe(true);
    expect(after).toContain('GET /secrets/drop/:x');
    expect(after).not.toContain('plain-words-credential');
  });

  it('is off when monitoring.routeStartRecord is false', async () => {
    const { server, file } = await boot({ monitoring: { routeStartRecord: false } });
    await request(server.getApp()).get('/health').expect(200);
    expect(fs.existsSync(file)).toBe(false);
  });
});
