/**
 * The ordinary release job runs on a Node whose npm can publish without a stored key, and stops
 * in plain words on an older npm. The stored key stays until the other way has been proven.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { load } from 'js-yaml';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Step = { name?: string; uses?: string; run?: string; with?: Record<string, unknown>; env?: Record<string, string> };
type Job = { 'runs-on': string; permissions: Record<string, string>; steps: Step[] };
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

  it('keeps the stored key for the release step, and only there', () => {
    const keyed = job.steps.filter((step) => /NPM_TOKEN|NODE_AUTH_TOKEN/.test(JSON.stringify(step)));
    expect(keyed).toEqual([job.steps[release]]);
    expect(keyed[0].env?.NODE_AUTH_TOKEN).toBe('${{ secrets.NPM_TOKEN }}');
    expect(keyed[0].run).toBe('bash scripts/publish-npm-release.sh "${{ steps.package.outputs.file }}"');
  });
});
