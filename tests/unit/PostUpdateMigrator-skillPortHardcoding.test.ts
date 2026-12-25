/**
 * Verifies migrateSkillPortHardcoding rewrites hardcoded localhost:NNNN
 * URLs in known-default skills to a runtime-expandable
 * ${INSTAR_PORT:-NNNN} pattern.
 *
 * Regression: before this migration, installBuiltinSkills templated the
 * port at install time. Users who later changed their server port still
 * had stale URLs in their skills, producing silent ECONNREFUSED on every
 * curl call.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { PostUpdateMigrator, skillBodyHash, stampSkillRendering } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

function runMigration(projectDir: string, port: number): MigrationResult {
  const migrator = new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port,
    hasTelegram: false,
    projectName: 'test',
  });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateSkillPortHardcoding(r: MigrationResult): void })
    .migrateSkillPortHardcoding(result);
  return result;
}

function writeSkill(projectDir: string, name: string, body: string): string {
  const dir = path.join(projectDir, '.claude', 'skills', name);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'SKILL.md');
  fs.writeFileSync(file, body);
  return file;
}

describe('PostUpdateMigrator — skill port hardcoding migration', () => {
  let projectDir: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-skill-port-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-skillPortHardcoding.test.ts:52' });
  });

  it('checks the local Telegram channel on a fresh installation', () => {
    const dir = path.join(projectDir, 'fresh');
    fs.mkdirSync(dir);
    installBuiltinSkills(dir, 4567);
    const body = fs.readFileSync(path.join(dir, 'state-integrity-check', 'SKILL.md'), 'utf8');
    expect(body).toContain('"http://localhost:${INSTAR_PORT:-4567}/channels?scope=local"');
    expect(body).toContain('user-telegram');
    expect(body).toContain('Skip this step unless Telegram is enabled');
    expect(body).toContain('unknown');
    expect(body).not.toContain('Check if the telegram field');
  });

  const port = 4567;
  const old = `### 4. Config-Reality Match

Read \\\`.instar/config.json\\\`. If Telegram is configured, verify the bot is connected:

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-${port}}/health
\\\`\\\`\\\`

Check if the telegram field shows connected. If config says telegram but health says disconnected, report the discrepancy.`;

  it('updates only stock checks, preserves the local port and leaves custom checks alone', () => {
    const migrator = new PostUpdateMigrator({
      projectDir, stateDir: path.join(projectDir, '.instar'), port: 4040, hasTelegram: true, projectName: 'test',
    });
    const run = () => migrator.migrate().upgraded.filter(entry => entry.endsWith('(check the local Telegram channel)'));
    const files = ['.instar', '.claude', '.agents'].map(root => {
      const dir = path.join(projectDir, root, 'skills', 'state-integrity-check');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'SKILL.md');
      fs.writeFileSync(file, 'Introduction\n' + old + '\n\n### 5. Handoff Note Staleness\nMy notes');
      return file;
    });
    const first = run();
    for (const file of files) {
      const body = fs.readFileSync(file, 'utf8');
      expect(body).toContain('"http://localhost:${INSTAR_PORT:-4567}/channels?scope=local"');
      expect(body.startsWith('Introduction\n')).toBe(true);
      expect(body.endsWith('My notes')).toBe(true);
    }
    expect(first).toHaveLength(3);
    expect(run()).toEqual([]);
    const custom = old.replace('verify the bot is connected', 'ask me first') + '\n\n### 5. Handoff Note Staleness';
    fs.writeFileSync(files[0], custom);
    expect(run()).toEqual([]);
    expect(fs.readFileSync(files[0], 'utf8')).toBe(custom);
  });

  it.each(['', 'Local notes'])('keeps a current canonical stamp with extra text "%s"', (extra) => {
    const body = `---
name: state-integrity-check
---
Read \\\`.instar/state/job-topic-mappings.json\\\`. For each mapping, verify the topic ID is reachable:

${old}

### 5. Handoff Note Staleness
`;
    const before = skillBodyHash(body)!;
    const dir = path.join(projectDir, '.instar', 'skills', 'state-integrity-check');
    fs.mkdirSync(dir, { recursive: true });
    const canonical = path.join(dir, 'SKILL.md');
    fs.writeFileSync(canonical, body);
    const copy = writeSkill(projectDir, 'state-integrity-check', stampSkillRendering(body + extra, before)!);
    new PostUpdateMigrator({
      projectDir, stateDir: path.join(projectDir, '.instar'), port, hasTelegram: true, projectName: 'test',
    }).migrate();
    const updated = fs.readFileSync(canonical, 'utf8');
    const rendering = fs.readFileSync(copy, 'utf8');
    const after = skillBodyHash(updated)!;
    expect(rendering).not.toContain('x-instar-stamp: ' + before);
    expect(rendering).toContain('x-instar-stamp: ' + after);
    expect(rendering).toContain('Skip this step unless Telegram is enabled');
    expect(skillBodyHash(rendering) === after).toBe(!extra);
    expect(rendering.endsWith(extra)).toBe(true);
  });

  it('rewrites hardcoded ports in a default skill', () => {
    const skillFile = writeSkill(
      projectDir,
      'evolve',
      '# evolve\ncurl http://localhost:4041/evolution/proposals\ncurl http://localhost:4041/health\n',
    );

    const result = runMigration(projectDir, 4041);

    expect(result.errors).toEqual([]);
    expect(result.upgraded.length).toBe(1);

    const after = fs.readFileSync(skillFile, 'utf8');
    expect(after).toContain('http://localhost:${INSTAR_PORT:-4041}/evolution/proposals');
    expect(after).toContain('http://localhost:${INSTAR_PORT:-4041}/health');
    expect(after).not.toMatch(/http:\/\/localhost:4041\//);
  });

  it('leaves already-dynamic skills untouched (idempotent)', () => {
    const body = '# learn\ncurl http://localhost:${INSTAR_PORT:-4040}/evolution/learnings\n';
    const skillFile = writeSkill(projectDir, 'learn', body);

    const result = runMigration(projectDir, 4040);

    expect(result.upgraded).toEqual([]);
    expect(fs.readFileSync(skillFile, 'utf8')).toBe(body);
  });

  it('does not touch custom (non-default) skills', () => {
    const body = '# my-custom\ncurl http://localhost:4041/foo\n';
    const skillFile = writeSkill(projectDir, 'my-custom-skill', body);

    const result = runMigration(projectDir, 4041);

    expect(result.upgraded).toEqual([]);
    expect(fs.readFileSync(skillFile, 'utf8')).toBe(body);
  });

  it('is idempotent on a second run after migration', () => {
    writeSkill(projectDir, 'gaps', '# gaps\ncurl http://localhost:4041/evolution/gaps\n');

    const first = runMigration(projectDir, 4041);
    expect(first.upgraded.length).toBe(1);

    const second = runMigration(projectDir, 4041);
    expect(second.upgraded).toEqual([]);
  });

  it('skips when the skill file does not exist', () => {
    const result = runMigration(projectDir, 4041);
    expect(result.errors).toEqual([]);
    expect(result.upgraded).toEqual([]);
  });

  it('preserves the original port number in the fallback', () => {
    // User's skill was templated with 4040 but their server now runs on 4041.
    // The migration keeps 4040 as the default — the ${INSTAR_PORT:-4040}
    // expansion lets the user override via env without losing the old default.
    const skillFile = writeSkill(
      projectDir,
      'reflect',
      '# reflect\ncurl http://localhost:4040/reflection/record\n',
    );

    runMigration(projectDir, 4041);

    const after = fs.readFileSync(skillFile, 'utf8');
    expect(after).toContain('http://localhost:${INSTAR_PORT:-4040}/reflection/record');
  });
});
