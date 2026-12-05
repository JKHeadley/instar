/**
 * Integration — Migration Parity for the Pi pre-tool guard (docs/specs/pi-pretool-guard.md §2.5, §4.1):
 *  - an existing agent receives pi-pretool-guard.js through PostUpdateMigrator's always-overwrite
 *    hook step (stale content replaced, mode 0644, byte-equal to the rendering, idempotent);
 *  - `instar init` and the migrator ship the same bytes;
 *  - the updated command guard and the Pi-capable adapter land together, so a Pi launch after the
 *    update passes its checks;
 *  - the awareness entry names Pi.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { preparePiGuardLaunch, renderPiGuardExtension } from '../../src/providers/adapters/pi-cli/guardExtension.js';
import { eligibleEntries } from '../../src/awareness/registry.js';

let dir: string;
let stateDir: string;
let migrator: PostUpdateMigrator;
const extPath = () => path.join(stateDir, 'hooks', 'instar', 'pi-pretool-guard.js');

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-guard-migration-'));
  stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'test', port: 4321 }));
  migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4321, projectName: 'test', hasTelegram: false });
});
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pi-pretool-guard-migration.test:cleanup' }));

describe('Pi guard extension migration', () => {
  it('an existing agent without the extension receives it, mode 0644, byte-equal to the rendering', () => {
    const r = migrator.repairCompactionRecoveryHooks();
    expect(r.errors.filter((e) => e.includes('pi-pretool-guard'))).toEqual([]);
    expect(fs.readFileSync(extPath(), 'utf8')).toBe(renderPiGuardExtension());
    expect(fs.statSync(extPath()).mode & 0o777).toBe(0o644);
    expect(r.upgraded.some((u) => u.includes('pi-pretool-guard.js'))).toBe(true);
  });

  it('a stale or hand-edited extension is overwritten on the next update', () => {
    fs.writeFileSync(extPath(), '// old extension');
    migrator.repairCompactionRecoveryHooks();
    expect(fs.readFileSync(extPath(), 'utf8')).toBe(renderPiGuardExtension());
  });

  it('is idempotent', () => {
    const before = fs.readFileSync(extPath(), 'utf8');
    migrator.repairCompactionRecoveryHooks();
    expect(fs.readFileSync(extPath(), 'utf8')).toBe(before);
  });

  it('init and the migrator ship the same content', () => {
    expect(migrator.getHookContent('pi-pretool-guard')).toBe(renderPiGuardExtension());
  });

  it('after the update, a Pi launch passes its adapter and command-guard checks', () => {
    const r = preparePiGuardLaunch({ agentHome: dir, nodePath: process.execPath, engineVersion: '0.78.1', argv: ['pi'] });
    expect(r.argv).toContain('-e');
    expect(r.extensionState).toBe('unchanged');
  });

  it('the awareness entry names Pi for every agent', () => {
    const entry = eligibleEntries({ hasTelegram: false } as never).find((e) => e.id === 'engine-pretool-guards');
    expect(entry).toBeDefined();
    expect(JSON.stringify(entry)).toMatch(/Pi sessions and jobs run the dangerous-command guard/);
  });
});
