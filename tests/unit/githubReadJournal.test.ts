import { describe, it, expect } from 'vitest';
import {
  classifyGitHubFailure, githubCallLabel, GitHubReadJournal, journaledGhExec, journaledGhRunner,
} from '../../src/monitoring/githubReadJournal.js';
import { mergeFailureCategory } from '../../src/monitoring/MergeRunner.js';

function journal() {
  let t = 1_000;
  const lines: Array<Record<string, unknown>> = [];
  const j = new GitHubReadJournal('merge-watcher', { now: () => t, audit: (e) => { lines.push(e); } });
  return { j, lines, advance: (ms: number) => { t += ms; }, now: () => t };
}

describe('classifyGitHubFailure: a fixed category, never the text', () => {
  it.each([
    ['', { timedOut: true }, 'network-timeout'],
    ['dial tcp: i/o timeout', {}, 'network-timeout'],
    ['net/http: TLS handshake timeout', {}, 'network-timeout'],
    ['connect ETIMEDOUT 140.82.112.6:443', {}, 'network-timeout'],
    ['connect ECONNREFUSED 127.0.0.1:443', {}, 'network-refused'],
    ['could not resolve host: api.github.com', {}, 'network-refused'],
    ['getaddrinfo EAI_AGAIN api.github.com', {}, 'network-refused'],
    ['HTTP 403: API rate limit exceeded for installation', {}, 'rate-limited'],
    ['You have exceeded a secondary rate limit', {}, 'rate-limited'],
    ['HTTP 429', {}, 'rate-limited'],
    ['HTTP 401: Bad credentials', {}, 'auth-refused'],
    ['HTTP 403: Resource not accessible by integration', {}, 'auth-refused'],
    ['no explicit GitHub identity', {}, 'no-identity'],
    ['github-auth-unavailable', {}, 'no-identity'],
    ['HTTP 404: Not Found (https://api.github.com/repos/o/r/contents/x)', {}, 'not-found'],
    ['GraphQL: Could not resolve to a PullRequest with the number of 9.', {}, 'not-found'],
    ['Pull request is not mergeable: the merge commit cannot be cleanly created', {}, 'conflict'],
    ['HTTP 409: Base branch was modified', {}, 'conflict'],
    ['HTTP 502: Bad Gateway', {}, 'server-error'],
    ['', { status: 503 }, 'server-error'],
    ['something else went wrong', {}, 'unclassified'],
  ] as const)('%s → %s', (text, opts, want) => {
    expect(classifyGitHubFailure(text, opts)).toBe(want);
  });

  it('a non-string is unclassified, never thrown on', () => {
    expect(classifyGitHubFailure(undefined)).toBe('unclassified');
    expect(classifyGitHubFailure({ message: 'x' })).toBe('unclassified');
  });
});

describe('githubCallLabel: short, with no numbers, hashes, owners or queries', () => {
  it('names the call kind only', () => {
    expect(githubCallLabel(['pr', 'view', '4707', '--repo', 'JKHeadley/instar', '--json', 'state'])).toBe('pr view');
    expect(githubCallLabel(['api', 'repos/JKHeadley/instar/rules/branches/main?per_page=100', '--paginate', '--slurp'])).toBe('api rules/branches/main');
    expect(githubCallLabel(['api', `repos/JKHeadley/instar/commits/${'a'.repeat(40)}/status?per_page=100`])).toBe('api commits/:sha/status');
    expect(githubCallLabel(['api', 'repos/JKHeadley/instar/rulesets/1234567'])).toBe('api rulesets/:n');
    expect(githubCallLabel(['api', '-X', 'POST', 'repos/o/r/statuses/abcdef1234567'])).toBe('api statuses/:sha');
    expect(githubCallLabel([])).toBe('gh');
    expect(githubCallLabel(['api', 'user', '--jq', '.login'])).toBe('api user');
    expect(githubCallLabel(['api', 'graphql', '-f', 'query=x'])).toBe('api graphql');
  });

  it('a file path under contents/ (change-controlled text) never reaches the label', () => {
    const label = githubCallLabel(['api', 'repos/o/r/contents/.instar/instar-dev-traces/PRIVATE-MARKER-7f3a.json?ref=abc', '--jq', '.content']);
    expect(label).toBe('api contents');
    expect(label).not.toContain('PRIVATE-MARKER');
  });
});

describe('GitHubReadJournal', () => {
  it('a failure leaves a line with category, elapsed time and attempt; the next success leaves a recovered line', () => {
    const { j, lines, advance } = journal();
    j.failed('pr view', 'network-timeout', 30_000.4);
    advance(60_000);
    j.failed('pr view', 'network-timeout', 30_000);
    advance(5_000);
    j.succeeded('pr view', 812);
    expect(lines).toEqual([
      { event: 'github-call-failed', source: 'merge-watcher', call: 'pr view', category: 'network-timeout', elapsedMs: 30_000, attempt: 1 },
      { event: 'github-call-failed', source: 'merge-watcher', call: 'pr view', category: 'network-timeout', elapsedMs: 30_000, attempt: 2 },
      { event: 'github-call-recovered', source: 'merge-watcher', call: 'pr view', failures: 2, failingForMs: 65_000, elapsedMs: 812 },
    ]);
  });

  it('a success with no failure before it writes nothing', () => {
    const { j, lines } = journal();
    j.succeeded('pr view', 10);
    expect(lines).toEqual([]);
    expect(j.lastRecoveredAt()).toBeNull();
  });

  it('a call that stays broken is bounded: lines at failures 1, 2, 3, then each power of two', () => {
    const { j, lines } = journal();
    for (let i = 0; i < 20; i++) j.failed('api rules/branches/main', 'server-error', 5);
    expect(lines.map((l) => l.attempt)).toEqual([1, 2, 3, 4, 8, 16]);
  });

  it('streaks are per call, and lastRecoveredAt is the latest recovery of any call', () => {
    const { j, lines, advance, now } = journal();
    j.failed('pr view', 'network-refused', 1);
    j.failed('api branches/main', 'network-refused', 1);
    advance(1_000);
    j.succeeded('api branches/main', 1);
    expect(j.lastRecoveredAt()).toBe(now());
    expect(lines.filter((l) => l.event === 'github-call-recovered').map((l) => l.call)).toEqual(['api branches/main']);
    j.failed('pr view', 'network-refused', 1);
    expect(lines.at(-1)).toMatchObject({ call: 'pr view', attempt: 2 });
  });

  it('a throwing audit never reaches the caller', () => {
    const j = new GitHubReadJournal('x', { now: () => 0, audit: () => { throw new Error('disk full'); } });
    expect(() => j.failed('pr view', 'unclassified', 1)).not.toThrow();
  });
});

describe('journaledGhExec / journaledGhRunner: same answer, plus the line', () => {
  it('exec: answers unchanged; a non-zero exit is classified from stderr, a timeout from the kill flag', async () => {
    const { j, lines, advance, now } = journal();
    const answers = [
      { code: 1, stdout: '', stderr: 'HTTP 502: Bad Gateway' },
      { code: 1, stdout: '', stderr: '', timedOut: true as const },
      { code: 0, stdout: '{"state":"OPEN"}', stderr: '' },
    ];
    const exec = journaledGhExec(async () => { advance(250); return answers.shift()!; }, j, now);
    expect(await exec(['pr', 'view', '1'])).toEqual({ code: 1, stdout: '', stderr: 'HTTP 502: Bad Gateway' });
    await exec(['pr', 'view', '2']);
    expect(await exec(['pr', 'view', '3'])).toEqual({ code: 0, stdout: '{"state":"OPEN"}', stderr: '' });
    expect(lines.map((l) => [l.event, l.category ?? null, l.elapsedMs])).toEqual([
      ['github-call-failed', 'server-error', 250],
      ['github-call-failed', 'network-timeout', 250],
      ['github-call-recovered', null, 250],
    ]);
  });

  it('exec: a throw is journaled and rethrown', async () => {
    const { j, lines, now } = journal();
    const exec = journaledGhExec(async () => { throw new Error('spawn gh ENOENT'); }, j, now);
    await expect(exec(['pr', 'list'])).rejects.toThrow('spawn gh ENOENT');
    expect(lines).toEqual([expect.objectContaining({ event: 'github-call-failed', call: 'pr list', category: 'unclassified', attempt: 1 })]);
  });

  it('runner: ok/not-ok answers unchanged; status and timeout feed the category', async () => {
    const { j, lines, now } = journal();
    const answers = [
      { ok: false as const, status: 429, stderr: '' },
      { ok: false as const, status: null, stderr: '', timedOut: true as const },
      { ok: true as const, stdout: '[]' },
    ];
    const gh = journaledGhRunner(async () => answers.shift()!, j, now);
    expect(await gh(['api', 'repos/o/r/branches/main'])).toEqual({ ok: false, status: 429, stderr: '' });
    await gh(['api', 'repos/o/r/branches/main']);
    expect(await gh(['api', 'repos/o/r/branches/main'])).toEqual({ ok: true, stdout: '[]' });
    expect(lines.map((l) => [l.event, l.call, l.category ?? l.failures])).toEqual([
      ['github-call-failed', 'api branches/main', 'rate-limited'],
      ['github-call-failed', 'api branches/main', 'network-timeout'],
      ['github-call-recovered', 'api branches/main', 2],
    ]);
  });
});

describe('mergeFailureCategory: a fixed category for an attempt that did not merge or arm', () => {
  const line = (o: Record<string, unknown>) => `progress\nsafe-merge-result: ${JSON.stringify(o)}\n`;
  it('none for merged, armed, already-merged and closed', () => {
    for (const outcome of ['merged', 'armed', 'already-merged', 'closed']) expect(mergeFailureCategory(outcome, { stdout: '', stderr: '' })).toBeNull();
  });
  it('a deadline kill is merge-deadline', () => {
    expect(mergeFailureCategory('refused:checks-timeout', { stdout: '', stderr: '', deadlineKilled: true })).toBe('merge-deadline');
  });
  it('a result line with a detail is classified from it', () => {
    expect(mergeFailureCategory('refused:contexts-unverifiable', { stdout: line({ result: 'refused:contexts-unverifiable', detail: 'gh api exited 1: connect ETIMEDOUT' }), stderr: '' })).toBe('network-timeout');
    expect(mergeFailureCategory('error:pr-unreadable', { stdout: line({ result: 'error:pr-unreadable', detail: 'HTTP 502' }), stderr: '' })).toBe('server-error');
  });
  it('the merge command\'s own failure is classified from the tail of stderr', () => {
    expect(mergeFailureCategory('refused-or-error:merge-command-failed', { stdout: line({ result: 'refused-or-error:merge-command-failed' }), stderr: 'x'.repeat(5000) + 'GraphQL: Base branch was modified. Review and try the merge again.' })).toBe('conflict');
  });
  it('another refusal is policy; another error is unclassified', () => {
    expect(mergeFailureCategory('refused:main-red', { stdout: line({ result: 'refused:main-red' }), stderr: '' })).toBe('policy');
    expect(mergeFailureCategory('deferred:rate-limited', { stdout: '', stderr: '' })).toBe('rate-limited');
    expect(mergeFailureCategory('error:no-result-line', { stdout: '', stderr: '' })).toBe('unclassified');
  });
});
