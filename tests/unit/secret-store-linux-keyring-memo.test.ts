import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MasterKeyManager, forgetKeychainReads, readKeychainMemoized } from '../../src/core/SecretStore.js';

const { run } = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof import('node:child_process')>(),
  execFileSync: run,
}));

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
beforeEach(() => {
  forgetKeychainReads();
  run.mockReset();
  Object.defineProperty(process, 'platform', { ...platform, value: 'linux' });
});
afterEach(() => {
  Object.defineProperty(process, 'platform', platform);
  vi.useRealTimers();
  forgetKeychainReads();
});

/** The production read (a test run never gets it from the constructor), behind the production memory. */
const manager = new MasterKeyManager('fixture-state') as unknown as {
  readOsKeychain(service: string, account: string): Buffer | null;
};
const read = () => readKeychainMemoized('fixture-service', 'fixture-account', () => manager.readOsKeychain('fixture-service', 'fixture-account'));
/** What execFileSync throws when the program ends with a code. */
const ended = (status: number | null, stderr: string, more: object = {}) => () => {
  throw Object.assign(new Error('Command failed'), { status, stderr, stdout: '', ...more });
};

it('asks the Linux keyring once for a key that is not there', () => {
  run.mockImplementation(ended(1, ''));
  for (let i = 0; i < 5; i++) expect(read()).toBeNull();
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0].slice(0, 2)).toEqual(['secret-tool', ['lookup', 'service', 'fixture-service', 'account', 'fixture-account']]);
});

it.each([
  ['a failure that says why', ended(1, 'secret-tool: Cannot autolaunch D-Bus without X11 $DISPLAY')],
  ['a read ended by its time limit', ended(null, '', { signal: 'SIGTERM', code: 'ETIMEDOUT' })],
  ['a missing program', () => { throw Object.assign(new Error('spawnSync secret-tool ENOENT'), { code: 'ENOENT' }); }],
])('asks again after %s', (_what, fail) => {
  run.mockImplementation(fail);
  expect(read()).toBeNull();
  // The keyring answers now: the earlier failure must not stand as "no key".
  run.mockImplementation(() => Buffer.from('fixture-key').toString('base64') + '\n');
  expect(read()!.toString()).toBe('fixture-key');
  expect(run).toHaveBeenCalledTimes(2);
});

const TEN_MINUTES = 600_000;
const keyText = (text: string) => () => Buffer.from(text).toString('base64') + '\n';

it.each([
  ['a key it found', keyText('fixture-key')],
  ['a key that is not there', ended(1, '')],
])('remembers %s for ten minutes on Linux', (_what, answer) => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  run.mockImplementation(answer);
  read();
  vi.setSystemTime(1_000_000 + TEN_MINUTES - 1);
  read();
  expect(run).toHaveBeenCalledTimes(1);
  vi.setSystemTime(1_000_000 + TEN_MINUTES);
  read();
  expect(run).toHaveBeenCalledTimes(2);
});

it('reads the keyring afresh before it could write a key', () => {
  const write = vi.fn(() => true);
  const vault = new MasterKeyManager('fixture-state', false, {
    read: (service, account) => readKeychainMemoized(service, account, () => manager.readOsKeychain(service, account)),
    write,
  });
  run.mockImplementation(ended(1, ''));
  expect(vault.isKeychainBacked).toBe(false);
  // Another process stores the key while "not there" is still remembered.
  run.mockImplementation(keyText('key-of-another-process'));
  expect(vault.getMasterKey().toString()).toBe('key-of-another-process');
  expect(write).not.toHaveBeenCalled();
});

it.each([
  ['the key another process put there since', keyText('new-key'), 'new-key'],
  ['the remembered key when the fresh read fails', ended(1, 'secret-tool: the keyring is locked'), 'old-key'],
])('writes with %s', (_what, answer, expected) => {
  const write = vi.fn(() => true);
  const vault = new MasterKeyManager('fixture-state', false, {
    read: (service, account) => readKeychainMemoized(service, account, () => manager.readOsKeychain(service, account)),
    write,
  });
  run.mockImplementation(keyText('old-key'));
  expect(vault.isKeychainBacked).toBe(true);
  run.mockImplementation(answer);
  expect(vault.getMasterKey().toString()).toBe(expected);
  expect(write).not.toHaveBeenCalled();
});
