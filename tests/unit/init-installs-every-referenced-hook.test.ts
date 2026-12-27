/**
 * Unit test — a fresh `instar init` installs every hook file its own settings reference.
 *
 * Bug (2026-11-29, found in a throwaway agent run): init wrote settings.json entries for
 * pr-hand-lease-guard.js, doorway-scan-guard.js, scope-coherence-collector.js and
 * scope-coherence-checkpoint.js, but only the upgrade path wrote those files. A brand-new
 * agent logged MODULE_NOT_FOUND on every tool call and every stop until its first update.
 *
 * Both sides of the boundary: every `.instar/hooks/...` script a settings command points at
 * must exist, and the four named hooks must be present and non-empty.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { initProject } from '../../src/commands/init.js';
import { PRETOOL_LOOK_CHECKS } from '../../src/core/PreToolLook.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const FORMERLY_MISSING = [
  'pr-hand-lease-guard.js',
  'doorway-scan-guard.js',
  'scope-coherence-collector.js',
  'scope-coherence-checkpoint.js',
];

function collectCommands(node: unknown, out: string[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectCommands(item, out);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (key === 'command' && typeof value === 'string') out.push(value);
      else collectCommands(value, out);
    }
  }
}

describe('init installs every hook its settings reference', () => {
  let tmpDir: string;
  let projectDir: string;
  const originalCwd = process.cwd();

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-init-hooks-'));
    projectDir = path.join(tmpDir, 'fresh-agent');
    process.chdir(tmpDir);
    try {
      await initProject({ name: 'fresh-agent', skipPrereqs: true });
    } finally {
      process.chdir(originalCwd);
    }
  });

  afterAll(() => {
    process.chdir(originalCwd);
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'init-installs-every-referenced-hook.test:cleanup' });
  });

  it('writes the four hooks that were only installed by the upgrade path', () => {
    for (const file of FORMERLY_MISSING) {
      const hookPath = path.join(projectDir, '.instar', 'hooks', 'instar', file);
      expect(fs.existsSync(hookPath), `${file} missing after init`).toBe(true);
      expect(fs.statSync(hookPath).size, `${file} is empty`).toBeGreaterThan(0);
    }
  });

  it('every instar hook script referenced in .claude/settings.json exists on disk', () => {
    const settings = JSON.parse(fs.readFileSync(path.join(projectDir, '.claude', 'settings.json'), 'utf-8'));
    const commands: string[] = [];
    collectCommands(settings, commands);

    const referenced = new Set<string>();
    for (const command of commands) {
      for (const match of command.matchAll(/\.instar\/hooks\/instar\/([A-Za-z0-9._-]+)/g)) {
        referenced.add(match[1]);
      }
    }
    // The one look names the checks it starts; they must be on disk just the same.
    expect(referenced.has('pretool-look.js')).toBe(true);
    for (const file of Object.values(PRETOOL_LOOK_CHECKS).flat()) referenced.add(file);
    // Guard against a vacuous pass: the four formerly missing hooks are referenced.
    for (const file of FORMERLY_MISSING) expect(referenced.has(file), `${file} not referenced`).toBe(true);

    const missing = [...referenced].filter(
      (file) => !fs.existsSync(path.join(projectDir, '.instar', 'hooks', 'instar', file)),
    );
    expect(missing).toEqual([]);
  });
});
