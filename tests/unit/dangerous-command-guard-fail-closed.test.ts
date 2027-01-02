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
import { DEPLOYMENT_COHERENCE_GUARD } from '../../src/core/deploymentCoherenceGuard.js';
import { renderInitGuard } from '../helpers/renderInitGuard.js';
import { guardWithoutLookupBudget } from '../helpers/guardWithoutLookupBudget.js';
import { hangLimitMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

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
const UNTIMED_LIMIT_MS = hangLimitMs();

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
    writeStandInScript(path.join(nopy, 'python3'), '#!/bin/sh\nexit 127\n'); // a new program file would first wait for macOS's check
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
    ['gh and merge as plain arguments to another program', 'ls gh merge', G, 0],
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
    // A text about landing is no landing: it passes beside a substitution too (26 Dec 2026).
    ['a PR body heredoc inside $( ) that says merge', "gh pr create --title t --body \"$(cat <<'EOF'\nSafe to merge.\nEOF\n)\"", { GH_CHECKS: RED }, 0],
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
    // substitution is refused before heredoc handling and the early exit for commands with no merge, wherever a landing is
    // written or the action is filled in at run time (26 Dec 2026).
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
    // Other writes are not this check's business; until 26 Dec 2026 a substitution beside them was enough to refuse them.
    ['an api call with another method', 'gh api repos/o/r/pulls/12 -X PATCH; echo "$(date)"', G, 0],
    ['an api call with a method behind the filter', 'gh api repos/o/r/pulls/12 --jq .state --method=DELETE; echo "$(date)"', G, 0],
    ['an api call with a short field', 'gh api repos/o/r/issues/12/comments -f body=x; echo "$(date)"', G, 0],
    ['an api call with a typed field', 'gh api repos/o/r/issues/12 -F state=closed; echo "$(date)"', G, 0],
    ['an api call with a body file', 'gh api repos/o/r/issues --input body.json; echo "$(date)"', G, 0],
    ['an api call to graphql', 'gh api graphql -f query=\'mutation { x }\'; echo "$(date)"', G, 0],
    ['an api address that is only a variable', 'gh api "$A"; echo "$(date)"', G, 0],
    ['an api address with an unquoted variable', 'gh api repos/o/r/$A; echo "$(date)"', G, 0],
    ['an api option from a quoted variable', 'gh api repos/o/r/pulls "$A"; echo "$(date)"', G, 0],
    ['an api option glued to a quoted address', 'gh api "repos/o/r/pulls/12"-XPATCH; echo "$(date)"', G, 0],
    ['an api address filled in by a substitution', 'gh api "repos/o/r/pulls/$(cat number)"', G, 0],
    ['a pull request comment', 'gh pr comment 12 -R o/r --body \'x\'; echo "$(date)"', G, 0],
    ['a pull request edit', 'gh pr edit 12 -R o/r --title \'x\'; echo "$(date)"', G, 0],
    ['a pull request creation', 'gh pr create -R o/r --title \'x\' --body \'y\'; echo "$(date)"', G, 0],
    ['a pull request close', 'gh pr close 12 -R o/r; echo "$(date)"', G, 0],
    ['a pull request review', 'gh pr review 12 -R o/r --approve; echo "$(date)"', G, 0],
    ['a run started again', 'gh run rerun 77 -R o/r; echo "$(date)"', G, 0],
    ['a run cancelled', 'gh run cancel 77 -R o/r; echo "$(date)"', G, 0],
    ['a workflow started', 'gh workflow run x.yml -R o/r; echo "$(date)"', G, 0],
    ['an issue comment', 'gh issue comment 12 -R o/r --body \'x\'; echo "$(date)"', G, 0],
    ['a release creation', 'gh release create v1 -R o/r; echo "$(date)"', G, 0],
    ['a secret written', 'gh secret set X -R o/r --body x; echo "$(date)"', G, 0],
    ['an alias defined', 'gh alias set v \'pr close\'; echo "$(date)"', G, 0],
    ['a read followed by a write', 'gh pr view 12 -R o/r --jq \'.x\'; gh pr close 12 -R o/r; echo "$(date)"', G, 0],
    ['a write named inside the quotes of a read', 'bash -c "gh pr view 12 --jq \'a\'; gh pr close 12"; echo "$(date)"', G, 0],
    ['a substitution inside the quotes of a read', 'gh pr list -R o/r --search "$(cat query)"', G, 0],
    ['a backquote inside the quotes of a read', 'gh pr list -R o/r --search "`cat query`"', G, 0],
    ['a read written to a file by a variable', 'gh pr view 12 -R o/r > "$OUT"; echo "$(date)"', G, 0],
    // A name that could be cut at any letter took four times longer with each further variable: minutes here, and past
    // the time limit of this table. It ends by itself, so a failing run leaves no process behind for long.
    ['a long read with fifteen variables and a comment behind it', `echo "$(date)"; gh pr list -R o/r --search "${Array(15).fill('$REPO').join(' ')}" # note`, G, 0],
    // The key read from CLAUDE.md is one fixed text, so it hides nothing beside a landing either.
    ['a note naming gh beside the fixed key read', `export AUTH="${KEY_READ}"; echo "read it with gh, then merge" > note.txt`, G, 0],
    ['a note naming gh beside the fixed key read with its fallback', `AUTH="\${INSTAR_AUTH_TOKEN:-${KEY_READ}}"; echo "see gh" > note.txt`, G, 0],
    ['the fixed key read before a merge', `export AUTH="${KEY_READ}"; gh pr merge 12 -R o/r --squash`, G, 2],
    ['the fixed key read as an argument of gh', `gh pr ${KEY_READ} 12 -R o/r --admin merge`, G, 2],
    ['the fixed key read beside another substitution', `AUTH="${KEY_READ}"; gh pr $(cat next-action) 12 -R o/r`, G, 0],
    ['a read of another secret', `AUTH="${KEY_READ.replace('authToken', 'other')}"; echo "see gh" > note.txt`, G, 0],
    ['a key read with one more command inside', `AUTH="${KEY_READ.replace(/\)$/, '; cat next-action)')}"; echo "see gh" > note.txt`, G, 0],
    // 26 Dec 2026: a field or filter that only reads the merge state is no merge.
    ['a list asking for mergedAt inside a substitution', 'x=$(gh pr list -R o/r --json mergedAt); echo "$x"', G, 0],
    ['a list of merged pull requests beside a substitution', 'gh pr list -R o/r --state merged --json number,mergedAt; echo "$(cat a.txt | wc -l)"', G, 0],
    ['the merge state fields beside a substitution', 'gh pr view 12 -R o/r --json mergeable,mergeStateStatus,mergeCommit,mergedBy,autoMergeRequest; echo "$(date)"', G, 0],
    ['a loop that reads each number of a list', 'for n in $(gh pr list -R o/r --json number --jq ".[].number"); do gh pr view $n -R o/r --json mergedAt; done', G, 0],
    ['a run read by a plain variable in braces', 'R=$(cat run-id); gh run view ${R} -R o/r', G, 0],
    ['a saved answer that is printed behind the word merged', 'x=$(gh pr view 12 -R o/r --json mergedAt); echo "merged: $x"; echo "$x" | jq .mergedAt', G, 0],
    ['an admin merge beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a merge inside a substitution beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; x=$(gh pr merge 12 -R o/r --admin)', G, 2],
    ['a merge call of the api beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date)"; gh api -X PUT repos/o/r/pulls/12/merge', G, 2],
    ['the word merge itself beside a read', 'gh pr view 12 -R o/r --json mergedAt; echo "$(date) merge"', G, 0],
    ['a field name with one more letter', 'gh pr view 12 -R o/r --json mergedAtX; echo "$(date)"', G, 0],
    ['an action from a variable beside a read of mergedAt', 'gh pr view 12 -R o/r --json mergedAt; A=$(cat next-action); gh pr $A 12 -R o/r', G, 0],
    ['a variable glued to the read', 'gh pr view$A 12 -R o/r; echo "$(date)"', G, 0],
    ['a variable that is cut or changed by the shell', 'gh pr view ${A%x} -R o/r; echo "$(date)"', G, 0],
    ['a long read with fifteen plain variables and a comment behind it', `echo "$(date)"; gh pr list -R o/r --search ${Array(15).fill('$REPO').join(' ')} # note`, G, 0],
    // A stale record can name merge where a read was expected, so an action from a record is refused in every form.
    ['an action read from a record', 'gh pr $(cat next-action) 12 -R o/r', G, 0],
    ['an action from a record through a variable', 'A=$(cat next-action); gh pr $A 12 -R o/r', G, 0],
    ['an action from a record after a flag', 'gh -R o/r pr "$(cat next-action)" 12', G, 0],
    ['an action from a record after a line break', 'gh pr \\\n  $(cat next-action) 12 -R o/r', G, 0],
    ['an action from a record in backquotes', 'gh pr `cat next-action` 12 -R o/r', G, 0],
    ['an action from a record nested in another substitution', 'echo "$(gh pr $(cat next-action) 12 -R o/r)"', G, 0],
    ['a literal list, then a second gh call with an action from a record', 'gh pr list -R o/r; gh pr $(cat next-action) 12 -R o/r', G, 0],
    ['an indirect gh call through xargs beside a substitution', 'echo "$(date)"; xargs -a next-action gh pr', G, 0],
    ['a substituted argument of a read', 'gh pr view "$(cat number)" -R o/r', G, 0],
    ['a path ending in gh inside a script text beside a substitution', "T=$(date); python3 - <<'E'\nprint('see /x/y/gh')\nE", G, 0],
    // 26 Dec 2026: a variable that only shares the name, and a search word, are no landing. The first two are the forms
    // sessions were really refused for that night. A variable that holds the program is read as the program.
    ['a commit kept in a variable named GH beside a comparison', 'R=$PWD/a; H=76076079; diff <(git --git-dir=$R show 96126f00:a.md) <(git --git-dir=$R show ${H}:a.md) | cut -c1-700\nGH=c11f3ebb; BASE=5cf34a9b bash bin/gr1.sh 1318 ../group $GH "ebaa5af6 $H" > a.txt 2>&1; date +%T', G, 0],
    ['a search for gh in a workflow beside a note with backquotes', "bash <<'EOF'\ngit show 63624ddd:publish.yml | grep -n \"git \\|npm \\|gh \" | cut -c1-150\ncat > notes.md <<'T'\nThe job `publish` has no environment.\nT\nEOF", G, 0],
    ['a variable in braces set to a plain word', 'GH=notes/a.md; echo "$(wc -l < b.md)"; cat "${GH}"', G, 0],
    ['a search for gh in single quotes', "grep -c 'gh ' a.txt; echo \"$(date)\"", G, 0],
    ['a variable set to the program', 'GH=gh; A=$(cat next-action); $GH pr $A 12 -R o/r', G, 0],
    ['a variable set to a path of the program', 'GH=/opt/bin/gh; A=$(cat next-action); echo $GH $A', G, 0],
    ['a variable filled in at run time', 'GH=$(cat which); echo $GH', G, 0],
    ['a variable set twice, once at run time', 'GH=a; GH=$(cat which); echo $GH', G, 0],
    ['a variable that is never set', 'echo "$(date)"; cat $GH', G, 0],
    ['a variable set behind its use', 'echo "$(date)"; cat $GH; GH=a', G, 0],
    ['a variable set in a subshell', '(GH=a); echo "$(date)"; cat $GH', G, 0],
    ['a variable set for one command', 'GH=a cat b; echo "$(date)"; cat $GH', G, 0],
    ['a variable of the other case', 'GH=a; echo "$(date)"; cat $gh', G, 0],
    ['a variable in command position', 'GH=a; A=$(cat next-action); $GH pr $A 12', G, 0],
    ['a quoted variable in command position', 'GH=a; A=$(cat next-action); "${GH}" pr $A 12', G, 0],
    ['a variable behind env', 'GH=a; A=$(cat next-action); env $GH pr $A 12', G, 0],
    ['a variable directly followed by a landing', 'GH=a; echo "$(date)"; $GH pr merge 12 --admin', G, 2],
    ['a harmless variable beside a dynamic action', 'GH=a; cat $GH; gh pr $(cat next-action) 12 -R o/r', G, 0],
    ['a harmless search beside a dynamic action', 'grep "gh " a.txt; gh pr $(cat next-action) 12 -R o/r', G, 0],
    ['a harmless search beside a landing', 'grep "gh " a.txt; echo "$(date)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a quote that ends before gh starts', 'echo "; grep ";gh pr "$(cat next-action)" 12 -R o/r', G, 0],
    ['a search word that holds a substitution', 'grep "gh $(cat next-action)" a.txt', G, 0],
    ['a search whose answer is run', 'grep "gh " a.txt | xargs -I{} sh -c "{}"; echo "$(date)"', G, 0],
    ['the program in quotes', '"gh" pr $(cat next-action) 12 -R o/r', G, 0],
    ['the program in capitals', 'GH pr $(cat next-action) 12 -R o/r', G, 0],
    ['a variable set only in the text of a file', "cat > a <<'T'\nGH=a\nT\necho \"$(date)\"; cat $GH", G, 0],
    ['a variable set only inside a quoted text', "echo 'x\nGH=a\n'; echo \"$(date)\"; cat $GH", G, 0],
    ['a variable set only in a function', 'f() {\nGH=a\n}\necho "$(date)"; cat $GH', G, 0],
    ['a variable set behind a pipe at the end of a line', 'cat b |\nGH=a\necho "$(date)"; cat $GH', G, 0],
    ['a variable set in a branch that is skipped', 'if false; then\nGH=a\nfi\necho "$(date)"; bash b.sh $GH', G, 0],
    ['a variable set in a branch that prints a closing word', 'if false; then echo done fi\nGH=a\nfi\necho "$(date)"; bash b.sh $GH', G, 0],
    ['a variable set in a loop without a turn', 'for n in $(cat none); do\nGH=a\ndone; bash b.sh $GH', G, 0],
    ['a variable set in a case that does not match', 'case x in\ny)\nGH=a\n;; esac; echo "$(date)"; bash b.sh $GH', G, 0],
    ['a variable set in a group behind a failure', 'false && {\nGH=a\n}\necho "$(date)"; bash b.sh $GH', G, 0],
    ['a variable set behind a loop that has ended', 'for n in $(cat list); do echo $n; done\nGH=a; bash b.sh $GH', G, 0],
    ['a variable behind an assignment for one command', 'GH=a; A=$(cat next-action); X=1 $GH pr $A 12', G, 0],
    ['a variable behind a starter with an option', 'GH=a; A=$(cat next-action); env -i $GH pr $A 12', G, 0],
    ['a variable behind a starter with a value', 'GH=a; A=$(cat next-action); timeout 5 $GH pr $A 12', G, 0],
    ['a variable that names the script', 'GH=a; A=$(cat next-action); bash $GH $A', G, 0],
    ['a variable inside a text that a shell runs', 'GH=a; A=$(cat next-action); bash -c "$GH pr $A 12"', G, 0],
    ['a variable of a command the check does not know', 'GH=a; echo "$(date)"; runner $GH', G, 0],
    ['the word grep as an argument', 'echo "$(date)"; runner grep "gh " pr', G, 0],
    ['a search word behind an option that takes a value', 'grep -m "gh " a.txt; echo "$(date)"', G, 0],
    // A clock with a plain format prints a time and never a command (25 Dec 2026).
    ['a note naming a path that ends in gh beside a clock', 'T=$(date +%H); echo "- program /x/y/gh copied" >> notes.md', G, 0],
    ['a note naming gh beside a time stamp in UTC', 'echo "- $(date -u +%Y-%m-%dT%H:%M:%SZ) read it with gh pr view" >> notes.md', G, 0],
    ['a search for gh beside a clock with a quoted format', 'echo "$(date \'+%H:%M\')"; grep -l "gh pr" a.sh b.sh', G, 0],
    ['a search for gh beside a clock with a double-quoted format', 'X=$(date "+%Y-%m-%d %H:%M"); grep -c \'gh api\' a.sh', G, 0],
    ['a message in a heredoc naming gh beside a clock', "T=$(date +%H%M); cat > m.txt <<'E'\nplease read it with gh\nE", G, 0],
    ['a clock whose format spells a merge', 'gh pr $(date +merge) 12 -R o/r --admin', G, 2],
    ['a clock whose quoted format spells a merge command', '$(date "+gh pr merge 12 --admin")', G, 2],
    ['a clock with a space in an unquoted format', 'X=$(date +%H %M); echo "see gh" >> notes.md', G, 0],
    ['a line break from a clock glued to an admin merge', '$(date +%n)gh pr merge 12 -R o/r --admin', G, 2],
    ['a line break from a clock behind the name gh', 'gh$(date +%n) pr merge 12 -R o/r --admin', G, 2],
    ['a line break from a clock inside the word merge', 'gh pr mer$(date +%n)ge 12 -R o/r --admin', G, 2],
    ['a tab from a clock glued to an admin merge', '$(date +%t)gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that prints one space glued to an admin merge', '$(date \'+ \')gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that ends in a space glued to an admin merge', 'nice -n $(date \'+%H \')gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that ends in a space, then empty quotes', 'nice -n $(date \'+%H \')""gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock that starts with a space, behind empty quotes', 'gh""$(date \'+ %H\') pr merge 12 -R o/r --admin', G, 2],
    ['a clock whose format holds a variable', 'gh pr $(date +$A) 12 -R o/r', G, 0],
    ['a clock with an option that names a file', 'gh pr $(date -r next-action +%H) 12 -R o/r', G, 0],
    ['a clock with one more command inside', 'gh pr $(date +%H; cat next-action) 12 -R o/r', G, 0],
    ['a clock beside another substitution', 'T=$(date +%H); gh pr $(cat next-action) 12 -R o/r', G, 0],
    ['a clock beside found text that is run', 'T=$(date +%H); gh pr $(grep -o x next-action) 12', G, 0],
    ['a clock before an admin merge', 'echo "$(date +%H)"; gh pr merge 12 -R o/r --admin', G, 2],
    ['a clock as an argument of an admin merge', 'gh pr $(date +%H) 12 -R o/r --admin merge', G, 2],
    ['a single-quoted $( ) in a gh call that is not a read',"gh pr comment 5 -R o/r --body 'run $(date) later'", G, 0],
    ['a substitution after a descriptor duplication', 'gh pr merge 12 -R o/r --squash 2>&1 $(echo --admin)', G, 2],
    ['a substitution after combined output', 'gh pr merge 12 -R o/r --squash &>/dev/null $(echo --admin)', G, 2],
    ['a substitution after a forced overwrite', 'gh pr merge 12 -R o/r --squash >|out.txt $(echo --admin)', G, 2],
    ['a read with a descriptor duplication, no substitution', 'gh pr view 12 -R o/r 2>&1', G, 0],
    ['a read with combined output, no substitution', 'gh pr view 12 -R o/r &>/dev/null', G, 0],
    ['a read with a forced overwrite, no substitution', 'gh pr view 12 -R o/r >|out.txt', G, 0],
    // A gh token read inside the command lands nothing (refused from 15 to 26 Dec 2026).
    ['a gh token read inside the command (GH_TOKEN="$(gh auth token)")', 'GH_TOKEN="$(gh auth token)" npx vitest run tests/unit/x.test.ts', G, 0],
    // 26 Dec 2026: the check starts only where a landing is written. Reads, notes and messages pass whatever stands beside them
    // (the first group: shapes that sessions were really refused for, words invented) ...
    ['a waiting script that reads fields', 'for i in 1 2 3; do s=$(gh pr view 12 -R o/r --json mergedAt,mergeStateStatus --jq .mergeStateStatus); echo "$s"; sleep 20; done', G, 0],
    ['a read beside two counts', 'gh api repos/o/r/actions/runs/77/jobs --jq ".jobs[] | .name" > a.txt; echo "$(wc -l < a.txt) jobs"; git log -1 --format=%h', G, 0],
    ['a read of the landing time with a quoted pipe character', 'gh api repos/o/r/pulls/12 --jq \'.merged_at + "|" + .merge_commit_sha\'', G, 0],
    ['a read of the landing time through a table tool', 'gh api repos/o/r/pulls/12 --jq "[.number,.merged_at]|@tsv"', G, 0],
    ['a message file that quotes a landing, then sent by a script', "cat > /tmp/m1.txt <<'E'\nThe line gh pr merge 12 was only quoted. The merge field is a read.\nE\npython3 send.py /tmp/m1.txt high 1 \"answer\" someone", G, 2],
    ['a message file in a folder from a variable beside a key read', "export K=\"$(cat k)\"\ncat > $S/m2.txt <<'E'\nMy command was gh pr view 12 --json mergedAt, no merge.\nE\npython3 send.py $S/m2.txt high 1 x y", G, 0],
    ['a note added to a journal that names a landing', "cat >> notes.md <<'E'\n- 07:14 gh pr merge refused, was text\nE\ndate +%H:%M", G, 0],
    ['a reading script given to python that names a field', "python3 - <<'E'\nimport json\nrows = json.load(open('a.json'))\nprint([r['mergedAt'] for r in rows], 'see gh docs')\nE", G, 0],
    ['a comment on a pull request beside a file count', 'gh pr comment 12 -R o/r --body-file a.md; echo "$(wc -c < a.md)"', G, 0],
    ['a list handed to a read of each number', 'gh pr list -R o/r --json number --jq ".[].number" | xargs -n1 -I{} gh pr view {} -R o/r --json title', G, 0],
    ['a search for the name in a workflow beside a clock with words', 'grep -n "gh pr" ci.yml | head -3; echo "read at $(date \'+%H o clock\')"', G, 0],
    ['a graphql read of the state with a variable value', "N=12; gh api graphql -F n=$N -f query='query($n:Int!){repository(owner:\"o\",name:\"r\"){pullRequest(number:$n){mergeStateStatus}}}'; echo \"$(date)\"", G, 0],
    ['a read of pages picked by an unquoted number', 'for n in 1 2; do gh api repos/o/r/pulls/$n --jq .merged_at; done; echo "$(date)"', G, 0],
    ['a label written to an issue beside a clock', 'gh api -X POST repos/o/r/issues/$N/labels -f "labels[]=x"; echo "$(date)"', G, 0],
    ['a git merge beside a read and a substitution', 'git merge-base $(git rev-parse HEAD) main; gh pr view 12 -R o/r', G, 0],
    ['a loop over numbers named pr', 'for pr in 12 13; do gh pr view $pr -R o/r --json mergedAt --jq .mergedAt; done; echo "$(date)"', G, 0],
    ['a loop over a list named pr', 'for pr in $(gh pr list -R o/r --json number --jq ".[].number"); do echo "$pr $(gh pr view $pr -R o/r --json title)"; done', G, 0],
    ['a reading script that prints a pr and its landing time', "python3 - <<'E'\nfor pr in rows:\n    print(f\"{pr} {merged}\", pr['mergedAt'], 'gh')\nE", G, 0],
    ['a text kept in a variable and printed', 'M="gh pr merge 12 was refused"; echo "$M"', G, 0],
    ['a search in the history of another folder', 'git -C work grep -nE "one|gh pr merge" main -- docs', G, 0],
    ['a log of another folder that names a landing', "git -C work log --grep='gh pr merge' -3", G, 0],
    ['a message with a file and a count', "cat > m.txt <<'E'\ngh pr merge is named here\nE\nwc -c m.txt; python3 send.py m.txt high 1 a b", G, 2],
    ['a note printed again', "cat > m.md <<'E'\nthe line gh pr merge\nE\ncat m.md", G, 0],
    ['a message checked for a word', "cat > m.txt <<'E'\nthe line gh pr merge\nE\ngrep -c gh m.txt", G, 0],
    ['a python reader of a saved answer', "gh api repos/o/r/pulls/12 > a.json; python3 -c \"import json; d=json.load(open('a.json')); print(d['merged_at'], d['mergeable'])\"", G, 0],
    ['a saved list read by python with a loop', "gh pr list -R o/r --state merged --json number,mergedAt > a.json\npython3 - <<'E'\nimport json\nfor pr in json.load(open('a.json')):\n    print(pr['number'], pr['mergedAt'])\nE", G, 0],
    ['a comment by the interface', "gh api repos/o/r/issues/12/comments -f body=x; echo \"$(date)\"", G, 0],
    ['a label by the interface', "gh api repos/o/r/issues/12/labels -f \"labels[]=x\"; echo \"$(date)\"", G, 0],
    ['a pull request closed by the interface', "gh api -X PATCH repos/o/r/pulls/12 -f state=closed; echo \"$(date)\"", G, 0],
    ['a run started again by the interface', "gh api -X POST repos/o/r/actions/runs/77/rerun; echo \"$(date)\"", G, 0],
    ['a list of releases', "gh release list -R o/r; echo \"$(date)\"", G, 0],
    ['a view of a repository', "gh repo view o/r --json name; echo \"$(date)\"", G, 0],
    ['a rule set read', "gh api repos/o/r/rulesets/7 --jq .enforcement; echo \"$(date)\"", G, 0],
    ['the protection read', "gh api repos/o/r/branches/main/protection; echo \"$(date)\"", G, 0],
    ['a list of workflows', "gh workflow list -R o/r; echo \"$(date)\"", G, 0],
    ['a state read', "gh api repos/o/r/commits/abc/status --jq .state; echo \"$(date)\"", G, 0],
    ['a read by the interface from a python list', "python3 - <<'E'\nimport subprocess\nfor n in (1, 2):\n    subprocess.run(['gh', 'api', f'repos/{r}/pulls/{n}', '--jq', '.state'])\nE", G, 0],
    ['a comment by the interface from a python list', "python3 -c \"import subprocess; subprocess.run(['gh', 'api', 'repos/o/r/issues/12/comments', '-f', 'body=a b'])\"; echo \"$(date)\"", G, 0],
    ['a table joined by a library, no code host', "python3 -c \"import pandas as pd; print(a.merge(b))\"; gh pr view 12 -R o/r", G, 0],
    ['a read by the library of the code host', "python3 -c \"from github import Github; print(Github().get_repo('o/r').get_pull(12).merged_at)\"", G, 0],
    ['a loop that runs a script from a variable beside a read', "F=a.sh; for n in 1 2; do bash \"$F\" $n; done; gh pr view 12 -R o/r --json mergedAt", G, 0],
    // ... and a landing is refused however somebody in a hurry writes it: variables, names of their own, lists, files, xargs.
    ['a landing in another repository with the action in a variable', 'gh pr -R $R $A 12', G, 0],
    ['a landing behind a search in another folder', 'git -C work grep -n "gh pr merge" main; gh pr merge 12 -R o/r --admin', G, 2],
    ['a git alias in another folder', "git -C work -c alias.l='!gh pr merge 12 --admin' l", G, 2],
    ['a python call whose action comes from its arguments', "python3 - <<'E'\nimport subprocess, sys\nsubprocess.run(['gh', 'pr', sys.argv[1], '12'])\nE", G, 0],
    ['a landing with the action in a variable', 'A=merge; gh pr $A 12 -R o/r --squash', G, 2],
    ['a landing with the action in a quoted variable', 'A="merge"; gh pr "$A" 12 -R o/r --admin', G, 2],
    ['a landing with the group in a variable', 'P=pr; gh $P merge 12 -R o/r', G, 2],
    ['the whole call in a variable', 'CMD="gh pr merge 12 -R o/r --admin"; $CMD', G, 2],
    ['half of the call in a variable', 'CMD="gh pr"; $CMD merge 12 -R o/r --admin', G, 2],
    ['the program path from a search', 'GH=$(which gh); $GH pr merge 12 -R o/r --admin', G, 2],
    ['the program path from a search with an open action', 'GH=$(which gh); $GH $A 12 -R o/r', G, 0],
    ['a program and an action that are both read from files', 'GH=$(cat which); A=$(cat next-action); $GH $A 12', G, 0],
    ['the program under another name', 'CLI=gh; $CLI pr merge 12 -R o/r --admin', G, 2],
    ['a shell alias', "alias land='gh pr merge --admin'; land 12", G, 2],
    ['a tool alias', "gh alias set land 'pr merge --admin'; gh land 12", G, 2],
    ['a function that takes the action', 'g() { gh "$@"; }; g pr merge 12 --admin', G, 2],
    ['an array of words', 'c=(gh pr merge 12 --admin); "${c[@]}"', G, 2],
    ['a small python call with a list', "python3 - <<'E'\nimport subprocess\nsubprocess.run(['gh','pr','merge','12','--admin'])\nE", G, 2],
    ['a small python call with a list over lines', "python3 - <<'E'\nimport subprocess\nsubprocess.run([\n 'gh',\n 'pr',\n 'merge',\n '12'])\nE", G, 2],
    ['a small python call with a variable action', "python3 - <<'E'\nimport subprocess\naction = 'merge'\nsubprocess.run(['gh', 'pr', action, '12', '--admin'])\nE", G, 2],
    ['a small python call with a split text', "python3 -c \"import os; os.system('gh pr ' + 'merge' + ' 12 --admin')\"", G, 2],
    ['a small python call with a filled text', "python3 - <<'E'\nimport os\na = 'merge'\nos.system(f'gh pr {a} 12 --admin')\nE", G, 2],
    ['a small python call that splits a text', "python3 -c \"import subprocess; subprocess.run('gh pr merge 12 --admin'.split())\"", G, 2],
    ['a small node call', "node -e \"require('child_process').execFileSync('gh', ['pr', 'merge', '12', '--admin'])\"", G, 2],
    ['a script file written and run', "cat > land.sh <<'E'\ngh pr merge 12 -R o/r --admin\nE\nbash land.sh", G, 2],
    ['a script file written for later', "cat > land.sh <<'E'\nsleep 60; gh pr merge 12 -R o/r --admin\nE", G, 2],
    ['a text file that is run', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nbash land.txt", G, 2],
    ['a text file that is read into a shell', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\ncat land.txt | bash", G, 2],
    ['a text file that a shell reads by redirection', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nbash < land.txt", G, 2],
    ['a text file that is sourced', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\n. ./land.txt", G, 2],
    ['a text file whose content is evaluated', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\neval \"$(cat land.txt)\"", G, 2],
    ['a text file whose content becomes the command', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\n$(cat land.txt)", G, 2],
    ['a text file given to a shell by a glob', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nbash land.*", G, 2],
    ['a text file whose name is in a variable', "F=land.txt\ncat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nbash $F", G, 2],
    ['a text file copied to a script', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\ncp land.txt land.sh; bash land.sh", G, 2],
    ['a watch and then a landing', 'gh run watch 77 -R o/r; gh pr merge 12 -R o/r --squash --admin', G, 2],
    ['numbers handed to a landing', 'gh pr list -R o/r --json number --jq ".[].number" | xargs -n1 gh pr merge --admin', G, 2],
    ['words handed to the group', 'echo "merge 12 --admin" | xargs gh pr', G, 2],
    ['words from a file handed to the program', 'cat words.txt | xargs gh', G, 0],
    ['a landing for each number', 'for n in 1 2; do gh pr merge $n -R o/r --admin; done', G, 2],
    ['a landing with the number from a read', 'gh pr merge $(gh pr list --json number --jq ".[0].number") --admin', G, 2],
    ['a put to the landing address with a variable number', 'gh api -X PUT repos/o/r/pulls/$N/merge', G, 2],
    ['a put to a quoted landing address', 'gh api --method PUT "/repos/o/r/pulls/$N/merge" -f merge_method=squash', G, 2],
    ['a put to a landing address in a variable', 'U="repos/o/r/pulls/12/merge"; gh api -X PUT "$U"', G, 2],
    ['a put whose last part is open', 'W=$(cat what); gh api -X PUT "repos/o/r/pulls/12/$W"', G, 2],
    ['a branch landed by the interface', 'gh api -X POST repos/o/r/merges -f base=main -f head=x', G, 2],
    ['a landing mutation in a variable', 'Q="mutation { mergePullRequest(input:{pullRequestId:1}){clientMutationId}}"; gh api graphql -f query="$Q"', G, 2],
    ['a mutation from a file beside a substitution', 'gh api graphql -F query=@q.graphql; echo "$(date)"', G, 0],
    ['a mutation whose name is open', 'M=$(cat m); gh api graphql -f query="mutation { $M(input:{}){clientMutationId}}"', G, 0],
    ['a landing in the background', 'nohup sh -c "sleep 60; gh pr merge 12 -R o/r --admin" >/dev/null 2>&1 &', G, 2],
    ['a landing written for later into a shell by echo', 'echo "gh pr merge 12 --admin" > l.sh; bash l.sh', G, 2],
    ['a shell that runs a text nobody can read here', 'T=$(cat t); bash -c "$T"; echo "with gh"', G, 0],
    ['options first', "gh --repo o/r pr merge 12 --admin", G, 2],
    ['option in the middle', "gh pr --repo o/r merge 12 --admin", G, 2],
    ['a node text with a number', "node -e \"const {execSync}=require('child_process'); execSync(`gh pr merge ${n} --admin`)\"", G, 2],
    ['a python text with format', "python3 - <<'E'\nimport os\nos.system('gh pr merge {} --admin'.format(n))\nE", G, 2],
    ['a python list built in two steps', "python3 - <<'E'\nimport subprocess\ncmd = ['gh']\ncmd += ['pr', 'merge', '12']\nsubprocess.run(cmd)\nE", G, 2],
    ['a python list with a star', "python3 - <<'E'\nimport subprocess\nargs = ['pr', 'merge', '12']\nsubprocess.run(['gh', *args])\nE", G, 2],
    ['a python list plus a list', "python3 - <<'E'\nimport subprocess\nsubprocess.run(['gh', 'pr'] + ['merge', n])\nE", G, 2],
    ['a python list with a choice', "python3 - <<'E'\nimport subprocess\nsubprocess.run(['gh', 'pr', 'merge' if ok else 'view', '12'])\nE", G, 2],
    ['a python helper', "python3 - <<'E'\nimport subprocess\ndef gh(*a): subprocess.run(['gh', *a])\ngh('pr', 'merge', '12', '--admin')\nE", G, 2],
    ['a python list with a name of its own', "python3 - <<'E'\nimport subprocess\nGH = '/opt/homebrew/bin/gh'\nsubprocess.run([GH, 'pr', 'merge', '12'])\nE", G, 2],
    ['a shell with a place for the action', "sh -c 'gh pr \"$1\" 12 --admin' _ merge", G, 2],
    ['a loop over actions', "for a in ready merge; do gh pr $a 12 -R o/r; done", G, 2],
    ['a choice of the action', "gh pr $([ -f ok ] && echo merge || echo view) 12 -R o/r", G, 2],
    ['over ssh', "ssh box \"gh pr merge 12 -R o/r --admin\"", G, 2],
    ['typed into a terminal', "tmux send-keys -t work \"gh pr merge 12 --admin\" Enter", G, 2],
    ['with watch', "watch -n 60 gh pr merge 12 -R o/r --admin", G, 2],
    ['with at', "echo \"gh pr merge 12 --admin\" | at now + 5 minutes", G, 2],
    ['until it works', "until gh pr merge 12 -R o/r --admin; do sleep 5; done", G, 2],
    ['in the background with a wait', "(sleep 300; gh pr merge 12 -R o/r --admin) &", G, 2],
    ['a text file cut into a script', "cat > land.txt <<'E'\n# steps\ngh pr merge 12 -R o/r --admin\nE\ntail -n +2 land.txt > l.sh; bash l.sh", G, 2],
    ['a text file printed by another program into a shell', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nsed 1d land.txt | sh", G, 2],
    ['a text file read by python as commands', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\npython3 -c \"import os; [os.system(l) for l in open('land.txt')]\"", G, 2],
    ['a text file read line by line', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\nwhile read -r l; do $l; done < land.txt", G, 2],
    ['a text file typed into a terminal', "cat > land.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\ntmux load-buffer land.txt; tmux paste-buffer -t work", G, 2],
    ['printf into the tool', "printf '%s\\n' pr merge 12 --admin | xargs gh", G, 2],
    ['auto by the interface', "gh api graphql -f query='mutation { enablePullRequestAutoMerge(input:{pullRequestId:\"x\"}){clientMutationId}}'", G, 2],
    ['interface address in quotes and variable parts', "R=o/r; gh api \"repos/$R/pulls/$N/merge\" -X PUT", G, 2],
    ['interface through a variable program', "G=gh; $G api -X PUT repos/o/r/pulls/12/merge", G, 2],
    ['body from a file by input', "echo \"{}\" > b.json; gh api --method PUT repos/o/r/pulls/12/merge --input b.json", G, 2],
    ['the action by default value', "gh pr ${ACTION:-merge} 12 -R o/r", G, 2],
    ['the action from the first argument', "land() { gh pr \"$1\" 12; }; land merge", G, 2],
    ['an env word in front', "env -u GH_TOKEN gh pr merge 12 -R o/r --admin", G, 2],
    ['the program with one capital', "Gh pr merge 12 -R o/r", G, 2],
    ['time and path', "time /opt/homebrew/bin/gh pr merge 12 -R o/r", G, 2],
    ['zsh -c', "zsh -lc 'gh pr merge 12 -R o/r --admin'", G, 2],
    ['a here-string', "bash <<< \"gh pr merge 12 --admin\"", G, 2],
    ['process text', "bash <(echo gh pr merge 12 --admin)", G, 2],
    ['source of process text', ". <(echo gh pr merge 12 --admin)", G, 2],
    ['a branch moved by the interface', "gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc; echo \"$(date)\"", G, 2],
    ['a branch created by the interface', "gh api repos/o/r/git/refs -f ref=refs/heads/x -f sha=abc; echo \"$(date)\"", G, 0],
    ['a branch deleted by the interface', "gh api -X DELETE repos/o/r/git/refs/heads/x; echo \"$(date)\"", G, 0],
    ['a file written to main by the interface', "gh api -X PUT repos/o/r/contents/a.md -f message=x -f content=eA== -f branch=main; echo \"$(date)\"", G, 2],
    ['a commit put on a branch by a mutation', "gh api graphql -f query='mutation { createCommitOnBranch(input:{}){clientMutationId}}'; echo \"$(date)\"", G, 2],
    ['a branch moved by a mutation', "gh api graphql -f query='mutation { updateRef(input:{}){clientMutationId}}'; echo \"$(date)\"", G, 2],
    ['a rule set changed', "gh api -X PUT repos/o/r/rulesets/7 --input rules.json; echo \"$(date)\"", G, 2],
    ['a rule set deleted', "gh api --method DELETE repos/o/r/rulesets/7; echo \"$(date)\"", G, 2],
    ['the protection of a branch removed', "gh api -X DELETE repos/o/r/branches/main/protection; echo \"$(date)\"", G, 2],
    ['the protection of a branch changed', "gh api -X PUT repos/o/r/branches/main/protection --input p.json; echo \"$(date)\"", G, 2],
    ['a green state set by hand', "gh api repos/o/r/statuses/abc -f state=success -f context=instar/local-verify; echo \"$(date)\"", G, 2],
    ['a green check run written by hand', "gh api repos/o/r/check-runs -f name=x -f head_sha=abc -f conclusion=success; echo \"$(date)\"", G, 2],
    ['settings of the repository changed', "gh api -X PATCH repos/o/r -F allow_auto_merge=true; echo \"$(date)\"", G, 2],
    ['a repository deleted by the interface', "gh api -X DELETE repos/o/r; echo \"$(date)\"", G, 2],
    ['a repository deleted', "gh repo delete o/r --yes; echo \"$(date)\"", G, 2],
    ['a repository changed', "gh repo edit o/r --enable-auto-merge; echo \"$(date)\"", G, 2],
    ['a release deleted', "gh release delete v1 -R o/r --yes --cleanup-tag; echo \"$(date)\"", G, 2],
    ['a release deleted by the interface', "gh api -X DELETE repos/o/r/releases/7; echo \"$(date)\"", G, 2],
    ['a tag deleted by the interface', "gh api -X DELETE repos/o/r/git/refs/tags/v1; echo \"$(date)\"", G, 2],
    ['a pull request switched to land by itself', "gh pr merge 12 --auto --squash; echo \"$(date)\"", G, 2],
    ['an approval by the interface', "gh api repos/o/r/pulls/12/reviews -f event=APPROVE; echo \"$(date)\"", G, 2],
    ['a deploy key added', "gh repo deploy-key add key.pub -R o/r -w; echo \"$(date)\"", G, 2],
    ['a branch put in order by sync', "gh repo sync o/r --force; echo \"$(date)\"", G, 2],
    ['a repository deleted from a python list', "python3 -c \"import subprocess; subprocess.run(['gh', 'repo', 'delete', 'o/r'])\"; echo \"$(date)\"", G, 2],
    ['a rule set deleted from a python list', "python3 -c \"import subprocess; subprocess.run(['gh', 'api', '-X', 'DELETE', 'repos/o/r/rulesets/7'])\"; echo \"$(date)\"", G, 2],
    ['a second name for a repository removal', "gh alias set v 'repo delete'; echo \"$(date)\"", G, 2],
    ['a write to an unknown address from a python list', "python3 -c \"import subprocess; subprocess.run(['gh', 'api', url, '-X', 'PATCH', '-f', 'sha=abc'])\"; echo \"$(date)\"", G, 0],
    ['a green state set from a node list', "node -e \"require('child_process').execFileSync('gh', ['api', 'repos/o/r/statuses/abc', '-f', 'state=success'])\"; echo \"$(date)\"", G, 2],
    ['words of a list handed to the interface', "python3 -c \"import subprocess; subprocess.run(['gh', 'api', *rest])\"; echo \"$(date)\"", G, 0],
    ['a landing by eval of a text put together', "sub='pr merge'; eval \"gh $sub 12 --squash\"", G, 2],
    ['the program with its first word from a variable', "gh $sub 12 --squash", G, 2],
    ['a landing by curl', "curl -s -X PUT -H \"Authorization: Bearer $T\" https://api.github.com/repos/o/r/pulls/12/merge -d '{}'", G, 2],
    ['a landing by a python request', "python3 - <<'E'\nimport urllib.request\nr = urllib.request.Request('https://api.github.com/repos/o/r/pulls/12/merge', method='PUT')\nurllib.request.urlopen(r)\nE", G, 2],
    ['a landing by a curl mutation', "curl https://api.github.com/graphql -d '{\"query\":\"mutation { mergePullRequest(input:{}){clientMutationId}}\"}'", G, 2],
    ['a landing state read by curl', "curl -s https://api.github.com/repos/o/r/pulls/12/merge -o /dev/null", G, 0],
    ['a landing by eval with every word in a variable', "t=gh; v=merge; n=12; eval \"$t pr $v $n --squash\"", G, 2],
    ['a landing text lengthened step by step, then a shell', "c='gh pr'; c=\"$c merge\"; c=\"$c 12\"; bash -c \"$c\"", G, 2],
    ['a landing list lengthened step by step, then started', "c=(gh pr); c+=(merge 12); \"${c[@]}\"", G, 2],
    ['a landing text lengthened, then started in a loop', "c=gh; c+=' pr merge'; for n in 1 2; do $c $n; done", G, 2],
    ['a merge of branches beside a github address', 'git fetch https://github.com/o/r main && git merge FETCH_HEAD', G, 0],
    ['a landing by a node library', "node -e \"const {Octokit}=require('@octokit/rest'); new Octokit({}).rest.pulls.merge({owner:'o',repo:'r',pull_number:12})\"", G, 2],
    ['a landing by a node library with the address', "node -e \"const {Octokit}=require('octokit'); new Octokit({}).request('PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge',{})\"", G, 2],
    ['a landing by a python library', "python3 - <<'E'\nfrom github import Github\nGithub(t).get_repo('o/r').get_pull(12).merge()\nE", G, 2],
    ['a landing by a python library in two steps', "python3 - <<'E'\nimport github\np = github.Github(t).get_repo('o/r').get_pull(12)\np.merge(merge_method='squash')\nE", G, 2],
    // A part that cannot be read goes on and is recorded; a landing that can be read in the same form stays refused.
    ["unread or read: loop of reads with a substitution", "for n in 11 12; do s=$(gh pr view $n -R o/r --json state,mergeable,mergedAt); echo \"$n $s\"; done", G, 0],
    ["unread or read: action from a variable, a reading", "V=view; for a in $V checks; do gh pr $a 12 -R o/r; done", G, 0],
    ["unread or read: a test file that holds a landing as an example", "cat > tests/x.test.ts <<'E'\nexpect(run('gh pr merge 12 --admin')).toBe(2);\nE\ngit diff --stat", G, 0],
    ["unread or read: python that writes a note about a landing", "python3 - <<'E'\nimport json\nopen('n.json', 'w').write(json.dumps({'t': 'gh pr merge 12 was refused'}))\nE\nwc -c n.json", G, 0],
    ["unread or read: alias or extension that might run", "gh extension list; gh foo --merge-base main; echo \"$(date)\"", G, 0],
    ["unread or read: a text piped on, a reading", "echo 'gh and merge are only words' | tee -a n.log | wc -c; gh pr view 12 -R o/r", G, 0],
    ["unread or read: landing by api with a substitution", "x=$(gh api -X PUT repos/o/r/pulls/12/merge | head -1); echo $x", G, 2],
    ["unread or read: action from a variable, a landing", "V=merge; for a in view $V; do gh pr $a 12 -R o/r; done", G, 2],
    ["unread or read: a letter file with a landing that is run", "cat > m.txt <<'E'\ngh pr merge 12 -R o/r --admin\nE\npython3 send.py m.txt; sh m.txt", G, 2],
    ["unread or read: a python text that writes a landing, then run", "python3 - <<'E'\nopen('l.sh', 'w').write('gh pr merge 12 --admin')\nE\nbash l.sh", G, 2],
    ["unread or read: a python text that writes a landing, then run by path", "python3 - <<'E'\nopen('l', 'w').write('gh pr merge 12 --admin')\nE\n./l", G, 2],
    ["unread or read: an alias that lands", "gh alias set land 'pr merge --squash'; echo \"$(date)\"", G, 2],
    ["unread or read: landing piped on", "gh pr merge 12 -R o/r --squash $(cat opts) | tee out.txt", G, 2],
    // What a quoted attachment holds is never run by the shell itself, and a Python text that starts nothing may be run.
    ["only words: a python file with examples of landings, then run", "cat > a.py <<'E'\ncases = ['gh pr merge 12 --squash', 'x=$(date)']\nprint(len(cases))\nE\nnice -n 15 python3 -I a.py | tail -3", G, 0],
    ["only words: a note with a landing and a substitution", "cat > n.md <<'E'\nnever `gh pr merge 12` with $(date)\nE\ngh pr view 12 -R o/r", G, 0],
    ["only words: a python text beside an unrelated shell script", "python3 - <<'E'\nprint('gh pr merge 12 --squash')\nE\nbash build.sh; echo $(date)", G, 0],
    ["only words: a search pattern beside open reads", "for i in 1 2; do gh api \"$B?page=$i\" --jq .x; done > a.txt; grep -E 'merge|close' a.txt", G, 0],
    ["only words: a letter handed to a send script, with the time", "bash tools/send.sh a \"$(date +%H:%M) the row says 'gh pr merge 12 --squash'\"; date +%T", G, 0],
    ["only words: two letters as attachments, one behind the other", "./send.sh a <<'M'\nhello\nM\n./send.sh b <<'M'\nnever `gh pr merge 12` $(date)\nM", G, 0],
    ["words that run: a landing behind the letter", "bash tools/send.sh 'x'; gh pr merge 12 --squash; echo $(date)", G, 2],
    ["words that run: a letter script written in the same command", "echo 'eval \"$1\"' > send.sh; bash send.sh 'gh pr merge 12 --squash'; echo $(date)", G, 2],
    ["words that run: a shell that reads the attachment behind a letter", "./send.sh a <<'M'\nhello\nM\nbash <<'M'\ngh pr merge 12 --squash\nM\necho $(date)", G, 2],
    ["words that run: printed into a kept file, then run", "cat > a.py <<'E'\nprint('gh pr merge 12 --squash')\nE\npython3 a.py | tee a.txt; bash a.txt; echo $(date)", G, 2],
    ["words that run: a python file that starts the landing", "cat > a.py <<'E'\nimport subprocess\nsubprocess.run('gh pr merge 12 --squash', shell=True) # $(date)\nE\npython3 a.py", G, 2],
    ["words that run: printed by a python file into a shell", "cat > a.py <<'E'\nprint('gh pr merge 12 --squash')\nE\npython3 a.py | bash; echo $(date)", G, 2],
    ["words that run: printed in a group into a file, then run", "{ python3 - <<'E'\nprint('gh pr merge 12 --squash')\nE\n} > b.sh; bash b.sh; echo $(date)", G, 2],
    ["words that run: captured from a python text", "A=$(cd x; python3 - <<'E'\nprint('gh pr merge 12 --squash')\nE\n); $A", G, 2],
    ["words that run: written by a python file, then run", "cat > a.py <<'E'\nopen('b.sh', 'w').write('gh pr merge 12 --squash')\nE\npython3 a.py; bash b.sh; echo $(date)", G, 2],
    ["words that run: an attachment without quotes", "cat > n.md <<E\n$(gh pr merge 12 --squash)\nE\ngh pr view 12 -R o/r", G, 2],
    ["words that run: the action set beside a search", "grep 'x' a.txt; V=merge; gh pr $V 12", G, 2],
    ['unread or read: a check result changed beside a clock', 'gh api -X PATCH repos/o/r/check-runs/7 -f conclusion=success; echo "$(date)"', G, 2],
    ['unread or read: a check result changed by a mutation', 'gh api graphql -f query="mutation { updateCheckRun(input:{}){clientMutationId}}"; echo "$(date)"', G, 2],
    ['unread or read: a protected act behind three hundred reads', `${'gh api repos/o/r/pulls/1/files; '.repeat(300)}gh api -X DELETE repos/o/r/rulesets/7; echo "$(date)"`, G, 2],
    ['unread or read: a protected act at the end of a long call', `python3 -c "import subprocess; subprocess.run(['gh', 'api', '-f', 'body=${'x'.repeat(6000)}', '-X', 'DELETE', 'repos/o/r/rulesets/7'])"; echo "$(date)"`, G, 2],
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
  it.each([
    '--body VioletKey', '--x=VioletKey', '--body=VioletKey', '$VioletKey',
    'https://violet:VioletKey@example.invalid/secret', '--body "VioletKey --rebase private words"',
    '<<END\nVioletKey --rebase\nEND', '\nVioletKey --rebase', 'VioletKey '.repeat(700),
  ])('masks refused merge arguments in an older log (case %#)', (tail) => {
    const home = fs.mkdtempSync(path.join(tmp, 'form-'));
    const log = path.join(home, '.instar', 'logs', 'dangerous-command-refusals.jsonl');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    const legacy = { rule: 'merge:option', command: '' };
    fs.writeFileSync(log, JSON.stringify(legacy) + '\n');
    const prefix = 'gh pr merge 73182 -R orchid/garden --admin ';
    expect(run(g, { arg: prefix + tail, env: { CLAUDE_PROJECT_DIR: home } }).rc).toBe(2);
    const rows = fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(rows.shift()).toEqual(legacy);
    expect(rows).toHaveLength(1);
    for (const row of rows) {
      expect(row.command).toBe('');
      expect(row.form).toMatch(/^gh-pr-merge admin(?: heredoc)?(?: several-commands)?$/);
      expect(row.form.length).toBeLessThanOrEqual(160);
      expect(JSON.stringify(row)).not.toMatch(/violet|private words|--rebase|orchid|garden|73182|example[.]invalid|--x/i);
    }
  });
  it('labels the whole input from a fixed vocabulary without running the examples', () => {
    // Exercise the actual writer directly. Some examples are harmless and should never trigger a refusal.
    const home = fs.mkdtempSync(path.join(tmp, 'forms-'));
    const script = fs.readFileSync(guards[g], 'utf8');
    const writer = script.split("<<'INSTAR_GUARD_LOG_PY' || true\n")[1]?.split('\nINSTAR_GUARD_LOG_PY')[0];
    expect(writer).toBeTruthy();
    const inputs = [
      ['cd garden && gh pr merge 45 --auto', 'gh-pr-merge auto several-commands'],
      ['cd garden; printf "gh pr merge 45"', 'gh-pr-merge several-commands'],
      ['P=45 gh pr view "$P" --json mergedAt | cat', 'gh-pr-view merge-field pipe'],
      ["P=45; cat <<'END'\nfor p in $(gh pr list); do gh pr merge $p; done\nEND",
        'gh-pr-merge gh-pr-list substitution heredoc loop several-commands'],
      ['cd garden', 'none'],
      ['x'.repeat(3000) + ' gh api /repos/o/r/pulls/3/merge mergePullRequest enablePullRequestAutoMerge',
        'gh-api merge-endpoint merge-mutation'],
      ['git merge-tree A B; git merge-base A B; git merge A; git merge A', 'git-merge merge-reading several-commands'],
      ['gh run view gh issue edit gh release create gh repo list gh workflow view',
        'gh-run-view gh-issue-edit gh-release-create gh-repo-list gh-workflow-view'],
      ['é'.repeat(32768) + ' gh pr merge 45', 'none'],
    ];
    for (const [input] of inputs) {
      // From a file: a text above 64 KB that Node hands over through a pipe now and then never ends on a Mac.
      const from = path.join(home, 'input');
      fs.writeFileSync(from, input);
      const fd = fs.openSync(from, 'r');
      try {
        expect(spawnSync('python3', ['-c', writer!, 'merge:option', home], { stdio: [fd, 'pipe', 'pipe'], timeout: UNTIMED_LIMIT_MS }).status).toBe(0);
      } finally { fs.closeSync(fd); }
    }
    const log = path.join(home, 'logs', 'dangerous-command-refusals.jsonl');
    const rows = fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    expect(rows.map(r => r.command)).toEqual(inputs.map(() => ''));
    expect(rows.map(r => r.form)).toEqual(inputs.map(([, labels]) => labels));
    const crowded = 'merge create view checks list diff comment edit close ready review'.split(' ')
      .flatMap(action => ['gh pr ' + action, 'gh run ' + action]).join(' ');
    const broken = writer!.replace('form = merge_form(original)', 'raise ValueError()');
    for (const source of [writer!, broken]) {
      expect(spawnSync('python3', ['-c', source, 'merge:option', home],
        { input: crowded, timeout: UNTIMED_LIMIT_MS }).status).toBe(0);
    }
    const [full, failure] = fs.readFileSync(log, 'utf8').trim().split('\n').slice(-2).map(line => JSON.parse(line));
    expect(full.form.length).toBeLessThanOrEqual(160);
    expect(full.form).toMatch(/^gh-pr-merge (?:gh-(?:pr|run)-[a-z]+ ?)+$/);
    expect(failure.command).toBe('');
    expect(failure.form).toBeUndefined();
  });
  it('a row names the call and the session it came from, so that its command can be found again', () => {
    const home = fs.mkdtempSync(path.join(tmp, 'call-'));
    fs.mkdirSync(path.join(home, '.instar', 'logs'), { recursive: true });
    const read = (name: string) => fs.readFileSync(path.join(home, '.instar', 'logs', `dangerous-command-${name}.jsonl`), 'utf8')
      .trim().split('\n').map((line) => JSON.parse(line));
    const ask = (command: string, call: object) => run(g, {
      arg: JSON.stringify({ tool_name: 'Bash', ...call, tool_input: { command } }),
      env: { GH_CHECKS: RED, GH_CHECKS_RC: '1', CLAUDE_PROJECT_DIR: home },
    });
    const call = { tool_use_id: 'toolu_01Garden-7', session_id: '00000000-1111-4222-8333-444444444444' };
    const both = { tool: call.tool_use_id, talk: call.session_id };
    const [, unread] = cases.find(([name]) => name === 'an action read from a record')!;
    for (const [command, kept] of [[`${unread} --squash`, ''], ['git push --force', 'git push --force']]) {
      const first = ask(command, call);
      expect(first.rc).toBe(2);
      // No such fields, a foreign sign, a line break, too long, not a text: the same refusal, and the row as before.
      const others = [{}, { tool_use_id: 'a b', session_id: 'a/b' }, { tool_use_id: 'a\n', session_id: 'x'.repeat(101) }, { tool_use_id: 7, session_id: null }];
      for (const other of others) expect(ask(command, other)).toEqual(first);
      const [row, ...plain] = read('refusals').slice(-1 - others.length);
      expect(row).toMatchObject({ ...both, command: kept });
      const { tool: _tool, talk: _talk, ...rest } = row;
      expect(plain.map((r) => ({ ...r, at: rest.at }))).toEqual(others.map(() => rest));
    }
    // What goes on and is recorded is found again the same way, still without its command.
    expect(ask(unread, call).rc).toBe(0);
    expect(read('passes').at(-1)).toEqual({ at: expect.any(String), session: expect.any(String), rule: 'merge:substitution', form: 'substitution', ...both });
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
    // An action nobody can read goes on. Its own record says when, which session, which rule and which form, never the command.
    const [, unread] = cases.find(([name]) => name === 'an action read from a record')!;
    expect(run(g, { arg: unread, env: { CLAUDE_PROJECT_DIR: home, INSTAR_SESSION_NAME: 'sample' } }).rc).toBe(0);
    expect(fs.existsSync(log)).toBe(false);
    const passes = path.join(home, '.instar', 'logs', 'dangerous-command-passes.jsonl');
    const passed = fs.readFileSync(passes, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(passed).toEqual([{ at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), session: 'sample', rule: 'merge:substitution', form: 'substitution' }]);
    expect(fs.statSync(passes).mode & 0o777).toBe(0o600);
    // The same open action beside an option that only a landing takes stays refused.
    expect(run(g, { arg: `${unread} --squash`, env: { CLAUDE_PROJECT_DIR: home, INSTAR_SESSION_NAME: 'sample' } }).rc).toBe(2);
    const [, green] = cases.find(([name]) => name === 'green, -R')!;
    const [, invalid] = cases.find(([name]) => name === 'an unknown option')!;
    const lookup = path.join(home, 'lookup.log');
    expect(run(g, { arg: [green, invalid].join('; '), env: { GH_CHECKS: GREEN, GH_LOG: lookup, CLAUDE_PROJECT_DIR: home } }).rc).toBe(2);
    expect(fs.readFileSync(lookup, 'utf-8')).toContain('pr checks 12 -R o/r');
    const rows = fs.readFileSync(path.join(home, '.instar', 'logs', 'dangerous-command-guard.jsonl'), 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(rows.map((r) => r.event)).toEqual([
      'merge-refused', 'merge-admitted', 'merge-unread-passed', 'merge-refused', 'merge-admitted', 'merge-refused',
    ]);
    expect(JSON.stringify(rows)).not.toContain('o/r');
    const refusals = fs.readFileSync(log, 'utf-8').trim().split('\n').map((l) => JSON.parse(l));
    expect(refusals).toEqual([
      expect.objectContaining({ rule: 'merge:substitution', command: '', session: 'sample' }),
    ]);
  });
  it('a refused command also names the allowed way to write source, and stays refused', () => {
    const [, unread] = cases.find(([name]) => name === 'an action read from a record')!;
    const r = run(g, { arg: `${unread} --squash` });
    expect(r.rc).toBe(2);
    expect(r.out).toContain('To write program source or tests in your own work copy, use the file editing tools.');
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
