/**
 * The release commit reaches main before the post-publish smoke test, and the
 * smoke test does not hold back the next release.
 *
 * The smoke test waits for npm to show the new version: a median of about ten
 * minutes, up to 55. publish.yml runs one at a time and a run lasts until its
 * last job ends, so a smoke test inside it kept the next landing's release
 * waiting for that long (on 2026-12-21: 16 and 17 minutes, and 26 minutes behind
 * a smoke test that failed after 45). It now runs in its own workflow, which
 * publish.yml starts after the release commit is on main.
 */

import { describe, it, expect } from 'vitest';
import { load } from 'js-yaml';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { scaled } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';
// @ts-expect-error — .mjs script, no types.
import { READY_DEADLINE_MS } from '../../scripts/post-publish-smoke.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

type Step = { name?: string; id?: string; if?: string; run?: string; 'continue-on-error'?: boolean; uses?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Job = { needs?: string | string[]; if?: string; 'continue-on-error'?: boolean; 'cache-mode'?: string; outputs?: Record<string, string>; permissions?: Record<string, string>; 'timeout-minutes'?: number; steps: Step[] };
type Workflow = { on: Record<string, any>; concurrency?: { group: string }; permissions?: Record<string, string>; jobs: Record<string, Job> };
const read = (file: string) => load(fs.readFileSync(path.join(ROOT, '.github', 'workflows', file), 'utf-8')) as Workflow;

const release = read('publish.yml');
const smoke = read('publish-smoke.yml');
const steps = release.jobs.publish.steps;
const names = steps.map((s) => s.name ?? '');
const starter = release.jobs['start-smoke'];
const smokeSteps = smoke.jobs.smoke.steps;

const COMMIT = 'Commit version bump & tag';
const PUBLISH = 'Publish to npm';
const CONSUMED = 'Mark the version as consumed (published/ tag)';
const SCRIPT = 'scripts/post-publish-smoke.mjs';

/** Run a workflow step's own text with a fake gh first on PATH. */
function runStep(step: Step, env: Record<string, string>, ghFailures = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-smoke-step-'));
  try {
    writeStandInScript(path.join(dir, 'gh'),
      '#!/bin/bash\nprintf "%s\\n" "$*" >> "$PROBE_DIR/calls"\n' +
      '[ "$(wc -l < "$PROBE_DIR/calls")" -gt "$GH_FAILURES" ]\n');
    writeStandInScript(path.join(dir, 'sleep'), '#!/bin/bash\nexit 0\n');
    const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', step.run ?? 'exit 99'], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, PROBE_DIR: dir, GH_FAILURES: String(ghFailures),
        GITHUB_REPOSITORY: 'owner/repo', GITHUB_STEP_SUMMARY: path.join(dir, 'summary'), ...env },
      encoding: 'utf8', timeout: scaled(5_000),
    });
    const file = path.join(dir, 'calls');
    return { status: result.status, stdout: result.stdout, calls: fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [] };
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'publish-smoke test cleanup' });
  }
}

describe('stable publish: the release commit ends the serialized work', () => {
  it('publishes, marks the version consumed, then commits and pushes; nothing follows', () => {
    for (const n of [PUBLISH, CONSUMED, COMMIT]) expect(names.filter((x) => x === n), n).toHaveLength(1);
    const at = (n: string) => names.indexOf(n);
    expect(at(PUBLISH)).toBeLessThan(at(CONSUMED));
    expect(at(CONSUMED)).toBeLessThan(at(COMMIT));
    expect(steps.slice(at(COMMIT) + 1)).toEqual([]);
  });

  it('installs and starts the packed release only in a job that cannot publish, sign, push or fill a cache', () => {
    const starts = (job: Job) => job.steps.some((s) => /released-package\.mjs smoke\b/.test(s.run ?? ''));
    const jobs = Object.entries(release.jobs).filter(([, job]) => starts(job));
    expect(jobs.map(([name]) => name)).toEqual(['start-package']);
    const job = jobs[0][1];
    expect(job.permissions).toEqual({ actions: 'read', contents: 'read' });
    expect(job['cache-mode']).toBe('none'); // the release job restores a cache
    expect(JSON.stringify(job)).not.toContain('secrets.');
    expect(job.steps.find((s) => s.uses?.startsWith('actions/checkout@'))?.with?.['persist-credentials']).toBe(false);
    expect(job.steps.find((s) => s.run?.includes(' smoke '))?.env).toBeUndefined(); // no key in reach of that code
    // The job may fail without failing the release, so its output must not speak for a start that failed.
    expect(job.outputs).toEqual({ 'started-sha512': "${{ steps.start.outcome == 'success' && steps.start.outputs.sha512 || '' }}" });
    expect(job).toMatchObject({ needs: 'build-desktop-host', if: release.jobs.publish.if, 'continue-on-error': true });
  });

  it('signs in a job that installs nothing, behind both, and only in the attempt that published', () => {
    const job = release.jobs['offer-package'];
    // The next release waits for this job: short, and unable to fail the release.
    expect(job).toMatchObject({ needs: ['build-desktop-host', 'publish', 'start-package'], 'continue-on-error': true, 'timeout-minutes': 2 });
    expect(job.if?.split(' && ')).toEqual(['!cancelled()', "needs.publish.result == 'success'", "needs.publish.outputs.published-version != ''",
      "needs.start-package.outputs.started-sha512 != ''", 'needs.publish.outputs.attempt == github.run_attempt']);
    expect(job.steps.map((s) => s.uses ?? s.name)).toEqual(['actions/checkout@v4', 'actions/setup-node@v4', 'actions/download-artifact@v4', 'Sign and offer']);
    expect(job.steps[3].run).not.toMatch(/npm (install|ci|exec)|npx/);
    expect(job.steps[3].env).toMatchObject({ PACKED: '${{ needs.publish.outputs.package-sha512 }}', STARTED: '${{ needs.start-package.outputs.started-sha512 }}' });
    expect(release.jobs.publish.outputs).toMatchObject({ 'package-sha512': '${{ steps.package.outputs.sha512 }}', attempt: '${{ github.run_attempt }}' });
  });

  it('packs once for npm and for our machines, and says which file by its sum', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-pack-step-'));
    try {
      const made = path.join(dir, 'instar-1.2.3.tgz');
      writeStandInScript(path.join(dir, 'npm'), '#!/bin/bash\necho "npm $*" >> "$PROBE_DIR/calls"\n');
      writeStandInScript(path.join(dir, 'node'), '#!/bin/bash\necho "node $*" >> "$PROBE_DIR/calls"\n' +
        'case "$2" in pack) mkdir -p "$4"; echo x > "$PROBE_DIR/instar-1.2.3.tgz"; echo "a note"; echo "$PROBE_DIR/instar-1.2.3.tgz";;\n' +
        'esac\n');
      const step = steps[names.indexOf('Pack the release once')];
      const run = (step.run ?? 'exit 99').replaceAll('${{ needs.build-desktop-host.outputs.source_sha }}', 'a'.repeat(40));
      const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', run], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, PROBE_DIR: dir, RUNNER_TEMP: dir, GITHUB_OUTPUT: path.join(dir, 'output') },
        encoding: 'utf8', timeout: scaled(5_000),
      });
      expect(result.status, result.stderr).toBe(0);
      expect(fs.readFileSync(path.join(dir, 'output'), 'utf8')).toBe(`file=${made}\nsha512=${createHash('sha512').update('x\n').digest('hex')}\n`);
      expect(fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n')).toEqual(
        ['npm run prepublishOnly', `node scripts/released-package.mjs pack ${'a'.repeat(40)} ${dir}/release`]);
      expect(steps[names.indexOf(PUBLISH)].run).toBe(`bash scripts/publish-npm-release.sh "\${{ steps.${step.id}.outputs.file }}"`);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'publish-pack test cleanup' });
    }
  });

  it.each(['prepublishOnly', 'pack'])('a fault in %s names no file and does not end the release job', (fault) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-pack-fault-'));
    try {
      writeStandInScript(path.join(dir, 'npm'), `#!/bin/bash\n${fault === 'pack' ? '' : 'exit 7'}\n`);
      writeStandInScript(path.join(dir, 'node'), '#!/bin/bash\necho "npm error in the packer"; exit 1\n');
      const step = steps.find((s) => s.name === 'Pack the release once') ?? { name: 'no such step' };
      const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-c', step.run ?? 'exit 0'], {
        env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, GITHUB_OUTPUT: path.join(dir, 'output') },
        encoding: 'utf8', timeout: scaled(5_000),
      });
      expect(result.status).not.toBe(0);
      expect(fs.existsSync(path.join(dir, 'output'))).toBe(false);
      expect(step['continue-on-error']).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'publish-pack fault cleanup' });
    }
  });

  it('runs no smoke test in any job of the serialized workflow', () => {
    expect(release.concurrency?.group).toContain("'publish'");
    for (const [name, job] of Object.entries(release.jobs)) {
      expect(job.steps.some((s) => (s.run ?? '').includes(SCRIPT)), name).toBe(false);
    }
  });

  it('hands over the version only after the release commit is on main', () => {
    const commit = steps[names.indexOf(COMMIT)];
    const run = commit.run ?? '';
    const push = run.indexOf('git push origin HEAD:main');
    const failed = run.indexOf('could not push the release commit after');
    const output = run.indexOf('echo "version=${{ steps.bump.outputs.version }}" >> "$GITHUB_OUTPUT"');
    expect(push).toBeGreaterThan(-1);
    expect(failed).toBeGreaterThan(push);
    expect(output).toBeGreaterThan(failed);
    expect(release.jobs.publish.outputs?.['published-version']).toBe(`\${{ steps.${commit.id}.outputs.version }}`);
    // The tag is made on the release cut before any rebase, so it names the cut the smoke test checks out.
    const tag = run.indexOf('git tag "v${{ steps.bump.outputs.version }}"');
    expect(tag).toBeGreaterThan(-1);
    expect(run.indexOf('git -c merge.renames=false rebase origin/main')).toBeGreaterThan(tag);
  });
});

describe('the smoke test starts by itself, outside the release queue', () => {
  it('is started for a published version, and never when nothing was published', () => {
    expect(starter.needs).toBe('publish');
    expect(starter.if).toBe("needs.publish.outputs.published-version != ''");
    expect(starter.permissions).toEqual({ actions: 'write' });
    expect(starter.steps).toHaveLength(1);
    expect(starter.steps[0].env?.VERSION).toBe('${{ needs.publish.outputs.published-version }}');
  });

  it('starts publish-smoke.yml on main with that version, and tries again after a failed start', () => {
    const want = 'workflow run publish-smoke.yml --repo owner/repo --ref main -f version=1.2.3';
    expect(runStep(starter.steps[0], { VERSION: '1.2.3' })).toMatchObject({ status: 0, calls: [want] });
    expect(runStep(starter.steps[0], { VERSION: '1.2.3' }, 2)).toMatchObject({ status: 0, calls: [want, want, want] });
  });

  it('turns the release run red when the smoke test cannot be started', () => {
    const r = runStep(starter.steps[0], { VERSION: '1.2.3' }, 3);
    expect(r.status).toBe(1);
    expect(r.calls).toHaveLength(3);
    expect(r.stdout).toContain('::error::could not start the smoke test for 1.2.3');
  });

  it('has no group that could make one version wait for another, and can only read', () => {
    expect(Object.keys(smoke.on)).toEqual(['workflow_dispatch']);
    expect(smoke.concurrency).toBeUndefined();
    expect(smoke.permissions).toEqual({ contents: 'read' });
    expect(smoke.jobs.smoke.permissions).toBeUndefined();
    expect(JSON.stringify(smoke)).not.toMatch(/secrets\.|id-token/);
  });

  it('runs the released copy of the script on that version, last, with room for its own limits', () => {
    const checkout = smokeSteps.find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout?.with?.ref).toBe('refs/tags/v${{ inputs.version }}');
    const last = smokeSteps[smokeSteps.length - 1];
    expect(last.run).toBe(`node ${SCRIPT} "$VERSION"`);
    expect(last.env?.VERSION).toBe('${{ inputs.version }}');
    expect(last.if).toBeUndefined();
    // The wait for npm to have every file, plus 15 minutes for the last install.
    expect(smoke.jobs.smoke['timeout-minutes']).toBeGreaterThan(READY_DEADLINE_MS / 60_000 + 15);
  });

  it.each([
    ['1.3.2321', 0], ['1.3', 1], ['latest', 1], ['1.3.2321 --x', 1], ['', 1], ['1.3.2321-dev.1', 1],
  ])('version input %j exits %i', (version, status) => {
    expect(smokeSteps[0].uses).toBeUndefined();
    expect(runStep(smokeSteps[0], { VERSION: version }).status).toBe(status);
  });
});
