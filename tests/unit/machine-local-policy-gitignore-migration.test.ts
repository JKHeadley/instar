/**
 * Threadline machine-local pairing policy: existing agents get the policy
 * folders in their .gitignore files through the update migration, once, and
 * no .gitignore is created where none existed.
 * Spec: docs/specs/threadline-machine-local-pairing-policy.md (Files, Fences).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const OP = 'tests/unit/machine-local-policy-gitignore-migration.test.ts';

function runMigration(projectDir: string, stateDir: string): MigrationResult {
  const migrator = new PostUpdateMigrator({ projectDir, stateDir, port: 4042, hasTelegram: false, projectName: 'test' });
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateMachineLocalPolicyGitignore(r: MigrationResult): void }).migrateMachineLocalPolicyGitignore(r);
  return r;
}

const count = (file: string, entry: string): number =>
  fs.readFileSync(file, 'utf-8').split('\n').filter((l) => l.trim() === entry).length;

describe('machine-local pairing policy: gitignore migration for existing agents', () => {
  let projectDir: string;
  let stateDir: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'instar-mlp-gi-'));
    stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: `${OP}:cleanup` });
  });

  it('adds each folder once to both existing .gitignore files and is idempotent', () => {
    const project = path.join(projectDir, '.gitignore');
    const state = path.join(stateDir, '.gitignore');
    fs.writeFileSync(project, 'node_modules/\n');
    fs.writeFileSync(state, 'logs/\n');

    const first = runMigration(projectDir, stateDir);
    const second = runMigration(projectDir, stateDir);

    expect(first.errors).toEqual([]);
    expect(first.upgraded.length).toBe(4);
    expect(second.upgraded).toEqual([]);
    expect(count(project, '.instar/machine/')).toBe(1);
    expect(count(project, '.instar/state/machine-local/')).toBe(1);
    expect(count(project, 'node_modules/')).toBe(1);
    expect(count(state, 'machine/')).toBe(1);
    expect(count(state, 'state/machine-local/')).toBe(1);
  });

  it('adds the folder line even when a file inside it is already listed', () => {
    const project = path.join(projectDir, '.gitignore');
    fs.writeFileSync(project, '.instar/machine/signing-key.pem\n');
    runMigration(projectDir, stateDir);
    expect(count(project, '.instar/machine/')).toBe(1);
    expect(count(project, '.instar/machine/signing-key.pem')).toBe(1);
  });

  it('creates no .gitignore where none existed', () => {
    const r = runMigration(projectDir, stateDir);
    expect(r.errors).toEqual([]);
    expect(fs.existsSync(path.join(projectDir, '.gitignore'))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, '.gitignore'))).toBe(false);
  });
});
