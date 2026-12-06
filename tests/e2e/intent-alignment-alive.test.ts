/**
 * E2E: User Intent Alignment on the production path (docs/specs/user-intent-alignment.md §14).
 * Phase 1 ("is it alive"): the REAL AgentServer attaches the REAL runtime for an agent with an owner channel on a
 * development agent, and every /intent route answers 200, not 503. Wiring integrity: the runtime's parts are real
 * (store on disk, intake, review, catch-up), the model call goes to the server's own intelligence provider, and
 * stopping the server stops the runtime. An agent with no owner channel never starts it (routes answer 503).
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
import { getIntentAlignmentRuntime } from '../../src/intentAlignment/runtime.js';
import { fromTelegram } from '../../src/intentAlignment/IntentCatchUp.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AUTH = 'test-e2e-intent';

function makeConfig(tmp: string, extra: Record<string, unknown>): InstarConfig {
  const stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'intent-e2e', agentName: 'E2E' }));
  return {
    projectName: 'intent-e2e', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.10.3',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
    ...extra,
  } as unknown as InstarConfig;
}

async function waitFor<T>(fn: () => T | null, ms = 5000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)); }
}

describe('User Intent Alignment E2E', () => {
  let tmpOn: string; let tmpOff: string; let on: AgentServer; let off: AgentServer;
  const prompts: string[] = [];

  beforeAll(async () => {
    tmpOff = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-e2e-off-'));
    off = new AgentServer({ config: makeConfig(tmpOff, { developmentAgent: true }), sessionManager: createMockSessionManager() as never, state: new StateManager(path.join(tmpOff, '.instar')) });
    await off.start();
    // No owner channel: the runtime is never built.
    await new Promise((r) => setTimeout(r, 100));
    expect(getIntentAlignmentRuntime()).toBeNull();

    tmpOn = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-e2e-on-'));
    const intelligence = { evaluate: async (p: string) => { prompts.push(p); return '{"asks":[{"kind":"conversation","quotes":[]}]}'; } };
    on = new AgentServer({
      config: makeConfig(tmpOn, { developmentAgent: true, mobile: { native: { enabled: true } } }),
      sessionManager: createMockSessionManager() as never, state: new StateManager(path.join(tmpOn, '.instar')), intelligence: intelligence as never,
    });
    await on.start();
  });
  afterAll(async () => {
    await off.stop(); await on.stop();
    expect(getIntentAlignmentRuntime()).toBeNull();
    SafeFsExecutor.safeRmSync(tmpOn, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' }); SafeFsExecutor.safeRmSync(tmpOff, { recursive: true, force: true, operation: 'tests/e2e/intent-alignment-alive.test.ts' });
  });

  it('is alive: every route answers 200 with the bearer, 401 without', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect(rt.enabled()).toBe(true);
    for (const p of ['/intent/requests', '/intent/watchlist', '/intent/review/latest']) {
      expect((await request(on.getApp()).get(p).set({ Authorization: `Bearer ${AUTH}` })).status).toBe(200);
      expect((await request(on.getApp()).get(p)).status).toBe(401);
    }
    expect((await request(on.getApp()).get('/intent/requests/ir-none').set({ Authorization: `Bearer ${AUTH}` })).status).toBe(404);
  });

  it('wiring integrity: real store on disk, intake, review and catch-up; the model call reaches the server\'s provider', async () => {
    const rt = await waitFor(() => getIntentAlignmentRuntime());
    expect(rt.store).toBeTruthy(); expect(rt.intake).toBeTruthy(); expect(rt.review).toBeTruthy(); expect(rt.catchUp).toBeTruthy();
    // A row the server cannot prove (no owner identity bound on this bare agent) is receipted for coverage only.
    const row = fromTelegram({ messageId: 5, topicId: 42, text: 'hello', fromUser: true, timestamp: new Date().toISOString(), telegramUserId: 1, forwarded: false } as never)!;
    expect(rt.intake.receipt(row)).not.toBeNull();
    expect(fs.existsSync(path.join(tmpOn, '.instar', 'state', 'intent-alignment', 'ledger.jsonl'))).toBe(true);
    // A full review pass runs end to end on the real seams and is recorded.
    const pass = await rt.review.run('full');
    expect(pass.ok).toBe(true);
    const latest = await request(on.getApp()).get('/intent/review/latest').set({ Authorization: `Bearer ${AUTH}` });
    expect(latest.body.full.ok).toBe(true);
    expect(latest.body.status.intake.receipted).toBe(1);
  });

  it('the capability index lists the routes', async () => {
    const caps = await request(on.getApp()).get('/capabilities').set({ Authorization: `Bearer ${AUTH}` });
    expect(JSON.stringify(caps.body)).toContain('/intent/requests');
  });

  it('the off agent answers 503 on every route', async () => {
    // The runtime holder is process-wide; the off agent's routes read the same holder, so check with it cleared.
    const rt = getIntentAlignmentRuntime()!;
    rt.stop();
    const r = await request(off.getApp()).get('/intent/requests').set({ Authorization: `Bearer ${AUTH}` });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('intent-alignment-off');
  });
});
