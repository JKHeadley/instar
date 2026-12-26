import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { dashboardRefreshScript } from '../../src/server/DashboardRefreshDiagnostics.js';

const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const close of cleanup.splice(0).reverse()) await close();
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

const ON = { enabled: true, type: 'quick' }, UP = { url: 'https://fixture.example.test' };
function fixture(tunnelConfig: unknown = ON, tunnel: unknown = UP) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-rejection-http-'));
  cleanup.push(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'test:dashboard-rejection-http:cleanup' }));
  const stateDir = path.join(root, '.instar'); fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  const savedPath = path.join(stateDir, 'state', 'dashboard-message.json');
  const saved = JSON.stringify({ messageId: 88, savedAt: '2026-09-10T00:00:00.000Z' }); fs.writeFileSync(savedPath, saved);
  const telegram = new TelegramAdapter({ token: '123:dashboard-http-fixture', chatId: '-100123', dashboardTopicId: 5 }, stateDir);
  cleanup.push(() => telegram.stop());
  const config = { projectName: 'dashboard-http-fixture', projectDir: root, stateDir, port: 0, authToken: 'fixture-auth',
    sessions: {}, tunnel: tunnelConfig };
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { if (req.get('Authorization') !== 'Bearer fixture-auth') { res.sendStatus(401); return; } next(); });
  app.use(createRoutes({ config, telegram, tunnel, sessionManager: {} } as never));
  return { app, telegram, savedPath, saved };
}

describe('dashboard refresh HTTP edit rejection', () => {
  it('returns 502 for a duplicate with only a legacy ID and 200 after a confirmed edit', async () => {
    const f = fixture();
    const duplicate = new TelegramOriginHoldError('duplicate-content');
    const wire = vi.fn().mockRejectedValueOnce(duplicate)
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, result: { message_id: 88 } })))
      .mockRejectedValueOnce(new TelegramOriginHoldError('duplicate-content'));
    vi.stubGlobal('fetch', wire);
    const send = vi.spyOn(f.telegram, 'sendToTopic');
    const refresh = () => request(f.app).post('/telegram/dashboard-refresh').set('Authorization', 'Bearer fixture-auth').send({});
    expect((await refresh()).status).toBe(502);
    expect(fs.readFileSync(f.savedPath, 'utf8')).toBe(f.saved);
    expect((await refresh()).status).toBe(200);
    const repeated = await refresh();
    expect(repeated.status).toBe(200);
    expect(repeated.body.action).toBe('refreshed');
    expect(send).not.toHaveBeenCalled();
    expect(wire).toHaveBeenCalledTimes(3);
  });

  it.each(['held', 'outcome-unknown'] as const)('returns the existing failure response for %s without creating another send', async outcome => {
    const f = fixture();
    const held = new TelegramOriginHoldError('credential-capacity-unavailable', 'original-operation', outcome);
    const wire = vi.fn().mockRejectedValue(held); vi.stubGlobal('fetch', wire);
    const send = vi.spyOn(f.telegram, 'sendToTopic');
    const response = await request(f.app).post('/telegram/dashboard-refresh').set('Authorization', 'Bearer fixture-auth').send({});
    expect(response.status).toBe(502);
    expect(JSON.stringify(response.body)).toContain('credential-capacity-unavailable');
    expect(send).not.toHaveBeenCalled(); expect(wire).toHaveBeenCalledOnce();
    expect(fs.readFileSync(f.savedPath, 'utf8')).toBe(f.saved);
  });

  it('refreshes through the real route after Telegram proves the pinned message missing', async () => {
    const f = fixture(), methods: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const method = new URL(url).pathname.split('/').pop()!; methods.push(method);
      if (method === 'editMessageText') return new Response(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: message to edit not found' }), { status: 400 });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 99, chat: { id: -100123 }, message_thread_id: 5 } }));
    }));
    const response = await request(f.app).post('/telegram/dashboard-refresh').set('Authorization', 'Bearer fixture-auth').send({});
    expect(response.status).toBe(200); expect(response.body.action).toBe('refreshed');
    expect(methods).toEqual(['editMessageText', 'sendMessage', 'unpinAllForumTopicMessages', 'pinChatMessage']);
    expect(JSON.parse(fs.readFileSync(f.savedPath, 'utf8')).messageId).toBe(99);
  });
});

describe('dashboard refresh with the tunnel switched off', () => {
  const OFF = { enabled: false, type: 'quick' };
  const noUrl = { url: null, lifecycleState: { episode: null } };
  const post = (f: ReturnType<typeof fixture>) => request(f.app).post('/telegram/dashboard-refresh').set('Authorization', 'Bearer fixture-auth').send({});

  it.each([['no tunnel', null], ['a tunnel without an address', noUrl]])('switched off in the settings, %s: a clean skip that sends nothing', async (_name, tunnel) => {
    const f = fixture(OFF, tunnel); const wire = vi.fn(); vi.stubGlobal('fetch', wire);
    const res = await post(f);
    expect(res.status).toBe(200); expect(res.body).toMatchObject({ action: 'skipped', reason: 'tunnel-switched-off' });
    expect(wire).not.toHaveBeenCalled(); expect(fs.readFileSync(f.savedPath, 'utf8')).toBe(f.saved);
  });

  it.each([
    ['switched on, absent', ON, null, 'not wired'], ['switched on, no address', ON, noUrl, 'not advertising'],
    ['no tunnel settings, absent', null, null, 'not wired'], ['no switch in the settings, no address', { type: 'quick' }, noUrl, 'not advertising'],
  ])('%s: still a real failure', async (_name, settings, tunnel, words) => {
    const f = fixture(settings, tunnel);
    const res = await post(f);
    expect(res.status).toBe(503); expect(res.body.stage).toBe('precondition'); expect(res.body.detail).toContain(words);
  });

  it('switched off while the old link is still up until the restart: the refresh runs as before', async () => {
    const f = fixture(OFF, UP);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 88 } }))));
    const res = await post(f);
    expect(res.status).toBe(200); expect(res.body.action).toBe('refreshed');
  });

  it('the job script ends well for a switched-off tunnel and still fails for a missing one', async () => {
    const run = async (settings: unknown) => {
      const listener = fixture(settings, null).app.listen(0, '127.0.0.1');
      cleanup.push(() => new Promise<void>(done => { listener.close(() => done()); }));
      await new Promise<void>(ready => { listener.once('listening', ready); });
      const port = (listener.address() as AddressInfo).port;
      return promisify(execFile)('/bin/sh', ['-c', dashboardRefreshScript(port)], { timeout: 20_000,
        env: { ...process.env, INSTAR_PORT: String(port), INSTAR_AUTH_TOKEN: 'fixture-auth' } })
        .then(o => ({ code: 0, text: o.stdout }), (e: { code?: number; stderr?: string }) => ({ code: e.code, text: e.stderr ?? '' }));
    };
    const [off, missing] = await Promise.all([run(OFF), run(ON)]);
    expect(off.code).toBe(0); expect(off.text).toContain('[dashboard-link-refresh] skipped');
    expect(missing.code).toBe(1); expect(missing.text).toContain('HTTP 503');
  }, 60_000);
});
