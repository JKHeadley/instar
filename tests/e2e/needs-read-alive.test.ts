/**
 * Feature-is-alive proof for the Needs-you read (docs/specs/work-front-doors.md decision 2, §7 stage 1):
 * an AgentServer booted on its production path and listening; the console (bearer) and an owner phone
 * (device signature, through its own device rule) both get the same answer, built over this server's own
 * loopback from Home's sources; a source that cannot be read is named instead of reading as zero; and a
 * synthetic need (an attention item raised for the owner) travels the real read and shows up.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import request from 'supertest';
import express from 'express';
import { mountNeedsRoutes } from '../../src/server/needsRoutes.js';
import type { OwnerNeedsWithdrawal } from '../../src/core/OwnerNeedsWithdrawal.js';
import { createPlacementExclusionGate, placementExclusionsPath } from '../../src/core/accountPlacementExclusions.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { LocalAttentionItems } from '../../src/core/LocalAttentionItems.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { buildInboxCatchUp } from '../../src/monitoring/contextLayers/inboxCatchUp.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';

const HOST = 'echo-needs-e2e.example.dev';
const servers: AgentServer[] = [];
const closers: Array<{ close(): void }> = [];
const dirs: string[] = [];

afterAll(async () => {
  for (const c of closers) c.close();
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/needs-read-alive.test.ts' });
});

async function boot(
  ownerNeedsCandidate?: ConstructorParameters<typeof AgentServer>[0]['ownerNeedsCandidate'],
  ownerNeedsWithdrawalJournalFor?: ConstructorParameters<typeof AgentServer>[0]['ownerNeedsWithdrawalJournalFor'],
  over: Record<string, unknown> = {},
  catchUpSetting: () => unknown = () => false,
  summarize: () => string = () => '',
) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'needs-e2e-'));
  dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  const config = {
    projectName: 'needs-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true,
    mobilePairing: { multiRoute: { enabled: false } },
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    ...over,
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  // Capacity is full, but this ordinary wait requires no person to intervene.
  sessionManager.getCachedRunningSessions = () => ({count:1,sessions:[]});
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  const inboxCatchUp = buildInboxCatchUp({
    config: config as never, setting: catchUpSetting, enqueue: (_lane, fn) => fn(new AbortController().signal),
    intelligence: { singleSubscription: true, evaluate: async () => summarize() },
  });
  const gate = createPlacementExclusionGate(stateDir);
  const server = new AgentServer({ config, ...{ ownerPlacementRead: gate.current }, sessionManager, state: new StateManager(stateDir), tunnel, ownerNeedsCandidate, ownerNeedsWithdrawalJournalFor, inboxCatchUp });
  servers.push(server);
  return { server, config, gate };
}

describe('Needs-you read — production wiring', () => {
  it('keeps Later on the real server and permits only a signed-in owner dashboard to change it', async () => {
    const pin = '424242';
    const { server, config } = await boot(undefined, undefined, { dashboardPin: pin });
    const app = server.getApp();
    const listener = app.listen(0);
    closers.push(listener);
    config.port = (listener.address() as { port: number }).port;
    const attention = new LocalAttentionItems(config.stateDir);
    expect(attention.raise({ id: 'garden', title: 'Choose a garden layout', summary: 'Pick a layout.',
      category: 'desktop', priority: 'HIGH', source: 'agent' })).toBe(true);
    const unlock = await request(app).post('/dashboard/unlock').send({ pin }).expect(200);
    const session = { Authorization: 'Bearer ' + unlock.body.token, 'X-Instar-Request': '1', 'X-Instar-Operator-Session': unlock.body.operatorSessionToken };
    const list = async (mode: string) => (await request(app).get('/needs?inbox=' + mode).set(session).expect(200)).body;
    const row = (await list('active')).items.find((r: {title:string}) => r.title.includes('garden'));
    expect(row?.reminder?.ref).toMatch(/^later:[a-f0-9]{64}$/);
    const change = { ...row.reminder, until: Date.now() + 3600000 };
    await request(app).post('/needs/reminder').set('Authorization', 'Bearer e2e-token').send(change).expect(403);
    const result = await request(app).post('/needs/reminder').set(session).send(change).expect(200);
    expect((await list('later')).items).toContainEqual(expect.objectContaining({ title: row.title }));
    const lookup = await request(app).get('/needs').query({ ref: row.linkRef }).set(session).expect(200);
    expect(lookup.body.request).toMatchObject({ state: 'open', item: { title: row.title, linkRef: row.linkRef } });
    await request(app).post('/needs/reminder').set(session).send({ ...result.body.reminder, until: null }).expect(200);
    expect((await list('active')).items).toContainEqual(expect.objectContaining({ title: row.title }));
  });

  it('is alive for the console and an owner phone, honest about what it could not check', async () => {
    let catchUpOn = true;
    let summaries = 0;
    const { server, config } = await boot(undefined, undefined, {}, () => catchUpOn, () => { summaries++; return 'The boots arrived.'; });
    const app = server.getApp();
    const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e');
    expect((await request(app).get('/needs')).status).toBe(401);

    // Real wiring: the route reads Home's sources over this server's own loopback.
    const listener = app.listen(0);
    closers.push(listener);
    config.port = (listener.address() as { port: number }).port;

    // Seed the production attention store before the first read populates the owner cache.
    const attention = new LocalAttentionItems(config.stateDir);
    for (let n = 1; n <= 105; n++) {
      expect(attention.raise({
        id: `desktop-${n}`, title: `Review desktop request ${n}`, summary: 'Review the request on the Desktop page.',
        category: 'desktop', priority: 'HIGH', source: 'agent',
      })).toBe(true);
    }

    const feature = 'SessionManager.verifyInjection.unsubmitted';
    const reporter = DegradationReporter.getInstance();
    const recentEvents = vi.spyOn(reporter, 'getRecentEvents').mockReturnValue([{
      timestamp: new Date().toISOString(),
      feature,
      primary: 'Submit the message',
      fallback: 'The background recovery check will try again',
      reason: 'The input is still at the prompt',
      impact: 'Message is still waiting',
      reported: false,
      alerted: false,
    }]);
    const [first, health] = await (async () => {
      try {
        return [await auth(request(app).get('/needs')), await auth(request(app).get('/mobile/health-issues'))];
      } finally {
        recentEvents.mockRestore();
      }
    })();
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toMatchObject({ schemaVersion: 1, viewer: { role: 'owner' }, agent: { name: 'needs-e2e' } });
    expect(Array.isArray(first.body.items)).toBe(true);
    expect(Array.isArray(first.body.sources)).toBe(true);
    // Every source this agent reads is accounted for: ok, off or named as could-not-check. Never silently absent.
    for (const s of first.body.sources) expect(['ok', 'off', 'failed']).toContain(s.state);
    expect(first.body.complete).toBe(first.body.couldNotCheck.length === 0);
    for (const s of first.body.sources.filter((x: { state: string }) => x.state === 'failed')) expect(first.body.couldNotCheck).toContain(s.label);
    expect(first.body.count === 0 && first.body.complete).toBe(first.body.items.length === 0 && first.body.couldNotCheck.length === 0);
    // A feature switched off on this agent (here: plan tracking and the blocker list) is off, never
    // "could not check", even when its 503 also says "not initialized".
    expect(first.body.couldNotCheck).not.toContain('plans');
    // Nor is a test line a new agent never had. Only the board is named: this test never starts it.
    expect(first.body.couldNotCheck).toEqual(['the work board']);
    expect(health.status).toBe(200);
    expect(health.body.issues).toContainEqual(expect.objectContaining({id:'health:sessions-full',requiresUserAction:false}));
    expect(health.body.issues).toContainEqual(expect.objectContaining({ id: feature, requiresUserAction: false }));
    expect(first.body.items.some((i: { id: string }) => i.id === `need:health:${feature}`)).toBe(false);
    expect(first.body.sources.find((s: {id:string}) => s.id === 'health').state).toBe('ok');
    expect(first.body.items.some((i: {title:string}) => i.title === 'All session slots are in use')).toBe(false);
    // Each thing once (work-board-cards-appear §3, amended 2026-11-18): an item that IS its card opens the card and
    // keeps its own conversation in alsoOpens, and no card stands behind two items.
    const cardIds: string[] = [];
    for (const i of first.body.items as Array<{ action: { kind: string; href?: string }; card?: { id: string }; alsoOpens?: { href: string } }>) {
      if (i.alsoOpens) { expect(i.action.href).toMatch(/^#\/work\/board\?card=wc_/); expect(i.alsoOpens.href).toMatch(/^#\/work\/chats\?c=/); }
      if (i.card) cardIds.push(i.card.id);
    }
    expect(new Set(cardIds).size).toBe(cardIds.length);

    // An owner phone, paired through the existing path, gets the same list through its own device rule.
    server.mobilePairing!.deps.fetchFn = (async (url: string) => {
      const u = new URL(url);
      const r = await request(app).get(u.pathname + u.search).set('Host', HOST);
      return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
    }) as unknown as typeof fetch;
    const dms: string[] = [];
    server.mobilePairing!.deps.ownerDM = async (text) => { dms.push(text); return 1; };
    server.mobilePairing!.deps.telegramOwnerPresent = () => true;
    let t = Date.now();
    const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
    expect(m.status).toBe(200);
    const dev = makeDevice();
    const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'e2e phone', devicePublicKey: dev.publicKey });
    expect(r.status).toBe(200);
    const deviceId = r.body.deviceId as string;
    const send = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      const time = String(++t);
      const sig = dev.sign(canonicalString(deviceId, HOST, method, p, time, raw));
      const q = method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json');
      q.set('X-Instar-Device', deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
      return raw ? q.send(raw.toString()) : q;
    };
    const code = /is (\d{3}) (\d{3})\./.exec(dms[dms.length - 1]!)!.slice(1).join('');
    expect((await send('POST', '/mobile/device/confirm', { code })).body.status).toBe('active');
    const phone = await send('GET', '/mobile/needs');
    expect(phone.status, JSON.stringify(phone.body)).toBe(200);
    expect(phone.body.viewer.role).toBe('owner');
    expect(phone.body.sources.find((s: {id:string}) => s.id === 'health').state).toBe('ok');
    expect(phone.body.items.some((i: {title:string}) => i.title === 'All session slots are in use')).toBe(false);
    expect(phone.body.sources.map((s: { id: string }) => s.id)).toEqual(first.body.sources.map((s: { id: string }) => s.id));
    // The phone still cannot reach the raw sources it was built from.
    expect((await send('GET', '/green-pr-automerge')).status).toBe(403);

    // Each caller obtains its own continuation through the public route and opens it
    // through the same authenticated entry point. The two pages cover every seeded need.
    for (const [firstPage, next] of [
      [first.body, (cursor: string) => auth(request(app).get('/needs?cursor=' + encodeURIComponent(cursor)))],
      [phone.body, (cursor: string) => send('GET', '/mobile/needs?cursor=' + encodeURIComponent(cursor))],
    ] as const) {
      expect(firstPage.items).toHaveLength(100);
      expect(firstPage.continuation.start).toBe(0);
      expect(typeof firstPage.continuation.nextCursor).toBe('string');
      const more = await next(firstPage.continuation.nextCursor);
      expect(more.status).toBe(200);
      expect(more.body.continuation.start).toBe(100);
      const all = [...firstPage.items, ...more.body.items];
      expect(new Set(all.map(i => i.id)).size).toBe(all.length);
      expect(all.filter(i => i.title.startsWith('Review desktop request '))).toHaveLength(105);
      const desktop = more.body.items.find((i: { title: string }) => i.title.startsWith('Review desktop request '));
      expect(desktop?.action).toMatchObject({ kind: 'href', href: expect.stringMatching(/^\/dashboard\/desktop\.html(?:\?|$)/) });
    }
    const trace = await auth(request(app).get('/health?requestStarts=1')).expect(200);
    const chiefReads = trace.body.requestStarts.entries.filter((entry: { route: string }) => entry.route === 'GET /chief-of-staff');
    expect(chiefReads).toEqual(expect.arrayContaining([
      expect.objectContaining({ origin: 'needs', outcome: 'finished', status: 503 }),
      expect.objectContaining({ origin: 'mobile-needs', outcome: 'finished', status: 503 }),
    ]));
    // The owner's phone puts a question off and takes that back; the browser's list follows at once. The agent's key may not.
    const { reminder, title } = (await send('GET', '/mobile/needs?inbox=active')).body.items.find((i: { reminder?: unknown }) => i.reminder);
    const later = async () => (await auth(request(app).get('/needs?inbox=later'))).body;
    const putOff = { ref: reminder.ref, changedMs: reminder.changedMs, until: Date.now() + 3600000 };
    expect((await auth(request(app).post('/mobile/needs/reminder')).send(putOff)).status).toBe(403);
    const saved = await send('POST', '/mobile/needs/reminder', putOff);
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect((await later()).items).toMatchObject([{ title }]);
    expect((await send('POST', '/mobile/needs/reminder', putOff)).status).toBe(409);
    expect((await send('POST', '/mobile/needs/reminder', { ...saved.body.reminder, until: null })).status).toBe(200);
    expect((await later()).inbox.later).toBe(0);
    // "Catch me up" from the phone, and its honest answer where the owner switched it off.
    const unread = { ref: 'app:trail', viewer: 'reader', start: { atMs: 1, id: 'out:1' }, end: 2, count: 1, rows: [{ atMs: 2, id: 'out:2', text: 'Your boots are here.' }] };
    const byKey = await auth(request(app).post('/mobile/inbox/summary')).send(unread);
    expect([byKey.status, byKey.body.error, summaries]).toEqual([403, 'owner-device-required', 0]);
    expect((await auth(request(app).post('/inbox/summary')).send(unread)).body).toEqual({ summary: 'The boots arrived.' });
    expect((await send('POST', '/mobile/inbox/summary', { ...unread, viewer: 'phone' })).body).toEqual({ summary: 'The boots arrived.' });
    expect(summaries).toBe(2);
    catchUpOn = false;
    expect((await send('POST', '/mobile/inbox/summary', unread)).status).toBe(503);
    // A closed item changes the current list before the owner's first-page cache expires.
    expect(attention.setStatus('desktop-1', 'DONE')).toBeDefined();
    const stale = await send('GET', '/mobile/needs?cursor=' + encodeURIComponent(phone.body.continuation.nextCursor));
    expect(stale.status).toBe(409);
    expect(stale.body.items).toBeUndefined();

    // The canary's synthetic row exists only for its own single-use nonce: a guessed one adds nothing.
    const guessed = await auth(request(app).get('/needs?canary=cguess'));
    expect(guessed.status).toBe(200);
    expect(guessed.body.items.some((i: { source: string }) => i.source === 'canary')).toBe(false);
    const canary = await auth(request(app).get('/needs/canary'));
    expect(canary.status).toBe(200);
    expect(canary.body).toHaveProperty('consecutiveMisses');
    // A phone cannot read the canary's state (device rule: not allowed).
    expect((await send('GET', '/needs/canary')).status).toBe(403);
  }, 60_000);
});

describe('Needs-you in-place action floor — dark runtime', () => {
  it('projects verified owner actions in place and leaves agent work out of owner counts', async () => {
    let ask = { project: 'telegram:123', bindingVersion: 'v1', episode: 'episode-1', requestVersion: 'r1' };
    const withdrawals = new Map<string, OwnerNeedsWithdrawal>();
    const { server, config } = await boot(item => {
      if (item.title === 'Disk cleanup is ready') {
        return { responsibility: 'agent', actions: [], handoffs: [] };
      }
      if (item.title === 'Update Instar on your phone') {
        return { responsibility: 'owner-required', ownerAction: 'physical', presentation: 'update-instar-phone', actions: [{ kind: 'instructions', template: 'update-instar-phone' }], handoffs: [],
          verifiesCurrentOwnerRequest: () => true,
          withdrawal: { ask, record: [...withdrawals.values()][0] ?? null } };
      }
      return undefined;
    }, async req => req.get('X-Test-Coordinator') === 'test' ? {
      withAskLock: (_project, run) => run({
        authority: () => ({ principal: 'coordinator', leaseEpoch: 1 }),
        activeAsk: () => ({ identity: ask, state: 'pending' }),
        findWithdrawal: key => withdrawals.get(key) ?? null,
        appendIfCurrent: async record => { withdrawals.set(record.key, record); return true; },
      }),
    } : null);
    const app = server.getApp();
    const listener = app.listen(0);
    closers.push(listener);
    config.port = (listener.address() as { port: number }).port;
    const ownerRead = () => request(app).get('/needs').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e');
    const baseline = await ownerRead().set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    const attention = new LocalAttentionItems(config.stateDir);
    for (const [id, title] of [['agent-cleanup', 'Disk cleanup is ready'], ['owner-phone-update', 'Update Instar on your phone']]) {
      expect(attention.raise({ id, title, summary: 'A test observation.', category: 'desktop', priority: 'HIGH', source: 'agent' })).toBe(true);
    }

    // needs-you-owner-source-adapters §1: an older client gets schema 1 (426 retired), with every real or unsure row.
    const older = await ownerRead().expect(200);
    expect(older.body.schemaVersion).toBe(1);
    expect(older.body.items.map((item: { title: string }) => item.title)).toEqual(expect.arrayContaining(['Update Instar on your phone']));
    const result = await ownerRead().set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(result.body.schemaVersion).toBe(2);
    expect(result.body.items).toEqual([expect.objectContaining({
      title: 'Update Instar on your phone', ownerAction: 'physical', action: { kind: 'instructions', steps: expect.arrayContaining(['Open Instar again.']) },
    })]);
    expect(result.body.count).toBe(1);
    expect(result.body.divertedCount).toBe(baseline.body.divertedCount + 1);
    expect(JSON.stringify(result.body.items)).not.toContain('#/');
    const retire = () => request(app).post('/needs/withdrawals').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e');
    await retire().send(ask).expect(403);
    for (let n = 0; n < 2; n++) await retire().set('X-Test-Coordinator', 'test').send(ask).expect(200);
    expect(withdrawals.size).toBe(1);
    const hidden = await ownerRead().set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(hidden.body.items).toEqual([]);
    ask = { ...ask, episode: 'episode-2' };
    const next = await ownerRead().set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(next.body.items.map((item: { title: string }) => item.title)).toEqual(['Update Instar on your phone']);
  });
});

describe('Needs-you on an ordinary agent — production wiring, no setting written', () => {
  it('keeps a verified automatic repair hidden when the next accounts request fails', async () => {
    const { server, config } = await boot(undefined, undefined, { developmentAgent: false });
    const app = server.getApp();
    const answers: Record<string, { status: number; body: unknown }> = {
      '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [{ id: 'n1', machineId: 'm1', title: 'Repair', category: 'subscription-relogin',
        status: 'OPEN', priority: 'HIGH', updatedAt: new Date().toISOString() }] } },
      '/subscription-relogin?scope=pool': { status: 200, body: { enabled: true, scope: 'pool', episodes: [], blockers: [],
        pool: { failed: [], blockersUnknown: [], episodesUnknown: [], configs: [{ machineId: 'm1', mode: 'unattended' }] } } },
      '/subscription-pool?scope=pool': { status: 200, body: { enabled: true, accounts: [{ id: 'a1', nickname: 'Example', framework: 'claude-code', status: 'active', loginCheck: 'missing',
        machineId: 'm1', machineNickname: 'Sample', identityDrifted: true, identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: new Date().toISOString() } }] } },
    };
    const listener = http.createServer((req, res) => {
      const a = answers[req.url ?? ''];
      if (!a) { app(req, res); return; }
      res.statusCode = a.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(a.body));
    }).listen(0, '127.0.0.1');
    closers.push(listener);
    await new Promise<void>((resolve) => (listener.listening ? resolve() : listener.once('listening', () => resolve())));
    config.port = (listener.address() as { port: number }).port;
    const result = await request(app).get('/needs').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e').expect(200);
    for (const id of ['attention', 'accounts']) {
      expect(result.body.sources).toContainEqual(expect.objectContaining({ id, state: 'ok' }));
      expect(result.body.items.some((item: { source: string }) => item.source === id)).toBe(false);
    }
    answers['/subscription-pool?scope=pool'] = { status: 500, body: {} };
    const later = await request(app).get('/needs').set('Authorization', 'Bearer e2e-token')
      .set('X-Instar-AgentId', 'needs-e2e').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(later.body.items.some((item: { title: string }) => item.title === 'Repair')).toBe(false);
    expect(later.body.couldNotCheck).toContain('the accounts on a machine with no name on file');

    // Remount with no in-process cache, pointing at the real server's state.
    const afterRestart = async () => {
      const fresh = express();
      fresh.locals.stateDir = config.stateDir;
      mountNeedsRoutes(fresh, {
        read: async p => answers[p] ?? { status: 503, body: {} },
        bearerOk: () => true, boardFor: () => ({ status: 503, body: {} }),
        agentName: () => 'needs-e2e', machineId: () => 'self', ownerCardCandidate: () => null,
      });
      const response = await request(fresh).get('/needs').set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
      return response.body.items.some((item: { title: string }) => item.title === 'Repair');
    };
    const file = path.join(config.stateDir, 'state', 'needs-automatic-repairs.json');
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    expect(await afterRestart()).toBe(false);
    expect(before).toBeTruthy();
    expect(JSON.parse(before)).toEqual({ m1: expect.any(Number) });
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
    const pool = '/subscription-pool?scope=pool';
    const [notice] = (answers['/attention?scope=pool&status=OPEN'].body as { items: Array<Record<string, unknown>> }).items;
    notice.conditionKey = 'subscription-relogin:a1:m1';
    answers[pool] = { status: 200, body: { enabled: true, accounts: [{ id: 'a1', nickname: 'Example', framework: 'claude-code',
      status: 'active', loginCheck: 'ok', machineId: 'm1', machineNickname: 'Sample' }] } };
    expect(await afterRestart()).toBe(false);
    delete notice.conditionKey;
    answers[pool] = { status: 200, body: { enabled: true, accounts: [] } };
    expect(await afterRestart()).toBe(true);
    answers[pool] = { status: 500, body: {} };
    expect(await afterRestart()).toBe(true);
    for (const saved of ['broken', JSON.stringify({ m1: Date.now() - 31 * 60_000 }), JSON.stringify({ m1: Date.now() + 60_000 })]) {
      fs.writeFileSync(file, saved);
      expect(await afterRestart()).toBe(true);
    }
  });

  it('filters by default and still shows a question, an approval and a sign-in; an unreadable source is named', async () => {
    const { server, config } = await boot(undefined, undefined, { developmentAgent: false });
    const app = server.getApp();
    // Real routes over the server's own loopback; only the reads this bare server has no store for are answered here.
    const answers: Record<string, { status: number; body: unknown }> = {
      '/authorization-requests?status=pending': { status: 200, body: { requests: [{ id: 'ar-1', status: 'pending', headline: 'Let the agent publish the test page.', reason: 'The page is ready.' }] } },
      '/subscription-pool?scope=pool': { status: 200, body: { enabled: true, accounts: [{ id: 'solo', nickname: 'Solo', email: 'solo@x.io', framework: 'claude-code', status: 'active', loginCheck: 'missing',
        machineId: 'm_self', machineNickname: 'Laptop', identityDrifted: true, identityDrift: { actualAccountId: 'missing-local-login', repairState: 'owner-relogin-required', detectedAt: new Date().toISOString() } }] } },
      '/docs/decisions/waiting': { status: 500, body: { error: 'test' } },
    };
    const listener = http.createServer((req, res) => {
      const a = answers[req.url ?? ''];
      if (!a) { app(req, res); return; }
      res.statusCode = a.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(a.body));
    }).listen(0, '127.0.0.1');
    closers.push(listener);
    await new Promise<void>((resolve) => (listener.listening ? resolve() : listener.once('listening', () => resolve())));
    config.port = (listener.address() as { port: number }).port;
    expect(new LocalAttentionItems(config.stateDir).raise({ id: 'ask-1', title: 'Choose the page colour', summary: 'Two colours are ready.', category: 'decision', priority: 'HIGH', source: 'agent' })).toBe(true);
    const read = () => request(app).get('/needs').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e');
    const older = (await read().expect(200)).body;
    const newer = (await read().set('X-Instar-Needs-Contract', 'in-place-v2').expect(200)).body;
    expect(older.schemaVersion).toBe(1);
    expect(newer.schemaVersion).toBe(2);
    for (const body of [older, newer]) {
      const sources = body.items.map((i: { source: string }) => i.source);
      expect(sources).toEqual(expect.arrayContaining(['attention', 'approvals', 'accounts']));
      expect(body.complete).toBe(false);
      expect(body.sources.find((s: { id: string }) => s.id === 'document-decisions').state).toBe('failed');
    }
  });
});

describe('Needs-you read-only replay — production wiring (needs-you-owner-source-adapters §9)', () => {
  it('is alive with the flag off, bearer only, and leaves the live list ungated', async () => {
    const { server, config } = await boot(undefined, undefined, { needsYou: { ownerAdmission: { enabled: false } } });
    const app = server.getApp();
    const listener = app.listen(0);
    closers.push(listener);
    config.port = (listener.address() as { port: number }).port;
    const bearer = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e');
    expect((await request(app).get('/needs/owner-admission/replay')).status).toBe(401);
    const r = await bearer(request(app).get('/needs/owner-admission/replay')).expect(200);
    // Built on the production path whatever the flag says (the provider is wired even with the flag off).
    expect(r.body).toMatchObject({ replay: true, flagOn: false, principal: 'no-device' });
    expect(Object.keys(r.body.projections).sort()).toEqual(['today', 'v1', 'v2']);
    expect(Array.isArray(r.body.rows)).toBe(true);
    // The live list stays schema 1 and ungated.
    const live = await bearer(request(app).get('/needs')).set('X-Instar-Needs-Contract', 'in-place-v2').expect(200);
    expect(live.body.schemaVersion).toBe(1);
  });
});

it('opens the matching repair directly from the owner list and rechecks hands-off marks on every read', async () => {
    const { signInRequestSummary } = await import('../../src/commands/server.js');
    const { subscriptionReloginConditionKey } = await import('../../src/core/SubscriptionReloginAttention.js');
    const key = subscriptionReloginConditionKey({ accountId: 'a1', machineId: 'm1' });
    const episode = { slowRetryCount: 0, state: 'suggested', failureClass: null } as const;
    const reminder = { account: 'garden@example.invalid', waitingSinceMs: Date.now() };
    const pending = { kind: 'pending' } as const;
    expect(signInRequestSummary).toBeTypeOf('function');
    expect(() => signInRequestSummary(pending, key, 'Codex', episode, 'approval')).toThrow('public-link-pending');
    expect(signInRequestSummary(pending, key, 'Codex', episode, reminder)).toBe('deferred');
    expect(signInRequestSummary(pending, key, 'Codex', episode, 'phone-tap')).not.toContain('http');

    const { server, config, gate } = await boot(undefined, undefined, { developmentAgent: false });
    const app = server.getApp();
    const answers: Record<string, { status: number; body: unknown }> = {
      '/attention?scope=pool&status=OPEN': { status: 200, body: { items: [{ id: 'n1', machineId: 'm1', title: 'Repair', conditionKey: 'subscription-relogin:a1:m1',
        summary: 'Open https://example.invalid/dashboard?tab=subscriptions to continue.', category: 'subscription-relogin',
        status: 'OPEN', priority: 'HIGH', updatedAt: new Date().toISOString() }] } },
    };
    const listener = http.createServer((req, res) => {
      const a = answers[req.url ?? ''];
      if (!a) { app(req, res); return; }
      res.statusCode = a.status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(a.body));
    }).listen(0, '127.0.0.1');
    closers.push(listener);
    await new Promise<void>((resolve) => (listener.listening ? resolve() : listener.once('listening', () => resolve())));
    config.port = (listener.address() as { port: number }).port;
    const result = await request(app).get('/needs').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e').expect(200);
    expect(result.body.items).toContainEqual(expect.objectContaining({
      source: 'attention', detail: 'Open Accounts to continue.',
      action: { kind: 'href', href: '#/capacity/accounts?s=needs&account=a1&machine=m1' },
    }));
    const origin = { kind: 'public', origin: 'https://garden.invalid' } as const;
    for (const kind of ['approval', reminder] as const) {
      const summary = signInRequestSummary(origin, key, 'Codex', episode, kind);
      expect(summary).toContain('Open this request');
      const url = summary.slice(summary.lastIndexOf(' ') + 1);
      expect(url).toMatch(/^https:\/\/garden\.invalid\/dashboard\/console\/#\/needs\?ref=[a-f0-9]{32}$/);
      const ref = url.split('?ref=')[1]!;
      const lookup = await request(app).get('/needs').query({ ref }).set('Authorization', 'Bearer e2e-token')
        .set('X-Instar-AgentId', 'needs-e2e').expect(200);
      expect(lookup.body.request).toMatchObject({ state: 'open', item: {
        linkRef: ref, action: { href: '#/capacity/accounts?s=needs&account=a1&machine=m1' },
      } });
    }
    const file = placementExclusionsPath(config.stateDir);
    const mark = { accountId: 'a1', scope: 'hands-off', source: { by: 'fixture', messageId: '42', quote: 'Leave the sample slot alone.' } };
    const write = (...entries: unknown[]) => fs.writeFileSync(file, JSON.stringify({ entries }));
    const visible = async () => {
      const answer = await request(app).get('/needs').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'needs-e2e').expect(200);
      return answer.body.items.some((item: { source: string; title: string }) => item.source === 'attention' && item.title === 'Repair');
    };
    fs.writeFileSync(file, '{');
    expect(await visible()).toBe(true);
    write(mark);
    expect(await visible()).toBe(false);
    fs.writeFileSync(file, '{');
    expect(gate.repairHold('a1')).toBe('hands-off');
    expect(await visible()).toBe(true);
    for (const invalid of [{ ...mark, source: undefined }, { ...mark, expires: new Date(0).toISOString() },
      { ...mark, scope: 'session-placement' }, { ...mark, accountId: 'a10' }]) {
      write(mark);
      expect(await visible()).toBe(false);
      write(invalid);
      expect(await visible()).toBe(true);
    }
    write(mark);
    expect(await visible()).toBe(false);
    write();
    expect(await visible()).toBe(true);
  });
