import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import type { MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let projectDir: string;

function setup(enabledFrameworks: string[]): void {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-migrate-'));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, '.instar', 'config.json'),
    JSON.stringify({ port: 4042, projectName: 'migrate-test', enabledFrameworks }),
  );
}

function runMigrateHooks(): MigrationResult {
  const migrator = new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 4042,
    hasTelegram: false,
    projectName: 'migrate-test',
  });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateHooks(r: MigrationResult): void }).migrateHooks(result);
  return result;
}

afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-codexHooks.test.ts:cleanup' });
});

describe('PostUpdateMigrator — Codex project hook preservation', () => {
  it('refreshes built-in scripts without touching mixed hook registrations', () => {
    setup(['codex-cli']);
    const codexDir = path.join(projectDir, '.codex');
    fs.mkdirSync(codexDir);
    const hooksPath = path.join(codexDir, 'hooks.json');
    const mixed = Buffer.from([
      '{ "hooks": { "PreToolUse": [ { "matcher": ".*", "hooks": [',
      '  { "type": "command", "command": "bash .instar/hooks/instar/dangerous-command-guard.sh" },',
      '  { "command" : "echo custom", "type":"command" }',
      ']}]}}',
    ].join('\r\n'));
    fs.writeFileSync(hooksPath, mixed);

    const result = runMigrateHooks();
    runMigrateHooks();

    expect(fs.readFileSync(hooksPath)).toEqual(mixed);
    expect(fs.existsSync(path.join(projectDir, '.instar', 'hooks', 'instar', 'stop-gate-router.js'))).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.skipped).toContain('.codex/hooks.json (project registration skipped during update)');
  });

  it.each(['codex-cli', 'claude-code'])('leaves an absent project registration alone on %s updates', (framework) => {
    setup([framework]);
    runMigrateHooks();
    expect(fs.existsSync(path.join(projectDir, '.codex', 'hooks.json'))).toBe(false);
  });
});
