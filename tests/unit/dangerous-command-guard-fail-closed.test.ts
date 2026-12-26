// safe-git-allow: test file — fs.rmSync is per-test tmpdir cleanup only.
/**
 * Fail-closed behaviour of the built-in dangerous-command-guard.sh (gap-fix 2026-12-07, Bash 3.2 sweep).
 *
 * The guard used to let a command through when it could not check it:
 *   1. unreadable hook input (a stdin JSON parse failure, or no input at all) became an empty command → exit 0;
 *   2. a safety level that is not an integer (null → "None", "2a") errored in `[ -eq ]` into the level-2 approve branch;
 *   3. the level-2 `exit 0` ran before the SQL rules and the gh pr merge gate, skipping them;
 *   4. the gh pr merge gate allowed the merge when `gh pr checks` failed or printed something unreadable, missed a PR
 *      number placed after flags, let an `--auto` anywhere in the command exempt every merge, and never fired for a
 *      merge after `;` / `&&` (its `[\s]` bracket is not whitespace in a macOS ERE).
 * Each case is run against every shipped copy: the migrator copy (installed on update), the init copy (new agents) and,
 * where the behaviour exists there, the setup template.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SQL_COMMAND_CONTEXT_CHECK } from '../../src/core/sqlCommandContext.js';
import { DANGEROUS_COMMAND_ANCHOR_CHECK } from '../../src/core/dangerousCommandAnchor.js';
import { DEPLOYMENT_COHERENCE_GUARD } from '../../src/core/deploymentCoherenceGuard.js';
import { PR_DESCRIPTION_GUARD } from '../../src/core/prDescriptionGuard.js';
import { guardWithoutLookupBudget } from '../helpers/guardWithoutLookupBudget.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

const REPO_ROOT = path.resolve(__dirname, '../..');
const BASH = fs.existsSync('/bin/bash') ? '/bin/bash' : 'bash';

function renderMigratorGuard(): string {
  const m = new PostUpdateMigrator({
    stateDir: '/tmp/no-state',
    projectDir: '/tmp/no-proj',
    port: 4042,
    sessions: { claudePath: 'claude' },
  } as never);
  return (m as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
}

function renderInitGuard(): string {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'src/commands/init.ts'), 'utf-8');
  const open = src.indexOf("'dangerous-command-guard.sh'");
  const start = src.indexOf('`#!/bin/bash', open);
  const end = src.indexOf('`, { mode: 0o755 });', start);
  // eslint-disable-next-line no-new-func
  // The init template interpolates every guard constant init.ts imports; pass the real ones.
  return new Function('SQL_COMMAND_CONTEXT_CHECK', 'DANGEROUS_COMMAND_ANCHOR_CHECK', 'PR_DESCRIPTION_GUARD', 'DEPLOYMENT_COHERENCE_GUARD', 'return ' + src.slice(start, end + 1))(
    SQL_COMMAND_CONTEXT_CHECK, DANGEROUS_COMMAND_ANCHOR_CHECK, PR_DESCRIPTION_GUARD, DEPLOYMENT_COHERENCE_GUARD,
  ) as string;
}

// The current folder: the installed copies' anchor check allows a scratch subfolder delete, never this.
const RF = 'rm -r' + 'f .';
const RH = 'git reset --ha' + 'rd';
const KEY_READ = '$(node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null)';
const GREEN = '[{"name":"unit","state":"SUCCESS"},{"name":"e2e","state":"SKIPPED"}]';
const RED = '[{"name":"unit","state":"FAILURE"}]';

let tmp: string;
const guards: Record<string, string> = {};
/**
 * Which copy runs: the decision cases of the two inline guards run `untimed`, the shipped text with only its gh lookup
 * budget raised out of reach. The setup template has no budget and runs as it is. The cases about the budget, the text
 * and the installed hook use `guards`, the shipped text. A process running an untimed copy is ended after UNTIMED_LIMIT_MS.
 */
const untimed: Record<string, string> = {};
const UNTIMED_LIMIT_MS = waitDeadlineMs(10_000);

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-dcg-fail-closed-'));
  const write = (name: string, body: string) => {
    const p = path.join(tmp, `${name}.sh`);
    fs.writeFileSync(p, body, { mode: 0o755 });
    guards[name] = p;
  };
  write('migrator', renderMigratorGuard());
  write('init', renderInitGuard());
  for (const name of INLINE) {
    untimed[name] = path.join(tmp, `${name}-untimed.sh`);
    fs.writeFileSync(untimed[name], guardWithoutLookupBudget(fs.readFileSync(guards[name], 'utf-8')), { mode: 0o755 });
  }
  write('template', fs.readFileSync(path.join(REPO_ROOT, 'src/templates/hooks/dangerous-command-guard.sh'), 'utf-8'));
  const bin = path.join(tmp, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), [
    '#!/bin/bash',
    '[ -n "$GH_LOG" ] && echo "GH_HOST=${GH_HOST-unset} GH_REPO=${GH_REPO-unset} $*" >> "$GH_LOG"',
    '[ -n "$GH_SLEEP" ] && sleep "$GH_SLEEP"',
    'case "$1 $2" in',
    '  "pr checks") printf \'%s\' "$GH_CHECKS"; exit ${GH_CHECKS_RC:-0} ;;',
    '  "pr view") printf \'%s\' "$GH_HEAD"; exit ${GH_VIEW_RC:-0} ;;',
    'esac',
    'exit 0',
    '',
  ].join('\n'), { mode: 0o755 });
});

afterAll(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

function guardEnv(proj: string, extra?: Record<string, string>) {
  const env: Record<string, string | undefined> = { ...process.env, INSTAR_AGENT_HOME: '', CLAUDE_PROJECT_DIR: proj, PATH: `${path.join(tmp, 'bin')}:${process.env.PATH}` };
  delete env.GH_HOST;
  delete env.GH_REPO;
  return { ...env, ...(extra ?? {}) };
}

function prepare(opts: { arg?: string; stdin?: string; level?: unknown; env?: Record<string, string>; asShipped?: boolean } = {}) {
  const proj = fs.mkdtempSync(path.join(tmp, 'proj-'));
  fs.mkdirSync(path.join(proj, '.instar'));
  if (opts.level !== undefined) {
    fs.writeFileSync(path.join(proj, '.instar', 'config.json'), JSON.stringify({ safety: { level: opts.level } }));
  }
  return proj;
}

function run(guard: string, opts: Parameters<typeof prepare>[0] = {}) {
  const proj = prepare(opts);
  const script = opts.asShipped ? guards[guard] : (untimed[guard] ?? guards[guard]);
  const r = spawnSync(BASH, [script, opts.arg ?? ''], {
    timeout: opts.asShipped ? undefined : UNTIMED_LIMIT_MS,
    cwd: proj,
    input: opts.stdin ?? '',
    encoding: 'utf-8',
    env: guardEnv(proj, opts.env),
  });
  return { rc: r.status, out: `${r.stdout}${r.stderr}` };
}

// Only the independent argument table overlaps. Each row uses the real
// guard in a private project with its own environment. The timing checks
// remain sequential, outside this group of concurrent Vitest cases.
function tableExit(guard: string, command: string, extra: Record<string, string>) {
  const cwd = prepare();
  return new Promise<number | null>((resolve, reject) => {
    const child = spawn(BASH, [untimed[guard] ?? guards[guard], command], {
      cwd, env: guardEnv(cwd, extra), stdio: ['ignore', 'pipe', 'pipe'], timeout: UNTIMED_LIMIT_MS,
    });
    child.stdout.resume();
    child.stderr.resume();
    child.once('error', reject);
    child.once('close', (code) => resolve(code));
  });
}

const ALL = ['migrator', 'init', 'template'] as const;
const INLINE = ['migrator', 'init'] as const;

describe.each(ALL)('dangerous-command-guard (%s copy): unreadable input is refused', (g) => {
  it('stdin that is not JSON → blocked with a reason', () => {
    const r = run(g, { stdin: 'not json' });
    expect(r.rc).toBe(2);
    expect(r.out).toContain('could not read this command');
  });
  it('no argument and no stdin → blocked', () => {
    expect(run(g, { stdin: '' }).rc).toBe(2);
  });
  it('a command that is not text → blocked', () => {
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: [RF] } }) }).rc).toBe(2);
  });
  it('a readable stdin command is checked (destructive → blocked, harmless → allowed)', () => {
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: RF } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: 'ls' } }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { cmd: 'ls' } }) }).rc).toBe(0);
  });
  it('a readable event with no tool input has nothing to check → allowed', () => {
    expect(run(g, { stdin: JSON.stringify({ hook_event_name: 'PreToolUse' }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { description: 'x' } }) }).rc).toBe(0);
    // the same events from a named shell tool are refused: a shell call must carry a readable command
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', hook_event_name: 'PreToolUse' }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { description: 'x' } }) }).rc).toBe(2);
  });
  it('malformed envelopes are blocked: a non-object event, a null tool_input, a null command, command and cmd that differ', () => {
    expect(run(g, { stdin: '[1,2]' }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_input: null }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: null } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: 'ls', cmd: RF } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_input: { command: 'ls', cmd: 'ls' } }) }).rc).toBe(0);
  });
  it('a shell tool event with no command is blocked; other tools\' events of any shape have nothing to check', () => {
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: {} }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash' }) }).rc).toBe(2);
    // Pi (#4309) names its shell tool in lower case
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'bash', tool_input: {} }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'bash', tool_input: { command: 'ls' } }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'exec_command', tool_input: { cmd: 7 } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'exec', tool_input: 'await tools.exec_command({})' }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'mcp__x__y', tool_input: null }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: '/x' } }) }).rc).toBe(0);
    // Codex's file edit carries the patch in command: text to write, not a command. By that exact name only.
    const patch = `*** Begin Patch\n*** Update File: clean.sh\n@@\n ${RF}\n+echo done\n*** End Patch`;
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: patch } }) }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: patch, cmd: 'ls' } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { command: `apply_patch <<'P'\n*** End Patch\nP\n${RF}` } }) }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'some_new_shell', tool_input: { command: RF } }) }).rc).toBe(2);
  });
  it('without a working python3 the event is read with node, still failing closed', () => {
    const nopy = fs.mkdtempSync(path.join(tmp, 'nopy-'));
    fs.writeFileSync(path.join(nopy, 'python3'), '#!/bin/sh\nexit 127\n', { mode: 0o755 });
    const env = { PATH: `${nopy}:${path.join(tmp, 'bin')}:${process.env.PATH}` };
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { command: RF } }), env }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }), env }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: RF } }), env }).rc).toBe(0);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'apply_patch', tool_input: { command: 'a', cmd: 'b' } }), env }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'some_new_shell', tool_input: { command: RF } }), env }).rc).toBe(2);
    expect(run(g, { stdin: 'not json', env }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: {} }), env }).rc).toBe(2);
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'bash', tool_input: {} }), env }).rc).toBe(2);
    // without python3 the merge parser cannot run: gh text without merge passes, gh with merge is refused
    expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git clone https://github.com/o/r' } }), env }).rc).toBe(0);
    if (g !== 'template') {
      // the merge gate exists only in the two installed copies
      expect(run(g, { stdin: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'gh pr merge 5 -R o/r' } }), env }).rc).toBe(2);
    }
  });
  it('end to end through the installed hook command line (TOOL_INPUT unset, event on stdin)', () => {
    const proj = fs.mkdtempSync(path.join(tmp, 'e2e-'));
    fs.mkdirSync(path.join(proj, '.instar', 'hooks', 'instar'), { recursive: true });
    fs.copyFileSync(guards[g], path.join(proj, '.instar', 'hooks', 'instar', 'dangerous-command-guard.sh'));
    // The exact command the shipped settings run (src/core/instarSettingsHooks.ts).
    const hookCmd = 'bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/dangerous-command-guard.sh" "$TOOL_INPUT"';
    const env = { ...process.env, INSTAR_AGENT_HOME: '', CLAUDE_PROJECT_DIR: proj } as Record<string, string | undefined>;
    delete env.TOOL_INPUT;
    const sh = (input: string) => spawnSync('/bin/sh', ['-c', hookCmd], { cwd: proj, input, encoding: 'utf-8', env }).status;
    expect(sh(JSON.stringify({ tool_input: { command: RF } }))).toBe(2);
    expect(sh('not json')).toBe(2);
    expect(sh(JSON.stringify({ tool_input: { command: 'ls' } }))).toBe(0);
  });
});

describe.each(ALL)('dangerous-command-guard (%s copy): only an exact level 2 relaxes', (g) => {
  for (const level of [null, '2a', 'two', 2.5, true]) {
    it(`safety.level ${JSON.stringify(level)} → treated as level 1 (blocked)`, () => {
      expect(run(g, { arg: RH, level }).rc).toBe(2);
    });
  }
  it('safety.level 2 → self-verification prompt, not a block', () => {
    const r = run(g, { arg: RH, level: 2 });
    expect(r.rc).toBe(0);
    expect(r.out).toContain('"decision"');
  });
});

describe.each(INLINE)('dangerous-command-guard (%s copy): level 2 no longer skips later checks', (g) => {
  it('a level-2 pattern chained with a red gh pr merge is still refused by the merge gate', () => {
    const r = run(g, { arg: `${RH} && gh pr merge 12 -R o/r --squash`, level: 2, env: { GH_CHECKS: RED } });
    expect(r.rc).toBe(2);
    expect(r.out).toContain('non-passing checks');
  });
  it('a level-2 pattern chained with a green merge gets the self-check prompt', () => {
    const r = run(g, { arg: `${RH} && gh pr merge 12 -R o/r --squash`, level: 2, env: { GH_CHECKS: GREEN } });
    expect(r.rc).toBe(0);
    expect(r.out).toContain('"decision"');
  });
});

describe.each(INLINE)('dangerous-command-guard (%s copy): gh pr merge gate fails closed', (g) => {
  const R1 = { GH_CHECKS_RC: '1' };
  const G = { GH_CHECKS: GREEN };
  const cases: Array<[string, string, Record<string, string>, number]> = [
    // allowed
    ['green, -R', 'gh pr merge 12 -R o/r --squash', G, 0],
    ['green, PR URL', 'gh pr merge https://github.com/o/r/pull/12 -s', G, 0],
    ['green, -R github.com/OWNER/REPO', 'gh pr merge 12 --repo github.com/o/r -d', G, 0],
    ['green after cd, with 2>&1', 'cd x && gh pr merge 12 -R o/r --squash 2>&1', G, 0],
    ['--auto with an explicit target (checks left to GitHub)', 'gh pr merge 12 -R o/r --auto --squash', { GH_CHECKS: RED }, 0],
    ['--auto with a URL target', 'gh pr merge https://github.com/o/r/pull/12 --auto', { GH_CHECKS: RED }, 0],
    ['--disable-auto needs no target', 'gh pr merge 12 --disable-auto', { GH_CHECKS: RED }, 0],
    ['--auto and --disable-auto together conflict', 'gh pr merge 12 -R o/r --auto --disable-auto', G, 2],
    ['--disable-auto and --auto together, no target', 'gh pr merge 12 --disable-auto --auto', G, 2],
    ['merge words inside echo', "echo 'gh pr merge 12'", { GH_CHECKS: RED }, 0],
    ['git merge beside gh pr view', 'git merge main && gh pr view 12 --json mergeable', { GH_CHECKS: RED }, 0],
    ['hook GH_HOST=github.com', 'gh pr merge 12 -R o/r', { ...G, GH_HOST: 'github.com' }, 0],
    // checks
    ['red checks', 'gh pr merge 12 -R o/r', { GH_CHECKS: RED, ...R1 }, 2],
    ['checks lookup fails with no output', 'gh pr merge 12 -R o/r', { GH_CHECKS: '', ...R1 }, 2],
    ['checks lookup fails WITH green output', 'gh pr merge 12 -R o/r', { ...G, ...R1 }, 2],
    ['checks output not JSON', 'gh pr merge 12 -R o/r', { GH_CHECKS: 'oops' }, 2],
    ['a check with an empty state', 'gh pr merge 12 -R o/r', { GH_CHECKS: '[{"name":"x","state":""}]' }, 2],
    ['a PR with no checks at all (use --auto)', 'gh pr merge 12 -R o/r', { GH_CHECKS: '[]' }, 2],
    ['--auto only in another command', 'echo --auto; gh pr merge 12 -R o/r', { GH_CHECKS: RED, ...R1 }, 2],
    ['a red merge second in a chain', 'gh pr merge 12 -R o/r --auto && gh pr merge 13 -R o/r', { GH_CHECKS: RED, ...R1 }, 2],
    // repository and selector
    ['no repository named', 'gh pr merge 12 --squash', G, 2],
    ['--auto without a repository', 'gh pr merge 12 --auto --squash', G, 2],
    ['--auto without a PR (current branch)', 'gh pr merge -R o/r --auto', G, 2],
    ['--auto with a branch name', 'gh pr merge my-branch -R o/r --auto', G, 2],
    ['current branch (no selector)', 'gh pr merge -R o/r --squash', G, 2],
    ['a branch-name selector', 'gh pr merge my-branch -R o/r', G, 2],
    ['PR URL repository differs from -R', 'gh pr merge https://github.com/o/r/pull/12 -R x/y', G, 2],
    ['two different -R values', 'gh pr merge 12 -R o/r --repo x/y', G, 2],
    ['-R on another host', 'gh pr merge 12 -R ghe.example.com/o/r', G, 2],
    ['a PR URL on another host', 'gh pr merge https://ghe.example.com/o/r/pull/12', G, 2],
    ['two PR selectors', 'gh pr merge 12 13 -R o/r', G, 2],
    ['a selector with shell expansion', 'gh pr merge $PR -R o/r', G, 2],
    ['a number in --subject is not the PR', 'gh pr merge --subject 99 -R o/r', G, 2],
    // options
    ['--admin on green checks', 'gh pr merge 12 -R o/r --admin', G, 2],
    ['--admin with --auto on green checks', 'gh pr merge 12 -R o/r --auto --admin', G, 2],
    ['--admin=value', 'gh pr merge 12 -R o/r --admin=true', G, 2],
    ['a push, then --auto (no checks read now)', 'git push -u origin HEAD && gh pr merge 12 -R o/r --auto', { GH_CHECKS: RED }, 0],
    ['an unknown option', 'gh pr merge 12 -R o/r --weird', G, 2],
    ['a value option without its value', 'gh pr merge 12 -R o/r --subject', G, 2],
    // environment and host
    ['an assignment on the merge', 'GH_HOST=x gh pr merge 12 -R o/r', G, 2],
    ['a PATH assignment on the merge', 'PATH=/tmp/x gh pr merge 12 -R o/r', G, 2],
    ['export earlier in the command', 'export GH_TOKEN=x; gh pr merge 12 -R o/r', G, 2],
    ['an assignment-only statement earlier', 'GH_HOST=x; gh pr merge 12 -R o/r', G, 2],
    ['hook GH_HOST names another host', 'gh pr merge 12 -R o/r', { ...G, GH_HOST: 'ghe.example.com' }, 2],
    // program identity and wrappers
    ['gh by absolute path', '/opt/homebrew/bin/gh pr merge 12 -R o/r', G, 2],
    ['a variable as the program', '$GH pr merge 12 -R o/r', G, 2],
    ['the command wrapper', 'command gh pr merge 12 -R o/r', { GH_CHECKS: RED }, 2],
    ['the env wrapper', 'env gh pr merge 12 -R o/r', { GH_CHECKS: RED }, 2],
    ['xargs', 'echo 12 | xargs gh pr merge -R o/r', { GH_CHECKS: RED }, 2],
    ['bash -c', "bash -c 'gh pr merge 12 -R o/r'", { GH_CHECKS: RED }, 2],
    ['eval', "eval 'gh pr merge 12'", { GH_CHECKS: RED }, 2],
    ['python -c', `python3 -c "import os; os.system('gh pr merge 12')"`, { GH_CHECKS: RED }, 2],
    ['backquotes', 'x=`gh pr merge 12 -R o/r`', G, 2],
    ['an unlisted wrapper by path (/usr/bin/time)', '/usr/bin/time gh pr merge 12 -R o/r', { GH_CHECKS: RED }, 2],
    ['an unlisted wrapper (taskpolicy)', 'taskpolicy -b gh pr merge 12 -R o/r', { GH_CHECKS: RED }, 2],
    ['an unlisted wrapper with gh by path', 'chrt /opt/homebrew/bin/gh pr merge 12', { GH_CHECKS: RED }, 2],
    ['gh and merge as plain arguments to another program', 'ls gh merge', G, 2],
    ['the time keyword before a green merge', 'time gh pr merge 12 -R o/r', G, 0],
    ['capital GH, which runs gh on a case-insensitive disk', 'GH pr merge 99 -R o/r', G, 2],
    ['a merge inside a quoted $( ) given to echo', 'echo "$(gh pr merge 99 -R o/r)"', G, 2],
    ['a merge inside a body value $( )', 'gh pr merge 12 -R o/r -b "$(gh pr merge 99 -R o/r)"', G, 2],
    ['a gh function redefinition', 'gh() { command gh "$1" "$2" 99; }; gh pr merge 12 -R o/r', G, 2],
    ['a graphql mergePullRequest', "gh api graphql -f query='mutation{mergePullRequest(input:{pullRequestId:1}){clientMutationId}}'", G, 2],
    ['a git commit message that mentions gh pr merge', 'git commit -m "docs: gh pr merge needs -R"', { GH_CHECKS: RED }, 0],
    ['a commit message, then a red merge', 'git commit -m "gh pr merge" && gh pr merge 12 -R o/r', { GH_CHECKS: RED, ...R1 }, 2],
    ['a pinned head that matches, green', 'gh pr merge 12 -R o/r --match-head-commit aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { ...G, GH_HEAD: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }, 0],
    ['a pinned head that differs, green', 'gh pr merge 12 -R o/r --match-head-commit aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { ...G, GH_HEAD: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }, 2],
    ['a pinned head that cannot be read', 'gh pr merge 12 -R o/r --match-head-commit aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { ...G, GH_HEAD: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', GH_VIEW_RC: '1' }, 2],
    ['a pin that is not a full SHA', 'gh pr merge 12 -R o/r --match-head-commit abc123', G, 2],
    ['a PR title that says merge gate', 'gh pr create --title "fix(guard): merge gate fails closed" --body x', { GH_CHECKS: RED }, 0],
    ['a PR comment that says ready to merge', 'gh pr comment 12 --body "ready to merge"', { GH_CHECKS: RED }, 0],
    // 15 Dec 2026: a gh call that is not a literal read is refused when the command holds a substitution (write the body to a
    // file first).
    ['a PR body heredoc inside $( ) that says merge', "gh pr create --title t --body \"$(cat <<'EOF'\nSafe to merge.\nEOF\n)\"", { GH_CHECKS: RED }, 2],
    ['source before a green merge', 'source ./x.sh; gh pr merge 12 -R o/r', G, 2],
    ['a push before a green merge', 'git push origin HEAD && gh pr merge 12 -R o/r', G, 2],
    ['a flag before merge (gh pr -R o/r merge)', 'gh pr -R o/r merge 5 --admin', { GH_CHECKS: RED }, 2],
    ['a flag with = before merge', 'gh pr --repo=o/r merge 5', { GH_CHECKS: RED }, 2],
    ['a backslash-newline inside the merge', 'gh pr \\\nmerge 5 -R o/r', { GH_CHECKS: RED }, 2],
    ['a here-string into bash', "bash <<< 'gh pr merge 5 -R o/r'", { GH_CHECKS: RED }, 2],
    ['echo piped into sh', "echo 'gh pr merge 5 -R o/r' | sh", { GH_CHECKS: RED }, 2],
    ['a split-quoted merge word', "gh pr mer''ge 5 -R o/r", { GH_CHECKS: RED }, 2],
    ['update-branch before a green merge', 'gh pr update-branch 5 -R o/r && gh pr merge 5 -R o/r', G, 2],
    // 15 Dec 2026: text naming gh and merge plus a substitution is refused (git commit -F - with a quoted heredoc is the route).
    ['a commit heredoc message that mentions gh pr merge', "git commit -m \"$(cat <<'EOF'\ndocs: gh pr merge needs -R\nEOF\n)\"", { GH_CHECKS: RED }, 2],
    ['git commit -F - with a quoted heredoc', "git commit -F - <<'EOF'\ngh pr merge 12 is documented\nEOF", { GH_CHECKS: RED }, 0],
    ['a quoted heredoc into bash is still checked', "bash <<'EOF'\ngh pr merge 5 -R o/r\nEOF", { GH_CHECKS: RED }, 2],
    ['git log --grep for gh pr merge', "git log --grep='gh pr merge'", { GH_CHECKS: RED }, 0],
    ['a plain multi-line green merge', 'gh pr merge 12 \\\n  -R o/r --squash', G, 0],
    ['a quoted cat heredoc piped into sh', "cat <<'X' | sh\ngh pr merge 5 -R o/r\nX", { GH_CHECKS: RED }, 2],
    ['eval of a cat heredoc substitution', "eval \"$(cat <<'X'\ngh pr merge 5 -R o/r\nX\n)\"", { GH_CHECKS: RED }, 2],
    ['bash -c of a cat heredoc substitution', "bash -c \"$(cat <<'X'\ngh pr merge 5 -R o/r\nX\n)\"", { GH_CHECKS: RED }, 2],
    ['subshell cat heredoc piped into sh', '( cat <<\'X\'\ngh pr merge 5 -R o/r\nX\n) | sh', { GH_CHECKS: RED }, 2],
    ['echo of a cat heredoc piped into sh', 'echo "$(cat <<\'X\'\ngh pr merge 5 -R o/r\nX\n)" | sh', { GH_CHECKS: RED }, 2],
    ['gh api graphql reading a heredoc', 'gh api graphql -F query=@- <<\'EOF\'\nmutation { mergePullRequest(input: {pullRequestId: "x"}) { clientMutationId } }\nEOF', { GH_CHECKS: RED }, 2],
    ['gh api graphql with a cat heredoc value', 'gh api graphql -f query="$(cat <<\'X\'\nmutation { mergePullRequest(input: {pullRequestId: "x"}) { clientMutationId } }\nX\n)"', { GH_CHECKS: RED }, 2],
    ['git alias reading a heredoc', 'git -c alias.r=\'!sh\' r <<\'X\'\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['text with merge piped into gh api', 'printf %s mergePullRequest | gh api graphql -F query=@-', { GH_CHECKS: RED }, 2],
    ['a heredoc written to a file, then run', "cat > m.sh <<'X'\ngh pr merge 5 -R o/r\nX\nchmod +x m.sh; ./m.sh", { GH_CHECKS: RED }, 2],
    ['a pipe on the heredoc line inside an echo substitution', "echo \"$(cat <<'X' | sh\ngh pr merge 5 -R o/r\nX\n)\"", { GH_CHECKS: RED }, 2],
    ['xargs building gh arguments from a file', "cat > a <<'X'\npr merge 5 -R o/r\nX\nxargs -a a gh", { GH_CHECKS: RED }, 2],
    ['a gh alias imported from a file, then run', "cat > al.yml <<'X'\nm: pr merge 5 -R o/r\nX\ngh alias import al.yml; gh m", { GH_CHECKS: RED }, 2],
    ['a PR body naming node and a table', "gh pr create -R o/r --title t -F - <<'EOF'\nFixes the node test; | col | after merge run gh pr merge 5 later.\nEOF", { GH_CHECKS: RED }, 0],
    ['here-string with a quoted word', 'cat <<<\'X\'\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['heredoc operator inside a comment', 'cat # <<\'X\'\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['heredoc operator inside quotes', 'cat "<<\'X\'"\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['escaped heredoc operator', 'cat \\<<\'X\'\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['heredoc marker with text after the quote', 'cat <<\'X\'Y\nXY\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['heredoc marker with a second quoted part', 'cat <<\'X\'"Y"\nXY\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['an unquoted heredoc earlier on the same line', 'cat <<A <<\'X\'\n$(gh pr merge 5 -R o/r)\nA\nX', { GH_CHECKS: RED }, 2],
    ['a quote opened on an earlier line', 'cat "\ncat <<\'X\'\n"; gh pr merge 5 -R o/r; : "\nX\n"', { GH_CHECKS: RED }, 2],
    ['a quote opened after the heredoc marker', 'cat <<\'X\' "\n"; gh pr merge 5 -R o/r; : "\nX\nzz"', { GH_CHECKS: RED }, 2],
    ['a single quote opened after the marker, git commit reader', 'git commit -F - <<\'X\' \'\n\'; gh pr merge 5 -R o/r; : \'\nX\nzz\'', { GH_CHECKS: RED }, 2],
    ['a carriage return after the marker', 'cat <<\'X\'\r\nbody\nX\r\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['a backslash-newline joining a shell before the heredoc', 'bash -s \\\ncat <<\'X\'\ngh pr merge 5 -R o/r\nX', { GH_CHECKS: RED }, 2],
    ['a marker followed by ) inside a substitution', 'echo "$(cat <<\'X\'\nbody\nX)"\ngh pr merge 5 -R o/r\nX\n)"', { GH_CHECKS: RED }, 2],
    ['a quoted ; after a complete merge hides --admin', 'gh pr merge 5 -R o/r --squash \';\' --admin', G, 2],
    ['a quoted && after a complete merge hides --admin', 'gh pr merge 5 -R o/r --squash "&&" --admin', G, 2],
    ['the gh api merge endpoint', 'gh api -X PUT repos/o/r/pulls/12/merge', G, 2],
    ['a merge inside a function body', 'f() { gh pr merge 12; }; f', { GH_CHECKS: RED, ...R1 }, 2],
    ['a merge on a heredoc line', 'bash <<EOF\ngh pr merge 12\nEOF', { GH_CHECKS: RED, ...R1 }, 2],
    ['a red merge after a newline', 'ls\ngh pr merge 12 -R o/r', { GH_CHECKS: RED, ...R1 }, 2],
    ['an unbalanced quote', 'gh pr merge 12 -R o/r --subject "x', G, 2],
    // Round 11: heredoc bodies are cut out before tokenizing, as bash reads them; glued punctuation is split.
    ['apostrophes in two unquoted comment bodies around an admin merge', "gh pr comment 5 -R o/r -F - <<EOF\nDon't merge yet.\nEOF\ngh pr merge 5 -R o/r --squash --admin\ngh pr comment 5 -R o/r -F - <<EOF\nIt's in.\nEOF", G, 2],
    ['apostrophes in two quoted comment bodies around a red merge', "gh pr comment 5 -R o/r -F - <<'EOF'\nDon't worry.\nEOF\ngh pr merge 5 -R o/r --squash\ngh pr comment 5 -R o/r -F - <<'EOF'\nThat's merged.\nEOF", { GH_CHECKS: RED }, 2],
    ['a redirect right after a newline before a merge', 'gh pr view 5 -R o/r\n>/tmp/m.log gh pr merge 5 -R o/r --admin', G, 2],
    ['a redirect right after ; before a merge', 'echo go;>/dev/null gh pr merge 5 -R o/r --squash', { GH_CHECKS: RED }, 2],
    ['a redirect right after && before a merge', 'gh pr checks 5 -R o/r&&>/dev/null gh pr merge 5 -R o/r --squash', { GH_CHECKS: RED }, 2],
    ['a heredoc written by tee, then run', "tee run.sh <<'EOF'\ngh pr merge 5 -R o/r\nEOF\nbash run.sh", { GH_CHECKS: RED }, 2],
    ['an unquoted body with a substitution', 'cat <<EOF\n$(gh pr merge 5 -R o/r)\nEOF', { GH_CHECKS: RED }, 2],
    ['a <<- body with tab-indented marker, then an admin merge', "gh pr comment 5 -F - <<-EOF\n\tDon't merge.\n\tEOF\ngh pr merge 5 -R o/r --admin", G, 2],
    ['two heredocs on one line, then an admin merge', "gh pr comment 5 -F - <<A; gh pr comment 6 -F - <<B\nit's A\nA\nit's B\nB\ngh pr merge 5 -R o/r --admin", G, 2],
    ['an unterminated heredoc with a merge', 'gh pr comment 5 -F - <<EOF\ngh pr merge 5 -R o/r --admin', G, 2],
    ['a merge after the heredoc operator on its own line', "gh pr comment 5 -F - <<'EOF'; gh pr merge 5 -R o/r --admin\nhi\nEOF", G, 2],
    ['a heredoc operator in an ANSI-C quote', "echo $'<<EOF'\ngh pr merge 5 -R o/r --admin\nEOF", G, 2],
    ['an unquoted comment body with an apostrophe saying merge', "gh pr comment 5 -R o/r -F - <<EOF\nDon't merge yet.\nEOF", { GH_CHECKS: RED }, 0],
    ['two quoted comment bodies with apostrophes', "gh pr comment 5 -R o/r -F - <<'EOF'\nDon't merge yet.\nEOF\ngh pr comment 6 -R o/r -F - <<'EOF'\nIt's fine.\nEOF", { GH_CHECKS: RED }, 0],
    ['a commit body naming gh pr merge with an apostrophe', "git commit -F - <<'EOF'\nWhy gh pr merge can't run here\nEOF", { GH_CHECKS: RED }, 0],
    ['a quoted commit message followed by a red merge (paired: the body is data, the merge is checked)', "git commit -F - <<'EOF'\nDon't merge yet\nEOF\ngh pr merge 5 -R o/r --squash", { GH_CHECKS: RED }, 2],
    ['a quoted commit message followed by a green merge (paired)', "git commit -F - <<'EOF'\nDon't merge yet\nEOF\ngh pr merge 5 -R o/r --squash", G, 0],
    ['a heredoc captured by a substitution, then evaluated', "x=$(cat <<'X'\ngh pr merge 5 -R o/r --admin\nX\n); eval \"$x\"", G, 2],
    ['a heredoc inside a group piped into sh', "{ cat <<'X'\ngh pr merge 5 -R o/r --admin\nX\n} | sh", G, 2],
    ['a heredoc inside a function piped into sh', "f() { cat <<'X'\ngh pr merge 5 -R o/r --admin\nX\n}; f | sh", G, 2],
    ['a heredoc written through an exec redirect, then run', "exec 3>r.sh; cat <<'X' >&3\ngh pr merge 5 -R o/r --admin\nX\nsh r.sh", G, 2],
    ['a heredoc inside an if block piped into sh', "if true; then cat <<'X'\ngh pr merge 5 -R o/r --admin\nX\nfi | sh", G, 2],
    ['a heredoc captured by backquotes, then evaluated', "x=`cat <<'X'\ngh pr merge 5 -R o/r --admin\nX\n`; eval \"$x\"", G, 2],
    ['a quoted comment body saying merge, then a plain view', "gh pr comment 5 -R o/r -F - <<'EOF'\nDon't merge yet.\nEOF\ngh pr view 5 -R o/r", { GH_CHECKS: RED }, 0],
    ['a merge line inside a comment body ended only by an exact marker', 'gh pr comment 5 -F - <<EOF\nEOFX\ngh pr merge 5 -R o/r --admin\nEOF', G, 0],
    // Round 14 (second-pass reviewer): bash ignores a word-start # comment, the tokenizer did not, so a quote in a comment
    // hid the next line's merge inside one argument to an inert program. A shell comment in a gh+merge command is refused.
    ['a single quote in a comment hiding an admin merge on the next line', "echo hi #'\ngh pr merge 5 -R o/r --admin\n#'", G, 2],
    ['a double quote in a comment hiding a red merge on the next line', 'echo x #"\ngh pr merge 5 -R o/r --squash\n#"', { GH_CHECKS: RED }, 2],
    ['a trailing comment on a green merge', 'gh pr merge 5 -R o/r --squash # ship it', G, 2],
    ['a # inside a quoted subject is not a comment', 'gh pr merge 5 -R o/r --squash --subject "fix #12"', G, 0],
    ['${#x} is not a comment', 'echo "${#x}" gh merge', G, 0],
    ['a # line inside a quoted comment body is data', "gh pr comment 5 -R o/r -F - <<'EOF'\n# don't merge yet\nEOF", { GH_CHECKS: RED }, 0],
    // 15 Dec 2026: a merge word hidden in a substitution after a literal gh pr was allowed. A command with the word gh and any
    // substitution is refused before heredoc handling and the early exit for commands with no merge. 22 Dec 2026: the one
    // exception is a command with no merge in its text whose every gh call is a literal read; anything unclear is refused.
    ['merge hidden in a substitution after gh pr', 'gh pr $(echo merge) 5 -R o/r --admin', G, 2],
    ['merge built at run time in a substitution (no merge in the text)', 'gh pr $(printf %s%s mer ge) 5 -R o/r --admin', G, 2],
    ['merge split by quotes inside a substitution', 'gh pr $(echo mer""ge) 5 -R o/r --admin', G, 2],
    ['gh and half of merge inside a substitution', '$(echo gh pr mer)ge 5 -R o/r --admin', G, 2],
    ['merge built in backquotes after gh pr', 'gh pr `printf %s%s mer ge` 5 -R o/r --admin', G, 2],
    ['a substitution adding a flag to a green merge', 'gh pr merge 12 -R o/r $(echo --admin)', G, 2],
    ['a process substitution in a green merge', 'gh pr merge 12 -R o/r --squash <(echo x)', G, 2],
    ['a substitution in an assignment attached to a green merge', 'X=$(date) gh pr merge 12 -R o/r --squash', G, 2],
    // Literal reads beside or inside a substitution pass.
    ['a read command with a substitution beside a separate gh view', 'gh pr view 12 -R o/r; cat "$(pwd)/notes.txt"', G, 0],
    ['a date substitution in echo beside a separate gh view', 'echo "$(date) done"; gh pr view 12 -R o/r', G, 0],
    ['a literal gh pr list captured in a variable', 'x=$(gh pr list -R o/r --json number); echo "$x"', G, 0],
    ['a literal gh pr checks followed by a separate backquoted clock', 'gh pr checks 12 -R o/r; echo `date`', G, 0],
    // 24 Dec 2026: quoted arguments, run list and view, and api reads under repos/ are literal reads too.
    ['a quoted jq filter beside a clock', 'gh pr view 12 -R o/r --json state --jq \'"\\(.state) \\(.title)"\'; echo "$(date)"', G, 0],
    ['a double-quoted search beside a clock', 'gh pr list -R o/r --search "guard reads in:title" --json number; echo "$(date)"', G, 0],
    ['a quoted variable as the number of a read', 'N=12; gh pr checks "$N" -R o/r; echo "$(date)"', G, 0],
    ['a run list and a run view beside a clock', 'gh run list -R o/r --limit 5; gh run view 77 -R o/r --log; echo "$(date)"', G, 0],
    ['an api read with a quoted variable in its address', 'for f in a b; do s=$(gh api "repos/o/r/contents/$f?ref=main" --jq .sha); echo "$s"; done', G, 0],
    ['an api read in pages with its errors dropped', 'gh api repos/o/r/pulls --paginate --jq \'.[].number\' 2>/dev/null | head -3; echo "$(date)"', G, 0],
    ['a read with both outputs joined', 'gh pr view 12 -R o/r 2>&1 | head -3; echo "$(date)"', G, 0],
    // Every kind of write stays refused beside a substitution, and so does a read whose words are not all literal.
    ['an api call with another method', 'gh api repos/o/r/pulls/12 -X PATCH; echo "$(date)"', G, 2],
    ['an api call with a method behind the filter', 'gh api repos/o/r/pulls/12 --jq .state --method=DELETE; echo "$(date)"', G, 2],
    ['an api call with a short field', 'gh api repos/o/r/issues/12/comments -f body=x; echo "$(date)"', G, 2],
    ['an api call with a typed field', 'gh api repos/o/r/issues/12 -F state=closed; echo "$(date)"', G, 2],
    ['an api call with a body file', 'gh api repos/o/r/issues --input body.json; echo "$(date)"', G, 2],
    ['an api call to graphql', 'gh api graphql -f query=\'mutation { x }\'; echo "$(date)"', G, 2],
    ['an api address that is only a variable', 'gh api "$A"; echo "$(date)"', G, 2],
    ['an api address with an unquoted variable', 'gh api repos/o/r/$A; echo "$(date)"', G, 2],
    ['an api option from a quoted variable', 'gh api repos/o/r/pulls "$A"; echo "$(date)"', G, 2],
    ['an api option glued to a quoted address', 'gh api "repos/o/r/pulls/12"-XPATCH; echo "$(date)"', G, 2],
    ['an api address filled in by a substitution', 'gh api "repos/o/r/pulls/$(cat number)"', G, 2],
    ['a pull request comment', 'gh pr comment 12 -R o/r --body \'x\'; echo "$(date)"', G, 2],
    ['a pull request edit', 'gh pr edit 12 -R o/r --title \'x\'; echo "$(date)"', G, 2],
    ['a pull request creation', 'gh pr create -R o/r --title \'x\' --body \'y\'; echo "$(date)"', G, 2],
    ['a pull request close', 'gh pr close 12 -R o/r; echo "$(date)"', G, 2],
    ['a pull request review', 'gh pr review 12 -R o/r --approve; echo "$(date)"', G, 2],
    ['a run started again', 'gh run rerun 77 -R o/r; echo "$(date)"', G, 2],
    ['a run cancelled', 'gh run cancel 77 -R o/r; echo "$(date)"', G, 2],
    ['a workflow started', 'gh workflow run x.yml -R o/r; echo "$(date)"', G, 2],
    ['an issue comment', 'gh issue comment 12 -R o/r --body \'x\'; echo "$(date)"', G, 2],
    ['a release creation', 'gh release create v1 -R o/r; echo "$(date)"', G, 2],
    ['a secret written', 'gh secret set X -R o/r --body x; echo "$(date)"', G, 2],
    ['an alias defined', 'gh alias set v \'pr close\'; echo "$(date)"', G, 2],
    ['a read followed by a write', 'gh pr view 12 -R o/r --jq \'.x\'; gh pr close 12 -R o/r; echo "$(date)"', G, 2],
    ['a write named inside the quotes of a read', 'bash -c "gh pr view 12 --jq \'a\'; gh pr close 12"; echo "$(date)"', G, 2],
    ['a substitution inside the quotes of a read', 'gh pr list -R o/r --search "$(cat query)"', G, 2],
    ['a backquote inside the quotes of a read', 'gh pr list -R o/r --search "`cat query`"', G, 2],
    ['a read written to a file by a variable', 'gh pr view 12 -R o/r > "$OUT"; echo "$(date)"', G, 2],
    // A name that could be cut at any letter took four times longer with each further variable: minutes here, and past
    // the time limit of this table. It ends by itself, so a failing run leaves no process behind for long.
    ['a long read with fifteen variables and a comment behind it', `echo "$(date)"; gh pr list -R o/r --search "${Array(15).fill('$REPO').join(' ')}" # note`, G, 2],
    // The key read from CLAUDE.md is one fixed text, so it hides nothing; any other text in its place is still refused.
    ['a note naming gh beside the fixed key read', `export AUTH="${KEY_READ}"; echo "read it with gh, then merge" > note.txt`, G, 0],
    ['a note naming gh beside the fixed key read with its fallback', `AUTH="\${INSTAR_AUTH_TOKEN:-${KEY_READ}}"; echo "see gh" > note.txt`, G, 0],
    ['the fixed key read before a merge', `export AUTH="${KEY_READ}"; gh pr merge 12 -R o/r --squash`, G, 2],
    ['the fixed key read as an argument of gh', `gh pr ${KEY_READ} 12 -R o/r --admin merge`, G, 2],
    ['the fixed key read beside another substitution', `AUTH="${KEY_READ}"; gh pr $(cat next-action) 12 -R o/r`, G, 2],
    ['a read of another secret', `AUTH="${KEY_READ.replace('authToken', 'other')}"; echo "see gh" > note.txt`, G, 2],
    ['a key read with one more command inside', `AUTH="${KEY_READ.replace(/\)$/, '; cat next-action)')}"; echo "see gh" > note.txt`, G, 2],
    // Not clearly a literal read: refused as before.
    // 26 Dec 2026: a field or filter that only reads the merge state is no merge, and a plain variable adds only
    // arguments to a read that has no option that writes.
    ['a list asking for mergedAt inside a substitution', 'x=$(gh pr list -R o/r --json mergedAt); echo "$x"', G, 0],
    ['a list of merged pull requests beside a substitution', 'gh pr list -R o/r --state merged --json number,mergedAt; echo "$(cat a.txt | wc -l)"', G, 0],
    ['the merge state fields beside a substitution', 'gh pr view 12 -R o/r --json mergeable,mergeStateStatus,mergeCommit,mergedBy,autoMergeRequest; echo "$(date)"', G, 0],
    ['a loop that reads each number of a list', 'for n in $(gh pr list -R o/r --json number --jq ".[].number"); do gh pr view $n -R o/r --json mergedAt; done', G, 0],
    ['a run read by a plain variable in braces', 'R=$(cat run-id); gh run view ${R} -R o/r', G, 0],
    ['a saved answer that is printed behind the word merged', 'x=$(gh pr view 12 -R o/r --json mergedAt); echo "merged: $x"; echo "$x" | jq .mergedAt', G, 0],
    ['an admin merge beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a merge inside a substitution beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; x=$(gh pr merge 12 -R o/r --admin)', G, 2],
    ['a merge call of the api beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date)"; gh api -X PUT repos/o/r/pulls/12/merge', G, 2],
    ['the word merge itself beside a read', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date) merge"', G, 2],
    ['a field name with one more letter', 'gh pr view 12 -R o/r --json mergedAtX; echo "$(date)"', G, 2],
    ['an action from a variable beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; A=$(cat next-action); gh pr $A 12 -R o/r', G, 2],
    ['a variable glued to the read', 'gh pr view$A 12 -R o/r; echo "$(date)"', G, 2],
    ['a variable that is cut or changed by the shell', 'gh pr view ${A%x} -R o/r; echo "$(date)"', G, 2],
    ['a long read with fifteen plain variables and a comment behind it', `echo "$(date)"; gh pr list -R o/r --search ${Array(15).fill('$REPO').join(' ')} # note`, G, 2],
    // A stale record can name merge where a read was expected, so an action from a record is refused in every form.
    ['an action read from a record', 'gh pr $(cat next-action) 12 -R o/r', G, 2],
    ['an action from a record through a variable', 'A=$(cat next-action); gh pr $A 12 -R o/r', G, 2],
    ['an action from a record after a flag', 'gh -R o/r pr "$(cat next-action)" 12', G, 2],
    ['an action from a record after a line break', 'gh pr \\\n  $(cat next-action) 12 -R o/r', G, 2],
    ['an action from a record in backquotes', 'gh pr `cat next-action` 12 -R o/r', G, 2],
    ['an action from a record nested in another substitution', 'echo "$(gh pr $(cat next-action) 12 -R o/r)"', G, 2],
    ['a literal list, then a second gh call with an action from a record', 'gh pr list -R o/r; gh pr $(cat next-action) 12 -R o/r', G, 2],
    ['an indirect gh call through xargs beside a substitution', 'echo "$(date)"; xargs -a next-action gh pr', G, 2],
    ['a substituted argument of a read', 'gh pr view "$(cat number)" -R o/r', G, 2],
    ['a path ending in gh inside a script text beside a substitution', "T=$(date); python3 - <<'E'\nprint('see /x/y/gh')\nE", G, 2],
    // 26 Dec 2026: a variable that the same text sets to a plain word, and a quoted search word of grep, never start gh.
    // The first two are the forms sessions were really refused for that night.
    ['a commit kept in a variable named GH beside a comparison', 'R=$PWD/a; H=76076079; diff <(git --git-dir=$R show 96126f00:a.md) <(git --git-dir=$R show ${H}:a.md) | cut -c1-700\nGH=c11f3ebb; BASE=5cf34a9b bash bin/gr1.sh 1318 ../group $GH "ebaa5af6 $H" > a.txt 2>&1; date +%T', G, 0],
    ['a search for gh in a workflow beside a note with backquotes', "bash <<'EOF'\ngit show 63624ddd:publish.yml | grep -n \"git \\|npm \\|gh \" | cut -c1-150\ncat > notes.md <<'T'\nThe job `publish` has no environment.\nT\nEOF", G, 0],
    ['a variable in braces set to a plain word', 'GH=notes/a.md; echo "$(wc -l < b.md)"; cat "${GH}"', G, 0],
    ['a search for gh in single quotes', "grep -c 'gh ' a.txt; echo \"$(date)\"", G, 0],
    ['a variable set to the program', 'GH=gh; A=$(cat next-action); $GH pr $A 12 -R o/r', G, 2],
    ['a variable set to a path of the program', 'GH=/opt/bin/gh; A=$(cat next-action); echo $GH $A', G, 2],
    ['a variable filled in at run time', 'GH=$(cat which); echo $GH', G, 2],
    ['a variable set twice, once at run time', 'GH=a; GH=$(cat which); echo $GH', G, 2],
    ['a variable that is never set', 'echo "$(date)"; cat $GH', G, 2],
    ['a variable set behind its use', 'echo "$(date)"; cat $GH; GH=a', G, 2],
    ['a variable set in a subshell', '(GH=a); echo "$(date)"; cat $GH', G, 2],
    ['a variable set for one command', 'GH=a cat b; echo "$(date)"; cat $GH', G, 2],
    ['a variable of the other case', 'GH=a; echo "$(date)"; cat $gh', G, 2],
    ['a variable in command position', 'GH=a; A=$(cat next-action); $GH pr $A 12', G, 2],
    ['a quoted variable in command position', 'GH=a; A=$(cat next-action); "${GH}" pr $A 12', G, 2],
    ['a variable behind env', 'GH=a; A=$(cat next-action); env $GH pr $A 12', G, 2],
    ['a variable directly followed by a landing', 'GH=a; echo "$(date)"; $GH pr merge 12 --admin', G, 2],
    ['a harmless variable beside a dynamic action', 'GH=a; cat $GH; gh pr $(cat next-action) 12 -R o/r', G, 2],
    ['a harmless search beside a dynamic action', 'grep "gh " a.txt; gh pr $(cat next-action) 12 -R o/r', G, 2],
    ['a harmless search beside a landing', 'grep "gh " a.txt; echo "$(date)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a quote that ends before gh starts', 'echo "; grep ";gh pr "$(cat next-action)" 12 -R o/r', G, 2],
    ['a search word that holds a substitution', 'grep "gh $(cat next-action)" a.txt', G, 2],
    ['a search whose answer is run', 'grep "gh " a.txt | xargs -I{} sh -c "{}"; echo "$(date)"', G, 2],
    ['the program in quotes', '"gh" pr $(cat next-action) 12 -R o/r', G, 2],
    ['the program in capitals', 'GH pr $(cat next-action) 12 -R o/r', G, 2],
    ['a variable set only in the text of a file', "cat > a <<'T'\nGH=a\nT\necho \"$(date)\"; cat $GH", G, 2],
    ['a variable set only inside a quoted text', "echo 'x\nGH=a\n'; echo \"$(date)\"; cat $GH", G, 2],
    ['a variable set only in a function', 'f() {\nGH=a\n}\necho "$(date)"; cat $GH', G, 2],
    ['a variable set behind a pipe at the end of a line', 'cat b |\nGH=a\necho "$(date)"; cat $GH', G, 2],
    ['a variable set in a branch that is skipped', 'if false; then\nGH=a\nfi\necho "$(date)"; bash b.sh $GH', G, 2],
    ['a variable set in a branch that prints a closing word', 'if false; then echo done fi\nGH=a\nfi\necho "$(date)"; bash b.sh $GH', G, 2],
    ['a variable set in a loop without a turn', 'for n in $(cat none); do\nGH=a\ndone; bash b.sh $GH', G, 2],
    ['a variable set in a case that does not match', 'case x in\ny)\nGH=a\n;; esac; echo "$(date)"; bash b.sh $GH', G, 2],
    ['a variable set in a group behind a failure', 'false && {\nGH=a\n}\necho "$(date)"; bash b.sh $GH', G, 2],
    ['a variable set behind a loop that has ended', 'for n in $(cat list); do echo $n; done\nGH=a; bash b.sh $GH', G, 0],
    ['a variable behind an assignment for one command', 'GH=a; A=$(cat next-action); X=1 $GH pr $A 12', G, 2],
    ['a variable behind a starter with an option', 'GH=a; A=$(cat next-action); env -i $GH pr $A 12', G, 2],
    ['a variable behind a starter with a value', 'GH=a; A=$(cat next-action); timeout 5 $GH pr $A 12', G, 2],
    ['a variable that names the script', 'GH=a; A=$(cat next-action); bash $GH $A', G, 2],
    ['a variable inside a text that a shell runs', 'GH=a; A=$(cat next-action); bash -c "$GH pr $A 12"', G, 2],
    ['a variable of a command the check does not know', 'GH=a; echo "$(date)"; runner $GH', G, 2],
    ['the word grep as an argument', 'echo "$(date)"; runner grep "gh " pr', G, 2],
    ['a search word behind an option that takes a value', 'grep -m "gh " a.txt; echo "$(date)"', G, 2],
    // A clock with a plain format prints a time and never a command (25 Dec 2026).
    ['a note naming a path that ends in gh beside a clock', 'T=$(date +%H); echo "- program /x/y/gh copied" >> notes.md', G, 0],
    ['a note naming gh beside a time stamp in UTC', 'echo "- $(date -u +%Y-%m-%dT%H:%M:%SZ) read it with gh pr view" >> notes.md', G, 0],
    ['a search for gh beside a clock with a quoted format', 'echo "$(date \'+%H:%M\')"; grep -l "gh pr" a.sh b.sh', G, 0],
    ['a search for gh beside a clock with a double-quoted format', 'X=$(date "+%Y-%m-%d %H:%M"); grep -c \'gh api\' a.sh', G, 0],
    ['a message in a heredoc naming gh beside a clock', "T=$(date +%H%M); cat > m.txt <<'E'\nplease read it with gh\nE", G, 0],
    ['a clock whose format spells a merge', 'gh pr $(date +merge) 12 -R o/r --admin', G, 2],
    ['a clock whose quoted format spells a merge command', '$(date "+gh pr merge 12 --admin")', G, 2],
    ['a clock with a space in an unquoted format', 'X=$(date +%H %M); echo "see gh" >> notes.md', G, 2],
    ['a line break from a clock glued to an admin merge', '$(date +%n)gh pr merge 12 -R o/r --admin', G, 2],
    ['a line break from a clock behind the name gh', 'gh$(date +%n) pr merge 12 -R o/r --admin', G, 2],
    ['a line break from a clock inside the word merge', 'gh pr mer$(date +%n)ge 12 -R o/r --admin', G, 2],
    ['a tab from a clock glued to an admin merge', '$(date +%t)gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that prints one space glued to an admin merge', '$(date \'+ \')gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that ends in a space glued to an admin merge', 'nice -n $(date \'+%H \')gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that ends in a space, then empty quotes', 'nice -n $(date \'+%H \')""gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that starts with a space, behind empty quotes', 'gh""$(date \'+ %H\') pr merge 12 -R o/r --admin', G, 2],
    ['a clock whose format holds a variable', 'gh pr $(date +$A) 12 -R o/r', G, 2],
    ['a clock with an option that names a file', 'gh pr $(date -r next-action +%H) 12 -R o/r', G, 2],
    ['a clock with one more command inside', 'gh pr $(date +%H; cat next-action) 12 -R o/r', G, 2],
    ['a clock beside another substitution', 'T=$(date +%H); gh pr $(cat next-action) 12 -R o/r', G, 2],
    ['a clock beside found text that is run', 'T=$(date +%H); gh pr $(grep -o x next-action) 12', G, 2],
    ['a clock before an admin merge', 'echo "$(date +%H)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock as an argument of an admin merge', 'gh pr $(date +%H) 12 -R o/r --admin merge', G, 2],
    ['a single-quoted $( ) in a gh call that is not a read',"gh pr comment 5 -R o/r --body 'run $(date) later'", G, 2],
    ['a substitution after a descriptor duplication', 'gh pr merge 12 -R o/r --squash 2>&1 $(echo --admin)', G, 2],
    ['a substitution after combined output', 'gh pr merge 12 -R o/r --squash &>/dev/null $(echo --admin)', G, 2],
    ['a substitution after a forced overwrite', 'gh pr merge 12 -R o/r --squash >|out.txt $(echo --admin)', G, 2],
    ['a read with a descriptor duplication, no substitution', 'gh pr view 12 -R o/r 2>&1', G, 0],
    ['a read with combined output, no substitution', 'gh pr view 12 -R o/r &>/dev/null', G, 0],
    ['a read with a forced overwrite, no substitution', 'gh pr view 12 -R o/r >|out.txt', G, 0],
    // 15 Dec 2026: a gh token read inside the command is a substitution holding gh, so both inline copies refuse it.
    // The exception for literal reads does not cover it.
    ['a gh token read inside the command (GH_TOKEN="$(gh auth token)")', 'GH_TOKEN="$(gh auth token)" npx vitest run tests/unit/x.test.ts', G, 2],
  ];
  for (const [name, cmd, env, want] of cases) {
    it.concurrent(`${name} → ${want === 0 ? 'allowed' : 'refused'}`, async () => {
      expect(await tableExit(g, cmd, env)).toBe(want);
    });
  }
  // The shortest engine hook timeout (Codex) kills the hook at 5 s, and a killed hook lets the command run.
  const ENGINE_LIMIT_MS = 5_000;
  it.each([
    ['a pull request close', 'gh pr close 12 -R o/r; echo "STAMP"', GREEN, 0],
    ['a pull request comment', 'gh pr comment 12 -R o/r --body \'x\'; echo "STAMP"', GREEN, 0],
    ['a green merge', 'gh pr merge 12 -R o/r --squash && echo "STAMP"', GREEN, undefined],
    ['a merge with red checks', 'gh pr merge 12 -R o/r --squash && echo "STAMP"', RED, 2],
    ['an admin merge', 'gh pr merge 12 -R o/r --admin && echo "STAMP"', GREEN, 2],
  ])('%s is judged beside a clock as beside a written time', (_name, command, checks, expected) => {
    const env = { GH_CHECKS: checks };
    const written = run(g, { arg: command.replace('STAMP', '09:50'), env }).rc;
    expect(run(g, { arg: command.replace('STAMP', '$(date +%H:%M)'), env }).rc).toBe(written);
    if (expected !== undefined) expect(written).toBe(expected);
  });

  it('the shared lookup deadline sits below the engine limit and bounds every remaining lookup', () => {
    // Deterministic: the wall-clock case below carries a scheduling margin, so it alone cannot catch an
    // internal deadline drifting to or past the engine limit. Read the rendered copy itself.
    const src = fs.readFileSync(guards[g], 'utf-8');
    const deadlines = [...src.matchAll(/^\s*DCG_DEADLINE=(\d+)\s*$/gm)].map((m) => Number(m[1]));
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0] * 1000).toBeLessThan(ENGINE_LIMIT_MS);
    expect(deadlines[0]).toBeGreaterThanOrEqual(1);
    const fn = src.slice(src.indexOf('dcg_gh() {'), src.indexOf('\n  }', src.indexOf('dcg_gh() {')));
    expect(fn).toContain('DCG_LEFT=$((DCG_DEADLINE - SECONDS))');
    expect(fn).toContain('[ "$DCG_LEFT" -ge 1 ] || return 124');
    expect(fn).toMatch(/alarm \$t;[\s\S]*' "\$DCG_LEFT" env -u GH_REPO/);
  });
  it('a checks lookup that hangs is refused within the engine limit plus a 10-second scheduling margin', () => {
    // A wall-clock bound equal to the limit it measures fails on any scheduling noise (15 Dec 2026: 5020 ms,
    // 23 Dec 2026: 7516 ms, on a loaded machine). The bound is the limit plus a stated margin, still well
    // short of the fake gh's sleep, so a guard that waited for the hung lookup instead of cutting it off still fails here. The case
    // above checks the internal deadline itself stays below the engine limit.
    const SCHEDULING_MARGIN_MS = 10_000;
    const HUNG_LOOKUP_S = 20;
    expect(ENGINE_LIMIT_MS + SCHEDULING_MARGIN_MS).toBeLessThan(HUNG_LOOKUP_S * 1000);
    const t0 = Date.now();
    expect(run(g, { arg: 'gh pr merge 12 -R o/r', env: { ...G, GH_SLEEP: String(HUNG_LOOKUP_S) }, asShipped: true }).rc).toBe(2);
    expect(Date.now() - t0).toBeLessThan(ENGINE_LIMIT_MS + SCHEDULING_MARGIN_MS);
  });
  it('each merge-gate decision leaves one metadata line, without the command text', () => {
    const home = fs.mkdtempSync(path.join(tmp, 'logged-'));
    fs.mkdirSync(path.join(home, '.instar', 'logs'), { recursive: true });
    expect(run(g, { arg: 'gh pr merge 12 -R o/r', env: { GH_CHECKS: RED, GH_CHECKS_RC: '1', CLAUDE_PROJECT_DIR: home } }).rc).toBe(2);
    expect(run(g, { arg: 'gh pr merge 13 -R o/r', env: { GH_CHECKS: GREEN, CLAUDE_PROJECT_DIR: home } }).rc).toBe(0);
    const log = path.join(home, '.instar', 'logs', 'dangerous-command-refusals.jsonl');
    const [, read] = cases.find(([name]) => name.startsWith('a read command with a substitution'))!;
    // A literal read passes and leaves no row in either log.
    expect(run(g, { arg: read, env: { CLAUDE_PROJECT_DIR: home, INSTAR_SESSION_NAME: 'sample' } }).rc).toBe(0);
    expect(fs.existsSync(log)).toBe(false);
    const [, dynamic] = cases.find(([name]) => name === 'an action read from a record')!;
    expect(run(g, { arg: dynamic, env: { CLAUDE_PROJECT_DIR: home, INSTAR_SESSION_NAME: 'sample' } }).rc).toBe(2);
    const [, green] = cases.find(([name]) => name === 'green, -R')!;
    const [, invalid] = cases.find(([name]) => name === 'an unknown option')!;
    const lookup = path.join(home, 'lookup.log');
    expect(run(g, { arg: [green, invalid].join('; '), env: { GH_CHECKS: GREEN, GH_LOG: lookup, CLAUDE_PROJECT_DIR: home } }).rc).toBe(2);
    expect(fs.readFileSync(lookup, 'utf-8')).toContain('pr checks 12 -R o/r');
    const rows = fs.readFileSync(path.join(home, '.instar', 'logs', 'dangerous-command-guard.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(rows.map((r) => r.event)).toEqual([
      'merge-refused', 'merge-admitted', 'merge-refused', 'merge-admitted', 'merge-refused',
    ]);
    expect(JSON.stringify(rows)).not.toContain('o/r');
    const refusals = fs.readFileSync(log, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(refusals).toEqual([
      expect.objectContaining({ rule: 'merge:substitution', command: '', session: 'sample' }),
    ]);
  });
  it('the checks lookup is pinned to github.com and the named repository, with GH_REPO dropped', () => {
    const log = path.join(tmp, `ghlog-${g}`);
    fs.writeFileSync(log, '');
    expect(run(g, { arg: 'gh pr merge 12 -R o/r', env: { GH_CHECKS: GREEN, GH_REPO: 'x/y', GH_LOG: log } }).rc).toBe(0);
    expect(fs.readFileSync(log, 'utf-8')).toContain('GH_HOST=github.com GH_REPO=unset pr checks 12 -R o/r');
  });
});

describe('deployment check parity', () => {
  it('keeps the same authenticated check in every installed guard', () => {
    for (const guard of Object.values(guards)) {
      expect(fs.readFileSync(guard, 'utf8').split(DEPLOYMENT_COHERENCE_GUARD)).toHaveLength(2);
    }
  });
});
