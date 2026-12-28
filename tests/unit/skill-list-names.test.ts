/**
 * Most skills stand in Claude Code's list by name only. The update writes that once; what the owner
 * set, removed or made himself stays.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/skill-list-names.test.ts' }); });

const WITH_TEXT = ['subscription-signin', 'build', 'instar-dev', 'systematic-debugging', 'normal-chrome-browser', 'autonomous',
  'ship-local', 'steward', 'code-review', 'claude-approvals', 'anthropic-skills:computer-use'];

/** An agent that was installed before; `update` runs the step of an update that installs the skills. */
function agent(settings: unknown = {}, config: unknown = { projectName: 'lemon' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-names-')); dirs.push(dir);
  const file = path.join(dir, '.claude', 'settings.json');
  const configFile = path.join(dir, '.instar', 'config.json');
  const put = (f: string, v: unknown) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); };
  put(file, settings); put(configFile, config);
  const update = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'lemon' });
    (m as unknown as { migrateBuiltinSkills(r: typeof result): void }).migrateBuiltinSkills(result);
    return result;
  };
  return { dir, file, configFile, put, update, read: () => JSON.parse(fs.readFileSync(file, 'utf-8')) as { skillOverrides?: Record<string, string>; mine?: number } };
}

describe('the list of skills by name', () => {
  it('an existing agent gets it with the next update; those that warn or must come to mind keep their description', () => {
    const a = agent({ mine: 1 });
    a.update();
    const names = a.read().skillOverrides ?? {};
    expect(names).toMatchObject({ learn: 'name-only', gaps: 'name-only', dataviz: 'name-only', 'anthropic-skills:pdf': 'name-only' });
    expect(new Set(Object.values(names))).toEqual(new Set(['name-only']));
    expect(WITH_TEXT.filter((n) => n in names)).toEqual([]);
    // Installed by the same update; its description says that nobody starts it by hand.
    expect(fs.existsSync(path.join(a.dir, '.claude', 'skills', 'rollback-from-artifact', 'SKILL.md'))).toBe(true);
    expect(names).not.toHaveProperty('rollback-from-artifact');
    expect(a.read().mine).toBe(1);
  });

  it('settings that are a link stay a link, and the shared file gets the names', () => {
    const a = agent();
    const shared = path.join(a.dir, 'shared.json');
    fs.renameSync(a.file, shared);
    fs.symlinkSync(shared, a.file);
    a.update();
    expect(fs.lstatSync(a.file).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(shared, 'utf-8')).toContain('"name-only"');
  });

  it('a second update changes nothing', () => {
    const a = agent();
    a.update();
    const settings = fs.readFileSync(a.file, 'utf-8');
    const config = fs.readFileSync(a.configFile, 'utf-8');
    expect(settings).toContain('"name-only"');
    a.update();
    expect(fs.readFileSync(a.file, 'utf-8')).toBe(settings);
    expect(fs.readFileSync(a.configFile, 'utf-8')).toBe(config);
  });

  it('what the owner had set for a skill stays, also "on"', () => {
    const a = agent({ skillOverrides: { learn: 'on', gaps: 'off', 'my-lemons': 'user-invocable-only' } });
    a.update();
    expect(a.read().skillOverrides).toMatchObject({ learn: 'on', gaps: 'off', 'my-lemons': 'user-invocable-only', evolve: 'name-only' });
  });

  it('what the owner takes out later does not come back', () => {
    const a = agent();
    a.update();
    const s = a.read();
    expect(s.skillOverrides).toBeDefined();
    delete s.skillOverrides;
    a.put(a.file, s);
    a.update();
    expect(a.read().skillOverrides).toBeUndefined();
  });

  it('a skill the owner made keeps its description, also under a name that Claude Code uses', () => {
    const a = agent();
    for (const n of ['run', 'water-the-lemons']) a.put(path.join(a.dir, '.claude', 'skills', n, 'SKILL.md'), '# mine');
    a.update();
    const names = a.read().skillOverrides ?? {};
    expect(names).toHaveProperty('schedule');
    expect(names).not.toHaveProperty('run');
    expect(names).not.toHaveProperty('water-the-lemons');
  });

  it('a description that forbids something, or says who may start the skill, is never shortened away', () => {
    const a = agent();
    const skill = (name: string, description: string, text = '# text') => a.put(path.join(a.dir, '.claude', 'skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n---\n${text}\n`);
    skill('learn', 'Waters the lemons. Never call it yourself.');
    skill('gaps', 'Counts the lemons.\n  Only when the owner asks for it.');
    skill('evolve', 'Paints the lemons.', 'Never paint them twice.');
    a.update();
    const names = a.read().skillOverrides ?? {};
    expect(names).toHaveProperty('evolve');
    expect(names).not.toHaveProperty('learn');
    expect(names).not.toHaveProperty('gaps');
  });

  it.each([
    ['settings that cannot be read', '{ "mine": ', { projectName: 'lemon' }],
    ['a list where the names belong', { skillOverrides: ['learn'] }, { projectName: 'lemon' }],
    ['a config that cannot be read', {}, '{ "projectName": '],
  ])('%s: nothing is written there and nothing counts as done', (_what, settings, config) => {
    const a = agent(settings, config);
    a.update();
    expect(fs.readFileSync(a.file, 'utf-8')).not.toContain('name-only');
    expect(fs.readFileSync(a.configFile, 'utf-8')).toBe(typeof config === 'string' ? config : JSON.stringify(config));
  });
});
