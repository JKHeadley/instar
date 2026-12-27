/**
 * The old standard list of screen phrases that end a session: the update empties exactly that list and
 * nothing else, a new agent starts with an empty one, and the setup guide shows an empty one too.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/core/Config.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** The old standard list. In two halves, so that a session which reads this file is not ended by it. */
const OLD_LIST = [
  ['has been automatically', ' paused'],
  ['Session', ' ended'],
  ['Interrupted', ' by user'],
].map((halves) => halves.join(''));

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

describe('the old list of screen phrases', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-screen-phrases-'));
    fs.mkdirSync(path.join(dir, '.instar'));
    file = path.join(dir, '.instar', 'config.json');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/old-screen-phrases-migration.test.ts' });
  });

  const write = (sessions: Record<string, unknown> | undefined) => fs.writeFileSync(file, JSON.stringify({ projectName: 'example', ...(sessions ? { sessions } : {}) }));
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8')) as { sessions?: Record<string, unknown> };
  const update = (): MigrationResult => {
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'example' });
    (migrator as unknown as { migrateConfig(r: MigrationResult): void }).migrateConfig(result);
    expect(result.errors).toEqual([]);
    return result;
  };
  const told = (r: MigrationResult) => r.upgraded.filter((line) => line.includes('words on the screen')).length;

  it('is emptied by the update, once, and the other session settings stay', () => {
    write({ maxSessions: 7, protectedSessions: ['example-server'], completionPatterns: OLD_LIST });
    expect(told(update())).toBe(1);
    expect(read().sessions).toMatchObject({ maxSessions: 7, protectedSessions: ['example-server'], completionPatterns: [] });
    expect(told(update())).toBe(0);
    expect(read().sessions?.completionPatterns).toEqual([]);
  });

  it.each([
    ['one more phrase', [...OLD_LIST, 'ALL FINISHED HERE']],
    ['one phrase less', OLD_LIST.slice(0, 2)],
    ['another order', [...OLD_LIST].reverse()],
    ['a list of its own', ['ALL FINISHED HERE']],
    ['an empty list', []],
  ])('is left alone when somebody changed it: %s', (_what, list) => {
    write({ completionPatterns: list });
    expect(told(update())).toBe(0);
    expect(read().sessions?.completionPatterns).toEqual(list);
  });

  it('is not written into a config that has no list, or no session settings', () => {
    write({ maxSessions: 7 });
    expect(told(update())).toBe(0);
    expect(read().sessions?.completionPatterns).toBeUndefined();
    write(undefined);
    expect(told(update())).toBe(0);
  });

  it('is no longer what a config without a list means; a list that is there counts as written', () => {
    // A program that is there on every machine: without one, loadConfig stops on a machine that has no Claude Code.
    const program = { framework: 'claude-code', claudePath: process.execPath };
    write(program);
    expect(loadConfig(dir).sessions.completionPatterns).toEqual([]);
    write({ ...program, completionPatterns: ['ALL FINISHED HERE'] });
    expect(loadConfig(dir).sessions.completionPatterns).toEqual(['ALL FINISHED HERE']);
  });

  it('is empty in the example the setup guide writes for a new agent', () => {
    const guide = fs.readFileSync(path.join(process.cwd(), '.claude/skills/setup-wizard/SKILL.md'), 'utf8');
    const examples = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!).filter((block) => block.includes('"completionPatterns"'));
    expect(examples).toHaveLength(1);
    expect((JSON.parse(examples[0]!) as { sessions: { completionPatterns: unknown } }).sessions.completionPatterns).toEqual([]);
  });
});
