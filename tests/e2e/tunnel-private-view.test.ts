// A local provider routes the signed URL back to this test's own server.
// Only the explicitly selected live suite opens a public tunnel.
import { randomUUID } from 'node:crypto';
import { livePublishing, localTunnel } from '../helpers/localPublishing.js';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { PrivateViewer } from '../../src/publishing/PrivateViewer.js';
import { TunnelManager, type TunnelConfig } from '../../src/tunnel/TunnelManager.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';

const auth = randomUUID();
const SKIP = process.env.SKIP_E2E === '1';

/** Retry fetch with exponential backoff for DNS propagation */
async function fetchWithRetry(url: string, init?: RequestInit, maxRetries = 8): Promise<Response> {
  if (!livePublishing) return fetch(url, init);
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      const delay = Math.min(2000 * Math.pow(1.5, i), 10000);
      console.log(`[E2E] Fetch attempt ${i + 1} failed (${(err as Error).message}), retrying in ${Math.round(delay)}ms...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw new Error('Unreachable');
}

describe('Tunnel + Private Viewer E2E', () => {
  let stateDir: string;
  let viewer: PrivateViewer;
  let tunnel: TunnelManager;
  let server: AgentServer;
  const fixture = livePublishing ? null : localTunnel();

  beforeAll(async () => {
    if (SKIP) return;

    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tunnel-e2e-'));

    viewer = new PrivateViewer({
      viewsDir: path.join(stateDir, 'views'),
    });

    const tunnelConfig: TunnelConfig = {
      enabled: true,
      type: 'quick',
      port: 0,
      stateDir,
    };
    if (fixture) vi.stubGlobal('fetch', fixture.fetch);
    else vi.stubEnv('INSTAR_TEST_ALLOW_NETWORK', '1');
    tunnel = new TunnelManager(tunnelConfig, fixture ? {
      providers: [fixture.provider],
      fetch: fixture.fetch,
      reachabilityRetryDelaysMs: [],
    } : undefined);

    const mockSM = createMockSessionManager();

    const config: InstarConfig = {
      projectName: 'tunnel-e2e-test',
      projectDir: stateDir,
      stateDir,
      port: 0,
      sessions: {
        tmuxPath: '/usr/bin/tmux',
        claudePath: '/usr/bin/claude',
        projectDir: stateDir,
        maxSessions: 1,
        protectedSessions: [],
        completionPatterns: [],
      },
      scheduler: {
        jobsFile: path.join(stateDir, 'jobs.json'),
        enabled: false,
        maxParallelJobs: 1,
        quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
      },
      users: [],
      messaging: [],
      monitoring: { quotaTracking: false, memoryMonitoring: false, healthCheckIntervalMs: 30000 },
      authToken: auth,
    };

    server = new AgentServer({
      config,
      sessionManager: mockSM as any,
      state: {
        recordEvent: () => {},
        queryEvents: () => [],
        listSessions: () => [],
        getJobState: () => null,
      } as any,
      viewer,
      tunnel,
    });

    // Start the HTTP server
    await server.start();
    // TunnelManager retains this owned config and supplies its current port to
    // provider.start(), overriding the constructor-time placeholder.
    tunnelConfig.port = Number(new URL(boundAgentServerBase(server)).port);

    // start resolves only after the manager's own /health request succeeds.
    await tunnel.start();
    expect(tunnel.isRunning).toBe(true);
  }, 60_000); // 60s timeout for tunnel connection

  afterAll(async () => {
    if (SKIP) return;

    try {
      await tunnel.stop();
    } catch { /* ignore */ }
    try {
      await server.stop();
    } catch { /* ignore */ }

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/tunnel-private-view.test.ts:144' });
    fixture?.verify();
  }, 15_000);

  it.skipIf(SKIP)('creates a private view via API', async () => {
    const res = await request(server.getApp())
      .post('/view')
      .set('Authorization', 'Bearer ' + auth)
      .send({
        title: 'E2E Private Report',
        markdown: '# Private Report\n\nThis content is **private** and only accessible via auth.',
      })
      .expect(201);

    expect(res.body.id).toMatch(/^[0-9a-f]{8}-/);
    expect(res.body.title).toBe('E2E Private Report');
    expect(res.body.localUrl).toMatch(/^\/view\//);

    // If tunnel is running, should have a tunnelUrl
    if (tunnel.isRunning) {
      expect(res.body.tunnelUrl).toMatch(/^https:\/\//);
    }
  });

  it.skipIf(SKIP)('serves rendered HTML locally', async () => {
    const createRes = await request(server.getApp())
      .post('/view')
      .set('Authorization', 'Bearer ' + auth)
      .send({ title: 'Local HTML Test', markdown: '# Hello\n\n**World**.' })
      .expect(201);

    const htmlRes = await request(server.getApp())
      .get(`/view/${createRes.body.id}`)
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    expect(htmlRes.headers['content-type']).toContain('text/html');
    expect(htmlRes.text).toContain('<!DOCTYPE html>');
    expect(htmlRes.text).toContain('<title>Local HTML Test</title>');
    expect(htmlRes.text).toContain('<strong>World</strong>');
    expect(htmlRes.text).toContain('Served by Instar');
  });

  it.skipIf(SKIP)('tunnel status reports correctly', async () => {
    const res = await request(server.getApp())
      .get('/tunnel')
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    expect(res.body.enabled).toBe(true);

    if (tunnel.isRunning) {
      expect(res.body.running).toBe(true);
      expect(res.body.url).toMatch(/^https:\/\//);
      expect(res.body.startedAt).toBeTruthy();
    }
  });

  it.skipIf(SKIP)('view is accessible through tunnel URL', async () => {
    expect(tunnel.isRunning).toBe(true);

    // Create a view
    const createRes = await request(server.getApp())
      .post('/view')
      .set('Authorization', 'Bearer ' + auth)
      .send({ title: 'Tunnel Access Test', markdown: '# Tunnel Test\n\nAccessible from anywhere.' })
      .expect(201);

    const viewTunnelUrl = createRes.body.tunnelUrl;
    expect(viewTunnelUrl).toBeTruthy();

    // The link is signed. No server credential needs to leave the fixture.
    const tunnelRes = await fetchWithRetry(viewTunnelUrl, { redirect: 'error' }, 3);
    expect(tunnelRes.ok).toBe(true);
    const html = await tunnelRes.text();
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Tunnel Test');
    expect(html).toContain('Accessible from anywhere');
  }, 45_000);

  it.skipIf(SKIP)('tunnel health check works remotely', async () => {
    expect(tunnel.isRunning).toBe(true);

    const healthUrl = tunnel.getExternalUrl('/health');
    expect(healthUrl).toBeTruthy();

    const res = await fetchWithRetry(healthUrl!, { redirect: 'error' }, 3);
    expect(res.ok).toBe(true);
    const body = await res.json() as { status?: string };
    expect(body.status).toBe('ok');
  }, 45_000);

  it.skipIf(SKIP)('capabilities includes tunnel and viewer info', async () => {
    const res = await request(server.getApp())
      .get('/capabilities')
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    expect(res.body.privateViewer).toBeDefined();
    expect(res.body.privateViewer.enabled).toBe(true);

    expect(res.body.tunnel).toBeDefined();
    expect(res.body.tunnel.enabled).toBe(true);

    if (tunnel.isRunning) {
      expect(res.body.tunnel.running).toBe(true);
      expect(res.body.tunnel.url).toMatch(/^https:\/\//);
    }
  });

  it.skipIf(SKIP)('CRUD lifecycle works end-to-end', async () => {
    const a = server.getApp();

    // Create
    const createRes = await request(a)
      .post('/view')
      .set('Authorization', 'Bearer ' + auth)
      .send({ title: 'Lifecycle', markdown: '# v1' })
      .expect(201);

    const viewId = createRes.body.id;

    // Read
    const readRes = await request(a)
      .get(`/view/${viewId}`)
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    expect(readRes.text).toContain('Lifecycle');

    // Update
    const updateRes = await request(a)
      .put(`/view/${viewId}`)
      .set('Authorization', 'Bearer ' + auth)
      .send({ title: 'Lifecycle v2', markdown: '# v2' })
      .expect(200);

    expect(updateRes.body.title).toBe('Lifecycle v2');

    // Verify update
    const readRes2 = await request(a)
      .get(`/view/${viewId}`)
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    expect(readRes2.text).toContain('Lifecycle v2');

    // Delete
    await request(a)
      .delete(`/view/${viewId}`)
      .set('Authorization', 'Bearer ' + auth)
      .expect(200);

    // Verify deleted
    await request(a)
      .get(`/view/${viewId}`)
      .set('Authorization', 'Bearer ' + auth)
      .expect(404);
  });
});
