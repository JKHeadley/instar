/**
 * A locked macOS keychain. `security` answers 36 with no text then, and 44 for an entry that does not exist,
 * locked or not (measured on a locked Mac, 29 December 2026). The program is a stand-in in every case.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MasterKeyManager, SecretStore, forgetKeychainReads, readKeychainMemoized, type KeychainOps } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const { run } = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof import('node:child_process')>(),
  execFileSync: run,
}));

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const START = 1_000_000, MINUTE = 60_000;
let dir = '';
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'locked-keychain-'));
  run.mockReset();
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  forgetKeychainReads();
});
afterEach(() => {
  forgetKeychainReads();
  vi.useRealTimers();
  Object.defineProperty(process, 'platform', platform);
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/secret-store-locked-keychain.test.ts' });
});

const ended = (status: number | null, more: object = {}) => (): never => {
  throw Object.assign(new Error('Command failed'), { status, stderr: '', stdout: '', ...more });
};
const locked = ended(36), notThere = ended(44);
const KEY = Buffer.alloc(32, 7);
const key = () => KEY.toString('base64') + '\n';
/** The production read behind the production memory; writing a key is only counted. */
function keychain(): KeychainOps & { write: ReturnType<typeof vi.fn> } {
  const real = new MasterKeyManager(dir) as unknown as { readOsKeychain(service: string, account: string): Buffer | null };
  return { read: (service, account) => readKeychainMemoized(service, account, () => real.readOsKeychain(service, account)), write: vi.fn(() => true) };
}
const isShared = (args: string[]) => args[args.indexOf('-a') + 1] === 'master-key';
/** A vault that was written while the keychain was open. */
function vault() {
  run.mockImplementation(key);
  const ops = keychain(), store = new SecretStore({ stateDir: dir, keychainOps: ops });
  store.write({ example: 'first' });
  forgetKeychainReads();
  run.mockReset();
  return { ops, store, file: path.join(dir, 'secrets', 'config.secrets.enc') };
}

describe('reading secrets while the keychain is locked', () => {
  it('a hundred reads start the program twice, once for each entry', () => {
    const { ops } = vault();
    run.mockImplementation(locked);
    for (let i = 0; i < 100; i++) expect(() => new SecretStore({ stateDir: dir, keychainOps: ops }).get('example')).toThrow(/no master key is reachable/);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('asks again after 1, 2, 4 and 8 minutes, then every 10, and starts over after an answer', () => {
    const { ops } = vault();
    run.mockImplementation(locked);
    const read = () => ops.read('fixture', 'entry');
    let at = START;
    read();
    for (const [n, minutes] of [1, 2, 4, 8, 10, 10].entries()) {
      vi.setSystemTime(at + minutes * MINUTE - 1); read();
      expect(run).toHaveBeenCalledTimes(n + 1);
      vi.setSystemTime(at += minutes * MINUTE); read();
      expect(run).toHaveBeenCalledTimes(n + 2);
    }
    vi.setSystemTime(at += 10 * MINUTE); run.mockImplementation(key); expect(read()).toEqual(KEY);
    vi.setSystemTime(at += MINUTE); run.mockClear(); run.mockImplementation(locked); expect(read()).toBeNull();
    vi.setSystemTime(at + MINUTE); read();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('finds the key after the pause when the keychain was opened meanwhile', () => {
    const { store } = vault();
    run.mockImplementation(locked);
    expect(() => store.get('example')).toThrow(/no master key is reachable/);
    run.mockImplementation(key);
    vi.setSystemTime(START + MINUTE);
    expect(store.get('example')).toBe('first');
  });

  it('a refused own entry does not hide the shared one', () => {
    const { store } = vault();
    run.mockImplementation((_program: string, args: string[]) => (isShared(args) ? key() : locked()));
    for (let i = 0; i < 3; i++) expect(store.get('example')).toBe('first');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a read ended by its time limit', ended(null, { signal: 'SIGTERM', code: 'ETIMEDOUT' })],
    ['another failure', ended(51)],
  ])('%s is asked again at once, as before', (_what, fail) => {
    const { store } = vault();
    run.mockImplementation(fail);
    expect(() => store.get('example')).toThrow(/no master key is reachable/);
    run.mockImplementation(key);
    expect(store.get('example')).toBe('first');
  });
});

describe('whatever may write asks the keychain at once', () => {
  it.each([
    ['set', (s: SecretStore) => s.set('added', 'second')],
    ['fillMissing', (s: SecretStore) => void s.fillMissing({ added: 'second' })],
    ['write', (s: SecretStore) => s.write({ example: 'first', added: 'second' })],
    ['delete', (s: SecretStore) => s.delete('other')],
  ])('%s right after a refusal uses the key that can be read again, and makes none', (name, change) => {
    const { ops, store } = vault();
    ops.write.mockClear();
    run.mockImplementation(locked);
    expect(() => store.get('example')).toThrow(/no master key is reachable/);
    run.mockImplementation(key);
    change(store);
    expect(store.read()).toEqual(name === 'delete' ? { example: 'first' } : { example: 'first', added: 'second' });
    expect(ops.write).not.toHaveBeenCalled();
  });

  it('a change while the keychain is still locked leaves the vault as it is and makes no key', () => {
    const { ops, store, file } = vault();
    ops.write.mockClear();
    const before = fs.readFileSync(file);
    run.mockImplementation(locked);
    expect(() => store.get('example')).toThrow(/no master key is reachable/);
    for (const change of [() => store.set('added', 'second'), () => store.write({}), () => store.delete('example')]) {
      run.mockClear();
      expect(change).toThrow(/no master key is reachable/);
      expect(run.mock.calls.length).toBeGreaterThan(0);
    }
    expect(fs.readFileSync(file)).toEqual(before);
    expect(ops.write).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(dir, 'machine', 'secrets-master.key'))).toBe(false);
  });

  it('the key for a write is asked for afresh, the shared entry too', () => {
    const ops = keychain(), manager = new MasterKeyManager(dir, false, ops);
    run.mockImplementation(locked);
    expect(manager.isKeychainBacked).toBe(false);
    run.mockImplementation((_program: string, args: string[]) => (isShared(args) ? key() : notThere()));
    expect(manager.getMasterKey()).toEqual(KEY);
    expect(ops.write).toHaveBeenCalledTimes(1); // the shared key is copied to the own entry, as before
    expect(ops.write.mock.calls[0][2]).toEqual(KEY);
  });
});
