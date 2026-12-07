/**
 * Tier 1 — directory containment by path component (src/core/pathContainment.ts)
 * and its production wiring in the resume queue and the Orders start path.
 * A string-prefix check let a sibling directory (/x/echo-2) pass for /x/echo.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isSameOrInsideDir } from '../../src/core/pathContainment.js';
import { isSameOrInsideDir as fromOrderBridge } from '../../src/orders/orderBridge.js';

describe('isSameOrInsideDir', () => {
  it('accepts the directory itself and anything nested inside it', () => {
    expect(isSameOrInsideDir('/x/echo', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo/', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo', '/x/echo/')).toBe(true);
    expect(isSameOrInsideDir('/x/echo/.worktrees/a', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo/..foo', '/x/echo')).toBe(true);
  });

  it('refuses siblings with a shared prefix, parents, other trees and .. escapes', () => {
    expect(isSameOrInsideDir('/x/echo-2', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo2', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo-other/sub', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/y/echo', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo/../echo-2', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo/..', '/x/echo')).toBe(false);
  });

  it('is the same function the Orders start path uses', () => {
    expect(fromOrderBridge).toBe(isSameOrInsideDir);
  });
});

describe('production wiring: the resume queue decides containment by path component', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');

  it('imports the shared helper', () => {
    expect(src).toContain("import { isSameOrInsideDir } from '../core/pathContainment.js';");
  });

  it('topicBindingMatches checks the drain cwd against the bound project with the helper', () => {
    const at = src.indexOf('topicBindingMatches: (topicId, cwd) => {');
    expect(at).toBeGreaterThan(0);
    const block = src.slice(at, at + 600);
    expect(block).toContain('return isSameOrInsideDir(cwd, binding.projectDir);');
    expect(block).not.toMatch(/\.startsWith\(/);
  });

  it('resolveCwd keeps the resumed cwd inside the agent home or the project with the helper', () => {
    const at = src.indexOf('resolveCwd: (topicId) => {');
    expect(at).toBeGreaterThan(0);
    const block = src.slice(at, at + 1500);
    expect(block).toContain('!isSameOrInsideDir(real, agentHomeReal) && !isSameOrInsideDir(real, fs.realpathSync(_projectDir))');
    expect(block).not.toMatch(/real\.startsWith\(/);
  });

  it('the resume respawn starts in the same directory the binding check approved', () => {
    expect(src).toContain('{ cwd: resumeDirectoryOf(entry) },');
    expect(src).not.toContain('{ cwd: entry.worktreePath ?? entry.cwd },');
    const drainer = fs.readFileSync(path.join(process.cwd(), 'src/monitoring/ResumeQueueDrainer.ts'), 'utf-8');
    expect(drainer).toContain('this.deps.topicBindingMatches(topicId, resumeDirectoryOf(entry))');
  });

  it('no project or home containment check in server.ts uses a string prefix any more', () => {
    expect(src).not.toMatch(/path\.resolve\(cwd\)\.startsWith\(/);
    expect(src).not.toMatch(/startsWith\(path\.resolve\(binding\.projectDir\)\)/);
    expect(src).not.toMatch(/real\.startsWith\(agentHomeReal\)/);
  });
});
