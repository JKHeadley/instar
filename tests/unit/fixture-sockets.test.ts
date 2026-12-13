/**
 * The graph fixtures hold keep-alive sockets open (120 s) so a loaded test process does not write onto a socket the
 * server's idle timer is closing. That makes a bare close() unsafe: an active socket keeps serving the same listener.
 * closeFixtureServer must stop a server for real, idle or mid-response, within a bound.
 */
import { describe, it, expect } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { holdFixtureSocketsOpen, closeFixtureServer } from '../helpers/fixtureSockets.js';

function start(handler: http.RequestListener): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve) => {
    const server = holdFixtureSocketsOpen(http.createServer(handler));
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` }));
  });
}

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`not settled within ${ms} ms`)), ms); });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

describe('fixture sockets', () => {
  it('sets long keep-alive and header limits', async () => {
    const { server } = await start((_req, res) => res.end('ok'));
    expect(server.keepAliveTimeout).toBe(120_000);
    expect(server.headersTimeout).toBe(121_000);
    await closeFixtureServer(server);
  });

  it('idle: after a pooled request, close stops the server and the next request is refused', async () => {
    let hits = 0;
    const { server, url } = await start((_req, res) => { hits++; res.end('ok'); });
    expect(await (await fetch(url)).text()).toBe('ok');
    await within(closeFixtureServer(server), 5_000);
    expect(server.listening).toBe(false);
    await expect(fetch(url)).rejects.toThrow();
    expect(hits).toBe(1);
  });

  it('active: closing during a held response still settles, and no later request reaches the handler', async () => {
    let hits = 0;
    let release: () => void = () => {};
    let arrived: () => void = () => {};
    const inHandler = new Promise<void>((resolve) => { arrived = resolve; });
    const { server, url } = await start((_req, res) => {
      hits++;
      if (hits === 1) { release = () => res.end('late'); arrived(); }
      else res.end('again');
    });
    try {
      const held = fetch(url).then((r) => r.text()).catch(() => 'dropped');
      // Close only once the first request is inside the handler: a fixed sleep under load closed before it arrived.
      await within(inHandler, 10_000);
      const closing = closeFixtureServer(server);
      release();
      await within(closing, 5_000);
      await held;
      await expect(fetch(url)).rejects.toThrow();
      expect(hits).toBe(1);
    } finally {
      await closeFixtureServer(server);
    }
  });

  it('a server already stopped closes without error', async () => {
    const { server } = await start((_req, res) => res.end('ok'));
    await closeFixtureServer(server);
    await within(closeFixtureServer(server), 1_000);
  });
});
