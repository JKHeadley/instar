/**
 * Project Momentum write routes over real HTTP (docs/specs/project-momentum-registry-additions.md §7 Write).
 * Only the session bound to the project, proven by its own credentials, may write; the server stamps the writer.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { mountProjectMomentumWriteRoutes, MOMENTUM_WRITES_PER_MINUTE, type ProjectMomentumWriteDeps } from '../../src/server/projectMomentumWriteRoutes.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';

const KEY = 'telegram:150870';
// The real spawn-time bind token: HMAC-signed, naming the session and its own conversations.
const auth = createConversationBindAuth(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-bindroute-')));
const TOKEN = auth.mint('echo-project-momentum', [150870]);
const OTHER_TOKEN = auth.mint('echo-other-project', [1]);

function setup(over: Partial<ProjectMomentumWriteDeps> = {}, confirmed = true) {
  const emitted: Array<{ store: string; recordKey: string; data: Record<string, unknown> | null }> = [];
  const deps: ProjectMomentumWriteDeps = {
    enabled: () => true,
    lookups: {
      verifyBindToken: (t) => auth.verify(t),
      runningSession: (tmux) => (tmux === 'echo-project-momentum' || tmux === 'echo-other-project' ? { startedAt: new Date(Date.now() - 60_000).toISOString() } : null),
      conversationKeyForId: (id) => (id > 0 ? `telegram:${id}` : null),
      bindingFor: (k) => (confirmed && (k === KEY || k === 'telegram:1') ? { closed: false } : null),
    },
    projectEdges: () => new Map([['n0', []]]),
    emit: (store, recordKey, build) => {
      emitted.push({ store, recordKey, data: build({ physical: 1, logical: 0, node: 'm1' } as never, 'm1') });
      return { outcome: 'emitted', seq: emitted.length };
    },
    ...over,
  };
  const app = express();
  app.use(express.json());
  const router = express.Router();
  mountProjectMomentumWriteRoutes(router, deps);
  app.use(router);
  return { app, emitted };
}

it('accepts a session wait only for its live binding without opening project writes', async () => {
  const { app, emitted } = setup({ registerSessionWait: async (key, target, owns) =>
    key === 'telegram:1' && owns() && (target.id === '46' ? { already: 'merged', written: false } : target.id === '45') }, false);
  const write = (token: string, route = 'session-waits', id = '45') =>
    request(app).post('/work/projects/telegram:1/momentum/' + route).set('X-Instar-Bind-Token', token).send({ kind: 'pr', id });
  expect((await write(OTHER_TOKEN)).status).toBe(201);
  const repeat = await write(OTHER_TOKEN, 'session-waits', '46');
  expect(repeat.status).toBe(200);
  expect(repeat.body).toEqual({ already: 'merged', written: false });
  expect((await write(TOKEN)).status).toBe(403);
  expect((await write('')).status).toBe(401);
  expect((await write(OTHER_TOKEN, 'session-waits', 'unknown')).status).toBe(422);
  expect((await write(OTHER_TOKEN, 'waits')).status).toBe(403);
  expect((await write(OTHER_TOKEN, 'nodes')).status).toBe(403);
  expect(emitted).toHaveLength(0);
});

const node = { nodeId: 'n1', parentId: null, title: 'Prove the Mac path', result: 'reply on the Mac', check: { type: 'pr-merged', spec: '4100' }, target: '2026-11-29T19:00:00Z', forecast: 'Nov 29', status: 'active', confidence: 'medium', dependsOn: [] };
const creds = (r: request.Test) => r.set('X-Instar-Bind-Token', TOKEN);

describe('POST /work/projects/:key/momentum/{nodes,waits}', () => {
  it('stops after a timed-out selection and writes one milestone on retry', async () => {
    let expire: (() => void) | undefined;
    const { app, emitted } = setup({ writtenMilestone: {
      selected: async () => { expire?.(); return true; },
      closed: () => false,
    } }, false);
    const outer = express();
    let first = true;
    outer.use((_req, res, next) => {
      if (first) expire = () => { first = false; expire = undefined; res.locals.requestTimedOut = true; res.sendStatus(408); };
      next();
    });
    outer.use(app);
    const post = () => creds(request(outer).post('/work/projects/' + KEY + '/momentum/nodes')).send(node);
    await post().expect(408);
    await post().expect(201);
    expect(emitted).toHaveLength(1);
  });

  it('limits a written selection to the current session’s milestone nodes and checks closure again', async () => {
    let selected = true, closed = false, reads = 0;
    const { app, emitted } = setup({ writtenMilestone: {
      selected: async k => { reads++; return selected && k === KEY; },
      closed: () => closed,
    } }, false);
    const post = (kind: string) => request(app).post('/work/projects/' + KEY + '/momentum/' + kind);
    await post('nodes').set('X-Instar-Bind-Token', OTHER_TOKEN).send(node).expect(403);
    for (const type of ['waits', 'self-judgments', 'checks', 'env-allowlist']) await creds(post(type)).send(node).expect(403);
    expect(reads).toBe(0);
    await creds(post('nodes')).send(node).expect(201);
    closed = true;
    await creds(post('nodes')).send(node).expect(403);
    closed = false;
    selected = false;
    await creds(post('nodes')).send(node).expect(403);
    expect(emitted).toHaveLength(1);
  });

  it('writes a node for the bound session, stamped project-session by the server', async () => {
    const { app, emitted } = setup();
    const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node);
    expect(res.status).toBe(201);
    expect(emitted).toHaveLength(1);
    expect(emitted[0].data).toMatchObject({ recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY });
  });

  it('accepts a measured milestone only while every machine knows the check type', async () => {
    const measured = { ...node, check: { type: 'metric-reached', spec: 'gate#0123456789abcdef' } };
    for (const over of [{}, { metricGateOpen: () => false }]) {
      const { app, emitted } = setup(over);
      const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send(measured);
      expect(res.status).toBe(400); expect(res.body.field).toBe('check.type'); expect(emitted).toEqual([]);
    }
    const open = setup({ metricGateOpen: () => true });
    expect((await creds(request(open.app).post(`/work/projects/${KEY}/momentum/nodes`)).send(measured)).status).toBe(201);
  });

  it('ignores a body that tries to name another project or another writer', async () => {
    const { app, emitted } = setup();
    const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, conversationKey: 'telegram:1', writerRole: 'judge' });
    expect(res.status).toBe(201);
    expect(emitted[0].data).toMatchObject({ conversationKey: KEY, writerRole: 'project-session' });
  });

  it('refuses without a token, with a forged token, with a session-name header, and with the agent bearer token alone', async () => {
    const { app, emitted } = setup();
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).send(node)).status).toBe(401);
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set('X-Instar-Bind-Token', 'forged.token').send(node)).status).toBe(401);
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set('X-Instar-Session', 'echo-project-momentum').send(node)).status).toBe(401);
    expect((await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set('Authorization', 'Bearer agent-token').send(node)).status).toBe(401);
    expect(emitted).toHaveLength(0);
  });

  it('refuses another real project’s session writing to this project', async () => {
    const { app, emitted } = setup();
    const res = await request(app).post(`/work/projects/${KEY}/momentum/nodes`).set('X-Instar-Bind-Token', OTHER_TOKEN).send(node);
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe('not-this-sessions-conversation');
    expect(emitted).toHaveLength(0);
  });

  it('refuses a dependency on a missing node and a write that would close a cycle', async () => {
    const missing = await creds(request(setup().app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, dependsOn: ['ghost'] });
    expect(missing.status).toBe(400);
    expect(missing.body.field).toBe('dependsOn');
    const cyc = setup({ projectEdges: () => new Map([['n0', ['n1']]]) });
    const res = await creds(request(cyc.app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, dependsOn: ['n0'] });
    expect(res.status).toBe(400);
    expect(res.body.limit).toBe('would create a dependency cycle');
    expect(cyc.emitted).toHaveLength(0);
  });

  it('limits writes per session', async () => {
    let t = 0;
    const { app } = setup({ now: () => t });
    for (let i = 0; i < MOMENTUM_WRITES_PER_MINUTE; i++) expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, nodeId: `n${i + 1}` })).status).toBe(201);
    const over = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node);
    expect(over.status).toBe(429);
    t = 60_001;
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node)).status).toBe(201);
  });

  it('refuses a derived field and names the limit on a bad value', async () => {
    const { app } = setup();
    const done = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, status: 'done' });
    expect(done.status).toBe(400);
    expect(done.body.field).toBe('status');
    const long = await creds(request(app).post(`/work/projects/${KEY}/momentum/nodes`)).send({ ...node, title: 'x'.repeat(201) });
    expect(long.body.limit).toBe('at most 200 characters');
  });

  it('writes a wait with typed evidence', async () => {
    const { app, emitted } = setup();
    const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/waits`)).send({ waitId: 'w1', objective: 'Run it', accountableParty: 'shared-resource', reason: 'internal-turn', holds: ['n1'], evidence: [{ type: 'test-slot', ref: 'b-1' }], reviewDeadline: '2026-11-29T20:00:00Z' });
    expect(res.status).toBe(201);
    expect(emitted[0].data).toMatchObject({ recordType: 'momentum-wait' });
  });

  it('answers 503 when off, when the binding is unreadable, when the tree is unreadable, and when the emit is dropped', async () => {
    expect((await creds(request(setup({ enabled: () => false }).app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node)).status).toBe(503);
    const unreadable = setup({ lookups: { verifyBindToken: (t) => auth.verify(t), runningSession: () => ({ startedAt: new Date(Date.now() - 60_000).toISOString() }), conversationKeyForId: (id) => `telegram:${id}`, bindingFor: () => { throw new Error('union'); } } });
    expect((await creds(request(unreadable.app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node)).body.error).toBe('project-binding-unreadable');
    expect((await creds(request(setup({ projectEdges: () => null }).app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node)).body.error).toBe('project-tree-unreadable');
    const dropped = await creds(request(setup({ emit: () => ({ outcome: 'dropped:rate-limited' }) }).app).post(`/work/projects/${KEY}/momentum/nodes`)).send(node);
    expect(dropped.status).toBe(503);
    expect(dropped.body).toMatchObject({ error: 'momentum-record-not-written', retryable: true });
  });
});

describe('POST /work/projects/:key/momentum/self-judgments (§5.3)', () => {
  const plan = { ok: true as const, type: 'wait-judgment' as const, keyParts: ['w1', 'r1', 'self', '1'], body: { waitId: 'w1', waitRevision: 'r1', dispositions: { n1: 'not-blocking' }, selfJudged: true, outageId: 1, provisional: true } };

  it('is refused while no outage is open (no planner wired)', async () => {
    const { app, emitted } = setup();
    const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/self-judgments`)).send({ kind: 'wait', waitId: 'w1', verdict: 'end' });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'self-judging-not-allowed', why: 'no-open-outage' });
    expect(emitted).toHaveLength(0);
  });

  it('writes the planned verdict as project-session, scoped to the bound project', async () => {
    let asked: unknown = null;
    const { app, emitted } = setup({ selfJudgment: (k, r) => { asked = { k, r }; return plan; } });
    const res = await creds(request(app).post(`/work/projects/${KEY}/momentum/self-judgments`)).send({ kind: 'wait', waitId: 'w1', verdict: 'end', outageId: 99 });
    expect(res.status).toBe(201);
    expect(asked).toEqual({ k: KEY, r: { kind: 'wait', waitId: 'w1', verdict: 'end' } });
    expect(emitted[0].data).toMatchObject({ recordType: 'wait-judgment', writerRole: 'project-session', conversationKey: KEY, body: { outageId: 1 } });
    expect(emitted[0].recordKey.startsWith('wait-judgment:')).toBe(true);
  });

  it('passes on the planner’s refusal, and refuses a malformed request', async () => {
    const { app } = setup({ selfJudgment: () => ({ ok: false, why: 'root-never-self-judged' }) });
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/self-judgments`)).send({ kind: 'done', nodeId: 'root' })).body).toMatchObject({ why: 'root-never-self-judged' });
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/self-judgments`)).send({ kind: 'wait', waitId: 'w1' })).status).toBe(400);
  });

  it('needs the session’s own credentials like every write', async () => {
    const { app } = setup({ selfJudgment: () => plan });
    expect((await request(app).post(`/work/projects/${KEY}/momentum/self-judgments`).send({ kind: 'wait', waitId: 'w1', verdict: 'end' })).status).toBe(401);
    expect((await request(app).post(`/work/projects/${KEY}/momentum/self-judgments`).set('X-Instar-Bind-Token', OTHER_TOKEN).send({ kind: 'wait', waitId: 'w1', verdict: 'end' })).status).toBe(403);
  });

  it('an unreadable view is a retryable refusal', async () => {
    const { app } = setup({ selfJudgment: () => { throw new Error('incomplete'); } });
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/self-judgments`)).send({ kind: 'done', nodeId: 'n1' })).status).toBe(503);
  });
});

describe('POST /work/projects/:key/momentum/{checks,env-allowlist} (§5.2)', () => {
  it('a bound session can ask for its node’s check; 503 while the check service is off', async () => {
    const asked: Array<[string, string]> = [];
    const { app } = setup({ requestCheck: (k, n) => { asked.push([k, n]); return n === 'n1'; } });
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/checks`)).send({ nodeId: 'n1' })).status).toBe(202);
    expect(asked).toEqual([[KEY, 'n1']]);
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/checks`)).send({ nodeId: 'not-in-tree' })).status).toBe(404);
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/checks`)).send({ nodeId: '../x' })).status).toBe(400);
    expect((await creds(request(setup().app).post(`/work/projects/${KEY}/momentum/checks`)).send({ nodeId: 'n1' })).status).toBe(503);
  });
  it('stores environment variable names only, for the bound session’s project', async () => {
    const stored: Array<[string, string[]]> = [];
    const { app } = setup({ setEnvAllowlist: (k, n) => { stored.push([k, n]); } });
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/env-allowlist`)).send({ names: ['NODE_ENV', 'DATABASE_URL'] })).status).toBe(200);
    expect(stored).toEqual([[KEY, ['NODE_ENV', 'DATABASE_URL']]]);
    expect((await creds(request(app).post(`/work/projects/${KEY}/momentum/env-allowlist`)).send({ names: ['FOO=bar'] })).status).toBe(400);
    expect((await request(app).post(`/work/projects/${KEY}/momentum/env-allowlist`).send({ names: ['A'] })).status).toBe(401);
  });
});

