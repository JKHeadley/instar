// safe-fs-allow: test fixture teardown uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * Integration (fb-6a8328a1): POST /commitments/:id/deliver over the real HTTP
 * route when the merged view holds TWO copies of ONE commitment — a restored
 * own copy whose origin is a peer, plus that peer's own replica. Before the
 * fix the route answered 409 "ambiguous across machines" even with ?origin=,
 * so a finished promise could not be closed at all.
 */
import { JSDOM } from 'jsdom';
import { commitmentRecordNode } from '../../dashboard/glance.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes } from '../../src/server/routes.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { CommitmentMutatePayload } from '../../src/core/CommitmentMutation.js';

const SELF = 'm_studio_new';
const PEER = 'm_laptop';

describe('commitments deliver — same-origin copies collapse to the origin (HTTP route)', () => {
  let dir: string;
  let tracker: CommitmentTracker;
  let forwarded: Array<{ owner: string; payload: CommitmentMutatePayload }>;

  /** Seed the OWN store with a record whose origin is the PEER (a restored copy). */
  function seedRestoredCopy(): string {
    const seed = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir), originMachineId: PEER });
    const c = seed.record({ userRequest: 'get the report delivered', type: 'one-time-action', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    seed.stop();
    return c.id;
  }

  function app(replicaRecords: Array<Record<string, unknown>>, replicaOwner = PEER, ignorePatch = false) {
    tracker = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir), originMachineId: SELF });
    const a = express();
    a.use(express.json());
    a.use(createRoutes({
      config: { authToken: 'test', stateDir: dir, port: 0 },
      stateDir: dir,
      commitmentTracker: tracker,
      meshSelfId: SELF,
      listPoolMachines: () => [{ machineId: SELF, nickname: 'Workshop' }, { machineId: PEER, nickname: 'Loft' }],
      commitmentReplicaStore: {
        allReplicas: () => [{ ownerMachineId: replicaOwner, receivedAt: new Date().toISOString(), records: replicaRecords }],
      },
      forwardCommitmentMutate: async (owner: string, payload: CommitmentMutatePayload) => {
        forwarded.push({ owner, payload });
        if (ignorePatch) return { kind: 'verdict', outcome: { verdict: 'idempotent-noop', status: 'pending' } };
        return { kind: 'verdict', outcome: { verdict: 'applied', status: 'delivered' } };
      },
    } as any));
    return a;
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdso-'));
    forwarded = [];
  });
  afterEach(() => {
    tracker?.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/commitments-deliver-same-origin.test.ts' });
  });

  it('reports an ignored message link and never forwards a mixed update to an older owner', async () => {
    const id = 'CMT-42';
    const remote = app([{ id, originMachineId: PEER, status: 'pending' }], PEER, true);
    const patch = (args: object) => request(remote).patch('/commitments/' + id).send(args);
    const args = { answersMessageId: '7' };
    const result = await patch(args);
    expect([result.status, result.body.error]).toEqual([409, 'owner-did-not-apply-answersMessageId']);
    expect((await patch({ ...args, priority: 'high' })).status).toBe(400);
    expect(forwarded).toMatchObject([{ owner: PEER, payload: { op: 'patch-beacon', args } }]);
  });

  it('?origin=<peer> with a restored own copy + the peer replica → forwards to the origin (200), not 409', async () => {
    const id = seedRestoredCopy();
    const own = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'commitments.json'), 'utf-8')).commitments[0];
    // Without a sentence nothing travels to the other machine either.
    const bare = await request(app([{ ...own }])).post(`/commitments/${id}/deliver?origin=${PEER}`).send({});
    expect([bare.status, bare.body.error, forwarded.length]).toEqual([400, 'proof-needed', 0]);
    const res = await request(app([{ ...own }])).post(`/commitments/${id}/deliver?origin=${PEER}`).send({ evidence: 'The file was sent.' });
    expect(res.status).toBe(200);
    expect(res.body.owner).toBe(PEER);
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0].owner).toBe(PEER);
    expect(forwarded[0].payload.op).toBe('deliver');
    // The stale local copy is NOT mutated — authority is the origin.
    expect(tracker.getAll().find((c) => c.id === id)?.status).toBe('pending');
  });

  it('a message number sent as a number arrives there as text: the other machine takes nothing else', async () => {
    const id = seedRestoredCopy();
    const own = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'commitments.json'), 'utf-8')).commitments[0];
    const res = await request(app([{ ...own }])).post(`/commitments/${id}/deliver?origin=${PEER}`).send({ deliveryMessageId: 12 });
    expect(res.status).toBe(200);
    expect(forwarded[0].payload.args).toEqual({ deliveryMessageId: '12' });
  });

  it('binds the legacy delivery button to the selected computer', async () => {
    seedRestoredCopy();
    const server = app([]);
    tracker.record({ userRequest: 'Review the map', type: 'one-time-action', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    const listing = await request(server).get('/commitments?status=active&includeOrigin=1');
    const doc = new JSDOM().window.document;
    const calls: string[][] = [];
    const button = (originMachineId?: string, viewSource = 'own') => commitmentRecordNode(doc,
      { id: 'same', originMachineId, viewSource },
      { localMachineId: listing.body.localMachineId, machineNames: listing.body.machineNames, onDeliver: (...args: string[]) => calls.push(args) }).querySelector('button')!;
    const peer = button(PEER);
    expect(peer.textContent).toBe('Mark delivered on Loft');
    expect(button().textContent).toBe('Mark delivered on Workshop');
    expect(button('m_unknown').disabled).toBe(true);
    peer.click();
    button().click();
    expect(button(undefined, 'replica').disabled).toBe(true);
    expect(calls).toEqual([['same', PEER], ['same', SELF]]);
  });

  it('refuses an unavailable origin without closing the local namesake', async () => {
    const server = app([]);
    const local = tracker.record({ userRequest: 'Check the drawing', type: 'one-time-action', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    const res = await request(server).post(`/commitments/${local.id}/deliver?origin=${PEER}`).send({ evidence: 'Drawing checked.' });
    expect(res.status).toBe(409);
    expect(tracker.get(local.id)?.status).toBe('pending');
    expect(forwarded).toHaveLength(0);
  });

  function standalone() {
    tracker = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir) });
    return express().use(express.json()).use(createRoutes({
      config: { authToken: 'test', stateDir: dir, port: 0 }, stateDir: dir, commitmentTracker: tracker,
    } as any));
  }

  it('refuses a restored peer row on a computer without a mesh identity', async () => {
    const id = seedRestoredCopy();
    const server = standalone();
    for (const origin of [PEER, 'local']) {
      const res = await request(server).post(`/commitments/${id}/deliver?origin=${origin}`).send({ evidence: 'Sketch checked.' });
      expect(res.status).toBe(409);
      expect(tracker.get(id)?.status).toBe('pending');
    }
  });

  it('requires one nonempty explicit origin and accepts a genuine local legacy row', async () => {
    const server = standalone();
    const row = tracker.record({ userRequest: 'Check the sketch', type: 'one-time-action', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    expect(row.originMachineId).toBeUndefined();
    const deliver = (query: string) => request(server).post(`/commitments/${row.id}/deliver?${query}`).send({ evidence: 'Sketch checked.' });
    for (const query of ['origin=', 'origin=%20', 'origin=local&origin=local']) {
      expect((await deliver(query)).status).toBe(400);
      expect(tracker.get(row.id)?.status).toBe('pending');
    }
    expect((await deliver('origin=local')).status).toBe(200);
    expect(tracker.get(row.id)?.status).toBe('delivered');
  });

  it('a different-origin collision with a bare id still answers 409', async () => {
    const id = seedRestoredCopy();
    const own = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'commitments.json'), 'utf-8')).commitments[0];
    const res = await request(app([{ ...own, originMachineId: 'm_other' }], 'm_other')).post(`/commitments/${id}/deliver`).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('ambiguous');
    expect(forwarded).toHaveLength(0);
  });
});
