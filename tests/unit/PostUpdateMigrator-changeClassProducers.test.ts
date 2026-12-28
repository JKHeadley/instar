// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * fix-classification §9: the instar-dev SKILL and side-effects template carry the Change class
 * line; existing agents receive it only through this migration (Migration Parity 5b).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = ['skills', 'instar-dev', 'SKILL.md'];
const TEMPLATE = ['skills', 'instar-dev', 'templates', 'side-effects-artifact.md'];
const cleanups: Array<() => void> = [];
afterEach(() => { while (cleanups.length) cleanups.pop()!(); });

function tmpProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'change-class-mig-'));
  cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-changeClassProducers.test.ts' }));
  return dir;
}
function install(dir: string, rel: string[], content: string): string {
  const p = path.join(dir, '.claude', ...rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  return p;
}
function run(dir: string) {
  const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar') } as ConstructorParameters<typeof PostUpdateMigrator>[0]);
  const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
  (m as unknown as { migrateChangeClassProducers: (r: typeof result) => void }).migrateChangeClassProducers(result);
  return result;
}

describe('migrateChangeClassProducers', () => {
  it('upgrades stock copies (even ones carrying older markers) and is idempotent', () => {
    const dir = tmpProject();
    const skill = install(dir, SKILL, '# /instar-dev\n\nFRACTAL_8020_TRIAGE older content\n');
    const tpl = install(dir, TEMPLATE, '# Side-Effects Review\n\n## 6. External surfaces\nMulti-machine posture\n');
    const first = run(dir);
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toHaveLength(2);
    expect(fs.readFileSync(skill, 'utf8')).toContain('## Change class (every PR that ships something)');
    expect(fs.readFileSync(tpl, 'utf8')).toContain('**Change class:**');
    expect(run(dir).upgraded).toEqual([]);
  });
  it('leaves customized copies untouched and reports them', () => {
    const dir = tmpProject();
    const skill = install(dir, SKILL, 'my own instar-dev notes\n');
    const r = run(dir);
    expect(fs.readFileSync(skill, 'utf8')).toBe('my own instar-dev notes\n');
    expect(r.skipped.some((s) => s.includes('customized'))).toBe(true);
  });
});

describe('the installed-safe-merge shim (fix-classification §2)', () => {
  it('resolves in a scaffolded agent home and runs the installed safe-merge', async () => {
    const { execFileSync } = await import('node:child_process');
    const dir = tmpProject();
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar') } as ConstructorParameters<typeof PostUpdateMigrator>[0]);
    const shim = path.join(dir, '.instar', 'scripts', 'safe-merge.sh');
    fs.mkdirSync(path.dirname(shim), { recursive: true });
    fs.writeFileSync(shim, m.getSafeMergeShim(path.join(repoRoot, 'scripts', 'safe-merge.mjs')), { mode: 0o755 });
    const caps = JSON.parse(execFileSync('bash', [shim, '--capabilities'], { encoding: 'utf8' }));
    expect(caps.changeClass).toMatchObject({ contract: 1 });
    expect(caps.features).toContain('change-class');
  });
  it('refuses loudly when the installed safe-merge is missing', async () => {
    const { spawnSync } = await import('node:child_process');
    const dir = tmpProject();
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar') } as ConstructorParameters<typeof PostUpdateMigrator>[0]);
    const shim = path.join(dir, 'safe-merge.sh');
    fs.writeFileSync(shim, m.getSafeMergeShim(path.join(dir, "it's-missing.mjs")), { mode: 0o755 });
    const r = spawnSync('bash', [shim, '--capabilities'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/installed safe-merge is missing/);
  });
  it('the spec-converge SKILL carries the reviewer question and is migrated', () => {
    expect(fs.readFileSync(path.join(repoRoot, 'skills', 'spec-converge', 'SKILL.md'), 'utf8')).toContain('docs/specs/fix-classification.md §10');
    const dir = tmpProject();
    const p = install(dir, ['skills', 'spec-converge', 'SKILL.md'], '# /spec-converge\nold\n');
    run(dir);
    expect(fs.readFileSync(p, 'utf8')).toContain('class-challenged');
  });
  it('keeps a local note under an existing legacy heading and adds the question once', () => {
    const dir = tmpProject();
    const skill = install(dir, ['skills', 'spec-converge', 'SKILL.md'],
      '# /spec-converge\ndocs/specs/fix-classification.md §10\n## Simplest robust route\nLocal review note.\n');
    expect(run(dir).errors).toEqual([]);
    const once = fs.readFileSync(skill, 'utf8');
    expect(once).toContain('## Simplest robust route\n\nBefore committing to a design, name the smallest useful result');
    expect(once).toContain('Local review note.');
    expect(run(dir).upgraded).toEqual([]);
    expect(fs.readFileSync(skill, 'utf8')).toBe(once);
  });
  it('copies that already carry the change-class text still receive the simplest-route question', () => {
    const dir = tmpProject();
    const tpl = install(dir, TEMPLATE, '# Side-Effects Review\n**Change class:**\n## 6. External surfaces\n');
    const skill = install(dir, ['skills', 'spec-converge', 'SKILL.md'], '# /spec-converge\ndocs/specs/fix-classification.md §10\nLocal review note.\n');
    const dev = install(dir, SKILL, '# /instar-dev\n## Change class (every PR that ships something)\n');
    expect(run(dir).errors).toEqual([]);
    expect(fs.readFileSync(dev, 'utf8')).toContain('**1b. Simplest robust route**');
    expect(fs.readFileSync(tpl, 'utf8')).toContain('simplestRobustRoute');
    expect(fs.readFileSync(skill, 'utf8')).toContain('simplestRobustRoute');
    expect(fs.readFileSync(skill, 'utf8')).toContain('Local review note.');
    expect(fs.readFileSync(skill, 'utf8')).toContain('Before committing to a design, name the smallest useful result');
    expect(run(dir).upgraded).toEqual([]);
  });
  it('the instar-dev merge step runs the installed shim, not the working-tree script', () => {
    const skill = fs.readFileSync(path.join(repoRoot, 'skills', 'instar-dev', 'SKILL.md'), 'utf8');
    expect(skill).toContain('.instar/scripts/safe-merge.sh <PR#> --squash --admin');
    expect(skill).not.toContain('Perform the merge with `node scripts/safe-merge.mjs');
  });
});
