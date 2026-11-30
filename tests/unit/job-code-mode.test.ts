/**
 * job-code-mode (docs/specs/job-code-mode.md): `codeMode: 'on'` reaches an interactive Claude Code
 * launch as CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1; headless Claude Code records `headless-lane`
 * (Code Mode never starts under -p); other engines record `not-supported`; `off` sends nothing;
 * loaders refuse other values; the login's one-time consent is pre-answered only when asked.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInteractiveLaunch, buildHeadlessLaunch } from '../../src/core/frameworkSessionLaunch.js';
import { CODE_MODE_SETTINGS, CODE_MODE_ENV, CODE_MODE_CONSENT_FLAGS, clampCodeMode } from '../../src/core/jobCodeMode.js';
import { ensureInteractiveReady, INTERACTIVE_ONBOARDING_FLAGS } from '../../src/core/ensureInteractiveReady.js';
import { validateJob } from '../../src/scheduler/JobLoader.js';
import { validateManifest } from '../../src/scheduler/AgentMdJobLoader.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';

type Feature = { feature: string; requestedValue: string; value: string; channel: 'argv' | 'env' };
type Drop = { feature: string; requestedValue?: string; reason: string };
type Spec = { argv: string[]; envOverrides: Record<string, string>; applied: Feature[]; dropped: Drop[] };

const ENGINES = ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli', 'grok-build'] as const;
const headless = (engine: string, extra: Record<string, unknown> = {}): Spec =>
  buildHeadlessLaunch(engine as never, { binaryPath: '/bin/engine', prompt: 'run the job', ...extra } as never) as Spec;
const interactive = (engine: string, extra: Record<string, unknown> = {}): Spec =>
  buildInteractiveLaunch(engine as never, {
    binaryPath: '/bin/engine', ...(engine === 'grok-build' ? { grokInteractiveOptIn: true } : {}), ...extra,
  } as never) as Spec;
const norm = (s: Spec) => ({
  argv: s.argv.map((x) => x.replace(/.*\/grok-scratch-[^/]+\/prompt\.txt$/, '<grok-prompt>')),
  env: s.envOverrides,
});
const codeEntries = (s: Spec) => [...s.applied, ...s.dropped].filter((e) => e.feature === 'codeMode');

describe('clampCodeMode', () => {
  it('accepts on/off, treats absent and null as absent, refuses anything else', () => {
    for (const m of CODE_MODE_SETTINGS) expect(clampCodeMode(m)).toEqual({ mode: m });
    expect(clampCodeMode(undefined)).toEqual({});
    expect(clampCodeMode(null)).toEqual({});
    for (const bad of ['ON', 'true', true, 1, '', 'on;rm']) expect(clampCodeMode(bad), String(bad)).toEqual({ invalid: true });
  });
});

describe('interactive builder (the job lane Code Mode uses)', () => {
  it('claude-code on: the env switch is set and recorded applied on the env channel; argv unchanged', () => {
    const s = interactive('claude-code', { codeMode: 'on' });
    expect(s.envOverrides[CODE_MODE_ENV]).toBe('1');
    expect(s.applied).toEqual([{ feature: 'codeMode', requestedValue: 'on', value: `${CODE_MODE_ENV}=1`, channel: 'env' }]);
    expect(s.argv).toEqual(interactive('claude-code').argv);
  });

  it('claude-code off, absent: nothing sent, nothing recorded', () => {
    for (const extra of [{ codeMode: 'off' }, {}]) {
      const s = interactive('claude-code', extra);
      expect(s.envOverrides[CODE_MODE_ENV]).toBeUndefined();
      expect(codeEntries(s)).toEqual([]);
    }
  });

  for (const engine of ENGINES.filter((e) => e !== 'claude-code')) {
    it(`${engine} on: not-supported, launch identical to the one without the field`, () => {
      const s = interactive(engine, { codeMode: 'on' });
      expect(codeEntries(s)).toEqual([{ feature: 'codeMode', requestedValue: 'on', reason: 'not-supported' }]);
      expect(norm(s)).toEqual(norm(interactive(engine)));
    });
  }

  it('an invalid value records invalid and sends nothing', () => {
    const s = interactive('claude-code', { codeMode: 'yes' });
    expect(s.dropped).toEqual([{ feature: 'codeMode', reason: 'invalid' }]);
    expect(s.envOverrides[CODE_MODE_ENV]).toBeUndefined();
  });
});

describe('headless builder', () => {
  it('claude-code on: headless-lane (Code Mode never starts under -p), nothing sent', () => {
    const s = headless('claude-code', { codeMode: 'on' });
    expect(codeEntries(s)).toEqual([{ feature: 'codeMode', requestedValue: 'on', reason: 'headless-lane' }]);
    expect(norm(s)).toEqual(norm(headless('claude-code')));
  });

  for (const engine of ENGINES.filter((e) => e !== 'claude-code')) {
    it(`${engine} on: not-supported, launch unchanged`, () => {
      const s = headless(engine, { codeMode: 'on' });
      expect(codeEntries(s)).toEqual([{ feature: 'codeMode', requestedValue: 'on', reason: 'not-supported' }]);
      expect(norm(s)).toEqual(norm(headless(engine)));
    });
  }

  it('with an advisor too: both features are recorded independently', () => {
    const s = interactive('claude-code', { codeMode: 'on', advisorModel: 'opus' });
    expect(s.applied.map((a) => a.feature)).toEqual(['advisorModel', 'codeMode']);
  });
});

describe('ensureInteractiveReady codeModeConsent', () => {
  const homes: string[] = [];
  afterEach(() => { for (const h of homes.splice(0)) SafeFsExecutor.safeRmSync(h, { recursive: true, force: true, operation: 'tests/unit/job-code-mode.test.ts:cleanup' }); });
  const home = (seed?: Record<string, unknown>) => {
    const h = fs.mkdtempSync(path.join(os.tmpdir(), 'job-code-mode-home-'));
    homes.push(h);
    if (seed) fs.writeFileSync(path.join(h, '.claude.json'), JSON.stringify(seed));
    return h;
  };
  const read = (h: string) => JSON.parse(fs.readFileSync(path.join(h, '.claude.json'), 'utf-8')) as Record<string, unknown>;

  it('without the option: the consent flags are never written', () => {
    const h = home({ keep: 'me' });
    ensureInteractiveReady(h);
    const j = read(h);
    for (const f of CODE_MODE_CONSENT_FLAGS) expect(j[f]).toBeUndefined();
    for (const f of INTERACTIVE_ONBOARDING_FLAGS) expect(j[f]).toBe(true);
    expect(j.keep).toBe('me');
  });

  it('with the option: both consent flags are seeded, other keys kept, and a second call is a no-op', () => {
    const h = home({ keep: 'me', oauthAccount: { id: 'x' } });
    const first = ensureInteractiveReady(h, { codeModeConsent: true });
    expect(first.patched).toBe(true);
    const j = read(h);
    for (const f of CODE_MODE_CONSENT_FLAGS) expect(j[f]).toBe(true);
    expect(j.keep).toBe('me');
    expect(j.oauthAccount).toEqual({ id: 'x' });
    expect(ensureInteractiveReady(h, { codeModeConsent: true })).toEqual({ patched: false, reason: 'already interactive-ready' });
  });

  it('an already-ready home that lacks only the consent is patched when asked', () => {
    const ready = Object.fromEntries(INTERACTIVE_ONBOARDING_FLAGS.map((f) => [f, true]));
    const h = home(ready);
    expect(ensureInteractiveReady(h).patched).toBe(false);
    const r = ensureInteractiveReady(h, { codeModeConsent: true });
    expect(r.patched).toBe(true);
    expect(r.reason).toContain(CODE_MODE_CONSENT_FLAGS[0]);
  });
});

describe('job loaders refuse an out-of-enum codeMode', () => {
  const job = (extra: Record<string, unknown>) => ({
    slug: 'code-mode-probe', name: 'Code Mode probe', description: 'probe', schedule: '0 * * * *',
    priority: 'low', expectedDurationMinutes: 5, model: 'sonnet', enabled: true,
    execute: { type: 'prompt', value: 'hi' }, ...extra,
  });
  it('JobLoader.validateJob', () => {
    for (const m of CODE_MODE_SETTINGS) expect(() => validateJob(job({ codeMode: m }))).not.toThrow();
    for (const bad of ['yes', true, 'ON']) expect(() => validateJob(job({ codeMode: bad })), String(bad)).toThrow(/codeMode/);
  });
  it('AgentMdJobLoader.validateManifest keeps a valid value and refuses others', () => {
    const manifest = (extra: Record<string, unknown>) => ({
      slug: 'code-mode-probe', origin: 'user', schedule: '0 * * * *', priority: 'low',
      expectedDurationMinutes: 5, enabled: true, execute: { type: 'agentmd' }, ...extra,
    });
    for (const m of CODE_MODE_SETTINGS) expect(validateManifest(manifest({ codeMode: m })).codeMode).toBe(m);
    for (const bad of ['yes', true]) expect(() => validateManifest(manifest({ codeMode: bad })), String(bad)).toThrow(/codeMode/);
  });
});

describe('JobScheduler hands the job\'s codeMode to spawnSession', () => {
  it('set → carried; absent → no key', async () => {
    for (const [extra, expected] of [[{ codeMode: 'on' }, 'on'], [{}, undefined]] as const) {
      const project = createTempProject();
      const sm = createMockSessionManager();
      const scheduler = new JobScheduler(
        { jobsFile: createSampleJobsFile(project.stateDir, [{
          slug: 'cm-job', name: 'CM job', description: 'd', schedule: '0 * * * *', priority: 'medium',
          expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'work' }, ...extra,
        }] as never), enabled: true, maxParallelJobs: 2, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } } as never,
        sm as never, project.state, project.stateDir,
      );
      try {
        scheduler.start();
        expect(await scheduler.triggerJob('cm-job', 'test')).toBe('triggered');
        await new Promise((r) => setTimeout(r, 50));
        const args = sm._lastSpawnArgs as Record<string, unknown> | null;
        expect(args).not.toBeNull();
        if (expected) expect(args!.codeMode).toBe(expected);
        else expect('codeMode' in args!).toBe(false);
      } finally {
        scheduler.stop();
        project.cleanup();
      }
    }
  });
});
