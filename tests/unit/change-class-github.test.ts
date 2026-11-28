import { describe, it, expect } from 'vitest';
import {
  makeClient, readLabelEvents, readChangeClassEvidence, packageJsonPatchVersionOnly, supersedesTargets, RateLimitError,
} from '../../scripts/lib/change-class-github.mjs';

type Resp = unknown | ((args: string[]) => unknown);
/** A fake `gh` transport: REST paths and GraphQL calls answered from a table. */
function fake(rest: Record<string, Resp>, labelPages: Record<number, Resp[]> = {}) {
  const calls: string[][] = [];
  const transport = (args: string[]) => {
    calls.push(args);
    if (args[1] === 'graphql') {
      const num = Number(args.find((a) => a.startsWith('number='))!.split('=')[1]);
      const after = args.find((a) => a.startsWith('after='))?.split('=')[1];
      const pages = labelPages[num] ?? [{ nodes: [], hasNext: false }];
      const idx = after ? Number(after) : 0;
      const p = pages[idx] as any;
      if (typeof p === 'function') return JSON.stringify(p(args));
      if (p?.raw) return JSON.stringify(p.raw);
      return JSON.stringify({ data: { repository: { pullRequest: { timelineItems: { pageInfo: { hasNextPage: p.hasNext, endCursor: String(idx + 1) }, nodes: p.nodes } } } } });
    }
    const path = args[1];
    const key = Object.keys(rest).find((k) => path === k || path.startsWith(k + '?') || path === k.split('?')[0] && k.includes('?') && path === k);
    const v = key !== undefined ? rest[key] : rest[path];
    if (v === undefined) { const e: any = new Error(`HTTP 404 Not Found: ${path}`); e.notFound = true; throw e; }
    if (v instanceof Error) throw v;
    return JSON.stringify(typeof v === 'function' ? (v as (a: string[]) => unknown)(args) : v);
  };
  return { transport, calls };
}
const label = (name: string, at = '2026-11-28T10:00:00Z') => ({ createdAt: at, label: { name } });

describe('readLabelEvents (spec §6)', () => {
  it('a challenge on page one settles it', () => {
    const { transport } = fake({}, { 5: [{ nodes: [label('bug'), label('class-challenged', '2026-11-28T09:00:00Z')], hasNext: true }] });
    expect(readLabelEvents(makeClient(transport), 'JKHeadley/instar', 5)).toEqual({ pr: 5, complete: true, challengedAt: '2026-11-28T09:00:00Z' });
  });
  it('three full pages with no challenge and a fourth outstanding is overCap, after exactly 3 requests', () => {
    const full = { nodes: [label('x')], hasNext: true };
    const { transport } = fake({}, { 5: [full, full, full, full] });
    const client = makeClient(transport);
    expect(readLabelEvents(client, 'JKHeadley/instar', 5)).toEqual({ pr: 5, complete: true, overCap: true });
    expect(client.requests).toBe(3);
  });
  it('a removed label still counts: its labeled event remains', () => {
    const { transport } = fake({}, { 5: [{ nodes: [label('class-challenged')], hasNext: false }] });
    expect(readLabelEvents(makeClient(transport), 'JKHeadley/instar', 5).challengedAt).toBeTruthy();
  });
  it('a failed page is incomplete; a GraphQL RATE_LIMITED error inside HTTP 200 is a rate limit', () => {
    const { transport } = fake({}, { 5: [{ raw: { errors: [{ type: 'FORBIDDEN', message: 'nope' }] } }] });
    expect(readLabelEvents(makeClient(transport), 'JKHeadley/instar', 5)).toEqual({ pr: 5, complete: false });
    const limited = fake({}, { 5: [{ raw: { data: null, errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] } }] });
    expect(() => readLabelEvents(makeClient(limited.transport), 'JKHeadley/instar', 5)).toThrow(RateLimitError);
  });
});

describe('helpers', () => {
  it('package.json patch: version only, or more', () => {
    expect(packageJsonPatchVersionOnly('@@ -2,1 +2,1 @@\n-  "version": "1.0.0",\n+  "version": "1.0.1",')).toBe(true);
    expect(packageJsonPatchVersionOnly('@@\n-  "version": "1",\n+  "version": "2",\n+  "bin": "x",')).toBe(false);
    expect(packageJsonPatchVersionOnly(undefined)).toBe(false);
  });
  it('Supersedes: lines', () => {
    expect(supersedesTargets('text\nSupersedes: #12\n  supersedes: #13 \nnot Supersedes: #14')).toEqual([12, 13]);
  });
});

describe('readChangeClassEvidence', () => {
  const repo = 'JKHeadley/instar';
  const base = (over: Record<string, Resp> = {}) => ({
    [`repos/${repo}/pulls/10`]: { number: 10, body: 'Change class: x\nSupersedes: #8', head: { sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }, base: { ref: 'main' }, user: { login: 'EchoOfDawn' }, labels: [], created_at: 't' },
    [`repos/${repo}/commits/main`]: { sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    [`repos/${repo}/pulls/10/files?per_page=100&page=1`]: [{ filename: 'src/a.ts' }],
    [`repos/${repo}/contents/package.json?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`]: { encoding: 'base64', content: Buffer.from('{"files":["dist","newdir"]}').toString('base64') },
    [`repos/${repo}/contents/package.json?ref=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`]: { encoding: 'base64', content: Buffer.from('{"files":["dist"]}').toString('base64') },
    [`repos/${repo}/contents/docs/STANDARDS-REGISTRY.md?ref=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`]: { encoding: 'base64', content: Buffer.from('# R').toString('base64') },
    [`repos/${repo}/pulls/10/commits?per_page=100`]: [{ sha: 'c1' }, { sha: 'c2' }],
    [`repos/${repo}/commits/c1/pulls?per_page=100`]: [{ number: 10, state: 'open', user: { login: 'EchoOfDawn' } }, { number: 11, state: 'open', user: { login: 'echoofdawn' } }, { number: 12, state: 'open', user: { login: 'stranger' } }],
    [`repos/${repo}/commits/c2/pulls?per_page=100`]: [{ number: 13, state: 'closed', user: { login: 'EchoOfDawn' } }],
    [`repos/${repo}/pulls/8`]: { number: 8, body: 'Supersedes: #7' },
    [`repos/${repo}/pulls/7`]: { number: 7, body: 'Supersedes: #8' },
    ...over,
  });
  it('follows open allowed-login siblings and the Supersedes chain transitively, and counts every request', () => {
    const { transport } = fake(base(), { 11: [{ nodes: [label('class-challenged', '2026-11-28T08:00:00Z')], hasNext: false }] });
    const ev = readChangeClassEvidence({ repo, pr: 10, allowedLogins: ['EchoOfDawn', 'JKHeadley'], client: makeClient(transport) });
    expect(ev.mainSha).toBe('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
    expect(ev.filesLists).toEqual({ main: ['dist', 'newdir'], head: ['dist'] });
    expect(ev.reads.supersedes).toEqual([{ pr: 8, status: 'ok' }, { pr: 7, status: 'ok' }]);
    expect(ev.reads.inheritedCount).toBe(3); // 11 (sibling), 8, 7; not 12 (stranger) or 13 (closed)
    expect(ev.reads.labels.find((l: { pr: number }) => l.pr === 11)).toMatchObject({ challengedAt: '2026-11-28T08:00:00Z' });
    expect(ev.requests).toBe(15); // 11 REST (pr, main, files page 1, 2 package.json, registry, commits, 2 commit lookups, 2 Supersedes targets) + 4 label reads (10, 11, 8, 7)
  });
  it('a missing Supersedes: target is recorded as missing, and labels are not read', () => {
    const t = base({ [`repos/${repo}/pulls/8`]: undefined as unknown as Resp });
    delete (t as Record<string, unknown>)[`repos/${repo}/pulls/8`];
    const { transport } = fake(t);
    const ev = readChangeClassEvidence({ repo, pr: 10, allowedLogins: ['EchoOfDawn'], client: makeClient(transport) });
    expect(ev.reads.supersedes).toEqual([{ pr: 8, status: 'missing' }]);
    expect(ev.reads.labels).toEqual([]);
  });
  it('a REST rate limit propagates as RateLimitError', () => {
    const { transport } = fake(base({ [`repos/${repo}/commits/main`]: new RateLimitError('API rate limit exceeded') }));
    expect(() => readChangeClassEvidence({ repo, pr: 10, client: makeClient(transport) })).toThrow(RateLimitError);
  });
  it('the current class-challenged label counts even with no event found', () => {
    const t = base();
    (t[`repos/${repo}/pulls/10`] as Record<string, unknown>).labels = [{ name: 'class-challenged' }];
    const { transport } = fake(t);
    const ev = readChangeClassEvidence({ repo, pr: 10, allowedLogins: [], client: makeClient(transport) });
    expect(ev.reads.labels[0]).toMatchObject({ pr: 10, challengedAt: expect.any(String) });
  });
});

describe('second-pass minor findings', () => {
  it('a dependency literally named "version" is not a version-only change', () => {
    expect(packageJsonPatchVersionOnly('@@\n-    "version": "1.0.0",\n+    "version": "2.0.0",')).toBe(false);
    expect(packageJsonPatchVersionOnly('@@\n-  "version": "1.0.0",\n+  "version": "1.0.1",')).toBe(true);
  });
  it('the Supersedes chain stops reading once it is past the inherited-PR cap', () => {
    const repo = 'JKHeadley/instar';
    const H = 'a'.repeat(40);
    const rest: Record<string, Resp> = {
      [`repos/${repo}/pulls/10`]: { number: 10, body: Array.from({ length: 40 }, (_, i) => `Supersedes: #${100 + i}`).join('\n'), head: { sha: H }, base: { ref: 'main' }, user: { login: 'x' }, labels: [] },
      [`repos/${repo}/commits/main`]: { sha: 'b'.repeat(40) },
      [`repos/${repo}/pulls/10/files?per_page=100&page=1`]: [{ filename: 'src/a.ts' }],
      [`repos/${repo}/pulls/10/commits?per_page=100`]: [],
    };
    for (let i = 0; i < 40; i++) rest[`repos/${repo}/pulls/${100 + i}`] = { number: 100 + i, body: '' };
    const { transport, calls } = fake(rest);
    const ev = readChangeClassEvidence({ repo, pr: 10, client: makeClient(transport) });
    const supersedeReads = calls.filter((c) => /\/pulls\/1\d\d$/.test(c[1] ?? '')).length;
    expect(supersedeReads).toBe(21);
    expect(ev.reads.inheritedCount).toBe(21);
  });
});
