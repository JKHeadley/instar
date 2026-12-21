/**
 * The release commit reaches main before the post-publish smoke test.
 *
 * The smoke test waits for npm to show the new version, which takes a median of
 * about ten minutes. Pushing the release commit after that wait kept main
 * without its release commit for those minutes, so the commit usually landed in
 * the middle of the next change's full test run. A smoke failure also left a
 * version npm had accepted with no release commit on main at all.
 *
 * This test pins the order in the stable publish job, and checks that the smoke
 * test runs from the published cut (the v tag), not from the rebased main.
 */

import { describe, it, expect } from 'vitest';
import { load } from 'js-yaml';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

type Step = { name?: string; if?: string; run?: string };
const workflow = load(
  fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'publish.yml'), 'utf-8'),
) as { jobs: Record<string, { steps: Step[] }> };
const steps = workflow.jobs.publish.steps;
const names = steps.map((s) => s.name ?? '');

const SMOKE = 'Post-publish smoke test (clean install + --version)';
const COMMIT = 'Commit version bump & tag';
const PUBLISH = 'Publish to npm';
const CONSUMED = 'Mark the version as consumed (published/ tag)';

describe('stable publish: release commit before the smoke wait', () => {
  it('finds each step exactly once (non-vacuous)', () => {
    for (const n of [PUBLISH, CONSUMED, COMMIT, SMOKE]) {
      expect(names.filter((x) => x === n), n).toHaveLength(1);
    }
  });

  it('publishes, marks the version consumed, commits and pushes, then runs the smoke test last', () => {
    const at = (n: string) => names.indexOf(n);
    expect(at(PUBLISH)).toBeLessThan(at(CONSUMED));
    expect(at(CONSUMED)).toBeLessThan(at(COMMIT));
    expect(at(COMMIT)).toBeLessThan(at(SMOKE));
    expect(at(SMOKE)).toBe(steps.length - 1);
  });

  it('runs the smoke test under the same condition as the release commit', () => {
    const commit = steps[names.indexOf(COMMIT)];
    const smoke = steps[names.indexOf(SMOKE)];
    expect(smoke.if).toBe(commit.if);
    expect(smoke.run).toBe('node scripts/post-publish-smoke.mjs "${{ steps.bump.outputs.version }}"');
  });

  it('returns to the published cut after the push, so the smoke script is the released one', () => {
    const run = steps[names.indexOf(COMMIT)].run ?? '';
    const push = run.indexOf('git push origin HEAD:main');
    const failed = run.indexOf('could not push the release commit after');
    const back = run.indexOf('git checkout --quiet --detach "v${{ steps.bump.outputs.version }}"');
    expect(push).toBeGreaterThan(-1);
    expect(failed).toBeGreaterThan(push);
    expect(back).toBeGreaterThan(failed);
    // The tag is made on the release cut before any rebase, so it names the cut.
    const tag = run.indexOf('git tag "v${{ steps.bump.outputs.version }}"');
    expect(tag).toBeGreaterThan(-1);
    expect(run.indexOf('git -c merge.renames=false rebase origin/main')).toBeGreaterThan(tag);
  });
});
