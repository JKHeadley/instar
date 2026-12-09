// safe-git-allow: test file — fs.rmSync via SafeFsExecutor is per-test tmpdir cleanup only.
/**
 * The PR description shell guard (docs/specs/pr-description-route.md sections 5 and 6).
 *
 * The refuse/allow decision is a pure TypeScript function, decidePrDescriptionEdit, so most rows
 * call it directly with injected lookups. The CLI flow (switch, readiness from the server, the
 * raw-edit record, the local log) is exercised through runPrDescriptionGuard with a fake io. A
 * few rows run the installed shell shim from every writer (new agents via init, updated agents
 * via PostUpdateMigrator.migrateHooks, and the setup template) against a stub helper, to prove
 * the exit-code mapping, and the parity rows keep the three writers in step.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  PR_DESCRIPTION_FALLBACK_REPOS,
  PR_DESCRIPTION_GUARD,
  commandTextFromHookInput,
  configuredPrDescriptionRepos,
  decidePrDescriptionEdit,
  githubRemotesFromGitConfig,
  pickCheckoutRemote,
  prDescriptionGuardEnabled,
  type PrDescriptionGuardContext,
  type PrLookup,
} from '../../src/core/prDescriptionGuard.js';
import {
  GUARD_HELPER_CEILING_MS,
  GUARD_LOOKUP_RESERVE_MS,
  guardLookupBudgetMs,
  configObserveReason,
  noFullDiffSurfaceInConfig,
  runPrDescriptionGuard,
  type PrDescriptionGuardIo,
  type PrDescriptionGuardLogEntry,
  type RawEditRecordBody,
} from '../../src/core/prDescriptionGuardCli.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TEMPLATE = path.join(ROOT, 'src/templates/hooks/dangerous-command-guard.sh');

const INSTAR = 'jkheadley/instar';
const INSTAR_DIR_PATH = '/work/instar-checkout';
const OTHER_DIR_PATH = '/work/other-checkout';

// issues/7 is a pull request, issues/8 a plain issue, anything else cannot be checked (offline).
function lookup(calls: Array<[string, string, number]> = []) {
  return (owner: string, repo: string, n: number): PrLookup => {
    calls.push([owner, repo, n]);
    if (n === 7) return 'pr';
    if (n === 8) return 'issue';
    return 'unknown';
  };
}
// GraphQL node ids: PR_instar and X are Instar pull requests, PR_other is elsewhere, PR_issue is not a pull request.
const NODES: Record<string, string | null> = { X: INSTAR, PR_x: INSTAR, PR_instar: 'JKHeadley/instar', PR_other: 'someone/elsewhere', PR_issue: null };
function resolveNode(id: string): string | null | 'unknown' {
  return id in NODES ? (NODES[id] as string | null) : 'unknown';
}
const remoteForDir = (dir: string) => (dir === INSTAR_DIR_PATH ? INSTAR : dir === OTHER_DIR_PATH ? 'someone/elsewhere' : null);

function ctx(overrides: Partial<PrDescriptionGuardContext> = {}): PrDescriptionGuardContext {
  return {
    cwdRemote: INSTAR,
    configuredRepos: [...PR_DESCRIPTION_FALLBACK_REPOS],
    lookupIsPullRequest: lookup(),
    resolveNodeRepo: resolveNode,
    readiness: { ready: true, reason: 'ready' },
    cwd: INSTAR_DIR_PATH,
    remoteForDir,
    homeDir: '/home/agent',
    ...overrides,
  };
}
const decide = (command: string, overrides: Partial<PrDescriptionGuardContext> = {}) => decidePrDescriptionEdit(commandTextFromHookInput(command), ctx(overrides));

const REFUSE: string[] = [
  // gh pr edit with a body option, in any position
  'gh pr edit 12 --body "new description"',
  'gh pr edit 12 --body-file body.md',
  'gh pr edit --body-file body.md 12',
  'gh pr edit 12 -b "new"',
  'gh pr edit 12 -F body.md',
  'gh pr edit 12 --body=new',
  'gh pr edit 12 --add-label ready --body new',
  'gh pr edit 12 -R JKHeadley/instar --body new',
  'gh pr edit https://github.com/JKHeadley/instar/pull/12 --body new',
  // gh api PATCH on pulls/<n> with a visible body field (decision 1: shown, not inferred)
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f body=new',
  'gh api -XPATCH repos/JKHeadley/instar/pulls/12 -F body=@body.md',
  'gh api --method PATCH repos/JKHeadley/instar/pulls/12 --raw-field body=new',
  'gh api --method=PATCH repos/JKHeadley/instar/pulls/12 --field body=new',
  'gh api -X patch /repos/jkheadley/INSTAR/pulls/12 -f body=new',
  'gh api -X PATCH repos/{owner}/{repo}/pulls/12 -f body=new',
  'gh api -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -f body="$NEW_BODY"',
  // issues/<n> with a visible body field that the live check proves is a pull request
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=new',
  // GraphQL updatePullRequest whose input visibly carries body (G: a literal body key in the inline input, or body inside
  // the parsed input variable), on a node in a configured repository
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"X\", body: \"new\"}) { clientMutationId } }'",
  "gh api graphql -F id=PR_instar -f query='mutation($id: ID!) { updatePullRequest(input: {pullRequestId: $id, body: \"new\"}) { clientMutationId } }'",
  'curl -s https://api.github.com/graphql -d \'{"query":"mutation { updatePullRequest(input: {pullRequestId: \\"PR_x\\", body: \\"n\\"}) { clientMutationId } }"}\'',
  "gh api graphql -F input[pullRequestId]=PR_instar -F input[body]=n -f query='mutation($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }'",
  'curl -s https://api.github.com/graphql -d \'{"query":"mutation($i: UpdatePullRequestInput!) { updatePullRequest(input: $i) { clientMutationId } }","variables":{"i":{"pullRequestId":"PR_instar","body":"n"}}}\'',
  // curl PATCH whose parsed JSON or form payload has a body field
  'curl --request PATCH "https://api.github.com/repos/jkheadley/instar/pulls/3" -d \'{"body":"x"}\'',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --json \'{"body":"x"}\'',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d body=new',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d title=x -d body=y',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -F body=@body.md',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --data-urlencode body@body.md',
  // a title change that also sets body is still a description edit
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f title=x -f body=y',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f title=x -f body=y --input payload.json',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d \'{"title":"x","body":"y"}\'',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d \'{"title":"x"}\' -d \'{"body":"y"}\'',
  // the same edit reached through the shell, not written as data
  'cd . && gh pr edit 12 --body new',
  'echo "$(gh pr edit 12 --body new)"',
  'bash -c "gh pr edit 12 --body new"',
  "bash <<'EOF'\ngh pr edit 12 --body new\nEOF",
  'GH_TOKEN="$(gh auth token)" /opt/homebrew/bin/gh pr edit 12 --body new',
  'echo 12 | xargs -I {} gh pr edit {} --body new',
  'timeout 30 gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f body=new',
  "cat <<EOF > out.txt\n$(gh pr edit 12 --body new)\nEOF",
  'eval "gh pr edit 12 --body new"',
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
  // decision 1: a visible title-only payload on an issue path stays untouched
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -F title=@title.txt',
  // no payload at all changes nothing
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12',
  // an issue, proved by the live check
  'gh api -X PATCH repos/JKHeadley/instar/issues/8 -f body=new',
  // an issues PATCH that sets only labels or state, whatever the number
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f state=closed',
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 -f labels[]=ready',
  'gh api -X PATCH repos/JKHeadley/instar/issues/9 -f labels[]=ready',
  // another repository has no governed route, so a raw edit there is left alone
  'gh pr edit 12 --repo someone/elsewhere --body new',
  'gh api -X PATCH repos/someone/elsewhere/pulls/3 -f body=new',
  'curl -X PATCH https://api.github.com/repos/someone/elsewhere/pulls/3 -d @p.json',
  // GraphQL updatePullRequest whose node id resolves elsewhere, or to something that is not a pull request
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_other\", body: \"new\"}) { clientMutationId } }'",
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_issue\", body: \"new\"}) { clientMutationId } }'",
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

// B: a provably title-only or state-only edit on a configured repository's pull request (every field visible, none of
// them body) is allowed, and leaves a title-only-allowed record.
const ALLOW_RECORDED_TITLE_ONLY: string[] = [
  'gh pr edit 12 -t "New title"',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f title="New title"',
  'gh api --method PATCH repos/JKHeadley/instar/pulls/12 -f title=x -f state=open',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -F draft=false',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d \'{"title":"New title"}\'',
  'curl --request PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --json \'{"title":"x","state":"open"}\'',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -F title=@title.txt',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d title=x',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -F title=x',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --data-urlencode title=x',
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"X\", title: \"t\"}) { clientMutationId } }'",
  'curl -s https://api.github.com/graphql -d \'{"query":"mutation { updatePullRequest(input: {pullRequestId: \\"PR_x\\"}) { clientMutationId } }"}\'',
  // G: a GraphQL input variable that is parsed and holds no body
  "gh api graphql -F input[pullRequestId]=PR_instar -F input[title]=t -f query='mutation($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }'",
  'curl -s https://api.github.com/graphql -d \'{"query":"mutation($i: UpdatePullRequestInput!) { updatePullRequest(input: $i) { clientMutationId } }","variables":{"i":{"pullRequestId":"PR_instar","title":"t"}}}\'',
  // G: a title string that says "body:" is a string literal, not a key
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_instar\", title: \"body: rewritten\"}) { clientMutationId } }'",
];

const ALLOW_RECORDED_UNVERIFIED: string[] = [
  // G: an input variable whose value is not a parsed object (a raw string field) does not show body: recorded, readback relied on
  "gh api graphql -F input='{\"pullRequestId\":\"PR_instar\",\"body\":\"n\"}' -f query='mutation($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }'",
  'curl -s https://api.github.com/graphql -d \'{"query":"mutation($i: UpdatePullRequestInput!) { updatePullRequest(input: $i) { clientMutationId } }"}\' --data-binary @vars.json',
  // F8(b): an issues/<n> body or opaque PATCH whose pull request check could not run
  'gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=new',
  'gh api -X PATCH repos/JKHeadley/instar/issues/9 --input payload.json',
  // F8(a): GraphQL updatePullRequest whose node id cannot be placed, or is not visible
  "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_unknown\", body: \"new\"}) { clientMutationId } }'",
  "gh api graphql -f query='mutation($id: ID!) { updatePullRequest(input: {pullRequestId: $id, body: \"new\"}) { clientMutationId } }'",
  "gh api graphql -f query='mutation { updatePullRequest(input: $input) { clientMutationId } }'",
  // decision 1: an opaque payload (a file, stdin or a variable) does not show a description edit
  'gh api --method=PATCH repos/JKHeadley/instar/pulls/12 --input payload.json',
  'gh api -X PATCH repos/{owner}/{repo}/pulls/12 --input payload.json',
  'gh api -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --input p.json',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f title=x --input payload.json',
  'gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f "$FIELD"',
  'gh api -X PATCH repos/JKHeadley/instar/issues/7 --input payload.json',
  'curl -s -X PATCH -H "Authorization: token $GH_TOKEN" https://api.github.com/repos/JKHeadley/instar/pulls/12 -d @payload.json',
  'curl -XPATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --data-binary @p.json',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 --json @payload.json',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d @-',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d "$PAYLOAD"',
  'curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -T payload.json',
  // decision 1: a GraphQL text that only mentions the mutation
  "gh api graphql -f query='mutation { updatePullRequest }'",
  // a command the reader cannot parse does not show an edit either
  'gh pr edit 12 --body "unterminated',
];

describe('PR description guard: rule counts', () => {
  it('has at least 20 refuse rows and 15 allow rows', () => {
    expect(REFUSE.length).toBeGreaterThanOrEqual(20);
    expect(ALLOW.length).toBeGreaterThanOrEqual(15);
  });
});

describe('decidePrDescriptionEdit: refuse, allow and allow-recorded forms', () => {
  it.each(REFUSE)('refuses: %s', (command) => {
    const decision = decide(command);
    expect(decision.verdict, decision.reason).toBe('refuse');
    expect(decision.repo).toBe(INSTAR);
  });

  it.each(ALLOW)('allows: %s', (command) => {
    const decision = decide(command);
    expect(decision.verdict, decision.reason).toBe('allow');
    expect(decision.record).toBeUndefined();
  });

  it.each(ALLOW_RECORDED_TITLE_ONLY)('allows and records as title-only (B): %s', (command) => {
    const decision = decide(command);
    expect(decision.verdict, decision.reason).toBe('allow-recorded');
    expect(decision.record).toBe('title-only-allowed');
    expect(decision.repo).toBe(INSTAR);
  });

  it('B: the same title-only edit on a repository that is not configured is plainly allowed, with no record', () => {
    expect(decide('gh pr edit 12 -t "New title"', { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH })).toMatchObject({ verdict: 'allow' });
    expect(decide('gh api -X PATCH repos/someone/elsewhere/pulls/3 -f title=x').record).toBeUndefined();
    expect(decide('curl -X PATCH https://api.github.com/repos/someone/elsewhere/pulls/3 -d title=x').record).toBeUndefined();
  });

  it('B: a title edit and an unreadable edit in one command records the unverified edit, never just the title', () => {
    expect(decide('gh pr edit 12 -t x; gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
  });

  it.each(ALLOW_RECORDED_UNVERIFIED)('allows and records as unverified: %s', (command) => {
    const decision = decide(command);
    expect(decision.verdict, decision.reason).toBe('allow-recorded');
    expect(decision.record).toBe('unverified-raw-edit');
  });

  it('names the pull request number when the command shows it', () => {
    expect(decide('gh pr edit 12 --body new').prNumber).toBe(12);
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=x').prNumber).toBe(7);
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x')).toMatchObject({ repo: INSTAR, prNumber: 9 });
  });
});

describe('decidePrDescriptionEdit: configured repositories only', () => {
  it('refuses gh pr edit --body in an Instar checkout and allows it in another', () => {
    expect(decide('gh pr edit 12 --body new').verdict).toBe('refuse');
    expect(decide('gh pr edit 12 --body new', { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH }).verdict).toBe('allow');
    expect(decide('gh pr edit 12 --body new', { cwdRemote: null, cwd: undefined }).verdict).toBe('allow');
  });

  it('round 11: GH_REPO set inline, through env, or exported earlier names the repository gh uses', () => {
    const other = { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH };
    // Each names Instar from a checkout of another repository: refused (it used to be allowed, the assignment dropped).
    for (const command of [
      'GH_REPO=JKHeadley/instar gh pr edit 12 --body new',
      'env GH_REPO=JKHeadley/instar gh pr edit 12 --body new',
      'env -u FOO GH_REPO=github.com/JKHeadley/instar gh pr edit 12 --body new',
      'GH_REPO=https://github.com/JKHeadley/instar.git gh pr edit 12 --body new',
      'export GH_REPO=JKHeadley/instar; gh pr edit 12 --body new',
      'export GH_REPO=JKHeadley/instar && cd /tmp && gh pr edit 12 --body new',
      'GH_REPO=JKHeadley/instar bash -c "gh pr edit 12 --body new"',
    ]) {
      expect(decide(command, other), command).toMatchObject({ verdict: 'refuse', repo: 'jkheadley/instar' });
    }
    // And the other way round: GH_REPO naming another repository wins over an Instar checkout's remote.
    expect(decide('GH_REPO=someone/elsewhere gh pr edit 12 --body new').verdict).toBe('allow');
    expect(decide('export GH_REPO=someone/elsewhere; unset GH_REPO; gh pr edit 12 --body new').verdict).toBe('refuse');
    // An explicit --repo still wins over GH_REPO, as in gh.
    expect(decide('GH_REPO=someone/elsewhere gh pr edit 12 --repo JKHeadley/instar --body new').verdict).toBe('refuse');
  });

  it('round 14: a GH_REPO the guard cannot read is an unknown repository: allowed and recorded as unverified, never silently allowed', () => {
    const other = { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH };
    // From an Instar checkout and from another checkout alike: the repository gh uses is not known.
    for (const ctx of [{}, other]) {
      for (const command of [
        'GH_REPO=$R gh pr edit 12 --body new',
        'GH_REPO="$(cat repo.txt)" gh pr edit 12 --body new',
        'env GH_REPO=$R gh pr edit 12 --body new',
        'export GH_REPO=$R; gh pr edit 12 --body new',
        'GH_REPO=notarepo gh pr edit 12 --body new',
        'GH_REPO=$R bash -c "gh pr edit 12 --body new"',
        'export GH_REPO=$R; gh api -X PATCH repos/{owner}/{repo}/pulls/12 -f body=x',
      ]) {
        expect(decide(command, ctx), command).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit', repo: 'jkheadley/instar' });
      }
    }
    // A repository the command names itself is still checked: --repo naming Instar refuses whatever GH_REPO holds.
    expect(decide('GH_REPO=$R gh pr edit 12 --repo JKHeadley/instar --body new', other).verdict).toBe('refuse');
    // And one naming another repository leaves nothing unknown to record.
    expect(decide('GH_REPO=$R gh pr edit 12 --repo someone/elsewhere --body new').verdict).toBe('allow');
    // A title-only edit under an unknown GH_REPO changes no description: not an unverified edit.
    expect(decide('GH_REPO=$R gh pr edit 12 --title t', other).verdict).toBe('allow');
    // unset clears it: the checkout's remote stands again.
    expect(decide('export GH_REPO=$R; unset GH_REPO; gh pr edit 12 --body new', other).verdict).toBe('allow');
  });

  it('round 14: a bare GH_REPO=x followed by export GH_REPO names the repository gh uses', () => {
    const other = { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH };
    expect(decide('GH_REPO=JKHeadley/instar; export GH_REPO; gh pr edit 12 --body new', other)).toMatchObject({ verdict: 'refuse', repo: 'jkheadley/instar' });
    expect(decide('GH_REPO=JKHeadley/instar && export GH_REPO && cd /tmp && gh pr edit 12 --body new', other)).toMatchObject({ verdict: 'refuse', repo: 'jkheadley/instar' });
    expect(decide('GH_REPO=someone/elsewhere; export GH_REPO; gh pr edit 12 --body new').verdict).toBe('allow');
    // Assigned but not exported in the command: gh sees it only if the parent already exported GH_REPO, which the guard
    // cannot know, so a value other than the checkout's remote is an unknown repository.
    expect(decide('GH_REPO=JKHeadley/instar; gh pr edit 12 --body new', other)).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
    expect(decide('GH_REPO=someone/elsewhere; gh pr edit 12 --body new')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
    // The same value as the checkout's remote: no doubt either way.
    expect(decide('GH_REPO=JKHeadley/instar; gh pr edit 12 --body new').verdict).toBe('refuse');
    // Exported earlier in the command, a later bare assignment changes the exported value.
    expect(decide('export GH_REPO=someone/elsewhere; GH_REPO=JKHeadley/instar; gh pr edit 12 --body new', other)).toMatchObject({ verdict: 'refuse', repo: 'jkheadley/instar' });
  });

  it('follows a cd into an Instar checkout, and out of one', () => {
    const other = { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH };
    expect(decide(`cd ${INSTAR_DIR_PATH} && gh pr edit 12 --body new`, other).verdict).toBe('refuse');
    expect(decide(`cd ${OTHER_DIR_PATH} && gh pr edit 12 --body new`).verdict).toBe('allow');
    // Without a way to read another directory's remotes, a cd elsewhere leaves no known repository.
    expect(decide('cd /somewhere && gh pr edit 12 --body new', { remoteForDir: undefined }).verdict).toBe('allow');
  });

  it('resolves {owner}/{repo} from the checkout', () => {
    const command = 'gh api -X PATCH repos/{owner}/{repo}/pulls/12 -f body=x';
    expect(decide(command).verdict).toBe('refuse');
    expect(decide(command, { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH }).verdict).toBe('allow');
  });

  it('adds repositories from config and never drops Instar', () => {
    const configured = configuredPrDescriptionRepos({ github: { prDescriptionGuard: { enabled: true, repositories: ['Someone/Elsewhere', 'not a repo', 3] } } });
    expect(configured.sort()).toEqual([INSTAR, 'someone/elsewhere']);
    const other = { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH, configuredRepos: configured };
    expect(decide('gh pr edit 12 --body new', other).verdict).toBe('refuse');
    expect(decide('gh api -X PATCH repos/someone/elsewhere/pulls/3 -f body=x', other).verdict).toBe('refuse');
    expect(decide('gh api -X PATCH repos/third/party/pulls/3 -f body=x', other).verdict).toBe('allow');
    // The pure decision adds the fallback itself, even when handed an empty list.
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/pulls/3 -f body=x', { configuredRepos: [], cwdRemote: null }).verdict).toBe('refuse');
  });

  it('falls back to Instar when the repository list is missing or unreadable', () => {
    expect(configuredPrDescriptionRepos({})).toEqual([INSTAR]);
    expect(configuredPrDescriptionRepos(null)).toEqual([INSTAR]);
    expect(configuredPrDescriptionRepos({ github: { prDescriptionGuard: { repositories: 'jkheadley/instar' } } })).toEqual([INSTAR]);
  });
});

describe('decidePrDescriptionEdit: GraphQL updatePullRequest is placed by its node id (F8a)', () => {
  const mutation = (id: string) => `gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: "${id}", body: "new"}) { clientMutationId } }'`;

  it('refuses only when the node id resolves to a configured repository', () => {
    expect(decide(mutation('PR_instar')).verdict).toBe('refuse');
    expect(decide(mutation('PR_instar'), { cwdRemote: 'someone/elsewhere', cwd: OTHER_DIR_PATH }).verdict).toBe('refuse');
  });

  it('checkout location alone no longer refuses', () => {
    expect(decide(mutation('PR_other')).verdict).toBe('allow');
    expect(decide(mutation('PR_unknown'))).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
  });

  it('treats a missing resolver as unknown', () => {
    expect(decide(mutation('PR_instar'), { resolveNodeRepo: undefined })).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
  });

  it('reads the node id from a variable given as a field or in a JSON variables object', () => {
    const viaField = "gh api graphql -f pr=PR_other -f query='mutation($pr: ID!) { updatePullRequest(input: {pullRequestId: $pr, body: \"n\"}) { clientMutationId } }'";
    expect(decide(viaField).verdict).toBe('allow');
    const viaJson = 'curl -s https://api.github.com/graphql -d \'{"query":"mutation($p: ID!) { updatePullRequest(input: {pullRequestId: $p, body: \\"n\\"}) { clientMutationId } }","variables":{"p":"PR_instar"}}\'';
    expect(decide(viaJson).verdict).toBe('refuse');
  });

  it('one configured node among several refuses', () => {
    const two = "gh api graphql -f query='mutation { a: updatePullRequest(input: {pullRequestId: \"PR_other\", body: \"n\"}) { clientMutationId } b: updatePullRequest(input: {pullRequestId: \"PR_instar\", body: \"n\"}) { clientMutationId } }'";
    expect(decide(two).verdict).toBe('refuse');
  });
});

describe('decidePrDescriptionEdit: refuse only what is shown (decision 1, Signal vs. Authority)', () => {
  it('a visible body refuses; the same edit from an opaque payload is allowed and recorded', () => {
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f body=x').verdict).toBe('refuse');
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input body.json')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit', repo: INSTAR, prNumber: 12 });
    expect(decide('curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d \'{"body":"x"}\'').verdict).toBe('refuse');
    expect(decide('curl -X PATCH https://api.github.com/repos/JKHeadley/instar/pulls/12 -d @body.json')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit', prNumber: 12 });
  });

  it('a GraphQL input that visibly carries body refuses; one that only mentions the mutation is recorded; title-only is recorded as title-only', () => {
    const withBody = "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_instar\", body: \"n\"}) { clientMutationId } }'";
    const titleOnly = "gh api graphql -f query='mutation { updatePullRequest(input: {pullRequestId: \"PR_instar\", title: \"t\"}) { clientMutationId } }'";
    const viaVariable = "gh api graphql -F input=@input.json -f query='mutation($input: UpdatePullRequestInput!) { updatePullRequest(input: $input) { clientMutationId } }'";
    expect(decide(withBody).verdict).toBe('refuse');
    expect(decide(titleOnly)).toMatchObject({ verdict: 'allow-recorded', record: 'title-only-allowed' });
    expect(decide(viaVariable)).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
  });

  it('an issues/<n> pull request: a visible body refuses, an opaque payload is recorded, an issue is allowed', () => {
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=x').verdict).toBe('refuse');
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 --input p.json')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit', prNumber: 7 });
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/8 --input p.json').verdict).toBe('allow');
  });
});

describe('decidePrDescriptionEdit: the issues/<n> live check (F8b)', () => {
  it('asks GitHub about the same repository the call names', () => {
    const calls: Array<[string, string, number]> = [];
    decide('gh api -X PATCH repos/jkheadley/INSTAR/issues/8 -f body=x', { lookupIsPullRequest: lookup(calls) });
    expect(calls).toEqual([['jkheadley', 'INSTAR', 8]]);
  });

  it('asks about the checkout repository for {owner}/{repo}', () => {
    const calls: Array<[string, string, number]> = [];
    expect(decide('gh api -X PATCH repos/{owner}/{repo}/issues/7 -f body=x', { lookupIsPullRequest: lookup(calls) }).verdict).toBe('refuse');
    expect(calls).toEqual([['jkheadley', 'instar', 7]]);
  });

  it('a pull request refuses, an issue allows, a check that cannot run allows and records', () => {
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=x').verdict).toBe('refuse');
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/8 -f body=x').verdict).toBe('allow');
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x')).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=x', { lookupIsPullRequest: undefined })).toMatchObject({ verdict: 'allow-recorded', record: 'unverified-raw-edit' });
  });

  it('never asks for a pulls PATCH, a label-only PATCH, or an allowed command', () => {
    const calls: Array<[string, string, number]> = [];
    const lookupIsPullRequest = lookup(calls);
    decide('gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json', { lookupIsPullRequest });
    decide('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f labels[]=x', { lookupIsPullRequest });
    decide('gh pr comment 12 --body hi', { lookupIsPullRequest });
    expect(calls).toEqual([]);
  });
});

describe('decidePrDescriptionEdit: readiness comes from the server (F6)', () => {
  const notReady = { readiness: { ready: false, reason: 'no GitHub read access' } };

  it.each(REFUSE)('while not ready, still refuses and names the lapse (the spec\'s lapse rule): %s', (command) => {
    const decision = decide(command, notReady);
    expect(decision.verdict).toBe('refuse');
    expect(decision.record).toBeUndefined();
    expect(decision.reason).toContain('no GitHub read access');
    expect(decision.reason).toContain('waits until the route is back');
  });

  it.each(REFUSE)('round 6 observe mode (no full-diff surface): allowed and recorded as observe-mode-allowed, never refused: %s', (command) => {
    const decision = decide(command, { readiness: { ready: false, observe: true, reason: 'observe mode: no full-diff surface' } });
    expect(decision.verdict).toBe('allow-recorded');
    expect(decision.record).toBe('observe-mode-allowed');
    expect(decision.reason).toContain('observe mode');
  });

  it('round 6: observe never relaxes a ready answer, and a not-ready answer without observe still refuses', () => {
    expect(decide('gh pr edit 12 --body new', { readiness: { ready: true, reason: 'ready', observe: true } }).verdict).toBe('refuse');
    expect(decide('gh pr edit 12 --body new', { readiness: { ready: false, reason: 'lapse' } }).verdict).toBe('refuse');
  });

  it('leaves allow, unverified and title-only verdicts unchanged while not ready', () => {
    expect(decide('gh pr view 12', notReady).verdict).toBe('allow');
    expect(decide('gh pr edit 12 -t x', notReady).record).toBe('title-only-allowed');
    expect(decide('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x', notReady).record).toBe('unverified-raw-edit');
  });
});

describe('the on/off switch', () => {
  it('is on only when github.prDescriptionGuard.enabled is exactly true', () => {
    expect(prDescriptionGuardEnabled({ safety: { level: 1 } })).toBe(false);
    expect(prDescriptionGuardEnabled({ github: { prDescriptionGuard: { enabled: false } } })).toBe(false);
    expect(prDescriptionGuardEnabled({ github: { prDescriptionGuard: { enabled: 'true' } } })).toBe(false);
    expect(prDescriptionGuardEnabled(null)).toBe(false);
    expect(prDescriptionGuardEnabled({ github: { prDescriptionGuard: { enabled: true } } })).toBe(true);
  });
});

describe('checkout remotes', () => {
  it('reads GitHub remotes from a git config file', () => {
    const text = [
      '[core]', '\turl = https://github.com/not/aremote.git',
      '[remote "origin"]', '\turl = git@github.com:Someone/Fork.git', '\tfetch = +refs/heads/*:refs/remotes/origin/*',
      '[remote "upstream"]', '\turl = https://github.com/JKHeadley/instar.git',
      '[remote "gitlab"]', '\turl = https://gitlab.com/a/b.git',
    ].join('\n');
    expect(githubRemotesFromGitConfig(text)).toEqual(['someone/fork', INSTAR]);
  });

  it('a configured remote wins, as the shell reader treated any configured remote', () => {
    expect(pickCheckoutRemote(['someone/fork', INSTAR], [INSTAR])).toBe(INSTAR);
    expect(pickCheckoutRemote(['someone/fork'], [INSTAR])).toBe('someone/fork');
    expect(pickCheckoutRemote([], [INSTAR])).toBeNull();
  });
});

// ── The CLI flow, with a fake io ─────────────────────────────────────────────────────────────

interface FakeIo extends PrDescriptionGuardIo {
  posted: RawEditRecordBody[];
  logged: PrDescriptionGuardLogEntry[];
  errors: string[];
  readinessAsked: string[];
  stdinRead: number;
}

const ON = { port: 4343, authToken: 'tok-not-a-real-secret', github: { prDescriptionGuard: { enabled: true } } };
/** Round 8: the same, on an installation whose config shows a full-diff surface (so an outage does not derive observe). */
const ON_SURFACE = { ...ON, documents: { enabled: true } };

function fakeIo(command: string, overrides: Partial<PrDescriptionGuardIo> = {}): FakeIo {
  const io: FakeIo = {
    posted: [],
    logged: [],
    errors: [],
    readinessAsked: [],
    stdinRead: 0,
    readStdin: async () => {
      io.stdinRead += 1;
      return command;
    },
    readConfig: () => ON,
    cwd: INSTAR_DIR_PATH,
    remotesForDir: (dir) => {
      const r = remoteForDir(dir);
      return r ? [r] : [];
    },
    lookupIsPullRequest: lookup(),
    resolveNodeRepo: resolveNode,
    getReadiness: async (repo) => {
      io.readinessAsked.push(repo);
      return { ready: true, reason: 'ready' };
    },
    postRecord: async (body) => {
      io.posted.push(body);
      return true;
    },
    log: (entry) => {
      io.logged.push(entry);
    },
    stderr: (text) => {
      io.errors.push(text);
    },
    ...overrides,
  };
  return io;
}

describe('the lookup budget is derived, not a fixed cutoff (decision 2)', () => {
  it('a lookup gets the ceiling minus the time spent minus the reserve for the next server call', () => {
    expect(guardLookupBudgetMs(0)).toBe(GUARD_HELPER_CEILING_MS - GUARD_LOOKUP_RESERVE_MS);
    expect(guardLookupBudgetMs(4000)).toBe(GUARD_HELPER_CEILING_MS - 4000 - GUARD_LOOKUP_RESERVE_MS);
    // More than the old fixed 3 s when time remains, so a slow but answering lookup is not cut short.
    expect(guardLookupBudgetMs(0)).toBeGreaterThan(3000);
  });

  it('with no time left no lookup starts (unknown: allowed and recorded)', () => {
    expect(guardLookupBudgetMs(GUARD_HELPER_CEILING_MS - GUARD_LOOKUP_RESERVE_MS - 1)).toBe(1);
    expect(guardLookupBudgetMs(GUARD_HELPER_CEILING_MS - GUARD_LOOKUP_RESERVE_MS)).toBe(0);
    expect(guardLookupBudgetMs(Number.NaN)).toBe(0);
  });
});

describe('runPrDescriptionGuard: the CLI flow', () => {
  it('exits 0 at once when the switch is off or the config cannot be read', async () => {
    for (const readConfig of [() => ({}), () => ({ github: { prDescriptionGuard: { enabled: 'true' } } }), () => { throw new Error('unreadable'); }]) {
      const io = fakeIo('gh pr edit 12 --body new', { readConfig });
      expect(await runPrDescriptionGuard(io)).toBe(0);
      expect(io.stdinRead).toBe(0);
      expect(io.readinessAsked).toEqual([]);
    }
  });

  it('refuses with exit 2 and names the connector route when the server says ready', async () => {
    const io = fakeIo('gh pr edit 12 --body new');
    expect(await runPrDescriptionGuard(io)).toBe(2);
    expect(io.readinessAsked).toEqual([INSTAR]);
    const text = io.errors.join('');
    expect(text).toContain('(PR description route)');
    expect(text).not.toMatch(/CMT-\d/); // round 11: no internal ids in what an agent is shown
    expect(text).toContain('github_update_pull_request');
    expect(text).toContain('Why: gh pr edit with a body option');
    expect(io.posted).toEqual([]);
  });

  it('reads the command from a hook JSON payload', async () => {
    expect(await runPrDescriptionGuard(fakeIo(JSON.stringify({ tool_input: { command: 'gh pr edit 12 --body new' } })))).toBe(2);
  });

  it('allows without asking the server for an allowed command', async () => {
    const io = fakeIo('gh pr view 12');
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.readinessAsked).toEqual([]);
    expect(io.posted).toEqual([]);
  });

  it('while the server says not ready, refuses and names the lapse; nothing is posted (the spec\'s lapse rule)', async () => {
    const io = fakeIo('gh pr edit 12 --body new', { getReadiness: async () => ({ ready: false, reason: 'no approval path' }) });
    expect(await runPrDescriptionGuard(io)).toBe(2);
    expect(io.errors.join('\n')).toContain('no approval path');
    expect(io.posted).toEqual([]);
  });

  it('round 6: the server\'s observe mode posts an observe-mode-allowed record and exits 0', async () => {
    const io = fakeIo('gh pr edit 12 --body new', { getReadiness: async () => ({ ready: false, observe: true, reason: 'observe mode' }) });
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.posted[0]).toMatchObject({ kind: 'observe-mode-allowed', repo: INSTAR, prNumber: 12 });
  });

  it('an unreachable server means not ready: refuses with the lapse message and writes a local log line (config shows a surface)', async () => {
    for (const getReadiness of [async () => null, async () => { throw new Error('ECONNREFUSED'); }]) {
      const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f body=x', { getReadiness, readConfig: () => ON_SURFACE });
      expect(await runPrDescriptionGuard(io)).toBe(2);
      expect(io.logged.map((e) => e.event)).toContain('readiness-unreachable');
      expect(io.posted).toEqual([]);
    }
  });

  describe('round 8: an outage keeps observe only where the agent-wide config states it; undelivered records are kept and re-posted', () => {
    it('no full-diff surface in config: an outage observes (allowed and recorded), the same on every machine with that config', async () => {
      for (let machine = 0; machine < 2; machine++) {
        const down = fakeIo('gh pr edit 12 --body new', { readConfig: () => ON, getReadiness: async () => null });
        expect(await runPrDescriptionGuard(down)).toBe(0);
        expect(down.posted[0]).toMatchObject({ kind: 'observe-mode-allowed', prNumber: 12 });
        expect(down.logged.map((e) => e.event)).toContain('readiness-unreachable');
      }
    });
    it('an upgraded installation with enforcement after-readiness and no canary source observes through an outage', async () => {
      const cfg = { ...ON_SURFACE, github: { prDescriptionGuard: { enabled: true, enforcement: 'after-readiness' } } };
      const io = fakeIo('gh pr edit 12 --body new', { readConfig: () => cfg, getReadiness: async () => null });
      expect(await runPrDescriptionGuard(io)).toBe(0);
      expect(io.posted[0]).toMatchObject({ kind: 'observe-mode-allowed' });
    });
    it('the other sides: a config showing a surface, or after-readiness with a canary source, falls to the ruled refusal and says the config does not put it in observe', async () => {
      for (const cfg of [ON_SURFACE, { ...ON_SURFACE, github: { prDescriptionGuard: { enabled: true, enforcement: 'after-readiness' } }, trustJourney: { prDescriptionCanarySource: { host: '127.0.0.1', port: 1 } } }]) {
        const io = fakeIo('gh pr edit 12 --body new', { readConfig: () => cfg, getReadiness: async () => null });
        expect(await runPrDescriptionGuard(io)).toBe(2);
        expect(io.posted).toEqual([]);
      }
      expect(configObserveReason(ON_SURFACE)).toBeNull();
      expect(configObserveReason(ON)).toBe('no-full-diff-surface');
    });
    it('round 10: an observe reason the server persisted for this repository keeps observe through an outage; another repository falls to the refusal', async () => {
      const cfg = { ...ON_SURFACE, trustJourney: { prDescription: { observeReasons: { [INSTAR.toLowerCase()]: 'the GitHub connector cannot write here' } } } };
      expect(configObserveReason(cfg, INSTAR)).toBe('route-impossible-persisted');
      expect(configObserveReason(cfg, 'someone/elsewhere')).toBeNull();
      expect(configObserveReason(cfg)).toBeNull();
      const io = fakeIo('gh pr edit 12 --body new', { readConfig: () => cfg, getReadiness: async () => null });
      expect(await runPrDescriptionGuard(io)).toBe(0);
      expect(io.posted[0]).toMatchObject({ kind: 'observe-mode-allowed' });
    });
    it('noFullDiffSurfaceInConfig reads documents and tunnel, on both sides', () => {
      expect(noFullDiffSurfaceInConfig({})).toBe(true);
      expect(noFullDiffSurfaceInConfig({ documents: { enabled: true } })).toBe(false);
      expect(noFullDiffSurfaceInConfig({ tunnel: { enabled: true } })).toBe(false);
    });
    it('a record the server did not take goes to the outbox; the next delivered record drains it', async () => {
      const box: RawEditRecordBody[] = [];
      const outbox = { outboxAdd: (b: RawEditRecordBody) => { box.push(b); }, outboxDrain: async (post: (b: RawEditRecordBody) => Promise<boolean>, max: number) => { let n = 0; while (box.length && n < max) { if (!(await post(box[0]!))) break; box.shift(); n++; } return n; } };
      const failing = fakeIo('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x', { ...outbox, postRecord: async () => false });
      expect(await runPrDescriptionGuard(failing)).toBe(0);
      expect(box).toHaveLength(1);
      const later = fakeIo('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=y', outbox);
      expect(await runPrDescriptionGuard(later)).toBe(0);
      expect(later.posted).toHaveLength(2); // its own record, then the kept one
      expect(box).toEqual([]);
    });
  });

  it('an unverified edit posts its record without asking readiness', async () => {
    const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x');
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.readinessAsked).toEqual([]);
    expect(io.posted[0]).toMatchObject({ kind: 'unverified-raw-edit', repo: INSTAR, prNumber: 9 });
  });

  it('a record the server did not take is logged locally', async () => {
    const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/issues/9 -f body=x', { postRecord: async () => false });
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.logged).toEqual([expect.objectContaining({ event: 'record-not-delivered', record: 'unverified-raw-edit', repo: INSTAR, prNumber: 9 })]);
  });

  it('B: a title-only edit posts a title-only-allowed record without asking readiness', async () => {
    const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/pulls/12 -f title=x');
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.readinessAsked).toEqual([]);
    expect(io.posted[0]).toMatchObject({ kind: 'title-only-allowed', repo: INSTAR, prNumber: 12 });
  });

  it('an opaque payload on a pull request posts an unverified record and is not refused (decision 1)', async () => {
    const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json');
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.posted[0]).toMatchObject({ kind: 'unverified-raw-edit', repo: INSTAR, prNumber: 12 });
  });

  it('a lookup that throws counts as unknown, never as a refusal', async () => {
    const io = fakeIo('gh api -X PATCH repos/JKHeadley/instar/issues/7 -f body=x', { lookupIsPullRequest: () => { throw new Error('gh missing'); } });
    expect(await runPrDescriptionGuard(io)).toBe(0);
    expect(io.posted[0]?.kind).toBe('unverified-raw-edit');
  });

  it('GH_REPO and --cwd-remote decide the checkout repository', async () => {
    expect(await runPrDescriptionGuard(fakeIo('gh pr edit 12 --body new', { ghRepoEnv: 'someone/elsewhere' }))).toBe(0);
    expect(await runPrDescriptionGuard(fakeIo('gh pr edit 12 --body new', { cwd: OTHER_DIR_PATH, ghRepoEnv: 'JKHeadley/instar' }))).toBe(2);
    expect(await runPrDescriptionGuard(fakeIo('gh pr edit 12 --body new', { cwd: OTHER_DIR_PATH, cwdRemoteArg: 'JKHeadley/instar' }))).toBe(2);
    expect(await runPrDescriptionGuard(fakeIo('gh pr edit 12 --body new', { cwd: OTHER_DIR_PATH }))).toBe(0);
  });

  it('never puts the command text or the token in a log entry or a record', async () => {
    const io = fakeIo('gh pr edit 12 --body "secret words"', { getReadiness: async () => null, postRecord: async () => false });
    await runPrDescriptionGuard(io);
    const written = JSON.stringify([io.logged, io.posted]);
    expect(written).not.toContain('secret words');
    expect(written).not.toContain(ON.authToken);
  });
});

// ── The shell shim, from every writer, against a stub helper ─────────────────────────────────

const STUB_CLI = [
  "import('node:fs').then((fs) => {",
  '  const chunks = [];',
  "  process.stdin.on('data', (c) => chunks.push(c));",
  "  process.stdin.on('end', () => {",
  '    if (process.env.STUB_CLI_LOG) fs.appendFileSync(process.env.STUB_CLI_LOG, JSON.stringify({ argv: process.argv.slice(2), stdin: Buffer.concat(chunks).toString("utf8") }) + "\\n");',
  "    const code = Number(process.env.STUB_CLI_EXIT || '0');",
  "    if (code === 2) process.stderr.write('BLOCKED: stub refusal (PR description route). Use github_update_pull_request.\\n');",
  '    process.exit(code);',
  '  });',
  '});',
  '',
].join('\n');

let dir: string;
let stubLog: string;
const scripts: Record<string, string> = {};
const homes: Record<string, string> = {};

function installStub(stateDir: string) {
  const target = path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'core');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'prDescriptionGuardCli.js'), STUB_CLI);
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-pr-description-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'guard-pr-description', port: 4343, safety: { level: 1 }, github: { prDescriptionGuard: { enabled: true } } }));
  refreshHooksAndSettings(dir, stateDir);
  installStub(stateDir);
  scripts.init = path.join(stateDir, 'hooks', 'instar', 'dangerous-command-guard.sh');
  homes.init = dir;

  // Updated agent at safety level 2: an old guard on disk is overwritten by migrateHooks.
  const updatedHome = path.join(dir, 'updated');
  const updatedState = path.join(updatedHome, '.instar');
  fs.mkdirSync(path.join(updatedState, 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(updatedState, 'config.json'), JSON.stringify({ projectName: 'guard-pr-description', port: 4343, safety: { level: 2 }, github: { prDescriptionGuard: { enabled: true } } }));
  fs.writeFileSync(path.join(updatedState, 'hooks', 'instar', 'dangerous-command-guard.sh'), '#!/bin/bash\nexit 0\n');
  installStub(updatedState);
  const migrator = new PostUpdateMigrator({ stateDir: updatedState, projectDir: updatedHome, port: 4343, sessions: { claudePath: 'claude' } } as never);
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] } as unknown as MigrationResult;
  (migrator as unknown as { migrateHooks(r: MigrationResult): void }).migrateHooks(result);
  scripts.updated = path.join(updatedState, 'hooks', 'instar', 'dangerous-command-guard.sh');
  homes.updated = updatedHome;

  scripts.template = path.join(dir, 'template.sh');
  fs.copyFileSync(TEMPLATE, scripts.template);
  homes.template = dir;

  stubLog = path.join(dir, 'stub-cli.log');
});

afterAll(() => {
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pr-description guard fixture cleanup' });
});

function runShim(writer: string, command: string, exit: number, projectDir: string = homes[writer] as string) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${path.dirname(process.execPath)}:${process.env.PATH}`,
    CLAUDE_PROJECT_DIR: projectDir,
    STUB_CLI_EXIT: String(exit),
    STUB_CLI_LOG: stubLog,
    BASH_ENV: '',
    ENV: '',
  };
  return spawnSync('bash', [scripts[writer] as string, command], { cwd: dir, encoding: 'utf8', timeout: 20_000, env });
}

describe.each(['init', 'updated', 'template'])('%s guard: the shell shim maps the helper exit code', (writer) => {
  it('exit 2 refuses, with the helper text on stderr', () => {
    const result = runShim(writer, 'gh pr edit 12 --body new', 2);
    expect(result.status, result.stderr).toBe(2);
    expect(result.stderr).toContain('(PR description route)');
    expect(result.stderr).toContain('github_update_pull_request');
  });

  it('exit 0 allows (allow and allow-recorded)', () => {
    const result = runShim(writer, 'gh pr edit 12 --body new', 0);
    expect(result.stderr).not.toContain('(PR description route)');
    expect(result.status, result.stderr).toBe(0);
  });

  it('any other exit allows (a crash is never a refusal)', () => {
    for (const code of [1, 3, 4, 124]) {
      const result = runShim(writer, 'gh pr edit 12 --body new', code);
      expect(result.status, `${code}: ${result.stderr}`).toBe(0);
    }
  });

  it('hands the helper the command on stdin and the state directory as an argument', () => {
    fs.writeFileSync(stubLog, '');
    runShim(writer, 'gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json', 0);
    const calls = fs.readFileSync(stubLog, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(calls).toHaveLength(1);
    expect(calls[0].stdin).toBe('gh api -X PATCH repos/JKHeadley/instar/pulls/12 --input p.json');
    expect(calls[0].argv).toEqual(['--instar-dir', path.join(homes[writer] as string, '.instar')]);
  });

  it('never runs the helper for a command that is not a candidate', () => {
    fs.writeFileSync(stubLog, '');
    expect(runShim(writer, 'ls -la', 2).status).toBe(0);
    expect(runShim(writer, 'gh pr view 12', 2).status).toBe(0);
    expect(fs.readFileSync(stubLog, 'utf8')).toBe('');
  });
});

describe('the shell shim without a helper', () => {
  it('allows and leaves a helper-unavailable line', () => {
    const project = path.join(dir, 'no-helper');
    fs.mkdirSync(path.join(project, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(project, '.instar', 'config.json'), JSON.stringify({ safety: { level: 1 }, github: { prDescriptionGuard: { enabled: true } } }));
    const result = runShim('template', 'gh pr edit 12 --body new', 2, project);
    expect(result.status, result.stderr).toBe(0);
    const log = fs.readFileSync(path.join(project, '.instar', 'logs', 'pr-description-guard.jsonl'), 'utf8');
    expect(log).toContain('"event":"helper-unavailable"');
  });
});

describe('PR description guard: holds at every safety level', () => {
  it('the shim sits before the safety-level branch, so level 2 still refuses', () => {
    // The updated fixture is configured at safety level 2.
    expect(runShim('updated', 'gh pr edit 12 --body new', 2).status).toBe(2);
  });
});

describe('PR description guard: writer parity', () => {
  it('the template carries the shared shim byte for byte, once', () => {
    const template = fs.readFileSync(TEMPLATE, 'utf8');
    expect(template.split(PR_DESCRIPTION_GUARD).length - 1).toBe(1);
  });

  it('init and the migrator interpolate the shared shim exactly once', () => {
    const init = fs.readFileSync(path.join(ROOT, 'src/commands/init.ts'), 'utf8');
    const migratorSource = fs.readFileSync(path.join(ROOT, 'src/core/PostUpdateMigrator.ts'), 'utf8');
    expect(init.split('${PR_DESCRIPTION_GUARD}').length - 1).toBe(1);
    expect(migratorSource.split('${PR_DESCRIPTION_GUARD}').length - 1).toBe(1);
  });

  it('the installed copies from init and from an update both carry it', () => {
    for (const writer of ['init', 'updated']) {
      const installed = fs.readFileSync(scripts[writer] as string, 'utf8');
      expect(installed.split(PR_DESCRIPTION_GUARD).length - 1, writer).toBe(1);
    }
  });

  it('the shared text is safe to interpolate into a template literal', () => {
    expect(PR_DESCRIPTION_GUARD).not.toContain(String.fromCharCode(96));
    expect(PR_DESCRIPTION_GUARD).not.toContain('${');
  });

  it('the shim holds no decision and no readiness file: it only maps the helper exit code', () => {
    expect(PR_DESCRIPTION_GUARD).not.toContain('python3');
    expect(PR_DESCRIPTION_GUARD).not.toContain('pr-description-guard-readiness.json');
    expect(PR_DESCRIPTION_GUARD).toContain('prDescriptionGuardCli.js');
  });

  it('keeps the fallback list in one constant', () => {
    expect(PR_DESCRIPTION_FALLBACK_REPOS).toEqual([INSTAR]);
  });
});
