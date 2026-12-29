import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationListPinStore } from '../../src/core/ConversationListPins.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import type { AppCreationContext } from '../../src/core/AppCreationContext.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { MobilePairingService, deviceAuthenticator, type MobilePairingDeps } from '../../src/server/mobilePairingRoutes.js';
import { createMobileConversationRouter } from '../../src/server/mobileConversationRoutes.js';
import { AppCreationHierarchyProjection, type CreationHierarchySource, type CreationHierarchyScope } from '../../src/server/appCreationHierarchy.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const HOST = 'hierarchy.example.dev';
const cleanups: Array<() => void> = [];
beforeAll(() => { ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.1976', null); });
afterAll(() => { for (const fn of cleanups.splice(0)) fn(); ProcessIntegrity.reset(); });
function setup(telegramAgentWork?: () => ((id: number, at: string | null) => boolean | 'human' | 'partial-agent') | null, human = false, leader = true, more: Record<string, unknown> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creation-http-'));
  const config = { projectName: 'hierarchy', projectDir: dir, stateDir: dir, port: 0, authToken: 'token', developmentAgent: true, sessions: {}, scheduler: {}, mobilePairing: { multiRoute: { enabled: false } }, threadline: { ownerName: 'Owner' } };
  const registry = new ConversationRegistry({ stateDir: dir, machineId: () => 'm1', isRecordingEnabled: () => true });
  const pairing = new MobilePairingService({ config: config as never, stateDir: dir, selfMachineId: 'm1', holdsLease: () => true, telegramOwnerId: () => 42, people: () => ({ getUser: (id: string) => id === 'member' ? { id, name: 'Member', telegramUserId: 99, permissions: ['user'] } : null }) } as MobilePairingDeps);
  pairing.nativeOn = true;
  const svc = new AppConversationService({ stateDir: dir, machineId: () => 'm1', registry, requests: pairing.chatRequests()!, holdsLease: () => true, ownerName: () => 'Owner', killSession: () => true, dispatch: () => async () => 'delivered' });
  pairing.useAppConversationStore(svc.store);
  const known = new Set(['telegram:7']);
  const unreadable = new Set<string>();
  let source: CreationHierarchySource = {
    version: 'initial', complete: true, parents: new Map(), confirmedProjects: new Set(), cardEvidence: [],
    resolveRef: (raw) => {
      const app = raw.startsWith('app:') ? raw.slice(4) : raw;
      if (svc.liveConversation(app)) return `app:${app}`;
      return known.has(raw) && !unreadable.has(raw) ? raw : null;
    },
  };
  const sourceReads = vi.fn(() => source);
  const projection = new AppCreationHierarchyProjection(svc.store, sourceReads);
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as unknown as { rawBody: Buffer }).rawBody = buf; } }));
  app.use(authMiddleware(() => 'token', 'hierarchy', undefined, deviceAuthenticator(pairing)));
  app.use(createMobileConversationRouter({ config: config as never, pairing, service: svc, listPins: new ConversationListPinStore({ stateDir: dir }), machineId: () => 'm1', creationHierarchySource: sourceReads, creationHierarchyProjection: projection, creationAuthorizationVersion: () => 'auth1', telegramAgentWork,
    telegramLeader: () => leader, telegramHuman: () => human,
    telegramHumanHistory: { has: () => false, remember: () => {} }, telegramTopics: () => [{ topicId: 7, topicName: 'Project', lastActivity: telegramAgentWork ? '2026-12-28T12:00:00.000Z' : null, lastPreview: null }], ...more }));
  const owner = makeDevice();
  const pending = pairing.devices.createPending({ deviceName: 'Owner device', publicKey: owner.publicKey, host: HOST, label: null });
  if (!pending.ok) throw new Error('setup failed');
  pairing.devices.applyConfirm(pending.device.id, { ok: true });
  const add = (context?: AppCreationContext, ownerPerson?: { machineId: string; userId: string }) => {
    const key = crypto.randomUUID();
    svc.store.append({ eventId: `create-${key}`, kind: 'created', conversationKey: key, title: 'Generated chat', at: new Date().toISOString(), machineId: 'm1', ...(context ? { creationContext: context } : {}), ...(ownerPerson ? { ownerPerson } : {}) });
    return key;
  };
  let stamp = Date.now();
  const sign = (method: 'GET' | 'POST', route: string, body?: unknown, device = owner, deviceId = pending.device.id) => {
    const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body)); const time = String(++stamp);
    const q = method === 'GET' ? request(app).get(route) : request(app).post(route).set('Content-Type', 'application/json');
    q.set('Host', HOST).set('X-Instar-Device', deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', device.sign(canonicalString(deviceId, HOST, method, route, time, raw)));
    return raw ? q.send(raw.toString()) : q;
  };
  const bearer = (route: string) => request(app).get(route).set('Authorization', 'Bearer token').set('X-Instar-AgentId', 'hierarchy');
  const scope = (key = 'bearer'): CreationHierarchyScope => ({ key, authorizationVersion: 'auth1', mayRead: (ref) => !!source.resolveRef(ref) && !unreadable.has(ref) });
  cleanups.push(() => { pairing.stop(); svc.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/app-creation-hierarchy.test.ts' }); });
  return { app, svc, pairing, projection, sourceReads, add, owner, ownerId: pending.device.id, sign, bearer, scope, unreadable, source: () => source, setSource: (next: CreationHierarchySource) => { source = next; } };
}
const sessionContext = (parent: string | null): AppCreationContext => ({ v: 1, source: { kind: 'session', requestId: 'fixture-session', originMachineId: 'm1' }, parentConversationKey: parent, parentBasis: 'explicit' });

describe('App creation parent metadata HTTP contract', () => {
  it('records authorized person parent intent durably and preserves completed/legacy request identity', async () => {
    const e = setup(); const parent = e.add(); const requestId = `${Date.now()}-${crypto.randomUUID()}`;
    const first = await e.sign('POST', '/mobile/conversations', { title: 'Child', requestId, parentConversationKey: parent });
    expect(first.status).toBe(200);
    const child = first.body.conversationKey;
    expect(e.svc.store.getCreationRecord(child)?.creationContext).toEqual({ v: 1, source: { kind: 'person' }, parentConversationKey: `app:${parent}`, parentBasis: 'explicit' });
    // Removal of current parent visibility cannot change a completed request's durable result.
    e.svc.applyDelete('test', 'remove-parent', parent);
    const replay = await e.sign('POST', '/mobile/conversations', { title: 'Child', requestId, parentConversationKey: `app:${parent}` });
    expect(replay.status).toBe(200); expect(replay.body).toEqual(first.body);
    expect((await e.sign('POST', '/mobile/conversations', { title: 'Child', requestId, parentConversationKey: null })).status).toBe(409);
    const root = await e.sign('POST', '/mobile/conversations', { title: 'Root', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(root.status).toBe(200);
    expect(e.svc.store.getCreationRecord(root.body.conversationKey)?.creationContext?.parentConversationKey).toBeNull();
  });
  it('refuses malformed or unavailable parent intent before creating any child', async () => {
    const e = setup(); const before = e.svc.store.listConversations().conversations.length;
    const bad = await e.sign('POST', '/mobile/conversations', { title: 'Child', requestId: `${Date.now()}-${crypto.randomUUID()}`, parentConversationKey: 'not-a-ref' });
    expect(bad.status).toBe(400);
    const absent = await e.sign('POST', '/mobile/conversations', { title: 'Child', requestId: `${Date.now()}-${crypto.randomUUID()}`, parentConversationKey: `app:${crypto.randomUUID()}` });
    expect(absent.status).toBe(404);
    expect(e.svc.store.listConversations().conversations).toHaveLength(before);
  });
  it('places the root and child on the first signed pool page without a second read', async () => {
    const e = setup();
    const root = e.add({ v: 1, source: { kind: 'person' }, parentConversationKey: null, parentBasis: 'explicit' });
    const child = e.add({ v: 1, source: { kind: 'person' }, parentConversationKey: `app:${root}`, parentBasis: 'explicit' });
    const first = await e.sign('GET', '/mobile/conversations?scope=pool&limit=50');
    expect(first.status).toBe(200);
    expect(first.body.conversations).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: root, hierarchyState: 'root', parentConversationKey: null }),
      expect.objectContaining({ id: child, hierarchyState: 'child', parentConversationKey: `app:${root}` }),
    ]));
  });

  it('adds owner metadata from local evidence and never emits raw context in event sync', async () => {
    const e = setup(); const key = e.add(sessionContext('telegram:7'));
    await e.projection.settled(e.scope()); await e.projection.settled(e.scope(`device:${e.ownerId}`));
    const listed = await e.sign('GET', '/mobile/conversations');
    expect(listed.status).toBe(200);
    expect(listed.body.conversations.find((r: { id: string }) => r.id === key)).toMatchObject({ hierarchyState: 'child', parentConversationKey: 'telegram:7', creationSource: { kind: 'session', evidence: 'created-event' } });
    const events = await e.sign('GET', `/mobile/chat/app/${key}/events`);
    expect(events.status).toBe(200);
    expect(events.body.events[0].creationContext).toBeUndefined();
    expect(events.body.events[0].sourceConversationKey).toBeUndefined();
  });
  it('only shares a human report on the peer read even when the project inventory is unavailable', async () => {
    const e = setup(() => () => true, true, false);
    e.setSource({ ...e.source(), complete: false });
    const path = '/mobile/conversations?limit=50';
    expect((await e.bearer(path)).body.conversations[0].agentWorkHuman).toBe(true);
    for (const answer of [await e.sign('GET', path), await e.bearer(path + '&reader=team%3Avisitor'), await e.bearer(path + '&scope=pool')]) {
      expect(answer.status).toBe(200);
      expect(JSON.stringify(answer.body)).not.toContain('agentWorkHuman');
      expect(answer.body.conversations[0].agentWorkOnly).toBeUndefined();
    }
  });

  it('marks an independently verified Telegram worker only while the project inventory is complete and excludes it', async () => {
    const matches = vi.fn((id: number, at: string | null) => id === 7 && at === '2026-12-28T12:00:00.000Z');
    const evidence = vi.fn(() => matches);
    const e = setup(evidence);
    const read = async () => {
      const result = await e.sign('GET', '/mobile/conversations?scope=pool');
      expect(result.status).toBe(200);
      expect(result.body.conversations).toHaveLength(1);
      return result.body.conversations[0];
    };
    expect(await read()).toMatchObject({ id: 7, platform: 'telegram', agentWorkOnly: true });
    expect(evidence).toHaveBeenCalledOnce();
    expect(matches).toHaveBeenCalledOnce();
    const standby = setup(() => () => true, false, false);
    expect((await standby.sign('GET', '/mobile/conversations?scope=pool')).body.conversations[0].agentWorkOnly).toBeUndefined();
    const partial = setup(() => () => 'partial-agent');
    expect((await partial.sign('GET', '/mobile/conversations?scope=pool')).body.conversations[0].agentWorkOnly).toBeUndefined();
    e.setSource({ ...e.source(), confirmedProjects: new Set(['telegram:7']) });
    expect((await read()).agentWorkOnly).toBeUndefined();
    e.setSource({ ...e.source(), complete: false, confirmedProjects: new Set() });
    expect((await read()).agentWorkOnly).toBeUndefined();
    e.setSource({ ...e.source(), complete: true });
    evidence.mockImplementationOnce(() => { throw new Error('topic history unavailable'); });
    expect((await read()).agentWorkOnly).toBeUndefined();
  });

  it('projects only independently readable agent histories and withdraws the hint on an older human message or question', async () => {
    const e = setup();
    const key = e.add(sessionContext('telegram:7'));
    const ask = e.add(sessionContext('telegram:7'));
    const hidden = e.add(sessionContext('telegram:7'));
    const line = (conversationKey: string, role: 'operator' | 'agent', text: string, at = '2026-12-28T12:00:00.000Z') =>
      e.svc.store.append({ conversationKey, kind: 'message', eventId: crypto.randomUUID(), messageId: crypto.randomUUID(), role, text, at, machineId: 'm1' });
    line(key, 'agent', 'The trail is clear.');
    line(ask, 'agent', 'Which trail?');
    line(ask, 'agent', 'Checking the map.');
    line(hidden, 'agent', 'Ready.');
    e.svc.store.hiddenConversationKeys = () => new Set([hidden]);
    const read = async () => (await e.sign('GET', '/mobile/conversations')).body.conversations as { id: string; agentWorkOnly?: boolean }[];
    const rows = await read();
    expect(rows.find(r => r.id === key)?.agentWorkOnly).toBe(true);
    expect(rows.find(r => r.id === ask)?.agentWorkOnly).toBeUndefined();
    expect(rows.find(r => r.id === hidden)).toBeUndefined();
    line(key, 'operator', 'The river trail.', '2026-12-27T01:00:00.000Z');
    expect((await read()).find(r => r.id === key)?.agentWorkOnly).toBeUndefined();
  });

  it('member readers receive neither hierarchy refs nor raw created-event metadata and cannot preview', async () => {
    const e = setup(); const key = e.add(sessionContext('telegram:7'), { machineId: 'm1', userId: 'member' });
    e.svc.store.append({ conversationKey: key, kind: 'message', eventId: crypto.randomUUID(), messageId: crypto.randomUUID(), role: 'agent', text: 'Ready.', at: new Date().toISOString(), machineId: 'm1' });
    const device = makeDevice(); const p = e.pairing.devices.createPending({ deviceName: 'Member', publicKey: device.publicKey, host: HOST, label: null, role: 'msp', userId: 'member' });
    if (!p.ok) throw new Error('setup failed'); e.pairing.devices.applyConfirm(p.device.id, { ok: true });
    const list = await e.sign('GET', '/mobile/conversations', undefined, device, p.device.id);
    expect(list.status).toBe(200);
    const row = list.body.conversations.find((r: { id: string }) => r.id === key);
    expect(row?.agentWorkOnly).toBeUndefined();
    expect(row).toBeTruthy(); expect(row.creationSource).toBeUndefined(); expect(row.parentConversationKey).toBeUndefined(); expect(row.hierarchyState).toBeUndefined();
    const events = await e.sign('GET', `/mobile/chat/app/${key}/events`, undefined, device, p.device.id);
    expect(events.status).toBe(200); expect(events.body.events[0].creationContext).toBeUndefined();
    expect((await e.sign('GET', '/mobile/conversations/parent-preview', undefined, device, p.device.id)).status).toBe(403);
  });
  it('serves a read-only owner preview independently of graph readiness and preserves explicit placement', async () => {
    const e = setup(); const key = e.add();
    e.setSource({ ...e.source(), cardEvidence: [{ conversationKey: key, cardId: 'wc_0123456789abcdef', creationContext: { v: 1, source: { kind: 'work-board-card', cardId: 'wc_0123456789abcdef', sourceConversationKey: 'telegram:7' } }, conflict: false }] });
    await e.projection.settled(e.scope()); await e.projection.settled(e.scope(`device:${e.ownerId}`));
    const append = vi.spyOn(e.svc.store, 'append'); const generation = e.svc.store.getCreationGeneration();
    const preview = await e.sign('GET', '/mobile/conversations/parent-preview');
    expect(preview.status).toBe(200); expect(preview.body).toMatchObject({ dryRun: true, canApply: false });
    expect(preview.body.rows.find((r: { conversationRef: string }) => r.conversationRef === `app:${key}`)).toMatchObject({ action: 'would-place', proposedParentConversationKey: 'telegram:7' });
    expect(append).not.toHaveBeenCalled(); expect(e.svc.store.getCreationGeneration()).toBe(generation);
    e.setSource({ ...e.source(), version: 'new-placement', parents: new Map([[`app:${key}`, null]]) });
    await e.projection.settled(e.scope());
    const updated = await e.bearer('/mobile/conversations/parent-preview');
    expect(updated.body.rows.find((r: { conversationRef: string }) => r.conversationRef === `app:${key}`)).toMatchObject({ action: 'keep-current', currentParentConversationKey: null });
  });
  it('a multirow warm list captures the placement source once per response', async () => {
    const e = setup(); for (let i = 0; i < 12; i++) e.add(sessionContext('telegram:7'));
    await e.projection.settled(e.scope()); e.sourceReads.mockClear();
    const response = await e.bearer('/mobile/conversations?limit=200');
    expect(response.status).toBe(200);
    expect(response.body.conversations.filter((row: { platform: string }) => row.platform === 'app')).toHaveLength(12);
    expect(e.sourceReads).toHaveBeenCalledTimes(1);
  });
  it('completed create retries recheck the current child audience and never resurrect deleted children', async () => {
    const e = setup(); const requestId = `${Date.now()}-${crypto.randomUUID()}`; const body = { title: 'Owner private chat', requestId };
    const created = await e.sign('POST', '/mobile/conversations', body); expect(created.status).toBe(200);
    e.pairing.devices.setPerson(e.ownerId, { role: 'msp', userId: 'member' });
    const denied = await e.sign('POST', '/mobile/conversations', body);
    expect(denied.status).toBe(404); expect(denied.body.conversationKey).toBeUndefined(); expect(denied.body.title).toBeUndefined();
    e.pairing.devices.setPerson(e.ownerId, { role: 'owner', userId: null });
    e.svc.applyDelete('test', 'delete-child', created.body.conversationKey);
    const deleted = await e.sign('POST', '/mobile/conversations', body);
    expect(deleted.status).toBe(404); expect(e.svc.liveConversation(created.body.conversationKey)).toBeFalsy();
  });
  it('invalid pages are refused and unauthenticated preview cannot reach the handler', async () => {
    const e = setup();
    expect((await request(e.app).get('/mobile/conversations/parent-preview')).status).toBe(401);
    expect((await e.bearer('/mobile/conversations/parent-preview?limit[]=3')).status).toBe(400);
    expect((await e.bearer('/mobile/conversations/parent-preview?cursor[]=x')).status).toBe(400);
  });
});

it('projects confirmed membership through readable ancestry independently of graph groups', async () => {
  const e = setup();
  const parent = e.add(sessionContext('telegram:7'));
  const child = e.add(sessionContext(`app:${parent}`));
  const ordinary = e.add();
  const internal = e.add(sessionContext(`app:${parent}`));
  e.svc.store.hiddenConversationKeys = () => new Set([internal]);
  e.setSource({ ...e.source(), version: 'confirmed-project', confirmedProjects: new Set(['telegram:7']),
    parents: new Map([[`app:${parent}`, 'telegram:7'], [`app:${child}`, `app:${parent}`]]) });
  const pin = await e.sign('POST', '/mobile/conversations/pins', { ref: `app:${child}`, pinned: true });
  expect(pin.status).toBe(200);
  const reply = await e.sign('GET', '/mobile/conversations');
  expect(reply.status).toBe(200);
  expect(reply.body.conversations).toEqual(expect.arrayContaining([
    expect.objectContaining({ platform: 'telegram', projectConversationKey: 'telegram:7' }),
    expect.objectContaining({ id: parent, projectConversationKey: 'telegram:7' }),
    expect.objectContaining({ id: child, projectConversationKey: 'telegram:7' }),
  ]));
  expect(reply.body.pinnedRows).toEqual([expect.objectContaining({ id: child, projectConversationKey: 'telegram:7' })]);
  const rows = reply.body.conversations as Array<{ id: string; projectConversationKey?: string }>;
  expect(rows.find((row) => row.id === ordinary)).toBeDefined();
  expect(rows.find((row) => row.id === ordinary)?.projectConversationKey).toBeUndefined();
  expect(rows.some((row) => row.id === internal)).toBe(false);
  e.setSource({ ...e.source(), version: 'incomplete-projects', complete: false });
  const partial = await e.sign('GET', '/mobile/conversations');
  expect(partial.status).toBe(200);
  expect(partial.body.conversations.every((row: { projectConversationKey?: string }) => row.projectConversationKey === undefined)).toBe(true);
});

/** Topics with the parent each one has in the tree record, and the project records of the Work page. */
function recordedList(parents: Record<number, number | string | null>, records: { keys: number[]; partOf?: Array<[number, number]> } | null,
  kinds: Record<number, string> = {}, more: Record<string, unknown> = {}) {
  const ids = Object.keys(parents).map(Number);
  const key = (at: number | string | null) => (typeof at === 'number' ? `telegram:${at}` : at);
  const tree = new Map(ids.map((id) => [`telegram:${id}`, key(parents[id])]));
  const recordedProjects = vi.fn(() => records && { keys: new Set(records.keys.map((id) => `telegram:${id}`)),
    partOf: new Map((records.partOf ?? []).map(([from, to]) => [`telegram:${from}`, `telegram:${to}`])) });
  const e = setup(undefined, false, true, {
    telegramTopics: () => ids.map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}`, lastActivity: null, lastPreview: null })),
    chiefOfStaff: () => ({ pinnedKey: null, parents: tree, importKinds: new Map(Object.entries(kinds).map(([id, kind]) => [`telegram:${id}`, kind])) }),
    recordedProjects, ...more });
  const app = e.source().resolveRef;
  e.setSource({ ...e.source(), version: 'recorded', parents: tree, resolveRef: (raw) => (tree.has(raw) ? raw : app(raw)) });
  const rows = async () => {
    const reply = await e.sign('GET', '/mobile/conversations?limit=200');
    expect(reply.status).toBe(200);
    return new Map((reply.body.conversations as Array<Record<string, unknown> & { id: number }>).map((row) => [row.id, row]));
  };
  return { e, tree, recordedProjects, rows };
}

it('a topic stands under the project the Work page records, also without a confirmed one', async () => {
  // 7 is a project with chat 8, and 9 below 8. 20 is a project inside 7, with chat 21. 30 goes on under 7, with chat 31. 40 is loose.
  const { e, rows, recordedProjects } = recordedList({ 7: null, 8: 7, 9: 8, 20: 7, 21: 20, 30: null, 31: 30, 40: null }, { keys: [7, 20, 30], partOf: [[30, 7]] });
  const projects = async () => Object.fromEntries([...(await rows())].map(([id, row]) => [id, row.projectConversationKey]));
  expect(await projects()).toEqual({ 7: 'telegram:7', 8: 'telegram:7', 9: 'telegram:7', 20: 'telegram:20', 21: 'telegram:20', 30: 'telegram:7', 31: 'telegram:7', 40: undefined });
  expect(recordedProjects).toHaveBeenCalledTimes(1);
  // A recorded project keeps its chats inside a confirmed one too.
  e.setSource({ ...e.source(), confirmedProjects: new Set(['telegram:7']) });
  expect(await projects()).toMatchObject({ 8: 'telegram:7', 20: 'telegram:20', 21: 'telegram:20', 31: 'telegram:7' });
  // A confirmed project keeps its own chats, whatever the records say.
  e.setSource({ ...e.source(), confirmedProjects: new Set(['telegram:20', 'telegram:30']) });
  expect(await projects()).toMatchObject({ 8: 'telegram:7', 20: 'telegram:20', 21: 'telegram:20', 30: 'telegram:30', 31: 'telegram:30' });
  // Records that cannot be read leave the confirmed projects alone.
  recordedProjects.mockReturnValue(null);
  expect(await projects()).toMatchObject({ 7: undefined, 8: undefined, 20: 'telegram:20', 21: 'telegram:20' });
  recordedProjects.mockImplementation(() => { throw new Error('unreadable'); });
  expect(await projects()).toMatchObject({ 8: undefined, 21: 'telegram:20' });
});

it('a chat that only another computer lists stands under its project too', async () => {
  const other = http.createServer((_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ownerProjectionVersion: 1, listCoverageComplete: true, nextCursor: null,
      conversations: [90, 91, 92].map((id) => ({ id, platform: 'telegram', title: null, lastActivity: null, lastPreview: null, projectConversationKey: 'telegram:92' })) }));
  });
  await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
  cleanups.push(() => { other.close(); });
  const { e, tree } = recordedList({ 7: null }, { keys: [7] }, {}, { pool: { config: { authToken: 'token' },
    resolvePeerUrls: () => [{ machineId: 'm2', url: `http://127.0.0.1:${(other.address() as { port: number }).port}`, kind: 'lan' }] } });
  const known = e.source().resolveRef;
  e.setSource({ ...e.source(), version: 'elsewhere', resolveRef: (raw) => (/^telegram:9/.test(raw) ? null : known(raw)) });
  tree.set('telegram:90', 'telegram:7').set('telegram:91', 'telegram:93').set('telegram:93', 'telegram:7'); // 93 is listed nowhere
  const { body } = await e.sign('GET', '/mobile/conversations?limit=200&scope=pool');
  expect(Object.fromEntries(body.conversations.map((row: { id: number; projectConversationKey?: string }) => [row.id, row.projectConversationKey])))
    .toEqual({ 7: 'telegram:7', 90: 'telegram:7', 91: undefined, 92: undefined });
});

it('names no parent the reader may not see, and gives a project to nobody but the owner', async () => {
  const { e, tree, rows } = recordedList({ 7: null, 8: 7, 9: null }, { keys: [7] });
  const hidden = e.add();
  tree.set('telegram:9', `app:${hidden}`);
  expect((await rows()).get(9)).toMatchObject({ parentConversationKey: `app:${hidden}` });
  e.svc.store.hiddenConversationKeys = () => new Set([hidden]);
  const seen = await rows();
  expect(seen.get(9)).toBeDefined();
  expect(seen.get(9)).not.toHaveProperty('parentConversationKey');
  expect(JSON.stringify([...seen.values()])).not.toContain(hidden);
  expect(seen.get(8)).toMatchObject({ parentConversationKey: 'telegram:7', projectConversationKey: 'telegram:7' });
  e.pairing.devices.setPerson(e.ownerId, { role: 'msp', userId: 'member' });
  const member = await e.sign('GET', '/mobile/conversations?limit=200');
  expect(member.status).toBe(200);
  expect(JSON.stringify(member.body)).not.toMatch(/projectConversationKey|parentConversationKey|importKind/);
});

it('marks a placed helper chat only with the proof that no person wrote in it, also on a pinned row', async () => {
  // 7 is a project with chat 8. The set of chats with a person's message is empty throughout: only the proof counts.
  const at = '2026-12-28T12:00:00.000Z';
  const proof: Record<number, boolean | 'human' | 'partial-agent'> = { 7: true, 8: true, 11: true, 12: true, 13: true };
  const { e } = recordedList({ 7: null, 8: 7, 11: null, 12: null, 13: null }, { keys: [7] },
    { 7: 'old', 8: 'helper', 11: 'handoff', 12: 'old', 13: 'secret' }, { telegramHuman: () => false, telegramAgentWork: () => (id: number) => proof[id],
      telegramTopics: () => Object.keys(proof).map((id) => ({ topicId: Number(id), topicName: `Invented topic ${id}`, lastActivity: at, lastPreview: null })) });
  expect((await e.sign('POST', '/mobile/conversations/pins', { ref: 'telegram:12', pinned: true })).status).toBe(200);
  const kinds = async () => {
    const { body } = await e.sign('GET', '/mobile/conversations?limit=200');
    const rows = body.conversations as Array<{ id: number; importKind?: string; agentWorkOnly?: true }>;
    expect(rows.filter((row) => row.importKind && !row.agentWorkOnly)).toEqual([]);
    return { ...Object.fromEntries(rows.map((row) => [row.id, row.importKind])), pin: body.pinnedRows.map((row: { importKind?: string }) => row.importKind ?? null) };
  };
  expect(await kinds()).toMatchObject({ 7: undefined, 8: undefined, 11: 'handoff', 12: 'old', 13: undefined });
  for (const unproven of ['human', 'partial-agent', false] as const) {
    proof[12] = unproven;
    expect(await kinds()).toMatchObject({ 11: 'handoff', 12: undefined, pin: [null] });
  }
});

it('a forwarded read for another reader carries nothing that is for the owner only', async () => {
  const at = '2026-12-28T12:00:00.000Z';
  const { e } = recordedList({ 7: null, 8: 7, 11: null }, { keys: [7] }, { 11: 'old' }, {
    telegramAgentWork: () => () => true, attentionTopics: () => ({ current: 11, earlier: [{ topicId: 8, evidence: 'invented' }] }),
    chiefOfStaff: () => ({ pinnedKey: 'telegram:7', parents: new Map([['telegram:7', null], ['telegram:8', 'telegram:7'], ['telegram:11', null]]), importKinds: new Map([['telegram:11', 'old']]) }),
    telegramTopics: () => [7, 8, 11].map((topicId) => ({ topicId, topicName: `Invented topic ${topicId}`, lastActivity: at, lastPreview: null })) });
  const child = e.add(sessionContext('telegram:7'));
  const fields = /projectConversationKey|parentConversationKey|importKind|agentWork|creationSource|hierarchyState|"pinned"|"attention"/;
  for (const reader of ['msp:m1:member', 'team:member']) {
    const other = await e.bearer(`/mobile/conversations?reader=${encodeURIComponent(reader)}`);
    expect(other.status).toBe(200);
    expect(other.body.conversations.map((row: { id: unknown }) => row.id)).toEqual(expect.arrayContaining([7, 8, 11, child]));
    expect(JSON.stringify(other.body)).not.toMatch(fields);
  }
  for (const query of ['', '?reader=owner']) {
    const own = await e.bearer(`/mobile/conversations${query}`);
    expect(own.body.conversations.find((row: { id: unknown }) => row.id === 8)).toMatchObject({ parentConversationKey: 'telegram:7', projectConversationKey: 'telegram:7' });
    expect(own.body).toMatchObject({ pinned: { id: 7 }, attention: { current: 'telegram:11' } });
  }
});
