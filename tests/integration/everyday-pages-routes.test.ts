/**
 * The dashboard's other pages on the sign-in the page already holds, through the REAL routes
 * (docs/specs/mobile-console-device-signin.md §3.3b): the everyday act goes through on the phone's sign-in and is written;
 * without a sign-in, or with one that ran out, nothing is written; what gives more, removes or was stopped for harm keeps
 * the PIN whatever the page holds. The bearer alone, which an agent has, opens none of it.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import { createSkillLearningRoutes } from '../../src/server/skillLearningRoutes.js';
import { MandateStore } from '../../src/coordination/MandateStore.js';
import { MandateGate } from '../../src/coordination/MandateGate.js';
import { MandateAudit } from '../../src/coordination/MandateAudit.js';
import { ConditionsRegistry } from '../../src/coordination/conditions.js';
import { AuthorizationRequestStore } from '../../src/core/AuthorizationRequestStore.js';
import { describeSubscriptionReloginConfig } from '../../src/core/SubscriptionReloginOperatorConfig.js';
import { featureEvidence } from '../../src/monitoring/FeatureEvidenceLog.js';
import { mountNotificationRoutes } from '../../src/server/notificationRoutes.js';
import { NotificationPreferences } from '../../src/messaging/NotificationPreferences.js';
import { registerEcosystemIdeaRoutes } from '../../src/server/ecosystemIdeaRoutes.js';
import { buildEcosystemIdeas } from '../../src/ecosystem/buildEcosystemIdeas.js';
import { mountProjectAppsRoutes } from '../../src/server/projectAppsRoutes.js';
import { registerLocalVerifyRoutes } from '../../src/localVerify/localVerifyRoutes.js';
import { registerLineStewardRoutes } from '../../src/localVerify/lineSteward/lineStewardRoutes.js';
import { GuardRegistry } from '../../src/monitoring/GuardRegistry.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { fakeSearch, scriptedCaller } from '../helpers/ecosystemFixture.js';

const PIN = '482913';
const TOKEN = 'page-token';
const GUARD = 'multiMachine.sessionPool.inboundQueue.enabled';
const bearer = { Authorization: `Bearer ${TOKEN}` };
const phone = { ...bearer, 'X-Instar-Everyday-Proof': 'phone-1' };
const unlocked = { ...bearer, 'X-Instar-Operator-Session': 'unlock-1' };
const old = { ...bearer, 'X-Instar-Everyday-Proof': 'gone' };
const proofs = {
  verifyDashboardOperatorSession: (t?: string) => t === 'unlock-1',
  verifyEverydayCardProof: (t: string, b: string) => t === 'phone-1' && b === TOKEN,
};
const dirs: string[] = []; const servers: http.Server[] = [];
afterAll(async () => {
  for (const s of servers) await new Promise((r) => s.close(r));
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/everyday-pages-routes.test.ts' });
});

function rig(checks = proofs) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-pages-')); dirs.push(dir);
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const sign = (c: string) => `proof::${c}`;
  const store = new MandateStore({ filePath: path.join(dir, 'mandates.json'), sign, verifySig: (c, s) => s === sign(c) });
  const audit = new MandateAudit({ filePath: path.join(dir, 'audit.jsonl') }); const conditions = new ConditionsRegistry();
  const asks = new AuthorizationRequestStore({ filePath: path.join(dir, 'asks.json') });
  const checkIns: unknown[] = []; const refused: string[] = []; const joined: string[] = [];
  const handshake = { listPendingAccepts: () => [], rejectFinish: (iid: string) => { refused.push(iid); return { ok: true }; }, approveFinish: (iid: string) => { joined.push(iid); return { ok: true }; } };
  const ctx = {
    config: { projectName: 'everyday', projectDir: dir, stateDir: dir, port: 0, authToken: TOKEN, dashboardPin: PIN, threadline: { verifiedPairing: { enabled: true } }, monitoring: {}, sessions: {}, scheduler: {} },
    stateDir: dir, startTime: new Date(), meshSelfId: 'm1',
    sessionManager: { listRunningSessions: () => [] }, state: { get: () => null, getJobState: () => null, getSession: () => null },
    guardRegistry: new GuardRegistry(),
    coordination: { store, gate: new MandateGate({ store, conditions, audit }), audit, conditions },
    authorizationRequests: { store: asks, enabled: true, machineId: 'm1', ownerDisplay: 'operator', carrierSelfFp: 'm1', resolvePrincipal: () => ({ name: 'Mia', registered: true }) },
    chiefOfStaffLoop: { checkIn: (x: unknown) => { checkIns.push(x); return { ok: true, lease: { live: true } }; } },
    pairingInvites: { flow: handshake, handshake, store: {}, events: new EventEmitter() },
    ...checks,
  } as never;
  const app = express(); app.use(express.json()); app.use(createRoutes(ctx));
  const slip = (action = 'sign-code-review') => store.issue({ scope: 'demo work', agents: ['fp-a', 'fp-b'], author: 'operator', authorities: [{ action, bounds: {} }], expiresAt: '2999-01-01T00:00:00Z' } as never).id;
  return { app, dir, store, checkIns, refused, joined, slip };
}

describe('permission slips and requests', () => {
  it('a restarted page accepts the original phone sign-in until the phone is removed', async () => {
    const { PhoneDesktopSessionStore } = await import('../../src/server/PhoneDesktopSessionStore.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-restore-'));
    dirs.push(dir);
    const boot = () => new PhoneDesktopSessionStore(Date.now, 900_000, 32, 0,
      { stateDir: dir, machine: 'fixture', pinMark: () => 'test-mark' });
    const issued = boot().issue('fixture-phone', TOKEN);
    const store = boot();
    let active = true;
    const r = rig({ ...proofs, verifyEverydayCardProof: (token, bearer) =>
      store.verify(token, id => active && id === 'fixture-phone', bearer) !== null });
    const end = (id: string) => request(r.app).post('/mandate/' + id + '/revoke')
      .set(bearer).set('X-Instar-Everyday-Proof', issued.token).send({ reason: 'finished' });
    await end(r.slip()).expect(200);
    active = false;
    const next = r.slip();
    await end(next).expect(401);
    expect(r.store.get(next)?.revoked ?? null).toBeNull();
    expect(boot().size()).toBe(0);
  });

  it('ending a slip and declining a request rest on the page\'s sign-in; without one, or with an old one, both stay as they are', async () => {
    const r = rig(); const id = r.slip();
    const ask = await request(r.app).post('/authorization-requests').set(bearer).send({ createdByAgent: 'demo', proposal: { floorAction: 'prod-deploy', grantedToSlackUserId: 'U0EXAMPLE01', durationMs: 3_600_000 } });
    expect(ask.status, JSON.stringify(ask.body)).toBe(201);
    const askId = ask.body.request.id as string;
    const end = (h: Record<string, string>) => request(r.app).post(`/mandate/${id}/revoke`).set(h).send({ reason: 'done' });
    const deny = (h: Record<string, string>) => request(r.app).post(`/authorization-requests/${askId}/deny`).set(h).send({ denyReason: 'not now' });
    for (const call of [end, deny]) {
      const bare = await call(bearer); expect(bare.status).toBe(403); expect(bare.body.proof).toBe('sign-in');
      const late = await call(old); expect(late.status).toBe(401); expect(late.body.error).toBe('operator-session-expired');
    }
    expect(r.store.get(id)?.revoked ?? null).toBeNull();
    expect((await end(phone)).status).toBe(200);
    expect(r.store.get(id)?.revoked).toBeTruthy();
    // Each way in once: the record names the one that was used.
    const next = async (n: number) => (await request(r.app).post('/authorization-requests').set(bearer).send({ createdByAgent: 'demo', proposal: { floorAction: 'prod-deploy', grantedToSlackUserId: `U0EXAMPLE0${n}`, durationMs: 3_600_000 } })).body.request.id as string;
    const seen = vi.spyOn(featureEvidence, 'record'); let id2 = askId; const ways: unknown[] = [];
    for (const [n, h, body] of [[2, phone, {}], [3, unlocked, {}], [4, bearer, { pin: PIN }]] as const) {
      expect((await request(r.app).post(`/authorization-requests/${id2}/deny`).set(h).send(body)).status).toBe(200);
      ways.push((seen.mock.calls.at(-1)![1] as { context?: { via?: string } }).context?.via); id2 = await next(n);
    }
    seen.mockRestore();
    expect(ways).toEqual(['phone-sign-in', 'dashboard-sign-in', 'dashboard-pin']);
  });

  it('approving a request, issuing a slip and ending one whose end signs an account out keep the PIN', async () => {
    const r = rig(); const id = r.slip('account-follow-me');
    for (const h of [phone, unlocked]) {
      const end = await request(r.app).post(`/mandate/${id}/revoke`).set(h).send({});
      expect(end.status).toBe(403); expect(end.body).toMatchObject({ proof: 'pin', why: 'removes' });
      expect((await request(r.app).post('/mandate/issue').set(h).send({ scope: 'x', agents: ['a', 'b'], authorities: [{ action: 'sign-code-review', bounds: {} }], expiresAt: '2999-01-01T00:00:00Z' })).status).toBe(403);
    }
    expect(r.store.get(id)?.revoked ?? null).toBeNull();
  });
});

describe('small daily answers', () => {
  it('"I am still around" counts on a tap with the page\'s sign-in, never on the bearer', async () => {
    const r = rig(); const tap = (h: Record<string, string>) => request(r.app).post('/chief-of-staff/check-in').set(h).send({});
    expect((await tap(bearer)).body.proof).toBe('sign-in');
    expect((await tap(old)).status).toBe(401);
    expect(r.checkIns).toEqual([]);
    expect((await tap(phone)).status).toBe(200);
    expect((await tap(unlocked)).status).toBe(200);
    expect(r.checkIns).toHaveLength(2);
  });

  it('"not them" at a pairing is a pure no: the sign-in is enough; letting the agent in keeps the PIN', async () => {
    const r = rig(); const iid = 'ab'.repeat(16);
    const tap = (verb: string, h: Record<string, string>) => request(r.app).post(`/threadline/pairing/invites/${iid}/${verb}`).set(h).send({});
    expect((await tap('not-them', bearer)).body.proof).toBe('sign-in');
    expect((await tap('not-them', old)).status).toBe(401);
    for (const h of [phone, unlocked]) expect((await tap('finish', h)).status).toBe(403);
    expect([r.refused, r.joined]).toEqual([[], []]);
    const no = await tap('not-them', phone); expect(no.status, JSON.stringify(no.body)).toBe(200);
    expect([r.refused, r.joined]).toEqual([[iid], []]);
  });

  it('ending an accepted risk is everyday, accepting one keeps the PIN', async () => {
    const r = rig(); const url = `/guards/${encodeURIComponent(GUARD)}/accept-fallback`;
    expect((await request(r.app).post(url).set(phone).send({ reason: 'x', owner: 'operator' })).status).toBe(403);
    expect((await request(r.app).post(url).set(bearer).send({ reason: 'x', owner: 'operator', pin: PIN })).status).toBe(200);
    expect((await request(r.app).delete(url).set(bearer).send({})).body.proof).toBe('sign-in');
    expect((await request(r.app).delete(url).set(phone).send({})).status).toBe(200);
  });

  it('machine care and automatic sign-in repair: the sign-in opens asking first, never unattended', async () => {
    const r = rig();
    const care = (h: Record<string, string>) => request(r.app).post('/machine-maintenance/skip').set(h).send({});
    expect((await care(bearer)).status).toBe(401);
    expect((await care(old)).status).toBe(401);
    expect([401, 403]).not.toContain((await care(phone)).status);
    const repair = (h: Record<string, string>, body: object) => request(r.app).post('/subscription-relogin/configure-pool').set(h).send({ targets: [], ...body });
    expect((await repair(phone, { mode: 'unattended' })).status).toBe(401);
    expect((await repair(phone, { action: 'finish-restart' })).status).toBe(401);
    expect([401, 403]).not.toContain((await repair(phone, { mode: 'approval' })).status);
    // Where repair is off, or only watches, "ask me first" would be more than before: the stored setting decides, and nothing is written.
    const block = (over: object) => ({ enabled: true, mode: 'unattended', dryRun: false, unattendedPolicy: { identities: [], minimumSuccessfulRepairs: 10, minimumEvidenceDays: 30 }, generation: 1, ...over });
    for (const stored of [undefined, block({ enabled: false }), block({ dryRun: true })]) {
      const config = JSON.stringify(stored ? { subscriptionPool: { assistedRelogin: stored } } : {}); fs.writeFileSync(path.join(r.dir, 'config.json'), config);
      const target = { machineId: 'm1', expectedRevision: describeSubscriptionReloginConfig(stored as never).revision, identities: [], minimumSuccessfulRepairs: 10, minimumEvidenceDays: 30 };
      expect((await repair(phone, { mode: 'approval', targets: [target] })).body.results).toMatchObject([{ ok: false, error: 'not-unattended' }]);
      expect(fs.readFileSync(path.join(r.dir, 'config.json'), 'utf8')).toBe(config);
    }
  });
});

describe('places where only the owner\'s no, or letting go on, is everyday', () => {
  it('a notification choice says which sign-in it rests on, and stays readable for a machine that does not know the new field', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-choice-')); dirs.push(root);
    const preferences = new NotificationPreferences({ root, self: () => 'm1', peers: () => [], apply: () => undefined, applyJob: () => undefined, send: async () => false });
    const app = express(); app.use(express.json()); const router = express.Router();
    mountNotificationRoutes(router, { config: { stateDir: root }, telegram: { selectivity: { preferences, categoryPushEnabled: () => false, isEnforcing: () => true } }, scheduler: { getJobs: () => [{ slug: 'demo', name: 'Demo' }], refreshJobs: () => undefined }, ...proofs } as never, () => false);
    app.use(router);
    const choose = (place: string, h: Record<string, string>) => request(app).post(`/notifications/${place}/push`).set(h).send({ enabled: true, confirmedBy: 'dashboard-pin' });
    const kept = () => JSON.parse(fs.readFileSync(path.join(root, 'state', 'notification-preferences.json'), 'utf8')).desired;
    try {
      for (const [place, key] of [['categories/job-status', 'job-status'], ['jobs/demo', 'job:demo']]) {
        expect((await choose(place, bearer)).status).toBe(400);
        expect((await choose(place, phone)).status).toBe(200);
        expect(kept()[key]).toMatchObject({ confirmedBy: 'dashboard-pin', signIn: 'phone' });
        expect((await choose(place, unlocked)).status).toBe(200);
        expect(kept()[key].signIn).toBeUndefined();
      }
    } finally { await preferences.close(); }
  });

  it('taking an app off a project, letting a helper machine count again, saying a machine out of the line was seen: with the sign-in, never on the bearer; connecting an app keeps the PIN', async () => {
    const { createPageGate } = await import('../../src/server/everydayPages.js'); // new here: loaded inside the case
    const did: string[] = []; const gate = createPageGate(proofs);
    const app = express(); app.use(express.json()); const router = express.Router();
    mountProjectAppsRoutes(router, {
      runtime: () => ({ answer: (_key: string, ref: string, answer: string, by: { via: string }) => { did.push(`${answer} ${ref} by ${by.via}`); return { ok: true }; } }),
      enabled: () => true, bearerOk: () => true, invalidateWork: () => undefined, log: () => undefined, opens: () => [],
      ownerProof: (req: express.Request, answer?: string) => (gate.signedIn(req, 'project.app', { answer }) ? { via: 'console' } : null),
    } as never);
    registerLocalVerifyRoutes(router, {
      service: () => ({ clearMainQuarantine: (id: string) => { did.push(`counts again ${id}`); return { cleared: true }; } }), lease: { holdsLease: () => true, holderMachineId: () => 'm_studio' },
      verifyOperatorSession: proofs.verifyDashboardOperatorSession, ownerSignedIn: (req: express.Request) => gate.signedIn(req, 'verify.peer-counts-again'),
    } as never);
    registerLineStewardRoutes(router, {
      steward: () => ({ ack: (id: string, by: string) => { did.push(`seen ${id} by ${by}`); return { ok: true }; } }), ownerSignedIn: (req: express.Request) => gate.signedIn(req, 'verify.out-of-line-seen'),
      verifyOperatorSession: proofs.verifyDashboardOperatorSession, keyLookup: null, registeredMachines: () => [], config: () => ({}), selfMachineId: 'm_studio',
    } as never);
    app.use(router);
    const acts = [
      ['/work/projects/telegram:7/apps/builtin:demo/answer', { answer: 'detach' }, 'detach builtin:demo by console'],
      ['/local-verify/peers/m_peer/main-quarantine/clear', {}, 'counts again m_peer'],
      ['/local-verify/out-of-line/m_peer/ack', {}, 'seen m_peer by person'],
    ] as const;
    for (const [url, body, done] of acts) {
      const send = (h: Record<string, string>) => request(app).post(url).set(h).send(body);
      for (const h of [bearer, old]) expect([401, 403], url).toContain((await send(h)).status);
      expect(did, url).toEqual([]);
      for (const h of [phone, unlocked]) expect((await send(h)).status, url).toBe(200);
      expect(did.splice(0), url).toEqual([done, done]);
    }
    expect((await request(app).post('/work/projects/telegram:7/apps/builtin:demo/answer').set(phone).send({ answer: 'attach' })).status).toBe(403);
    expect(did).toEqual([]);
  });
});

describe('learned skills', () => {
  function skills(over: { holderUrl?: string; harm?: boolean; unknown?: true } = {}) {
    const did: string[] = [];
    const sentinel = {
      status: () => ({ pending: [{ name: 'weekly-check', harmReason: over.harm ? 'it broke a list' : undefined, harmUnknown: over.unknown }], retired: [{ name: 'weekly-check', harm: over.harm === true }] }),
      skill: () => null,
      recordOperatorVerdict: (n: string, v: string) => { did.push(`${v} ${n}`); return { ok: true }; },
      confirmPending: async (n: string) => { did.push(`confirm ${n}`); return { ok: true }; },
      unlockSkill: async (n: string) => { did.push(`unlock ${n}`); return { ok: true }; },
      restoreSkill: async (n: string) => { did.push(`restore ${n}`); return { ok: true }; },
      retireAll: async () => { did.push('retire all'); return { ok: true, retired: [] }; },
    };
    const ctx = {
      config: { authToken: TOKEN, dashboardPin: PIN, port: 4042, monitoring: { skillLearning: { enabled: true } } }, meshSelfId: 'm_self', pinAttemptStore: null,
      machinePoolRegistry: { getCapacity: (id: string) => ({ nickname: id === 'm_self' ? 'Studio' : 'Laptop' }) },
      resolveRouterUrl: () => over.holderUrl ?? null, skillLearningSentinel: () => sentinel, ...proofs,
      ...(over.holderUrl ? { coordinator: { holdsLease: () => false, getSyncStatus: () => ({ leaseHolder: 'm_other' }) } } : {}),
    } as never;
    const app = express(); app.use(express.json()); app.use(createSkillLearningRoutes(ctx, { forwardTimeoutMs: 2_000 }));
    return { app, did, post: (p: string, h: Record<string, string>, body: object = {}) => request(app).post(`/skills/learned/${p}`).set(h).send(body) };
  }

  it('agreeing, disagreeing and unlocking one skill are everyday; the bearer alone can never agree for the owner', async () => {
    const s = skills();
    for (const [p, body] of [['proposals/weekly-check/agree', {}], ['proposals/weekly-check/disagree', { reason: 'other' }], ['weekly-check/unlock', {}]] as const) {
      const bare = await s.post(p, bearer, body); expect(bare.status, p).toBe(403); expect(bare.body.proof, p).toBe('sign-in');
      expect((await s.post(p, old, body)).status, p).toBe(401);
    }
    expect(s.did).toEqual([]);
    expect((await s.post('proposals/weekly-check/agree', phone)).status).toBe(200);
    expect((await s.post('proposals/weekly-check/disagree', phone, { reason: 'other' })).status).toBe(200);
    expect((await s.post('weekly-check/unlock', phone)).status).toBe(200);
    expect(s.did).toEqual(['agree weekly-check', 'disagree weekly-check', 'unlock weekly-check']);
  });

  it('a skill that was retired for harm, and retiring all of them, keep the PIN', async () => {
    const harmed = skills({ harm: true });
    for (const p of ['weekly-check/restore', 'pending/weekly-check/confirm']) {
      const r = await harmed.post(p, phone); expect(r.status, p).toBe(403); expect(r.body, p).toMatchObject({ proof: 'pin', why: 'harmed' });
    }
    for (const h of [phone, unlocked]) expect((await harmed.post('retire-all', h)).status).toBe(403);
    expect(harmed.did).toEqual([]);
    const unknown = await skills({ unknown: true }).post('pending/weekly-check/confirm', phone);
    expect(unknown.status).toBe(403); expect(unknown.body).toMatchObject({ proof: 'pin', why: 'harmed' });
    const fine = skills();
    expect((await fine.post('weekly-check/restore', phone)).status).toBe(200);
    expect((await fine.post('pending/weekly-check/confirm', phone)).status).toBe(200);
  });

  it('kept on another computer: the answer names it and is never passed on without a PIN; a computer that is off is said to be off', async () => {
    const seen: string[] = [];
    const other = http.createServer((q, a) => { seen.push(`${q.method} ${q.url}`); a.setHeader('Content-Type', 'application/json'); a.end('{"ok":true}'); });
    servers.push(other); await new Promise<void>((r) => other.listen(0, '127.0.0.1', () => r()));
    const up = skills({ holderUrl: `http://127.0.0.1:${(other.address() as AddressInfo).port}` });
    const told = await up.post('proposals/weekly-check/agree', phone);
    expect(told.status).toBe(409); expect(told.body).toMatchObject({ error: 'kept-elsewhere', computer: 'Laptop' });
    expect(seen).toEqual(['GET /health']);
    const down = await skills({ holderUrl: 'http://127.0.0.1:1' }).post('proposals/weekly-check/agree', phone);
    expect(down.status).toBe(503); expect(down.body).toMatchObject({ error: 'lease-holder-unreachable', computer: 'Laptop' });
    expect(up.did).toEqual([]);
  });
});

describe('ideas', () => {
  it('a no rests on the sign-in of the page; what allows more keeps the PIN, whatever the end of the request says', async () => {
    const { createPageGate } = await import('../../src/server/everydayPages.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'everyday-ideas-')); dirs.push(dir);
    const built = buildEcosystemIdeas({
      config: { stateDir: dir, developmentAgent: true } as never, machineId: () => 'm1', isHolder: () => true, holderName: () => 'Laptop', epoch: () => 0,
      raiseAttention: async () => undefined, closeAttention: async () => undefined, startSession: async () => undefined, sessionExists: async () => false,
      overrides: { search: fakeSearch(), callers: () => [scriptedCaller()], frameworkVersion: async () => '1', quotaUsedPercent: async () => 1 },
    });
    if ('unavailable' in built) throw new Error('unexpected');
    built.ledger.append('sighting', { ideaId: 'idea-1', sighting: { sightingId: 's1', project: 'o/p', commit: 'c1', claim: 'an idea', evidence: [{ path: 'a', startLine: 1, endLine: 2 }], excerpts: [{ path: 'a', text: 'x' }], maturity: 'in-code-untested', ageDays: 90, at: new Date().toISOString() } } as never, 0);
    const app = express(); app.use(express.json()); const router = express.Router();
    registerEcosystemIdeaRoutes(router, { ecosystem: () => built, pageGate: createPageGate(proofs),
      checkPin: (_q, a, o) => { a.status(403).json({ error: 'PIN required', ...o?.missing }); return false; } });
    app.use(router);
    const post = (to: string, h: Record<string, string>, body: object) => request(app).post(`/ecosystem-ideas/${to}`).set({ 'X-Instar-Request': '1', ...h }).send(body);
    const plan = async (body: object) => { const p = await post('plan', bearer, body); expect(p.status, JSON.stringify(p.body)).toBe(200); return { planId: p.body.planId, nonce: p.body.nonce }; };
    const decided = () => built.ledger.state().ideas.get('idea-1')?.decisions;
    const no = await plan({ action: 'decline', ideaId: 'idea-1' });
    const bare = await post('commit', bearer, no); expect(bare.status).toBe(403); expect(bare.body.proof).toBe('sign-in');
    expect((await post('commit', old, no)).status).toBe(401);
    expect(decided()).toEqual([]);
    expect((await post('commit', phone, no)).status).toBe(200);
    expect(decided()?.[0]).toMatchObject({ action: 'decline', by: 'operator' });
    const more = await plan({ action: 'exception', ideaId: 'idea-1', scope: 's', rollback: 'r', expiresAt: '2999-01-01', reviewAt: '2999-01-01' });
    const kept = await post('commit', phone, { ...more, action: 'decline' });
    expect(kept.status).toBe(403); expect(kept.body).toMatchObject({ proof: 'pin', why: 'gives-more' });
    expect(decided()).toHaveLength(1);
  });
});
