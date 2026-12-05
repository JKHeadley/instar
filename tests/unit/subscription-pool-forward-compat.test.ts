/**
 * Pool forward compatibility (antigravity parity, Echo's decision 2026-12-01).
 *
 * A downgrade — an auto-rollback or a pinned older version — must never make the
 * pool unloadable because a newer release added an account of a framework the older
 * release does not know. Such a row is SKIPPED with a logged note and PRESERVED on
 * disk; every other malformed row still rejects the whole file. Both store paths are
 * covered: the legacy single file and the machine-bound authority.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SubscriptionPool, forwardCompatibleRowNote } from '../../src/core/SubscriptionPool.js';
import {
  SubscriptionPoolAuthorityReadError,
  SubscriptionPoolAuthorityStore,
  parseAccountsAuthority,
  readAuthorityFileBounded,
} from '../../src/core/SubscriptionPoolAuthority.js';

const dirs: string[] = [];
function temp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pool-fwd-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/subscription-pool-forward-compat.test.ts:cleanup' });
  }
});

const row = (over: Record<string, unknown> = {}) => ({
  id: 'acct-1', nickname: 'one', email: 'one@example.test', provider: 'anthropic', framework: 'claude-code',
  configHome: '/tmp/.c1', status: 'active', lastQuota: null, enrolledAt: '2026-12-01T00:00:00.000Z', version: 1,
  ...over,
});
const future = (over: Record<string, unknown> = {}) => row({
  id: 'future-1', nickname: 'from a newer release', provider: 'newco', framework: 'future-cli', configHome: '/tmp/.f1', ...over,
});

describe('forwardCompatibleRowNote', () => {
  it('names a well-formed row whose framework is unknown', () => {
    expect(forwardCompatibleRowNote(future())).toMatch(/future-cli/);
  });
  it('accepts antigravity-cli as a KNOWN framework (it is no row to skip)', () => {
    expect(forwardCompatibleRowNote(row({ framework: 'antigravity-cli', provider: 'google' }))).toBeNull();
  });
  it.each([
    ['a known framework with a bad status', row({ status: 'weird' })],
    ['an unknown framework missing configHome', future({ configHome: '' })],
    ['an unknown framework with an invalid id', future({ id: 'Bad Id' })],
    ['an unknown framework with an unknown status', future({ status: 'paused' })],
    ['an unknown framework that is not an id-shaped word', future({ framework: '../x' })],
    ['a non-object', 'row'],
  ])('refuses %s', (_label, value) => {
    expect(forwardCompatibleRowNote(value)).toBeNull();
  });
});

describe('parseAccountsAuthority skip option', () => {
  const validator = (r: unknown): r is { id: string } =>
    !!r && typeof r === 'object' && (r as { framework?: unknown }).framework === 'claude-code';
  const captured = (accounts: unknown[]) => {
    const file = path.join(temp(), 'accounts.json');
    fs.writeFileSync(file, JSON.stringify({ version: 1, accounts }));
    return readAuthorityFileBounded(file);
  };

  it('without the option an unknown framework still rejects the file (old behaviour)', () => {
    expect(() => parseAccountsAuthority(captured([row(), future()]), validator)).toThrow(SubscriptionPoolAuthorityReadError);
  });

  it('with the option it skips, collects and notes the row', () => {
    const skipped: unknown[] = [];
    const notes: string[] = [];
    const out = parseAccountsAuthority(captured([row(), future()]), validator, {
      skipRow: forwardCompatibleRowNote, skipped, onSkip: (id, note) => notes.push(`${id}: ${note}`),
    });
    expect(out.map((r) => r.id)).toEqual(['acct-1']);
    expect(skipped).toEqual([future()]);
    expect(notes[0]).toMatch(/^future-1: framework 'future-cli'/);
  });

  it('a skipped row still counts for duplicate ids', () => {
    expect(() => parseAccountsAuthority(captured([row({ id: 'same' }), future({ id: 'same' })]), validator, {
      skipRow: forwardCompatibleRowNote,
    })).toThrow(/duplicate-id/);
  });

  it('a malformed row is still invalid-row even with the option', () => {
    expect(() => parseAccountsAuthority(captured([row(), future({ configHome: '' })]), validator, {
      skipRow: forwardCompatibleRowNote,
    })).toThrow(/invalid-row/);
  });
});

describe('SubscriptionPool keeps a newer release\'s row (legacy file)', () => {
  it('loads ready, lists only known rows, and writes the skipped row back unchanged', () => {
    const dir = temp();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fs.writeFileSync(path.join(dir, 'subscription-pool.json'), JSON.stringify({
      version: 1, accounts: [row(), future()], lastModified: '2026-12-01T00:00:00.000Z',
    }));
    const pool = new SubscriptionPool({ stateDir: dir });
    expect(pool.getAvailability().state).toBe('ready');
    expect(pool.list().map((a) => a.id)).toEqual(['acct-1']);
    expect(pool.getSkippedRows()).toEqual([{ id: 'future-1', framework: 'future-cli' }]);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('skipped account future-1'))).toBe(true);

    pool.update('acct-1', { nickname: 'renamed' });
    const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'subscription-pool.json'), 'utf8')) as { accounts: Array<Record<string, unknown>> };
    expect(onDisk.accounts.find((a) => a.id === 'future-1')).toEqual(future());
    expect(onDisk.accounts.find((a) => a.id === 'acct-1')?.nickname).toBe('renamed');
  });

  it('refuses to add an account whose id a skipped row already holds', () => {
    const dir = temp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fs.writeFileSync(path.join(dir, 'subscription-pool.json'), JSON.stringify({ version: 1, accounts: [future()] }));
    const pool = new SubscriptionPool({ stateDir: dir });
    expect(() => pool.addFixture({
      id: 'future-1', nickname: 'x', email: 'x@example.test', provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, '.x'),
    })).toThrow(/already exists/);
  });

  it('CONTROL: a malformed row still makes the pool invalid', () => {
    const dir = temp();
    fs.writeFileSync(path.join(dir, 'subscription-pool.json'), JSON.stringify({ version: 1, accounts: [row(), row({ id: 'acct-2', status: 'weird' })] }));
    const pool = new SubscriptionPool({ stateDir: dir });
    expect(pool.getAvailability()).toEqual(expect.objectContaining({ state: 'invalid', reason: 'invalid-row' }));
  });
});

describe('SubscriptionPool keeps a newer release\'s row (machine-bound authority)', () => {
  it('a downgrade loads the authority, and the next write preserves the row', () => {
    const dir = temp();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // A "newer release" published both rows (its validator knew future-cli).
    const newer = new SubscriptionPoolAuthorityStore<{ id: string }>(dir, 'machine-a',
      (r): r is { id: string } => !!r && typeof (r as { id?: unknown }).id === 'string');
    newer.create({ version: 1, accounts: [row(), future()], lastModified: '2026-12-01T00:00:00.000Z' });

    const pool = new SubscriptionPool({ stateDir: dir, machineId: 'machine-a' });
    expect(pool.getAvailability().state).toBe('ready');
    expect(pool.list().map((a) => a.id)).toEqual(['acct-1']);
    expect(pool.getSkippedRows()).toEqual([{ id: 'future-1', framework: 'future-cli' }]);

    pool.update('acct-1', { nickname: 'renamed' });
    const reloaded = new SubscriptionPool({ stateDir: dir, machineId: 'machine-a' });
    expect(reloaded.getAvailability().state).toBe('ready');
    expect(reloaded.get('acct-1')?.nickname).toBe('renamed');
    expect(reloaded.getSkippedRows()).toEqual([{ id: 'future-1', framework: 'future-cli' }]);
    const accounts = JSON.parse(fs.readFileSync(path.join(dir, 'state', 'subscription-pool', 'accounts.json'), 'utf8')).accounts;
    expect(accounts).toContainEqual(future());
  });
});

describe('the pool holds antigravity-cli rows like any other framework', () => {
  it('adds N antigravity accounts and persists them', () => {
    const dir = temp();
    const pool = new SubscriptionPool({ stateDir: dir });
    for (const n of [1, 2]) {
      pool.addFixture({
        id: `antigravity-cli-${n}`, nickname: `Antigravity ${n}`, email: `owner${n}@example.com`, provider: 'google',
        framework: 'antigravity-cli', configHome: path.join(dir, `agy-${n}`),
      });
    }
    const reloaded = new SubscriptionPool({ stateDir: dir });
    expect(reloaded.list().filter((a) => a.framework === 'antigravity-cli').map((a) => a.id))
      .toEqual(['antigravity-cli-1', 'antigravity-cli-2']);
    expect(reloaded.getSkippedRows()).toEqual([]);
  });
});
