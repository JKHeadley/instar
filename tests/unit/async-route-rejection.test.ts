/**
 * A rejected async route must answer 500, never crash the server.
 *
 * Reproduces the 2026-11-29 09:11 PT Studio crash: POST /sessions/spawn arrived
 * with no parsed body, the async handler threw while destructuring req.body, and
 * the unhandled rejection reached the process-level crash policy.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import express, { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { errorHandler } from '../../src/server/middleware.js';
import {
  installAsyncRouteErrorForwarding,
  handleRequestForwardingRejections,
  asRouteError,
} from '../../src/server/asyncRouteErrors.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';

describe('async route rejections answer 500 instead of crashing', () => {
  let tmpDir: string;
  let unhandled: unknown[];
  const onUnhandled = (reason: unknown) => { unhandled.push(reason); };

  beforeAll(() => {
    expect(installAsyncRouteErrorForwarding()).toBe(true);
    // Idempotent: a second install keeps the same patched function.
    expect(installAsyncRouteErrorForwarding()).toBe(true);
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'async-route-rejection-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    unhandled = [];
    process.on('unhandledRejection', onUnhandled);
  });

  afterEach(() => {
    process.off('unhandledRejection', onUnhandled);
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/async-route-rejection.test.ts' });
  });

  function spawnApp(withJson: boolean): express.Express {
    const a = express();
    if (withJson) a.use(express.json());
    const ctx: any = {
      config: { authToken: 'test', stateDir: tmpDir, port: 0 },
      sessionManager: createMockSessionManager(),
      startTime: new Date(),
    };
    a.use(createRoutes(ctx));
    a.use(errorHandler);
    return a;
  }

  const settle = () => new Promise((r) => setTimeout(r, 20));

  it('POST /sessions/spawn with no parsed body answers 400 and the server keeps serving', async () => {
    const app = spawnApp(false); // no JSON parser: req.body stays undefined, as on the Studio
    const bad = await request(app).post('/sessions/spawn').set('Authorization', 'Bearer test');
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/JSON object body/);

    const good = await request(spawnApp(true))
      .post('/sessions/spawn')
      .set('Authorization', 'Bearer test')
      .send({ name: 'after-bad-request', prompt: 'go' });
    expect(good.status).toBe(201);
    await settle();
    expect(unhandled).toEqual([]);
  });

  it('a JSON array body is refused with 400', async () => {
    const res = await request(spawnApp(true))
      .post('/sessions/spawn')
      .set('Authorization', 'Bearer test')
      .send([{ name: 'x', prompt: 'y' }]);
    expect(res.status).toBe(400);
  });

  it('any async handler that throws answers 500 through errorHandler, with no unhandled rejection', async () => {
    const a = express();
    const r = Router();
    r.post('/boom', async (req) => {
      const { name } = (req as any).body; // throws: body is undefined
      return name;
    });
    r.get('/ok', (_req, res) => { res.json({ ok: true }); });
    a.use(r);
    a.use(errorHandler);

    const res = await request(a).post('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
    expect(JSON.stringify(res.body)).not.toMatch(/destructure/); // no internal detail leaks
    const ok = await request(a).get('/ok');
    expect(ok.status).toBe(200);
    await settle();
    expect(unhandled).toEqual([]);
  });

  it('a rejection with no reason still reaches the error handler', async () => {
    const a = express();
    a.get('/empty', () => Promise.reject(undefined));
    a.use(errorHandler);
    const res = await request(a).get('/empty');
    expect(res.status).toBe(500);
    await settle();
    expect(unhandled).toEqual([]);
  });

  it('a handler that already answered and then rejects keeps its answer', async () => {
    const a = express();
    a.get('/late', async (_req, res) => {
      res.json({ sent: true });
      throw new Error('after the response');
    });
    a.use(errorHandler);
    const res = await request(a).get('/late');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent: true });
    await settle();
    expect(unhandled).toEqual([]);
  });

  it('a handler that calls next() and then rejects still gets a single answer, with no unhandled rejection', async () => {
    const a = express();
    a.get('/next-then-reject', async (_req, _res, next) => {
      next();
      throw new Error('after next');
    });
    a.get('/next-then-reject', (_req, res) => { res.json({ second: true }); });
    a.use(errorHandler);
    const res = await request(a).get('/next-then-reject');
    expect([200, 500]).toContain(res.status);
    await settle();
    expect(unhandled).toEqual([]);
  });

  it('a router created before the install is covered too (shared prototype)', async () => {
    // The Router below is built in this test after install, but Layer is one shared
    // prototype, so a router built earlier in the process behaves the same. Prove it
    // by checking the prototype method itself.
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url);
    const Layer = req('express/lib/router/layer.js');
    expect(Layer.prototype.handle_request).toBe(handleRequestForwardingRejections);
  });

  it('AgentServer installs the forwarding before it creates its Express app', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/server/AgentServer.ts'), 'utf8');
    const install = src.indexOf('installAsyncRouteErrorForwarding();');
    const create = src.indexOf('this.app = express();');
    expect(install).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(install);
  });
});

describe('handleRequestForwardingRejections keeps Express 4 layer behavior', () => {
  it('skips error-handling middleware on the normal path', () => {
    const calls: unknown[] = [];
    const layer = { handle: Object.assign((_e: unknown, _a: unknown, _b: unknown, _c: unknown) => { calls.push('ran'); }, {}) } as any;
    handleRequestForwardingRejections.call(layer, {}, {}, (err?: unknown) => calls.push(['next', err]));
    expect(calls).toEqual([['next', undefined]]);
  });

  it('passes a synchronous throw to next', () => {
    const err = new Error('sync');
    const seen: unknown[] = [];
    const layer = { handle: () => { throw err; } } as any;
    handleRequestForwardingRejections.call(layer, {}, {}, (e?: unknown) => seen.push(e));
    expect(seen).toEqual([err]);
  });

  it('does not call next for a handler that resolves', async () => {
    const seen: unknown[] = [];
    const layer = { handle: async () => 'done' } as any;
    handleRequestForwardingRejections.call(layer, {}, {}, (e?: unknown) => seen.push(e));
    await new Promise((r) => setTimeout(r, 5));
    expect(seen).toEqual([]);
  });

  it('turns an empty rejection reason into an Error', () => {
    expect(asRouteError(undefined)).toBeInstanceOf(Error);
    expect(asRouteError(null)).toBeInstanceOf(Error);
    const e = new Error('x');
    expect(asRouteError(e)).toBe(e);
  });
});
