/**
 * The nightly backup copy over the real line: signed envelopes through MeshRpcClient, `POST /mesh/rpc` with the
 * production dispatcher and its rules, and the routes a session uses (`GET /backups`, opening a copy, restoring it).
 * Made-up machines and texts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { BackupSecondCopy, runSecondCopyJob, setActiveBackupSecondCopy, type BackupCopyCommand } from '../../src/core/BackupSecondCopy.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'second-copy-routes-'));
const signing = Object.fromEntries(['m_old', 'm_near', 'm_strange'].map((id) => [id, generateSigningKeyPair()]));
const sealing = Object.fromEntries(['m_old', 'm_near'].map((id) => [id, crypto.generateKeyPairSync('x25519')]));
const urls: Record<string, string> = {};
const servers: Array<{ close: () => void }> = [];
const copies: Record<string, BackupSecondCopy> = {};
let nonce = 0;
let app: express.Express;

const client = (id: string) => new MeshRpcClient({ selfMachineId: id, sign: (c) => sign(c, signing[id].privateKey), nonce: () => `n${++nonce}`, now: () => Date.now() });
const dir = (id: string): string => path.join(base, id);

async function machine(id: string, other: string): Promise<express.Express> {
  fs.mkdirSync(dir(id), { recursive: true });
  const line = client(id);
  copies[id] = new BackupSecondCopy({
    stateDir: dir(id),
    repositories: () => ({ machineId: id, roots: [], agentHomes: [], repos: [
      { machineId: id, class: 'owned', state: 'ok', path: dir(id), displayPath: 'broken', remotes: [] },
    ] }),
    peers: () => [{ machineId: other, key: sealing[other].publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }],
    send: (machineId, command, timeoutMs) => line.send({ machineId, url: urls[machineId] }, command, 0, { timeoutMs }),
    ownKey: () => sealing[id].privateKey,
    secretNames: () => ['madeUp.word'],
    busy: () => false,
    freeBytes: async () => 1e12,
    now: () => new Date(2027, 0, 4, 2),
    runJob: async (job) => runSecondCopyJob(job),
  });
  const seen = new Set<string>();
  const dispatcher = new MeshRpcDispatcher({
    verify: {
      selfMachineId: id,
      verify: (c, s, sender) => !!signing[sender] && verify(c, s, signing[sender].publicKey),
      isRegisteredPeer: (s) => s === 'm_old' || s === 'm_near',
      seenNonce: (s, n) => seen.has(`${s}:${n}`),
      now: () => Date.now(),
    },
    rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers: { 'backup-copy': async (cmd, sender) => copies[id].handle(cmd as BackupCopyCommand, sender) },
  });
  const web = express();
  web.use(express.json());
  web.use(createRoutes({
    config: { projectName: 'made-up', projectDir: dir(id), stateDir: dir(id), port: 0, authToken: 'tok-1' },
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null },
    meshRpcDispatcher: dispatcher,
    startTime: new Date(),
  } as unknown as RouteContext));
  const server = web.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  servers.push(server);
  urls[id] = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return web;
}

beforeAll(async () => {
  await machine('m_old', 'm_near');
  app = await machine('m_near', 'm_old');
  fs.writeFileSync(path.join(dir('m_old'), 'AGENT.md'), '# Made up\n');
  fs.writeFileSync(path.join(dir('m_old'), 'MEMORY.md'), crypto.randomBytes(900_000).toString('hex'));
  setActiveBackupSecondCopy(copies.m_near);
});
afterAll(() => {
  setActiveBackupSecondCopy(null);
  for (const s of servers) s.close();
  SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'tests/integration/backup-second-copy-routes.test.ts:cleanup' });
});

describe('the nightly backup copy over the machine line and the routes', () => {
  it('arrives, is listed, is opened and restored on the other machine', async () => {
    await copies.m_old.tick();
    await vi.waitFor(() => expect(copies.m_near.held()).toHaveLength(1), 15_000);
    await copies.m_old.tick();
    const { id } = copies.m_old.status().last!;

    setActiveBackupSecondCopy(copies.m_old);
    const sender = await request(app).get('/backups');
    setActiveBackupSecondCopy(copies.m_near);
    expect(sender.body.secondCopy.unpushed).toEqual({ repositories: 1, copied: 0, leftOut: 1, reasons: { 'not readable': 1 } });
    const listed = await request(app).get('/backups');
    expect(listed.status).toBe(200);
    expect(listed.body.secondCopy.held).toEqual([{ from: 'm_old', id, bytes: expect.any(Number) }]);

    expect(listed.body.documents).toEqual({ at: null, failed: null, restoring: false, restored: null });

    const opened = await request(app).post(`/backups/copies/m_old/${id}/open`);
    expect(opened.body).toEqual({ id, notInCopy: ['config.json', 'madeUp.word'] });
    expect((await request(app).post(`/backups/${id}/restore`)).body).toMatchObject({ restored: id, restartNeeded: true });
    expect(fs.readFileSync(path.join(dir('m_near'), 'MEMORY.md')).equals(fs.readFileSync(path.join(dir('m_old'), 'MEMORY.md')))).toBe(true);
  });

  it('answers nobody outside the agent, and says plainly when a copy is not there', async () => {
    const asked = await client('m_strange').send({ machineId: 'm_old', url: urls.m_old }, { type: 'backup-copy', op: 'piece', id: '2027-01-04T020000Z', offset: 0 }, 0);
    expect(asked).toMatchObject({ ok: false, status: 401 });
    expect((await request(app).post('/backups/copies/m_old/2020-01-01T000000Z/open')).status).toBe(404);
  });
});
