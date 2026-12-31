// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for Instar Documents (docs/specs/instar-document-viewer.md).
 *
 * Boots the REAL AgentServer on the production init path and proves:
 *   - on a development agent the routes are alive (200/201), backed by the real on-disk store
 *     signed with the machine's own identity;
 *   - a created document reads back, its comment list answers, the machine-to-machine page serves
 *     its rows, and the session-context block names it;
 *   - with documents explicitly disabled every route is 503 documents-off.
 */
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import type { InstarConfig, MachineIdentity } from '../../src/core/types.js';
import { identityKeyLookup, loadMachineSigner, machineStandingIn } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService, type Caller } from '../../src/documents/service.js';
import type { TeamView } from '../../src/documents/access.js';
import { applySyncPage, buildSyncPage } from '../../src/documents/sync.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PrivateViewer } from '../../src/publishing/PrivateViewer.js';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { BackupManager } from '../../src/core/BackupManager.js';

const AUTH = 'e2e-documents';
const dirs: string[] = [];
const servers: AgentServer[] = [];

async function boot(extra: Record<string, unknown>, opts: { viewer?: PrivateViewer; telegram?: unknown; privacy?: boolean; before?: (stateDir: string) => void } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  opts.before?.(stateDir);
  const config = {
    projectName: 'documents-e2e', projectDir: dir, stateDir, port: 0, authToken: AUTH,
    requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: {}, updates: {},
    ...extra,
  } as unknown as InstarConfig;
  // Session tokens (a session serving one conversation), issued the way SessionManager issues them at spawn.
  const memoryPrivacy = opts.privacy ? new MemoryPrivacy({ stateDir, instarRoot: path.join(dir, 'instar-root'), agentId: 'documents-e2e', config: () => ({ enabled: true }), users: () => [], reachable: () => ({}) }) : undefined;
  const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null, ...(memoryPrivacy ? { memoryPrivacyStatus: () => ({ enabled: true, sandboxReady: true, multiPerson: false, ownerUserId: null, blocker: null, fix: null }) } : {}) } as never, state: new StateManager(stateDir), ...(opts.viewer ? { viewer: opts.viewer } : {}), ...(opts.telegram ? { telegram: opts.telegram as never } : {}), ...(memoryPrivacy ? { memoryPrivacy } : {}) } as never);
  servers.push(server);
  await server.start();
  const address = (server as unknown as { server: import('node:http').Server }).server.address();
  if (!address || typeof address === 'string') throw new Error('document fixture has no TCP listener');
  // The test-only origin callback reads this same fixture config on request.
  config.port = address.port;
  return { server, app: server.getApp(), stateDir, origin: `http://127.0.0.1:${address.port}`, memoryPrivacy };
}

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/documents-alive.test.ts' });
});

const auth = () => ({ Authorization: `Bearer ${AUTH}` });

describe('Instar Documents — feature is alive', () => {
  it('serves on a development agent through the production init path', async () => {
    const { app, stateDir } = await boot({ developmentAgent: true, tunnel: { enabled: false, type: 'named', hostname: 'docs-e2e.example.dev' } });
    const created = await request(app).post('/docs').set(auth()).send({ title: 'Plan', markdown: '# Plan\n\nWe ship in steps.\n', primary: 'telegram:7' });
    expect(created.status).toBe(201);
    expect(created.body.url).toBe(`https://docs-e2e.example.dev/docs/${created.body.id}`);
    const id = created.body.id as string;
    const read = await request(app).get(`/docs/${id}/data`).set(auth());
    expect(read.status).toBe(200);
    expect(read.body.markdown).toBe('# Plan\n\nWe ship in steps.\n');
    expect((await request(app).get(`/docs/${id}/comments`).set(auth())).body.comments).toEqual([]);
    const ctx = await request(app).get('/docs/session-context?conversation=telegram:7').set(auth());
    expect(ctx.status).toBe(200);
    expect(ctx.body.text).toContain(`/docs/${id}`);
    // The real store wrote signed rows to disk under the documents directory.
    expect(fs.readdirSync(path.join(stateDir, 'documents', 'rows')).length).toBe(1);
    expect((await request(app).get('/docs/health').set(auth())).body).toMatchObject({ ok: true, pending: 0 });
    // The document page (§3.6) is mounted on the real server: the shell and its script load with no
    // bearer token and a strict CSP, and its data needs the page's own read pass.
    const shell = await request(app).get(`/docs/${id}`);
    expect(shell.status).toBe(200);
    expect(shell.headers['content-security-policy']).toContain("script-src 'self'");
    expect(shell.text).not.toContain('We ship in steps');
    const js = await request(app).get('/docs/_assets/doc-page.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toContain('javascript');
    expect((await request(app).get(`/docs/${id}/page-data`)).status).toBe(401);
    // Writes need a device signature: a bare request is refused, never 500.
    expect((await request(app).post(`/docs/${id}/w/comment`).set('X-Instar-Request', '1').send({})).status).toBe(401);
    // Linking a member's computer (§3.6a) is mounted and reachable without a credential: with no
    // running named tunnel the page is told so, and an unknown code reads as expired.
    const nonce = await request(app).post('/docs/_link/nonce').set('X-Instar-Request', '1').send({ browserPublicKey: 'BAAA' });
    expect([400, 409]).toContain(nonce.status);
    expect((await request(app).post('/docs/_link/status').set('X-Instar-Request', '1').send({ nonce: 'nope' })).body).toEqual({ state: 'expired' });
    // A phone route for linking needs a device signature: a bearer-less call is refused.
    expect((await request(app).post('/mobile/browsers/link').send({})).status).toBe(401);
    // The link graph answers from the document.
    const graph = await request(app).get(`/docs/graph?from=doc:${id}`).set(auth());
    expect(graph.status).toBe(200);
    expect(graph.body.edges).toContainEqual({ from: `doc:${id}`, to: 'telegram:7', kind: 'primary' });
  });

  it('a computer that joined later shows the documents of a former identity once two listed machines vouch for them', async () => {
    const { app, stateDir, server } = await boot({ developmentAgent: true });
    const here = new MachineIdentityManager(stateDir);
    const other = async (name: string, knows: MachineIdentity[] = []) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-e2e-other-')); dirs.push(dir);
      const m = new MachineIdentityManager(dir);
      const identity = await m.generateIdentity({ name });
      for (const k of knows) m.storeRemoteIdentity(k);
      m.registerMachine(identity);
      const machines = { agent: 'documents-e2e', standing: machineStandingIn(dir) };
      return { identity, store: new DocumentStore(dir, { signer: loadMachineSigner(dir), keyLookup: identityKeyLookup(dir), standing: () => 'ok', machines }) };
    };
    const page = (s: DocumentStore) => JSON.parse(JSON.stringify(buildSyncPage(s, {})));
    const former = await other('before the move');
    const team: TeamView = { personMay: () => false, ownerOnly: () => true, sessionInPlace: () => false, teamRefusal: () => null, sendReachesOwner: () => false };
    const caller: Caller = { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' } };
    const { id } = new DocumentService(former.store, team).create(caller, { title: 'Orchard', markdown: '# Orchard\n\nTwelve trees.\n', primary: 'telegram:7' });
    const mine = (server as unknown as { openDocuments(d: string): { store: DocumentStore } }).openDocuments(stateDir).store;
    const read = () => request(app).get(`/docs/${id}/data`).set(auth());
    const waiting = async () => (await request(app).get('/docs/health').set(auth())).body.pending as number;
    for (const name of ['first', 'second']) {
      const witness = await other(name, [former.identity]);
      await applySyncPage(witness.store, page(former.store));
      here.storeRemoteIdentity(witness.identity);
      here.registerMachine(witness.identity);
      expect((await read()).status).toBe(404);
      await applySyncPage(mine, page(witness.store));
      if (name === 'first') expect(await waiting()).toBeGreaterThan(0);
    }
    expect((await read()).body.markdown).toBe('# Orchard\n\nTwelve trees.\n');
    expect(await waiting()).toBe(0);
  });

  it('a document made from the owner\'s own topic lives in that topic, so a decision asked on it is answered there (CMT-2751)', async () => {
    // Production wiring: the owner conversation is the Lifeline topic (7). Before the fix, an owner-reach
    // session's document without a primary went to Lifeline, so the owner's answer and the session notice did too.
    const { app, memoryPrivacy } = await boot({ developmentAgent: true, documents: { loopbackOrigin: true }, memoryPrivacy: { enabled: true } }, { telegram: { getLifelineTopicId: () => 7 }, privacy: true });
    const edgeOf = async (id: string) => (await request(app).get(`/docs/graph?from=doc:${id}`).set(auth())).body.edges.find((e: { kind: string }) => e.kind === 'primary')?.to;
    const asker = memoryPrivacy!.issueSessionToken('e2e-cos-session', { kind: 'owner' }, 'telegram:topic:42');
    const asked = await request(app).post('/docs').set('Authorization', `Bearer ${asker}`).send({ title: 'Plan', markdown: '# Plan\n\nShip it.\n' });
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    expect(await edgeOf(asked.body.id)).toBe('telegram:42');
    // A system session (scheduler, lifeline) has no conversation of its own: still the owner default.
    const sys = memoryPrivacy!.issueSessionToken('e2e-job-session', { kind: 'system' }, null);
    const report = await request(app).post('/docs').set('Authorization', `Bearer ${sys}`).send({ title: 'Report', markdown: '# r\n' });
    expect(report.status, JSON.stringify(report.body)).toBe(201);
    expect(await edgeOf(report.body.id)).toBe('telegram:7');
    // The bearer, too.
    const bearer = await request(app).post('/docs').set(auth()).send({ title: 'Bearer', markdown: '# b\n' });
    expect(await edgeOf(bearer.body.id)).toBe('telegram:7');
  });

  it('without a permanent address, a create says so instead of handing out a link nobody can open', async () => {
    const { app } = await boot({ developmentAgent: true });
    const r = await request(app).post('/docs').set(auth()).send({ title: 'x', markdown: 'y', primary: 'telegram:7' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('documents-need-a-named-tunnel');
  });

  it('with the test-only loopback switch and no tunnel, a create links to the agent\'s own loopback address', async () => {
    const { origin } = await boot({ developmentAgent: true, documents: { loopbackOrigin: true } });
    const r = await request(origin).post('/docs').set(auth()).send({ title: 'x', markdown: 'y', primary: 'telegram:7' });
    expect(r.status).toBe(201);
    expect(r.body.url).toBe(`${origin}/docs/${r.body.id}`);
  });

  it('the old-link guarantee (§3.9b): with documents serving, POST /view refuses a new page and old pages stay served', async () => {
    const viewsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-e2e-views-')); dirs.push(viewsDir);
    const viewer = new PrivateViewer({ viewsDir });
    const old = viewer.create('Chief of Staff triage, redone', '# Triage');
    const { app } = await boot(
      { developmentAgent: true, tunnel: { enabled: false, type: 'named', hostname: 'docs-e2e.example.dev' } },
      { viewer, telegram: { getLifelineTopicId: () => 7 } },
    );
    const refused = await request(app).post('/view').set(auth()).send({ title: 'New page', markdown: '# new' });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('documents-replace-views');
    expect(() => viewer.create('Direct', '# direct')).toThrow(/Make a document instead/);
    expect((await request(app).get(`/view/${old.id}`).set(auth())).status).toBe(200);
    const doc = await request(app).post('/docs').set(auth()).send({ title: 'New page', markdown: '# new' });
    expect(doc.status).toBe(201);
    expect(doc.body.url).toContain('https://docs-e2e.example.dev/docs/');
    // fromView (§3.9): the old page becomes version 1 of a document in the owner's own conversation, linked supersedes.
    const copied = await request(app).post('/docs').set(auth()).send({ fromView: old.id });
    expect(copied.status).toBe(201);
    expect(copied.body.supersedes).toBe(`view:${old.id}`);
    const data = await request(app).get(`/docs/${copied.body.id}/data`).set(auth());
    expect(data.body).toMatchObject({ title: 'Chief of Staff triage, redone', markdown: '# Triage' });
    const graph = await request(app).get(`/docs/graph?from=doc:${copied.body.id}`).set(auth());
    expect(graph.body.edges).toContainEqual({ from: `doc:${copied.body.id}`, to: `view:${old.id}`, kind: 'supersedes' });
    expect(graph.body.edges).toContainEqual({ from: `doc:${copied.body.id}`, to: 'telegram:7', kind: 'primary' });
    // An unknown page, or a copy into a shared conversation, is refused.
    expect((await request(app).post('/docs').set(auth()).send({ fromView: '11111111-1111-4111-8111-111111111111' })).status).toBe(404);
    expect((await request(app).post('/docs').set(auth()).send({ fromView: 'nope' })).status).toBe(400);
    // A PIN-protected page is never copied (the document would carry its text without the PIN).
    const pinned = (() => { viewer.setNewViewGuard(() => false); try { return viewer.create('Private', '# secret', '1234'); } finally { viewer.setNewViewGuard(() => true); } })();
    const pinRefused = await request(app).post('/docs').set(auth()).send({ fromView: pinned.id });
    expect(pinRefused.status).toBe(409);
    expect(pinRefused.body.error).toBe('view-pin-protected');
    // The verdict is visible: GET /docs/health says the guarantee is in force on this machine.
    expect((await request(app).get('/docs/health').set(auth())).body.oldLinkGuarantee).toBe('replace');
  });

  it('without a permanent address the default still allows pages', async () => {
    const viewsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-e2e-views-')); dirs.push(viewsDir);
    const { app } = await boot({}, { viewer: new PrivateViewer({ viewsDir }), telegram: { getLifelineTopicId: () => 7 } });
    expect((await request(app).post('/view').set(auth()).send({ title: 'Page', markdown: '# p' })).status).toBe(201);
  });

  it('creates documents by default and keeps pages available without computer access', async () => {
    const viewsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-e2e-views-')); dirs.push(viewsDir);
    const { app } = await boot(
      { tunnel: { enabled: false, type: 'named', hostname: 'docs.example.test' } },
      { viewer: new PrivateViewer({ viewsDir }), telegram: { getLifelineTopicId: () => 7 } },
    );
    const created = await request(app).post('/docs').set(auth()).send({ title: 'Plan', markdown: '# Plan' });
    expect(created.status).toBe(201);
    expect(created.body.url).toBe(`https://docs.example.test/docs/${created.body.id}`);
    expect((await request(app).get('/docs/health').set(auth())).body.oldLinkGuarantee).toBe('no-browser');
    expect((await request(app).post('/view').set(auth()).send({ title: 'Page', markdown: '# Page' })).status).toBe(201);
  });

  it('a backup brings the documents to a new computer, readable, and says when they were copied', async () => {
    const on = { developmentAgent: true, documents: { loopbackOrigin: true } };
    const minute = (m: Awaited<ReturnType<typeof boot>>): Promise<void> => (m.server as unknown as { documentMinute(stateDir: string): Promise<void> }).documentMinute(m.stateDir);
    const old = await boot(on);
    const { body: { id } } = await request(old.app).post('/docs').set(auth()).send({ title: 'Plan', markdown: '# Plan\n\nWe ship in steps.\n', primary: 'telegram:7' });
    await minute(old);
    const snapshot = new BackupManager(old.stateDir).createSnapshot('manual').id;
    expect((await request(old.app).get('/backups').set(auth())).body.documents).toMatchObject({ at: expect.any(String), failed: null, restoring: false });

    // The new computer has only the backups, and an identity of its own.
    const fresh = await boot(on, { before: (stateDir) => {
      fs.cpSync(path.join(old.stateDir, 'backups'), path.join(stateDir, 'backups'), { recursive: true });
      new BackupManager(stateDir).restoreSnapshot(snapshot);
    } });
    expect((await request(fresh.app).get('/backups').set(auth())).body.documents.restoring).toBe(true);
    await minute(fresh);
    expect((await request(fresh.app).get('/backups').set(auth())).body.documents).toMatchObject({ restoring: false, restored: { documents: 1, hidden: 0 } });
    expect((await request(fresh.app).get(`/docs/${id}/data`).set(auth())).body).toMatchObject({ title: 'Plan', markdown: '# Plan\n\nWe ship in steps.\n' });
  });

  it('honors explicit off on a development agent', async () => {
    const { app } = await boot({ developmentAgent: true, documents: { enabled: false } });
    const r = await request(app).post('/docs').set(auth()).send({ title: 'x', markdown: 'y' });
    expect(r.status).toBe(503);
    expect(r.body.error).toBe('documents-off');
    expect((await request(app).get('/docs/health').set(auth())).status).toBe(503);
    expect((await request(app).get('/docs/_assets/doc-page.js')).status).toBe(503);
  });
});

it('shows a saved document address as a reference in the running document graph', async () => {
  const { app } = await boot({ developmentAgent: true, tunnel: { enabled: false, type: 'named', hostname: 'docs-e2e.example.dev' } });
  const create = async (title: string, markdown: string) => (await request(app).post('/docs').set(auth()).send({ title, markdown, primary: 'telegram:7' }).expect(201)).body;
  const target = await create('Plan', 'A plan.');
  const source = await create('Summary', 'See ' + target.url);
  const graph = await request(app).get('/docs/graph?from=doc:' + source.id).set(auth()).expect(200);
  expect(graph.body.edges).toContainEqual({ from: 'doc:' + source.id, to: 'doc:' + target.id, kind: 'references' });
});

it('checks an HTTP publication through the lease holder runtime and the server document store', async () => {
  const { app, server, stateDir } = await boot({ developmentAgent: true, tunnel: { enabled: false, type: 'named', hostname: 'docs-e2e.example.dev' } });
  const key = 'telegram:7';
  const created = await request(app).post('/docs').set(auth()).send({ title: 'Plan', markdown: 'One', primary: key }).expect(201);
  const id = created.body.id;
  const { buildChecksRuntime } = await import('../../src/server/projectMomentumChecksRuntime.js');
  const { acceptanceHash, validateNodeRevision } = await import('../../src/core/ProjectMomentumRecords.js');
  const body = { conversationKey: key, nodeId: 'page', parentId: 'root', title: 'Report', result: 'Publish the report',
    check: { type: 'doc-published', spec: id }, target: '2027-02-01T00:00:00Z', forecast: 'soon', status: 'active', confidence: 'medium', dependsOn: [] };
  const hash = acceptanceHash(validateNodeRevision(body));
  const record = (recordType: string, writerRole: string, data: Record<string, unknown>, t: number) => ({
    origin: 'local', data: { recordType, writerRole, body: data, conversationKey: key, recordKey: recordType, op: 'put', hlc: { physical: t, logical: 0, node: 'local' } },
  });
  const entries = [record('milestone-node', 'project-session', body, 1),
    record('done-judgment', 'judge', { nodeId: 'page', kind: 'accept-check', verdict: 'accepted', acceptanceHash: hash }, 2)];
  const written: Record<string, unknown>[] = [];
  const { service } = await buildChecksRuntime({
    stateDir, projectDir: path.dirname(stateDir), selfMachineId: 'local', enabled: () => true, holdsLease: () => true,
    union: () => ({ complete: true, entries }), ownerOf: () => null, runningSessions: () => [], readPr: null, readCiRun: null,
    readDocument: (project, ref) => {
      const version = server.publishedProjectDocument(project, ref, 1);
      return version ? { ok: true, fingerprint: version, state: 'published' } : { ok: false, reason: 'document-unavailable' };
    },
    writeResult: (_, writer, result) => { written.push({ writer, ...result }); return { outcome: 'emitted' }; },
  });
  await service.tick();
  expect(written).toEqual([expect.objectContaining({ writer: 'server', outcome: 'passed', acceptanceHash: hash, state: 'published' })]);
  expect(server.publishedProjectDocument('telegram:8', id, 1)).toBeNull();
});
