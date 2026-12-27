/**
 * The /subscription-signin skill (operator directive 2026-09-24): one proven sign-in procedure
 * installed in every agent. Asserts install, frontmatter, the load-bearing rules, and that a
 * re-run never overwrites an agent's own edits.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// One real install, read by the first two cases. The case that writes has its own folder.
let root: string;
let skillsDir: string;
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-signin-skill-'));
  skillsDir = path.join(root, 'fresh');
  fs.mkdirSync(skillsDir);
  installBuiltinSkills(skillsDir, 4042);
});
afterAll(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/init-subscriptionSigninSkill.test.ts' }); });
const skillPath = (dir = skillsDir) => path.join(dir, 'subscription-signin', 'SKILL.md');

describe('installBuiltinSkills — subscription-signin', () => {
  it('installs a user-invocable skill with valid frontmatter', () => {
    const content = fs.readFileSync(skillPath(), 'utf-8');
    expect(content).toMatch(/^---\nname: subscription-signin\n/);
    expect(content).toContain('user_invocable: "true"');
  });

  it('carries the load-bearing rules: normal browser only, no CAPTCHA work-arounds, no secrets in chat, no cross-machine copies', () => {
    const content = fs.readFileSync(skillPath(), 'utf-8');
    expect(content).toContain('Sign-ins always run in a NORMAL browser');
    expect(content).toContain('Never solve or work around a CAPTCHA');
    expect(content).toContain('Never put a password, code, or token in chat');
    expect(content).toContain('Never copy a Chrome profile or a login between machines');
    expect(content).toContain('GET /subscription-relogin');
    // Template-literal escaping survived: shell variables are literal, not interpolated away.
    expect(content).toContain('$INSTAR_PORT');
    expect(content).toContain('`GET /subscription-pool`');
  });

  it('never overwrites an existing copy', () => {
    const ownDir = path.join(root, 'customized');
    fs.mkdirSync(path.dirname(skillPath(ownDir)), { recursive: true });
    fs.writeFileSync(skillPath(ownDir), 'custom');
    installBuiltinSkills(ownDir, 4042);
    expect(fs.readFileSync(skillPath(ownDir), 'utf-8')).toBe('custom');
  });
});
