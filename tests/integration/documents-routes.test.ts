/**
 * Instar Documents routes over HTTP (spec §3.3, §3.7, §3.9): the dark gate, create and read, the
 * comment list, session context, probing, and confined-session scope.
 */
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService } from '../../src/documents/service.js';
import { createDocumentRoutes, renderSessionContext, type DocumentRouteDeps } from '../../src/server/documentRoutes.js';
import type { TeamView } from '../../src/documents/access.js';
import { placeMatches } from '../../src/server/memorySessionGuard.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/documents-routes.test.ts' }); });

const OWN = 'telegram:7';
const SHARED = 'telegram:500';

function app(config: unknown, session?: { placeKey: string; kind: string }, ownerOnlyRefs: string[] = [OWN], teamOver: Partial<TeamView> = {}) {
  const kp = generateSigningKeyPair();
  const signer: MachineSigner = { machineId: () => 'A', signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: 'A', signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docroutes-')); tmp.push(dir);
  const store = new DocumentStore(dir, { signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }), standing: () => 'ok' });
  const team: TeamView = { personMay: () => false, ownerOnly: (ref) => ownerOnlyRefs.includes(ref), sessionInPlace: (k, ref) => placeMatches(ref, k), teamRefusal: () => null, sendReachesOwner: () => false, ...teamOver };
  const service = new DocumentService(store, team);
  const deps: DocumentRouteDeps = {
    config: () => config, service: () => service, store: () => store, teamVector: () => ({}),
    grantsOf: () => [], ownsConversation: () => false, ownerConversation: () => OWN, deviceApprovedVia: () => null,
  };
  const a = express();
  a.use(express.json({ limit: '2mb' }));
  if (session) a.use((_req, res, next) => { res.locals.memorySession = { sessionId: 's', placeKey: session.placeKey, audience: { kind: session.kind } }; next(); });
  a.use(createDocumentRoutes(deps));
  return { a, service, store, deps };
}

describe('documents routes', () => {
  it('answer 503 documents-off on a fleet config, and serve on a development agent', async () => {
    const off = app({});
    expect((await request(off.a).post('/docs').send({ title: 't', markdown: 'm' })).status).toBe(503);
    const on = app({ developmentAgent: true });
    const created = await request(on.a).post('/docs').send({ title: 'Plan', markdown: '# Plan\n\nText.\n' });
    expect(created.status).toBe(201);
    const read = await request(on.a).get(`/docs/${created.body.id}/data`);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ title: 'Plan', markdown: '# Plan\n\nText.\n', version: { label: 1 } });
  });

  it('refuses an unknown or malformed id with the same 404', async () => {
    const on = app({ developmentAgent: true });
    expect((await request(on.a).get('/docs/11111111-1111-4111-8111-111111111111/comments')).status).toBe(404);
    expect((await request(on.a).get('/docs/not-an-id/data')).status).toBe(404);
  });

  it('owner-reach cannot put a document into a shared conversation', async () => {
    const on = app({ developmentAgent: true });
    const r = await request(on.a).post('/docs').send({ title: 'x', markdown: 'y', primary: SHARED });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('primary-wider-than-caller');
  });

  it('refuses a conversation whose audience cannot be confirmed, and leaves no document (CMT-2752)', async () => {
    const DARK = 'telegram:600';
    const audience = (ref: string) => (ref === DARK ? 'unknown' as const : ref === OWN ? 'owner-only' as const : 'shared' as const);
    const on = app({ developmentAgent: true }, undefined, [OWN], { ownerOnly: (ref) => audience(ref) === 'owner-only', audience });
    const r = await request(on.a).post('/docs').send({ title: 'x', markdown: 'y', primary: DARK });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('audience-unknown');
    expect(r.body.detail).toMatch(/cannot confirm who can read/);
    expect((await request(on.a).get(`/docs?conversation=${DARK}`)).body.documents ?? []).toHaveLength(0);
    // The owner's own conversation, proven owner-only, still takes the document.
    expect((await request(on.a).post('/docs').send({ title: 'ok', markdown: '# ok\n' })).status).toBe(201);
  });

  it('a confined session works only in its own place, and owner-reach sees metadata only', async () => {
    const confined = app({ developmentAgent: true }, { placeKey: 'telegram:topic:500', kind: 'place' });
    const created = await request(confined.a).post('/docs').send({ title: 'Team plan', markdown: '# Team\n', primary: SHARED });
    expect(created.status).toBe(201);
    expect((await request(confined.a).post('/docs').send({ title: 'Elsewhere', markdown: '# x\n', primary: 'telegram:9' })).status).toBe(409);
    const list = await request(confined.a).get(`/docs?conversation=${SHARED}`);
    expect(list.body.documents).toHaveLength(1);
    // The owner-reach bearer path over the same store.
    const deps = (confined as unknown as { service: DocumentService }).service;
    expect(deps.metadata(created.body.id, { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'x' }, access: {}, reader: { kind: 'owner' } }).title).toBeNull();
  });

  it('a system session (scheduler, lifeline, agent-to-agent) is owner reach: its documents land in the owner conversation, never a shared one (§3.9b)', async () => {
    const sys = app({ developmentAgent: true }, { placeKey: '', kind: 'system' });
    const made = await request(sys.a).post('/docs').send({ title: 'Job report', markdown: '# r\n' });
    expect(made.status).toBe(201);
    expect(sys.service.facts(made.body.id)?.primary).toBe(OWN);
    expect((await request(sys.a).post('/docs').send({ title: 'x', markdown: 'y', primary: SHARED })).status).toBe(409);
  });

  it('an owner-reach session in its own owner-only conversation keeps its documents there, so a decision is answered where it was asked', async () => {
    // The Chief of Staff topic is the owner's own: a document it makes (and the decision it asks) lives there, not in the owner default.
    const asker = app({ developmentAgent: true }, { placeKey: 'telegram:topic:42', kind: 'owner' }, [OWN, 'telegram:42']);
    const made = await request(asker.a).post('/docs').send({ title: 'Decision', markdown: '# d\n', decision: { question: 'Ship it?' } });
    expect(made.status).toBe(201);
    expect(asker.service.facts(made.body.id)?.primary).toBe('telegram:42');
    // An explicit primary still wins.
    const named = await request(asker.a).post('/docs').send({ title: 'Named', markdown: '# n\n', primary: OWN });
    expect(asker.service.facts(named.body.id)?.primary).toBe(OWN);
  });

  it('an owner-reach session in a conversation whose audience cannot be confirmed keeps the owner default (CMT-2752)', async () => {
    // ownerOnly alone would say yes; the explicit audience says unknown, and unknown is never owner-only.
    const audience = (ref: string) => (ref === 'telegram:42' ? 'unknown' as const : ref === OWN ? 'owner-only' as const : 'shared' as const);
    const dark = app({ developmentAgent: true }, { placeKey: 'telegram:topic:42', kind: 'owner' }, [OWN, 'telegram:42'], { audience });
    const made = await request(dark.a).post('/docs').send({ title: 'Decision', markdown: '# d\n', decision: { question: 'Ship it?' } });
    expect(made.status).toBe(201);
    expect(dark.service.facts(made.body.id)?.primary).toBe(OWN);
  });

  it('an owner-reach session in a shared conversation keeps the owner default: its documents never land in the shared one', async () => {
    const shared = app({ developmentAgent: true }, { placeKey: 'telegram:topic:500', kind: 'owner' });
    const made = await request(shared.a).post('/docs').send({ title: 'Private', markdown: '# p\n' });
    expect(made.status).toBe(201);
    expect(shared.service.facts(made.body.id)?.primary).toBe(OWN);
  });

  it('session context lists documents within the line and character budget, with an overflow line', () => {
    const docs = Array.from({ length: 14 }, (_, i) => ({ id: `id-${i}`, title: `Document number ${i}`, version: 1, openComments: 14 - i }));
    const ctx = renderSessionContext(SHARED, docs);
    expect(ctx.text.split('\n').length).toBe(12); // header + 10 + overflow
    expect(ctx.text).toContain('and 4 more documents');
    expect(ctx.text.length).toBeLessThanOrEqual(1700);
  });
});

it('links visible mentions on revision without storing hints for hidden or unknown documents', async () => {
  const { a, service, store } = app({ developmentAgent: true }, { placeKey: 'telegram:topic:500', kind: 'place' });
  const hidden = service.create({ principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' },
    access: {}, reader: { kind: 'owner' } }, { primary: OWN, title: 'Private', markdown: 'Private' }).id;
  const create = async (title: string) => (await request(a).post('/docs').send({ title, markdown: 'Text', primary: SHARED }).expect(201)).body.id;
  const target = await create('Target');
  const id = await create('Source');
  const markdown = `[See this](/docs/${target}#here) /docs/${hidden} /docs/11111111-1111-4111-8111-111111111111`;
  const revision = await request(a).post('/docs/' + id + '/versions').send({ markdown }).expect(201);
  expect(JSON.stringify(revision.body)).not.toContain(hidden);
  const links = await request(a).get('/docs/' + id + '/links').expect(200);
  expect(links.body.links).toEqual([{ to: 'doc:' + target, kind: 'references' }]);
  expect(store.rowsOf(id).filter(row => row.eventKind === 'link')).toHaveLength(1);
});

it('verifies the requested publication only for the project that can read the HTTP revisions', async () => {
  const { a, service } = app({ developmentAgent: true });
  const created = await request(a).post('/docs').send({ title: 'Plan', markdown: 'One', primary: OWN }).expect(201);
  const id = created.body.id;
  expect(service.publishedVersion(OWN, id, 2)).toBeNull();
  for (const markdown of ['Two', 'Three']) {
    const saved = await request(a).post(`/docs/${id}/versions`).send({ markdown }).expect(201);
    expect(service.publishedVersion(OWN, id, 2)).toBe(saved.body.versionId);
    expect(service.publishedVersion(SHARED, id, 2)).toBeNull();
  }
});

it('links only named local console and Telegram addresses and checks both ends on return', async () => {
  const { a, deps } = app({ developmentAgent: true });
  deps.linkOrigin = () => 'https://grove.invalid';
  deps.telegramChats = () => ({ chatId: '-10042' });
  deps.conversationName = ref => ref === 'telegram:21' ? null : 'Garden';
  const path = '/dashboard/console/#/work/chats?c=telegram%3A';
  const source = await request(a).post('/docs').send({ title: 'Seedlings', markdown: 'Notes', primary: OWN, placeKey: 'telegram:topic:16' }).expect(201);
  const id = source.body.id;
  const markdown = ['[Beds](https://grove.invalid' + path + '12)', path + '12', path + '7',
    'https://other.invalid' + path + '13', path + '14more', path + '15/next', '#/work/chats?c=telegram%3A16',
    path + '17&extra', path + '21', 'https://t.me/c/42/21', 'https://t.me/c/42/22',
    'https://t.me/c/43/23', 'https://t.me/c/42/24/2', 'https://t.me/c/42/25more', '/dashboard/console/#/work/chats?c=telegram:18',
    path + '26.', 'https://t.me/c/42/27, https://t.me/c/42/28.html'].join(' ');
  await request(a).post('/docs/' + id + '/versions').send({ markdown }).expect(201);
  const read = await request(a).get('/docs/' + id + '/links').expect(200);
  expect(read.body.primary).toBe(OWN);
  expect(read.body.links).toEqual(expect.arrayContaining([
    { kind: 'discusses', to: 'telegram:12' }, { kind: 'discusses', to: 'telegram:22' },
    { kind: 'discusses', to: 'telegram:26' }, { kind: 'discusses', to: 'telegram:27' },
  ]));
  expect(read.body.links).toHaveLength(4);
  for (const conversation of [OWN, 'telegram:12', 'telegram:22']) {
    const list = await request(a).get('/docs').query({ conversation }).expect(200);
    expect(list.body.documents.map((d: { id: string }) => d.id)).toEqual([id]);
    const graph = await request(a).get('/docs/graph').query({ from: conversation }).expect(200);
    expect(graph.body.nodes).toContainEqual({ ref: 'doc:' + id, title: 'Seedlings' });
  }
  // A confined session can see the destination but has no right to the source.
  const confined = express();
  confined.use((_req, res, next) => { res.locals.memorySession = { placeKey: 'telegram:topic:12', audience: { kind: 'place' } }; next(); });
  confined.use(createDocumentRoutes(deps));
  const hidden = await request(confined).get('/docs?conversation=telegram:12').expect(200);
  expect(hidden.body).toEqual({ documents: [] });
  // Nor does a browser let in by the PIN alone get the links that the owner just read.
  const pin = express();
  pin.use((req, _res, next) => {
    Object.assign(req, { instarPrincipal: { kind: 'device', deviceId: 'plum' }, instarDeviceClient: 'browser', instarDevicePerson: { ok: true, role: 'owner', userId: null, name: 'Plum' } });
    next();
  });
  pin.use(createDocumentRoutes(deps));
  expect((await request(pin).get('/docs/' + id + '/links').expect(200)).body.links).toEqual([]);
  const around = await request(pin).get('/docs/graph').query({ from: 'doc:' + id }).expect(200);
  expect(around.body.nodes).toEqual([{ ref: 'doc:' + id, title: 'Seedlings' }]);
  await request(pin).get('/docs/graph').query({ from: 'telegram:12' }).expect(404);
});

it('keeps primary documents when a removed conversation loses its discussions', async () => {
  const to = 'app:44444444-4444-4444-8444-444444444444';
  const { a, deps } = app({ developmentAgent: true }, undefined, [OWN, to]);
  deps.conversationName = () => 'Greenhouse';
  const create = (primary: string, markdown: string) => request(a).post('/docs').send({ primary, title: 'Seeds', markdown }).expect(201);
  const own = await create(to, 'Table');
  const linked = await create(OWN, '/dashboard/console/#/work/chats?c=' + encodeURIComponent(to));
  const ids = async () => (await request(a).get('/docs').query({ conversation: to }).expect(200)).body.documents.map((d: { id: string }) => d.id);
  expect(await ids()).toEqual([own.body.id, linked.body.id]);
  const place = express();
  place.use((_req, res, next) => { res.locals.memorySession = { placeKey: to, audience: { kind: 'place' } }; next(); });
  place.use(createDocumentRoutes(deps));
  const graph = (from: string) => request(place).get('/docs/graph').query({ from });
  const doc = 'doc:' + own.body.id;
  const refs = async (from: string) => (await graph(from).expect(200)).body.nodes.map((n: { ref: string }) => n.ref).sort();
  expect(await refs(to)).toEqual([to, doc]);
  expect(await refs(doc)).toEqual([to, doc]);
  deps.conversationRemoved = ref => ref === to;
  expect(await ids()).toEqual([own.body.id]);
  // A session left over from the removed conversation no longer finds it in the graph.
  await graph(to).expect(404);
  expect(await refs(doc)).toEqual([doc]);
});
