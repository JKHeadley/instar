/**
 * The keychain of a computer is locked: the fault is recorded once for the agents, no person is told, nothing
 * is taken for a lost sign-in, and the record is closed when an entry can be read again. The real readers, the
 * real recorder and the real usage check; only the keychain program is a stand-in.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readClaudeOauthAsync } from '../../src/core/OAuthRefresher.js';
import { QuotaPoller } from '../../src/core/QuotaPoller.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { unreadableLoginsLook } from '../../src/monitoring/unreadableLogins.js';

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

const MINUTE = 60_000;
const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const toPerson = vi.fn(async () => undefined);
let dir = '';
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unreadable-logins-'));
  Object.assign(program, { exit: 0, starts: 0 });
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  vi.useFakeTimers({ toFake: ['Date'] });
  toPerson.mockClear();
  DegradationReporter.resetForTesting();
  const reporter = DegradationReporter.getInstance();
  reporter.configure({ stateDir: dir, agentName: 'example', instarVersion: '0.0.0' });
  reporter.connectDownstream({ telegramSender: toPerson, alertTopicId: 4242 }); // as the server connects it: not for the person
});
afterEach(() => {
  DegradationReporter.resetForTesting();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(process, 'platform', platform);
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/unreadable-logins.test.ts' });
});

const read = () => readClaudeOauthAsync('/example/home');
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const records = () => DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'claude-logins-unreadable');

it('records the fault once, closes it when the sign-in can be read, records the next one again, and tells no person', async () => {
  const look = unreadableLoginsLook(() => true);
  await read(); look();
  program.exit = 36;
  await read(); look();
  expect(records()).toEqual([]); // locked for a moment
  for (let i = 0; i < 9; i++) { later(MINUTE); await read(); look(); }
  expect(records()).toHaveLength(1);
  expect(DegradationReporter.getInstance().hasDegradations()).toBe(true);
  program.exit = 0;
  await read(); look();
  expect(records()[0].resolvedAt).toBeTruthy();
  expect(DegradationReporter.getInstance().hasDegradations()).toBe(false);
  program.exit = 36;
  await read(); later(4 * MINUTE); look();
  expect(records()).toHaveLength(2);
  await new Promise((resolve) => setImmediate(resolve));
  expect(toPerson).not.toHaveBeenCalled();
});

it('an entry that does not exist neither starts nor ends it, and a computer without Claude accounts is left alone', async () => {
  const look = unreadableLoginsLook(() => true);
  await read();
  program.exit = 44;
  await read(); later(10 * MINUTE); look();
  expect(records()).toEqual([]);
  program.exit = 36;
  await read(); later(4 * MINUTE);
  unreadableLoginsLook(() => false)();
  expect(records()).toEqual([]);
  look();
  program.exit = 44;
  await read(); look();
  expect(records()).toHaveLength(1);
  expect(records()[0].resolvedAt).toBeUndefined();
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
