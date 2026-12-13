import { expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TopicProfileResolver } from '../../src/core/TopicProfileResolver.js';
import { ProfileConfirmSlots } from '../../src/core/topicProfileIngress.js';
import { TopicProfileWriteSurface } from '../../src/core/topicProfileWriteSurface.js';
import { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import type { InstarConfig, Session, SessionManagerConfig } from '../../src/core/types.js';

it('reports a resolved profile mismatch through the live monitor and serves the observed model', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-running-model-alive-'));
  const stateDir = path.join(dir, '.instar');
  const authToken = 'test-session-status';
  let server: AgentServer | undefined;
  const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
  try {
    for (const subdir of ['state/sessions', 'state/jobs', 'logs']) {
      fs.mkdirSync(path.join(stateDir, subdir), { recursive: true });
    }
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const sessions = {
      projectName: 'running-model-fixture', projectDir: dir, tmuxPath: '/usr/bin/false',
      claudePath: '/usr/bin/false', maxSessions: 2, defaultMaxDurationMinutes: 30,
      protectedSessions: [], completionPatterns: [], monitorIntervalMs: 5000,
    } as SessionManagerConfig;
    const config = {
      projectName: sessions.projectName, projectDir: dir, stateDir, port: 0, authToken,
      sessions, scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const topicId = 1;
    const rollout = path.join(dir, 'rollout.jsonl');
    const actual = 'gpt-6-luna';
    fs.writeFileSync(rollout, JSON.stringify({ type: 'turn_context', payload: { model: actual } }) + '\n');
    const state = new StateManager(stateDir);
    const row: Session = {
      id: 'fixture-session', name: 'Fixture Session', tmuxSession: 'fixture-session', telegramTopicId: topicId,
      framework: 'codex-cli', claudeSessionId: 'fixture-rollout', status: 'running', model: actual,
      startedAt: new Date(Date.now() - 60_000).toISOString(),
    };
    state.saveSession(row);
    let tick!: () => Promise<void>;
    const sessionManager = new SessionManager(sessions, state, {
      bindMaintenanceTickForTesting: (run) => { tick = run; },
      codexRolloutPathForSession: () => rollout,
    });
    vi.spyOn(sessionManager as unknown as { isSessionAliveAsync: () => Promise<boolean> }, 'isSessionAliveAsync')
      .mockResolvedValue(true);
    const store = new TopicProfileStore({ stateFilePath: path.join(stateDir, 'state', 'topic-profiles.json') });
    const resolver = new TopicProfileResolver({
      store, defaultFramework: () => 'codex-cli', configTopicFrameworks: () => ({}),
      configProfileDefaults: () => ({ [topicId]: { model: 'gpt-6.2-sol' } }),
      frameworkDefaultModels: () => ({}), tierEscalationConfig: () => undefined,
      localModelBinding: () => null, frameworkBinaryPath: () => '/usr/bin/false', codexModelSupported: () => true,
    });
    const surface = new TopicProfileWriteSurface({
      store, resolver, regime: () => ({ enabled: false, dryRun: true }), boundOperator: () => null,
      localModelBinding: () => null, legacyFrameworkRespawn: async () => ({ respawned: false }),
      disclose: async () => undefined, audit: () => 'fixture',
    });
    server = new AgentServer({
      config, sessionManager, state, initiativeTracker: new InitiativeTracker(stateDir),
      topicProfile: { store, resolver, surface, confirmSlots: new ProfileConfirmSlots({ ttlMs: () => 300_000 }) },
    } as never);
    const status = () => request(server!.getApp()).get('/sessions').set('Authorization', `Bearer ${authToken}`);
    expect((await status()).body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: row.id, runningModel: null }),
    ]));
    await tick();
    const result = await status();
    expect(result.status).toBe(200);
    expect(result.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: row.id, model: actual, runningModel: actual, status: 'running' }),
    ]));
    expect(report).toHaveBeenCalledWith(expect.objectContaining({
      feature: 'CodexRunningModel',
      impact: expect.stringContaining('Its current topic profile selects gpt-6.2-sol.'),
    }));
  } finally {
    report.mockRestore();
    await server?.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' });
  }
});
