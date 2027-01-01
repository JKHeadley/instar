// safe-git-allow: the release test uses a local bare remote and shallow clones in its temporary directory.
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import yaml from 'js-yaml';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { scaled } from '../helpers/loadScale.js';

// A push run checks out moving main, and push runs queue one at a time, so main can already hold
// a later landing. The 'Pin the release source' step marks such a run superseded only when GitHub
// shows a live push run for a later commit; the publish job is then skipped and that run publishes both.
const workflow = yaml.load(readFileSync('.github/workflows/publish.yml', 'utf8')) as any;
const desktop = workflow.jobs['build-desktop-host'];
const publish = workflow.jobs.publish;
const pin = desktop.steps.find((step: any) => step.name === 'Pin the release source');

const LANDING = 'a'.repeat(40);
const LATER = 'b'.repeat(40);
const OTHER = 'c'.repeat(40);

// The fake gh answers with what GitHub's own --jq filter would print: the compare call gives the
// later commits without '[skip ci]', the runs call gives the head commits of non-cancelled push runs.
// The filters themselves are checked as text below and were run against real GitHub (see the record).
function exercise(opts: { event: string; head: string; later?: string; runs?: string; ghStatus?: number }) {
  const dir = mkdtempSync(join(tmpdir(), 'release-skip-superseded-'));
  try {
    writeFileSync(join(dir, 'git'), '#!/bin/bash\necho "$FAKE_HEAD"\n');
    writeFileSync(join(dir, 'gh'),
      '#!/bin/bash\nprintf "%s\\n" "$@" >> "$PROBE_DIR/gh-args"; echo "@@END" >> "$PROBE_DIR/gh-args"\n' +
      'if [ "$FAKE_GH_STATUS" != 0 ]; then exit "$FAKE_GH_STATUS"; fi\n' +
      'case "$2" in */compare/*) echo "$FAKE_LATER";; */runs*) echo "$FAKE_RUNS";; *) exit 9;; esac\n');
    for (const name of ['git', 'gh']) chmodSync(join(dir, name), 0o755);
    const output = join(dir, 'output');
    writeFileSync(output, '');
    const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', pin.run], {
      env: {
        ...process.env, PATH: `${dir}:${process.env.PATH}`, PROBE_DIR: dir, GITHUB_OUTPUT: output,
        GITHUB_EVENT_NAME: opts.event, GITHUB_SHA: LANDING, GITHUB_REPOSITORY: 'owner/repo',
        // Pinned: on a GitHub runner process.env carries the real GITHUB_RUN_ATTEMPT,
        // so inheriting it made this test pass locally and fail only in CI.
        GITHUB_RUN_ATTEMPT: '3',
        FAKE_HEAD: opts.head, FAKE_LATER: opts.later ?? '', FAKE_RUNS: opts.runs ?? '',
        FAKE_GH_STATUS: String(opts.ghStatus ?? 0),
      },
      encoding: 'utf8', timeout: scaled(5_000),
    });
    const outputs = Object.fromEntries(readFileSync(output, 'utf8').trim().split('\n').filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    let calls: string[][] = [];
    try {
      calls = readFileSync(join(dir, 'gh-args'), 'utf8').trim().split('\n@@END').map((c) => c.trim().split('\n')).filter((c) => c[0]);
    } catch { /* gh not called */ }
    return { status: result.status, signal: result.signal, outputs, calls, stdout: result.stdout };
  } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'release-skip-superseded test cleanup' }); }
}
const jqOf = (call: string[]) => call[call.indexOf('--jq') + 1] ?? '';

describe('a push release run superseded by a later landing publishes nothing', () => {
  it('is wired: the desktop job exports superseded and the publish job skips on it', () => {
    expect(pin.id).toBe('source');
    expect(desktop.outputs.superseded).toBe('${{ steps.source.outputs.superseded }}');
    expect(desktop.outputs.source_sha).toBe('${{ steps.source.outputs.sha }}');
    expect(publish.needs).toBe('build-desktop-host');
    expect(publish.if).toContain("needs.build-desktop-host.outputs.superseded != 'true'");
    expect(publish.if).toContain("!contains(github.event.head_commit.message, '[skip ci]')");
    expect(pin.env.GH_TOKEN).toBe('${{ github.token }}');
    expect(desktop.permissions).toEqual({ contents: 'read', actions: 'read' });
  });

  it("asks GitHub for the later commits that start a run, then for this workflow's live push runs", () => {
    const result = exercise({ event: 'push', head: LATER, later: LATER, runs: LATER });
    expect(result.calls).toHaveLength(2);
    const [compare, runs] = result.calls;
    expect(compare.slice(0, 2)).toEqual(['api', `repos/owner/repo/compare/${LANDING}...${LATER}`]);
    expect(jqOf(compare)).toContain('if .status == "ahead"');
    expect(jqOf(compare)).toContain('select(.commit.message | contains("[skip ci]") | not) | .sha');
    expect(runs.slice(0, 2)).toEqual(['api', 'repos/owner/repo/actions/workflows/publish.yml/runs?event=push&branch=main&per_page=50']);
    expect(jqOf(runs)).toContain('select(.conclusion == null and (.status == "queued"');
  });

  // Identity bd9a83a3: evaluate the workflow's ACTUAL filters against GitHub-shaped JSON with jq
  // (gh's --jq uses the same language). Required in CI; skipped only where jq is absent outside CI.
  const hasJq = spawnSync('jq', ['--version'], { encoding: 'utf8' }).status === 0;
  const filterOf = (kind: 'compare' | 'runs') => {
    const result = exercise({ event: 'push', head: LATER, later: LATER, runs: LATER });
    return jqOf(result.calls[kind === 'compare' ? 0 : 1]);
  };
  const jq = (filter: string, json: unknown) => {
    const r = spawnSync('jq', ['-r', filter], { input: JSON.stringify(json), encoding: 'utf8', timeout: scaled(5_000) });
    expect(r.status).toBe(0);
    return r.stdout.trim();
  };
  const run = (head_sha: string, status: string, conclusion: string | null) => ({ head_sha, status, conclusion });

  it.runIf(hasJq || !!process.env.CI)('the runs filter keeps only unfinished runs (real jq on GitHub-shaped JSON)', () => {
    const filter = filterOf('runs');
    const runs = { workflow_runs: [
      run('1'.repeat(40), 'queued', null),
      run('2'.repeat(40), 'pending', null),
      run('3'.repeat(40), 'waiting', null),
      run('4'.repeat(40), 'requested', null),
      run('5'.repeat(40), 'in_progress', null),
      run('6'.repeat(40), 'completed', 'failure'),
      run('7'.repeat(40), 'completed', 'success'),
      run('8'.repeat(40), 'completed', 'cancelled'),
      run('9'.repeat(40), 'completed', 'skipped'),
      run('0'.repeat(40), 'some_new_status', null),
    ] };
    expect(jq(filter, runs).split(' ')).toEqual(['1', '2', '3', '4', '5'].map((d) => d.repeat(40)));
    expect(jq(filter, { workflow_runs: [run(LATER, 'completed', 'failure')] })).toBe('');
  });

  it.runIf(hasJq || !!process.env.CI)('the compare filter lists later commits that start a run, only when main is ahead (real jq)', () => {
    const filter = filterOf('compare');
    const commit = (sha: string, message: string) => ({ sha, commit: { message } });
    const commits = [
      commit(LATER, 'fix(x): a later landing (#1)'),
      commit(OTHER, 'chore: release v1.3.2285 [skip ci]'),
      commit('d'.repeat(40), 'docs: two lines\n\nbody mentions nothing'),
    ];
    expect(jq(filter, { status: 'ahead', commits })).toBe(`${LATER} ${'d'.repeat(40)}`);
    expect(jq(filter, { status: 'ahead', commits: [commits[1]] })).toBe('');
    expect(jq(filter, { status: 'diverged', commits })).toBe('');
    expect(jq(filter, { status: 'identical', commits: [] })).toBe('');
  });

  it.each([
    ['a later landing has its own live run', LATER, `${OTHER} ${LATER}`, 'true'],
    ['one of several later landings has a live run', `${OTHER} ${LATER}`, LATER, 'true'],
    ['a multi-commit push whose head skips ci: a later commit, but no run for it', LATER, OTHER, 'false'],
    ["the later landing's run already finished (GitHub's filter leaves it out)", LATER, '', 'false'],
    ['GitHub answers a malformed commit', 'zz', 'zz', 'false'],
  ])('push, %s', (_case, later, runs, expected) => {
    const result = exercise({ event: 'push', head: LATER, later, runs });
    expect({ status: result.status, signal: result.signal }).toEqual({ status: 0, signal: null });
    expect(result.outputs.sha).toBe(LATER);
    expect(result.outputs.superseded).toBe(expected);
    expect(result.stdout).toContain(`release-source: landing=${LANDING} checkout=${LATER} superseded=${expected}`);
  });

  it('builds the event under two release commits and pushes only the new notes on top', () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-landing-'));
    try {
      const env: NodeJS.ProcessEnv = {
        PATH: process.env.PATH, SCRIPTS: join(process.cwd(), 'scripts'), HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_AUTHOR_NAME: 'github-actions[bot]', GIT_COMMITTER_NAME: 'github-actions[bot]',
        GIT_AUTHOR_EMAIL: 'fixture@example.invalid', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
        GITHUB_OUTPUT: join(dir, 'outputs'), GITHUB_EVENT_NAME: 'push', GITHUB_REPOSITORY: 'fixture/repo',
      };
      const shell = (script: string) => {
        const r = spawnSync('bash', ['-eo', 'pipefail', '-c', script], {
          cwd: dir, env, encoding: 'utf8', timeout: scaled(20_000),
        });
        expect(r.status, r.error?.message ?? r.stderr).toBe(0);
        return r.stdout.trim();
      };
      // A queued landing still contains the fragments subsequently consumed by older runs.
      shell(`
        git init -q -b main seed
        cd seed
        mkdir -p upgrades/next scripts
        cp "$SCRIPTS/release-cut-diff.mjs" scripts/
        touch upgrades/next/.gitkeep
        for note in first second current; do
          printf '## What Changed\\n%s\\n' "$note" > "upgrades/next/$note.md"
        done
        version() {
          printf '{"version":"%s"}\\n' "$1" > package.json
          printf '{"version":"%s","packages":{"":{"version":"%s"}}}\\n' "$1" "$1" > package-lock.json
        }
        version 2.0.0
        git add .
        git commit -qm landing
        for item in first:2.0.1 second:2.0.2; do
          number=$(echo "$item" | cut -d: -f2)
          note=$(echo "$item" | cut -d: -f1)
          version "$number"
          git mv "upgrades/next/$note.md" "upgrades/$number.md"
          git commit -qam "chore: release v$number [skip ci]"
        done
        git clone -q --bare . ../remote.git
        git clone -q --depth=1 "file://$HOME/remote.git" ../desktop
        landing=$(git rev-parse HEAD~2)
        cd ../desktop
        git fetch -q --depth=1 origin "$landing"
        git checkout -q --detach "$landing"
      `);
      const landing = shell('git -C seed rev-parse HEAD~2');
      const tip = shell('git -C seed rev-parse HEAD');
      env.GITHUB_SHA = landing;
      shell(`cd desktop\ngh() { return 0; }\n${pin.run}`);
      const outputs = Object.fromEntries(readFileSync(env.GITHUB_OUTPUT!, 'utf8').trim().split('\n').map(line => line.split('=')));
      expect([outputs.sha, shell('git -C desktop rev-parse HEAD'), outputs.superseded]).toEqual([landing, landing, 'false']);
      expect(outputs.release_tip).toBe(tip);
      // The installer reads the commit this step prints, so it must already be the landing.
      expect(desktop.steps.filter((s: any) => s.uses?.startsWith('actions/checkout@')).map((s: any) => s.with.ref)).toEqual(['${{ github.sha }}']);
      expect(desktop.outputs.release_tip).toBe('${{ steps.source.outputs.release_tip }}');
      for (const job of [publish, workflow.jobs['start-package'], workflow.jobs['offer-package']]) {
        expect(job.steps.find((s: any) => s.uses?.startsWith('actions/checkout@')).with.ref)
          .toBe('${{ needs.build-desktop-host.outputs.source_sha }}');
      }

      const carry = publish.steps.find((s: any) => s.name === 'Carry forward released guides and consumed fragments');
      const assemble = publish.steps.find((s: any) => s.name === 'Assemble release-note fragments');
      const rename = publish.steps.find((s: any) => s.name === 'Rename NEXT.md to version-specific guide');
      const commit = publish.steps.find((s: any) => s.id === 'release-commit');
      expect(publish.steps.indexOf(carry)).toBeLessThan(publish.steps.indexOf(assemble));
      for (const step of [carry, commit]) expect(step.env.RELEASE_TIP).toBe('${{ needs.build-desktop-host.outputs.release_tip }}');
      env.RELEASE_TIP = outputs.release_tip;
      shell(`
        git clone -q --depth=1 "file://$HOME/remote.git" publish
        cd publish
        git fetch -q --depth=1 origin "$GITHUB_SHA"
        git checkout -q --detach "$GITHUB_SHA"
        ${carry.run}
        node "$SCRIPTS/assemble-next-md.mjs" --upgrades-dir upgrades
      `);
      const next = shell(`cd publish && node "$SCRIPTS/resolve-publish-version.mjs" "$(node -p 'require("./package.json").version')" 2.0.2`);
      expect(next).toBe('2.0.3');
      const guide = readFileSync(join(dir, 'publish/upgrades/NEXT.md'), 'utf8');
      expect(guide.match(/current/g)).toHaveLength(1);
      expect(guide).not.toMatch(/first|second/);
      // Stand in for the manifest edits. Run only the local main push, never the tag commands.
      shell(`cd publish
        sed 's/2.0.0/${next}/g' package.json > updated && mv updated package.json
        sed 's/2.0.0/${next}/g' package-lock.json > updated && mv updated package-lock.json
        ${rename.run.replaceAll('${{ steps.bump.outputs.version }}', next)}
        git add package.json package-lock.json upgrades
        git commit -qm "chore: release v${next} [skip ci]"
      `);
      const cut = shell('git -C publish rev-parse HEAD');
      expect(shell('git -C publish rev-parse HEAD^')).toBe(landing);
      const push = commit.run.split('git push origin "v${{ steps.bump.outputs.version }}"')[1].split('# The tag remains')[0];
      shell(`cd publish\n${push}`);
      expect(shell('git -C remote.git rev-parse main^')).toBe(tip);
      expect(shell('git -C remote.git rev-parse main^{tree}')).toBe(shell(`git -C publish rev-parse ${cut}^{tree}`));
      expect(shell('git -C remote.git show main:upgrades/2.0.1.md')).toContain('first');
      expect(shell('git -C remote.git show main:upgrades/2.0.2.md')).toContain('second');
      expect(shell('git -C remote.git show main:upgrades/2.0.3.md')).toBe(guide.trim());
      expect(shell('git -C remote.git ls-tree -r --name-only main upgrades/next')).toBe('upgrades/next/.gitkeep');
      for (const path of ['package.json', 'package-lock.json']) {
        expect(JSON.parse(shell(`git -C remote.git show main:${path}`)).version).toBe(next);
      }
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'release landing test cleanup' });
    }
  }, scaled(60_000));

  it('push, an empty comparison alone cannot establish a release chain', () => {
    const result = exercise({ event: 'push', head: LATER, later: '' });
    expect(result.status).toBe(0);
    expect(result.outputs.superseded).toBe('false');
    expect(result.outputs.sha).toBe(LATER);
    expect(result.outputs.release_tip).toBeUndefined();
    expect(result.calls).toHaveLength(1);
  });

  it('push, checkout equals the landing: not superseded and GitHub is not asked', () => {
    const result = exercise({ event: 'push', head: LANDING, later: LATER, runs: LATER });
    expect(result.status).toBe(0);
    expect(result.outputs).toMatchObject({ sha: LANDING, superseded: 'false' });
    expect(result.calls).toHaveLength(0);
  });

  it('a manual candidate run is never superseded and GitHub is not asked', () => {
    const result = exercise({ event: 'workflow_dispatch', head: LATER, later: LATER, runs: LATER });
    expect(result.status).toBe(0);
    expect(result.outputs.superseded).toBe('false');
    expect(result.outputs['native-artifact']).toBe('instar-desktop-host-candidate-3');
    expect(result.calls).toHaveLength(0);
  });

  it('fails the run loudly when GitHub cannot be asked, rather than publishing a later landing', () => {
    const result = exercise({ event: 'push', head: LATER, ghStatus: 1 });
    expect(result.status).not.toBe(0);
    expect(result.outputs.superseded).toBeUndefined();
  });
});
