import { afterEach, beforeEach, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installBuiltinSkills } from '../../src/commands/init.js';
import { PostUpdateMigrator, skillBodyHash, stampSkillRendering } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let projectDir: string;
const file = (root: string) => path.join(projectDir, root, 'skills', 'state-integrity-check', 'SKILL.md');
const read = (root: string) => fs.readFileSync(file(root), 'utf8');
const oldSize = `### 3. State File Bloat

Check sizes of all state files. Any file over 1MB is a bloat signal. Common culprits:
- \\\`degradation-events.json\\\` growing unbounded
- Activity logs accumulating

Report bloated files and prune where safe.`;

beforeEach(() => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'state-integrity-'));
  const skills = path.join(projectDir, '.claude', 'skills');
  fs.mkdirSync(skills, { recursive: true });
  installBuiltinSkills(skills, 4567);
});
afterEach(() => SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'state-integrity-skill-test' }));

function check(text: string) {
  expect(text).toContain('growth without a limit');
  expect(text).toContain('Never prune');
  expect(text).not.toMatch(/1MB is a bloat signal|prune where safe|prune bloated files/);
}

it('installs a size check that reports unbounded growth and never prunes', () => {
  check(read('.instar'));
  check(read('.claude'));
});

it.each([
  { older: true, edited: false },
  { older: false, edited: false },
  { older: false, edited: true },
])('updates stock size instructions once (older Telegram wording $older, local edit elsewhere $edited)', ({ older, edited }) => {
  let prior = read('.instar')
    .replace(/### 3\. State File Bloat[\s\S]*?(?=\n\n### 4\.)/, oldSize)
    .replace('- Delete only an orphaned active-job.json as described in step 1.', '- Fix what you can automatically (delete orphaned active-job.json, prune bloated files)');
  if (older) prior = prior
    .replace(/^Skip this step unless Telegram.*$/m, 'Read \\\`.instar/state/job-topic-mappings.json\\\`. For each mapping, verify the topic ID is reachable:')
    .replace(/### 4\. Config-Reality Match[\s\S]*?(?=\n\n### 5\.)/, `### 4. Config-Reality Match

Read \\\`.instar/config.json\\\`. If Telegram is configured, verify the bot is connected:

\\\`\\\`\\\`
curl -s -H "Authorization: Bearer $AUTH" -H "X-Instar-AgentId: $INSTAR_AGENT_ID" http://localhost:\${INSTAR_PORT:-4567}/health
\\\`\\\`\\\`

Check if the telegram field shows connected. If config says telegram but health says disconnected, report the discrepancy.`);
  fs.writeFileSync(file('.instar'), prior);
  const stamped = stampSkillRendering(prior, skillBodyHash(prior)!)!;
  const copy = edited ? stamped.replace('7 days', '12 days') : stamped;
  fs.writeFileSync(file('.claude'), copy);
  fs.mkdirSync(path.dirname(file('.agents')), { recursive: true });
  fs.writeFileSync(file('.agents'), stamped.replace('prune where safe', 'follow local retention rules'));
  const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test' });
  const run = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    migrator['migrateTelegramIntegrityCheck'](result);
    expect(result.errors).toEqual([]);
    return result.upgraded;
  };
  run();
  check(read('.instar'));
  check(read('.claude'));
  if (edited) expect(read('.claude')).toContain('older than 12 days');
  expect(read('.instar')).toContain('${INSTAR_PORT:-4567}/channels?scope=local');
  expect(read('.claude')).toContain('x-instar-stamp: ' + skillBodyHash(read('.instar')));
  expect(read('.agents')).toContain('follow local retention rules');
  expect(read('.agents')).toContain('x-instar-stamp: ' + skillBodyHash(read('.instar')));
  expect(run()).toEqual([]);
  // A restart between the canonical write and refreshing the framework copy.
  fs.writeFileSync(file('.claude'), stamped);
  expect(run()).toHaveLength(1);
  expect(read('.claude')).toContain('x-instar-stamp: ' + skillBodyHash(read('.instar')));
  expect(run()).toEqual([]);
});
