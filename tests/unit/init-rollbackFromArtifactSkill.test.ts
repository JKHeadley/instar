/**
 * Unit tests for the rollback-from-artifact skill registration
 * (PR-REVIEW-HARDENING Phase A commit 6).
 *
 * Asserts the skill is installed by `installBuiltinSkills`, has the
 * expected structure (SKILL.md present, frontmatter valid, user_invocable
 * set to false), and that re-running installBuiltinSkills is idempotent
 * (does not overwrite a user's customized copy).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { PostUpdateMigrator, skillBodyHash } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const V1_FILE = path.join(__dirname, '..', 'fixtures', 'skills', 'rollback-from-artifact-v1.md');

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-rollback-skill-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/init-rollbackFromArtifactSkill.test.ts:23' });
}

describe('installBuiltinSkills — rollback-from-artifact', () => {
  // One real install, read by every case. The case that writes works on its own copy.
  let root: string;
  let skillsDir: string;
  /** The skill as every version before this change installed it. Who authorizes an undo is named by the installed skill. */
  let V1: string;

  beforeAll(() => {
    root = createTempDir();
    skillsDir = path.join(root, 'fresh');
    fs.mkdirSync(skillsDir);
    installBuiltinSkills(skillsDir, 4042);
    const installed = fs.readFileSync(path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'), 'utf-8');
    const who = installed.match(/- \*\*Authorization\*\* — (\w+)'s explicit approval/)![1];
    V1 = fs.readFileSync(V1_FILE, 'utf-8').replaceAll('@@WHO@@', who);
  });

  afterAll(() => cleanup(root));

  it('installs rollback-from-artifact/SKILL.md on fresh setup', () => {
    const skillFile = path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md');
    expect(fs.existsSync(skillFile)).toBe(true);
  });

  it('SKILL.md carries valid frontmatter with name and description', () => {
    const content = fs.readFileSync(
      path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'),
      'utf-8',
    );
    expect(content).toMatch(/^---\n/);
    expect(content).toContain('name: rollback-from-artifact');
    expect(content).toContain('description:');
  });

  it('is marked not user-invocable', () => {
    const content = fs.readFileSync(
      path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'),
      'utf-8',
    );
    expect(content).toMatch(/user_invocable:\s*"false"/);
  });

  it('mentions the required sections (when-to-fire, procedure, hard rules)', () => {
    const content = fs.readFileSync(
      path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'),
      'utf-8',
    );
    expect(content).toContain('When this fires');
    expect(content).toContain('Procedure');
    expect(content).toContain('Hard rules');
    expect(content).toContain('signal-vs-authority.md');
    // The skill names the usual heading of the undo plan it takes as input
    expect(content).toMatch(/Rollback cost/);
  });

  it('finds the undo plan by meaning, picks the right member of a group report, and still asks for authorization', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'), 'utf-8');
    expect(content).not.toContain('§7');
    expect(content).toContain('by what its heading means');
    expect(content).toContain('A clearly labelled line or paragraph counts like a heading');
    expect(content).toContain('take the plan of the member the authorization names');
    expect(content).toContain('if two plans for the same change differ in what they do');
    expect(content).toContain('tell whoever authorized the undo which file, which member (if there are several) and which heading or label');
    const authorization = V1.match(/- \*\*Authorization\*\*.*/)![0];
    expect(content.split('\n')).toContain(authorization);
  });

  it('stops before the revert when one commit holds more than was authorized', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'), 'utf-8');
    const compare = content.indexOf('If the commit holds more than was authorized, STOP before preparing the revert');
    expect(compare).toBeGreaterThan(content.indexOf('2. **Identify the target commit.**'));
    expect(compare).toBeLessThan(content.indexOf('Run `git revert <SHA>`'));
  });

  it('an update changes the installed old text in every copy once, and keeps a line somebody wrote', () => {
    const home = path.join(root, 'updated');
    const files = ['.instar', '.claude', '.agents'].map((dir) => path.join(home, dir, 'skills', 'rollback-from-artifact', 'SKILL.md'));
    const own = V1.replace('   - Extract the §7 "Rollback cost" section.\n', '   - Extract the section our team calls "Way back".\n') + '\nA note of our own.\n';
    const stamped = V1.replace('\n---\n', `\nx-instar-stamp: ${skillBodyHash(V1)}\n---\n`);
    files.forEach((file, i) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, [V1, stamped, own][i]);
    });
    const update = () => {
      const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
      const migrator = new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
      (migrator as unknown as { migrateApprovalWhereRequired(r: typeof result): void }).migrateApprovalWhereRequired(result);
      return result;
    };
    expect(update().errors).toEqual([]);
    const [canonical, rendering, edited] = files.map((file) => fs.readFileSync(file, 'utf-8'));
    const fresh = fs.readFileSync(path.join(skillsDir, 'rollback-from-artifact', 'SKILL.md'), 'utf-8');
    expect(canonical).not.toContain('§7');
    expect(skillBodyHash(canonical)).toBe(skillBodyHash(fresh));
    expect(skillBodyHash(rendering)).toBe(skillBodyHash(canonical));
    expect(rendering).toContain(`x-instar-stamp: ${skillBodyHash(canonical)}`);
    expect(edited).toContain('   - Extract the section our team calls "Way back".\n   - Refuse to proceed if the section is missing');
    expect(edited).toContain('A note of our own.');
    expect(update().upgraded).toEqual([]);
    expect(files.map((file) => fs.readFileSync(file, 'utf-8'))).toEqual([canonical, rendering, edited]);
  });

  it('is idempotent — re-run does not overwrite a customized copy', () => {
    const ownDir = path.join(root, 'customized');
    fs.cpSync(skillsDir, ownDir, { recursive: true });
    const skillFile = path.join(ownDir, 'rollback-from-artifact', 'SKILL.md');
    const customMarker = '\n\n<!-- USER CUSTOMIZATION MARKER -->\n';
    fs.writeFileSync(skillFile, fs.readFileSync(skillFile, 'utf-8') + customMarker);

    installBuiltinSkills(ownDir, 4042);
    const content = fs.readFileSync(skillFile, 'utf-8');
    expect(content).toContain('USER CUSTOMIZATION MARKER');
  });
});
