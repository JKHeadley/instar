/**
 * Parity guard — scripts/release-local.mjs must keep mirroring the publish job
 * and its shared native build dependency in .github/workflows/publish.yml, and
 * the smoke test it starts in .github/workflows/publish-smoke.yml.
 *
 * A local release is only trustworthy if it is the same release CI would make.
 * When someone adds a stable release step (a new `node scripts/<x>` gate), this
 * test fails until release-local.mjs runs it too — in the same relative order.
 */

import { describe, it, expect } from 'vitest';
import { load } from 'js-yaml';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
type WorkflowStep = { if?: string; run?: string };
const workflow = load(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'publish.yml'), 'utf-8')) as {
  jobs: Record<string, { needs?: string | string[]; steps: WorkflowStep[] }>;
};
const publish = workflow.jobs.publish;
const dependencies = Array.isArray(publish.needs) ? publish.needs : publish.needs ? [publish.needs] : [];
// The smoke test follows the publish job from its own workflow file, so that its
// wait for npm does not hold back the next release.
const smoke = load(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'publish-smoke.yml'), 'utf-8')) as {
  jobs: Record<string, { steps: WorkflowStep[] }>;
};
const stableCommands = [...dependencies.map(job => workflow.jobs[job]), publish, smoke.jobs.smoke]
  .flatMap(job => job.steps)
  .filter(step => step.if?.trim() !== "github.event_name == 'workflow_dispatch'")
  .map(step => step.run ?? '')
  .join('\n');
// The post-publish push/tag logic lives in scripts/lib/release-local-steps.mjs.
const local =
  fs.readFileSync(path.join(ROOT, 'scripts', 'release-local.mjs'), 'utf-8') +
  '\n' +
  fs.readFileSync(path.join(ROOT, 'scripts', 'lib', 'release-local-steps.mjs'), 'utf-8');

/**
 * The signed offer to our own machines rests on the code host's identity of a release run, which a local release does
 * not have. After a local release those machines install from npm, as before.
 */
const CI_ONLY = ['scripts/released-package.mjs'];

/** Every `scripts/<name>` the stable path invokes with node, in order of first appearance. */
function workflowScripts(): string[] {
  const seen: string[] = [];
  for (const m of stableCommands.matchAll(/node (scripts\/[\w.-]+)/g)) {
    if (!CI_ONLY.includes(m[1]) && !seen.includes(m[1])) seen.push(m[1]);
  }
  return seen;
}

describe('release-local mirrors publish.yml', () => {
  it('finds the workflow steps it is checking against (non-vacuous)', () => {
    expect(workflowScripts()).toEqual(expect.arrayContaining([
      'scripts/build-native-desktop-host.mjs',
      'scripts/check-native-desktop-release.mjs',
      'scripts/assemble-next-md.mjs',
      'scripts/resolve-release-tier.mjs',
      'scripts/resolve-publish-version.mjs',
      'scripts/check-upgrade-guide.js',
      'scripts/post-publish-smoke.mjs',
    ]));
  });

  it('runs every scripts/<x> in the stable path in the same order', () => {
    const scripts = workflowScripts();
    const positions = scripts.map((s) => {
      const i = local.indexOf(`'${s}'`);
      expect(i, `release-local.mjs does not run ${s}`).toBeGreaterThan(-1);
      return i;
    });
    // release-skip-annotate sits in the skip branch, which the local script
    // handles inline before the tier gate — same relative position as CI.
    expect([...positions]).toEqual([...positions].sort((a, b) => a - b));
  });

  it('requires the stable npm publish command on both paths', () => {
    expect(stableCommands).toContain('bash scripts/publish-npm-release.sh');
    expect(local).toContain("run('npm', ['publish', '--access', 'public', '--tag', 'fleet'");
  });

  it('reads the highest stable version for both the tier and the next number', () => {
    expect(stableCommands.match(/NPM_VERSION=\$\(node scripts\/resolve-publish-version\.mjs --highest-published\)/g)).toHaveLength(2);
    expect(local.match(/= publishedVersionRead\(\)/g)).toHaveLength(2);
  });

  it('mirrors the workflow commands that are not node scripts', () => {
    expect(stableCommands).toContain('npm version "$NEXT" --no-git-tag-version --allow-same-version');
    expect(local).toContain("['version', VERSION, '--no-git-tag-version', '--allow-same-version']");
    expect(stableCommands).toContain('git commit -m "chore: release v');
    expect(local).toContain('`chore: release v${VERSION} [skip ci]`');
    expect(stableCommands).toContain('for attempt in 1 2 3 4 5');
    expect(local).toContain('maxAttempts = 5');
    expect(stableCommands).toContain('git push origin HEAD:main');
    expect(stableCommands).not.toContain('git push origin main');
    expect(stableCommands).toContain('git tag "v${{ steps.bump.outputs.version }}"');
    expect(stableCommands).toContain('git -c merge.renames=false rebase origin/main');
    // CI can race a concurrent code merge. Its tag must stay on the exact
    // release cut that npm received, even if main needs a later rebase.
    expect(stableCommands.indexOf('git tag "v${{ steps.bump.outputs.version }}"'))
      .toBeLessThan(stableCommands.indexOf('git -c merge.renames=false rebase origin/main'));
    expect(stableCommands.indexOf('git push origin "v${{ steps.bump.outputs.version }}"'))
      .toBeLessThan(stableCommands.indexOf('git push origin HEAD:main'));
    expect(local).toContain("['-c', 'merge.renames=false', 'rebase', `${remote}/main`]");
    // The local default has a stricter atomic path. Its explicit
    // --keep-tag-on-published recovery path mirrors the CI race behavior.
    expect(local).toContain("['push', '--atomic', remote, 'HEAD:main', tag]");
  });

  it('never bypasses hooks and never force-pushes', () => {
    expect(local).not.toMatch(/--no-verify|HUSKY\s*[:=]|INSTAR_PRE_PUSH_SKIP|--force|'-f'/);
  });

  it('rejects unknown arguments without touching anything', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'release-local.mjs'), '--publish-now'], { encoding: 'utf-8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('unknown argument');
  });
});
