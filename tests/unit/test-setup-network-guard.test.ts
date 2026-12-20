/**
 * Guard for the outbound-fetch guard in tests/vitest-setup.ts. Without it, a test that
 * forgets to stub fetch sends a real request from the machine running the suite (a
 * webhook, Telegraph, Slack), and goes red whenever the network is slow or absent.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import http from 'node:http';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import { privateTestAddress, PRIVATE_TEST_ADDRESS } from '../helpers/private-test-address.mjs';

const open: http.Server[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(open.splice(0).map((s) => new Promise<void>((r) => { s.close(() => r()); s.closeAllConnections(); })));
});

async function loopbackServer(): Promise<number> {
  const s = http.createServer((_req, res) => { res.writeHead(200); res.end('here'); });
  open.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  return (s.address() as AddressInfo).port;
}

async function redirectServer(location: string, status = 307): Promise<{ port: number; hits: string[] }> {
  const hits: string[] = [];
  const s = http.createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    if (req.url === '/final') { res.writeHead(200); res.end('final'); return; }
    res.writeHead(status, { location }); res.end();
  });
  open.push(s);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  return { port: (s.address() as AddressInfo).port, hits };
}

// A run with the opt-out set lets outside hosts through on purpose, so the refusal cases do not apply.
describe.skipIf(process.env.INSTAR_TEST_ALLOW_NETWORK === '1')('tests reach loopback only through fetch', () => {
  it.each([
    'https://example.com/feedback',
    'http://example.com:8080/x',
    'https://api.telegra.ph/createPage',
    'https://slack.com/api/users.info',
    'http://10.0.0.1/',
    'http://localhost.example.com/',
  ])('rejects %s before sending, naming the host', async (url) => {
    const host = new URL(url).hostname;
    await expect(fetch(url)).rejects.toThrow(`test tried to reach ${host}; stub fetch or use a loopback server`);
  });

  it('rejects a Request object and a URL object for an outside host', async () => {
    await expect(fetch(new Request('https://example.com/a'))).rejects.toThrow('test tried to reach example.com');
    await expect(fetch(new URL('https://example.com/b'))).rejects.toThrow('test tried to reach example.com');
  });

  it('lets a request to a 127.0.0.1 server through', async () => {
    const port = await loopbackServer();
    const res = await fetch(`http://127.0.0.1:${port}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('here');
  });

  it('lets localhost through (not refused by the guard)', async () => {
    const port = await loopbackServer();
    // localhost may resolve to ::1 first where nothing listens; either way the guard did not refuse it.
    const outcome = await fetch(`http://localhost:${port}/`).then((r) => `status ${r.status}`, (e: Error) => e.message);
    expect(outcome).not.toContain('test tried to reach');
  });

  it('a vi.spyOn stub replaces the guard, and restoring it brings the guard back', async () => {
    const stub = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    const res = await fetch('https://example.com/feedback', { method: 'POST' });
    expect(res.status).toBe(204);
    expect(stub).toHaveBeenCalledWith('https://example.com/feedback', { method: 'POST' });
    stub.mockRestore();
    await expect(fetch('https://example.com/feedback')).rejects.toThrow('test tried to reach example.com');
  });

  it('refuses a loopback redirect to an outside host before requesting it', async () => {
    for (const status of [301, 302, 303, 307, 308]) {
      const { port } = await redirectServer('https://hooks.example.com/send', status);
      await expect(fetch(`http://127.0.0.1:${port}/start`, { method: 'POST', body: 'x' }))
        .rejects.toThrow('test tried to reach hooks.example.com');
    }
  });

  it('follows a redirect that stays on loopback', async () => {
    const { port, hits } = await redirectServer('/final', 302);
    const res = await fetch(`http://127.0.0.1:${port}/start`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('final');
    expect(hits).toEqual(['GET /start', 'GET /final']);
  });

  it("leaves a test's own redirect mode alone", async () => {
    const { port } = await redirectServer('https://hooks.example.com/send', 307);
    const res = await fetch(`http://127.0.0.1:${port}/start`, { redirect: 'manual' });
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://hooks.example.com/send');
  });

  it('drops credentials on a redirect to another loopback port, keeping other headers', async () => {
    const seen: Record<string, string | undefined>[] = [];
    const target = http.createServer((req, res) => {
      seen.push({ authorization: req.headers.authorization, cookie: req.headers.cookie, keep: req.headers['x-keep'] as string | undefined });
      res.writeHead(200); res.end('target');
    });
    open.push(target);
    await new Promise<void>((r) => target.listen(0, '127.0.0.1', () => r()));
    const tport = (target.address() as AddressInfo).port;
    const { port } = await redirectServer(`http://127.0.0.1:${tport}/final`, 307);
    const creds = { authorization: 'Bearer test-only', cookie: 'a=b', 'x-keep': 'yes' };
    const res = await fetch(`http://127.0.0.1:${port}/start`, { headers: creds });
    expect(await res.text()).toBe('target');
    expect(seen).toEqual([{ authorization: undefined, cookie: undefined, keep: 'yes' }]);
  });
});

describe.skipIf(process.env.INSTAR_TEST_ALLOW_NETWORK === '1')('what stays on this machine passes the guard', () => {
  it('a data: URL is never refused (it has no host to reach)', async () => {
    expect(await (await fetch('data:,hello')).text()).toBe('hello');
  });

  it("a server bound to one of this machine's own non-loopback addresses is reached", async () => {
    const own = Object.values(os.networkInterfaces()).flat().find((r) => r && r.family === 'IPv4' && !r.internal)?.address;
    if (!own) return; // a machine with no outside interface has nothing to check here
    const s = http.createServer((_req, res) => { res.writeHead(200); res.end('own'); });
    open.push(s);
    await new Promise<void>((r) => s.listen(0, own, () => r()));
    const port = (s.address() as AddressInfo).port;
    expect(await (await fetch(`http://${own}:${port}/`)).text()).toBe('own');
  });

  it('the fixed private test address is refused until installed, then reaches this machine only', async () => {
    const port = await loopbackServer();
    const url = `http://${PRIVATE_TEST_ADDRESS}:${port}/`;
    await expect(fetch(url)).rejects.toThrow(`test tried to reach ${PRIVATE_TEST_ADDRESS}`);
    expect(privateTestAddress()).toBe(PRIVATE_TEST_ADDRESS);
    expect(await (await fetch(url)).text()).toBe('here');
    // Every other private address stays refused.
    await expect(fetch('http://10.0.0.1/')).rejects.toThrow('test tried to reach 10.0.0.1');
  });
});
