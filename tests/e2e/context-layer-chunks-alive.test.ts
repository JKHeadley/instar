// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
// safe-git-allow: test file — no git calls.
/**
 * e2e — chunks are ALIVE on the production init path
 * (context-budget-layered-summaries §6.5, §9.5, §7.6): with server.ts's own
 * gate expression the layers are built, the chunk builder is constructed the
 * way server.ts constructs it (queued intelligence wrapper over the shared
 * provider, here a fake), and a PostCompact for a session with a real
 * transcript file through the real routes produces an archive entry and a
 * chunk that `GET /topic/:id/chunks` returns (200, not 503). A fleet agent
 * (layers off) gets 503 and nothing on disk. Plus WIRED source checks on
 * server.ts, AgentServer.ts, routes.ts and the CapabilityIndex.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import { authMiddleware } from '../../src/server/middleware.js';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContextLayers, contextLayersEnabled, type ContextLayers } from '../../src/monitoring/contextLayers/contextLayersBoot.js';
import { ChunkBuilder } from '../../src/monitoring/contextLayers/chunkBuilder.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { createQueuedIntelligence } from '../../src/core/TopicIntentCapture.js';
import { resolveFrameworkTranscriptPath } from '../../src/core/FrameworkSessionStore.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/e2e/context-layer-chunks-alive.test.ts';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'context-budget', 'claude-transcript-compacted.jsonl');
const CS = 'c1a2b3c4-0000-4000-8000-0000000000aa';
const T = 141133;
const REPLY = JSON.stringify({ attempted: 'Added a route.', outcome: 'Clean after one fix.', artifacts: ['src/server/routes.ts'], openThreads: [], summary: 'Route added and typechecked.' });

/** Loaded here, so code without the module still shows what a tap on the button gets. */
const catchUpModule = () => import('../../src/monitoring/contextLayers/inboxCatchUp.js').catch(() => null);

describe('context layer chunks — alive on the production init path', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP }); });

  async function boot(config: { developmentAgent?: boolean; contextBudget?: { enabled?: boolean } }, queue = new LlmQueue()) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clch-e2e-')); dirs.push(root);
    const sd = path.join(root, '.instar');
    fs.mkdirSync(sd);
    const configHome = path.join(root, 'claude-home');
    // server.ts: the layers, gated.
    const _contextLayers: ContextLayers | null = contextLayersEnabled(config, config.contextBudget?.enabled) ? buildContextLayers({ stateDir: sd, authToken: 'e2e-auth-token-0123456789' }) : null;
    // server.ts: the chunk builder, over the queued shared intelligence (a fake provider; the real queue).
    const calls: string[] = [];
    const sharedIntelligence = { singleSubscription: true, evaluate: async (p: string, options?: { singleSubscription?: boolean }) => {
      calls.push(p);
      return options?.singleSubscription ? 'The bridge reopened. No date was given.' : REPLY;
    } };
    const _chunkBuilder = _contextLayers ? new ChunkBuilder({
      store: _contextLayers.store, archive: _contextLayers.archive, budget: _contextLayers.budget,
      intelligence: createQueuedIntelligence(sharedIntelligence, (lane, fn, costCents) => queue.enqueue(lane, fn, costCents, undefined, { ownBrake: true })),
      machine: 'm_e2e',
    }) : null;
    // server.ts: the summary behind "Catch me up", outside the layers' gate.
    const _inboxCatchUp = (await catchUpModule())?.buildInboxCatchUp({
      config: { stateDir: sd, authToken: 'e2e-auth-token-0123456789', secrets: { forceFileKey: true } },
      intelligence: sharedIntelligence, enqueue: (_lane, fn) => fn(new AbortController().signal),
      setting: () => config.contextBudget?.enabled,
    }) ?? null;
    const session = { id: 'inst-1', tmuxSession: 'echo-t', telegramTopicId: T, claudeSessionId: CS, framework: 'claude-code', cwd: root };
    const transcript = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: CS, projectDir: root, configHome });
    fs.mkdirSync(path.dirname(transcript), { recursive: true });
    fs.copyFileSync(FIXTURE, transcript);
    const ctx = {
      config: { projectName: 'e2e', projectDir: root, stateDir: sd, port: 0, authToken: 'e2e-auth-token-0123456789' } as never,
      sessionManager: { listRunningSessions: () => [], getSessionById: (id: string) => (id === session.id ? session : undefined), configHomeForSession: () => configHome } as never,
      state: { getJobState: () => null, getSession: () => null } as never,
      scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
      updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
      publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
      triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
      startTime: new Date(), contextLayers: _contextLayers, chunkBuilder: _chunkBuilder, inboxCatchUp: _inboxCatchUp,
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use('/inbox/summary', authMiddleware('e2e-auth-token-0123456789'));
    app.use('/', createRoutes(ctx));
    return { sd, app, layers: _contextLayers, builder: _chunkBuilder, calls };
  }

  const postCompact = (app: express.Express) => request(app).post('/hooks/post-compact').set('X-Instar-Session-Id', 'inst-1')
    .send({ hook_event_name: 'PostCompact', session_id: CS, trigger: 'auto', compact_summary: 'summary' });

  it.each([
    ['a development agent', { developmentAgent: true }],
    ['an ordinary agent that never wrote the context budget switch', {}],
  ])('serves an authenticated inbox summary on %s', async (_who, config) => {
    const b = await boot(config);
    const path = '/inbox/summary';
    expect((await request(b.app).post(path).send({})).status).toBe(401);
    const r = await request(b.app).post(path).set('Authorization', 'Bearer e2e-auth-token-0123456789')
      .send({ ref: 'telegram:4', viewer: 'reader', start: { atMs: 1, id: 'out:1' }, end: 2, count: 1,
        rows: [{ atMs: 2, id: 'out:2', text: 'Bridge open' }] });
    expect(r.status).toBe(200);
    expect(r.body.summary).toContain('bridge reopened');
    expect(b.calls).toHaveLength(1);
  });

  it('dev agent: a PostCompact produces an archive entry and a chunk that GET /topic/:id/chunks returns', async () => {
    const b = await boot({ developmentAgent: true });
    const res = await postCompact(b.app);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ recorded: true, chunk: 'enqueued' });
    await new Promise((r) => setImmediate(r));
    await b.builder!.idle();
    const idx = b.layers!.archive.readIndex(String(T));
    expect(idx.spans).toHaveLength(1);
    expect(idx.spans[0].entries).toBe(7);
    const list = await request(b.app).get(`/topic/${T}/chunks`);
    expect(list.status).toBe(200);
    const span = list.body.items.find((i: { kind: string }) => i.kind === 'span');
    expect(span).toMatchObject({ status: 'closed', key: idx.spans[0].spanId, spans: [{ spanId: idx.spans[0].spanId, state: 'present' }] });
    expect(b.calls).toHaveLength(1);
    const layersStatus = await request(b.app).get('/context-budget/layers');
    expect(layersStatus.body.chunks).toMatchObject({ enqueued: 1, closed: 1 });
  });

  it('a chunk is written after the shared cents of the day are used up, and stops at the token ceiling of the layers', async () => {
    const queue = new LlmQueue({ maxDailyCents: 10 });
    await queue.enqueue('background', async () => 'other work', 6);
    await expect(queue.enqueue('background', async () => 'other work', 0.2)).rejects.toMatchObject({ code: 'lane-reserve' });
    const chunkOf = async (b: Awaited<ReturnType<typeof boot>>) => {
      await postCompact(b.app);
      await new Promise((r) => setImmediate(r));
      await b.builder!.idle();
      const list = await request(b.app).get(`/topic/${T}/chunks`);
      return list.body.items.find((i: { kind: string }) => i.kind === 'span');
    };
    const b = await boot({ developmentAgent: true }, queue);
    expect(await chunkOf(b)).toMatchObject({ status: 'closed' });
    expect(b.calls).toHaveLength(1);

    const full = await boot({ developmentAgent: true }, queue);
    const { limits } = full.layers!.budget.status();
    expect(full.layers!.budget.admit(String(T), limits.perTopicDailyInputTokens)).toEqual({ ok: true });
    expect(await chunkOf(full)).toMatchObject({ status: 'pending' });
    expect(full.calls).toHaveLength(0);
  });

  it('fleet agent: no layers, no builder, 503 and nothing on disk', async () => {
    const b = await boot({});
    expect(b.layers).toBeNull();
    expect((await postCompact(b.app)).body).toMatchObject({ recorded: true, chunk: 'off' });
    expect((await request(b.app).get(`/topic/${T}/chunks`)).status).toBe(503);
    expect(fs.existsSync(path.join(b.sd, 'state', 'context-archive'))).toBe(false);
  });

  it('WIRED: server.ts constructs the builder over the queued shared intelligence and passes it; AgentServer and routes carry it; the capability row lists the routes', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf-8');
    expect(src).toContain("const { ChunkBuilder, CHUNK_COMPONENT } = await import('../monitoring/contextLayers/chunkBuilder.js');");
    expect(src).toContain('intelligence: sharedIntelligence ? queuedForChunks(sharedIntelligence, (lane, fn, costCents) => sharedLlmQueue.enqueue(lane, fn, costCents, undefined, { ownBrake: true })) : null,');
    // Per-message notes hold the token ceiling only while the layers are on; without them they count as before.
    expect(src).toContain('(lane, fn, costCents) => sharedLlmQueue.enqueue(lane, fn, costCents, undefined, { ownBrake: _contextLayers !== null }),');
    expect(src).toContain('chunkBuilder: _chunkBuilder ?? undefined,');
    expect(src).toContain('inboxCatchUp: _inboxCatchUp ?? undefined,');
    expect(src).toContain("feature: 'contextBudget.layers.chunks',");
    const as = fs.readFileSync(path.join(ROOT, 'src/server/AgentServer.ts'), 'utf-8');
    expect(as).toContain('chunkBuilder: options.chunkBuilder ?? null,');
    const routes = fs.readFileSync(path.join(ROOT, 'src/server/routes.ts'), 'utf-8');
    expect(routes).toContain("chunkBuilder.enqueue({ topicKey, transcriptPath, sessionKey: engineSessionId, trigger: 'post-compact', upTo: 'last-compact-boundary', sessionId: instarSessionId });");
    expect(routes).toContain("router.get('/topic/:id/chunks', (req, res) => {");
    expect(routes).toContain("router.get('/topic/:id/chunks/:k', (req, res) => {");
    const ci = fs.readFileSync(path.join(ROOT, 'src/server/CapabilityIndex.ts'), 'utf-8');
    expect(ci).toContain("'GET /topic/:id/chunks', 'GET /topic/:id/chunks/:k'");
  });
});
