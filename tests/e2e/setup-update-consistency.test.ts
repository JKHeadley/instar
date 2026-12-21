import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PostUpdateMigrator, skillBodyHash } from '../../src/core/PostUpdateMigrator.js';
import { createTempProject, type TempProject } from '../helpers/setup.js';

let p: TempProject;
beforeEach(() => {
  p = createTempProject();
  vi.stubEnv('HOME', p.dir);
  fs.writeFileSync(path.join(p.stateDir, 'config.json'), JSON.stringify({ projectName: 'fixture', port: 49999 }));
});
afterEach(() => { vi.unstubAllEnvs(); p.cleanup(); });

function migrate() {
  return new PostUpdateMigrator({
    projectDir: p.dir, stateDir: p.stateDir, port: 49999, hasTelegram: false, projectName: 'fixture',
  }).migrateAsync();
}
function put(relative: string, body: string) {
  const name = path.join(p.dir, relative);
  fs.mkdirSync(path.dirname(name), { recursive: true });
  fs.writeFileSync(name, body, { mode: 0o755 });
  return name;
}
const read = (name: string) => fs.readFileSync(name, 'utf8');
const oldHint = 'SEVERITY=$(cat /tmp/instar-git-sync-severity 2>/dev/null || echo "clean")';
const document = '---\nname: git-sync\ndescription: Synchronize the fixture.\n---\n   ' + oldHint + '\nLocal instructions remain.\n';
const rendered = document.replace('name:', 'x-instar-stamp: ' + skillBodyHash(document) + '\nname:');

describe('setup and update consistency in a disposable installation', () => {
  it('refreshes the helper and repairs a partially updated set of skills twice', async () => {
    const helper = put('.instar/scripts/browser/chrome-input.sh', '# old helper\n');
    const canonical = put('.instar/skills/git-sync/SKILL.md', document);
    const copies = ['.claude', '.agents'].map(d => put(d + '/skills/git-sync/SKILL.md', rendered));
    const first = await migrate();
    const helperErrors = first.errors.filter(e => /git-sync|browser/.test(e));
    expect(helperErrors, JSON.stringify(helperErrors)).toEqual([]);
    expect(read(helper)).toEqual(read('src/templates/scripts/browser/chrome-input.sh'));
    const updated = read(canonical);
    expect(updated).not.toContain(oldHint);
    expect(updated).toContain('Local instructions remain.');
    const expected = copies.map(read);
    for (const copy of expected) {
      expect(copy).toContain('Local instructions remain.');
      expect(copy).not.toContain(oldHint);
      expect(copy).toContain('x-instar-stamp: ' + skillBodyHash(updated));
    }
    fs.writeFileSync(copies[1], rendered);
    await migrate();
    expect(copies.map(read)).toEqual(expected);
    await migrate();
    expect([canonical, ...copies].map(read)).toEqual([updated, ...expected]);
  }, 60000);

  it.each([
    { enabledFrameworks: ['claude-code'], expected: true },
    { enabledFrameworks: ['codex-cli'], expected: false },
    { enabledFrameworks: ['pi-cli'], expected: false },
    { enabledFrameworks: ['codex-cli', 'claude-code'], expected: true },
    { enabledFrameworks: undefined, expected: true },
  ])('repairs a missing sync helper according to framework eligibility ($enabledFrameworks)', async ({ enabledFrameworks, expected }) => {
    const file = path.join(p.dir, '.claude', 'scripts', 'git-sync-gate.sh');
    const config = path.join(p.stateDir, 'config.json');
    fs.writeFileSync(config, JSON.stringify({ projectName: 'fixture', port: 49999, enabledFrameworks }));
    expect(fs.existsSync(file)).toBe(false);
    const first = await migrate();
    expect(first.errors.filter(e => e.includes('git-sync gate'))).toEqual([]);
    expect(fs.existsSync(file)).toBe(expected);
    if (expected) expect(read(file)).toBe(read('src/templates/scripts/git-sync-gate.sh'));
    const second = await migrate();
    expect(second.upgraded).not.toContain('git-sync gate model hint');
    expect(fs.existsSync(file)).toBe(expected);
  }, 60000);

  const oldCopies: string[] = JSON.parse(read('tests/fixtures/setup-update/managed.json'));
  it.each([0, 1])('upgrades managed revision %i and restores a compatible copy on retry', async index => {
    const gate = put('.claude/scripts/git-sync-gate.sh', oldCopies[index]);
    const expected = read('src/templates/scripts/git-sync-gate.sh');
    const mode = fs.statSync(gate).mode;
    const first = await migrate();
    expect(first.errors.filter(e => e.includes('git-sync gate'))).toEqual([]);
    expect(read(gate)).toBe(expected);
    expect(fs.statSync(gate).mode).toBe(mode);
    const installed = fs.statSync(gate).ino;
    await migrate();
    expect(fs.statSync(gate).ino).toBe(installed);
    fs.writeFileSync(gate, oldCopies[index]);
    await migrate();
    expect(read(gate)).toBe(expected);
  }, 60000);

  it('preserves a customized gate and reports an ambiguous legacy copy', async () => {
    const body = '#!/bin/bash\n# custom\nSEVERITY_FILE="/tmp/instar-git-sync-severity"\nexit 1\n';
    const gate = put('.claude/scripts/git-sync-gate.sh', body);
    expect((await migrate()).errors.some(e => e.includes('git-sync gate'))).toBe(true);
    expect(read(gate)).toBe(body);
  }, 30000);
});
