/**
 * Version safety for Antigravity pool rows (spec antigravity-ai-pro-lane §6.3):
 *  - round-6 D4: there is no enrolment guard any more (adding the first row never waits);
 *  - before a downgrade below the skip the rows move to
 *    state/subscription-pool.antigravity-held.json, and come back on the next upgrade;
 *  - the held file's name stays under the never-served / never-backed-up prefix.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { isNeverServed } from '../../src/server/fileRoutes.js';
import {
  AGY_POOL_ROW_SKIP_MIN_VERSION,
  ANTIGRAVITY_HELD_ROWS_RELATIVE,
  antigravityHeldRowsPath,
  holdAntigravityRowsBeforeDowngrade,
  makeAntigravityBeforeDowngrade,
  restoreAntigravityRowsAfterUpgrade,
  undoAntigravityHoldAfterFailedDowngrade,
} from '../../src/providers/adapters/antigravity-cli/downgradeHold.js';

const OLD = '1.3.2212';
const NEW = AGY_POOL_ROW_SKIP_MIN_VERSION;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/antigravity-pool-version-safety.test.ts' });
});
function poolDir(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-vsafe-'));
  dirs.push(d);
  return d;
}
const agyRow = (dir: string, id: string) => ({ id, nickname: id, email: `${id}@example.com`, provider: 'google' as const, framework: 'antigravity-cli' as const, configHome: path.join(dir, id, 'toolless') });
const claudeRow = (dir: string, id: string) => ({ id, nickname: id, email: `${id}@example.com`, provider: 'anthropic' as const, framework: 'claude-code' as const, configHome: path.join(dir, id) });

describe('rollback move-aside', () => {
  it('pins the held file name under the never-served, never-backed-up state/subscription-pool prefix', () => {
    expect(ANTIGRAVITY_HELD_ROWS_RELATIVE).toBe('state/subscription-pool.antigravity-held.json');
    expect(ANTIGRAVITY_HELD_ROWS_RELATIVE.startsWith('state/subscription-pool')).toBe(true);
    expect(isNeverServed(ANTIGRAVITY_HELD_ROWS_RELATIVE)).toBe(true);
    expect(isNeverServed(`.instar/${ANTIGRAVITY_HELD_ROWS_RELATIVE}`)).toBe(true);
    const backup = fs.readFileSync(path.resolve(__dirname, '../../src/core/BackupManager.ts'), 'utf8');
    expect(backup).toMatch(/const BLOCKED_PATH_PREFIXES = new Set\(\[[\s\S]*'state\/subscription-pool',[\s\S]*\]\);/);
    expect(antigravityHeldRowsPath('/x/.instar')).toBe(path.join('/x/.instar', 'state', 'subscription-pool.antigravity-held.json'));
  });

  it('a downgrade below the skip moves every Antigravity row aside, leaving the rest', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    pool.addFixture(agyRow(dir, 'antigravity-cli-2'));
    pool.addFixture(claudeRow(dir, 'claude-1'));
    const r = holdAntigravityRowsBeforeDowngrade(pool, dir, OLD);
    expect(r).toEqual({ needed: true, held: 2 });
    expect(pool.list().map((a) => a.id)).toEqual(['claude-1']);
    const held = JSON.parse(fs.readFileSync(antigravityHeldRowsPath(dir), 'utf8'));
    expect(held.rows.map((x: { id: string }) => x.id)).toEqual(['antigravity-cli-1', 'antigravity-cli-2']);
    expect(fs.statSync(antigravityHeldRowsPath(dir)).mode & 0o777).toBe(0o600);
    // A fresh load (what the older release would read) holds no Antigravity row.
    expect(new SubscriptionPool({ stateDir: dir }).list().map((a) => a.id)).toEqual(['claude-1']);
  });

  it('a move to a release that has the skip sets nothing aside', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    expect(holdAntigravityRowsBeforeDowngrade(pool, dir, NEW)).toEqual({ needed: false, held: 0 });
    expect(pool.list()).toHaveLength(1);
    expect(fs.existsSync(antigravityHeldRowsPath(dir))).toBe(false);
  });

  it('the next upgrade puts the rows back once, keeps the file, and never re-adds a removed account', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    pool.addFixture(claudeRow(dir, 'claude-1'));
    holdAntigravityRowsBeforeDowngrade(pool, dir, OLD);

    const upgraded = new SubscriptionPool({ stateDir: dir });
    expect(restoreAntigravityRowsAfterUpgrade(upgraded, dir)).toEqual({ restored: 1 });
    expect(upgraded.list().map((a) => a.id).sort()).toEqual(['antigravity-cli-1', 'claude-1']);
    expect(fs.existsSync(antigravityHeldRowsPath(dir))).toBe(true);
    expect(JSON.parse(fs.readFileSync(antigravityHeldRowsPath(dir), 'utf8')).restoredAt).toEqual(expect.any(String));
    // Removed later: a second boot must not bring it back.
    upgraded.remove('antigravity-cli-1');
    expect(restoreAntigravityRowsAfterUpgrade(new SubscriptionPool({ stateDir: dir }), dir)).toEqual({ restored: 0 });
  });

  it('with nothing held, restore is a no-op', () => {
    const dir = poolDir();
    expect(restoreAntigravityRowsAfterUpgrade(new SubscriptionPool({ stateDir: dir }), dir)).toEqual({ restored: 0 });
  });
});

describe('D4: the enrolment guard is gone', () => {
  it('the first Antigravity row is added at once, whatever the other machines run', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    expect(pool.list().map((a) => a.id)).toEqual(['antigravity-cli-1']);
    expect(fs.existsSync(path.resolve(__dirname, '../../src/providers/adapters/antigravity-cli/enrolmentGuard.ts'))).toBe(false);
    const server = fs.readFileSync(path.resolve(__dirname, '../../src/commands/server.ts'), 'utf8');
    expect(server).not.toMatch(/enrolmentGuard|makeAntigravityEnrolmentGuard/);
  });
});

describe('F6: a failed install or rollback puts the rows back at once', () => {
  it('the hook sets the rows aside and returns an undo; running it restores them now', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    pool.addFixture(claudeRow(dir, 'claude-1'));
    const logs: string[] = [];
    const undo = makeAntigravityBeforeDowngrade(pool, dir, (msg) => logs.push(msg))(OLD);
    expect(undo).toBeTypeOf('function');
    expect(pool.list().map((a) => a.id)).toEqual(['claude-1']);
    undo!();
    expect(pool.list().map((a) => a.id).sort()).toEqual(['antigravity-cli-1', 'claude-1']);
    expect(logs.some((l) => /put back/.test(l))).toBe(true);
    // A second undo (or the next boot's restore) never re-adds it twice.
    expect(undoAntigravityHoldAfterFailedDowngrade(pool, dir)).toEqual({ restored: 0 });
  });

  it('a target that has the skip sets nothing aside and returns no undo', () => {
    const dir = poolDir();
    const pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture(agyRow(dir, 'antigravity-cli-1'));
    expect(makeAntigravityBeforeDowngrade(pool, dir)(NEW)).toBeNull();
    expect(pool.list()).toHaveLength(1);
  });
});
