/**
 * Unit tests for the verify-claim skill registration (GSD cherry-pick).
 *
 * Asserts the skill is installed by `installBuiltinSkills`, has valid
 * frontmatter, is user-invocable, documents the 4-tier protocol, and that
 * re-running installBuiltinSkills is idempotent (does not overwrite a
 * user-customized copy).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// One real install, read by every case. The case that writes works on its own copy.
let root: string;
let skillsDir: string;

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-verify-claim-skill-'));
  skillsDir = path.join(root, 'fresh');
  fs.mkdirSync(skillsDir);
  installBuiltinSkills(skillsDir, 4042);
});

afterAll(() => {
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/init-verifyClaimSkill.test.ts' });
});

describe('installBuiltinSkills — verify-claim', () => {
  it('installs verify-claim/SKILL.md on fresh setup', () => {
    expect(fs.existsSync(path.join(skillsDir, 'verify-claim', 'SKILL.md'))).toBe(true);
  });

  it('SKILL.md carries valid frontmatter with name + description', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'verify-claim', 'SKILL.md'), 'utf-8');
    expect(content).toMatch(/^---\n/);
    expect(content).toContain('name: verify-claim');
    expect(content).toContain('description:');
  });

  it('is marked user-invocable', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'verify-claim', 'SKILL.md'), 'utf-8');
    expect(content).toMatch(/user_invocable:\s*"true"/);
  });

  it('documents all four verification levels', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'verify-claim', 'SKILL.md'), 'utf-8');
    expect(content).toContain('EXISTENCE');
    expect(content).toContain('SUBSTANTIVE');
    expect(content).toContain('WIRED');
    expect(content).toContain('DATA-FLOW');
  });

  it('documents the status taxonomy', () => {
    const content = fs.readFileSync(path.join(skillsDir, 'verify-claim', 'SKILL.md'), 'utf-8');
    for (const status of ['VERIFIED', 'HOLLOW', 'ORPHANED', 'STUB', 'MISSING']) {
      expect(content).toContain(status);
    }
  });

  it('is idempotent — does not overwrite a customized copy', () => {
    const ownDir = path.join(root, 'customized');
    fs.cpSync(skillsDir, ownDir, { recursive: true });
    const skillFile = path.join(ownDir, 'verify-claim', 'SKILL.md');
    fs.writeFileSync(skillFile, 'CUSTOMIZED BY USER');
    installBuiltinSkills(ownDir, 4042);
    expect(fs.readFileSync(skillFile, 'utf-8')).toBe('CUSTOMIZED BY USER');
  });
});
