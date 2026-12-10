/** The default open-PR list must only ever claim a COMPLETE list, or callers misread absence as closed. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildDefaultServiceSeams } from '../../../src/localVerify/serviceSeams.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

describe('listOpenPrs default seam', () => {
  let bin: string;
  beforeEach(() => { bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-gh-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(bin, { recursive: true, force: true, operation: 'tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts:cleanup' }); });

  const seamsWithGh = (body: string) => {
    fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    return buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => ({ ...process.env, PATH: `${bin}:${process.env.PATH}` }) });
  };

  it('returns the open PR numbers from one list call', async () => {
    const log = path.join(bin, 'args');
    const seams = seamsWithGh(`echo "$@" >> "${log}"\necho '[{"number":3},{"number":7}]'`);
    expect([...(await seams.listOpenPrs!())!].sort()).toEqual([3, 7]);
    const calls = fs.readFileSync(log, 'utf-8').trim().split('\n');
    expect(calls).toHaveLength(1);
    // Without --limit, gh stops at 30 rows and every later open PR would read as closed.
    expect(calls[0]).toContain('pr list --repo o/r --state open --limit 1000 --json number');
  });

  it('accepts exactly one GitHub squash association with precise repository, ref, and merge SHA', async () => {
    const sha = 'a'.repeat(40);
    const row = { pr: 7, mergedAt: '2026-12-07T20:42:12Z', merge: sha, head: 'b'.repeat(40), base: 'main', repo: 'o/r' };
    const read = (rows: unknown[]) => seamsWithGh(`echo '${JSON.stringify(rows)}'`).squashLanding!(sha);
    expect(await read([row])).toEqual({ pr: 7, headSha: row.head });
    expect(await read([row, { ...row, pr: 8 }])).toBeNull();
    expect(await read([{ ...row, repo: 'o/other' }])).toBeNull();
    expect(await read([{ ...row, merge: 'c'.repeat(40) }])).toBeNull();
    expect(await read([{ ...row, mergedAt: null }])).toBeNull();
  });

  it('compares audit subtree objects and refuses incomplete tree reads', async () => {
    const base = 'a'.repeat(40);
    const landed = 'b'.repeat(40);
    const baseTree = 'e'.repeat(40);
    const landedTree = 'f'.repeat(40);
    const entries = [
      'docs/audits', 'docs/STANDARDS-REGISTRY.md', 'scripts/write-audit-convergence.mjs',
      'scripts/audit-secret-patterns.mjs', 'scripts/standards-registry-article-core.mjs', 'tests/unit/audit-convergence-reports.test.ts',
    ].map((name) => ({ path: name, mode: name === 'docs/audits' ? '040000' : '100644', sha: 'c'.repeat(40) }));
    const source = { sha: baseTree, truncated: false, entries };
    const result = { ...source, sha: landedTree };
    const check = (other: typeof result, landedCommit = { sha: landed, tree: landedTree }) => seamsWithGh(
      `case "$2" in
        */git/commits/${base}) echo '${JSON.stringify({ sha: base, tree: baseTree })}' ;;
        */git/commits/${landed}) echo '${JSON.stringify(landedCommit)}' ;;
        */git/trees/${baseTree}?recursive=1) echo '${JSON.stringify(source)}' ;;
        */git/trees/${landedTree}?recursive=1) echo '${JSON.stringify(other)}' ;;
        *) exit 1 ;;
      esac`,
    ).squashAuditInputsUnchanged!(base, landed);
    expect(await check(result)).toBe(true);
    expect(await check({ ...result, entries: [{ ...source.entries[0], sha: 'd'.repeat(40) }, ...entries.slice(1)] })).toBe(false);
    expect(await check({ ...result, truncated: true })).toBe(false);
    expect(await check({ ...result, entries: [] })).toBe(false);
    expect(await check({ ...result, sha: landed })).toBe(false);
    expect(await check(result, { sha: base, tree: landedTree })).toBe(false);
    expect(await check(result, { sha: landed, tree: 'invalid' })).toBe(false);
  });

  it('returns an empty set when nothing is open: a complete answer, not a failure', async () => {
    expect((await seamsWithGh(`echo '[]'`).listOpenPrs!())!.size).toBe(0);
  });

  it('refuses a full page, which may be cut short', async () => {
    const rows = Array.from({ length: 1000 }, (_, n) => ({ number: n + 1 }));
    const file = path.join(bin, 'rows.json');
    fs.writeFileSync(file, JSON.stringify(rows));
    expect(await seamsWithGh(`cat "${file}"`).listOpenPrs!()).toBeNull();
  });

  it.each([['a failed call', 'exit 1'], ['unparseable output', 'echo nope'], ['a non-list answer', `echo '{"number":1}'`], ['a row without a number', `echo '[{"title":"x"}]'`]])(
    'returns null for %s', async (_label, body) => {
      expect(await seamsWithGh(body).listOpenPrs!()).toBeNull();
    });

  it.each([false, true])('reads later PR file pages and rejects a moved head (%s)', async (moved) => {
    const head = 'a'.repeat(40);
    const files = Array.from({ length: 100 }, (_, index) => ({ path: `tests/${index}.test.ts` }));
    const first = path.join(bin, 'first.json');
    const pages = path.join(bin, 'pages.jsonl');
    const last = { path: 'upgrades/next/fragment.md' };
    fs.writeFileSync(first, JSON.stringify({ headRefOid: head, baseRefName: 'main', files }));
    fs.writeFileSync(pages, [...files, last].map((file) => JSON.stringify(file)).join('\n'));
    const current = JSON.stringify({ headRefOid: moved ? 'b'.repeat(40) : head, baseRefName: 'main' });
    const seams = seamsWithGh(`case "$1:$*" in
      api:*) cat "${pages}";;
      *title,body,files,labels*) cat "${first}";;
      *) echo '${current}';;
    esac`);
    const view = await seams.prView(7);
    if (moved) expect(view).toBeNull();
    else expect(view?.files).toEqual([...files, last]);
  });

  it('returns null when no GitHub environment is available', async () => {
    const seams = buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => null });
    expect(await seams.listOpenPrs!()).toBeNull();
  });
});
