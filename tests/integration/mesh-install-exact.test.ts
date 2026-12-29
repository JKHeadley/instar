import { expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import * as mesh from '../../src/core/MeshRpc.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

it('orders only the running release over the signed route and preserves peer refusals without self heal', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exact-order-'));
  const version = '1.10.0', token = 'invented-local-token';
  const keys = generateSigningKeyPair();
  let held = true, leader = 'lead', old = false, nonce = 0;
  const calls = vi.fn(async () => ({ ok: false as const, reason: 'applier-busy' as const }));
  const seen = new Set<string>();
  function server(id: string, options: object) {
    const app = express();
    app.use(express.json());
    app.use(authMiddleware(token));
    app.use(createRoutes({
      config: { projectName: 'exact-order', stateDir: dir, projectDir: dir, port: 0, authToken: token,
        sessions: {}, scheduler: {}, monitoring: { localVerify: { selfHeal: { enabled: false } } } },
      sessionManager: { listRunningSessions: () => [] }, state: { getSession: () => null, getJobState: () => null },
      startTime: new Date(), meshSelfId: id, ...options,
    } as unknown as RouteContext));
    return app;
  }
  ProcessIntegrity.initialize(version, null);
  try {
    const client = new MeshRpcClient({
      selfMachineId: 'lead', sign: c => sign(c, keys.privateKey), nonce: () => 'nonce-' + ++nonce,
      fetchFn: async (_, init) => {
        const receiver = new mesh.MeshRpcDispatcher({
          verify: { selfMachineId: 'peer', verify: (c, s) => verify(c, s, keys.publicKey),
            isRegisteredPeer: id => id === 'lead', seenNonce: (_, n) => seen.has(n), now: Date.now },
          recordNonce: (_, n) => seen.add(n),
          rbac: { routerHolder: () => leader, ownerOf: () => null, placementTargetOf: () => null },
          handlers: old ? {} : { 'install-exact': mesh.createExactInstallHandler({
            holder: () => leader, advertised: () => version, installed: () => '1.9.9',
            blocked: () => null, apply: calls, audit: vi.fn(),
          }) },
        });
        const r = await request(server('peer', { meshRpcDispatcher: receiver })).post('/mesh/rpc').send(JSON.parse(init.body));
        return { status: r.status, json: async () => r.body };
      },
    });
    const app = server('lead', { coordinator: { enabled: true, holdsLease: () => held, getSyncStatus: () => ({ leaseHolder: 'lead' }) },
      meshSignedRead: (machineId: string, cmd: mesh.MeshCommand, timeoutMs: number) =>
        client.send({ machineId, url: 'http://peer.invalid' }, cmd, 0, { timeoutMs }) });
    const send = (v: string) => request(app).post('/updates/apply/peer').set('Authorization', 'Bearer ' + token)
      .set('X-Instar-Request', '1').send({ machineId: 'peer', version: v });
    expect((await send('1.9.0')).status).toBe(409);
    held = false;
    expect((await send(version)).status).toBe(403);
    held = true;
    expect((await send(version).set('X-Forwarded-For', '192.0.2.1')).status).toBe(403);
    expect(nonce).toBe(0);
    leader = 'other';
    expect((await send(version)).body.reason).toBe('not-router');
    leader = 'lead';
    old = true;
    expect((await send(version)).body.reason).toBe('unknown-command');
    old = false;
    expect((await send(version)).body.reason).toBe('applier-busy');
    expect(calls).toHaveBeenCalledTimes(1);
  } finally {
    ProcessIntegrity.reset();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/mesh-install-exact' });
  }
});
