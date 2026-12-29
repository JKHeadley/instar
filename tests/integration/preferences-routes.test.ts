/**
 * Integration tests — GET /preferences/session-context (Correction & Preference
 * Learning Sentinel, Slice 1a).
 *
 * Tier 2 of the Testing Integrity Standard. Exercises the REAL production path:
 * the inline /preferences route in createRoutes(), mounted behind the real
 * authMiddleware (so the 401 path is exercised the same way production wires
 * it), backed by file-based state via PreferencesManager.
 *
 * Covers:
 *   - 401 without a bearer token
 *   - 503 when the feature is disabled (monitoring.correctionLearning.enabled !== true)
 *   - 200 with the structured block when enabled + preferences exist
 *   - { present: false } when enabled but no preferences yet
 *   - serves ONLY learning + metadata (no raw extras like dedupeKey leak)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHash } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { exec } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { PreferencesManager } from '../../src/core/PreferencesManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';

const AUTH_TOKEN = 'test-prefs-bearer';

function ctxFor(stateDir: string, correctionLearningEnabled: boolean): RouteContext {
  return {
    config: {
      projectName: 'prefs-test',
      projectDir: path.dirname(stateDir),
      stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      monitoring: { correctionLearning: { enabled: correctionLearningEnabled, maxInjectedPreferencesBytes: 4000 } },
      sessions: {} as any,
      scheduler: {} as any,
    } as any,
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null,
    dispatches: null, updateChecker: null, autoUpdater: null, autoDispatcher: null,
    quotaTracker: null, publisher: null, viewer: null, tunnel: null, evolution: null,
    watchdog: null, triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null,
    discoveryEvaluator: null, startTime: new Date(),
  } as unknown as RouteContext;
}

/** One running session with the audience recorded for it, and the header with which it proves itself. */
function runningAs(ctx: RouteContext, stateDir: string): (memoryAudience: string, more?: object) => Record<string, string> {
  ctx.conversationBindAuth ??= createConversationBindAuth(stateDir);
  return (memoryAudience, more = {}) => {
    const session = { id: 's', name: 'garden', tmuxSession: 'garden', status: 'running', startedAt: new Date().toISOString(), memoryAudience, ...more };
    (ctx.sessionManager as unknown as Record<string, unknown>).listRunningSessions = () => [session];
    return { 'X-Instar-Bind-Token': ctx.conversationBindAuth!.mint('garden', [7]) };
  };
}

function appWith(stateDir: string, enabled: boolean): express.Express {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(AUTH_TOKEN));
  app.use('/', createRoutes(ctxFor(stateDir, enabled)));
  return app;
}

describe('GET /preferences/session-context (integration, real createRoutes + authMiddleware)', () => {
  let tmpDir: string;
  let stateDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prefs-routes-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/preferences-routes.test.ts:afterEach' });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  it('401 without a bearer token', async () => {
    const app = appWith(stateDir, true);
    const res = await request(app).get('/preferences/session-context');
    expect(res.status).toBe(401);
  });

  it('503 when the feature is disabled', async () => {
    const app = appWith(stateDir, false);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('correction-learning disabled');
  });

  it.each([[true, 0], [false, 1]])('the gate of the weekly corrections job: learning on is %s, the job starts only then', async (on, code) => {
    const job = fs.readFileSync(path.join(process.cwd(), 'src/scaffold/templates/jobs/instar/correction-analyzer.md'), 'utf-8');
    const gate = JSON.parse(job.split('\n').find((l) => l.startsWith('gate: '))!.slice(6)) as string;
    const server = appWith(stateDir, on).listen(0);
    try {
      if (!server.listening) await new Promise((r) => server.once('listening', r));
      const env = { ...process.env, INSTAR_PORT: String((server.address() as AddressInfo).port), INSTAR_AUTH_TOKEN: AUTH_TOKEN, INSTAR_AGENT_ID: 'prefs-test' };
      const got = await new Promise<number>((r) => { exec(gate, { env, timeout: 20_000 }, (e) => r(e ? 1 : 0)); });
      expect(got).toBe(code);
    } finally { await new Promise((r) => server.close(r)); }
  });

  it('the exact words of a learned wish reach only who may see them; everyone else reads the reworded wish, on both routes', async () => {
    const ctx = ctxFor(stateDir, true);
    const words = 'Water the fern first, please.', reworded = 'Water plants first.';
    new PreferencesManager(stateDir).recordPreference({ learning: reworded, ownWords: `"${words}" (7)`, dedupeKey: 'user-preference:fern' });
    ctx.verifyDashboardOperatorSession = (t) => t === 'unlocked';
    const app = express();
    app.use(authMiddleware(AUTH_TOKEN));
    app.use('/', createRoutes(ctx));
    const read = async (route: string, headers: Record<string, string> = {}) => {
      const res = await request(app).get(route).set({ ...auth(), ...headers });
      expect(res.status).toBe(200);
      return res.text;
    };
    const start = '/preferences/session-context', list = '/preferences', scope = (s: string) => ({ 'X-Instar-Memory-Scope': s });
    const as = runningAs(ctx, stateDir);
    const owner = as('owner:one');
    for (const headers of [{ ...owner, ...scope('owner') }, owner]) {
      for (const text of [await read(start, headers), await read(list, headers)]) {
        expect(text).toContain(words);
        expect(text).not.toContain(reworded);
      }
    }
    expect(await read(list, { 'X-Instar-Operator-Session': 'unlocked' })).toContain(words);
    const system = as('system');
    expect(await read(start, { ...system, ...scope('system') })).toContain(words);
    const hidden = async (headers: Record<string, string>) => {
      for (const text of [await read(start, headers), await read(list, headers)]) {
        expect(text, JSON.stringify(Object.keys(headers))).not.toContain('fern first');
        expect(text).toContain(reworded);
      }
    };
    // Stated only, not proven; proven as another person's; proven as the owner's, but the caller states a narrower audience.
    for (const s of ['owner', 'system']) await hidden(scope(s));
    for (const audience of ['person:fern', 'place:telegram:topic:7', 'none']) await hidden({ ...as(audience), ...scope('owner') });
    await hidden({ ...as('owner:one'), ...scope('person-fern') });
    await hidden({ ...as('owner:one', { memoryScopeDir: '/scope' }), ...scope('owner') });
    await hidden({ ...as('owner:one', { startedAt: '2099-01-01T00:00:00.000Z' }), ...scope('owner') });
    await hidden({ 'X-Instar-Bind-Token': `${as('owner:one')['X-Instar-Bind-Token']}x`, ...scope('owner') });
    const status = (value: unknown) => { (ctx.sessionManager as unknown as Record<string, unknown>).memoryPrivacyStatus = () => value; };
    // Another person, and an open session of an agent whose privacy is unknown, off or for several people.
    for (const value of [undefined, { enabled: false, multiPerson: false }, { enabled: true, multiPerson: true }]) {
      status(value);
      for (const headers of [scope('person-fern'), scope('open'), scope('owner'), {}]) await hidden(headers);
    }
    status({ enabled: true, multiPerson: false });
    for (const text of [await read(start), await read(list)]) expect(text).toContain(words);
  });

  it('sentences the operator wrote stand above the learned ones, proven first; another owner, another person or no row: nothing', async () => {
    const text = 'Good morning. Always tell me first what changed in the garden.';
    const sentence = text.slice(14);
    const ctx = ctxFor(stateDir, true);
    let owner = 42;
    ctx.telegram = { getLearningOwner: () => owner } as never;
    const app = express();
    app.use(authMiddleware(AUTH_TOKEN));
    app.use('/', createRoutes(ctx));
    const as = runningAs(ctx, stateDir);
    // The owner's and the system's session prove themselves; every other caller only states who it is.
    const headers = (scope: string) => ({ ...auth(), ...(scope ? { 'X-Instar-Memory-Scope': scope } : {}), ...(scope === 'owner' ? as('owner:one') : scope === 'system' ? as('system') : {}) });
    const block = async (scope = 'owner') => (await request(app).get('/preferences/session-context').set(headers(scope))).body as { present: boolean; block: string };
    expect(await block()).toMatchObject({ present: false, block: '' });

    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'telegram-messages.jsonl'), `${JSON.stringify({ messageId: 3, topicId: 7, text, fromUser: true, telegramUserId: 42, timestamp: '2026-03-02T10:00:00.000Z' })}\n`);
    const rows = path.join(stateDir, 'state', 'own-sentences.json');
    fs.writeFileSync(rows, JSON.stringify([{ id: 'a', topicId: 7, messageId: 3, beginCodepoint: 14, endExclusive: text.length, originalSha256: createHash('sha256').update(text).digest('hex') }]));
    new PreferencesManager(stateDir).recordPreference({ learning: 'Label every bag.', dedupeKey: 'user-preference:label', confidence: 0.9 });
    await vi.waitFor(async () => { expect((await block()).block).toContain(`  - "${sentence}" (2026-03-02, message 3 in conversation 7)`); }, { timeout: 10_000 });
    const both = (await block()).block;
    expect(both.indexOf('</operator-own-sentences>')).toBeLessThan(both.indexOf('<auto-learned-preference'));
    expect(both).toContain('Label every bag.');
    // Two people: the session of the other one, a shared place, or a session that does not say whose it is.
    for (const scope of ['person-fern', 'place-shed', 'none', 'something', 'open', '']) {
      const other = (await block(scope)).block;
      expect(other, scope).not.toContain('operator-own-sentences');
      expect(other, scope).toContain('Label every bag.');
    }
    expect((await block('system')).block).toContain(sentence);
    for (const [status, shown] of [[{ enabled: true, multiPerson: false }, true], [{ enabled: true, multiPerson: true }, false], [{ enabled: false, multiPerson: false }, false]] as const) {
      (ctx.sessionManager as unknown as Record<string, unknown>).memoryPrivacyStatus = () => status;
      for (const scope of ['', 'open']) expect((await block(scope)).block.includes(sentence)).toBe(shown);
    }
    // The last answer is kept for a slow server: for the operator's own session in one conversation, readable for the agent only.
    const kept = path.join(stateDir, 'state', 'last-wishes');
    const ask = (scope: string, topic: string) => request(app).get('/preferences/session-context').set({ ...headers(scope), 'X-Instar-Topic': topic });
    for (const [scope, topic] of [['owner', '7'], ['system', '7'], ['person-fern', '7'], ['', '7'], ['owner', 'x']]) await ask(scope, topic);
    expect(fs.readdirSync(kept)).toEqual(['owner-7.json']);
    expect(fs.statSync(path.join(kept, 'owner-7.json')).mode & 0o777).toBe(0o600);
    // The start script cannot prove whose session it is: the kept answer holds the learned wishes, never his sentences.
    const copy = JSON.parse(fs.readFileSync(path.join(kept, 'owner-7.json'), 'utf8'));
    expect(copy.block).toContain('Label every bag.');
    expect(copy.block).not.toContain('garden');
    expect(copy.block).toContain('are left out here');
    // A copy from before that rule is removed with the next answer.
    fs.writeFileSync(path.join(kept, 'owner-8.json'), JSON.stringify({ ...copy, reworded: undefined, block: sentence }));
    await block();
    expect(fs.readdirSync(kept)).toEqual(['owner-7.json']);
    // Only his own sentences and nothing learned: the copy still says that something is missing.
    const wishes = fs.readFileSync(path.join(stateDir, 'preferences.json'), 'utf8');
    fs.writeFileSync(path.join(stateDir, 'preferences.json'), JSON.stringify({ ...JSON.parse(wishes), preferences: [] }));
    expect((await ask('owner', '7')).body.block).toContain(sentence);
    const only = JSON.parse(fs.readFileSync(path.join(kept, 'owner-7.json'), 'utf8')).block;
    expect(only).toContain('are left out here');
    expect(only).not.toContain('garden');
    fs.writeFileSync(path.join(stateDir, 'preferences.json'), wishes);
    // The agent's own work without proof (a scheduled job) is told so; a stranger learns nothing of it.
    for (const [scope, told] of [['system', true], ['owner', true], ['person-fern', false], ['open', false], ['', false]] as const) {
      const text = (await request(app).get('/preferences/session-context').set({ ...auth(), ...(scope ? { 'X-Instar-Memory-Scope': scope } : {}) })).body.block;
      expect(text.includes('are left out here'), scope).toBe(told);
      expect(text).not.toContain('garden');
    }
    owner = 43;
    expect((await block()).block).not.toContain('garden');
    expect(fs.readdirSync(kept)).toEqual([]);
    owner = 42;
    fs.writeFileSync(rows, '[]');
    expect((await block()).block).not.toContain('operator-own-sentences');
  });

  it('the wishes said in the conversation that starts, to the Chief of Staff and in general stand first; without a conversation only the date counts', async () => {
    const prefs = new PreferencesManager(stateDir);
    const at = (day: number) => `2026-03-0${day}T10:00:00.000Z`; // long ago: not one of the last 14 days
    prefs.recordPreference({ learning: 'Said elsewhere.', dedupeKey: 'k:1', recordedAt: at(5), topicId: 9 });
    prefs.recordPreference({ learning: 'Said here.', dedupeKey: 'k:2', recordedAt: at(4), topicId: 7 });
    prefs.recordPreference({ learning: 'Said to the Chief.', dedupeKey: 'k:3', recordedAt: at(3), topicId: 1 });
    prefs.recordPreference({ learning: 'Said in general.', dedupeKey: 'k:4', recordedAt: at(2) });
    const ctx = ctxFor(stateDir, true);
    (ctx.state as unknown as { get: (key: string) => unknown }).get = (key) => (key === 'chief-of-staff-topic' ? 1 : null);
    const app = express();
    app.use(authMiddleware(AUTH_TOKEN));
    app.use('/', createRoutes(ctx));
    const said = async (topic?: string) => [...String((await request(app).get('/preferences/session-context').set({ ...auth(), ...(topic === undefined ? {} : { 'X-Instar-Topic': topic }) })).body.block).matchAll(/^  - Said ([a-zA-Z ]+)\./gm)].map((m) => m[1]);
    expect(await said('7')).toEqual(['here', 'to the Chief', 'in general', 'elsewhere']);
    expect(await said('9')).toEqual(['elsewhere', 'to the Chief', 'in general', 'here']);
    for (const none of [undefined, 'x', '0', '-7']) expect(await said(none)).toEqual(['elsewhere', 'here', 'to the Chief', 'in general']);
  });

  it('200 with { present: false } when enabled but no preferences exist', async () => {
    const app = appWith(stateDir, true);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.present).toBe(false);
    expect(res.body.block).toBe('');
    expect(res.body.count).toBe(0);
  });

  it('200 with a structured block when enabled + preferences exist', async () => {
    // Write a preference via the ONLY writer, then serve it through the route.
    new PreferencesManager(stateDir).recordPreference({
      learning: 'Lead with the one action, no preamble.',
      dedupeKey: 'user-preference:lead-action',
      confidence: 0.85,
    });

    const app = appWith(stateDir, true);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.present).toBe(true);
    expect(res.body.count).toBe(1);
    expect(res.body.block).toContain('Lead with the one action, no preamble.');
    expect(res.body.block).toContain("<auto-learned-preference src='correction-loop'>");
  });

  it('serves only learning + metadata — no raw extras (dedupeKey/provenance never leak)', async () => {
    new PreferencesManager(stateDir).recordPreference({
      learning: 'Plainer language, please.',
      dedupeKey: 'user-preference:secret-dedupe-marker',
      confidence: 0.7,
    });

    const app = appWith(stateDir, true);
    const res = await request(app).get('/preferences/session-context').set(auth());
    const serialized = JSON.stringify(res.body);
    expect(serialized).toContain('Plainer language, please.');
    // Internal dedupeKey must not appear anywhere in the served payload.
    expect(serialized).not.toContain('secret-dedupe-marker');
  });
});

// ───────────────────────────────────────────────────────────────────────────
// WS2.1 (multi-machine-replicated-store-foundation §7.2 + §15.1) — the FOUNDATION
// union path. When multiMachine.stateSync.preferences.enabled AND the union reader
// is wired, /preferences/session-context reads the no-clobber UNION; an OPEN
// concurrent conflict yields BOTH variants as advisory hints (it NEVER suppresses a
// usable hint). This is the Tier-2 HTTP proof of the §15.1 reconciliation.
// ───────────────────────────────────────────────────────────────────────────
describe('GET /preferences/session-context — WS2.1 foundation union path', () => {
  let tmpDir: string;
  let stateDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prefs-union-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/preferences-routes.test.ts:WS2.1' });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  async function unionApp(stateSyncEnabled: boolean, openConflict: boolean): Promise<express.Express> {
    const { ReplicatedKindRegistry } = await import('../../src/core/ReplicatedRecordEnvelope.js');
    const { ConflictStore } = await import('../../src/core/ConflictStore.js');
    const { DroppedOriginRegistry } = await import('../../src/core/RollbackUnmerge.js');
    const { ReplicatedStoreReader } = await import('../../src/core/ReplicatedStoreReader.js');
    const { PREF_KIND_REGISTRATION, prefTierOf, prefEntryToOriginRecord } = await import('../../src/core/PreferencesReplicatedStore.js');
    const { readUnion } = await import('../../src/core/UnionReader.js');
    void readUnion;

    const registry = new ReplicatedKindRegistry();
    registry.register(PREF_KIND_REGISTRATION);
    const dropped = new DroppedOriginRegistry({ stateDir });
    const conflictStore = new ConflictStore({ stateDir, now: () => new Date() });

    // Synthetic per-origin records: two origins, same dedupeKey.
    //  - openConflict: B is HLC-max but has NO observed witness of A ⇒ CONCURRENT
    //    ⇒ HIGH-impact append-both-and-flag (both variants survive).
    //  - clean chain: A is HLC-max (later recordedAt) AND observed=B.hlc, so A's
    //    author provably saw B ⇒ A is sequential-after B ⇒ A wins cleanly (no flag).
    const b = prefEntryToOriginRecord(
      { learning: 'be terse', provenance: 'correction-loop', dedupeKey: 'k', recordedAt: '2026-06-13T00:00:00.000Z', confidence: 0.7, dedupeCount: 1 },
      'mB',
    );
    const a = prefEntryToOriginRecord(
      { learning: 'plainer please', provenance: 'correction-loop', dedupeKey: 'k', recordedAt: openConflict ? '2026-06-12T23:00:00.000Z' : '2026-06-13T01:00:00.000Z', confidence: 0.9, dedupeCount: 2 },
      'mA',
    );
    // Clean chain: A (the HLC-max) witness-dominates B.
    if (!openConflict) a.envelope.observed = b.envelope.hlc;
    const records = [a, b];

    const reader = new ReplicatedStoreReader({
      registry,
      stores: { preferences: { enabled: stateSyncEnabled } },
      tierOf: prefTierOf,
      loadOriginRecords: (store, key) => (store === 'preferences' && key === 'k' ? records : []),
      listRecordKeys: (store) => (store === 'preferences' ? ['k'] : []),
      droppedOrigins: dropped,
      conflictStore,
    });

    const ctx = ctxFor(stateDir, true) as unknown as Record<string, unknown>;
    (ctx.config as Record<string, unknown>).multiMachine = { stateSync: { preferences: { enabled: stateSyncEnabled } } };
    ctx.preferencesUnionReader = reader;

    const app = express();
    app.use(express.json());
    app.use(authMiddleware(AUTH_TOKEN));
    app.use('/', createRoutes(ctx as unknown as RouteContext));
    return app;
  }

  it('200 + scope:mesh when stateSync.preferences.enabled and the union reader is wired (FEATURE IS ALIVE)', async () => {
    const app = await unionApp(true, false);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('mesh');
    expect(res.body.present).toBe(true);
    // A sequential-after B ⇒ the later writer (A) wins cleanly: exactly ONE hint,
    // and B's superseded variant does NOT appear (clean chain, no conflict flag).
    expect(res.body.count).toBe(1);
    expect(res.body.block).toContain('plainer please');
    expect(res.body.block).not.toContain('be terse');
  });

  it('an OPEN conflict injects BOTH variants over HTTP (the §15.1 advisory reconciliation, never suppressed)', async () => {
    const app = await unionApp(true, true);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.scope).toBe('mesh');
    expect(res.body.count).toBe(2);
    expect(res.body.block).toContain('plainer please');
    expect(res.body.block).toContain('be terse');
  });

  it('when stateSync.preferences is OFF, the route keeps the legacy own-only path (no scope:mesh from the union)', async () => {
    // stateSync off → the foundation branch is skipped; with no local prefs the
    // legacy own-only path returns present:false (byte-identical to before).
    const app = await unionApp(false, true);
    const res = await request(app).get('/preferences/session-context').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.scope).toBeUndefined(); // legacy path does not stamp scope:mesh
    expect(res.body.present).toBe(false);
  });
});
