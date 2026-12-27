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
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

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

  beforeAll(() => {
    root = createTempDir();
    skillsDir = path.join(root, 'fresh');
    fs.mkdirSync(skillsDir);
    installBuiltinSkills(skillsDir, 4042);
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
    // Spec requirement: the skill explicitly names §7 "Rollback cost" as input
    expect(content).toMatch(/Rollback cost/);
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
