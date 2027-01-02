/**
 * The topic list and the newest page of a chat over all machines, when one machine is slow, silent or refuses:
 * the rows it gave last stand at once, are named as such, and are renewed in the background.
 */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { sendWithSteadyTag } from '../../src/server/conversationPeerPages.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ConversationPageCopies } from '../../src/server/conversationPageCopies.js';

type Row = Record<string, unknown>;
type Body = { topics?: Row[]; messages?: Row[]; pool: { failed: Array<{ machineId: string; error: string }>; waiting?: Array<{ machineId: string; state: string; rowsAt: string | null }>; readAgainMs?: number } };

const servers: http.Server[] = [];
const dirs: string[] = [];
afterEach(async () => { vi.useRealTimers(); for (const s of servers.splice(0)) { s.closeAllConnections(); await new Promise((r) => s.close(r)); } });
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/telegram-reads-silent-machine.test.ts' }); });

async function listen(app: http.RequestListener): Promise<string> {
  const s = http.createServer(app);
  servers.push(s);
  await new Promise<void>((r) => { s.listen(0, '127.0.0.1', () => r()); });
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

/** Another machine. `hold` keeps every answer back until release(). */
async function machine(machineId: string, first: { topics?: Row[]; serving?: boolean; messages?: Record<string, Row[]>; list?: Row[] } = {}) {
  const m = { machineId, url: '', topics: first.topics ?? [], serving: first.serving === true, messages: first.messages ?? {}, list: first.list ?? [], status: 200, working: false, delayMs: 0, hold: false, asked: [] as string[], release: () => { m.hold = false; for (const go of held.splice(0)) go(); } };
  const held: Array<() => void> = [];
  m.url = await listen((req, res) => {
    if (m.status === 0) { req.socket.destroy(); return; }
    m.asked.push(req.url!);
    const answer = () => {
      const chat = /^\/telegram\/topics\/(\d+)\/messages/.exec(req.url!);
      res.writeHead(m.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(m.status !== 200 ? { error: 'refused' } : req.url!.startsWith('/mobile/conversations?') ? { conversations: m.list, nextCursor: null, listCoverageComplete: true } : chat ? { ...(m.working ? { working: { v: 1, freshForMs: 10_000 } } : {}), messages: m.messages[chat[1]] ?? [], historyCursorVersion: 2 } : { topics: m.topics, serving: m.serving }));
    };
    if (m.hold) held.push(answer); else if (m.delayMs) setTimeout(answer, m.delayMs); else answer();
  });
  return m;
}
type Machine = Awaited<ReturnType<typeof machine>>;

async function here(machines: Machine[], own: { topics?: Row[]; holdsLease?: boolean; messages?: Row[]; copies?: string; holder?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'silent-machine-'));
  dirs.push(dir);
  const pool = [...machines];
  const app = express();
  app.use(createRoutes({
    sessionOwnershipRegistry: own.holder ? { ownerOf: () => own.holder } : undefined,
    chatCopies: own.copies ? new ConversationPageCopies(own.copies) : null,
    config: { projectName: 'echo', authToken: 'tok-1', stateDir: dir, projectDir: dir, port: 0, sessions: {} }, startTime: new Date(), scheduler: null, meshSelfId: 'm_here',
    machinePoolRegistry: { getCapacity: () => ({ nickname: 'Quiet', selfReportedLastSeen: new Date().toISOString() }), getCapacities: () => [] },
    resolvePeerUrls: () => pool.map(({ machineId, url }) => ({ machineId, url, kind: 'lan' })),
    telegramOrigin: { options: { bot: { chatId: '-1001' }, holdsLease: () => own.holdsLease === true }, attachSendPolicy: () => undefined },
    sessionManager: { listRunningSessions: () => [] }, state: { listSessions: () => [], getSession: () => null },
    telegram: { getAllTopicMappings: () => own.topics ?? [], getTopicHistory: () => own.messages ?? [], getTopicHistoryBefore: () => [] },
  } as unknown as RouteContext));
  const url = await listen(app);
  const read = async (p: string): Promise<{ body: Body; ms: number }> => {
    const from = performance.now();
    const r = await fetch(url + p);
    const body = await r.json() as Body;
    return { body, ms: performance.now() - from };
  };
  /** As an app that keeps its last answer: it sends that answer's ETag back. */
  const again = async (p: string, tag?: string): Promise<{ status: number; tag: string; body: Body | null }> => {
    const r = await fetch(url + p, { headers: { 'Cache-Control': 'max-age=0', ...(tag ? { 'If-None-Match': tag } : {}) } });
    const text = await r.text();
    return { status: r.status, tag: r.headers.get('etag')!, body: text ? JSON.parse(text) as Body : null };
  };
  return { pool, again, topics: (q = '') => read(`/telegram/topics?scope=pool${q}`), chat: (id: number, q = '', limit = 30) => read(`/telegram/topics/${id}/messages?scope=pool&limit=${limit}${q}`) };
}

const topic = (topicId: number, topicName: string) => ({ topicId, topicName, sessionName: null });
const nameOf = (b: Body, id: number) => b.topics!.find((t) => t.topicId === id)?.topicName;
const message = (messageId: number, text: string, minute: number) => ({ messageId, text, fromUser: true, timestamp: new Date(Date.UTC(2026, 0, 5, 9, minute)).toISOString() });
/**
 * A read that has to be quick, tried a second time with NEW machines when it was slow: a stop of the computer hits one
 * of the two, waiting for the silent machine both. On the same machines the second read would be quick in any case.
 */
const quicker = async <T extends { ms: number }>(attempt: () => Promise<T>): Promise<T> => {
  const first = await attempt();
  return first.ms < 1000 ? first : attempt();
};
const texts = (b: Body) => b.messages!.map((m) => m.text);
const until = async (ok: () => Promise<boolean>) => { for (let i = 0; i < 40; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error('never came'); };

describe('the topic list while a machine is silent', () => {
  it('keeps the names it gave last, at once, and takes the new ones when it is back', async () => {
    const { quiet, at, body, ms } = await quicker(async () => {
      const quiet = await machine('m_quiet', { topics: [topic(1234, 'Garden')] });
      const at = await here([quiet], { topics: [topic(42, 'Kitchen')] });
      expect((await at.topics('&waiting=1')).body.pool).toEqual({ failed: [], unresolved: [] });

      quiet.hold = true;
      quiet.topics = [topic(1234, 'Garden and shed')];
      await at.topics();
      return { quiet, at, ...await at.topics('&waiting=1') };
    });
    expect(ms).toBeLessThan(1000);
    expect(nameOf(body, 1234)).toBe('Garden');
    expect(nameOf(body, 42)).toBe('Kitchen');
    expect(body.pool.waiting).toEqual([{ machineId: 'm_quiet', state: 'answering', rowsAt: expect.any(String) }]);
    expect(body.pool.readAgainMs).toBeGreaterThan(0);
    // One request on its way, however often the list is read.
    expect(quiet.asked).toHaveLength(2);

    quiet.release();
    await until(async () => nameOf((await at.topics()).body, 1234) === 'Garden and shed');
    quiet.topics = []; // closed there: the new answer replaces the old one, it adds nothing to it
    await until(async () => nameOf((await at.topics()).body, 1234) === undefined);
  });

  it('names a machine whose rows are missing to an app that does not know the new field', async () => {
    const quiet = await machine('m_quiet');
    quiet.hold = true;
    const at = await here([quiet], { topics: [topic(42, 'Kitchen')] });
    const { body } = await at.topics();
    expect(nameOf(body, 42)).toBe('Kitchen');
    expect(body.pool.failed).toEqual([{ machineId: 'm_quiet', error: expect.any(String) }]);
    expect(body.pool).not.toHaveProperty('waiting');
  });

  it('waits as before for a machine that failed once and now needs a moment', async () => {
    const back = await machine('m_back', { topics: [topic(1234, 'Garden')] });
    const at = await here([back]);
    back.status = 503;
    await at.topics();
    back.status = 200;
    back.delayMs = 300;
    const { body } = await at.topics();
    expect(nameOf(body, 1234)).toBe('Garden');
    expect(body.pool.failed).toEqual([]);
  });

  it('names a late machine after a single silence and accepts its background reply', async () => {
    const back = await machine('m_back', { topics: [topic(1234, 'Garden')] });
    const at = await here([back]);
    back.status = 503;
    await at.topics();
    back.status = 200;
    back.delayMs = 900;
    const missing = await at.topics();
    expect(missing.body.topics).toEqual([]);
    expect(missing.body.pool.failed).toEqual([{ machineId: 'm_back', error: expect.any(String) }]);
    await until(async () => nameOf((await at.topics()).body, 1234) === 'Garden');
  });

  it('lets a slow machine be missing, by name, for one read after it failed twice', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const back = await machine('m_back', { topics: [topic(1234, 'Garden')] });
    const at = await here([back]);
    back.status = 503;
    await at.topics();
    await at.topics();
    vi.setSystemTime(Date.now() + 2_001); // the pause before a silent machine is asked again
    back.status = 200;
    back.delayMs = 650;
    const missing = await at.topics();
    expect(missing.body.topics).toEqual([]);
    expect(missing.body.pool.failed).toEqual([{ machineId: 'm_back', error: expect.any(String) }]);
    await until(async () => nameOf((await at.topics()).body, 1234) === 'Garden');
  });

  it('gives the name of the machine that serves Telegram, also from its last answer', async () => {
    const serving = await machine('m_serving', { topics: [topic(1234, 'New name')], serving: true });
    const standby = await machine('m_standby', { topics: [topic(1234, 'Old name')] });
    const at = await here([serving, standby]);
    await at.topics();
    serving.hold = true;
    expect(nameOf((await at.topics()).body, 1234)).toBe('New name');
  });

  it('does not let the last answer of a former serving machine beat this machine, which serves now', async () => {
    const own = { topics: [] as Row[], holdsLease: false };
    const former = await machine('m_former', { topics: [topic(1234, 'Old name')], serving: true });
    const at = await here([former], own);
    await at.topics();
    former.hold = true;
    own.topics = [topic(1234, 'New name')];
    own.holdsLease = true;
    expect(nameOf((await at.topics()).body, 1234)).toBe('New name');
  });

  it('forgets the names of a machine that refuses', async () => {
    const other = await machine('m_other', { topics: [topic(1234, 'Garden')] });
    const at = await here([other]);
    await at.topics();
    other.status = 401;
    const { body } = await at.topics('&waiting=1');
    expect(body.topics).toEqual([]);
    expect(body.pool.waiting).toEqual([{ machineId: 'm_other', state: 'failed', rowsAt: null }]);
  });
});

describe('the newest page of a chat while a machine is silent', () => {
  it('opens at once with the rows known last, and the message that lives only there comes with the next read', async () => {
    const { quiet, at, body, ms } = await quicker(async () => {
      const quiet = await machine('m_quiet', { messages: { 1234: [message(1, 'first', 1)] } });
      const at = await here([quiet], { messages: [message(2, 'mine', 2)] });
      await at.chat(1234);

      quiet.hold = true;
      quiet.messages[1234] = [message(1, 'first', 1), message(3, 'only there', 3)];
      await at.chat(1234);
      return { quiet, at, ...await at.chat(1234, '&waiting=1') };
    });
    expect(ms).toBeLessThan(1000);
    expect(texts(body)).toEqual(['first', 'mine']);
    // Named although its rows are here: an app replaces its screen by an answer that names nobody.
    expect(body.pool.failed).toEqual([{ machineId: 'm_quiet', error: expect.any(String) }]);
    expect(body.pool.waiting).toMatchObject([{ machineId: 'm_quiet', state: 'answering' }]);
    expect(body.pool.readAgainMs).toBeGreaterThan(0);

    quiet.release();
    await until(async () => texts((await at.chat(1234)).body).join() === 'first,mine,only there');
  });

  it('does not wait two seconds for a machine that answered last time and is late now', async () => {
    const { at, body, ms } = await quicker(async () => {
      const late = await machine('m_late', { messages: { 1234: [message(1, 'first', 1)] } });
      const at = await here([late]);
      await at.chat(1234);
      late.hold = true;
      return { at, ...await at.chat(1234, '&waiting=1') };
    });
    expect(ms).toBeLessThan(1500);
    expect(texts(body)).toEqual(['first']);
    expect(body.pool.waiting).toMatchObject([{ machineId: 'm_late', state: 'answering' }]);
    expect(body.pool.failed).toEqual([{ machineId: 'm_late', error: 'deadline' }]);
    // Another chat, without rows from before: the machine is named as late, and not as asleep.
    const other = (await at.chat(42, '&waiting=1')).body;
    expect(other.pool.waiting).toEqual([{ machineId: 'm_late', state: 'answering', rowsAt: null }]);
    expect(other.pool.asleepOrUnreachable).toEqual([]);
  });

  it('opens a chat for the first time without two seconds of standing still, names the late machine, and the next read has its messages', async () => {
    const { late, at, body, ms } = await quicker(async () => {
      const late = await machine('m_late', { messages: { 1234: [message(1, 'only there', 1)] } });
      const at = await here([late], { messages: [message(2, 'mine', 2)] });
      late.hold = true;
      return { late, at, ...await at.chat(1234, '&waiting=1') };
    });
    expect(ms).toBeLessThan(1500);
    expect(texts(body)).toEqual(['mine']);
    expect(body.pool.waiting).toEqual([{ machineId: 'm_late', state: 'answering', rowsAt: null }]);
    expect(body.pool.readAgainMs).toBeGreaterThan(0);
    late.hold = false;
    late.release();
    await until(async () => texts((await at.chat(1234, '&waiting=1')).body).join() === 'only there,mine');
  });

  it('keeps the normal wait for an app that does not say that it asks again', async () => {
    const slow = await machine('m_slow', { messages: { 1234: [message(1, 'only there', 1)] } });
    const at = await here([slow]);
    slow.delayMs = 1100;
    const { body } = await at.chat(1234);
    expect(texts(body)).toEqual(['only there']);
    expect(body.pool.failed).toEqual([]);
  });

  it('waits for a machine that is only busy, so its newest message is there and nobody is named', async () => {
    const busy = await machine('m_busy', { messages: { 1234: [message(1, 'first', 1)] } });
    const at = await here([busy]);
    await at.chat(1234);
    busy.messages[1234].push(message(3, 'new there', 3));
    busy.delayMs = 200;
    const { body } = await at.chat(1234);
    expect(texts(body)).toEqual(['first', 'new there']);
    expect(body.pool.failed).toEqual([]);
  });

  it('asks the machine itself for older rows, and never answers those from memory', async () => {
    const other = await machine('m_other', { messages: { 1234: [message(1, 'first', 1)] } });
    const at = await here([other]);
    await at.chat(1234);
    other.status = 503;
    const { body } = await at.chat(1234, `&before=${Date.UTC(2026, 0, 5, 10)}`);
    expect(body.messages).toEqual([]);
    expect(body.pool.failed).toEqual([{ machineId: 'm_other', error: 'HTTP 503' }]);
  });

  it('keeps the 32 pages used last, and no more', async () => {
    const other = await machine('m_other', { messages: Object.fromEntries(Array.from({ length: 33 }, (_, i) => [i + 1, [message(i + 1, `chat ${i + 1}`, i + 1)]])) });
    const at = await here([other]);
    for (let id = 1; id <= 33; id++) await at.chat(id);
    other.status = 503;
    expect(texts((await at.chat(33)).body)).toEqual(['chat 33']);
    expect(texts((await at.chat(1)).body)).toEqual([]);
  });

  it('leaves out the rows of a machine that is no longer one of ours', async () => {
    const other = await machine('m_other', { messages: { 1234: [message(1, 'first', 1)] } });
    const at = await here([other]);
    await at.chat(1234);
    at.pool.length = 0;
    expect((await at.chat(1234)).body.messages).toEqual([]);
    at.pool.push(other);
    other.status = 503;
    expect((await at.chat(1234)).body.messages).toEqual([]);
  });
});

describe('an app that sends back the ETag of its last answer', () => {
  const LIST = '/telegram/topics?scope=pool&waiting=1';
  const CHAT = '/telegram/topics/1234/messages?scope=pool&limit=30&waiting=1';
  const rowsAt = (r: { body: Body | null }) => r.body!.pool.waiting![0].rowsAt;

  it.each([['the topic list', LIST], ['the newest page of a chat', CHAT]])('%s is not sent again when only a clock time of a silent machine is new', async (_name, path) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const quiet = await machine('m_quiet', { topics: [topic(1234, 'Garden')], messages: { 1234: [message(1, 'first', 1)] } });
    const at = await here([quiet], { messages: [message(2, 'mine', 2)] });
    await at.again(path);
    quiet.status = 0;
    const before = await at.again(path);
    expect(before.body!.pool.waiting).toEqual([{ machineId: 'm_quiet', state: 'failed', rowsAt: expect.any(String) }]);
    // It answers once more with the same rows and is silent again: the kept rows are younger, nothing else is new.
    vi.setSystemTime(Date.now() + 60_000);
    quiet.status = 200;
    await until(async () => !(await at.again(path)).body!.pool.waiting);
    quiet.status = 0;
    const after = await at.again(path);
    expect(after.status).toBe(200);
    expect(rowsAt(after)).not.toBe(rowsAt(before));
    expect(await at.again(path, before.tag)).toMatchObject({ status: 304, body: null });
  });

  it('gets the whole answer for a new message, and when a machine drops out or comes back', async () => {
    const own = { messages: [message(2, 'mine', 2)] };
    const quiet = await machine('m_quiet', { messages: { 1234: [message(1, 'first', 1)] } });
    const at = await here([quiet], own);
    const all = await at.again(CHAT);
    expect((await at.again(CHAT, all.tag)).status).toBe(304);
    quiet.status = 0;
    const out = await at.again(CHAT, all.tag);
    expect(out).toMatchObject({ status: 200, body: { pool: { waiting: [{ machineId: 'm_quiet', state: 'failed' }] } } });
    own.messages.push(message(3, 'new', 3));
    const more = await at.again(CHAT, out.tag);
    expect(more.status).toBe(200);
    expect(texts(more.body!)).toEqual(['first', 'mine', 'new']);
    quiet.status = 200;
    await until(async () => { const back = await at.again(CHAT, more.tag); return back.status === 200 && !back.body!.pool.waiting; });
  });

  it('gets the whole answer when a machine has kept rows for the first time, although they are none', async () => {
    const quiet = await machine('m_quiet');
    const at = await here([quiet], { messages: [message(2, 'mine', 2)] });
    quiet.status = 0;
    const none = await at.again(CHAT);
    expect(rowsAt(none)).toBeNull();
    quiet.status = 200;
    await at.again(CHAT);
    quiet.status = 0;
    const kept = await at.again(CHAT, none.tag);
    expect(kept.status).toBe(200);
    expect(rowsAt(kept)).toEqual(expect.any(String));
  });

  it('reads one machine alone as before', async () => {
    const at = await here([], { messages: [message(2, 'mine', 2)] });
    const alone = '/telegram/topics/1234/messages?limit=30';
    const first = await at.again(alone);
    expect(texts(first.body!)).toEqual(['mine']);
    expect((await at.again(alone, first.tag)).status).toBe(304);
  });

  it.each([['the topic list', LIST], ['the newest page of a chat', CHAT]])('%s is not sent again when a machine is only slow for a moment', async (_name, path) => {
    // The first of two others is the slow one: its place in the order of answers moves.
    const slow = await machine('m_a_slow', { topics: [topic(1234, 'Garden')], messages: { 1234: [message(1, 'first', 1)] } });
    const quick = await machine('m_b_quick', { topics: [topic(1235, 'Kitchen')], messages: { 1234: [message(3, 'third', 3)] } });
    const own = { topics: [topic(1236, 'Roof')], messages: [message(2, 'mine', 2)] };
    const at = await here([slow, quick], own);
    const all = await at.again(path);
    expect(all.body!.pool).not.toHaveProperty('waiting');
    slow.hold = true;
    expect((await at.again(path)).body!.pool.waiting).toEqual([{ machineId: 'm_a_slow', state: 'answering', rowsAt: expect.any(String) }]);
    expect(await at.again(path, all.tag)).toMatchObject({ status: 304, tag: all.tag });
    // Something new comes whole, also while that machine is still answering.
    own.topics.push(topic(1237, 'Cellar'));
    own.messages.push(message(4, 'news', 4));
    const news = await at.again(path, all.tag);
    expect(news).toMatchObject({ status: 200, body: { pool: { waiting: [{ state: 'answering' }] } } });
    expect(JSON.stringify(news.body)).toContain(path === LIST ? 'Cellar' : 'news');
    slow.release();
    await until(async () => !(await at.again(path)).body!.pool.waiting);
    const back = await at.again(path);
    // It drops out: whole, so the app can say so. It answers again without this reader, and is late at the next read: nothing new.
    slow.status = 0;
    const out = await at.again(path, back.tag);
    expect(out).toMatchObject({ status: 200, body: { pool: { waiting: [{ machineId: 'm_a_slow', state: 'failed' }] } } });
    slow.status = 200;
    await until(async () => !(await at.again(path)).body!.pool.waiting);
    slow.hold = true;
    expect((await at.again(path)).body!.pool.waiting).toMatchObject([{ state: 'answering' }]);
    expect((await at.again(path, out.tag)).status).toBe(304);
  });

  it('takes a late machine as nothing new only while its rows are there, and lends no ETag to a whole answer', async () => {
    type Pool = Parameters<typeof sendWithSteadyTag>[1]['pool'];
    const late = (machineId: string, state: 'answering' | 'failed' = 'answering', rowsAt: string | null = '2026-01-05T09:00:00.000Z') => ({ machineId, state, rowsAt });
    let pool: Pool = {};
    const app = express();
    app.get('/', (_req, res) => sendWithSteadyTag(res, { messages: ['shared'], pool }));
    const url = await listen(app);
    const read = async (now: Pool, tag = '', cache = 'max-age=0') => {
      pool = now;
      const r = await fetch(url, { headers: { 'Cache-Control': cache, 'If-None-Match': tag } });
      await r.text();
      return { status: r.status, tag: r.headers.get('etag')! };
    };
    const ab = { failed: [], via: { a: 'signed', b: 'signed' }, asleepOrUnreachable: [] };
    const ba = { ...ab, via: { b: 'signed', a: 'signed' } };
    const deadline = (...ids: string[]) => ids.map((machineId) => ({ machineId, error: 'deadline' }));
    const all = (await read(ab)).tag;
    const aFailed = (await read({ ...ba, waiting: [late('a', 'failed')], failed: [{ machineId: 'a', error: 'HTTP 503' }], asleepOrUnreachable: [{ machineId: 'a' }] })).tag;
    expect(aFailed).not.toBe(all);
    // One late, and two at once: the answer that all of them are in, and the one in which they failed.
    expect((await read({ ...ba, waiting: [late('a')], failed: deadline('a'), readAgainMs: 1000 }, all)).status).toBe(304);
    expect((await read({ ...ba, waiting: [late('a')], failed: deadline('a'), readAgainMs: 1000 }, aFailed)).status).toBe(304);
    const both = { ...ab, waiting: [late('a'), late('b')], failed: deadline('a', 'b'), readAgainMs: 1000 };
    expect((await read(both, all)).status).toBe(304);
    expect((await read(both, aFailed)).status).toBe(200);
    // Its rows are missing, another machine failed, or it failed itself: the reader is told.
    expect((await read({ ...ab, waiting: [late('a', 'answering', null)], failed: deadline('a') }, all)).status).toBe(200);
    expect((await read({ ...ab, waiting: [late('a'), late('b', 'failed')], failed: deadline('a', 'b') }, all)).status).toBe(200);
    expect((await read({ ...ab, waiting: [late('a', 'failed')], failed: deadline('a') }, all)).status).toBe(200);
    // An app without the field `waiting` still reads `failed`.
    expect((await read({ ...ab, failed: deadline('a') }, all)).status).toBe(200);
    // A reader who wants the whole answer in any case gets it, with its own ETag.
    const whole = await read({ ...ba, waiting: [late('a')], failed: deadline('a') }, all, 'no-cache');
    expect(whole.status).toBe(200);
    expect([all, aFailed]).not.toContain(whole.tag);
  });

  it('takes a late machine and a newer time of an app summary together as nothing new, and another headline as new', async () => {
    let body: Parameters<typeof sendWithSteadyTag>[1] = {};
    const app = express();
    app.get('/', (_req, res) => sendWithSteadyTag(res, body));
    const url = await listen(app);
    const read = async (headline: string, asOf: string, isLate: boolean, tag = '') => {
      body = { projects: [{ apps: [{ appRef: 'custom:garden', summary: { headline, asOf } }] }], pool: isLate
        ? { failed: [{ machineId: 'a', error: 'deadline' }], waiting: [{ machineId: 'a', state: 'answering', rowsAt: '2031-01-01T07:00:00.000Z' }] } : { failed: [] } };
      const r = await fetch(url, { headers: { 'Cache-Control': 'max-age=0', 'If-None-Match': tag } });
      await r.text();
      return { status: r.status, tag: r.headers.get('etag')! };
    };
    const first = await read('Three beds planted', '2031-01-01T08:00:00.000Z', false);
    expect((await read('Three beds planted', '2031-01-01T08:01:00.000Z', true, first.tag)).status).toBe(304);
    expect((await read('Four beds planted', '2031-01-01T08:01:00.000Z', true, first.tag)).status).toBe(200);
  });

  it('never shares an ETag with a reader who may see other rows', async () => {
    const app = express();
    app.get('/:reader', (req, res) => sendWithSteadyTag(res, {
      messages: req.params.reader === 'owner' ? ['shared', 'private'] : ['shared'],
      pool: { waiting: [{ machineId: 'm_quiet', state: 'answering', rowsAt: '2026-01-05T09:00:00.000Z' }] },
    }));
    const url = await listen(app);
    const read = (reader: string, tag = '') => fetch(`${url}/${reader}`, { headers: { 'Cache-Control': 'max-age=0', 'If-None-Match': tag } });
    const owner = (await read('owner')).headers.get('etag')!;
    expect((await read('owner', owner)).status).toBe(304);
    expect((await read('guest', owner)).status).toBe(200);
  });
});

describe('the newest page of a chat while a machine is away and this one has started again', () => {
  const copiesDir = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-copies-')); dirs.push(dir); return dir; };

  it('opens with the messages the machine gave before, names it as missing, and takes its page when it is back', async () => {
    const copies = copiesDir();
    const away = await machine('m_away', { messages: { 1234: [message(1, 'first', 1), message(2, 'second', 2)] } });
    away.working = true; // it holds the chat, and its agent is at work now
    expect((await (await here([away], { copies, holder: 'm_away' })).chat(1234, '', 50)).body).toMatchObject({ working: { v: 1 } });

    away.status = 503;
    const again = await here([away], { copies, holder: 'm_away', messages: [message(3, 'mine', 3)] });
    const { body } = await again.chat(1234, '&waiting=1');
    expect(texts(body)).toEqual(['first', 'second', 'mine']);
    expect(body).not.toHaveProperty('working'); // what was true then is not said from a copy, and not kept in one
    expect(fs.readFileSync(path.join(copies, 'm_away.1234.json'), 'utf8')).not.toContain('working');
    expect(body.pool.failed).toEqual([{ machineId: 'm_away', error: 'HTTP 503' }]);
    expect(body.pool.waiting).toEqual([{ machineId: 'm_away', state: 'failed', rowsAt: expect.any(String) }]);
    // Another chat has no copy, and nothing of this one stands in it. (Asked elsewhere: a second silence in a row brings a pause.)
    expect(texts((await (await here([away], { copies })).chat(42)).body)).toEqual([]);

    away.status = 200;
    away.messages[1234] = [message(2, 'second', 2)]; // the first one is gone there
    await until(async () => texts((await again.chat(1234, '', 50)).body).join() === 'second,mine');
    away.status = 503;
    expect(texts((await (await here([away], { copies })).chat(1234)).body)).toEqual(['second']);
  });

  it('a late answer brings no chat back that is empty by then, on this disk or in another length in memory', async () => {
    const copies = copiesDir();
    const other = await machine('m_other', { messages: { 7: [message(1, 'seven', 1)] } });
    const at = await here([other], { copies });
    await at.chat(7, '', 50);
    await at.chat(7);
    expect(fs.readdirSync(copies)).toEqual(['m_other.7.json']);
    other.hold = true;
    const asked = other.asked.length, late = at.chat(7, '', 60);
    await until(async () => other.asked.length > asked);
    other.hold = false;
    other.messages[7] = [];
    await at.chat(7, '', 50);
    expect(fs.readdirSync(copies)).toEqual([]);
    other.messages[7] = [message(1, 'seven', 1)]; // as it was when the first question came in
    other.release();
    const { body } = await late; // the reader that waited for it is not shown it either, and is told who is missing
    expect([texts(body), body.pool.failed.map((f) => f.machineId)]).toEqual([[], ['m_other']]);
    expect(fs.readdirSync(copies)).toEqual([]);
    other.status = 503;
    expect(texts((await at.chat(7)).body)).toEqual([]);
    expect(texts((await (await here([other], { copies })).chat(7)).body)).toEqual([]);
  });

  it.each([
    ['nothing changes', ['seven', 'eight'], []], ['it refuses', ['eight'], ['m_fast']], ['the chat is emptied there', ['eight'], ['m_fast']], ['it leaves the pool', ['eight'], ['m_fast']],
  ] as const)('a machine answered at once and another still answers: when %s meanwhile, the answer says so', async (what, shown, missing) => {
    for (const copies of [undefined, copiesDir()]) {
      const fast = await machine('m_fast', { messages: { 7: [message(1, 'seven', 1)] } });
      const slow = await machine('m_slow', { messages: { 7: [message(2, 'eight', 2)] } });
      const at = await here([fast, slow], { copies });
      if (copies) await at.chat(7, '', 50);
      slow.hold = true;
      const before = slow.asked.length, first = at.chat(7);
      await until(async () => slow.asked.length > before);
      slow.hold = false; // only the first question to it stays open
      if (what === 'it refuses') fast.status = 401;
      if (what === 'the chat is emptied there') fast.messages[7] = [];
      await at.chat(7, '', 60); // the same chat in another length, which brings the newer word
      if (what === 'it leaves the pool') at.pool.splice(0, 1);
      slow.release();
      const { body } = await first;
      expect([texts(body), body.pool.failed.map((f) => f.machineId)]).toEqual([shown, missing]);
    }
  });

  it('a chat that is read ahead and found empty goes from memory too, in the very length an app asked for', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const copies = copiesDir();
    const list = [{ id: 7, platform: 'telegram', title: 'Seven', lastActivity: new Date(Date.now() + 3_600_000).toISOString(), lastPreview: null }];
    const other = await machine('m_other', { messages: { 7: [message(1, 'seven', 1)] }, list });
    const at = await here([other], { copies });
    const open = async () => texts((await at.chat(7, '&includeOrigin=1', 100)).body);
    expect(await open()).toEqual(['seven']);
    other.messages[7] = [];
    vi.advanceTimersByTime(60_000); // nobody asks: this computer looks by itself
    await until(async () => fs.readdirSync(copies).join() === 'm_other.list.json');
    other.status = 503;
    expect(await open()).toEqual([]);
  });

  it('keeps no copy of a short page, and none of a machine that refuses or holds nothing any more', async () => {
    const copies = copiesDir();
    const other = await machine('m_other', { messages: { 7: [message(1, 'seven', 1)], 8: [message(2, 'eight', 2)] } });
    const at = await here([other], { copies });
    await at.chat(7);
    expect(fs.readdirSync(copies)).toEqual([]);
    await at.chat(7, '', 50);
    await at.chat(8, '', 50);
    expect(fs.readdirSync(copies).sort()).toEqual(['m_other.7.json', 'm_other.8.json']);
    other.messages[7] = [];
    await at.chat(7, '', 50);
    expect(fs.readdirSync(copies)).toEqual(['m_other.8.json']);
    other.messages[7] = [message(1, 'seven', 1)];
    await at.chat(7, '', 50);
    expect(fs.readdirSync(copies)).toHaveLength(2);
    other.status = 401; // it takes no question from here any more: none of its chats stays
    await at.chat(8, '', 50);
    expect(fs.readdirSync(copies)).toEqual([]);
  });
});
