/**
 * Feature-is-alive proof for CMT-2842 on the production server path: an
 * AgentServer built with a SlackAdapter whose boot dial missed its budget
 * (a poor link at restart) serves GET /channels, and once the adapter's
 * background retry connects, the user-slack row reads `working` on THIS
 * machine. Before the fix the adapter was dropped at boot and never came back.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { WebSocketServer } from 'ws';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { allowTestIdentities } from '../helpers/allow-test-identities.js';
import type { InstarConfig } from '../../src/core/types.js';

const dirs: string[] = [];
const cleanups: Array<() => Promise<void>> = [];

afterAll(async () => {
  for (const c of cleanups.reverse()) await c();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/slack-boot-late-connect-alive.test.ts' });
});

describe('Slack late connect after a boot timeout — production wiring (CMT-2842)', () => {
  it('is alive: /channels shows Slack working on this machine once the background retry connects', async () => {
    const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'slack-late-e2e-'));
    dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    allowTestIdentities(stateDir);
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });

    const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((r) => wss.once('listening', () => r()));
    const port = (wss.address() as { port: number }).port;
    cleanups.push(() => new Promise<void>((r) => wss.close(() => r())));

    const adapter = new SlackAdapter({ botToken: 'xoxb-test', appToken: 'xapp-test', authorizedUserIds: ['U0PERSON1'] } as never, stateDir);
    adapter.bootConnectBudgetMs = 150;
    let dials = 0;
    (adapter as unknown as { apiClient: { call: unknown } }).apiClient.call = async (method: string) => {
      if (method === 'apps.connections.open') {
        dials++;
        if (dials === 1) { await new Promise((r) => setTimeout(r, 300)); throw new Error('ETIMEDOUT'); }
        return { ok: true, url: `ws://127.0.0.1:${port}/` };
      }
      if (method === 'auth.test') return { ok: true, user_id: 'UBOT', team_id: 'T1' };
      return { ok: true, messages: [], channels: [], members: [] };
    };
    cleanups.push(() => adapter.stop());
    await adapter.start();
    expect(adapter.bootConnectPending).toBe(true);

    const config = {
      projectName: 'slack-late-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 4, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any;
    sessionManager.on = () => undefined;
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), slack: adapter } as never);
    cleanups.push(() => server.stop());

    const slackRow = async () => {
      const res = await request(server.getApp()).get('/channels?scope=local').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'slack-late-e2e');
      expect(res.status).toBe(200);
      return (res.body.channels as Array<{ id: string; state: string }>).find((c) => c.id === 'user-slack')!;
    };

    expect((await slackRow()).state).not.toBe('working');
    const end = Date.now() + 8_000;
    while (!adapter.isConnected() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
    expect(adapter.isConnected()).toBe(true);
    expect((await slackRow()).state).toBe('working');
  }, 25_000);
});
