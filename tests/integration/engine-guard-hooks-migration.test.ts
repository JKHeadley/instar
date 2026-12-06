/**
 * Integration — Migration Parity for the engine pre-tool guards
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.6, §4.1):
 *  - an existing agent receives the adapter through PostUpdateMigrator's always-overwrite hook step
 *    (stale content replaced, executable, byte-equal to the shipped literal, idempotent);
 *  - `instar init` and the migrator ship the same bytes;
 *  - the awareness entry reaches both new and existing agents through the one registry block.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { eligibleEntries, renderRegistrySection } from '../../src/awareness/registry.js';

let dir: string;
let stateDir: string;
let migrator: PostUpdateMigrator;
const adapterPath = () => path.join(stateDir, 'hooks', 'instar', 'engine-pretool-adapter.js');

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-guard-migration-'));
  stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'test', port: 4321 }));
  migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4321, projectName: 'test', hasTelegram: false });
});
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'engine-guard-hooks-migration.test:cleanup' }));

describe('engine pre-tool adapter migration', () => {
  it('an existing agent without the adapter receives it, executable, byte-equal to the literal', () => {
    const r = migrator.repairCompactionRecoveryHooks();
    expect(r.errors.filter((e) => e.includes('engine-pretool-adapter'))).toEqual([]);
    expect(fs.readFileSync(adapterPath(), 'utf8')).toBe(PostUpdateMigrator.getEnginePretoolAdapter());
    expect(fs.statSync(adapterPath()).mode & 0o111).toBeTruthy();
    expect(r.upgraded.some((u) => u.includes('engine-pretool-adapter.js'))).toBe(true);
  });

  it('a stale or hand-edited adapter is overwritten on the next update (always-overwrite)', () => {
    fs.writeFileSync(adapterPath(), '// old adapter');
    migrator.repairCompactionRecoveryHooks();
    expect(fs.readFileSync(adapterPath(), 'utf8')).toBe(PostUpdateMigrator.getEnginePretoolAdapter());
  });

  it('is idempotent: a second run leaves identical bytes', () => {
    const before = fs.readFileSync(adapterPath(), 'utf8');
    migrator.repairCompactionRecoveryHooks();
    expect(fs.readFileSync(adapterPath(), 'utf8')).toBe(before);
  });

  it('init and the migrator ship the same content', () => {
    expect(migrator.getHookContent('engine-pretool-adapter')).toBe(PostUpdateMigrator.getEnginePretoolAdapter());
  });

  it('the literal has no require and no static import (runs as CommonJS or ES module)', () => {
    const src = PostUpdateMigrator.getEnginePretoolAdapter();
    expect(src).not.toMatch(/\brequire\(/);
    expect(src).not.toMatch(/^\s*import\s/m);
  });
});

describe('agent awareness', () => {
  it('the registry carries the pre-tool guards entry for new and existing agents', () => {
    const entry = eligibleEntries({ port: 4321, hasTelegram: false }).find((e) => e.id === 'engine-pretool-guards');
    expect(entry?.title).toBe('Pre-tool guards on Antigravity, Gemini CLI and Pi');
    const section = renderRegistrySection({ port: 4321, hasTelegram: false });
    expect(section).toContain('Pre-tool guards on Antigravity, Gemini CLI and Pi');
  });
});
