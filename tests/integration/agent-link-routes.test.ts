/** POST /agent-links over HTTP (docs/specs/permanent-agent-links.md §2b): flag, strict identity
 * refusals, grammar refusals, and the split-identity warning. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import express from 'express';
import request from 'supertest';
import { mountNeedsRoutes } from '../../src/server/needsRoutes.js';
import { needRef } from '../../src/core/AgentLinks.js';
import { createAgentLinkRoutes } from '../../src/server/agentLinkRoutes.js';
import { computeCanonicalId } from '../../src/identity/types.js';

function key() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  return { pub: Buffer.from(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)), priv: Buffer.from(privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32)) };
}
function write(file: string, k: { pub: Buffer; priv: Buffer }) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ publicKey: k.pub.toString('base64'), privateKey: k.priv.toString('base64') }));
}

describe('POST /agent-links', () => {
  let dir: string;
  let enabled: boolean;
  let split: string[];
  let app: express.Express;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-link-routes-'));
    enabled = true; split = [];
    app = express();
    app.use(express.json());
    app.use(createAgentLinkRoutes({ stateDir: dir, enabled: () => enabled, splitMachines: () => split }));
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/agent-link-routes.test.ts' }); });

  it('off → 404 agent-links-off (read live)', async () => {
    enabled = false;
    const r = await request(app).post('/agent-links').send({ target: 'home' });
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: 'agent-links-off' });
  });
  it('no identity → 409 no-agent-identity; split files → 409 identity-split', async () => {
    expect((await request(app).post('/agent-links').send({ target: 'home' })).body).toEqual({ error: 'no-agent-identity' });
    write(path.join(dir, 'identity.json'), key());
    write(path.join(dir, 'threadline', 'identity.json'), key());
    const r = await request(app).post('/agent-links').send({ target: 'home' });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: 'identity-split' });
  });
  it('builds a doc link with an explicit comment, and refuses bad targets', async () => {
    const k = key();
    write(path.join(dir, 'identity.json'), k);
    const id = computeCanonicalId(k.pub);
    const doc = '12345678-1234-1234-1234-123456789abc';
    const r = await request(app).post('/agent-links').send({ target: 'doc', ref: doc, comment: `p1:${doc}` });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toEqual({ url: `https://instar.sh/a#v=1&i=${id}&t=doc&r=${doc}&c=p1%3A${doc}`, appUrl: `instar://a#v=1&i=${id}&t=doc&r=${doc}&c=p1%3A${doc}` });
    expect((await request(app).post('/agent-links').send({ target: 'doc', ref: '../api' })).status).toBe(400);
    expect((await request(app).post('/agent-links').send({})).status).toBe(400);
  });
  it('builds a strict card navigation reference', async () => {
    const k = key(); write(path.join(dir, 'identity.json'), k);
    const id = computeCanonicalId(k.pub);
    const ref = 'wc_0123456789abcdef';
    const r = await request(app).post('/agent-links').send({ target: 'card', ref });
    expect(r.status).toBe(200);
    expect(r.body.url).toBe(`https://instar.sh/a#v=1&i=${id}&t=card&r=${ref}`);
    expect((await request(app).post('/agent-links').send({ target: 'card', ref: '../api' })).status).toBe(400);
    expect((await request(app).post('/agent-links').send({ target: 'card', ref, comment: 'p:12345678-1234-1234-1234-123456789abc' })).status).toBe(400);
  });
  it('builds stable links from visible request rows without disclosing account names', async () => {
    const k = key();
    write(path.join(dir, 'identity.json'), k);
    const items = ['violet-loom', 'amber-loom'].map((account, i) => ({
      id: 'account:' + account, topicId: 31 + i, status: 'OPEN', priority: 'HIGH',
      category: 'decision', title: 'Choose fabric ' + i, updatedAt: new Date().toISOString(),
    }));
    mountNeedsRoutes(app, {
      bearerOk: () => true, boardFor: () => ({ status: 503, body: {} }),
      agentName: () => 'Weaver', machineId: () => 'loom',
      read: async p => p === '/attention?scope=pool&status=OPEN' ? { status: 200, body: { items } } : { status: 503, body: {} },
    });
    const read = async () => (await request(app).get('/needs').expect(200)).body.items as { id: string; linkRef: string }[];
    const rows = await read();
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map(row => row.linkRef)).size).toBe(2);
    expect(needRef(items[0].id)).toBe('18def44719ce1e335905a0bf247d0d2c');
    const again = await read();
    for (const { id, linkRef } of rows) {
      expect(items.map(i => needRef('attention:' + i.id))).toContain(linkRef);
      expect(again).toContainEqual(expect.objectContaining({ id, linkRef }));
      const result = await request(app).post('/agent-links').send({ target: 'needs', ref: linkRef }).expect(200);
      const fragment = 'v=1&i=' + computeCanonicalId(k.pub) + '&t=needs&r=' + linkRef;
      expect(result.body).toEqual({ url: 'https://instar.sh/a#' + fragment, appUrl: 'instar://a#' + fragment });
      expect(JSON.stringify(result.body)).not.toContain('loom');
    }
  });

  it('rejects noncanonical request references and respects the live links switch', async () => {
    write(path.join(dir, 'identity.json'), key());
    const ref = 'ab'.repeat(16);
    const post = (fields: object) => request(app).post('/agent-links').send({ target: 'needs', ...fields });
    await post({ ref }).expect(200);
    await post({ ref: ref.toUpperCase() }).expect(400);
    await post({ ref: 'account:violet-loom' }).expect(400);
    await post({ ref, comment: 'p:12345678-1234-1234-1234-123456789abc' }).expect(400);
    enabled = false;
    await post({ ref }).expect(404, { error: 'agent-links-off' });
  });

  it('adds the split-identity warning with the machines named', async () => {
    write(path.join(dir, 'identity.json'), key());
    split = ['laptop'];
    const r = await request(app).post('/agent-links').send({ target: 'home' });
    expect(r.status).toBe(200);
    expect(r.body.warning).toBe('split-identity');
    expect(r.body.machines).toEqual(['laptop']);
  });
});
