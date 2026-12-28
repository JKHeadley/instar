/**
 * Codex task continuation and learning from corrections are on by default. An update turns an untouched
 * shipped Codex block on once; every sign of a choice made on the agent stays, and a written "off" for
 * corrections always stays, without being reported as a fault.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getInitDefaults } from '../../src/config/ConfigDefaults.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { GUARD_MANIFEST } from '../../src/monitoring/guardManifest.js';
import { deriveGuardRow } from '../../src/monitoring/guardPostureView.js';
import { deriveLadderRung, nextRung, parseLadderRegistry } from '../../src/monitoring/MaturationLadder.js';
import { readShippedRegistry } from '../../src/monitoring/MaturationLadderService.js';

type Json = Record<string, any>;
const FEATURE = 'autonomousSessions.codexTaskContinuation';
const shipped = (): Json => ({
  enabled: false, preparationCarrierEnabled: false, maxDurationSeconds: 14400,
  maxContinuations: 40, auditRetentionDays: 14, auditMaxRows: 5000,
});

describe('two features that are on by default', () => {
  let dir: string;
  const file = () => path.join(dir, 'config.json');
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'defaults-on-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/defaults-on-codex-continuation-and-corrections.test.ts' }));

  /** The settings after the real update step. */
  const update = (config: Json): Json => {
    fs.writeFileSync(file(), JSON.stringify({ port: 4040, projectName: 'made-up', ...config }));
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: dir, port: 4040, hasTelegram: false, projectName: 'made-up' });
    (migrator as unknown as { migrateConfig(r: MigrationResult): void }).migrateConfig(result);
    expect(result.errors).toEqual([]);
    return JSON.parse(fs.readFileSync(file(), 'utf-8'));
  };
  const codexAfter = (block: Json, rest: Json = {}) => update({ autonomousSessions: { codexTaskContinuation: block }, ...rest }).autonomousSessions.codexTaskContinuation;

  it('a new agent starts with both on, and their riskier parts off', () => {
    for (const type of ['managed-project', 'standalone'] as const) {
      const config = getInitDefaults(type) as Json;
      expect(config.autonomousSessions.codexTaskContinuation).toEqual({ ...shipped(), enabled: true });
      expect(config.monitoring.correctionLearning).toMatchObject({ enabled: true, selfViolationSignal: false, autoFeedback: false, telegramDigest: false, llmDailyCents: 25 });
    }
  });

  it('an installed agent with the untouched Codex block gets it on, and nothing else in it changes', () => {
    expect(codexAfter(shipped())).toEqual({ ...shipped(), enabled: true });
  });

  it('an owner who switches it off afterwards stays off over every later update', () => {
    const config = update({ autonomousSessions: { codexTaskContinuation: shipped() } });
    config.autonomousSessions.codexTaskContinuation.enabled = false;
    expect(update(update(config)).autonomousSessions.codexTaskContinuation).toEqual(shipped());
  });

  it('a choice made after the first update stands, also when the block is back at the shipped values', () => {
    const config = update({ autonomousSessions: { codexTaskContinuation: { ...shipped(), maxContinuations: 10 } } });
    config.autonomousSessions.codexTaskContinuation = shipped();
    expect(update(config).autonomousSessions.codexTaskContinuation).toEqual(shipped());
  });

  it.each([
    ['another limit', { maxContinuations: 10 }],
    ['the carrier switched on', { preparationCarrierEnabled: true }],
    ['a note of their own', { note: 'keep off' }],
  ])('a block with %s is a choice and stays off', (_name, change) => {
    expect(codexAfter({ ...shipped(), ...change })).toEqual({ ...shipped(), ...change });
  });

  it.each([
    ['a hold in the ladder', { maturation: { ladder: { holds: { [FEATURE]: 'not here' } } } }],
    ['the path opted out', { _instar_noMigrate: [`${FEATURE}.enabled`] }],
    ['the block opted out', { _instar_noMigrate: [FEATURE] }],
  ])('%s keeps the shipped block off', (_name, rest) => {
    expect(codexAfter(shipped(), rest)).toEqual(shipped());
  });

  it('a hold or an opt-out for something else does not count', () => {
    const rest = { maturation: { ladder: { holds: { 'monitoring.other': 'no' } } }, _instar_noMigrate: ['autonomousSessions.codexTask'] };
    expect(codexAfter(shipped(), rest).enabled).toBe(true);
  });

  it('corrections: a written off stays, a missing setting becomes on', () => {
    expect(update({ monitoring: { correctionLearning: { enabled: false } } }).monitoring.correctionLearning.enabled).toBe(false);
    expect(update({ monitoring: {} }).monitoring.correctionLearning.enabled).toBe(true);
  });

  it.each([
    ['follows a setting that was missing', {}, {}, true],
    ['stays off with a written off', { correctionLearning: { enabled: false } }, {}, false],
    ['stays off where the owner switched the job off', {}, { disabledAtBodyHash: 'sha256:made-up' }, false],
  ])('the weekly job of an installed agent %s', (_name, monitoring, mark, on) => {
    const job = path.join(dir, 'jobs', 'schedule', 'correction-analyzer.json');
    fs.mkdirSync(path.dirname(job), { recursive: true });
    fs.writeFileSync(job, JSON.stringify({ slug: 'correction-analyzer', enabled: false, ...mark }));
    update({ monitoring });
    expect(JSON.parse(fs.readFileSync(job, 'utf-8')).enabled).toBe(on);
  });

  it('a new agent gets the weekly job on, and its gate asks the route that answers 503 while learning is off', () => {
    const fullJob = fs.readFileSync(path.join(process.cwd(), 'src/scaffold/templates/jobs/instar/correction-analyzer.md'), 'utf-8');
    expect(fullJob.match(/a local finding that the agent follows up itself/g)).toHaveLength(2);
    expect(fullJob).toContain('policy-relaxation → Attention for one-tap approval');
    const job = fullJob.split('\n---\n')[0];
    expect(job).toMatch(/^enabled: true$/m);
    expect(job).toMatch(/^gate: .*curl -sf .*preferences.session-context >.dev.null 2>&1"$/m);
  });

  it('the ladder offers corrections no further step to an agent that keeps them off', () => {
    const parsed = parseLadderRegistry(readShippedRegistry());
    if (!parsed.ok) throw new Error(parsed.reason);
    const entry = parsed.registry.entries.find((e) => e.id === 'monitoring.correctionLearning')!;
    const { rung } = deriveLadderRung(entry, { monitoring: { correctionLearning: { enabled: false } } }, getInitDefaults('standalone'));
    expect([rung, nextRung(entry, rung)]).toEqual(['fleet', null]);
  });

  it('an agent that keeps corrections off is off by design; another guard that is off still shows as a fault', () => {
    const offClass = (key: string, mark = true) => {
      const entry = GUARD_MANIFEST.find((g) => g.key === key)!;
      return deriveGuardRow({
        key, manifest: mark ? entry : { ...entry, offIsAChoice: undefined }, configEnabled: false, defaultEnabled: true, configDryRun: undefined,
        bootValue: false, bootSnapshotAvailable: true, runtime: { kind: 'unregistered' }, now: 0,
      }).offClass;
    };
    expect(offClass('monitoring.correctionLearning.enabled')).toBe('dark-default');
    expect(offClass('monitoring.correctionLearning.enabled', false)).toBe('diverged-from-default');
  });
});
