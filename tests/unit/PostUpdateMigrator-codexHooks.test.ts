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

  const SKILL_COPY = '.claude/skills/autonomous/hooks/autonomous-stop-hook.sh';
  const OWN_COPY = '.instar/hooks/instar/autonomous/autonomous-stop-hook.sh';
  const register = (file: string): string => {
    const hooksPath = path.join(projectDir, '.codex', 'hooks.json');
    fs.mkdirSync(path.dirname(hooksPath), { recursive: true });
    const text = JSON.stringify({ hooks: { Stop: [{ matcher: '', hooks: [{ type: 'command', command: `bash ${path.join(projectDir, file)} --codex` }, { type: 'command', command: 'echo custom' }] }] } });
    fs.writeFileSync(hooksPath, text);
    return text;
  };

  it('a Codex-only agent that names the stop hook without having it gets the file; the registration stays byte for byte', () => {
    setup(['codex-cli']);
    const text = register(SKILL_COPY);
    expect(runMigrateHooks().errors).toEqual([]);
    expect(fs.readFileSync(path.join(projectDir, SKILL_COPY), 'utf-8')).toBe(fs.readFileSync(path.join(process.cwd(), SKILL_COPY), 'utf-8'));
    expect(fs.readFileSync(path.join(projectDir, '.codex', 'hooks.json'), 'utf-8')).toBe(text);
    expect(fs.existsSync(path.join(projectDir, OWN_COPY))).toBe(false);
    // the folder alone does not make it a Claude agent: the settings decide, so no Claude settings are written
    const later = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'migrate-test' }).migrate();
    expect(later.skipped).toContain('.claude/settings.json (skipped — claude-code not in enabledFrameworks)');
    expect(fs.existsSync(path.join(projectDir, '.claude', 'settings.json'))).toBe(false);
  });

  it('an own copy is renewed on update, also after Claude was added', () => {
    setup(['claude-code', 'codex-cli']);
    fs.mkdirSync(path.dirname(path.join(projectDir, OWN_COPY)), { recursive: true });
    fs.writeFileSync(path.join(projectDir, OWN_COPY), 'old');
    runMigrateHooks();
    expect(fs.readFileSync(path.join(projectDir, OWN_COPY), 'utf-8')).toContain('continuation_decision');
  });

  it('a Codex-only agent that does not name the hook gets no file', () => {
    setup(['codex-cli']);
    runMigrateHooks();
    expect(fs.existsSync(path.join(projectDir, '.claude'))).toBe(false);
    expect(fs.existsSync(path.join(projectDir, OWN_COPY))).toBe(false);
  });

  it.each(['codex-cli', 'claude-code'])('leaves an absent project registration alone on %s updates', (framework) => {
    setup([framework]);
    runMigrateHooks();
    expect(fs.existsSync(path.join(projectDir, '.codex', 'hooks.json'))).toBe(false);
  });
});
