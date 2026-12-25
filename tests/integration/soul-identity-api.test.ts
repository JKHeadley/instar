/**
 * GET /identity over HTTP. The service behind /identity/soul never ran and is removed;
 * the file soul.md stays, and the overview keeps its form.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import type { Server } from 'node:http';
import { AutonomyProfileManager } from '../../src/core/AutonomyProfileManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { generateSoulMd } from '../../src/scaffold/templates.js';
import { createRoutes } from '../../src/server/routes.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let projectDir: string;
let stateDir: string;
let server: Server;
let baseUrl: string;
let autonomyManager: AutonomyProfileManager;

describe('Identity API route', () => {
  beforeAll(async () => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-soul-api-'));
    stateDir = path.join(projectDir, '.instar');

    // Create directory structure
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'config.json'),
      JSON.stringify({ projectName: 'soul-test', autonomyProfile: 'collaborative' }),
    );

    // Write AGENT.md
    fs.writeFileSync(path.join(stateDir, 'AGENT.md'), '# TestAgent\n\n## Who I Am\n\nTest agent.');

    fs.writeFileSync(path.join(stateDir, 'soul.md'), generateSoulMd('TestAgent', 'Thorough and direct.', '2026-03-14'));

    const config: InstarConfig = {
      projectDir,
      stateDir,
      projectName: 'soul-test',
      agentName: 'TestAgent',
      autonomyProfile: 'collaborative',
    } as InstarConfig;

    const state = new StateManager(stateDir);
    autonomyManager = new AutonomyProfileManager({ stateDir, config });

    const app = express();
    app.use(express.json());

    const router = createRoutes({
      config,
      state,
      sessionManager: null as any,
      scheduler: null,
      telegram: null,
      relationships: null,
      feedback: null,
      dispatches: null,
      updateChecker: null,
      autoUpdater: null,
      autoDispatcher: null,
      quotaTracker: null,
      publisher: null,
      viewer: null,
      tunnel: null,
      evolution: null,
      watchdog: null,
      triageNurse: null,
      topicMemory: null,
      feedbackAnomalyDetector: null,
      projectMapper: null,
      coherenceGate: null,
      contextHierarchy: null,
      canonicalState: null,
      operationGate: null,
      sentinel: null,
      adaptiveTrust: null,
      memoryMonitor: null,
      orphanReaper: null,
      coherenceMonitor: null,
      commitmentTracker: null,
      semanticMemory: null,
      activitySentinel: null,
      messageRouter: null,
      summarySentinel: null,
      spawnManager: null,
      workingMemory: null,
      quotaManager: null,
      systemReviewer: null,
      capabilityMapper: null,
      selfKnowledgeTree: null,
      coverageAuditor: null,
      topicResumeMap: null,
      autonomyManager,
      trustElevationTracker: null,
      autonomousEvolution: null,
      whatsapp: null,
      messageBridge: null,
      hookEventReceiver: null,
      worktreeMonitor: null,
      subagentTracker: null,
      instructionsVerifier: null,
      threadlineRouter: null,
      handshakeManager: null,
      threadlineRelayClient: null,
      listenerManager: null,
      responseReviewGate: null,
      telemetryHeartbeat: null,
      pasteManager: null,
      wsManager: null,
      discoveryEvaluator: null,
      startTime: new Date(),
    });

    app.use(router);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/integration/soul-identity-api.test.ts:cleanup' });
  });

  it('GET /identity answers in the same form as before, also beside a soul.md', async () => {
    const res = await fetch(`${baseUrl}/identity`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ agentName: 'soul-test', agentMd: '# TestAgent\n\n## Who I Am\n\nTest agent.', soul: null, soulEnabled: false });
  });

  it('the addresses of the removed service stay unanswered and touch nothing', async () => {
    const before = fs.readFileSync(path.join(stateDir, 'soul.md'), 'utf8');
    const patch = await fetch(`${baseUrl}/identity/soul`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: 'core-values', operation: 'append', content: 'x', source: 'inline' }),
    });
    expect(patch.status).toBe(404);
    for (const route of ['', '/drift', '/pending', '/integrity']) expect((await fetch(`${baseUrl}/identity/soul${route}`)).status).toBe(404);
    expect(fs.readFileSync(path.join(stateDir, 'soul.md'), 'utf8')).toBe(before);
  });
});
