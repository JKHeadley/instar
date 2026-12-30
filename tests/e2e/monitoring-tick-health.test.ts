import { expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import type { InstarConfig } from '../../src/core/types.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import { OrphanProcessReaper } from '../../src/monitoring/OrphanProcessReaper.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager, createTempProject } from '../helpers/setup.js';

it('serves HTTP health while a monitoring child is slow and coalesces overlapping scans', async () => {
  const project = createTempProject();
  const tmux = path.join(project.dir, 'slow-tmux');
  const started = path.join(project.dir, 'started');
  const release = path.join(project.dir, 'release');
  fs.writeFileSync(tmux, `#!${process.execPath}
const fs = require('node:fs');
fs.appendFileSync(${JSON.stringify(started)}, 'started\\n');
const timer = setInterval(() => {
  if (fs.existsSync(${JSON.stringify(release)})) clearInterval(timer);
}, 20);
`, { mode: 0o700 });

  const sessionManager = Object.assign(createMockSessionManager(), {
    listRecordedRunningSessions: () => [],
    listKnownTmuxSessions: () => new Set<string>(),
  }) as unknown as SessionManager;
  const config = {
    projectName: 'monitoring-health-test', projectDir: project.dir, stateDir: project.stateDir,
    port: 0, authToken: 'test-monitoring-health',
    sessions: { tmuxPath: tmux, claudePath: process.execPath, maxSessions: 1, protectedSessions: [] },
    scheduler: { enabled: false }, messaging: [], updates: {},
  } as unknown as InstarConfig;
  const server = new AgentServer({ config, state: project.state, sessionManager });
  const reaper = new OrphanProcessReaper(config, sessionManager, {
    autoKillOrphans: false, reportExternalProcesses: false,
  });
  let pending: Promise<unknown> | undefined;
  // What the test proves is that a slow terminal query does not block the event
  // loop. Measure that directly: the longest gap between 50 ms timer ticks while
  // the scan runs. A synchronous child would freeze the loop until the reaper's
  // 5 s query timeout killed it, a gap of about 5 s. Under load the loop still
  // ticks within a few hundred ms. This does not race that 5 s kill, which on a
  // loaded verifier could end the scan before the old "still running" check looked.
  // The limit stays just under those 5 s: the computer itself may stand still for two or three.
  let lastTick = performance.now();
  let maxGap = 0;
  const ticker = setInterval(() => {
    const now = performance.now();
    maxGap = Math.max(maxGap, now - lastTick);
    lastTick = now;
  }, 50);
  ticker.unref();
  try {
    pending = reaper.scan();
    const joined = reaper.scan();
    await expect.poll(() => fs.existsSync(started), { timeout: 10_000 }).toBe(true);
    const health = await request(server.getApp()).get('/health').timeout({ deadline: 3_000 });
    expect(health.status).toBe(200);
    expect(fs.readFileSync(started, 'utf8')).toBe('started\n');
    fs.writeFileSync(release, '');
    await Promise.all([pending, joined]);
    maxGap = Math.max(maxGap, performance.now() - lastTick);
    expect(fs.readFileSync(started, 'utf8'), 'overlapping scans must share one terminal query').toBe('started\n');
    expect(maxGap, `longest event-loop gap during the scan was ${Math.round(maxGap)} ms`).toBeLessThan(4_500);
  } finally {
    clearInterval(ticker);
    fs.writeFileSync(release, '');
    await pending?.catch(() => undefined);
    await server.stop();
    project.cleanup();
  }
}, 30_000);
