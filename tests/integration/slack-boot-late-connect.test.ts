/**
 * CMT-2842 (Tier 2): a Slack start whose first Socket Mode dial misses the boot
 * budget on a poor link stays wired, and once the background retry connects,
 * GET /channels reports this machine serving Slack. Before the fix the boot
 * timeout threw, server.ts dropped the adapter for the whole process life, and
 * /channels showed Slack only "through" another machine (Laptop, 6 Dec 10:10:
 * 'Slack init failed: Slack Socket Mode connection timeout after 15s').
 *
 * Real SlackAdapter, real SocketModeClient, a local WebSocket server standing
 * in for Slack; only the Slack Web API calls are stubbed.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { generateAgentToken, deleteAgentToken } from '../../src/messaging/AgentTokenManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PROJECT_NAME = 'slack-late-connect-' + Math.random().toString(36).slice(2, 8);

async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return cond();
}

describe('Slack boot timeout then late connect (CMT-2842)', () => {
  let tmpDir: string;
  let wss: WebSocketServer;
  let port: number;
  let adapter: SlackAdapter;
  let auth = '';
  let originalRegistryDir: string | undefined;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slack-late-connect-'));
    fs.mkdirSync(path.join(tmpDir, '.instar'), { recursive: true });
    originalRegistryDir = process.env.INSTAR_TEST_REGISTRY_DIR;
    process.env.INSTAR_TEST_REGISTRY_DIR = path.join(tmpDir, 'registry');
    auth = generateAgentToken(PROJECT_NAME);
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((r) => wss.once('listening', () => r()));
    port = (wss.address() as { port: number }).port;
  });

  afterEach(async () => {
    await adapter?.stop();
    await new Promise<void>((r) => wss.close(() => r()));
    try { deleteAgentToken(PROJECT_NAME); } catch { /* best-effort */ }
    if (originalRegistryDir === undefined) delete process.env.INSTAR_TEST_REGISTRY_DIR;
    else process.env.INSTAR_TEST_REGISTRY_DIR = originalRegistryDir;
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/slack-boot-late-connect.test.ts:cleanup' });
  });

  it('starts wired despite the timeout, connects in the background, and /channels then shows Slack working here', async () => {
    adapter = new SlackAdapter({ botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: ['U0PERSON1'] } as never, tmpDir);
    adapter.bootConnectBudgetMs = 150;
    let dials = 0;
    (adapter as unknown as { apiClient: { call: unknown } }).apiClient.call = async (method: string) => {
      if (method === 'apps.connections.open') {
        dials++;
        // The first dial hangs past the boot budget and then fails (the poor link);
        // the client's own backoff dials again and reaches "Slack".
        if (dials === 1) { await new Promise((r) => setTimeout(r, 300)); throw new Error('ETIMEDOUT'); }
        return { ok: true, url: `ws://127.0.0.1:${port}/` };
      }
      if (method === 'auth.test') return { ok: true, user_id: 'UBOT', team_id: 'T1' };
      return { ok: true, messages: [], channels: [], members: [] };
    };

    const startedAt = Date.now();
    await adapter.start();
    expect(Date.now() - startedAt).toBeLessThan(2_000);
    expect(adapter.bootConnectPending).toBe(true);

    const app = express();
    app.use(express.json());
    app.use('/', createRoutes({
      config: { projectName: PROJECT_NAME, projectDir: tmpDir, stateDir: path.join(tmpDir, '.instar'), port: 0, authToken: auth } as never,
      sessionManager: { listRunningSessions: () => [], isSessionAlive: () => false } as never,
      state: { getJobState: () => null, getSession: () => null } as never,
      scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
      updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
      publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
      triageNurse: null, topicMemory: null, discoveryEvaluator: null, startTime: new Date(),
      mentorRunner: null, currentInboundByTopic: new Map(),
      slack: adapter,
    } as unknown as RouteContext));

    const slackRow = async () => {
      const res = await request(app).get('/channels?scope=local').set('Authorization', `Bearer ${auth}`);
      expect(res.status).toBe(200);
      return (res.body.channels as Array<{ id: string; state: string }>).find((c) => c.id === 'user-slack')!;
    };

    expect((await slackRow()).state).not.toBe('working');

    expect(await waitFor(() => adapter.isConnected(), 8_000)).toBe(true);
    expect(adapter.bootConnectPending).toBe(false);
    expect(dials).toBeGreaterThanOrEqual(2);
    expect((await slackRow()).state).toBe('working');

    // An inbound event over the late socket reaches the adapter's event handling.
    const handled = vi.spyOn(adapter as unknown as { _handleEvent: (t: string, p: unknown) => Promise<void> }, '_handleEvent');
    for (const client of wss.clients) {
      client.send(JSON.stringify({
        envelope_id: 'env-1', type: 'events_api',
        payload: { event: { type: 'message', user: 'U0PERSON1', channel: 'D0LATE1', text: 'hello after the dip', ts: `${Math.floor(Date.now() / 1000)}.000100` } },
      }));
    }
    expect(await waitFor(() => handled.mock.calls.some(([t]) => t === 'message'), 3_000)).toBe(true);
  }, 20_000);
});
