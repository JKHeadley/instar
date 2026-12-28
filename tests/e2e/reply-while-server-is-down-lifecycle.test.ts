/**
 * Tier 3: the real reply script meets a server that is down, then the production boot path
 * (bootTelegramOrigin with real config, identity and store worker) starts and its recovery pass runs
 * twice. The reply goes out once, under the delivery id the script gave it.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fixtureOriginContentDedup } from '../helpers/originContentDedup.js';
import { compileOriginWorker } from '../helpers/telegramOriginStore.js';
import { bootTelegramOrigin } from '../../src/messaging/telegram-origin/TelegramOriginBoot.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TEXT = 'The example report is ready.';
let worker: URL;
beforeAll(async () => { worker = await compileOriginWorker(); });
const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  try { for (const close of cleanup.splice(0).reverse()) await close(); } finally { vi.unstubAllGlobals(); }
}, 30_000);

/** A port that was free a moment ago and has nobody listening. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

describe('a reply written while the server is down', () => {
  it.each(['refusal', 'cut during startup'])('is sent once after the server is back following a %s', async (reason) => {
    const root = await mkdtemp('/tmp/reply-down-e2e-');
    cleanup.push(async () => { await SafeFsExecutor.safeRm(root, { recursive: true, force: true, operation: 'test:reply-while-server-is-down:cleanup' }); });
    const stateDir = path.join(root, '.instar');
    await mkdir(path.join(stateDir, 'scripts'), { recursive: true });
    await mkdir(path.join(stateDir, 'state'), { recursive: true });
    let port = 0, posts = 0, probes = 0;
    if (reason === 'refusal') port = await closedPort();
    else {
      const at = new Date().toISOString();
      let closedAt: string;
      let reopen: NodeJS.Timeout | undefined;
      let stalled: NodeJS.Timeout | undefined;
      const beacon = http.createServer((req, res) => {
        if (req.url?.startsWith('/telegram/reply')) {
          posts++;
          // Hold the open connection through the simulated last part of startup.
          req.resume();
          setTimeout(() => {
            closedAt = new Date().toISOString();
            beacon.close(() => {
              reopen = setTimeout(() => beacon.listen(port, '127.0.0.1'), 1500);
            });
            req.socket.destroy();
          }, 750);
          return;
        }
        if (req.url !== '/health') { res.end('{}'); return; }
        const readyAt = new Date().toISOString();
        const answer = () => res.end(JSON.stringify({ bootReadiness: { state: 'ready', readyAt,
          earlyListen: { host: '127.0.0.1', at, closedAt } } }));
        // The first accepted probe stalls beyond its own timeout.
        if (++probes === 1) stalled = setTimeout(answer, 3000);
        else answer();
      });
      await new Promise<void>(resolve => beacon.listen(0, '127.0.0.1', resolve));
      port = (beacon.address() as AddressInfo).port;
      cleanup.push(async () => {
        clearTimeout(reopen);
        clearTimeout(stalled);
        if (beacon.listening) await new Promise<void>(resolve => { beacon.close(() => resolve()); beacon.closeAllConnections(); });
      });
    }
    const config = { projectDir: root, stateDir, projectName: 'example', port, authToken: 'fixture-auth',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:fixture', chatId: '-100123', lifelineTopicId: 7 } }] };
    await writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config));
    const script = path.join(stateDir, 'scripts', 'telegram-reply.sh');
    await copyFile(path.resolve('src/templates/scripts/telegram-reply.sh'), script);

    const env: NodeJS.ProcessEnv = {};
    for (const [name, value] of Object.entries(process.env)) if (!/^INSTAR_|proxy$|^CURL_HOME$/i.test(name)) env[name] = value;
    const said = await new Promise<string>((resolve) => {
      execFile('/bin/bash', [script, '42', TEXT], { cwd: root, env: { ...env, INSTAR_AGENT_HOME: root } }, (_error, stdout, stderr) => resolve(stdout + stderr));
    });

    expect(said).toContain('QUEUED, will be sent');
    if (reason === 'cut during startup') {
      expect(posts).toBe(1);
      expect(probes).toBeGreaterThanOrEqual(2);
    }
    const boot = await bootTelegramOrigin({ config: config as never, token: '123:fixture', noticeOwner: true,
      workerUrl: worker, holdsLease: () => true, isSessionLive: () => true, reviewLegacyRecovery: async () => true,
      attachSessionLifecycle: () => undefined, diagnoseUnknown: vi.fn(async () => undefined), onNoticeState: vi.fn() });
    cleanup.push(() => boot.close());
    const runtime = boot.runtime;
    runtime.attachSendPolicy({ review: async () => ({ ok: true }), authorizeDispatch: () => ({ ok: true }), ...fixtureOriginContentDedup(stateDir) });
    await vi.waitFor(async () => expect(await runtime.service.options.authorize({ accountId: '123', destination: { chatId: '-100123' } } as never)).toBe(true),
      { timeout: 20_000, interval: 100 });
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      sent.push(body.text);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 100 + sent.length, chat: { id: -100123 }, message_thread_id: body.message_thread_id } }));
    }));

    await runtime.recoverHeld();
    await runtime.recoverHeld();

    expect(sent, said).toEqual([expect.stringContaining(TEXT)]);
    const queue = new Database(path.join(stateDir, 'state', 'pending-relay.example.sqlite'), { readonly: true });
    const row = queue.prepare('SELECT delivery_id FROM entries').get() as { delivery_id: string };
    queue.close();
    expect((await runtime.store.getOperation(`legacy:${row.delivery_id}`))?.operation?.state).toBe('accepted');
  }, 90_000);
});
