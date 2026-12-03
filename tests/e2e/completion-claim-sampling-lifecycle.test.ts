/**
 * Tier 3 (CMT-2205): on the production AgentServer boot path, the completion-claim
 * check in dry run observes a deterministic sample of turns (default 25%), not
 * every turn: some posts are admitted (202), the rest answer 200 `not-sampled`,
 * and /completion-claim/stats counts them. An explicit rate of 1 restores
 * observing every turn.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { generalSampleBucket } from '../../src/monitoring/CompletionClaimVerifier.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig, IntelligenceProvider } from '../../src/core/types.js';

const AUTH = 'claim-sampling-e2e-token';
const auth = () => ({ Authorization: `Bearer ${AUTH}` });
const dirs: string[] = [];
const evidence = { hadToolCalls: true, toolCalls: [{ tool: 'Bash', actionKind: 'other', ok: true }], truncated: false, unavailable: false, canaryOk: true };
// 24 posts per server: the admission queue allows 30 admissions an hour per (unbound) topic.
const messages = Array.from({ length: 24 }, (_, i) => `Status ${i}: the report was sent and the server is healthy.`);

function boot(rate?: number): AgentServer {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claim-sampling-e2e-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, '.instar', 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.instar', 'state', 'jobs'), { recursive: true });
  const config = {
    projectName: 'claim-sampling-e2e', agentName: 'E2E', projectDir: dir, stateDir: path.join(dir, '.instar'),
    port: 0, authToken: AUTH, dashboardPin: '123456', developmentAgent: true,
    monitoring: { completionClaimVerification: { enabled: true, dryRun: true, maxQueued: 1000, maxQueuedPerTopic: 1000,
      ...(rate === undefined ? {} : { generalObservationSampleRate: rate }) } },
  } as InstarConfig;
  // A provider that never settles: this test is about admission only.
  const intelligence: IntelligenceProvider = { evaluate: vi.fn(() => new Promise<string>(() => {})) };
  const sessionManager = Object.assign(createMockSessionManager() as any, { on: vi.fn() });
  return new AgentServer({ config, intelligence, llmQueue: new LlmQueue({ maxDailyCents: 100 }), sessionManager,
    state: new StateManager(path.join(dir, '.instar')) } as any);
}

async function postAll(server: AgentServer): Promise<Array<{ status: number; reason?: string }>> {
  const out: Array<{ status: number; reason?: string }> = [];
  for (const message of messages) {
    const res = await request(server.getApp()).post('/completion-claim/observe').set(auth())
      .set('X-Instar-Request', '1').send({ message, evidence });
    out.push({ status: res.status, reason: res.body.reason });
  }
  return out;
}

afterAll(() => {
  for (const dir of dirs) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/completion-claim-sampling-lifecycle.test.ts:cleanup' });
});

describe('completion-claim general-observation sampling on the production boot path', () => {
  it('default: observes only the deterministic 25% sample while the check blocks nothing', async () => {
    const server = boot();
    const results = await postAll(server);
    // Pinned independently of the helper: these 8 fixture indices fall in the 25% sample.
    const SAMPLED = new Set([0, 6, 12, 14, 15, 16, 19, 21]);
    const expectedIn = messages.map((_, i) => SAMPLED.has(i));
    expect(messages.map((m) => generalSampleBucket(m) < 0.25)).toEqual(expectedIn);
    results.forEach((r, i) => {
      if (expectedIn[i]) expect(r.status).toBe(202);
      else expect(r).toEqual({ status: 200, reason: 'not-sampled' });
    });
    // Pinned: 8 of these 24 fixed messages fall in the 25% sample.
    expect(expectedIn.filter(Boolean)).toHaveLength(8);
    const stats = await request(server.getApp()).get('/completion-claim/stats').set(auth());
    expect(stats.status).toBe(200);
    expect(stats.body.stats.unsampledTurns).toBe(16);
  });

  it('an explicit rate of 1 observes every turn', async () => {
    const results = await postAll(boot(1));
    expect(results.every((r) => r.status === 202)).toBe(true);
  });
});
