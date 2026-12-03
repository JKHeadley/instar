import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { sign } from '../../src/core/MachineIdentity.js';
import { randomUUID } from 'node:crypto';
import { bindFixtureOperator, tokenCheckFixture, machineKeys, TOPIC_KEY, TOKEN_SCOPE } from '../helpers/profileTokenCheck.js';
import { remoteProfileTokenOperatorBound } from '../../src/core/topicProfileTokenCheck.js';
let root: string;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-check-http-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'profile-check-http' }); });

describe('signed profile token check HTTP', () => {
  it('runs sender authentication, dispatcher RBAC and signed answer verification end to end', async () => {
    const f = tokenCheckFixture(root); bindFixtureOperator(f.source);
    const app = express(); app.use(express.json());
    app.post('/mesh/rpc', async (req, res) => { const r = await f.dispatcher.dispatch(req.body); res.status(r.ok ? 200 : r.status).json(r); });
    // Real MeshRpcClient envelope carried through real HTTP middleware; fixture fetch never alters it.
    const goodClient = f.client('http://unused', async (_url, init) => {
      const r = await request(app).post('/mesh/rpc').send(JSON.parse(init.body));
      return { status: r.status, json: async () => r.body };
    });
    f.setRead((machine, cmd, timeout) => goodClient.send({ machineId: machine, url: 'http://fixture' }, cmd, 0, { timeoutMs: timeout }));
    expect(await f.check()).toBe(true);
    const attacker = machineKeys();
    const bad = new MeshRpcClient({ selfMachineId: 'B', sign: c => sign(c, attacker.privateKey), nonce: randomUUID,
      fetchFn: async (_url, init) => { const r = await request(app).post('/mesh/rpc').send(JSON.parse(init.body)); return { status: r.status, json: async () => r.body }; } });
    const r = await bad.send({ machineId: 'A', url: 'http://fixture' }, { type: 'topic-profile-token-check', topicKey: TOPIC_KEY, scope: TOKEN_SCOPE, challenge: 'a'.repeat(64) }, 0);
    expect(r).toMatchObject({ ok: false, reason: 'signature-invalid' });
    expect(await remoteProfileTokenOperatorBound({ ...f.deps, read: () => Promise.resolve(r) }, TOPIC_KEY)).toBe(false);
  });
});
