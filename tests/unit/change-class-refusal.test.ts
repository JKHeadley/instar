import { describe, it, expect } from 'vitest';
import { changeClassRefusal, makeClient, RateLimitError, CUTOVER, ADVISORY_END } from '../../scripts/lib/change-class-github.mjs';
import { isGroupPromotion, parseGroupMembers, buildMergeBody } from '../../scripts/lib/change-class.mjs';

const repo = 'JKHeadley/instar';
const b64 = (s: string) => ({ encoding: 'base64', content: Buffer.from(s).toString('base64') });
function world({ body = '', files = [{ filename: 'src/a.ts' }], created = '2026-12-20T00:00:00Z', labels = {} as Record<number, unknown[]>, over = {} as Record<string, unknown> } = {}) {
  const rest: Record<string, unknown> = {
    [`repos/${repo}/pulls/10`]: { number: 10, body, head: { sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }, base: { ref: 'main' }, user: { login: 'EchoOfDawn' }, labels: [], created_at: created },
    [`repos/${repo}/commits/main`]: { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    [`repos/${repo}/pulls/10/files?per_page=100&page=1`]: files,
    [`repos/${repo}/contents/package.json?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`]: b64('{"files":["dist","src/templates"]}'),
    [`repos/${repo}/contents/package.json?ref=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`]: b64('{"files":["dist"]}'),
    [`repos/${repo}/contents/docs/STANDARDS-REGISTRY.md?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`]: b64('# R\n'),
    [`repos/${repo}/pulls/10/commits?per_page=100`]: [{ sha: 'c1' }],
    [`repos/${repo}/commits/c1/pulls?per_page=100`]: [{ number: 10, state: 'open', user: { login: 'EchoOfDawn' } }, { number: 11, state: 'open', user: { login: 'EchoOfDawn' } }],
    ...over,
  };
  const transport = (args: string[]) => {
    if (args[1] === 'graphql') {
      const num = Number(args.find((a) => a.startsWith('number='))!.split('=')[1]);
      const nodes = (labels[num] ?? []) as unknown[];
      return JSON.stringify({ data: { repository: { pullRequest: { timelineItems: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } } } } });
    }
    const v = rest[args[1]];
    if (v instanceof Error) throw v;
    if (v === undefined) { const e: any = new Error('HTTP 404'); e.notFound = true; throw e; }
    return JSON.stringify(v);
  };
  return makeClient(transport);
}
const measured = { status: 'measured', added: [], left: [], base: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' };
const now = new Date('2026-12-30T00:00:00Z');
const run = (client: ReturnType<typeof makeClient>, set: unknown = measured, extra = {}) =>
  changeClassRefusal({ repo, pr: 10, set, allowedLogins: ['EchoOfDawn'], client, now, ...extra });

describe('changeClassRefusal (spec §2)', () => {
  it('leaves another repository untouched', () => {
    expect(changeClassRefusal({ repo: 'someone/else', pr: 1 })).toBeNull();
  });
  it('a docs-only PR needs no line', () => {
    expect(run(world({ files: [{ filename: 'docs/a.md' }] }))).toMatchObject({ pass: true, record: { measurement: 'not-required' } });
  });
  it('a version-only package.json change needs no line; any other change does', () => {
    const v = [{ filename: 'package.json', patch: '@@\n-  "version": "1",\n+  "version": "2",' }];
    expect(run(world({ files: v }))).toMatchObject({ pass: true, record: { measurement: 'not-required' } });
    const o = [{ filename: 'package.json', patch: '@@\n+  "postinstall": "x",' }];
    expect(run(world({ files: o }))).toMatchObject({ result: 'refused:change-class-policy' });
  });
  it('main adding a folder to files after the branch point makes the PR file in it need a line', () => {
    expect(run(world({ files: [{ filename: 'src/templates/x.md' }] })).result).toBe('refused:change-class-policy');
  });
  it('a shipped change with no line is a policy refusal naming why it was required', () => {
    expect(run(world())).toMatchObject({ result: 'refused:change-class-policy', reason: expect.stringMatching(/no Change class.*src\/a\.ts/) });
  });
  it('a PR created before cutover gets the line as advisory until the advisory end', () => {
    const day = 86_400_000;
    const before = new Date(Date.parse(CUTOVER) - day).toISOString();
    const c = world({ created: before });
    expect(changeClassRefusal({ repo, pr: 10, set: measured, client: c, now: new Date(Date.parse(ADVISORY_END) - day) })).toMatchObject({ pass: true, advisory: expect.any(String) });
    const late = world({ created: before });
    expect(changeClassRefusal({ repo, pr: 10, set: measured, client: late, now: new Date(Date.parse(ADVISORY_END) + day) }).result).toBe('refused:change-class-policy');
    const after = world({ created: new Date(Date.parse(CUTOVER) + day).toISOString() });
    expect(changeClassRefusal({ repo, pr: 10, set: measured, client: after, now: new Date(Date.parse(ADVISORY_END) - day) }).result).toBe('refused:change-class-policy');
  });
  it('a measured correction with an unchanged set passes and returns the record', () => {
    const r = run(world({ body: 'Change class: correction — corrects: fb-1 — surface: the list' }));
    expect(r).toMatchObject({ pass: true, record: { measurement: 'measured', head: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', base: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', challenge: { state: 'none' } } });
  });
  it('a correction is refused when a sibling PR sharing a commit is challenged, with the time', () => {
    const c = world({ body: 'Change class: correction — corrects: fb-1 — surface: x', labels: { 11: [{ createdAt: '2026-11-28T08:00:00Z', label: { name: 'class-challenged' } }] } });
    expect(run(c)).toMatchObject({ result: 'refused:change-class-policy', reason: expect.stringMatching(/2026-11-28T08:00:00Z on #11/) });
  });
  it('a missing Local Verify record counts as unmeasurable and refuses a correction', () => {
    expect(run(world({ body: 'Change class: correction — corrects: fb-1 — surface: x' }), null).result).toBe('refused:change-class-policy');
  });
  it('a rate limit anywhere is deferred:rate-limited', () => {
    const c = world({ over: { [`repos/${repo}/commits/main`]: new RateLimitError('API rate limit exceeded') } });
    expect(run(c).result).toBe('deferred:rate-limited');
  });
  it('a read failure on the commit lookups is transient', () => {
    const c = world({ body: 'Change class: correction — corrects: fb-1 — surface: x', over: { [`repos/${repo}/commits/c1/pulls?per_page=100`]: new Error('HTTP 502') } });
    expect(run(c).result).toBe('refused:change-class-transient');
  });
  it('3,000 or more files is a policy refusal', () => {
    const page = Array.from({ length: 100 }, (_, i) => ({ filename: `src/f${i}.ts` }));
    const over: Record<string, unknown> = {};
    for (let p = 1; p <= 30; p++) over[`repos/${repo}/pulls/10/files?per_page=100&page=${p}`] = page;
    expect(run(world({ over }))).toMatchObject({ result: 'refused:change-class-policy', reason: expect.stringMatching(/3,000/) });
  });
});

describe('the reviewed line is the merged line (spec §1)', () => {
  const line = 'Change class: correction — corrects: fb-1 — surface: the list';
  const withArtifact = (field: string | null) => world({
    body: line,
    files: [{ filename: 'src/a.ts' }, { filename: 'upgrades/side-effects/x.md' }],
    over: field === null
      ? { ['repos/' + repo + '/contents/upgrades/side-effects/x.md?ref=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']: new Error('HTTP 502') }
      : { ['repos/' + repo + '/contents/upgrades/side-effects/x.md?ref=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']: b64('# Side-Effects\n**Change class:** ' + field + '\n') },
  });
  it('passes when the artifact carries the same line', () => {
    expect(run(withArtifact('`' + line + '`'))).toMatchObject({ pass: true });
  });
  it('refuses when the artifact carries a different line', () => {
    expect(run(withArtifact('`Change class: no-behaviour-change — tidy`'))).toMatchObject({ result: 'refused:change-class-policy', reason: expect.stringMatching(/differs from the one in upgrades\/side-effects\/x\.md/) });
  });
  it('ignores the template placeholder', () => {
    expect(run(withArtifact('`[the exact line the PR body will carry]`'))).toMatchObject({ pass: true });
  });
  it('an unreadable artifact is transient', () => {
    expect(run(withArtifact(null)).result).toBe('refused:change-class-transient');
  });
});

describe('second-pass findings (renames, minor reads)', () => {
  it('a rename moving shipped code out of src/ still needs a line (finding 3)', () => {
    expect(run(world({ files: [{ filename: 'docs/x.ts', previous_filename: 'src/x.ts' } as never] })).result).toBe('refused:change-class-policy');
  });
  it('an internal-tool correction with an unreadable registry is transient, not policy', () => {
    const unreadable = world({ body: 'Change class: correction — corrects: CMT-1 — surface: internal: safe-merge', over: { ['repos/' + repo + '/contents/docs/STANDARDS-REGISTRY.md?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb']: new Error('HTTP 502') } });
    expect(run(unreadable).result).toBe('refused:change-class-transient');
    // Readable but without the marker: the ordinary policy refusal.
    expect(run(world({ body: 'Change class: correction — corrects: CMT-1 — surface: internal: safe-merge' })).result).toBe('refused:change-class-policy');
  });
});

describe('group promotions (Chief of Staff ruling 2026-12-04: change class cannot block a green group)', () => {
  const HEAD = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const sixty = Array.from({ length: 60 }, (_, i) => ({ sha: `c${i}` }));
  const groupView = (body: string, ref = 'verify/group-20261204-01') => ({ number: 10, body, head: { sha: HEAD, ref, repo: { full_name: repo } }, base: { ref: 'main' }, user: { login: 'EchoOfDawn' }, labels: [], created_at: '2026-12-20T00:00:00Z' });
  const members = {
    [`repos/${repo}/pulls/21`]: { number: 21, body: 'Change class: correction — corrects: fb-1 — surface: the list' },
    [`repos/${repo}/pulls/22`]: { number: 22, body: 'no line here' },
  };

  it('the predicate: an exact group head onto main only', () => {
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-01', baseRef: 'main' })).toBe(true);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-123', baseRef: 'main' })).toBe(true);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-02-r4', baseRef: 'main' })).toBe(true);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-03-staged', baseRef: 'main' })).toBe(true);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-01-', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-01/x', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'verify/group-x', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-01', baseRef: 'release' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'echo/group-aware-change-class', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'verify/group-20261204-1', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({ headRef: 'xverify/group-20261204-01', baseRef: 'main' })).toBe(false);
    expect(isGroupPromotion({})).toBe(false);
  });

  it('member numbers come from list lines and a Members: line, deduplicated, without the group itself', () => {
    expect(parseGroupMembers('Group\n- #21 first\n* #22\nMembers: #23, #21, #10\n#99 prose', { self: 10 })).toEqual({ members: [21, 22, 23], truncated: false });
    const many = Array.from({ length: 30 }, (_, i) => `- #${i + 100}`).join('\n');
    expect(parseGroupMembers(many)).toMatchObject({ truncated: true, members: expect.any(Array) });
    expect(parseGroupMembers(many).members).toHaveLength(25);
  });

  it('a group head with no declaration and more than 50 commits passes, warn-only per member', () => {
    const c = world({ over: { [`repos/${repo}/pulls/10`]: groupView('Members: #21, #22\n- #23'), [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty, ...members } });
    const r = run(c);
    expect(r).toMatchObject({ pass: true, group: true, record: { head: HEAD, line: null } });
    expect(r.changeClass).toEqual({ mode: 'group-warn-owed', members: [
      { pr: 21, declared: 'correction', verdict: 'ok', reason: 'Change class: correction — corrects: fb-1 — surface: the list' },
      { pr: 22, declared: null, verdict: 'owed', reason: expect.stringMatching(/no Change class/) },
      { pr: 23, declared: null, verdict: 'owed', reason: expect.stringMatching(/could not read the member PR/) },
    ] });
    const body = buildMergeBody(r.record);
    expect(body).toMatch(/^Member #21 change class: correction\nMember #22 change class: owed\nMember #23 change class: owed\n\nChange-Class: none/);
  });

  it('a group landing keeps the co-author lines of its own commits, and a failed read lands without them', () => {
    const commits = `repos/${repo}/pulls/10/commits?per_page=100`;
    const named = [{ sha: 'c1', commit: { message: 'fix: x\n\nCo-authored-by: Outside Author <outside@example.com>' } }];
    const kept = run(world({ over: { [`repos/${repo}/pulls/10`]: groupView(''), [commits]: named } }));
    expect(buildMergeBody(kept.record)).toMatch(/^Change-Class: none[^]*\nSwitched-Off-Left: unmeasured\nCo-authored-by: Outside Author <outside@example\.com>$/);
    for (const error of [new Error('HTTP 502'), new RateLimitError('API rate limit exceeded')]) {
      const lost = run(world({ over: { [`repos/${repo}/pulls/10`]: groupView(''), [commits]: error } }));
      expect(lost).toMatchObject({ pass: true, group: true, record: { coAuthoredBy: [] } });
    }
  });

  it('refs passed by the caller mark a group before any read, so a failed read is still no refusal', () => {
    const c = world({ over: { [`repos/${repo}/pulls/10`]: new Error('HTTP 502') } });
    const r = run(c, measured, { headRef: 'verify/group-20261204-02', baseRef: 'main', headAuthor: 'EchoOfDawn', isCrossRepository: false });
    expect(r).toMatchObject({ pass: true, group: true, changeClass: { mode: 'group-warn-owed', members: [] } });
  });

  it('a group branch name alone is not a group: a fork or an unlisted author is judged as an ordinary PR', () => {
    const fork = world({ over: { [`repos/${repo}/pulls/10`]: { ...groupView(''), head: { sha: HEAD, ref: 'verify/group-20261204-01', repo: { full_name: 'someone/instar' } } }, [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty } });
    expect(run(fork).result).toBe('refused:change-class-policy');
    const stranger = world({ over: { [`repos/${repo}/pulls/10`]: { ...groupView(''), user: { login: 'someone' } }, [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty } });
    expect(run(stranger).result).toBe('refused:change-class-policy');
    // The caller's refs alone do not mark a group either: without same-repo and author proof the PR is read.
    const refsOnly = world({ over: { [`repos/${repo}/pulls/10`]: { ...groupView(''), user: { login: 'someone' } }, [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty } });
    expect(run(refsOnly, measured, { headRef: 'verify/group-20261204-01', baseRef: 'main', headAuthor: 'someone', isCrossRepository: false }).result).toBe('refused:change-class-policy');
    expect(run(refsOnly, measured, { headRef: 'verify/group-20261204-01', baseRef: 'main', headAuthor: 'EchoOfDawn', isCrossRepository: true }).result).toBe('refused:change-class-policy');
  });

  it('a rate limit on a member read marks it and the rest owed, never a refusal', () => {
    const c = world({ over: { [`repos/${repo}/pulls/10`]: groupView('- #21\n- #22'), [`repos/${repo}/pulls/21`]: new RateLimitError('API rate limit exceeded') } });
    const r = run(c);
    expect(r.pass).toBe(true);
    expect(r.changeClass.members.map((m: { verdict: string }) => m.verdict)).toEqual(['owed', 'owed']);
  });

  it('an ordinary PR is unchanged: no declaration is still refused, more than 50 commits still refused', () => {
    expect(run(world({ over: { [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty } })).result).toBe('refused:change-class-policy');
    const declared = world({ body: 'Change class: correction — corrects: fb-1 — surface: x', over: { [`repos/${repo}/pulls/10/commits?per_page=100`]: sixty } });
    expect(run(declared)).toMatchObject({ result: 'refused:change-class-policy', reason: expect.stringMatching(/more than 50 commits/) });
    // A group-looking head onto another base is ordinary too.
    const otherBase = world({ over: { [`repos/${repo}/pulls/10`]: { ...groupView(''), base: { ref: 'release' } }, [`repos/${repo}/commits/release`]: { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' } } });
    expect(run(otherBase).result).toBe('refused:change-class-policy');
  });

  it('an ordinary merge body is byte-identical with no group members', () => {
    const rec = { line: 'Change class: no-behaviour-change — docs', rule: 'r', verdict: 'pass', measurement: 'not-required', head: HEAD };
    expect(buildMergeBody(rec)).toBe(buildMergeBody({ ...rec, groupMembers: [] }));
    expect(buildMergeBody(rec).startsWith('Change-Class:')).toBe(true);
  });
});
