/**
 * ACT-059 + ACT-053: CI workflow invariants.
 *
 * ACT-059 — every ci.yml job declares timeout-minutes. Without one a job
 * inherits GitHub's 6-hour default; on 2026-10-08 a hung unit shard held
 * PR 2141 BLOCKED for 6h00m while every other check was green. A job added
 * without a limit fails here.
 *
 * ACT-053 — a PR into a feature branch is never shown CLEAN: ci.yml stays
 * main-only (no full suite on every stacked push), and stacked-pr-guard.yml
 * turns every non-main-base PR red with the reason.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { embeddingCacheRoot } from '../setup/real-embedding-cache.mjs';

type Job = { 'timeout-minutes'?: unknown; 'runs-on'?: unknown; steps?: Array<{ run?: string; uses?: string; env?: Record<string, unknown>; with?: Record<string, unknown> }> };
type Workflow = { on?: Record<string, unknown>; env?: Record<string, unknown>; jobs?: Record<string, Job> };

function load(file: string): Workflow {
  const parsed = yaml.load(readFileSync(join(process.cwd(), '.github/workflows', file), 'utf8'));
  expect(parsed).toBeTypeOf('object');
  return parsed as Workflow;
}

/** The fast checks and the long tests, which are one file each. */
const bothJobs = () => ['ci.yml', 'main-tests.yml'].flatMap((file) => Object.entries(load(file).jobs ?? {}));

describe('ci.yml and main-tests.yml — every job has a timeout (ACT-059)', () => {
  const jobs = bothJobs();

  it('has jobs to check', () => {
    expect(jobs.length).toBeGreaterThan(5);
  });

  for (const [id, job] of jobs) {
    it(`${id} declares a timeout-minutes between 1 and 120`, () => {
      const t = job['timeout-minutes'];
      expect(typeof t, `${id} has no timeout-minutes — it would inherit GitHub's 6-hour default`).toBe('number');
      expect(t as number).toBeGreaterThanOrEqual(1);
      // A limit near the 6h default is no limit; the slowest job measured ~35 min.
      expect(t as number).toBeLessThanOrEqual(120);
    });
  }

  it('the heavy test jobs keep headroom over their measured slowest runs (2026-11-02)', () => {
    const t = (id: string) => (load('main-tests.yml').jobs ?? {})[id]?.['timeout-minutes'] as number;
    expect(t('unit')).toBeGreaterThanOrEqual(45); // slowest shard 29.6 min
    expect(t('integration')).toBeGreaterThanOrEqual(40); // slowest 24.4 min
    expect(t('e2e')).toBeGreaterThanOrEqual(55); // slowest 34.9 min
  });
});

describe('main-tests.yml: main runs every test file once', () => {
  it.each([['unit', 'npm test --'], ['integration', 'npm run test:integration --'], ['e2e', 'npm run test:e2e --']])(
    '%s runs its own config, in as many parts as there are jobs', (id, command) => {
      const job = (load('main-tests.yml').jobs ?? {})[id] as Job & { strategy?: { matrix?: { shard?: number[] } } };
      const shards = job.strategy?.matrix?.shard ?? [];
      expect(shards).toEqual(shards.map((_, i) => i + 1));
      const runs = (job.steps ?? []).map((step) => step.run ?? '').filter((run) => /npm (test|run test)/.test(run));
      expect(runs).toEqual([`${command} --shard=\${{ matrix.shard }}/${shards.length}`]);
    });

  it('the daily run on the newer Node takes the same three kinds in full, with a limit', () => {
    const job = load('newer-node-daily.yml').jobs?.tests as Job & { strategy: { matrix: { kind: string[]; shard: number[] } } };
    expect(job.strategy.matrix.kind).toEqual(['test', 'test:integration', 'test:e2e']);
    expect(job.steps?.map((step) => step.run)).toContain(`npm run \${{ matrix.kind }} -- --shard=\${{ matrix.shard }}/${job.strategy.matrix.shard.length}`);
    expect(job['timeout-minutes']).toBeLessThanOrEqual(120);
  });
});

describe('ci.yml and main-tests.yml: installing packages needs no graphics-card files', () => {
  it('every Linux job that runs install scripts skips the CUDA download of onnxruntime-node', () => {
    const installs = bothJobs()
      .filter(([, job]) => String(job['runs-on']).startsWith('ubuntu'))
      .flatMap(([id, job]) => (job.steps ?? []).filter((step) => step.run?.trim() === 'npm ci').map((step) => ({ id, step })));
    expect(installs.length).toBeGreaterThan(0);
    expect(installs.filter(({ step }) => step.env?.ONNXRUNTIME_NODE_INSTALL !== 'skip').map(({ id }) => id)).toEqual([]);
  });
});

describe('ci.yml and main-tests.yml: a download that hangs does not use up the job', () => {
  it('every checkout gives up on a transfer that is too slow', () => {
    const checkouts = ['ci.yml', 'main-tests.yml'].flatMap((file) => {
      const { env, jobs } = load(file);
      return Object.entries(jobs ?? {}).flatMap(([id, job]) => (job.steps ?? [])
        .filter((step) => step.uses?.startsWith('actions/checkout@')).map((step) => ({ id, env: { ...env, ...step.env } })));
    });
    expect(checkouts.length).toBeGreaterThan(0);
    expect(checkouts.filter(({ env }) => !(Number(env.GIT_HTTP_LOW_SPEED_LIMIT) > 0 && Number(env.GIT_HTTP_LOW_SPEED_TIME) > 0)).map(({ id }) => id)).toEqual([]);
  });
});

describe('the test model comes from the store of GitHub, not from its host, in every part of every run', () => {
  const jobs = (file: string) => Object.values(load(file).jobs ?? {});
  it.each([['main-tests.yml', 'actions/cache@v4', 3], ['newer-node-daily.yml', 'actions/cache@v4', 1], ['outside-tests.yml', 'actions/cache/restore@v4', 1]])(
    '%s takes it before the tests start; the borrowed machines only read it', (file, action, count) => {
      const starts = (run = '') => /npm (test|run (test|\$\{\{ matrix\.kind))|tools\/part\.mjs"/.test(run);
      const testing = jobs(file).filter((job) => job.steps?.some((step) => starts(step.run)));
      expect(testing).toHaveLength(count);
      for (const { steps = [] } of testing) {
        const at = steps.findIndex((step) => step.uses?.startsWith('actions/cache'));
        expect(at).toBeGreaterThan(-1);
        expect(at).toBeLessThan(steps.findIndex((step) => starts(step.run)));
        expect(steps[at].uses).toBe(action);
        expect(steps[at].with).toEqual({
          path: embeddingCacheRoot({}, '~'.padStart(2, '/')).slice(1),
          key: "test-embeddings-${{ hashFiles('tests/setup/real-embedding-cache.mjs') }}",
        });
      }
    });
});

describe('stacked PRs are never shown CLEAN (ACT-053)', () => {
  it('ci.yml still runs the suite only for PRs into main (no extra load per stacked push)', () => {
    const pr = load('ci.yml').on?.pull_request as { branches?: string[] };
    expect(pr?.branches).toEqual(['main']);
  });

  it('stacked-pr-guard runs on every non-main base, including base changes', () => {
    const pr = load('stacked-pr-guard.yml').on?.pull_request as { types?: string[]; 'branches-ignore'?: string[]; branches?: string[] };
    expect(pr?.['branches-ignore']).toEqual(['main']);
    expect(pr?.branches).toBeUndefined();
    expect(pr?.types).toEqual(expect.arrayContaining(['opened', 'synchronize', 'reopened', 'edited']));
  });

  it('the guard job always fails, is cheap, and keeps the branch name out of the shell text', () => {
    const jobs = Object.values(load('stacked-pr-guard.yml').jobs ?? {});
    expect(jobs).toHaveLength(1);
    const job = jobs[0];
    expect(job['timeout-minutes']).toBeLessThanOrEqual(5);
    const steps = job.steps ?? [];
    expect(steps.some((s) => s.uses)).toBe(false); // no checkout, no setup
    const run = steps.map((s) => s.run ?? '').join('\n');
    expect(run).toMatch(/exit 1\s*$/);
    // A branch name is attacker-chosen text: it must reach the script via env.
    expect(run).not.toContain('github.base_ref');
    expect(run).not.toContain('head_ref');
  });
});

describe('ux-impact-pr-gate.yml: installing packages needs no graphics-card files', () => {
  it('every step that runs install scripts skips the CUDA download of onnxruntime-node', () => {
    const installs = Object.values(load('ux-impact-pr-gate.yml').jobs ?? {})
      .flatMap((job) => job.steps ?? [])
      .filter((step) => /\bpnpm install\b/.test(step.run ?? '') && !step.run?.includes('--ignore-scripts'));
    expect(installs.length).toBeGreaterThan(0);
    expect(installs.filter((step) => step.env?.ONNXRUNTIME_NODE_INSTALL !== 'skip')).toEqual([]);
  });
});
