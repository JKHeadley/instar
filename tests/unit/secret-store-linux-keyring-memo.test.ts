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
