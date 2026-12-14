/**
 * E2E — held in-service copy on the production path (docs/specs/held-in-service-copy.md).
 *
 * Phase 1 ("is it alive"): the REAL wiring (wireHeldInServiceCopy, as server.ts calls it) behind
 * the REAL AgentServer route plumbing answers 200, not 503, and a pass makes a verified copy under
 * the held name that the restore helper reads. With the setting off the route is 503 and nothing
 * is started; a live turn-off makes the next pass skip.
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
import { wireHeldInServiceCopy } from '../../src/core/heldInServiceCopyWiring.js';
import { heldCopyName } from '../../src/core/HeldInServiceCopy.js';

const AUTH = 'test-e2e-held-copy';
const VERSION = '1.3.10-dev.1';

function setup(tmp: string, monitoring: Record<string, unknown>) {
  const stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'hc-e2e', agentName: 'HC' }));
  const live = path.join(stateDir, 'shadow-install');
  fs.mkdirSync(path.join(live, 'node_modules', 'instar', 'dist'), { recursive: true });
  fs.mkdirSync(path.join(live, 'node_modules', '.bin'), { recursive: true });
  fs.writeFileSync(path.join(live, 'node_modules', 'instar', 'package.json'), JSON.stringify({ name: 'instar', version: VERSION }));
  fs.writeFileSync(path.join(live, 'node_modules', 'instar', 'dist', 'cli.js'), 'console.log("e2e")\n');
  fs.symlinkSync('../instar/dist/cli.js', path.join(live, 'node_modules', '.bin', 'instar'));
  fs.writeFileSync(path.join(stateDir, 'state', 'last-migrated-version.json'), JSON.stringify({ version: VERSION }));
  const config: InstarConfig = {
    projectName: 'hc-e2e', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: VERSION,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: monitoring as never, updates: {},
  };
  let live_setting: unknown = (monitoring as { heldInServiceCopy?: unknown }).heldInServiceCopy;
  // The same call server.ts makes; floorBytes 0 only because a throwaway volume may be small.
  const wired = wireHeldInServiceCopy({
    stateDir, configured: live_setting, liveEnabled: () => live_setting,
    runningVersion: () => VERSION, processStartedAt: Date.now() - 3_600_000, floorBytes: 0,
  });
  const server = new AgentServer({ config, sessionManager: createMockSessionManager() as never, state: new StateManager(stateDir), heldCopy: wired.routes });
  return { stateDir, wired, server, setLive: (v: unknown) => { live_setting = v; } };
}

describe('held in-service copy E2E lifecycle', () => {
  let tmpOn: string;
  let tmpOff: string;
  let on: ReturnType<typeof setup>;
  let off: ReturnType<typeof setup>;

  beforeAll(async () => {
    tmpOn = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-e2e-on-'));
    tmpOff = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-e2e-off-'));
    on = setup(tmpOn, {}); // absent setting = on (the default for existing agents)
    off = setup(tmpOff, { heldInServiceCopy: { enabled: false } });
    await on.server.start();
    await off.server.start();
  });

  afterAll(async () => {
    on.wired.heldCopy?.stop();
    await on.server.stop();
    await off.server.stop();
    for (const t of [tmpOn, tmpOff]) SafeFsExecutor.safeRmSync(t, { recursive: true, force: true, operation: 'tests/e2e/held-in-service-copy-lifecycle.test.ts' });
  });

  it('is alive by default: the real wiring answers 200, and a pass leaves a verified copy at the held name', async () => {
    expect(on.wired.heldCopy).not.toBeNull();
    const r = await on.wired.heldCopy!.pass();
    expect(r.outcome).toBe('made');
    const res = await request(on.server.getApp()).get('/updates/held-copy').set({ Authorization: `Bearer ${AUTH}` });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enabled: true, held: true, heldName: heldCopyName(VERSION) });
    const copy = path.join(on.stateDir, heldCopyName(VERSION));
    expect(fs.readFileSync(path.join(copy, 'node_modules', 'instar', 'dist', 'cli.js'), 'utf8')).toBe('console.log("e2e")\n');
    expect(fs.existsSync(path.join(on.stateDir, 'shadow-install.previous'))).toBe(false);
  });

  it('a live turn-off makes the next pass skip without a restart', async () => {
    on.setLive({ enabled: false });
    expect(await on.wired.heldCopy!.pass()).toMatchObject({ outcome: 'skipped', reason: 'off' });
    on.setLive(undefined);
  });

  it('off in config: nothing is started and the route answers 503', async () => {
    expect(off.wired.heldCopy).toBeNull();
    const res = await request(off.server.getApp()).get('/updates/held-copy').set({ Authorization: `Bearer ${AUTH}` });
    expect(res.status).toBe(503);
    expect(fs.readdirSync(off.stateDir).filter((n) => n.includes('held'))).toEqual([]);
  });
});
