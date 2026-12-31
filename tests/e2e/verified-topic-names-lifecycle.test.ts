/** The production HTTP route and Telegram adapter keep a verified title alive. */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { wireTelegramTopicNames } from '../../src/messaging/TelegramTopicNameReplicationWiring.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('verified topic names on the live HTTP path', () => {
  it('serves the real title after a placeholder rebind and session close', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-verified-topic-e2e-'));
    const telegram = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, dir);
    const sessions = [
      { id: 'known', name: 'echo-topic-127504', tmuxSession: 'echo-topic-127504', status: 'running', startedAt: new Date().toISOString(), telegramTopicId: 127504 },
      { id: 'unknown', name: 'echo-topic-99', tmuxSession: 'echo-topic-99', status: 'running', startedAt: new Date().toISOString(), telegramTopicId: 99 },
    ];
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { authToken: 'fixture-auth', stateDir: dir, port: 0, sessions: { maxSessions: 5 } },
      telegram,
      state: { listSessions: () => sessions },
      sessionManager: { getCachedRunningSessions: () => ({ sessions }) },
      messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
    } as never));
    const server = await new Promise<import('node:http').Server>(resolve => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      telegram.registerTopicSession(127504, 'first', 'Instar dashboard makeover');
      telegram.registerTopicSession(127504, 'second', 'topic-127504');
      telegram.unregisterTopic(127504);
      const port = (server.address() as AddressInfo).port;
      const response = await fetch(`http://127.0.0.1:${port}/telegram/topics?scope=pool`, {
        headers: { Authorization: 'Bearer fixture-auth' },
      });
      expect(response.status).toBe(200);
      const body = await response.json() as { topics: Array<{ topicId: number; topicName: string }>; pool: { unresolved: number[] } };
      expect(body.topics).toContainEqual(expect.objectContaining({ topicId: 127504, topicName: 'Instar dashboard makeover' }));
      expect(body.pool.unresolved).toEqual([]);
      const sessionResponse = await fetch(`http://127.0.0.1:${port}/sessions`, { headers: { Authorization: 'Bearer fixture-auth' } });
      expect(sessionResponse.status).toBe(200);
      const listed = await sessionResponse.json() as Array<{ name: string }>;
      expect(listed.map(s => s.name)).toEqual(['Instar dashboard makeover', 'Conversation name unavailable']);
      const statusResponse = await fetch(`http://127.0.0.1:${port}/status`, { headers: { Authorization: 'Bearer fixture-auth' } });
      expect(statusResponse.status).toBe(200);
      const status = await statusResponse.json() as { sessions: { list: Array<{ name: string }> } };
      expect(status.sessions.list.map(s => s.name)).toEqual(['Instar dashboard makeover', 'Conversation name unavailable']);
      // A rename through the server: one call to Telegram, then every list shows the new name.
      const asked: string[] = [];
      const realFetch = globalThis.fetch;
      vi.stubGlobal('fetch', (async (url: string, init?: RequestInit) => {
        if (!String(url).startsWith('https://api.telegram.org/')) return realFetch(url, init);
        asked.push(`${String(url).split('/').pop()} ${String(init?.body)}`);
        return Response.json({ ok: true, result: true });
      }) as typeof fetch);
      const headers = { Authorization: 'Bearer fixture-auth', 'Content-Type': 'application/json' };
      const { topicId } = body.topics.find(t => t.topicName === 'Instar dashboard makeover')!;
      const renamed = await realFetch(`http://127.0.0.1:${port}/telegram/topics/${topicId}`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'Garden plans' }) });
      expect(renamed.status).toBe(200);
      expect(asked).toHaveLength(1);
      expect(asked[0]).toContain('editForumTopic');
      const after = await (await realFetch(`http://127.0.0.1:${port}/telegram/topics?scope=pool`, { headers })).json() as { topics: Array<{ topicId: number; topicName: string }> };
      expect(after.topics).toContainEqual(expect.objectContaining({ topicId, topicName: 'Garden plans' }));
    } finally {
      vi.unstubAllGlobals();
      await new Promise<void>(resolve => server.close(() => resolve()));
      await telegram.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/verified-topic-names-lifecycle.test.ts:cleanup' });
    }
  });

  it('serves a name filled in for an unnamed conversation, also after a restart, until the real one is learned', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-filled-topic-e2e-'));
    const boot = async () => {
      const telegram = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, dir);
      wireTelegramTopicNames({ stateDir: dir, chat: '-100123', adapter: telegram, emitter: null, peerStreams: null, ownMachineId: 'm_here', report: () => {}, setTimer: () => ({}) });
      const app = express();
      app.use(express.json());
      app.use(createRoutes({
        config: { authToken: 'fixture-auth', stateDir: dir, port: 0, sessions: { maxSessions: 5 } },
        telegram, state: { listSessions: () => [] }, sessionManager: { getCachedRunningSessions: () => ({ sessions: [] }) },
        messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
      } as never));
      const server = await new Promise<http.Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/telegram/topics`;
      const headers = { Authorization: 'Bearer fixture-auth', 'Content-Type': 'application/json' };
      return {
        telegram,
        names: async () => (await (await fetch(`${url}?scope=pool`, { headers })).json() as { topics: Array<{ topicName: string }> }).topics.map(t => t.topicName),
        fill: async (name: string) => (await fetch(`${url}/77`, { method: 'PATCH', headers, body: JSON.stringify({ name, onlyIfUnnamed: true }) })).status,
        stop: async () => { await new Promise<void>(resolve => server.close(() => resolve())); await telegram.stop(); },
      };
    };
    let live = await boot();
    try {
      live.telegram.registerTopicSession(77, 'echo-topic', 'topic-77');
      expect(await live.names()).toEqual([]); // the whole list is read first: it says which conversations have no name
      expect(await live.fill('Plants and tools')).toBe(200);
      expect(await live.names()).toEqual(['Plants and tools']);
      await live.stop();
      live = await boot();
      expect(await live.names()).toEqual(['Plants and tools']);
      live.telegram.captureTopicName(77, 'Garden plans', false);
      expect(await live.names()).toEqual(['Garden plans']);
      expect(await live.fill('Plants and tools')).toBe(409);
    } finally {
      await live.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/verified-topic-names-lifecycle.test.ts:filled' });
    }
  });

  it('answers the topic list and opens a chat from what another machine said last, once that machine is silent', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-silent-machine-e2e-'));
    const telegram = new TelegramAdapter({ token: 'test-token', chatId: '-100123' }, dir);
    let silent = false;
    let down = false;
    const other = http.createServer((req, res) => {
      if (down) { req.socket.destroy(); return; }
      if (silent) return; // takes the request and never answers
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(req.url === '/telegram/topics' ? { topics: [{ topicId: 1234, topicName: 'Garden' }], serving: true }
        : { messages: [{ messageId: 7, text: 'water the plants', fromUser: true, timestamp: '2026-01-05T09:00:00.000Z' }], historyCursorVersion: 2 }));
    });
    const listen = (s: http.Server) => new Promise<string>((resolve) => { s.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)); });
    const otherUrl = await listen(other);
    const app = express();
    app.use(createRoutes({
      config: { authToken: 'fixture-auth', stateDir: dir, port: 0, sessions: { maxSessions: 5 } },
      telegram, meshSelfId: 'm_here', resolvePeerUrls: () => [{ machineId: 'm_other', url: otherUrl, kind: 'lan' }],
      state: { listSessions: () => [] }, sessionManager: { getCachedRunningSessions: () => ({ sessions: [] }) },
      messagingToneGate: null, outboundDedupGate: null, topicIntentArcCheck: null, topicMemory: null,
    } as never));
    const server = http.createServer(app);
    const url = await listen(server);
    const read = async (p: string, tag = '') => {
      const r = await fetch(`${url}${p}`, { headers: { Authorization: 'Bearer fixture-auth', 'Cache-Control': 'max-age=0', 'If-None-Match': tag } });
      const text = await r.text();
      return { status: r.status, tag: r.headers.get('etag') ?? '', body: (text ? JSON.parse(text) : {}) as Record<string, any> };
    };
    const list = '/telegram/topics?scope=pool&waiting=1';
    const chat = '/telegram/topics/1234/messages?scope=pool&waiting=1';
    try {
      for (const p of [list, chat]) expect((await read(p)).body.pool).not.toHaveProperty('waiting');
      // After a failure the first read only starts the renewal; the machine is fresh in a later one.
      const fresh = (p: string) => vi.waitFor(async () => { expect((await read(p)).body.pool).not.toHaveProperty('waiting'); }, { timeout: 4_000, interval: 25 });
      // An app that sends the ETag back gets nothing again while only the time of that machine's kept rows moves.
      for (const p of [list, chat]) {
        down = true;
        const before = await read(p);
        expect(before.body.pool.waiting).toEqual([{ machineId: 'm_other', state: 'failed', rowsAt: expect.any(String) }]);
        down = false;
        await new Promise((resolve) => setTimeout(resolve, 5));
        await fresh(p);
        down = true;
        expect((await read(p, before.tag)).status).toBe(304);
        down = false;
        await fresh(p);
      }
      const known = [(await read(list)).tag, (await read(chat)).tag];
      silent = true;
      const waiting = [{ machineId: 'm_other', state: 'answering', rowsAt: expect.any(String) }];
      const topics = await read(list);
      expect(topics).toMatchObject({ status: 200, body: { topics: [{ topicId: 1234, topicName: 'Garden' }], pool: { waiting } } });
      const messages = await read(chat);
      expect(messages).toMatchObject({ status: 200, body: { messages: [{ text: 'water the plants' }], pool: { waiting } } });
      // An app that has these rows already gets nothing again just because that machine is late.
      expect([(await read(list, known[0])).status, (await read(chat, known[1])).status]).toEqual([304, 304]);
      // A chat that was never read before has nothing kept from that machine: it opens soon all the same, and says who is outstanding.
      const from = performance.now();
      const first = await read('/telegram/topics/42/messages?scope=pool&waiting=1');
      expect(performance.now() - from).toBeLessThan(1500);
      expect(first).toMatchObject({ status: 200, body: { messages: [], pool: { waiting: [{ machineId: 'm_other', state: 'answering', rowsAt: null }], readAgainMs: expect.any(Number) } } });
    } finally {
      for (const s of [server, other]) { s.closeAllConnections(); await new Promise<void>((resolve) => s.close(() => resolve())); }
      await telegram.stop();
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/verified-topic-names-lifecycle.test.ts:silent-machine' });
    }
  });
});
