/** CI-owned AgentServer composition test. Never run a test agent on the operator laptop. */
import { describe, it, expect, vi } from 'vitest';
import { readPeerNotifications } from '../../src/server/notificationPoolRead.js';
import { installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { NotificationPreferences } from '../../src/messaging/NotificationPreferences.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

describe('notification preferences — production registration', () => {
  it('keeps a signed-only peer on the signed route with an empty token', async () => {
    const direct = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected direct request'));
    const ctx = { config: { authToken: '' } as InstarConfig,
      resolvePeerUrls: () => [{ machineId: 'sample-peer', url: 'https://example.invalid', kind: 'last-known-url' as const }] };
    const read = () => readPeerNotifications(ctx, new URLSearchParams({ limit: '10' }));
    try {
      const signed = vi.fn(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: '{"items":[]}' } }));
      installPoolRouteGet(signed);
      expect((await read()).unavailable).toEqual([]);
      expect(signed).toHaveBeenCalledTimes(1);
      const refused = vi.fn(async () => ({ ok: false, status: 503 }));
      installPoolRouteGet(refused);
      expect((await read()).unavailable).toEqual(['sample-peer']);
      expect(refused).toHaveBeenCalledTimes(1);
      installPoolRouteGet(null);
      expect((await read()).unavailable).toEqual(['sample-peer']);
      expect(direct).not.toHaveBeenCalled();
    } finally {
      installPoolRouteGet(null);
      direct.mockRestore();
    }
  });

  it('uses the sole writer through the real read-only route context and protects fixed reply floors', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-preferences-alive-'));
    const stateDir = path.join(root, '.instar');
    for (const dir of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, dir), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const values = new Map<string, unknown>();
    const liveConfig = { get: <T>(key: string, fallback: T): T => (values.get(key) ?? fallback) as T, set: (key: string, value: unknown) => { values.set(key, value); } };
    const gate = new NotificationSelectivityGate(stateDir, 'ci-machine', () => ({ enabled: true, dryRun: false, push: { categories: { 'job-status': liveConfig.get('notifications.selectivity.push.categories.job-status', false), 'spend-alert': liveConfig.get('notifications.selectivity.push.categories.spend-alert', false) }, jobs: { 'instar2-checkin': liveConfig.get('notifications.selectivity.push.jobs.instar2-checkin', undefined as unknown as boolean) } } }));
    gate.preferences = new NotificationPreferences({ root: stateDir, self: () => 'ci-machine', peers: () => [],
      apply: (category, enabled) => liveConfig.set(`notifications.selectivity.push.categories.${category}`, enabled),
      applyJob: (slug, enabled) => liveConfig.set(`notifications.selectivity.push.jobs.${slug}`, enabled), send: async () => false });
    const telegram = new TelegramAdapter({ token: '123:test', chatId: '-1001' }, stateDir); telegram.selectivity = gate;
    const config = { projectName: 'quiet-preferences-alive', projectDir: root, stateDir, port: 0, authToken: 'ci-token', dashboardPin: '123456',
      developmentAgent: true, sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 1, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {} } as unknown as InstarConfig;
    const sessionManager = createMockSessionManager() as any; sessionManager.on = () => undefined;
    // A real scheduler that has never loaded this file: the route must see a job written seconds ago.
    const jobsFile = path.join(stateDir, 'jobs.json');
    fs.writeFileSync(jobsFile, JSON.stringify([{ slug: 'instar2-checkin', name: 'Check-in', description: 'Reports status', schedule: '0 * * * *', priority: 'medium', model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'Report status' } }]));
    const state = new StateManager(stateDir);
    const scheduler = new JobScheduler({ jobsFile, enabled: false, maxParallelJobs: 1, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } }, sessionManager, state, stateDir);
    const peers: Array<{ machineId: string; url: string; kind: 'last-known-url' }> = [];
    const server = new AgentServer({ config, sessionManager, state, telegram, liveConfig, scheduler, resolvePeerUrls: () => peers });
    try {
      const app = server.getApp(); // No CLI agent or native session is started.
      const unlock = await request(app).post('/dashboard/unlock').send({ pin: '123456' });
      expect(unlock.status).toBe(200);
      const auth = (q: request.Test) => q.set('Authorization', 'Bearer ci-token').set('X-Instar-AgentId', config.projectName);
      const outgoing = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected direct request'));
      peers.push({ machineId: 'sample-peer', url: 'https://example.invalid', kind: 'last-known-url' });
      try {
        const notice = { id: 'example', text: 'Sample notice', category: 'job-status', createdAt: '2026-01-02T12:00:00.000Z' };
        installPoolRouteGet(async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: JSON.stringify({ unread: 1, ownReports: 2, items: [notice] }) } }));
        const feed = await auth(request(app).get('/notifications/quiet?scope=pool'));
        expect(feed.body.unavailable).toEqual([]);
        expect(feed.body.unread).toBe(0);
        expect(feed.body.ownReports).toBe(2); // folded there and shown here, also when they can only be marked on their own computer
        expect(feed.body.items).toContainEqual(expect.objectContaining({ machineId: 'sample-peer', canMarkRead: false }));
        expect((await auth(request(app).patch('/notifications/quiet/example?machineId=sample-peer').send({}))).status).toBe(503);
        installPoolRouteGet(async () => ({ ok: false, status: 503 }));
        const silent = await auth(request(app).get('/notifications/quiet?scope=pool'));
        expect(silent.body.unavailable).toEqual(['sample-peer']);
        expect(outgoing).not.toHaveBeenCalled();
      } finally {
        peers.length = 0;
        installPoolRouteGet(null);
        outgoing.mockRestore();
      }
      const changed = await auth(request(app).post('/notifications/categories/job-status/push')).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken).send({ enabled: true, confirmedBy: 'dashboard-pin' });
      expect(changed.status).toBe(200);
      expect(liveConfig.get('notifications.selectivity.push.categories.job-status', false)).toBe(true);
      const spend = await auth(request(app).post('/notifications/categories/spend-alert/push')).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken).send({ enabled: true, confirmedBy: 'dashboard-pin' });
      expect(spend.status).toBe(200);
      const status = await auth(request(app).get('/notifications/selectivity'));
      expect(status.status).toBe(200);
      expect(status.body.categories.find((row: { id: string }) => row.id === 'spend-alert').push).toBe(true);
      expect(status.body.categories.find((row: { id: string }) => row.id === 'job-status').push).toBe(true);
      expect(status.body.categories.find((row: { id: string }) => row.id === 'command-response').configurable).toBe(false);
      // Per-job opt-in is alive on the same production route context.
      const job = await auth(request(app).post('/notifications/jobs/instar2-checkin/push')).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken).send({ enabled: true, confirmedBy: 'dashboard-pin' });
      expect(job.status).toBe(200);
      expect(liveConfig.get('notifications.selectivity.push.jobs.instar2-checkin', false)).toBe(true);
      expect(job.body.message).toContain('Attention topic');
      expect((await auth(request(app).post('/notifications/jobs/instar2-checkin/push')).send({ enabled: true, confirmedBy: 'dashboard-pin' })).status).toBe(400);
      expect((await auth(request(app).post('/notifications/jobs/missing/push')).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken).send({ enabled: true, confirmedBy: 'dashboard-pin' })).status).toBe(404);
      expect((await auth(request(app).get('/notifications/selectivity'))).body.jobs[0]).toMatchObject({ slug: 'instar2-checkin', decided: true });
      const floor = await auth(request(app).post('/notifications/categories/command-response/push')).set('X-Instar-Operator-Session', unlock.body.operatorSessionToken).send({ enabled: false, confirmedBy: 'dashboard-pin' });
      expect(floor.status).toBe(400);
      // The agent's own reports stand folded on the running server: counted apart, all there when asked for.
      await gate.store.record({ category: 'attention-item', sourceContext: 'evolution-overdue-check', text: 'Evolution actions are overdue\n2 overdue, 3 pending over 48h' });
      const plain = await auth(request(app).get('/notifications/quiet?unread=true')), own = await auth(request(app).get('/notifications/quiet?unread=true&category=own-reports'));
      expect(plain.status).toBe(200); expect(plain.body).toMatchObject({ items: [], unread: 0, ownReports: 1 });
      expect(own.body.items).toHaveLength(1);
    } finally {
      await server.stop(); await gate.close(); await telegram.stop();
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'notification preferences alive fixture' });
    }
  });
});
