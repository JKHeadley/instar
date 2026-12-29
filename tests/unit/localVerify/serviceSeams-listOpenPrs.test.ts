/** The default open-PR list must only ever claim a COMPLETE list, or callers misread absence as closed. */
import { MODEL_REFUSED } from '../../../src/localVerify/hostMain.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ChildProcess } from 'node:child_process';
import { buildDefaultServiceSeams, completionOutput } from '../../../src/localVerify/serviceSeams.js';
import { StackDependencies } from '../../../src/localVerify/stackDependency.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../../helpers/standInScript.js';

describe('completion command lifetime', () => {
  it.each(['exit-first', 'deadline-first'])('requires confirmed exit on %s with no output callback', async order => {
    vi.useFakeTimers();
    try {
      const child = new ChildProcess();
      let late!: (value: { stdout: string }) => void;
      const output = new Promise<{ stdout: string }>(resolve => { late = resolve; });
      const settled = vi.fn();
      const pending = completionOutput(child, output).then(settled);
      if (order === 'exit-first') child.emit('exit', 0, null);
      await vi.advanceTimersByTimeAsync(44_999);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      if (order === 'deadline-first') {
        expect(settled).not.toHaveBeenCalled();
        child.emit('exit', null, 'SIGKILL');
      }
      await pending;
      expect(settled).toHaveBeenCalledWith(null);
      late({ stdout: 'old answer' });
      await Promise.resolve();
      expect(settled).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
});

describe('listOpenPrs default seam', () => {
  let bin: string;
  beforeEach(() => { bin = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-gh-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(bin, { recursive: true, force: true, operation: 'tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts:cleanup' }); });

  const seamsWithGh = (body: string) => {
    writeStandInScript(path.join(bin, 'gh'), `#!/bin/sh\n${body}\n`);
    return buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => ({ ...process.env, PATH: `${bin}:${process.env.PATH}` }) });
  };

  describe('changedPaths: every path between two commits, or nothing', () => {
    const from = 'a'.repeat(40), to = 'b'.repeat(40);
    const read = (rows: unknown) => seamsWithGh(`case "$2" in 'repos/o/r/compare/${from}...${to}?per_page=1') echo '${JSON.stringify(rows)}' ;; *) exit 1 ;; esac`).changedPaths!(from, to);
    const file = (filename: unknown, over = {}) => ({ filename, previous_filename: null, status: 'modified', ...over });

    it('gives a renamed file under both names', async () => {
      expect(await read([file('src/a.ts'), file('src/new.ts', { status: 'renamed', previous_filename: 'src/old.ts' })]))
        .toEqual(['src/a.ts', 'src/new.ts', 'src/old.ts']);
    });

    it.each([
      ['a malformed entry beside a valid one', [file('src/a.ts'), file(null)]],
      ['a null entry beside a valid one', [file('src/a.ts'), null]],
      ['an entry without a status beside a valid one', [file('src/a.ts'), { filename: 'src/new.ts' }]],
      ['an unknown status', [file('src/a.ts'), file('src/new.ts', { status: 'moved' })]],
      ['a rename without its old name', [file('src/a.ts'), file('src/new.ts', { status: 'renamed' })]],
      ['no list', null],
    ])('refuses the whole list: %s', async (_name, rows) => {
      expect(await read(rows)).toBeNull();
    });

    it('gives an empty list, not a failed read, for one as long as GitHub cuts it', async () => {
      expect(await read(Array.from({ length: 300 }, (_, i) => file(`src/${i}.ts`)))).toEqual([]);
    });

    it('refuses a failed read and a name that is no commit', async () => {
      expect(await seamsWithGh('exit 1').changedPaths!(from, to)).toBeNull();
      expect(await seamsWithGh('echo "[]"').changedPaths!('main', to)).toBeNull();
    });
  });

  describe('stack dependency proof on the installed service seams', () => {
    const parent = 'a'.repeat(40), child = 'b'.repeat(40), landing = 'c'.repeat(40);
    const release = 'd'.repeat(40), later = 'e'.repeat(40);
    const row = { number: 41, merged: true, merge: landing, head: parent, base: 'main', repo: 'o/r' };
    const proof = { base: landing, ancestor: landing, status: 'ahead', ahead_by: 1, behind_by: 0 };
    const wired = (main: string, pr: unknown = row, compare: unknown = proof) =>
      seamsWithGh(`case "$2" in
        'repos/o/r/pulls/41') echo '${JSON.stringify(pr)}' ;;
        'repos/o/r/compare/${landing}...${main}?per_page=1') echo '${JSON.stringify(compare)}' ;;
        *) exit 1 ;;
      esac`);
    function pin() {
      const d = new StackDependencies();
      d.bind({ pr: 42, headSha: child, basePr: 41, baseHeadSha: parent });
      return d;
    }

    it('clears a dependency at the exact landing or after a release or later landing, without extending credit', async () => {
      for (const [main, ahead] of [[landing, 0], [release, 1], [later, 2]] as const) {
        const seams = wired(main, row, { ...proof, ahead_by: ahead });
        expect(await pin().resolve(42, child, main, false, seams, async () => false)).toBe('merged');
        expect(await seams.mergedPr!(41, main, parent)).toBe(main === landing);
      }
    });

    it('requires the actual merge of this pinned head into this repository and branch', async () => {
      for (const mismatch of [{ number: 7 }, { merged: false }, { merge: null }, { merge: 'invalid' },
        { head: child }, { base: 'release' }, { repo: 'o/fork' }]) {
        expect(await wired(later, { ...row, ...mismatch }).mergedPrOnMain!(41, later, parent)).toBe(false);
      }
    });

    it('says what became of a pull request, and nothing when the answer is not clear', async () => {
      const of = (over: Record<string, unknown>) => wired(later, { ...row, state: 'closed', ...over }).landingOf!(41);
      expect(await of({})).toEqual({ state: 'merged', sha: landing });
      expect(await of({ merged: false })).toEqual({ state: 'closed' });
      expect(await of({ merged: false, state: 'open' })).toEqual({ state: 'open' });
      for (const unclear of [{ number: 7 }, { merge: null }, { base: 'release' }, { merged: null }, { merged: false, state: 'x' }]) expect(await of(unclear)).toBeNull();
      expect(await seamsWithGh('exit 1').landingOf!(41)).toBeNull();
    });

    it('reads how the run of main itself ended: the newest one with an answer, and the test files its failed jobs name', async () => {
      const at = (conclusion: unknown, id = 1) => ({ id, sha: landing, conclusion });
      const run = (rows: unknown, names: Record<number, string[]> = {}) => seamsWithGh(`case "$*" in ${Object.entries(names).map(([id, n]) => `*/runs/${id}/jobs*) echo '${JSON.stringify(n)}';;`).join(' ')} */jobs*) echo '["Is a test due","Unit Tests (shard 1/3)"]';; *) echo '${JSON.stringify(rows)}';; esac`).hostMainRun!();
      expect(await run([at('cancelled', 9), at('skipped', 8), at('failure', 7), at('success', 6)])).toEqual({ id: 7, sha: landing, red: true });
      expect(await run([at('success', 7), at('failure', 6)])).toEqual({ id: 7, sha: landing, red: false });
      expect(await run([at('cancelled')])).toBe('none');
      const ended = (time: unknown) => run([{ ...at('success', 7), at: time }]);
      expect(await ended('2026-02-03T04:05:06Z')).toEqual({ id: 7, sha: landing, red: false, at: Date.UTC(2026, 1, 3, 4, 5, 6) });
      expect(await ended('soon')).toEqual({ id: 7, sha: landing, red: false });
      // Red in the first job only: nothing was tested, so the run before it is the answer.
      expect(await run([at('failure', 7), at('success', 6)], { 7: ['Is a test due'] })).toEqual({ id: 6, sha: landing, red: false });
      expect(await run([at('failure', 7), at('failure', 6)], { 7: ['Is a test due'] })).toEqual({ id: 6, sha: landing, red: true });
      expect(await seamsWithGh('exit 1').hostMainRun!()).toBeNull();
      // The workflow with the long tests, however its run was started: a green ci.yml says nothing about tests.
      expect(await seamsWithGh(`case "$*" in *event=*) exit 1;; */workflows/main-tests.yml/runs*) echo '${JSON.stringify([at('success', 5)])}';; *) exit 1;; esac`).hostMainRun!())
        .toEqual({ id: 5, sha: landing, red: false });
      const notes = [{ path: 'src/a.ts', title: 'tests/unit/a.test.ts > a case' }, { path: 'tests/unit/b.test.ts', title: 'Unhandled error' }, { path: '.github', title: null }];
      const jobs = [{ id: 1, name: 'Unit Tests (part 2)' }, { id: 2, name: 'Type Check' }];
      const failures = (annotations: string) => seamsWithGh(`case "$*" in */jobs*) echo '${JSON.stringify(jobs)}';; */annotations*) ${annotations};; *) exit 1;; esac`).hostRunFailures!(7);
      expect(await failures(`echo '${JSON.stringify(notes)}'`)).toEqual({ files: ['tests/unit/a.test.ts', 'tests/unit/b.test.ts'], rest: ['Type Check'] });
      const many = Array.from({ length: 31 }, (_, i) => ({ path: `tests/unit/f${String(i).padStart(2, '0')}.test.ts`, title: null }));
      const cut = await failures(`echo '${JSON.stringify(many)}'`);
      expect([cut!.files.length, cut!.rest]).toEqual([30, ['1 more test files', 'Type Check']]);
      expect(await failures('exit 1')).toBeNull();
      // The model's host refused the download: the job is not tested, but only if that is all it says.
      const refused = { path: '.github', title: MODEL_REFUSED, message: 'made up' };
      const exit = { path: '.github', title: '', message: 'Process completed with exit code 1.' };
      expect(await failures(`echo '${JSON.stringify([refused, exit])}'`)).toEqual({ files: [], rest: ['Type Check'], untested: ['Unit Tests (part 2)'] });
      expect(await failures(`echo '${JSON.stringify([exit])}'`)).toEqual({ files: [], rest: ['Type Check', 'Unit Tests (part 2)'] });
      expect(await failures(`echo '${JSON.stringify([refused, exit, { path: '.github', title: '', message: 'The job was not finished.' }])}'`)).toEqual({ files: [], rest: ['Type Check', 'Unit Tests (part 2)'] });
      expect(await failures(`echo '${JSON.stringify([refused, notes[0], exit])}'`)).toEqual({ files: ['tests/unit/a.test.ts'], rest: ['Type Check'] });
    });

    it('holds on a different ancestor, divergence, or unreadable comparison', async () => {
      for (const evidence of [{ ...proof, base: parent }, { ...proof, ancestor: parent }, { ...proof, status: 'diverged' },
        { ...proof, behind_by: 1 }, { ...proof, ahead_by: 0 }, null, {}]) {
        expect(await pin().resolve(42, child, later, false, wired(later, row, evidence), async () => false)).toBe('blocked');
      }
      for (const body of ['exit 1', 'echo bad-json']) {
        expect(await pin().resolve(42, child, later, false, seamsWithGh(body), async () => false)).toBe('blocked');
      }
    });

    it('does not clear a replaced pin or fall through from an unreadable proof to a weaker check', async () => {
      const d = pin();
      expect(await d.resolve(42, child, later, false, {
        mergedPrOnMain: async () => { throw new Error('unreadable'); }, mergedPr: async () => true,
      }, async () => false)).toBe('blocked');
      expect(await d.resolve(42, child, later, false, {
        mergedPrOnMain: async () => {
          d.bind({ pr: 42, headSha: child, basePr: 40, baseHeadSha: later });
          return true;
        },
      }, async () => false)).toBe('blocked');
    });
  });

  it('accepts only an explicit state for the requested number', async () => {
    for (const [body, expected] of [
      [{ number: 3, state: 'CLOSED' }, false], [{ number: 3, state: 'MERGED' }, false],
      [{ number: 3, state: 'OPEN' }, true], [{ number: 3 }, null], [{ number: 4, state: 'CLOSED' }, null],
      [{ number: 3, state: 'UNKNOWN' }, null],
    ] as const) {
      const seams = seamsWithGh(`echo '${JSON.stringify(body)}'`);
      expect(await seams.isPrOpen(3)).toBe(expected);
      expect(await seams.completionOpen!(3)).toBe(expected);
      // A lifecycle fixture or adapter can replace the open check after wiring.
      seams.isPrOpen = async (pr: number, purpose?: 'completion') => pr === 3 && purpose === 'completion';
      expect(await seams.completionOpen!(3)).toBe(true);
    }
  });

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

  it('returns null when no GitHub environment is available', async () => {
    const seams = buildDefaultServiceSeams({ repo: 'o/r', resolveGitHubEnv: () => null });
    expect(await seams.listOpenPrs!()).toBeNull();
  });

  it('says why a call failed, without the words of the program', async () => {
    const why = async (body: string) => { const heard: string[] = []; await seamsWithGh(body).listOpenPrs!((w) => heard.push(w)); return heard; };
    expect(await why('echo "gh: Bad Gateway for someone (HTTP 502)" >&2; exit 1')).toEqual(['HTTP 502']);
    expect(await why('echo "a private word" >&2; exit 4')).toEqual(['exit 4']);
    expect(await why(`echo '[]'`)).toEqual([]);
  });
});
