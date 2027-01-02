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
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import { signInAtBoot } from '../../dashboard/console/ticket-model.js';
import { savedChats } from '../../dashboard/console/saved-chats.js';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { dashboardSecurityHeaders, DASHBOARD_STATIC_OPTIONS } from '../../src/server/middleware.js';
import { mountDashboardEntryRoutes } from '../../src/server/dashboardEntry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_DIR = path.resolve(__dirname, '..', '..', 'dashboard');

interface TestServer { url: string; close: () => Promise<void>; }
function boot(offlineConsole = true): Promise<TestServer> {
  const app = express();
  app.use(dashboardSecurityHeaders);
  // The shipped entry routes (dashboard-console-default-and-pair-page §3.1): /dashboard → console,
  // the legacy page at /dashboard/legacy.
  const options = { dashboardDir: DASHBOARD_DIR, offlineConsole };
  mountDashboardEntryRoutes(app, options);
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
      res.setEncoding('utf8');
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

const consolePath = '/dashboard/console/';
async function worker(enabled = true) {
  server = await boot(enabled);
  const origin = server.url;
  const script = await get(origin, consolePath + 'offline.js');
  const handlers: Record<string, (event: object) => void> = {};
  const stored = new Map<string, string>();
  const keys = new Set(['instar-console-page-old', 'other']);
  let batch: Request[] = [];
  let unregistered = false;
  let immediate = false;
  let network = async () => new Response('live', { status: 502 });
  let timer: (() => void) | undefined;
  let delay = 0;
  const self = {
    location: { origin },
    addEventListener: (name: string, handler: (event: object) => void) => { handlers[name] = handler; },
    skipWaiting: async () => { immediate = true; },
    registration: { unregister: async () => { unregistered = true; } },
  };
  const caches = {
    keys: async () => [...keys],
    delete: async (key: string) => keys.delete(key),
    open: async (name: string) => ({
      addAll: async (requests: Request[]) => {
        batch = requests;
        keys.add(name);
        for (const req of requests) {
          const file = new URL(req.url).pathname.slice('/dashboard/'.length);
          stored.set(name + req.url, fs.readFileSync(path.join(DASHBOARD_DIR, file), 'utf8'));
        }
      },
    }),
    match: async (url: string, options: { cacheName: string }) => {
      const data = stored.get(options.cacheName + url);
      return data === undefined ? undefined : new Response(data);
    },
  };
  if (script.status === 200) runInNewContext(script.body, {
    self, caches, Headers, Request, Response, URL, fetch: () => network(),
    setTimeout: (fn: () => void, ms: number) => { timer = fn; delay = ms; },
    clearTimeout: () => { timer = undefined; },
  });
  for (const name of ['install', 'activate']) {
    let work: Promise<unknown> | undefined;
    handlers[name]?.({ waitUntil: (promise: Promise<unknown>) => { work = promise; } });
    await work;
  }
  function visit(target = consolePath, mode = 'navigate', method = 'GET') {
    let answer: Promise<Response> | undefined;
    handlers.fetch?.({
      request: { url: new URL(target, origin).href, method, mode, headers: new Headers() },
      respondWith: (value: Promise<Response>) => { answer = value; },
    });
    return answer;
  }
  return { handlers, self, visit, batch, keys, unregistered, immediate, origin,
    connect: (fn: () => Promise<Response>) => { network = fn; },
    expire: () => { timer?.(); return delay; } };
}

describe('console page saved on this browser', () => {
  it('shows fixed reply wording and opens only a local Chats link', async () => {
    const w = await worker();
    const shown: Array<{ body: string; data: { ref: string } }> = [];
    const opened: string[] = [];
    Object.assign(w.self.registration, { showNotification: async (_: string, opts: typeof shown[number]) => { shown.push(opts); } });
    Object.assign(w.self, { clients: { openWindow: async (url: string) => { opened.push(url); } } });
    expect(w.handlers.push).toBeTypeOf('function');
    let work: Promise<unknown> | undefined;
    const waitUntil = (task: Promise<unknown>) => { work = task; };
    w.handlers.push!({ waitUntil, data: { json: () => ({ ref: 'telegram:42', body: 'private' }) } });
    await work;
    expect(shown).toEqual([{ body: 'You have a new reply.', data: { ref: 'telegram:42' } }]);
    for (const ref of [shown[0]!.data.ref, 'https://site.invalid/']) {
      w.handlers.notificationclick!({ waitUntil, notification: { close() {}, data: { ref } } });
      await work;
    }
    const chats = w.origin + consolePath + '#/work/chats?alert=1';
    expect(opened).toEqual([chats + '&c=telegram%3A42', chats]);
  });

  it('leaves pairing, PIN confirmation, documents and non-console addresses alone', async () => {
    const w = await worker();
    for (const route of ['/dashboard', '/dashboard/pair', '/dashboard/service-yes', '/dashboard/legacy',
      '/dashboard/project-app', '/view/example', consolePath + '?a=b', 'https://elsewhere.invalid' + consolePath]) {
      expect(w.visit(route)).toBeUndefined();
    }
    expect(w.visit(consolePath, 'navigate', 'POST')).toBeUndefined();
    expect((await w.visit())?.status).toBe(200);
  });

  it('stores only the complete credential-free console import graph and never an API answer', async () => {
    const w = await worker();
    for (const target of ['/sessions', '/dashboard/unlock-check', '/dashboard/console/preview.json', '/pictures/a.png']) {
      expect(w.visit(target, 'cors')).toBeUndefined();
    }
    const graph = new Set([consolePath + 'index.html']);
    for (const asset of graph) {
      const bytes = fs.readFileSync(path.join(DASHBOARD_DIR, asset.slice('/dashboard/'.length)));
      const req = w.batch.find(item => item.url === w.origin + asset);
      expect(req?.integrity, asset).toBe('sha256-' + createHash('sha256').update(bytes).digest('base64'));
      expect(req?.credentials).toBe('omit');
      expect(req?.method).toBe('GET');
      expect(req?.cache, asset).toBe('no-cache');
      if (!/\.(html|css|js)$/.test(asset)) continue;
      // Include literal assets in DOM properties, templates and URL constructors as
      // well as module imports, markup and CSS. The worker is served separately.
      const refs = bytes.toString().matchAll(/(?:["'`]|\burl\(\s*|\b(?:href|src)\s*=\s*)([^"'`()\s?#<>]+\.(?:[cm]?js|css|woff2?|ttf|otf|eot|png|apng|jpe?g|gif|webp|svg|ico|avif|bmp|tiff?))(?=["'`)\s?#>])/gi);
      for (const [, ref] of refs) {
        const url = new URL(ref, w.origin + asset);
        if (url.origin !== w.origin || !url.pathname.startsWith('/dashboard/') ||
            url.pathname === consolePath + 'offline.js') continue;
        const file = path.join(DASHBOARD_DIR, url.pathname.slice('/dashboard/'.length));
        if (!fs.existsSync(file)) continue;
        // Only the entry document rewrites absolute paths for a saved release.
        if (!asset.endsWith('.html')) expect(ref, asset).not.toMatch(/^\//);
        graph.add(url.pathname);
      }
    }
    expect(new Set(w.batch.map(req => new URL(req.url).pathname))).toEqual(graph);
  });

  it('shows the server restart page instead of opening saved chats during a restart', async () => {
    const w = await worker();
    const restart = new Response('Restart in progress', { status: 503 });
    w.connect(async () => restart);
    expect(await w.visit()).toBe(restart);
  });

  it('uses a saved page for tunnel outages or five seconds of silence and preserves denials', async () => {
    const w = await worker();
    for (const status of [200, 401, 403, 404, 500, 519, 531]) {
      w.connect(async () => new Response('live', { status }));
      expect((await w.visit())?.status).toBe(status);
    }
    for (const status of [502, 504, 520, 530]) {
      w.connect(async () => new Response('down', { status }));
      expect(await (await w.visit())?.text()).toContain('Opening your dashboard');
    }
    w.connect(() => new Promise<Response>(() => {}));
    const opening = w.visit();
    expect(w.expire()).toBe(5000);
    expect(await (await opening)?.text()).toContain('Opening your dashboard');
  });

  it('keeps all saved imports on one release when a newer server comes back', async () => {
    const w = await worker();
    const html = await (await w.visit())?.text() ?? '';
    const entry = /import\('([^']+\/console\.js)'\)/.exec(html)?.[1] ?? '';
    expect(entry).toMatch(/^\/dashboard\/console\/saved\/[a-f0-9]{64}\/dashboard\/console\/console\.js$/);
    const prefix = entry.slice(0, -'/dashboard/console/console.js'.length);
    for (const dependency of ['console.css', 'linked-dashboard.js', 'browser-device.js', 'fonts/inter-latin-wght-normal.woff2']) {
      expect(html).toContain(prefix + consolePath + dependency);
    }
    expect(html).toContain(prefix + '/dashboard/favicon.png');
    w.connect(async () => new Response('new release'));
    for (const req of w.batch) {
      const asset = new URL(req.url).pathname;
      if (asset.endsWith('.html')) continue;
      const remembered = await w.visit(prefix + asset, 'cors');
      expect(await remembered?.text(), asset).toBe(fs.readFileSync(path.join(DASHBOARD_DIR, asset.slice('/dashboard/'.length)), 'utf8'));
    }
    expect(await (await w.visit())?.text()).toBe('new release');
    expect(w.immediate).toBe(false);
    expect(w.keys.has('instar-console-page-old')).toBe(false);
  });

  it('reopens the signed-out shell without a previous chat title or login', async () => {
    const w = await worker();
    w.connect(async () => { throw new Error('Disconnected'); });
    const html = await (await w.visit())?.text() ?? '';
    const bootScript = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    const loads: string[] = [];
    const load = async (url: string) => { loads.push(url); return { goToCodeFirst: async () => false }; };
    const document = { head: { append() {} }, createElement: () => ({}) };
    new Function('load', 'document', 'localStorage', 'setTimeout', bootScript.replaceAll('import(', 'load('))(
      load, document, { getItem: () => null }, () => {});
    expect(loads[0] ?? '').toMatch(/\/linked-dashboard\.js$/);
    expect(await signInAtBoot({ storedToken: '', ticket: '', fetchFn: async () => { throw new Error('Offline'); } }))
      .toEqual({ token: '', via: 'pin' });
    expect(await savedChats(() => {}).list()).toEqual([]);
    expect(w.visit('/sessions', 'cors')).toBeUndefined();
  });

  it('retires only the console stores and unregisters on rollback', async () => {
    const w = await worker(false);
    expect(w.unregistered).toBe(true);
    expect(w.immediate).toBe(true);
    expect(w.batch).toEqual([]);
    expect([...w.keys]).toEqual(['other']);
    expect(w.visit()).toBeUndefined();
  });
});
