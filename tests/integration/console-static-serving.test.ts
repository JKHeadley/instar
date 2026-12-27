/**
 * Console makeover (docs/specs/console-makeover.md, Access + MVP 5) — integration tier.
 *
 * Boots a real Express app with the exact dashboard wiring AgentServer uses
 * (security headers → /dashboard index route → static mount) over the REAL
 * dashboard/ directory, and asserts the console is served beside the legacy
 * dashboard with the same headers: framing stays DENY (the plan dropped
 * embedding), every asset revalidates, fonts load from 'self', and the legacy
 * page links to the console.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { dashboardSecurityHeaders, DASHBOARD_STATIC_OPTIONS } from '../../src/server/middleware.js';
import { mountDashboardEntryRoutes } from '../../src/server/dashboardEntry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_DIR = path.resolve(__dirname, '..', '..', 'dashboard');

interface TestServer { url: string; close: () => Promise<void>; }
function boot(): Promise<TestServer> {
  const app = express();
  app.use(dashboardSecurityHeaders);
  // The shipped entry routes (dashboard-console-default-and-pair-page §3.1): /dashboard → console,
  // the legacy page at /dashboard/legacy.
  mountDashboardEntryRoutes(app, { dashboardDir: DASHBOARD_DIR });
  app.use('/dashboard', express.static(DASHBOARD_DIR, DASHBOARD_STATIC_OPTIONS));
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = (srv.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => srv.close(() => r())) });
    });
  });
}

interface Resp { status: number; headers: http.IncomingHttpHeaders; body: string; }
function get(base: string, p: string): Promise<Resp> {
  const u = new URL(p, base);
  return new Promise((resolve, reject) => {
    http.get({ hostname: u.hostname, port: u.port, path: u.pathname + u.search }, (res) => {
      let body = '';
      res.setEncoding('latin1');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    }).on('error', reject);
  });
}

let server: TestServer | null = null;
afterEach(async () => { if (server) { await server.close(); server = null; } });

describe('console served beside the legacy dashboard', () => {
  it('GET /dashboard/console/ serves the console page with the dashboard headers', async () => {
    server = await boot();
    const res = await get(server.url, '/dashboard/console/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<title>Instar console</title>');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves opening text without a blocking stylesheet and keeps the no-script help separate', async () => {
    server = await boot();
    const { body } = await get(server.url, '/dashboard/console/');
    expect(body).toContain('Opening your dashboard…');
    expect(body).toContain('Still waiting? Check your connection and reload this page.');
    expect(body).not.toMatch(/<link[^>]*rel="stylesheet"/);
    expect(body).toContain('<noscript>The Instar console needs JavaScript.');
  });

  it('GET /dashboard/console redirects to the trailing-slash page', async () => {
    server = await boot();
    const res = await get(server.url, '/dashboard/console');
    expect([301, 302, 308]).toContain(res.status);
    expect(res.headers.location).toBe('/dashboard/console/');
  });

  it('serves every console asset, revalidating, with the right types', async () => {
    server = await boot();
    for (const [p, type] of [
      ['/dashboard/console/console.css', 'text/css'],
      ['/dashboard/console/console.js', 'javascript'],
      ['/dashboard/console/home-model.js', 'javascript'],
      ['/dashboard/console/nav-model.js', 'javascript'],
      ['/dashboard/console/ui.js', 'javascript'],
      ['/dashboard/console/promises.js', 'javascript'],
      ['/dashboard/console/promises-model.js', 'javascript'],
      ['/dashboard/console/machines.js', 'javascript'],
      ['/dashboard/console/machines-model.js', 'javascript'],
      ['/dashboard/console/machine-care.js', 'javascript'],
      ['/dashboard/console/machine-care-model.js', 'javascript'],
      ['/dashboard/console/accounts.js', 'javascript'],
      ['/dashboard/console/accounts-model.js', 'javascript'],
      ['/dashboard/console/messages.js', 'javascript'],
      ['/dashboard/console/messages-model.js', 'javascript'],
      ['/dashboard/console/allowed.js', 'javascript'],
      ['/dashboard/console/allowed-model.js', 'javascript'],
      ['/dashboard/console/services-model.js', 'javascript'],
      ['/dashboard/console/plans.js', 'javascript'],
      ['/dashboard/console/plans-model.js', 'javascript'],
      ['/dashboard/console/costs.js', 'javascript'],
      ['/dashboard/console/costs-model.js', 'javascript'],
      ['/dashboard/console/schedule.js', 'javascript'],
      ['/dashboard/console/schedule-model.js', 'javascript'],
      ['/dashboard/console/development.js', 'javascript'],
      ['/dashboard/console/development-model.js', 'javascript'],
      ['/dashboard/console/agents.js', 'javascript'],
      ['/dashboard/console/agents-model.js', 'javascript'],
      ['/dashboard/console/mandates.js', 'javascript'],
      ['/dashboard/console/mandates-model.js', 'javascript'],
      ['/dashboard/console/secrets.js', 'javascript'],
      ['/dashboard/console/secrets-model.js', 'javascript'],
      ['/dashboard/console/sessions.js', 'javascript'],
      ['/dashboard/console/sessions-model.js', 'javascript'],
      ['/dashboard/console/learned.js', 'javascript'],
      ['/dashboard/console/learned-model.js', 'javascript'],
      ['/dashboard/console/inside.js', 'javascript'],
      ['/dashboard/console/inside-model.js', 'javascript'],
      ['/dashboard/process-health.js', 'javascript'],
      ['/dashboard/console/files.js', 'javascript'],
      ['/dashboard/console/files-model.js', 'javascript'],
      ['/dashboard/console/page-lifecycle.js', 'javascript'],
      ['/dashboard/console/browser-device.js', 'javascript'],
      ['/dashboard/console/chats.js', 'javascript'],
      ['/dashboard/console/chats-model.js', 'javascript'],
      ['/dashboard/console/credential-shape.js', 'javascript'],
      ['/dashboard/console/context.js', 'javascript'],
      ['/dashboard/console/context-model.js', 'javascript'],
      ['/dashboard/console/fonts/inter-latin-wght-normal.woff2', 'font/woff2'],
      ['/dashboard/console/fonts/jetbrains-mono-latin-wght-normal.woff2', 'font/woff2'],
    ] as const) {
      const res = await get(server.url, p);
      expect(res.status, p).toBe(200);
      expect(res.headers['content-type'], p).toContain(type);
      // Scripts and stylesheets are never stored (Cloudflare rewrites no-cache on them);
      // fonts and pages revalidate.
      expect(res.headers['cache-control'], p).toBe(/\.(m?js|css)$/.test(p) ? 'no-store' : 'no-cache');
    }
  });

  it('the console never relaxes framing or embeds the legacy dashboard', async () => {
    server = await boot();
    const js = (await get(server.url, '/dashboard/console/console.js')).body;
    expect(js).not.toMatch(/<iframe|createElement\(['"]iframe/);
    expect(js).not.toContain('operatorSessionToken');
  });

  it('the legacy dashboard links to the console and keeps DENY', async () => {
    server = await boot();
    const res = await get(server.url, '/dashboard/legacy');
    expect(res.status).toBe(200);
    expect(res.body).toContain('href="/dashboard/console/"');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });
});
