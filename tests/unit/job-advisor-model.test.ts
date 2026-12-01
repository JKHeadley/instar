/**
 * job-advisor-model (docs/specs/job-advisor-model.md): a job's `advisorModel` reaches Claude Code
 * as `--advisor <model>` on both job lanes, every other engine records it as not supported, a bad
 * value records `invalid` and sends nothing, and both job loaders refuse an out-of-enum value.
 */
import { describe, it, expect } from 'vitest';
import { buildInteractiveLaunch, buildHeadlessLaunch } from '../../src/core/frameworkSessionLaunch.js';
import { ADVISOR_MODELS, clampAdvisorModel } from '../../src/core/advisorModel.js';
import { validateJob } from '../../src/scheduler/JobLoader.js';
import { validateManifest } from '../../src/scheduler/AgentMdJobLoader.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';

type Feature = { feature: string; requestedValue: string; value: string; channel: 'argv' | 'env' };
type Drop = { feature: string; requestedValue?: string; reason: string };
type Spec = { argv: string[]; envOverrides: Record<string, string>; applied: Feature[]; dropped: Drop[] };

const ENGINES = ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli', 'grok-build'] as const;
const PROMPT = 'run the job';

const headless = (engine: string, extra: Record<string, unknown> = {}): Spec =>
  buildHeadlessLaunch(engine as never, { binaryPath: '/bin/engine', prompt: PROMPT, ...extra } as never) as Spec;
const interactive = (engine: string, extra: Record<string, unknown> = {}): Spec =>
  buildInteractiveLaunch(engine as never, {
    binaryPath: '/bin/engine', ...(engine === 'grok-build' ? { grokInteractiveOptIn: true } : {}), ...extra,
  } as never) as Spec;
/** Grok headless writes its prompt to a fresh mkdtemp path each call; normalise it for comparison. */
const norm = (s: Spec) => ({
  argv: s.argv.map((x) => x.replace(/.*\/grok-scratch-[^/]+\/prompt\.txt$/, '<grok-prompt>')),
  env: s.envOverrides,
});
const advisorAt = (argv: string[]) => argv.flatMap((a, i) => (a === '--advisor' ? [i] : []));
const advisorEntries = (s: Spec) => [...s.applied, ...s.dropped].filter((e) => e.feature === 'advisorModel');

describe('clampAdvisorModel', () => {
  it('accepts each enum member, treats absent and null as absent, and refuses anything else', () => {
    for (const m of ADVISOR_MODELS) expect(clampAdvisorModel(m)).toEqual({ model: m });
    expect(clampAdvisorModel(undefined)).toEqual({});
    expect(clampAdvisorModel(null)).toEqual({});
    for (const bad of ['Opus', 'gpt-6', '', 7, {}, ['opus'], 'opus --dangerously-skip-permissions']) {
      expect(clampAdvisorModel(bad), JSON.stringify(bad)).toEqual({ invalid: true });
    }
  });
});

describe('headless builder (the job lane)', () => {
  for (const model of ADVISOR_MODELS) {
    it(`claude-code ${model}: exactly one --advisor pair, immediately before -p, with the prompt last`, () => {
      const s = headless('claude-code', { model: 'sonnet', advisorModel: model });
      const at = advisorAt(s.argv);
      expect(at, JSON.stringify(s.argv)).toHaveLength(1);
      expect(s.argv[at[0] + 1]).toBe(model);
      expect(s.argv[at[0] + 2]).toBe('-p');
      expect(s.argv[s.argv.length - 1]).toBe(PROMPT);
      expect(s.applied).toEqual([{ feature: 'advisorModel', requestedValue: model, value: model, channel: 'argv' }]);
      expect(s.dropped).toEqual([]);
    });
  }

  it('claude-code with a thinking mode too: both are applied and the prompt stays last', () => {
    const s = headless('claude-code', { model: 'sonnet', thinkingMode: 'high', advisorModel: 'opus' });
    expect(s.applied).toEqual([
      { feature: 'thinkingMode', requestedValue: 'high', value: 'high', channel: 'argv' },
      { feature: 'advisorModel', requestedValue: 'opus', value: 'opus', channel: 'argv' },
    ]);
    expect(s.argv.slice(-4)).toEqual(['--advisor', 'opus', '-p', PROMPT]);
  });

  it('a prompt that is itself "-p" does not move the flag', () => {
    const s = buildHeadlessLaunch('claude-code', { binaryPath: '/bin/engine', prompt: '-p', advisorModel: 'opus' } as never) as Spec;
    expect(s.argv.slice(-4)).toEqual(['--advisor', 'opus', '-p', '-p']);
  });

  for (const engine of ENGINES.filter((e) => e !== 'claude-code')) {
    it(`${engine}: not-supported, and argv/env identical to the launch without the field`, () => {
      const s = headless(engine, { advisorModel: 'opus' });
      expect(advisorEntries(s)).toEqual([{ feature: 'advisorModel', requestedValue: 'opus', reason: 'not-supported' }]);
      expect(norm(s)).toEqual(norm(headless(engine)));
    });
  }

  it('an invalid value is recorded as invalid with no requested value and sends nothing', () => {
    const s = headless('claude-code', { advisorModel: 'gpt-6' });
    expect(s.dropped).toEqual([{ feature: 'advisorModel', reason: 'invalid' }]);
    expect(advisorAt(s.argv)).toEqual([]);
    expect(norm(s)).toEqual(norm(headless('claude-code')));
  });

  it('field absent: no --advisor and no advisor record', () => {
    const s = headless('claude-code', { model: 'sonnet' });
    expect(advisorAt(s.argv)).toEqual([]);
    expect(advisorEntries(s)).toEqual([]);
  });
});

describe('interactive builder (the rerouted job lane)', () => {
  it('claude-code: --advisor appended as the final pair, recorded applied', () => {
    const s = interactive('claude-code', { advisorModel: 'opus' });
    expect(s.argv.slice(-2)).toEqual(['--advisor', 'opus']);
    expect(advisorAt(s.argv)).toHaveLength(1);
    expect(s.applied).toEqual([{ feature: 'advisorModel', requestedValue: 'opus', value: 'opus', channel: 'argv' }]);
  });

  for (const engine of ENGINES.filter((e) => e !== 'claude-code')) {
    it(`${engine}: not-supported, argv unchanged`, () => {
      const s = interactive(engine, { advisorModel: 'opus' });
      expect(advisorEntries(s)).toEqual([{ feature: 'advisorModel', requestedValue: 'opus', reason: 'not-supported' }]);
      expect(norm(s)).toEqual(norm(interactive(engine)));
    });
  }

  it('field absent (every topic session): argv unchanged, no advisor record', () => {
    const s = interactive('claude-code');
    expect(advisorAt(s.argv)).toEqual([]);
    expect(advisorEntries(s)).toEqual([]);
  });
});

describe('job loaders refuse an out-of-enum advisorModel', () => {
  const job = (extra: Record<string, unknown>) => ({
    slug: 'advisor-probe', name: 'Advisor probe', description: 'probe', schedule: '0 * * * *',
    priority: 'low', expectedDurationMinutes: 5, model: 'sonnet', enabled: true,
    execute: { type: 'prompt', value: 'hi' }, ...extra,
  });

  it('JobLoader.validateJob accepts each member and refuses anything else', () => {
    for (const m of ADVISOR_MODELS) expect(() => validateJob(job({ advisorModel: m }))).not.toThrow();
    expect(() => validateJob(job({}))).not.toThrow();
    for (const bad of ['gpt-6', 'Opus', 3]) {
      expect(() => validateJob(job({ advisorModel: bad })), String(bad)).toThrow(/advisorModel/);
    }
  });

  it('AgentMdJobLoader.validateManifest accepts each member, keeps it, and refuses anything else', () => {
    const manifest = (extra: Record<string, unknown>) => ({
      slug: 'advisor-probe', origin: 'user', schedule: '0 * * * *', priority: 'low',
      expectedDurationMinutes: 5, enabled: true, execute: { type: 'agentmd' }, ...extra,
    });
    for (const m of ADVISOR_MODELS) expect(validateManifest(manifest({ advisorModel: m })).advisorModel).toBe(m);
    for (const bad of ['gpt-6', 'Opus', 3]) {
      expect(() => validateManifest(manifest({ advisorModel: bad })), String(bad)).toThrow(/advisorModel/);
    }
  });
});

describe('JobScheduler hands the job\'s advisorModel to spawnSession', () => {
  const sampleJob = (extra: Record<string, unknown>) => ({
    slug: 'advisor-job', name: 'Advisor job', description: 'd', schedule: '0 * * * *', priority: 'medium',
    expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'review' }, ...extra,
  });
  const run = async (extra: Record<string, unknown>) => {
    const project = createTempProject();
    const sm = createMockSessionManager();
    const scheduler = new JobScheduler(
      { jobsFile: createSampleJobsFile(project.stateDir, [sampleJob(extra)] as never), enabled: true, maxParallelJobs: 2, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } } as never,
      sm as never, project.state, project.stateDir,
    );
    try {
      scheduler.start();
      expect(await scheduler.triggerJob('advisor-job', 'test')).toBe('triggered');
      await new Promise((r) => setTimeout(r, 50));
      return sm._lastSpawnArgs as Record<string, unknown> | null;
    } finally {
      scheduler.stop();
      project.cleanup();
    }
  };

  it('set: the spawn options carry it', async () => {
    const args = await run({ advisorModel: 'opus' });
    expect(args?.advisorModel).toBe('opus');
    expect(args?.model).toBe('sonnet');
  });

  it('absent: the spawn options carry no advisorModel key', async () => {
    const args = await run({});
    expect(args).not.toBeNull();
    expect('advisorModel' in (args ?? {})).toBe(false);
  });
});
