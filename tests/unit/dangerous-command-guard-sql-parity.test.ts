import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';

const ROOT = path.resolve(import.meta.dirname, '../..');

function migratorGuard(): string {
  const migrator = new PostUpdateMigrator({
    stateDir: '/tmp/sql-shape-parity', projectDir: '/tmp/sql-shape-parity',
    port: 4042, sessions: { claudePath: 'claude' },
  } as never);
  return (migrator as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
}

describe('dangerous-command SQL-shape writer parity', () => {
  it('keeps init and the always-overwrite migrator on the shaped matcher contract', () => {
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migrator = migratorGuard();
    for (const marker of ['for sql_spec in', 'SQL must look like a statement', 'sql_pattern']) {
      expect(init).toContain(marker);
      expect(migrator).toContain(marker);
    }
    expect((init.match(/for sql_spec in/g) ?? [])).toHaveLength(1);
    expect((migrator.match(/for sql_spec in/g) ?? [])).toHaveLength(1);
  });

  it('keeps every non-SQL risky pattern byte-present in both writers', () => {
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migrator = migratorGuard();
    const patterns = [
      ['git', 'push', '--force'].join(' '),
      ['git', 'push', '-f'].join(' '),
      ['git', 'reset', '--hard'].join(' '),
      ['git', 'clean', '-fd'].join(' '),
    ];
    for (const pattern of patterns) {
      expect(init).toContain(pattern);
      expect(migrator).toContain(pattern);
    }
  });

  it('keeps the complete six-pattern catastrophic floor in both writers', () => {
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migrator = migratorGuard();
    const patterns = [
      ['rm', '-rf', '/'].join(' '),
      ['rm', '-rf', '~'].join(' '),
      ['>', '/dev/sda'].join(' '),
      ['dd', 'if='].join(' '),
      [':()', '{', ':|:&', '};', ':'].join(''),
    ];
    for (const pattern of patterns) {
      expect(init).toContain(pattern);
      expect(migrator).toContain(pattern);
    }
    expect(init).toContain(['mk', 'fs', '\\\\.'].join(''));
    expect(migrator).toContain(['mk', 'fs', '\\.'].join(''));
  });

  it('gives the same plain catastrophic refusal in all three copies, with no manual task for a person', () => {
    const refusal =
      'This command is always refused. There is no approval for it, and no one is asked to run it. ' +
      'Stop and say plainly what you were trying to do.';
    const template = fs.readFileSync(path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), 'utf8');
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migrator = migratorGuard();
    for (const copy of [template, init, migrator]) {
      expect(copy).toContain(refusal);
      expect(copy).not.toMatch(/must execute/i);
    }
  });

  it('refuses an agent-run agent deletion (with its skip flag) in all three copies', () => {
    // Built by join so this file's own text never trips the guard it tests.
    const patterns = [['instar[^ ]*', 'nuke'].join(' '), ['cli.js', 'nuke'].join(' ')];
    const template = fs.readFileSync(path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), 'utf8');
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migrator = migratorGuard();
    for (const copy of [template, init, migrator]) {
      for (const pattern of patterns) expect(copy).toContain(pattern);
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-d140-'));
    const run = (command: string) => spawnSync('bash', [path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), JSON.stringify({ command })], {
      env: { ...process.env, CLAUDE_PROJECT_DIR: tmp }, encoding: 'utf8',
    });
    for (const command of [
      ['instar', 'nuke', 'some-agent', '--yes'].join(' '),
      ['npx', 'instar', 'nuke', 'some-agent', '--yes'].join(' '),
      ['node', 'dist/cli.js', 'nuke', 'some-agent', '--yes'].join(' '),
    ]) {
      expect(run(command).status).toBe(2);
    }
    expect(run(['instar', 'status'].join(' ')).status).toBe(0);
  });
});
