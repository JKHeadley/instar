// safe-git-allow: test file — fs.rmSync is per-test tmpdir cleanup only.
/**
 * Four things on the code host that a session never types: deleting a release or a tag, deleting the repository, changing
 * the protection of the main branch, and setting a check result by hand. Every writer of the guard is run, with the command
 * as text; nothing is sent anywhere. The other half of the table is what must go on: reads, notes, other deletions.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../../src/core/dangerousCommandAnchor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROOT = path.resolve(__dirname, '../..');
const migrated = (new PostUpdateMigrator({ stateDir: '/tmp/no-state', projectDir: '/tmp/no-proj', port: 4042, sessions: { claudePath: 'claude' } } as never) as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
const template = fs.readFileSync(path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), 'utf-8');

const REFUSED: Array<[string, string]> = [
  ['a release is deleted', 'gh release delete v1.2.3 -R o/r --yes'],
  ['a release is deleted', 'gh -R o/r release delete v1.2.3 --cleanup-tag'],
  ['a release is deleted', 'gh api -X DELETE repos/o/r/releases/77'],
  ['a release is deleted', 'for v in v1.0.1 v1.0.2; do gh release delete "$v" -y; done'],
  ['a release is deleted', "bash -c 'gh release delete v1.2.3 -y'"],
  ['a tag is deleted', 'gh api --method=DELETE /repos/o/r/git/refs/tags/v1.2.3'],
  ['a tag is deleted', 'git push origin --delete v1.2.3'],
  ['a tag is deleted', 'git -C /some/path push -d origin refs/tags/red-boat'],
  ['a tag is deleted', 'git push origin :refs/tags/v1.2.3'],
  ['a tag is deleted', 'git push origin --delete "refs/tags/$NAME"'],
  ['the repository is deleted', 'gh repo delete o/r --yes'],
  ['the repository is deleted', 'cd /tmp && gh api repos/o/r -XDELETE'],
  ['the repository is deleted', "ssh -o BatchMode=yes other-machine 'gh repo delete o/r --yes'"],
  ['the protection is changed', 'gh api -X PUT repos/o/r/branches/main/protection --input rules.json'],
  ['the protection is changed', 'gh api -X DELETE repos/o/r/rulesets/12'],
  ['the protection is changed', 'gh api repos/o/r/rulesets -f name=wide'],
  ['a check result is set by hand', 'gh api repos/o/r/statuses/abc123 -f state=success -f context=check'],
  ['a check result is set by hand', 'gh api --method POST "repos/$REPO/statuses/$SHA" --field state=success'],
];
const PASSES = [
  'gh release view v1.2.3 -R o/r',
  'gh release list -R o/r',
  'gh api repos/o/r/releases/77',
  'gh api repos/o/r/rulesets/12 --jq .enforcement',
  'gh api repos/o/r/branches/main/protection',
  'gh api repos/o/r/commits/abc123/statuses',
  'gh api -X GET repos/o/r/statuses/abc123 -f per_page=100',
  'gh api -X DELETE repos/o/r/issues/comments/5',
  "gh api repos/o/r/issues/5/comments -f body='see /rulesets/12 and /statuses/abc123'",
  "gh issue comment 5 -R o/r --body 'gh release delete v1.2.3 is refused'",
  'git push origin --delete boat-branch',
  "ssh other-machine 'gh release view v1.2.3 -R o/r'",
  'git push origin :boat-branch',
  'git push origin --delete refs/heads/v1.2.3',
  "grep -rn 'gh api repos/o/r/statuses/abc -f state=success' notes; true",
  'git push origin v1.2.3',
  'git tag -d v1.2.3',
  'git commit -m "gh repo delete is refused now"',
  "cat > note.md <<'E'\ngh release delete v1.2.3\ngh api repos/o/r/statuses/abc -f state=success\nE",
  "grep -n 'gh repo delete' notes.md",
  'bash report-check.sh abc123',
];

let dir: string;
const scripts: Record<string, string> = {};
beforeAll(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-guard-host-')));
  for (const [name, body] of [['migrated', migrated], ['template', template]] as const) {
    scripts[name] = path.join(dir, `${name}.sh`);
    fs.writeFileSync(scripts[name], body, { mode: 0o755 });
  }
});
afterAll(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'dangerous-command-guard-code-host test cleanup' }); });

const run = (name: string, command: string) => spawnSync('bash', [scripts[name], command], {
  cwd: dir, encoding: 'utf-8', input: '', timeout: 20_000,
  env: { ...process.env, INSTAR_AGENT_HOME: '', CLAUDE_PROJECT_DIR: dir },
});

describe.each(['migrated', 'template'])('%s guard, commands to the code host', (name) => {
  it.each(REFUSED)('refuses because %s: %s', (reason, command) => {
    const r = run(name, command);
    expect(r.status, r.stderr).toBe(2);
    expect(r.stderr).toContain(`BLOCKED: code host: ${reason}.`);
  }, 30_000);
  it.each(PASSES)('lets pass: %s', (command) => {
    const r = run(name, command);
    expect(r.status, r.stderr).toBe(0);
  }, 30_000);
});

it('new agents get the same check: init writes the shared text', () => {
  expect(DANGEROUS_COMMAND_ANCHOR_CHECK).toContain('guard_anchor_verdict code-host');
  expect(fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf-8')).toContain('${DANGEROUS_COMMAND_ANCHOR_CHECK}');
});
