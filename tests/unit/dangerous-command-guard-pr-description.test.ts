// safe-git-allow: test file — fs.rmSync via SafeFsExecutor is per-test tmpdir cleanup only.
/**
 * CMT-2708 shell guard (docs/specs/pr-description-route.md section 5): the dangerous-command
 * guard refuses a command-line pull request description edit and names the GitHub
 * connector route. Every writer of the guard is exercised: new agents (init's
 * refreshHooksAndSettings), updated agents (PostUpdateMigrator.migrateHooks, always
 * overwritten) and the setup template. A stub gh on PATH answers the issues/<n> live check.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PR_DESCRIPTION_GUARD } from '../../src/core/prDescriptionGuard.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TEMPLATE = path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh');

let dir: string;
let binDir: string;
let stubLog: string;
let instarCheckout: string;
let otherCheckout: string;
const scripts: Record<string, string> = {};

// Stub gh: pulls/7 is a pull request, pulls/8 is a plain issue (404), anything else fails
// as if the network were down. Every call is logged so a test can prove the check ran.
/** The readiness copy the guard reads (section 6): ready, fresh, written by the current holder unless overridden. */
function writeReady(stateDir: string, overrides: Record<string, unknown> = {}) {
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'pr-description-guard-readiness.json'), JSON.stringify({
    ready: true, holder: 'm-holder', currentHolder: 'm-holder', reasons: [], at: new Date().toISOString(), ...overrides,
  }));
}

const STUB_GH = `#!/bin/bash
echo "$*" >> "$GH_STUB_LOG"
case "$2" in
  */pulls/7) echo 7 ;;
  */pulls/8) echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;;
  *) echo 'error connecting to api.github.com' >&2; exit 1 ;;
esac
`;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-pr-description-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'guard-pr-description', port: 4343, safety: { level: 1 }, github: { prDescriptionGuard: { enabled: true } } }));
  refreshHooksAndSettings(dir, stateDir);
  writeReady(stateDir);
  scripts.init = path.join(stateDir, 'hooks', 'instar', 'dangerous-command-guard.sh');

  // Updated agent: an old guard on disk is overwritten by migrateHooks.
  const updatedHome = path.join(dir, 'updated');
  const updatedState = path.join(updatedHome, '.instar');
  fs.mkdirSync(path.join(updatedState, 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(updatedState, 'config.json'), JSON.stringify({ projectName: 'guard-pr-description', port: 4343, safety: { level: 2 }, github: { prDescriptionGuard: { enabled: true } } }));
  fs.writeFileSync(path.join(updatedState, 'hooks', 'instar', 'dangerous-command-guard.sh'), '#!/bin/bash\nexit 0\n');
  writeReady(updatedState);
  const migrator = new PostUpdateMigrator({ stateDir: updatedState, projectDir: updatedHome, port: 4343, sessions: { claudePath: 'claude' } } as never);
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] } as unknown as MigrationResult;
  (migrator as unknown as { migrateHooks(r: MigrationResult): void }).migrateHooks(result);
  scripts.updated = path.join(updatedState, 'hooks', 'instar', 'dangerous-command-guard.sh');

  scripts.template = path.join(dir, 'template.sh');
  fs.copyFileSync(TEMPLATE, scripts.template);

  binDir = path.join(dir, 'bin');
  fs.mkdirSync(binDir);
  fs.writeFileSync(path.join(binDir, 'gh'), STUB_GH, { mode: 0o755 });
  stubLog = path.join(dir, 'gh-calls.log');

  // gh resolves a call with no explicit repository from the working directory's remotes.
  instarCheckout = path.join(dir, 'instar-checkout');
  otherCheckout = path.join(dir, 'other-checkout');
  for (const [checkout, remote] of [[instarCheckout, 'https://github.com/JKHeadley/instar.git'], [otherCheckout, 'git@github.com:someone/elsewhere.git']]) {
    fs.mkdirSync(checkout);
    spawnSync('git', ['init', '-q'], { cwd: checkout });
    spawnSync('git', ['remote', 'add', 'origin', remote], { cwd: checkout });
  }
});

afterAll(() => {
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pr-description guard fixture cleanup' });
});

function run(writer: string, command: string, cwd: string = instarCheckout) {
  const projectDir = writer === 'updated' ? path.join(dir, 'updated') : dir;
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${binDir}:${process.env.PATH}`, GH_STUB_LOG: stubLog, CLAUDE_PROJECT_DIR: projectDir, BASH_ENV: '', ENV: '' };
  delete env.GH_REPO;
  return spawnSync('bash', [scripts[writer], command], {
    cwd,
    encoding: 'utf8',
    timeout: 20_000,
    env,
  });
}

const REFUSE: string[] = [
  // gh pr edit with a body option, in any position
  'gh pr edit 12 --body "new description"',
  'gh pr edit 12 --body-file body.md',
  'gh pr edit --body-file body.md 12',
  'gh pr edit 12 -b "new"',
  'gh pr edit 12 -F body.md',
  'gh pr edit 12 --body=new',
  'gh pr edit 12 --add-label ready --body new',
  // gh api PATCH on pulls/<n>, any owner/repo, any payload (R6: opaque payloads too)
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f body=new',
  'gh api -XPATCH repos/JKHeadley/instar/pulls/12 -F body=@body.md',
  'gh api --method PATCH repos/JKHeadley/instar/pulls/12 --raw-field body=new',
  'gh api --method=PATCH repos/JKHeadley/instar/pulls/12 --input payload.json',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12',
  'gh api -X patch /repos/jkheadley/INSTAR/pulls/12 -f body=new',
  'gh api -X PATCH repos/{owner}/{repo}/pulls/12 --input payload.json',
  'gh pr edit 12 -R JKHeadley/instar --body new',
  'gh pr edit https://github.com/JKHeadley/instar/pull/12 --body new',
  'gh api -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --input p.json',
  // issues/<n> that the live check proves is a pull request
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=new',
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 --input payload.json',
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -F title=@title.txt',
  // issues/<n> where the live check cannot run
  'gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=new',
  // GraphQL with updatePullRequest in the visible text
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"X\", body: \"new\"}) { clientMutationId } }'",
  // curl PATCH to a pulls endpoint
  'curl -s -X PATCH -H "Authorization: token $GH_TOKEN" https://api.github.com/repos/JKHeadley/instar/pulls/12 -d @payload.json',
  'curl -XPATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --data-binary @p.json',
  'curl --request PATCH "https://api.github.com/repos/jkheadley/instar/pulls/3" -d \'{"body":"x"}\'',
  // the same edit reached through the shell, not written as data
  'cd . && gh pr edit 12 --body new',
  'echo "$(gh pr edit 12 --body new)"',
  'bash -c "gh pr edit 12 --body new"',
  "bash <<'EOF'\ngh pr edit 12 --body new\nEOF",
  'GH_TOKEN="$(gh auth token)" /opt/homebrew/bin/gh pr edit 12 --body new',
  'echo 12 | xargs -I {} gh pr edit {} --body new',
  'timeout 30 gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json',
  "cat <<EOF > out.txt\n$(gh pr edit 12 --body new)\nEOF",
  JSON.stringify({ tool_input: { command: 'gh pr edit 12 --body new' } }),
];

const ALLOW: string[] = [
  // reads
  'gh api repos/JKHeadley/instar/pulls/12',
  'gh api -X GET repos/JKHeadley/instar/pulls/12 --jq .body',
  'gh pr view 12 --json body',
  'gh pr checks 12',
  'gh pr list --state open',
  // comments, creation and reviews carry --body legitimately
  'gh pr comment 12 --body "Hold lifted after review."',
  'gh pr create --title "Fix" --body-file body.md',
  'gh pr review 12 --approve --body "Looks right"',
  // comment endpoints
  'gh api -X PATCH repos/JKHeadley/instar/pulls/comments/12 -f body=fixed',
  'gh api -X PATCH repos/JKHeadley/instar/issues/comments/12 -f body=fixed',
  // gh pr edit without a body option
  'gh pr edit 12 --add-label ready',
  'gh pr edit 12 --remove-label wip',
  'gh pr edit 12 --add-reviewer someone',
  'gh pr edit 12 -t "New title"',
  // an issue, proved by the live check
  'gh api -X PATCH repos/JKHeadley/instar/issues/8 -f body=new',
  // an issues PATCH on a pull request that sets only labels or state
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f state=closed',
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f labels[]=ready',
  // another repository has no governed route, so a raw edit there is left alone
  'gh pr edit 12 --repo someone/elsewhere --body new',
  'gh api -X PATCH repos/someone/elsewhere/pulls/3 -f body=new',
  'curl -X PATCH https://api.github.com/repos/someone/elsewhere/pulls/3 -d @p.json',
  // the same strings only as data
  'git commit -m "refuse gh pr edit 12 --body new"',
  'echo "gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json"',
  "printf '%s\\n' 'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12'",
  "cat <<'EOF' > notes.md\ngh pr edit 12 --body new\ngh api -X PATCH repos/JKHeadley/instar/pulls/12\nEOF",
  "echo 'updatePullRequest is refused by gh api graphql rules'",
  // a GraphQL read
  "gh api graphql -f query='query { repository(owner: \"JKHeadley\", name: \"instar\") { pullRequest(number: 12) { body } } }'",
  // a cd out of the Instar checkout leaves no governed repository to edit
  'cd /tmp && gh pr edit 12 --body new',
  // a POST that creates a pull request
  'gh api -X POST repos/JKHeadley/instar/pulls -f title=x -f head=b -f base=main -f body=y',
];

describe('PR description guard: rule counts', () => {
  it('has at least 20 refuse rows and 15 allow rows', () => {
    expect(REFUSE.length).toBeGreaterThanOrEqual(20);
    expect(ALLOW.length).toBeGreaterThanOrEqual(15);
  });
});

describe.each(['init', 'updated', 'template'])('%s guard: PR description edits', (writer) => {
  it.each(REFUSE)('refuses: %s', (command) => {
    const result = run(writer, command);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('CMT-2708');
    expect(result.stderr).toContain('github_update_pull_request');
  });

  it.each(ALLOW)('allows: %s', (command) => {
    const result = run(writer, command);
    expect(result.stderr).not.toContain('CMT-2708');
    expect(result.status, result.stderr).toBe(0);
  });
});

describe('PR description guard: issues/<n> live check', () => {
  it('asks GitHub about the same repository the call names', () => {
    fs.writeFileSync(stubLog, '');
    run('template', 'gh api -X PATCH repos/jkheadley/INSTAR/issues/8 -f body=x');
    expect(fs.readFileSync(stubLog, 'utf8')).toContain('repos/jkheadley/INSTAR/pulls/8');
  });

  it('refuses when gh itself is missing', () => {
    // A PATH holding only the tools the guard needs, so a real gh (CI runners ship one) is out of reach.
    const noGh = path.join(dir, 'no-gh-bin');
    fs.mkdirSync(noGh, { recursive: true });
    for (const tool of ['python3', 'grep', 'head', 'cat', 'tr', 'sed']) {
      const found = spawnSync('bash', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
      if (found && !fs.existsSync(path.join(noGh, tool))) fs.symlinkSync(found, path.join(noGh, tool));
    }
    expect(fs.existsSync(path.join(noGh, 'gh'))).toBe(false);
    const result = spawnSync('/bin/bash', [scripts.template, 'gh api -X PATCH repos/JKHeadley/instar/issues/8 -f body=x'], {
      cwd: instarCheckout, encoding: 'utf8', timeout: 20_000,
      env: { ...process.env, PATH: noGh, CLAUDE_PROJECT_DIR: dir, BASH_ENV: '', ENV: '' },
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('could not run');
  });

  it('never calls gh for a pulls PATCH or an allowed command', () => {
    fs.writeFileSync(stubLog, '');
    run('template', 'gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json');
    run('template', 'gh pr comment 12 --body hi');
    expect(fs.readFileSync(stubLog, 'utf8')).toBe('');
  });
});

describe('PR description guard: governed repositories only', () => {
  it('refuses gh pr edit --body in an Instar checkout and allows it in another', () => {
    expect(run('template', 'gh pr edit 12 --body new', instarCheckout).status).toBe(2);
    expect(run('template', 'gh pr edit 12 --body new', otherCheckout).status).toBe(0);
  });

  it('follows a cd into an Instar checkout', () => {
    expect(run('template', `cd ${instarCheckout} && gh pr edit 12 --body new`, otherCheckout).status).toBe(2);
  });

  it('resolves {owner}/{repo} from the checkout', () => {
    const command = 'gh api -X PATCH repos/{owner}/{repo}/pulls/12 --input payload.json';
    expect(run('template', command, instarCheckout).status).toBe(2);
    expect(run('template', command, otherCheckout).status).toBe(0);
  });

  it('refuses GraphQL updatePullRequest in an Instar checkout or when it names Instar, and allows it elsewhere', () => {
    const mutation = "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_x\", body: \"new\"}) { clientMutationId } }'";
    expect(run('template', mutation, instarCheckout).status).toBe(2);
    expect(run('template', mutation, otherCheckout).status).toBe(0);
    const named = "gh api graphql -F owner=JKHeadley -F name=instar -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_x\", body: \"new\"}) { clientMutationId } }'";
    expect(run('template', named, otherCheckout).status).toBe(2);
    const curl = 'curl -s https://api.github.com/graphql -d \'{"query":"mutation { updatePullRequest(input: {pullRequestId: \\"PR_x\\"}) { clientMutationId } }"}\'';
    expect(run('template', curl, instarCheckout).status).toBe(2);
    expect(run('template', curl, otherCheckout).status).toBe(0);
  });

  it('an offline live check refuses a body change but allows labels', () => {
    expect(run('template', 'gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=new').status).toBe(2);
    expect(run('template', 'gh api -X PATCH repos/JKHeadley/instar/issues/9 -f labels[]=ready').status).toBe(0);
  });

  it('keeps the fallback list in one constant', () => {
    expect(PR_DESCRIPTION_GUARD.match(/FALLBACK_REPOS = \('jkheadley\/instar',\)/g)).toHaveLength(1);
  });

  it('adds repositories from config and never drops Instar', () => {
    const project = path.join(dir, 'configured');
    fs.mkdirSync(path.join(project, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(project, '.instar', 'config.json'), JSON.stringify({
      safety: { level: 1 },
      github: { prDescriptionGuard: { enabled: true, repositories: ['Someone/Elsewhere'] } },
    }));
    writeReady(path.join(project, '.instar'));
    const runIn = (command: string, cwd: string) => {
      const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${binDir}:${process.env.PATH}`, GH_STUB_LOG: stubLog, CLAUDE_PROJECT_DIR: project, BASH_ENV: '', ENV: '' };
      delete env.GH_REPO;
      return spawnSync('bash', [scripts.template, command], { cwd, encoding: 'utf8', timeout: 20_000, env });
    };
    expect(runIn('gh pr edit 12 --body new', otherCheckout).status).toBe(2);
    expect(runIn('gh api -X PATCH repos/someone/elsewhere/pulls/3 -f body=x', otherCheckout).status).toBe(2);
    expect(runIn('gh pr edit 12 --body new', instarCheckout).status).toBe(2);
    expect(runIn('gh api -X PATCH repos/third/party/pulls/3 -f body=x', otherCheckout).status).toBe(0);
  });

  it('falls back to Instar when the repository list is missing', () => {
    // The main fixtures switch the guard on and list no repositories.
    expect(run('template', 'gh api -X PATCH repos/JKHeadley/instar/pulls/3 --input p.json', otherCheckout).status).toBe(2);
  });
});

describe('PR description guard: the on/off switch', () => {
  function withConfig(name: string, config: string, readiness: Record<string, unknown> = {}) {
    const project = path.join(dir, `switch-${name}`);
    fs.mkdirSync(path.join(project, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(project, '.instar', 'config.json'), config);
    writeReady(path.join(project, '.instar'), readiness);
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${binDir}:${process.env.PATH}`, CLAUDE_PROJECT_DIR: project, BASH_ENV: '', ENV: '' };
    delete env.GH_REPO;
    return (command: string) => spawnSync('bash', [scripts.template, command], { cwd: instarCheckout, encoding: 'utf8', timeout: 20_000, env });
  }
  const edits = ['gh pr edit 12 --body new', 'gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json'];

  it('is off when the switch is unset', () => {
    const runUnset = withConfig('unset', JSON.stringify({ safety: { level: 1 } }));
    for (const command of edits) expect(runUnset(command).status, command).toBe(0);
  });

  it('is off when the switch is false', () => {
    const runFalse = withConfig('false', JSON.stringify({ github: { prDescriptionGuard: { enabled: false } } }));
    for (const command of edits) expect(runFalse(command).status, command).toBe(0);
  });

  it('is off when the switch is truthy but not exactly true', () => {
    const runString = withConfig('string', JSON.stringify({ github: { prDescriptionGuard: { enabled: 'true' } } }));
    for (const command of edits) expect(runString(command).status, command).toBe(0);
  });

  it('is off when the config cannot be read', () => {
    const runBad = withConfig('unreadable', '{ not json');
    for (const command of edits) expect(runBad(command).status, command).toBe(0);
  });

  it('is on when the switch is exactly true', () => {
    const runOn = withConfig('true', JSON.stringify({ github: { prDescriptionGuard: { enabled: true } } }));
    for (const command of edits) expect(runOn(command).status, command).toBe(2);
  });

  it('never touches pull request creation', () => {
    const runOn = withConfig('create', JSON.stringify({ github: { prDescriptionGuard: { enabled: true } } }));
    expect(runOn('gh pr create --title "Fix" --body-file body.md').status).toBe(0);
    expect(runOn('gh api repos/JKHeadley/instar/pulls -f title=x -f head=b -f base=main').status).toBe(0);
  });

  const on = JSON.stringify({ github: { prDescriptionGuard: { enabled: true } } });
  it('allows while the route is not ready, so there is never a state with no route at all', () => {
    const notReady = withConfig('not-ready', on, { ready: false, reasons: ['no GitHub read access'] });
    for (const command of edits) expect(notReady(command).status, command).toBe(0);
  });

  it('allows when the readiness copy is older than 7 hours', () => {
    const stale = withConfig('stale', on, { at: new Date(Date.now() - 7.5 * 3_600_000).toISOString() });
    for (const command of edits) expect(stale(command).status, command).toBe(0);
    const fresh = withConfig('six-hours', on, { at: new Date(Date.now() - 6 * 3_600_000).toISOString() });
    for (const command of edits) expect(fresh(command).status, command).toBe(2);
  });

  it('allows when the record is from a machine that is no longer the holder', () => {
    const moved = withConfig('moved', on, { holder: 'm-old', currentHolder: 'm-new' });
    for (const command of edits) expect(moved(command).status, command).toBe(0);
  });

  it('allows when the readiness copy is missing or unreadable', () => {
    const missing = withConfig('missing', on);
    SafeFsExecutor.safeRmSync(path.join(dir, 'switch-missing', '.instar', 'state', 'pr-description-guard-readiness.json'), { force: true, operation: 'pr-description guard fixture: remove the readiness copy' });
    for (const command of edits) expect(missing(command).status, command).toBe(0);
    const garbled = withConfig('garbled', on);
    fs.writeFileSync(path.join(dir, 'switch-garbled', '.instar', 'state', 'pr-description-guard-readiness.json'), '{ not json');
    for (const command of edits) expect(garbled(command).status, command).toBe(0);
  });
});

describe('PR description guard: holds at every safety level', () => {
  it('refuses at level 2, where risky commands only get a self-check', () => {
    // The updated fixture is configured at safety level 2.
    const result = run('updated', 'gh pr edit 12 --body new');
    expect(result.status).toBe(2);
  });
});

describe('PR description guard: writer parity', () => {
  it('the template carries the shared guard byte for byte, once', () => {
    const template = fs.readFileSync(TEMPLATE, 'utf8');
    expect(template.split(PR_DESCRIPTION_GUARD).length - 1).toBe(1);
  });

  it('init and the migrator interpolate the shared guard exactly once', () => {
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migratorSource = fs.readFileSync(path.join(ROOT, 'src/core/PostUpdateMigrator.ts'), 'utf8');
    expect(init.split('${PR_DESCRIPTION_GUARD}').length - 1).toBe(1);
    expect(migratorSource.split('${PR_DESCRIPTION_GUARD}').length - 1).toBe(1);
  });

  it('the installed copies from init and from an update both carry it', () => {
    for (const writer of ['init', 'updated']) {
      const installed = fs.readFileSync(scripts[writer], 'utf8');
      expect(installed.split(PR_DESCRIPTION_GUARD).length - 1, writer).toBe(1);
    }
  });

  it('the shared text is safe to interpolate into a template literal', () => {
    expect(PR_DESCRIPTION_GUARD).not.toContain(String.fromCharCode(96));
    expect(PR_DESCRIPTION_GUARD).not.toContain('${');
  });
});

describe('PR description guard: only its own refusal codes block', () => {
  // A PATH that has every system tool except python3, so the reader cannot start (bash answers 127).
  function pathWithout(names: string[]): string {
    const noPy = path.join(dir, `no-python-${names.join('-')}`);
    fs.mkdirSync(noPy, { recursive: true });
    for (const sys of ['/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin']) {
      if (!fs.existsSync(sys)) continue;
      for (const name of fs.readdirSync(sys)) {
        if (/^python/.test(name) || fs.existsSync(path.join(noPy, name))) continue;
        try { fs.symlinkSync(path.join(sys, name), path.join(noPy, name)); } catch { /* a name that cannot be linked is skipped */ }
      }
    }
    for (const name of names) fs.writeFileSync(path.join(noPy, name), '#!/bin/bash\nexit 1\n', { mode: 0o755 });
    return noPy;
  }
  function runWithPath(command: string, pathValue: string) {
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${binDir}:${pathValue}`, GH_STUB_LOG: stubLog, CLAUDE_PROJECT_DIR: dir, BASH_ENV: '', ENV: '' };
    delete env.GH_REPO;
    return spawnSync('bash', [scripts.init, command], { cwd: instarCheckout, encoding: 'utf8', timeout: 20_000, env });
  }

  it('allows when python3 is missing from PATH, even for a body edit with the guard on and ready', () => {
    const p = pathWithout([]);
    expect(spawnSync('bash', ['-c', 'command -v python3'], { env: { PATH: p }, encoding: 'utf8' }).status).not.toBe(0);
    for (const command of ['gh pr edit 12 --add-label ready', 'gh pr edit 12 --body "new"']) {
      const r = runWithPath(command, p);
      expect(r.stderr, command).not.toContain('CMT-2708');
    }
  });

  it('allows when python3 fails on its own (exit 1, as on an import error)', () => {
    const r = runWithPath('gh pr edit 12 --body "new"', pathWithout(['python3']));
    expect(r.stderr).not.toContain('CMT-2708');
  });

  it('still refuses with a working python3', () => {
    const r = run('init', 'gh pr edit 12 --body "new"');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('CMT-2708');
  });
});
