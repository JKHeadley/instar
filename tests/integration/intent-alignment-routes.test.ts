/**
 * The read-only /intent routes over HTTP (docs/specs/user-intent-alignment.md §2 "Routes", §9, §11):
 * 503 while off; the owner (agent-wide) reader; a scoped session sees only its own conversation; a team member only
 * their own requests; a confined conversation never reaches an agent-wide reader; nothing is writable.
 * The REAL runtime (startUserIntentAlignment) behind the REAL route module; only the model is faked.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { mountIntentAlignmentRoutes } from '../../src/server/intentAlignmentRoutes.js';
import { startUserIntentAlignment, type IntentAlignmentRuntime } from '../../src/intentAlignment/runtime.js';
import { fromTelegram } from '../../src/intentAlignment/IntentCatchUp.js';
import { intentKeyVerbHandler, getIntentAlignmentRuntime } from '../../src/intentAlignment/runtime.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const message = (p: string): string => /<<<MESSAGE\n([\s\S]*?)\n>>>MESSAGE/.exec(p)?.[1] ?? '';

let dir: string; let rt: IntentAlignmentRuntime; let enabled = true; let dailyBudgetCents: number | undefined;
const readings: Array<{ model?: string; timeoutMs?: number }> = [];
const app = express();
app.use(express.json());

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-routes-'));
  const now = Date.now();
  rt = startUserIntentAlignment({
    now: () => now,
    config: { stateDir: dir, port: 1, authToken: 't', userIntentAlignment: {} },
    liveConfig: { get: <T,>(k: string, d: T) => (k === 'userIntentAlignment' ? ({ enabled, dailyBudgetCents } as unknown as T) : d) },
    machineId: 'm1',
    identity: { machineId: 'm1', ownerPersonKey: () => 'owner-p', deviceRecord: () => null, telegramOwnerId: () => 111, teamPersonForTelegramId: (id) => (id === 222 ? 'member-p' : null), slackOwnerId: () => null, teamPersonForSlackId: () => null },
    isConfined: (ck) => ck === 'telegram:99',
    intelligence: { evaluate: async (p: string, options: { model?: string; timeoutMs?: number }) => {
      readings.push(options);
      const t = message(p); return /thanks/i.test(t) ? '{"asks":[{"kind":"conversation","quotes":[]}]}' : JSON.stringify({ asks: [{ kind: 'new-request', quotes: [t.split('.')[0]], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] }); } } as never,
    sessions: () => [], timers: false,
  });
  const tg = (id: number, topic: number, user: number, text: string) => fromTelegram({ messageId: id, topicId: topic, text, fromUser: true, timestamp: new Date(Date.now() - 60_000 + id).toISOString(), telegramUserId: user, forwarded: false } as never)!;
  rt.intake.receipt(tg(1, 42, 111, 'Rename the Phones page to Devices'));
  rt.intake.receipt(tg(2, 77, 222, 'Add my calendar to the brief'));
  rt.intake.receipt(tg(3, 99, 111, 'Private ask in a confined room'));
  rt.intake.receipt(tg(4, 42, 111, 'thanks, that looks right'));
  await rt.intake.queue.drain();
  // Test stand-in for the server's auth layers: a scoped session or a team device, from headers.
  app.use((req, res, next) => {
    const place = req.get('x-test-place'); const aud = req.get('x-test-audience');
    if (place !== undefined) res.locals.memorySession = { placeKey: place, audience: { kind: aud ?? 'place' } };
    const person = req.get('x-test-person'); if (person !== undefined) (req as unknown as { instarDevicePerson: unknown }).instarDevicePerson = { role: req.get('x-test-role') ?? 'team', userId: person || null };
    next();
  });
  const router = express.Router();
  mountIntentAlignmentRoutes(router, () => rt);
  app.use(router);
});
afterAll(() => { rt.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/intent-alignment-routes.test.ts' }); });

const ids = (body: { requests: Array<{ id: string; conversationKey: string }> }) => body.requests.map((r) => r.conversationKey).sort();

describe('/intent routes', () => {
  it('gives the first reading a full minute on the capable tier for owners and members', () => {
    expect(readings.slice(0, 4)).toEqual(Array(4).fill(expect.objectContaining({ model: 'capable', timeoutMs: 60_000 })));
  });

  it('the owner (agent-wide) sees both people\'s requests but never the confined room', async () => {
    const r = await request(app).get('/intent/requests');
    expect(r.status).toBe(200);
    expect(ids(r.body)).toEqual(['telegram:42', 'telegram:77']);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('one request carries his words (unsealed) and its sources; a list never carries words', async () => {
    const list = await request(app).get('/intent/requests?conversation=telegram:42');
    expect(JSON.stringify(list.body)).not.toContain('Phones page');
    const id = list.body.requests[0].id;
    const one = await request(app).get(`/intent/requests/${id}`);
    expect(one.status).toBe(200);
    expect(one.body.request.sources[0].words.quotes).toEqual(['Rename the Phones page to Devices']);
  });

  it('a scoped session sees only its own conversation; another conversation\'s request is a 404', async () => {
    const own = await request(app).get('/intent/requests').set('x-test-place', 'telegram:topic:77');
    expect(ids(own.body)).toEqual(['telegram:77']);
    const ownerReq = (await request(app).get('/intent/requests?conversation=telegram:42')).body.requests[0].id;
    expect((await request(app).get(`/intent/requests/${ownerReq}`).set('x-test-place', 'telegram:topic:77')).status).toBe(404);
    expect((await request(app).get('/intent/requests/ir-doesnotexist').set('x-test-place', 'telegram:topic:77')).status).toBe(404);
    // An owner-audience session is agent-wide.
    expect(ids((await request(app).get('/intent/requests').set('x-test-place', '').set('x-test-audience', 'owner')).body)).toEqual(['telegram:42', 'telegram:77']);
  });

  it('the confined room is visible only from inside it', async () => {
    const inside = await request(app).get('/intent/requests').set('x-test-place', 'telegram:topic:99');
    expect(ids(inside.body)).toEqual(['telegram:99']);
  });

  it('a team member sees only their own requests', async () => {
    const r = await request(app).get('/intent/requests').set('x-test-person', 'member-p');
    expect(ids(r.body)).toEqual(['telegram:77']);
  });

  it('a device of any role other than the owner fails closed to its own person; the owner device is agent-wide', async () => {
    expect(ids((await request(app).get('/intent/requests').set('x-test-person', 'member-p').set('x-test-role', 'msp')).body)).toEqual(['telegram:77']);
    expect(ids((await request(app).get('/intent/requests').set('x-test-person', '').set('x-test-role', 'team')).body)).toEqual([]);
    expect(ids((await request(app).get('/intent/requests').set('x-test-person', 'owner-p').set('x-test-role', 'owner')).body)).toEqual(['telegram:42', 'telegram:77']);
  });

  it('includeMessages returns the owner\'s non-request messages for that conversation, to agent-wide readers only', async () => {
    const r = await request(app).get('/intent/requests?conversation=telegram:42&includeMessages=1');
    expect(r.body.messages.map((m: { text: string }) => m.text)).toEqual(['thanks, that looks right']);
    const scoped = await request(app).get('/intent/requests?conversation=telegram:42&includeMessages=1').set('x-test-place', 'telegram:topic:42');
    expect(scoped.body.messages).toBeUndefined();
  });

  it('watchlist and review/latest answer; a scoped reader gets no summary link', async () => {
    const w = await request(app).get('/intent/watchlist');
    expect(w.status).toBe(200);
    expect(w.body.items.some((i: { key: string }) => i.key === 'telegram:99')).toBe(false);
    await rt.review.run('full');
    const owner = await request(app).get('/intent/review/latest');
    expect(owner.body.full.ok).toBe(true);
    const log = fs.readFileSync(path.join(dir, 'logs', 'intent-alignment.jsonl'), 'utf8').trim().split('\n');
    expect(log).toHaveLength(1);
    expect(JSON.parse(log[0])).toEqual({ ts: expect.any(String), event: 'intent-review-pass', kind: 'full', ok: owner.body.full.ok });
    expect(owner.body.status.intake.receipted).toBe(4);
    const scoped = await request(app).get('/intent/review/latest').set('x-test-place', 'telegram:topic:42');
    expect(scoped.body.full.summaryUrl).toBeNull();
    expect(scoped.body.status).toBeUndefined();
  });

  it('a list that is cut says how many are missing, and "next" gives each of them once', async () => {
    const real = rt.store.fold(); const one = [...real.requests.values()].find((x) => x.places.includes('telegram:42'))!;
    const many = new Map(Array.from({ length: 504 }, (_, i) => [`ir-${i}`, { ...one, id: `ir-${i}`, rank: i, state: i < 502 ? 'open' as const : 'done' as const }]));
    const fold = vi.spyOn(rt.store, 'fold').mockReturnValue({ ...real, requests: many });
    try {
      const get = async (url: string) => (await request(app).get(url)).body as { count: number; requests: Array<{ id: string }>; notShown?: number; next?: string };
      const first = await get('/intent/requests?limit=5000');
      expect([first.count, first.requests.length, first.notShown]).toEqual([504, 500, 4]);
      const rest = await get(first.next!);
      expect(rest.requests.map((r) => r.id)).toEqual(['ir-500', 'ir-501', 'ir-502', 'ir-503']);
      expect(new Set([...first.requests, ...rest.requests].map((r) => r.id)).size).toBe(504);
      expect(Object.keys(rest).sort()).toEqual(['count', 'requests']);

      const usual = await get('/intent/requests?state=open');
      expect([usual.count, usual.requests.length, usual.notShown]).toEqual([502, 200, 302]);
      const second = await get(usual.next!);
      expect([second.count, second.requests[0].id, second.notShown]).toEqual([502, 'ir-200', 102]);

      const part = await get('/intent/requests?limit=0.5');
      expect([part.requests.length, part.notShown]).toEqual([1, 503]);
      expect(part.next).toContain('offset=1');
      // Somebody who may see none of them learns nothing of a rest.
      const other = await request(app).get('/intent/requests?limit=1').set('x-test-person', 'member-p');
      expect(other.body).toEqual({ count: 0, requests: [] });

      for (const bad of ['-1', '1.5', 'x', '']) expect((await request(app).get(`/intent/requests?offset=${bad}`)).status, bad).toBe(400);
    } finally { fold.mockRestore(); }
  });

  it('?waiting=1 gives the requests nobody has, the longest wait first, only to who may see them', async () => {
    const real = rt.store.fold(); const one = [...real.requests.values()].find((x) => x.places.includes('telegram:42'))!;
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const some = [['ir-new', { waits: { since: ago(1), listed: true }, rank: 1 }], ['ir-old', { waits: { since: ago(4), listed: true }, rank: 9 }], ['ir-once', { waits: { since: ago(1), listed: false } }], ['ir-carried', { waits: null }], ['ir-closed', { waits: { since: ago(5), listed: true }, state: 'done' }], ['ir-private', { waits: { since: ago(6), listed: true }, confined: true }]] as const;
    const fold = vi.spyOn(rt.store, 'fold').mockReturnValue({ ...real, requests: new Map(some.map(([id, over]) => [id, { ...one, state: 'open' as const, ...over, id }])) });
    try {
      const all = (await request(app).get('/intent/requests?waiting=1')).body;
      expect(all.requests.map((r: { id: string; waitsLate: boolean }) => [r.id, r.waitsLate])).toEqual([['ir-old', true], ['ir-new', false]]);
      expect((await request(app).get('/intent/requests?waiting=1&limit=1')).body.next).toContain('waiting=1');
      expect((await request(app).get('/intent/requests?waiting=1').set('x-test-person', 'member-p')).body).toEqual({ count: 0, requests: [] });
    } finally { fold.mockRestore(); }
  });

  it('a filed message is judged again on request, by an agent-wide reader only, and who may not see it learns nothing', async () => {
    const again = (body: object, headers: Record<string, string> = { 'x-instar-request': '1' }) => request(app).post('/intent/messages/judge-again').set(headers).send(body);
    const first = { conversationKey: 'telegram:42', messageId: 1 };
    expect((await again(first, {})).status).toBe(403);
    expect((await again({ conversationKey: 'telegram:42' })).status).toBe(400);
    const no = { status: 404, body: { error: 'not-found' } };
    expect(await again({ conversationKey: 'telegram:42', messageId: 987 })).toMatchObject(no);
    expect(await again({ conversationKey: 'telegram:99', messageId: 3 })).toMatchObject(no);
    expect(await again(first, { 'x-instar-request': '1', 'x-test-place': 'telegram:topic:42' })).toMatchObject(no);
    expect(await again(first, { 'x-instar-request': '1', 'x-test-person': 'member-p' })).toMatchObject(no);
    const before = (await request(app).get('/intent/requests?conversation=telegram:42')).body.requests.map((r: { id: string }) => r.id);
    expect(await again(first)).toMatchObject({ status: 202, body: { result: 'queued' } });
    await rt.intake.queue.drain();
    expect((await request(app).get('/intent/requests?conversation=telegram:42')).body.requests.map((r: { id: string }) => r.id)).toEqual(before);
    const one = await request(app).get(`/intent/requests/${before[0]}`);
    expect(one.body.request.sources[0].judgedBefore).toMatchObject([{ kinds: ['new-request'] }]);
  });

  it('reserves room for first readings without raising the daily limit', async () => {
    const ask = rt.review['s'].ask;
    const review = () => ask('Check the exhibit', 'frontier', 'intent-state');
    const first = () => ask('Read the request', 'frontier', 'intent-intake');
    const real = rt.store.fold();
    const spend = { ...real.spend[0]!, cents: 1851 };
    const fold = vi.spyOn(rt.store, 'fold').mockReturnValue({ ...real, spend: [spend] });
    try {
      dailyBudgetCents = 2000;
      expect(await Promise.allSettled([review()])).toMatchObject([{ status: 'rejected', reason: new Error('intent-budget-deferred') }]);
      await expect(first()).resolves.toEqual(expect.any(String));
      spend.cents = 2000;
      await expect(review()).rejects.toThrow('intent-budget-deferred');
      await expect(first()).rejects.toThrow('intent-budget-deferred');
      spend.cents = 1847;
      await expect(review()).resolves.toEqual(expect.any(String));
      dailyBudgetCents = 100;
      spend.cents = 87;
      await expect(review()).resolves.toEqual(expect.any(String));
      spend.cents++;
      await expect(review()).rejects.toThrow('intent-budget-deferred');
    } finally { fold.mockRestore(); dailyBudgetCents = undefined; }
  });

  it('nothing is writable', async () => {
    expect((await request(app).post('/intent/requests').send({})).status).toBe(404);
    expect((await request(app).patch('/intent/requests/x').send({ state: 'done' })).status).toBe(404);
  });

  it('switched off, every route answers 503 and names why', async () => {
    enabled = false;
    try {
      for (const p of ['/intent/requests', '/intent/requests/x', '/intent/watchlist', '/intent/review/latest']) {
        const r = await request(app).get(p);
        expect(r.status).toBe(503);
        expect(r.body.error).toBe('intent-alignment-off');
      }
      // Off stops every writer: the key verb neither stores nor serves.
      expect(getIntentAlignmentRuntime()).toBe(rt);
      expect(intentKeyVerbHandler({ type: 'intent-source-key', op: 'fetch', id: 'a'.repeat(40) }, 'm_peer')).toEqual({ ok: false, reason: 'intent-alignment-off' });
    } finally { enabled = true; }
  });
});
