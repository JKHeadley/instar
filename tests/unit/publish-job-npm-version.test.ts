/**
 * The ordinary release job runs on a Node whose npm can publish without a stored key, and stops
 * in plain words on an older npm. One repository variable says which releases go over npm's own connection
 * instead of the stored key; the steps that publish are run here as they stand, with a stand-in npm.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { load } from 'js-yaml';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

type Step = { name?: string; uses?: string; run?: string; with?: Record<string, unknown>; env?: Record<string, string> };
type Job = { if?: string; 'runs-on': string; permissions: Record<string, string>; steps: Step[] };
const workflow = load(fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/publish.yml'), 'utf8')) as {
  jobs: Record<string, Job>;
};
const job = workflow.jobs.publish;
const position = (name: string) => job.steps.findIndex((step) => step.name === name);
const check = position('Require an npm that can publish without a stored key');
const release = position('Publish to npm');

describe('ordinary release job', () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) {
      SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'publish-job-npm-version test cleanup' });
    }
  });

  /** Runs the step's own text with a stand-in npm that only states a version. */
  function runCheck(version: string) {
    const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'publish-npm-')));
    folders.push(folder);
    fs.writeFileSync(path.join(folder, 'npm'), `#!/bin/sh\necho ${version}\n`, { mode: 0o755 });
    return spawnSync('bash', ['-e', '-c', job.steps[check].run ?? 'exit 99'], {
      encoding: 'utf8',
      env: { PATH: `${folder}:/usr/bin:/bin` },
      timeout: 20_000,
    });
  }

  it('uses Node 24 on a hosted runner that may prove who it is', () => {
    const node = job.steps.find((step) => step.uses?.startsWith('actions/setup-node@'));
    expect(node?.with?.['node-version']).toBe(24);
    expect(node?.with?.['registry-url']).toBe('https://registry.npmjs.org');
    expect(job['runs-on']).toBe('ubuntu-latest');
    expect(job.permissions['id-token']).toBe('write');
  });

  it('checks npm before anything is installed or released', () => {
    expect(check).toBeGreaterThan(job.steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@')));
    expect(check).toBeLessThan(position('Install release dependencies (up to three attempts)'));
    expect(check).toBeLessThan(release);
  });

  it.each(['10.8.2', '11.5.0', '9.99.99'])('stops on npm %s and says why', (version) => {
    const result = runCheck(version);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`needs npm 11.5.1 or newer and found ${version}. Nothing was released.`);
  }, 30_000);

  it.each(['11.5.1', '11.10.0', '12.0.0'])('goes on with npm %s', (version) => {
    const result = runCheck(version);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
  }, 30_000);

  it('names the stored key in the release step, and only there', () => {
    const keyed = job.steps.filter((step) => /NPM_TOKEN|NODE_AUTH_TOKEN/.test(JSON.stringify(step)));
    expect(keyed).toEqual([job.steps[release]]);
    expect(keyed[0].run).toBe('bash scripts/publish-npm-release.sh "${{ steps.package.outputs.file }}"');
  });
});

describe('which releases get the stored key', () => {
  const VARIABLE = 'INSTAR_NPM_TRUSTED_PUBLISHING';
  const KEY = 'invented-key';
  const candidateJob = workflow.jobs['publish-candidate'];
  const steps = {
    ordinary: job.steps[release],
    candidate: candidateJob.steps.find((step) => step.run?.includes('npm publish '))!,
  };
  let folder: string;
  beforeEach(() => { folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'publish-way-'))); });
  afterEach(() => { SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'publish way test cleanup' }); });

  /** The step's own env lines as the code host fills them: strings, and == does not look at upper or lower case. */
  function filled(step: Step, value: string): Record<string, string> {
    const known: Record<string, string> = { [`vars.${VARIABLE}`]: value, 'secrets.NPM_TOKEN': KEY };
    return Object.fromEntries(Object.entries(step.env ?? {}).map(([name, text]) => {
      const inner = /^\$\{\{ (.*) \}\}$/.exec(text)?.[1];
      if (!inner) return [name, text];
      const js = inner
        .replace(/(?:vars|secrets|steps)\.[\w.-]+/g, (ref) => JSON.stringify(known[ref] ?? ''))
        .replace(/("[^"]*") == '([^']*)'/g, (_, left: string, right: string) => `(${left.toLowerCase()} === '${right.toLowerCase()}')`);
      return [name, String(new Function(`return ${js}`)())];
    }));
  }

  /** Runs the publishing step's own text and says which key the stand-in npm was given. */
  function publish(kind: keyof typeof steps, value: string, change: Record<string, string> = {}) {
    const calls = path.join(folder, 'calls');
    writeStandInScript(path.join(folder, 'npm'), '#!/bin/bash\necho "$1 key=[${NODE_AUTH_TOKEN:-}]" >> "$FAKE_NPM_CALLS"\n');
    const file = path.join(folder, 'instar-1.0.0.tgz');
    fs.writeFileSync(file, 'x');
    const result = spawnSync('bash', ['-e', '-c', steps[kind].run!.replace('${{ steps.package.outputs.file }}', file)], {
      encoding: 'utf8',
      timeout: 20_000,
      env: { ...filled(steps[kind], value), TARBALL: file, RUNNER_TEMP: folder, PATH: `${folder}:/usr/bin:/bin`, FAKE_NPM_CALLS: calls, ...change },
    });
    return { ...result, calls: fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8') : '' };
  }

  it.each([
    ['ordinary', '', KEY], ['candidate', '', KEY],
    ['ordinary', 'candidate', KEY], ['candidate', 'candidate', ''],
    ['ordinary', 'both', ''], ['candidate', 'both', ''],
  ] as const)('%s release with the variable at "%s" publishes once and gets the key [%s]', (kind, value, key) => {
    const done = publish(kind, value);
    expect(done.status, done.stderr).toBe(0);
    expect(done.calls).toBe(`publish key=[${key}]\n`);
    expect(done.stderr.includes('::notice title=No stored key::')).toBe(key === '');
  }, 30_000);

  it.each(['Both', 'candidates', 'true', ' '])('stops both releases on the unknown value "%s", before npm and without a word of the key', (value) => {
    for (const kind of ['ordinary', 'candidate'] as const) {
      const done = publish(kind, value);
      expect(done.status).toBe(1);
      expect(done.calls).toBe('');
      expect(done.stderr).toContain(`${VARIABLE} must be candidate, both or not set. Nothing was published.`);
      expect(done.stdout + done.stderr).not.toContain(KEY);
    }
  }, 60_000);

  it.each(['ordinary', 'candidate'] as const)('%s release never falls back: a key handed to the connection stops it', (kind) => {
    const done = publish(kind, 'both', { NODE_AUTH_TOKEN: KEY });
    expect(done.status).toBe(1);
    expect(done.calls).toBe('');
    expect(done.stderr).toContain('was given a stored key. Nothing was published.');
    expect(done.stdout + done.stderr).not.toContain(KEY);
  }, 30_000);

  it('stops a candidate on the way with the key when there is none', () => {
    const done = publish('candidate', '', { NODE_AUTH_TOKEN: '' });
    expect(done.status).not.toBe(0);
    expect(done.calls).toBe('');
  }, 30_000);

  it('asks for a known way before the release job installs, numbers or releases anything', () => {
    const asked = position('Require a known way to publish');
    expect(asked).toBeGreaterThan(-1);
    expect(asked).toBeLessThan(position('Install release dependencies (up to three attempts)'));
    const run = (value: string) => spawnSync('bash', ['-e', '-c', job.steps[asked].run!], {
      encoding: 'utf8', timeout: 20_000, env: { ...filled(job.steps[asked], value), PATH: '/usr/bin:/bin' },
    }).status;
    expect(['', 'candidate', 'both', 'other'].map(run)).toEqual([0, 0, 0, 1]);
  }, 60_000);

  it.each([['hold', true], ['patch', false]])('a landing while the stable tier is %s starts the candidate by itself: %s', (tier, starts) => {
    const step = workflow.jobs['dispatch-candidate'].steps[0];
    const sha = 'a'.repeat(40);
    const calls = path.join(folder, 'gh-calls');
    writeStandInScript(path.join(folder, 'gh'), [
      '#!/bin/bash',
      'case "$*" in',
      '  *release-tier.json*) echo "{\\"tier\\":\\"$FAKE_TIER\\"}" ;;',
      '  *commits/main*) echo "$GITHUB_SHA" ;;',
      '  *) echo "$*" >> "$FAKE_GH_CALLS" ;;',
      'esac',
    ].join('\n'));
    writeStandInScript(path.join(folder, 'jq'), '#!/bin/bash\nsed -E \'s/.*:"([a-z]+)".*/\\1/\'\n');
    const done = spawnSync('bash', ['-e', '-c', step.run!], {
      encoding: 'utf8',
      timeout: 20_000,
      env: {
        PATH: `${folder}:/usr/bin:/bin`, GITHUB_REPOSITORY: 'owner/repo', GITHUB_SHA: sha, FAKE_TIER: tier,
        GITHUB_STEP_SUMMARY: path.join(folder, 'summary'), FAKE_GH_CALLS: calls,
      },
    });
    expect(done.status, done.stderr).toBe(0);
    // The same workflow file and the same job as a candidate started by hand, so the variable counts there too.
    expect(fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8') : '')
      .toBe(starts ? `workflow run publish.yml --repo owner/repo --ref main -f source-sha=${sha}\n` : '');
    expect(candidateJob.if).toMatch(/^github\.event_name == 'workflow_dispatch'/);
    expect(candidateJob.permissions['id-token']).toBe('write');
  }, 30_000);
});
