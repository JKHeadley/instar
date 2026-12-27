/**
 * Unit tests for the iterative-converging-audit skill registration.
 *
 * Asserts the skill is installed by `installBuiltinSkills`, has valid
 * frontmatter, is user-invocable, documents the audit→fix→re-audit loop and
 * the convergence criterion, and that re-running installBuiltinSkills is
 * idempotent (does not overwrite a user-customized copy).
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
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-iterative-audit-skill-'));
  skillsDir = path.join(root, 'fresh');
  fs.mkdirSync(skillsDir);
  installBuiltinSkills(skillsDir, 4042);
});

afterAll(() => {
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/init-iterativeConvergingAuditSkill.test.ts' });
});

const skillPath = (dir = skillsDir) => path.join(dir, 'iterative-converging-audit', 'SKILL.md');

describe('installBuiltinSkills — iterative-converging-audit', () => {
  it('installs iterative-converging-audit/SKILL.md on fresh setup', () => {
    expect(fs.existsSync(skillPath())).toBe(true);
  });

  it('SKILL.md carries valid frontmatter and is user-invocable', () => {
    const content = fs.readFileSync(skillPath(), 'utf-8');
    expect(content).toMatch(/^---\n/);
    expect(content).toContain('name: iterative-converging-audit');
    expect(content).toContain('description:');
    expect(content).toContain('user_invocable: "true"');
  });

  it('documents the convergence loop + the honest-incompleteness rule', () => {
    const content = fs.readFileSync(skillPath(), 'utf-8');
    expect(content).toContain('RE-AUDIT');
    expect(content).toContain('zero new discoveries');
    expect(content).toMatch(/INCOMPLETE/);
    expect(content).toContain('STANDARDS-REGISTRY.md'); // ties to the constitution standard
  });

  it('re-running installBuiltinSkills does NOT overwrite a customized copy (idempotent)', () => {
    const ownDir = path.join(root, 'customized');
    fs.cpSync(skillsDir, ownDir, { recursive: true });
    const custom = '---\nname: iterative-converging-audit\n---\n\n# customized by user\n';
    fs.writeFileSync(skillPath(ownDir), custom);
    installBuiltinSkills(ownDir, 4042);
    expect(fs.readFileSync(skillPath(ownDir), 'utf-8')).toBe(custom);
  });
});
