/** Tests on borrowed machines: what they may do, and what of their answer counts. The run itself: rentalSecondTry.test.ts. */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — .mjs script, no type declarations
import { agentLogin, joinParts, PARTS, pickRun } from '../../../scripts/outside/github.mjs';
// @ts-expect-error — .mjs script, no type declarations
import { partFiles } from '../../../scripts/outside/part.mjs';
import { createAuthenticatedGitHubCliRuntimeResolver } from '../../../src/core/githubRuntime.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { afterOutside } from '../../../src/localVerify/outsideRun.js';

type Step = { run?: string; uses?: string; with?: Record<string, unknown> };
type Job = { if?: string; 'timeout-minutes': number; permissions?: unknown; strategy: { matrix: { part: number[] } }; steps: Step[] };

describe('outside-tests.yml: borrowed machines run tests and decide nothing', () => {
  it('starts only by hand, may only read, knows no secret, ends in time, and puts no input into a shell line', () => {
    const text = readFileSync(join(process.cwd(), '.github/workflows/outside-tests.yml'), 'utf8');
    const flow = yaml.load(text) as { on: object; permissions: unknown; jobs: Record<string, Job> };
    const job = flow.jobs.part;
    expect(Object.keys(flow.on)).toEqual(['workflow_dispatch']);
    expect(flow.permissions).toEqual({ contents: 'read' });
    expect(Object.keys(flow.jobs)).toEqual(['part']);
    expect(job.permissions).toBeUndefined();
    expect(job.if).toBe("github.ref == 'refs/heads/main'");
    expect(text).not.toMatch(/secrets\.|github\.token/);
    expect(job['timeout-minutes']).toBeLessThanOrEqual(25);
    expect(job.strategy.matrix.part).toEqual(Array.from({ length: PARTS }, (_, i) => i + 1));
    for (const step of job.steps) expect(step.run ?? '').not.toContain('${{');
    expect(job.steps.find((s) => s.uses?.startsWith('actions/checkout'))!.with).toMatchObject({ 'persist-credentials': false });
  });

  it('gives every test file to exactly one part, except those that stay home', () => {
    const files = [...Array.from({ length: 23 }, (_, i) => `tests/unit/a${i}.test.ts`), 'tests/integration/b.test.ts', 'tests/e2e/c.test.ts', 'tests/helpers/h.ts'];
    const given = Array.from({ length: 4 }, (_, i) => partFiles(files, ['tests/unit/a3.test.ts'], i + 1, 4)).flatMap((lanes) => lanes.flatMap((l: { files: string[] }) => l.files));
    expect(given.sort()).toEqual(files.filter((f) => f.endsWith('.test.ts') && !f.includes('a3.')).sort());
  });

  it('uses only the login of the agent itself: a foreign one it inherited starts nothing', () => {
    const home = mkdtempSync(join(tmpdir(), 'outside-login-'));
    try {
      const inherited = { PATH: '', GITHUB_TOKEN: 'made-up-foreign-login', GH_TOKEN: 'made-up-foreign-login' };
      // The real resolver over an empty home; only the machine's key store is left alone.
      const real: typeof createAuthenticatedGitHubCliRuntimeResolver = (o) => createAuthenticatedGitHubCliRuntimeResolver({ ...o, forceFileKey: true });
      expect(() => agentLogin(home, inherited, real)).toThrow('github-auth-unavailable');
    } finally {
      SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'outsideRun.test' });
    }
  });

  it('takes only its own first run on main', () => {
    const run = { displayTitle: 'n', event: 'workflow_dispatch', headBranch: 'main', attempt: 1 };
    expect(pickRun([{ ...run, displayTitle: 'other' }], 'n')).toBeNull();
    expect(pickRun([run], 'n')).toBe(run);
    for (const bad of [[run, run], [{ ...run, attempt: 2 }], [{ ...run, headBranch: 'x' }], [{ ...run, event: 'push' }]]) expect(() => pickRun(bad, 'n')).toThrow();
  });

  it('answers only with every part, all from one tree and Node version, and loses no red or error', () => {
    const part = (n: number, red = 0, errors: number | null = 0) => ({ part: n, tree: 't', node: 'v', root: '/r', lanes: { unit: { exitCode: red, seconds: n, unhandledErrors: errors,
      json: { success: !red, testResults: [{ name: `/r/${n}` }], numTotalTests: 2, numPassedTests: 2 - red, numFailedTests: red } } } });
    const [unit] = joinParts([part(1, 1), part(2, 0, 3)], 2, 'x').reports;
    expect(unit).toMatchObject({ host: 'linux', lane: 'unit', exitCode: 1, seconds: 2, unhandledErrors: 3 });
    expect(JSON.parse(unit.json)).toMatchObject({ success: false, numTotalTests: 4, numFailedTests: 1, testResults: [{ name: '/r/1' }, { name: '/r/2' }] });
    expect(joinParts([part(1), part(2, 0, null)], 2, 'x').reports[0].unhandledErrors).toBeNull();
    for (const bad of [[part(1)], [part(1), part(1)], [part(1), { ...part(2), tree: 'u' }], [part(1), { ...part(2), node: 'w' }]]) expect(() => joinParts(bad, 2, 'x')).toThrow();
  });
});

it('gives the change back when more than three files are red, without a second try', () => {
  const counts = (failed: number) => ({ passed: 1, failed, skipped: 0, todo: 0 });
  const lanes = (n: number) => [{ lane: 'unit' as const, seconds: 1, report: { files: new Map(Array.from({ length: 5 }, (_, i) => [`${i}`, counts(i < n ? 1 : 0)])) } }];
  expect(afterOutside(lanes(3), new Set())?.red).toHaveLength(3);
  expect(afterOutside(lanes(4), new Set())).toBeNull();
});
