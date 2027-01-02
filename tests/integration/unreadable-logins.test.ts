/**
 * The keychain of a computer is locked: the fault is recorded once for the agents, nothing is taken for a lost
 * sign-in, and the record is closed when an entry can be read again. The owner hears of it once, after half an
 * hour, and only when nothing else can do the work. The real readers, the
 * real recorder and the real usage check; only the keychain program is a stand-in.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readClaudeOauthAsync } from '../../src/core/OAuthRefresher.js';
import { computeSelfQuotaState, computeSignedInUsable } from '../../src/core/selfQuotaState.js';
import { QuotaPoller } from '../../src/core/QuotaPoller.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { canWorkElsewhere, claudeLoginsLocked, lockedLoginsStopAllWork, tellOwner, unreadableLoginsLook as lookWith, unreadableLoginsNotice } from '../../src/monitoring/unreadableLogins.js';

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
const owner = { elsewhere: false, tell: vi.fn(async () => true), closeNotice: vi.fn() };
const unreadableLoginsLook = (hasClaudeAccounts: () => boolean) => lookWith(hasClaudeAccounts, { canWorkElsewhere: () => owner.elsewhere, tell: owner.tell, closeNotice: owner.closeNotice });
let dir = '';
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unreadable-logins-'));
  Object.assign(program, { exit: 0, starts: 0 });
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  vi.useFakeTimers({ toFake: ['Date'] });
  toPerson.mockClear();
  owner.elsewhere = false;
  owner.tell.mockReset().mockResolvedValue(true);
  owner.closeNotice.mockClear();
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
  expect(owner.tell).not.toHaveBeenCalled();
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

describe('the owner', () => {
  const locked = async (minutes: number) => {
    const look = unreadableLoginsLook(() => true);
    program.exit = 0;
    await read(); // the case before this one is over
    program.exit = 36;
    await read(); later(minutes * MINUTE); await look();
    return look;
  };

  it('is told once after half an hour when nothing else can do the work, and the notice closes when it is over', async () => {
    const look = await locked(29);
    expect(owner.tell).not.toHaveBeenCalled();
    for (let i = 0; i < 5; i++) { later(MINUTE); await look(); }
    expect(owner.tell).toHaveBeenCalledTimes(1);
    expect(owner.closeNotice).not.toHaveBeenCalled();
    program.exit = 0;
    await read(); await look(); await look();
    expect(owner.closeNotice).toHaveBeenCalledTimes(1);
    program.exit = 36; // the next case is a case of its own
    await read(); later(31 * MINUTE); await look();
    expect(owner.tell).toHaveBeenCalledTimes(2);
  });

  it('hears nothing while another computer or provider can do the work, and is told once that is gone too', async () => {
    owner.elsewhere = true;
    const look = await locked(300);
    expect(records()).toHaveLength(1);
    expect(owner.tell).not.toHaveBeenCalled();
    expect(lockedLoginsStopAllWork()).toBe(false);
    owner.elsewhere = false;
    await look();
    expect(owner.tell).toHaveBeenCalledTimes(1);
    expect(lockedLoginsStopAllWork()).toBe(true);
    program.exit = 0;
    await read(); await look();
    expect(lockedLoginsStopAllWork()).toBe(false);
  });

  it('is told at the next look when the line did not go out', async () => {
    owner.tell.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline'));
    const look = await locked(31);
    await look(); await look(); await look();
    expect(owner.tell).toHaveBeenCalledTimes(3);
  });

  it('a notice from before a restart is closed by the first entry that can be read', async () => {
    const look = unreadableLoginsLook(() => true);
    await look();
    expect(owner.closeNotice).not.toHaveBeenCalled(); // nothing was read yet
    await read(); await look();
    expect(owner.closeNotice).toHaveBeenCalledTimes(1);
  });

  it('counts another computer only while a new session would work there: two locked at once are both told', async () => {
    const signIns = [{ provider: 'anthropic', status: 'active', framework: 'claude-code', configHome: '/example/home' }];
    const accounts = (...rows: object[]) => rows as Parameters<typeof canWorkElsewhere>[0];
    const computer = (machineId: string, usable: boolean | undefined, online = true) => ({ machineId, online, quotaState: computeSelfQuotaState(null, true, Date.now(), null, { usable }) });
    program.exit = 36;
    await read();
    expect(claudeLoginsLocked()).toBe(false); // locked for a moment
    later(4 * MINUTE);
    const here = computeSignedInUsable(signIns, 'claude-code', claudeLoginsLocked());
    expect(here).toBe(false);
    expect(computeSignedInUsable([{ ...signIns[0], provider: 'openai', framework: 'codex-cli' }], 'codex-cli', claudeLoginsLocked())).toBe(true);
    expect(canWorkElsewhere(accounts(...signIns), [computer('one', here), computer('two', here)], 'one')).toBe(false);
    expect(canWorkElsewhere(accounts(...signIns), [computer('one', here), computer('two', undefined)], 'one')).toBe(true);
    expect(canWorkElsewhere(accounts(...signIns), [computer('one', here), computer('two', undefined, false)], 'one')).toBe(false);
    const other = { provider: 'openai', status: 'active', framework: 'codex-cli', configHome: '/example/other' };
    for (const [change, usable] of [[{}, true], [{ status: 'needs-reauth' }, false], [{ identityDrifted: true }, false], [{ configHome: '' }, false]] as const) {
      expect(canWorkElsewhere(accounts(...signIns, { ...other, ...change }), [], null)).toBe(usable);
    }
    program.exit = 0;
    await read();
    expect(computeSignedInUsable(signIns, 'claude-code', claudeLoginsLocked())).toBe(true);
  });

  it('without Telegram the record is all there is, and a notice that waits is tried again', async () => {
    owner.tell.mockImplementation(() => tellOwner(null, 'Garden Mac'));
    const look = await locked(31);
    await look(); await look();
    expect(owner.tell).toHaveBeenCalledTimes(1);
    expect(records()).toHaveLength(1);
    const createAttentionItem = vi.fn(async () => ({}));
    const telegram = (delivery: string) => ({ createAttentionItem, attentionDelivery: () => delivery }) as unknown as Parameters<typeof tellOwner>[0];
    expect(await tellOwner(telegram('pending'), 'Garden Mac')).toBe(false);
    expect(await tellOwner(telegram('sent'), 'Garden Mac')).toBe(true);
    expect(createAttentionItem).toHaveBeenCalledWith(unreadableLoginsNotice('Garden Mac'), { hubOnly: true });
  });

  it('reads which computer it is, why, and the one step', () => {
    const notice = unreadableLoginsNotice('Garden Mac');
    expect(notice.title).toBe("I can't use Claude on Garden Mac");
    expect(notice.summary).toBe("Its saved sign-ins are locked, so I can't answer from there. Please restart it: Apple menu, then Restart. After that I check by myself whether it worked.");
  });
});
