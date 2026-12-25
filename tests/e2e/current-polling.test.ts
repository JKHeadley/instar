import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { currentPolling, sampleWriter } from '../../src/lifeline/currentPolling.js';
import { resolveTelegramStartupTopology } from '../../src/messaging/telegramSendSideComposition.js';

const AUTH = 'test-e2e-health-detail';
const tmpDirs: string[] = [];

function mkConfig(): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poll-status-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, dashboardPin: '482913', requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null, getCachedRunningSessions: () => ({ count: 0, sessions: [] }) }) as never;

afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/current-polling.test.ts' }); });

describe('paired polling detail', () => {
  it('wires the production provider and lifecycle publisher at their actual boot sites', () => {
    const server = fs.readFileSync('src/commands/server.ts', 'utf8');
    expect(server).toMatch(/new AgentServer\(\{ config,\s*currentPolling: \(\) => currentPolling\(config.stateDir, deferralTelegramTopology, telegram\)/);
    const source = fs.readFileSync('src/lifeline/TelegramLifeline.ts', 'utf8');
    expect(source).toContain('this.reportSample = sampleWriter(this.projectConfig.stateDir, this.lifelineVersion)');
    expect(source).toContain('await this.startPollingAtBoot();\n    this.pollBootComplete = true;');
    expect(source).toMatch(/this.reconcilePolling\(\);\s*this.publishPollSample\(\);\s*if \(!this\.polling \|\| this\.survivorReport\.reporting\) void this\.survivorReport\.round\(\);\s*\}, 15_000\)/);
  });

  it('serves a real inactive standby, distinguishing unresolved, retiring and replaced generations', async () => {
    const { config, stateDir } = mkConfig();
    const lock = path.join(stateDir, 'lifeline.lock');
    const startedAt = new Date().toISOString();
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, startedAt, private: 'fixture-private' }));
    const life = Object.assign(Object.create(TelegramLifeline.prototype), {
      projectConfig: { stateDir, multiMachine: { telegramPolling: false } },
      reportSample: sampleWriter(stateDir, '1.3.2222'), bootPollHeldSinceMs: 0,
    });
    const adapter = Object.assign(Object.create(TelegramAdapter.prototype), { polling: false });
    const topology = resolveTelegramStartupTopology({
      telegramConfigured: true, skipTelegram: true, coordinatorAwake: false, lifelineOwnsPolling: false,
    })!;
    const boot = { resolved: false, configured: true, mode: topology.mode };
    const server = new AgentServer({
      config, state: new StateManager(stateDir), sessionManager: sm(),
      currentPolling: () => currentPolling(stateDir, boot, adapter),
    });
    const read = async () => {
      const res = await request(server.getApp()).get('/health?currentPolling=1').set('Authorization', 'Bearer ' + AUTH);
      expect(res.status).toBe(200);
      expect(res.text).not.toContain('fixture-private');
      return res.body.currentPolling;
    };
    await server.start();
    try {
      ProcessIntegrity.initialize('1.3.2222');
      expect(await read()).toBeNull();
      boot.resolved = true;
      life.publishPollSample();
      expect((await read()).lifeline).toBeNull();
      await life.startPollingAtBoot();
      life.pollBootComplete = true;
      life.reconcilePolling();
      life.publishPollSample();
      expect(await read()).toEqual({
        pid: process.pid, bootedAt: expect.any(String), sampledAt: expect.any(Number),
        mode: 'send-only', polling: false, version: '1.3.2222',
        lifeline: { pid: process.pid, startedAt, ts: expect.any(Number), version: '1.3.2222', polling: false },
      });
      adapter.polling = true;
      expect((await read()).polling).toBe(true);
      adapter.polling = false;
      adapter.pendingPollTicks = new Set([{ generation: 0 }]);
      expect(await read()).toBeNull();
      adapter.pendingPollTicks.clear();
      fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, startedAt: new Date(0).toISOString() }));
      expect((await read()).lifeline).toBeNull();
      ProcessIntegrity.reset();
      expect(await read()).toBeNull();
    } finally {
      ProcessIntegrity.reset();
      await server.stop();
    }
  });
});
