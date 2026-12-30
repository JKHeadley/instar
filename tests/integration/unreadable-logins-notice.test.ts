/**
 * The keychain of a computer is locked: the person is told once which computer it is, nothing is taken for a
 * lost sign-in, and the notice closes itself. The real readers, the real notice store with quiet-by-default
 * switched on, and the real usage check; the keychain program and Telegram are stand-ins.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readClaudeOauthAsync } from '../../src/core/OAuthRefresher.js';
import { QuotaPoller } from '../../src/core/QuotaPoller.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { NotificationSelectivityGate } from '../../src/messaging/NotificationSelectivityGate.js';
import { unreadableLoginsLook } from '../../src/monitoring/unreadableLoginsNotice.js';

const program = vi.hoisted(() => ({ exit: 0 as number, starts: 0 }));
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  const execFile = (() => { throw new Error('unexpected program'); }) as unknown as typeof real.execFile;
  (execFile as unknown as Record<symbol, unknown>)[Symbol.for('nodejs.util.promisify.custom')] = async (name: string) => {
    if (name !== 'security') throw new Error('unexpected program');
    program.starts++;
    if (program.exit) throw Object.assign(new Error('Command failed'), { code: program.exit });
    return { stdout: JSON.stringify({ claudeAiOauth: { accessToken: 'sk-ant-oat01-invented' } }), stderr: '' };
  };
  return { ...real, execFile };
});

const HUB = 4242, MINUTE = 60_000, ID = 'logins-unreadable:m_example';
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
let dir = '', posts: string[] = [], adapters: TelegramAdapter[] = [];
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unreadable-logins-'));
  posts = []; adapters = [];
  Object.assign(program, { exit: 0, starts: 0 });
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(async () => {
  for (const adapter of adapters) await adapter.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(process, 'platform', platform);
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/unreadable-logins-notice.test.ts' });
});

/** A server start: the notice store reads what the one before left behind. */
function start(hasClaudeAccounts = true) {
  const adapter = new TelegramAdapter({ token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, getAttentionHubTopicId: () => HUB }, dir);
  adapters.push(adapter);
  vi.spyOn(adapter as unknown as { apiCall: (m: string, p: Record<string, unknown>) => Promise<unknown> }, 'apiCall')
    .mockImplementation(async (method, params) => {
      if (method === 'sendMessage') posts.push(String(params.text ?? ''));
      return { ok: true, message_id: posts.length };
    });
  adapter.selectivity = new NotificationSelectivityGate(dir, 'm_example', () => ({ enabled: true, dryRun: false }));
  const look = unreadableLoginsLook({ telegram: adapter, machineId: 'm_example', machineName: () => 'Example Mac', hasClaudeAccounts: () => hasClaudeAccounts });
  return { adapter, look };
}
const read = () => readClaudeOauthAsync('/example/home');
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

it('tells once which computer it is, also after a restart, closes by itself, and tells the next time again', async () => {
  let { adapter, look } = start();
  await read(); await look();
  program.exit = 36;
  await read(); await look();
  expect(posts).toEqual([]); // locked for a moment: not told
  for (let i = 0; i < 9; i++) { later(MINUTE); await read(); await look(); }
  expect(posts).toHaveLength(1);
  expect(posts[0]).toContain("The Claude accounts on Example Mac can't be read right now. Restarting that computer may fix it.");
  ({ adapter, look } = start());
  await read(); later(4 * MINUTE); await look();
  expect(posts).toHaveLength(1);
  program.exit = 0;
  await read(); await look();
  expect(adapter.getAttentionItem(ID)?.status).toBe('DONE');
  expect(posts).toHaveLength(1);
  program.exit = 36;
  await read(); later(4 * MINUTE); await look();
  expect(posts).toHaveLength(2);
});

it('an entry that does not exist neither starts nor ends it, and a computer without Claude accounts is left alone', async () => {
  await read();
  program.exit = 44;
  const { look } = start();
  await read(); later(10 * MINUTE); await look();
  expect(posts).toEqual([]);
  program.exit = 36;
  await read(); later(4 * MINUTE);
  await start(false).look();
  expect(posts).toEqual([]);
  program.exit = 44;
  await read(); await look();
  expect(posts).toHaveLength(1);
});

it('the sign-in read before a session start never waits: each asks, and an opened keychain is seen at once', async () => {
  program.exit = 36;
  for (let i = 0; i < 5; i++) expect((await read())?.accessToken).toBeUndefined();
  expect(program.starts).toBeGreaterThanOrEqual(5);
  program.exit = 0;
  expect((await read())?.accessToken).toBe('sk-ant-oat01-invented');
});

it('a keychain that locks between two reads never makes an account need a new sign-in', async () => {
  const pool = new SubscriptionPool({ stateDir: dir });
  pool.addFixture({ id: 'claude-1', nickname: 'Example', email: 'example@example.test', provider: 'anthropic', framework: 'claude-code', configHome: '/example/home', status: 'active' });
  const poller = new QuotaPoller({ pool, logger: { log: () => {}, warn: () => {} },
    fetchImpl: async () => { program.exit = 36; return { ok: false, status: 401, json: async () => ({}) }; } });
  expect(await poller.pollAccount(pool.get('claude-1')!)).toBeNull();
  expect(pool.get('claude-1')!.status).toBe('active');
  expect(poller.loginCheck('claude-1')).toBe('unavailable');
});
