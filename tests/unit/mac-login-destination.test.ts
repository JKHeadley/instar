import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultCredentialStore, loginKeychainPath } from '../../src/core/OAuthRefresher.js';
import { defaultKeychainExec } from '../../src/core/CredentialSwapExecutor.js';
import { KeychainCredentialProvider } from '../../src/monitoring/CredentialProvider.js';

const fixture = vi.hoisted(() => ({
  destination: '', value: '', noDefault: false, refused: false, mismatch: false,
  missing: false, lostReads: 0, writes: 0, removes: 0, confirmations: 0, misplaced: false,
}));

vi.mock('node:os', async (orig) => {
  const real = await orig<typeof import('node:os')>();
  return { ...real, default: { ...real, homedir: () => '/fixture' } };
});
vi.mock('node:fs', async (orig) => {
  const real = await orig<typeof import('node:fs')>();
  return { ...real, default: { ...real, statSync: (file: string) => ({
    isFile: () => file === process.execPath || file === fixture.destination,
  }) } };
});
vi.mock('node:child_process', async (orig) => {
  const real = await orig<typeof import('node:child_process')>();
  function run(_cmd: string, args: string[], options: {input?: string}) {
    const checked = () => { if (args.at(-1) !== fixture.destination) fixture.misplaced = true; };
    switch (args[0]) {
      case 'default-keychain': return fixture.noDefault ? '' : `"${process.execPath}"`;
      case 'find-generic-password':
        if (!args.includes('-w') && fixture.missing) throw Object.assign(new Error('missing'), { code: 44, status: 44 });
        if (!args.includes('-w')) return `keychain: "${fixture.destination}"`;
        checked();
        if (fixture.writes) fixture.confirmations++;
        if (fixture.lostReads > 0) {
          fixture.lostReads--;
          throw new Error('timed out');
        }
        return fixture.mismatch ? 'different' : fixture.value;
      case 'delete-generic-password':
        checked();
        fixture.removes++;
        return '';
      case 'add-generic-password':
      case '-i':
        fixture.writes++;
        if (fixture.refused) throw Object.assign(new Error('refused'), { code: 36 });
        if (options.input) {
          if (!options.input.endsWith(` "${fixture.destination}"\n`)) fixture.misplaced = true;
          fixture.value = Buffer.from(/-X "([a-f0-9]+)"/.exec(options.input)![1], 'hex').toString();
        } else {
          checked();
          fixture.value = args[args.indexOf('-w') + 1];
        }
        return '';
      default: throw new Error('Unexpected command');
    }
  }
  const asyncRun = (_cmd: string, args: string[], opts: {input?: string}, cb: (error: unknown, out?: string) => void) => {
    try { cb(null, run(_cmd, args, opts)); } catch (error) { cb(error); }
  };
  Object.defineProperty(asyncRun, Symbol.for('nodejs.util.promisify.custom'), {
    value: async (cmd: string, args: string[], opts: {input?: string}) => ({ stdout: run(cmd, args, opts) }),
  });
  return { ...real, execFile: asyncRun, execFileSync: run };
});

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
beforeEach(() => {
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  fixture.destination = process.execPath;
  fixture.value = '{"keep":true}';
  fixture.missing = fixture.noDefault = fixture.refused = fixture.mismatch = fixture.misplaced = false;
  fixture.lostReads = fixture.writes = fixture.removes = fixture.confirmations = 0;
});
afterEach(() => { vi.restoreAllMocks(); Object.defineProperty(process, 'platform', platform); });

it('names and confirms a staged login before any cleanup', async () => {
  await defaultKeychainExec.writeService('fixture', '{}');
  expect(fixture.confirmations).toBe(1);
  await defaultKeychainExec.deleteService('fixture');
  expect(fixture.removes).toBe(1);
  expect(fixture.misplaced).toBe(false);
});

it('leaves staging untouched when the target cannot be confirmed', async () => {
  fixture.noDefault = fixture.missing = true;
  await expect(defaultKeychainExec.writeService('fixture', '{}')).rejects.toThrow();
  await expect(defaultKeychainExec.deleteService('fixture')).rejects.toThrow();
  expect(fixture.writes + fixture.removes).toBe(0);
});

it('reports refused and unconfirmed swap writes', async () => {
  fixture.refused = true;
  await expect(defaultKeychainExec.writeService('fixture', '{}')).rejects.toThrow();
  fixture.refused = false;
  fixture.mismatch = true;
  await expect(defaultKeychainExec.writeService('fixture', '{}')).rejects.toThrow();
  expect(fixture.removes).toBe(0);
});

it('merges into the same entry and checks the result', async () => {
  const provider = new KeychainCredentialProvider();
  await provider.writeCredentials({ accessToken: 'fixture', expiresAt: 1 });
  expect(JSON.parse(fixture.value).keep).toBe(true);
  expect(fixture.confirmations).toBe(1);
  await provider.deleteCredentials('');
  expect(fixture.removes).toBe(1);
  expect(fixture.misplaced).toBe(false);
});

it('keeps renewal reads and writes together even with a different default', async () => {
  fixture.destination = loginKeychainPath();
  expect(defaultCredentialStore.write('.', '{}')).toBe(true);
  expect(await defaultCredentialStore.writeAsync!('.', '{}')).toBe(true);
  expect(fixture.confirmations).toBe(2);
  expect(fixture.misplaced).toBe(false);
  fixture.mismatch = true;
  expect(await defaultCredentialStore.writeAsync!('.', '{}')).toBe(false);
  expect(defaultCredentialStore.write('.', '{}')).toBe(false);
});

it('renews an existing login without a default and retries only its confirmation', async () => {
  fixture.destination = loginKeychainPath();
  fixture.noDefault = true;
  fixture.lostReads = 1;
  expect(await defaultCredentialStore.writeAsync!('.', '{}')).toBe(true);
  expect(fixture.confirmations).toBe(2);
  expect(fixture.writes).toBe(1);
  fixture.lostReads = 2;
  expect(await defaultCredentialStore.writeAsync!('.', '{}')).toBe('unconfirmed');
  expect(fixture.writes).toBe(2);
  expect(fixture.confirmations).toBe(4);
});

it('reports a failed synchronous confirmation after just one read', () => {
  fixture.destination = loginKeychainPath();
  fixture.lostReads = 1;
  expect(defaultCredentialStore.write('.', '{}')).toBe(false);
  expect(fixture.confirmations).toBe(1);
  expect(fixture.writes).toBe(1);
});
