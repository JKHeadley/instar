import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { acceptJobCoverage } from '../../src/core/JobCoverage.js';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createPoolRouteGetHandler } from '../../src/core/poolRouteGet.js';
import { redactForDevice } from '../../src/server/mobileSessionTerminalRoutes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { leaseJobHttpFixture } from '../helpers/lease-job-http.js';

describe('lease coverage real HTTP routes', () => {
  let fixture: Awaited<ReturnType<typeof leaseJobHttpFixture>>;
  let ctx: RouteContext;
  afterEach(() => {
    ctx?.jobCoverageStop?.();
    fixture?.coordinator.stop();
    if (fixture) SafeFsExecutor.safeRmSync(fixture.root, { recursive: true, force: true, operation: 'lease-job-coverage-routes-cleanup' });
  });

  it('uses the on-disk catalog when scheduler settings are absent', async () => {
    fixture = await leaseJobHttpFixture();
    fixture.config.scheduler = undefined as never;
    ctx = { config: fixture.config, state: fixture.state, coordinator: fixture.coordinator,
      meshSelfId: fixture.identity.machineId, scheduler: null, telegram: null,
      startTime: new Date(), currentInboundByTopic: new Map(), resolvePeerUrls: () => [],
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(fixture.config.authToken!));
    app.use(createRoutes(ctx));
    const response = await request(app).get('/jobs/coverage-snapshot?nonce=' + 'd'.repeat(64))
      .set('Authorization', `Bearer ${fixture.config.authToken}`);
    expect(response.status).toBe(200);
    expect(response.body.complete).toBe(true);
  });

  it('keeps other routes alive when the coordinator has no identity manager', async () => {
    fixture = await leaseJobHttpFixture();
    ctx = { config: fixture.config, state: fixture.state,
      coordinator: { enabled: false, getSyncStatus: () => ({ holdsLease: false }) },
      meshSelfId: fixture.identity.machineId, scheduler: null, telegram: null,
      startTime: new Date(), currentInboundByTopic: new Map(), resolvePeerUrls: () => [],
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(fixture.config.authToken!));
    app.use(createRoutes(ctx));
    const response = await request(app).get('/jobs/coverage-snapshot?nonce=' + 'd'.repeat(64))
      .set('Authorization', `Bearer ${fixture.config.authToken}`);
    expect(response.status).toBe(503);
    expect(response.body.error).toBe('job-coverage-unavailable');
  });

  it('serves coverage and shuts down when a coordinator adapter has identity but no role-event methods', async () => {
    fixture = await leaseJobHttpFixture();
    ctx = { config: fixture.config, state: fixture.state,
      coordinator: { managers: fixture.coordinator.managers, isAwake: false },
      meshSelfId: fixture.identity.machineId, scheduler: null, telegram: null,
      startTime: new Date(), currentInboundByTopic: new Map(), resolvePeerUrls: () => [],
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(fixture.config.authToken!));
    app.use(createRoutes(ctx));
    const response = await request(app).get('/jobs/coverage-snapshot?nonce=' + 'e'.repeat(64))
      .set('Authorization', `Bearer ${fixture.config.authToken}`);
    expect(response.status).toBe(200);
    expect(() => ctx.jobCoverageStop?.()).not.toThrow();
  });

  it('serves a signed nonce-bound catalog on scheduler-less standby and enforces authentication', async () => {
    fixture = await leaseJobHttpFixture();
    ctx = {
      config: fixture.config, state: fixture.state, coordinator: fixture.coordinator,
      meshSelfId: fixture.identity.machineId, scheduler: null, telegram: null,
      startTime: new Date(), currentInboundByTopic: new Map(), resolvePeerUrls: () => [],
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(fixture.config.authToken!));
    app.use(createRoutes(ctx));
    expect((await request(app).get('/jobs/coverage-snapshot?nonce=' + 'a'.repeat(64))).status).toBe(401);
    expect((await request(app).get('/jobs/coverage-snapshot?nonce=bad')
      .set('Authorization', `Bearer ${fixture.config.authToken}`)).status).toBe(400);
    const response = await request(app).get('/jobs/coverage-snapshot?nonce=' + 'a'.repeat(64))
      .set('Authorization', `Bearer ${fixture.config.authToken}`);
    expect(response.status).toBe(200);
    const key = fixture.identityManager.getSigningPublicKeyPem(fixture.identity.machineId)!;
    expect(acceptJobCoverage(response.body, fixture.identity.machineId, 'a'.repeat(64), key))
      .toMatchObject({ complete: true, machineId: fixture.identity.machineId, jobs: [] });
    expect(acceptJobCoverage(response.body, fixture.identity.machineId, 'b'.repeat(64), key)).toBeNull();
    expect(ctx.jobCoverageStop).toBeTypeOf('function');
  });

  it('the real answer still verifies after the signed read took its secrets out, and holds only the job list fields', async () => {
    fixture = await leaseJobHttpFixture();
    fs.writeFileSync(fixture.config.scheduler!.jobsFile, JSON.stringify([{ slug: 'nightly', name: 'Nightly', description: 'd', schedule: '0 3 * * *',
      priority: 'low', expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'body-of-the-job' } }]));
    ctx = {
      config: fixture.config, state: fixture.state, coordinator: fixture.coordinator,
      meshSelfId: fixture.identity.machineId, scheduler: null, telegram: null,
      startTime: new Date(), currentInboundByTopic: new Map(), resolvePeerUrls: () => [],
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(fixture.config.authToken!));
    app.use(createRoutes(ctx));
    const server = await new Promise<Server>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
      // The answering side as server.ts builds it: its own token, its own secrets removed.
      const answer = await createPoolRouteGetHandler({
        baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, token: fixture.config.authToken!,
        clean: (t) => redactForDevice(t, [fixture.config.authToken, fixture.config.dashboardPin]),
      })('/jobs/coverage-snapshot?nonce=' + 'a'.repeat(64));
      expect(answer).toMatchObject({ ok: true, status: 200 });
      const body = JSON.parse((answer as { body: string }).body);
      const key = fixture.identityManager.getSigningPublicKeyPem(fixture.identity.machineId)!;
      expect(acceptJobCoverage(body, fixture.identity.machineId, 'a'.repeat(64), key))
        .toMatchObject({ complete: true, jobs: [{ slug: 'nightly', schedule: '0 3 * * *', enabled: true }] });
      expect(Object.keys(body).sort()).toEqual(['complete', 'generation', 'jobs', 'machineId', 'nonce', 'signature', 'version']);
      expect(Object.keys(body.jobs[0]).sort()).toEqual(['enabled', 'schedule', 'slug']);
    } finally { await new Promise<void>((resolve) => { server.close(() => resolve()); }); }
  });
});
