/**
 * Packed JSON answers over a real HTTP connection: who gets them, what stays as it is, and that a
 * caller which unpacks reads the same bytes. In the started server: route-start-record-alive.test.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import express from 'express';
import { sign, verify } from '../../src/core/MachineIdentity.js';
import { duplicateResponseGuard, requestTimeout } from '../../src/server/middleware.js';
import { packedJsonAnswers } from '../../src/server/packedJsonAnswers.js';

const BIG = { rows: Array.from({ length: 200 }, (_, i) => ({ id: i, name: `Garden n\u00famero ${i}`, open: i % 2 === 0 })) };
const PLAIN = Buffer.from(JSON.stringify(BIG));
let server: http.Server | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  server?.closeAllConnections();
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  server = undefined;
});

async function serve(routes: (app: express.Express) => void, timeoutMs = 30_000): Promise<number> {
  const app = express();
  app.use(packedJsonAnswers, duplicateResponseGuard, requestTimeout(timeoutMs));
  routes(app);
  server = http.createServer(app);
  await new Promise<void>((up) => server!.listen(0, '127.0.0.1', up));
  return (server.address() as AddressInfo).port;
}

/** The bytes as they travel: node:http neither asks for packing nor unpacks by itself. */
function ask(port: number, path: string, accept?: string, method = 'GET', more: Record<string, string> = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; bytes: Buffer }> {
  return new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path, method, headers: { ...(accept === undefined ? {} : { 'Accept-Encoding': accept }), ...more } }, (res) => {
      const parts: Buffer[] = [];
      res.on('data', (part: Buffer) => parts.push(part));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, bytes: Buffer.concat(parts) }));
    }).on('error', reject).end();
  });
}

describe('packed JSON answers', () => {
  it('packs for a caller that accepts gzip, and gives everybody else the plain bytes', async () => {
    const port = await serve((app) => app.get('/big', (_req, res) => { res.set('Vary', 'Origin').status(201).json(BIG); }));
    const packed = await ask(port, '/big', 'gzip, deflate');
    expect(packed).toMatchObject({ status: 201, headers: { 'content-encoding': 'gzip', 'content-length': String(packed.bytes.length), vary: 'Origin, Accept-Encoding' } });
    expect(packed.bytes.length).toBeLessThan(PLAIN.length / 3);
    expect(zlib.gunzipSync(packed.bytes).equals(PLAIN)).toBe(true);
    for (const accept of [undefined, 'identity', 'gzip;q=0', 'br']) {
      const plain = await ask(port, '/big', accept);
      expect(plain.headers['content-encoding'], String(accept)).toBeUndefined();
      expect(plain.headers).toMatchObject({ 'content-length': String(PLAIN.length), vary: 'Origin, Accept-Encoding', etag: packed.headers.etag });
      expect(plain.bytes.equals(PLAIN)).toBe(true);
    }
  });

  it('answers 304 to a caller that already holds the packed answer', async () => {
    const port = await serve((app) => app.get('/big', (_req, res) => { res.json(BIG); }));
    const first = await ask(port, '/big', 'gzip');
    expect(await ask(port, '/big', 'gzip', 'GET', { 'If-None-Match': first.headers.etag! })).toMatchObject({ status: 304, bytes: Buffer.alloc(0) });
  });

  it('leaves streams, downloads, other kinds, small answers, errors and exact bytes alone', async () => {
    const text = PLAIN.toString();
    const port = await serve((app) => {
      app.get('/small', (_req, res) => { res.json({ ok: true }); });
      app.get('/events', (_req, res) => { res.type('text/event-stream'); res.write('data: one\n\n'); res.end('data: ' + 'x'.repeat(3000) + '\n\n'); });
      app.get('/slowly', (_req, res) => { res.type('json'); res.write(' '); res.end(text); });
      app.get('/file', (_req, res) => { res.attachment('garden.json').send(PLAIN); });
      app.get('/picture', (_req, res) => { res.type('png').send(PLAIN); });
      app.get('/packed-before', (_req, res) => { res.type('json').set('Content-Encoding', 'br').send(zlib.brotliCompressSync(PLAIN)); });
      app.get('/error', (_req, res) => { res.status(400).json(BIG); });
      app.get('/exact', (_req, res) => { res.set('ETag', '"exact"').json(BIG); });
      app.get('/head-first', (_req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text); });
    });
    for (const path of ['/small', '/events', '/slowly', '/file', '/picture', '/error', '/exact', '/head-first']) {
      expect((await ask(port, path, 'gzip')).headers['content-encoding'], path).toBeUndefined();
    }
    expect((await ask(port, '/slowly', 'gzip')).bytes.toString()).toBe(' ' + text);
    expect((await ask(port, '/packed-before', 'gzip')).headers['content-encoding']).toBe('br');
    expect((await ask(port, '/exact', 'gzip', 'HEAD')).bytes).toHaveLength(0);
  });

  it('a signed answer checks out on the other side, with the same bytes', async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
    const port = await serve((app) => app.get('/signed', (_req, res) => { res.json({ data: BIG, signature: sign(JSON.stringify(BIG), privateKey) }); }));
    const answer = await fetch(`http://127.0.0.1:${port}/signed`);
    expect(answer.headers.get('content-encoding')).toBe('gzip');
    const text = await answer.text();
    expect(text).toBe((await ask(port, '/signed')).bytes.toString());
    const { data, signature } = JSON.parse(text) as { data: unknown; signature: string };
    expect(verify(JSON.stringify(data), signature, publicKey)).toBe(true);
  });

  it.each([
    ['reports a failure', () => { vi.spyOn(zlib, 'gzip').mockImplementation(((_b: unknown, _o: unknown, done: (e: Error) => void) => { setImmediate(done, new Error('made-up')); }) as never); }],
    ['never ends', () => { vi.spyOn(zlib, 'gzip').mockImplementation((() => {}) as never); }],
    ['throws', () => { vi.spyOn(zlib, 'gzip').mockImplementation((() => { throw new Error('made-up'); }) as never); }],
  ])('sends the plain answer when packing %s', async (_how, broken) => {
    broken();
    const port = await serve((app) => app.get('/big', (_req, res) => { res.json(BIG); }));
    const answer = await ask(port, '/big', 'gzip');
    expect(answer).toMatchObject({ status: 200, headers: { 'content-length': String(PLAIN.length) } });
    expect(answer.headers['content-encoding']).toBeUndefined();
    expect(answer.bytes.equals(PLAIN)).toBe(true);
  });

  it('counts as answered while it is packed: a timeout or a late handler changes nothing', async () => {
    const real = zlib.gzip.bind(zlib) as (...args: unknown[]) => void;
    let release = () => {};
    const held = new Promise<void>((go) => { release = go; });
    vi.spyOn(zlib, 'gzip').mockImplementation(((...args: unknown[]) => { void held.then(() => real(...args)); }) as never);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let finished = 0;
    const port = await serve((app) => app.get('/big', (_req, res) => {
      res.on('finish', () => { finished += 1; });
      res.json(BIG);
      setTimeout(() => { // after the request's own deadline
        expect(res.headersSent).toBe(true);
        res.status(500).set('X-Late', 'yes').json({ late: true });
        res.end('late');
        release();
      }, 120); // fixed-wait-ok: only longer than the 40 ms deadline below, no upper limit is tested
    }), 40);
    const answer = await ask(port, '/big', 'gzip');
    expect(answer.status).toBe(200);
    expect(answer.headers['x-late']).toBeUndefined();
    expect(zlib.gunzipSync(answer.bytes).equals(PLAIN)).toBe(true);
    await vi.waitFor(() => expect(finished).toBe(1), { timeout: 10_000 });
  });

  it.each<[string, (res: express.Response) => void]>([
    ['writeHead', (res) => { expect(() => res.writeHead(500)).toThrow(/after they are sent/); }],
    ['write', (res) => { res.write('late'); }],
    ['flushHeaders', (res) => { res.flushHeaders(); }],
  ])('a late %s while an answer is packed neither harms the server nor the answer', async (_name, late) => {
    const port = await serve((app) => {
      app.use((_req, res, next) => { // as the guard for unread bodies does: its own writeHead must still run
        const writeHead = res.writeHead as (...args: unknown[]) => express.Response;
        res.writeHead = ((...args: unknown[]) => { res.setHeader('X-Guard', 'ran'); return writeHead.apply(res, args); }) as typeof res.writeHead;
        next();
      });
      app.get('/big', (_req, res) => { res.json(BIG); late(res); });
    });
    for (let round = 0; round < 2; round++) {
      const answer = await ask(port, '/big', 'gzip');
      expect(answer).toMatchObject({ status: 200, headers: { 'content-encoding': 'gzip', 'x-guard': 'ran' } });
      expect(zlib.gunzipSync(answer.bytes).equals(PLAIN)).toBe(true);
    }
  });

  it('a caller that hangs up while its answer is packed leaves nothing open', async () => {
    const real = zlib.gzip.bind(zlib) as (...args: unknown[]) => void;
    let packed = 0;
    let closed = 0;
    vi.spyOn(zlib, 'gzip').mockImplementation(((body: unknown, options: unknown, done: (...a: unknown[]) => void) => {
      const wait = () => (closed ? real(body, options, (...a: unknown[]) => { done(...a); packed += 1; }) : setImmediate(wait));
      wait();
    }) as never);
    const port = await serve((app) => app.get('/big', (_req, res) => { res.on('close', () => { closed += 1; }); res.json(BIG); setImmediate(() => caller.destroy()); }));
    const caller = http.get({ host: '127.0.0.1', port, path: '/big', headers: { 'Accept-Encoding': 'gzip' } });
    caller.on('error', () => {});
    await vi.waitFor(() => expect(packed).toBe(1), { timeout: 10_000 });
    const open = await new Promise<number>((done, fail) => server!.getConnections((error, count) => (error ? fail(error) : done(count))));
    expect(open).toBe(0);
  });
});
