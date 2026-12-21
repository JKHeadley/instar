/**
 * Green pull request auto-merge fleet rung (maturation brief 2026-12-16).
 * The default is on for every agent; arming stays per agent (expectedGhLogin),
 * an agent with no saved value gets the new default on update, and a saved value
 * (a `false` above all) is never changed.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { getInitDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { DARK_GATE_EXCLUSIONS, DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';
import { GUARD_MANIFEST } from '../../src/monitoring/guardManifest.js';
import { GREEN_PR_OPERATOR_TOKEN_AGENT, buildGreenPrDeps, buildGuardLatchStore, greenPrBootDecision, greenPrInertLine, greenPrStartOutcome } from '../../src/monitoring/greenPrAutomergeWiring.js';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import * as PostUpdateMigratorModule from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PATH = 'monitoring.greenPrAutoMerge.enabled';

describe('green PR auto-merge: fleet default', () => {
  it('ships on by default with no expectedGhLogin (so a new agent is on but unarmed)', () => {
    for (const d0 of [getInitDefaults('standalone'), getInitDefaults('managed-project'), getMigrationDefaults('standalone'), getMigrationDefaults('managed-project')]) {
      const d = d0 as { monitoring: { greenPrAutoMerge: { enabled: unknown; expectedGhLogin: unknown; dryRun: unknown } } };
      expect(d.monitoring.greenPrAutoMerge.enabled).toBe(true);
      expect(d.monitoring.greenPrAutoMerge.expectedGhLogin).toBe('');
      expect(d.monitoring.greenPrAutoMerge.dryRun).toBe(false);
    }
  });

  it('is off the development-only and dark lists', () => {
    expect(DARK_GATE_EXCLUSIONS.some((e) => e.configPath === PATH)).toBe(false);
    expect(DEV_GATED_FEATURES.some((f) => f.configPath === PATH)).toBe(false);
  });

  it('guard manifest: default on, runtime not expected (it registers only where it starts)', () => {
    const entry = GUARD_MANIFEST.find((e) => e.key === PATH)!;
    expect(entry).toBeDefined();
    expect(entry.defaultEnabled).toBe(true);
    expect(entry.expectRuntime).toBe(false);
  });
});

describe('greenPrBootDecision (the spec precondition, enforced)', () => {
  const dev = { analyzableRepo: true, developmentAgent: true, agentNamespace: GREEN_PR_OPERATOR_TOKEN_AGENT };
  it('builds only on the single pinned development agent with an instar checkout', () => {
    expect(GREEN_PR_OPERATOR_TOKEN_AGENT).toBe('echo');
    expect(greenPrBootDecision(dev)).toBe('build');
  });
  it('a second development agent is never built before a scoped GitHub App (parent: "before any second agent is armed")', () => {
    expect(greenPrBootDecision({ ...dev, agentNamespace: 'scout' })).toBe('not-authorized-agent');
    expect(greenPrBootDecision({ ...dev, agentNamespace: 'agent' })).toBe('not-authorized-agent');
    expect(greenPrBootDecision({ ...dev, agentNamespace: 'Echo' })).toBe('not-authorized-agent');
  });
  it('a non-development agent never builds the watcher, even with a checkout and the pinned name', () => {
    expect(greenPrBootDecision({ ...dev, developmentAgent: false })).toBe('not-development-agent');
    expect(greenPrBootDecision({ ...dev, developmentAgent: undefined })).toBe('not-development-agent');
    expect(greenPrBootDecision({ ...dev, developmentAgent: 'true' })).toBe('not-development-agent');
  });
  it('no checkout is no-repo whatever the agent', () => {
    expect(greenPrBootDecision({ ...dev, analyzableRepo: false })).toBe('no-repo');
    expect(greenPrBootDecision({ ...dev, analyzableRepo: false, developmentAgent: false })).toBe('no-repo');
  });
});

describe('greenPrStartOutcome / greenPrInertLine (boot outcome, moved out of server.ts)', () => {
  const ok = { invariantOk: true, configurationOk: true, configurationIssues: [] as string[] };
  it('starts only when the invariant and the configuration both hold', () => {
    expect(greenPrStartOutcome(ok)).toMatchObject({ start: true, level: 'green' });
  });
  it('an unarmed agent (only an empty expectedGhLogin) is inert, not an error', () => {
    const r = greenPrStartOutcome({ invariantOk: true, configurationOk: false, configurationIssues: ['expectedGhLogin is empty'] });
    expect(r).toMatchObject({ start: false, level: 'dim' });
    expect(r.message).toContain('not armed');
  });
  it('any other configuration issue, or a second one beside the login, is red and does not start', () => {
    expect(greenPrStartOutcome({ invariantOk: true, configurationOk: false, configurationIssues: ['agentNamespace is empty'] })).toMatchObject({ start: false, level: 'red' });
    const both = greenPrStartOutcome({ invariantOk: true, configurationOk: false, configurationIssues: ['agentNamespace is empty', 'expectedGhLogin is empty'] });
    expect(both).toMatchObject({ start: false, level: 'red' });
    expect(both.message).toContain('agentNamespace is empty, expectedGhLogin is empty');
  });
  it('a broken timeout invariant never starts, even with a valid configuration', () => {
    const r = greenPrStartOutcome({ ...ok, invariantOk: false, invariantReason: 'mergeTimeoutMs >= tickIntervalMs' });
    expect(r).toMatchObject({ start: false, level: 'red' });
    expect(r.message).toContain('mergeTimeoutMs >= tickIntervalMs');
  });
  it('names why a watcher was not built', () => {
    expect(greenPrInertLine('not-development-agent')).toContain('only on the single development agent');
    expect(greenPrInertLine('not-authorized-agent')).toContain('only on the single development agent');
    expect(greenPrInertLine('no-repo')).toContain('no analyzable instar repo');
  });
});

describe('the production halt seam (real latch store, real disk)', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/green-pr-automerge-fleet-default.test.ts:cleanup' }); });
  const seam = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-gpr-halt-'));
    dirs.push(dir);
    const stateDir = path.join(dir, '.instar');
    const opts = {
      repoPath: dir, safeMergePath: path.join(dir, 'safe-merge.mjs'), stateDir, machineId: 'm-test', repo: 'JKHeadley/instar',
      agentNamespace: 'echo', mergeTimeoutMs: 1_500_000, mergeKillGraceMs: 60_000, holdsLease: () => true, leaseEpoch: () => 1,
      postAttentionAggregate: async () => {}, auditPath: path.join(dir, 'audit.jsonl'),
      ghExec: async () => ({ stdout: '', stderr: '', code: 1 }),
    } as Parameters<typeof buildGreenPrDeps>[0];
    const latches = buildGuardLatchStore(opts);
    return { opts, latches, deps: buildGreenPrDeps(opts, latches), file: path.join(stateDir, 'state', 'green-pr-automerge-latches.json') };
  };

  it('a saved stop returns its id and survives a restart', () => {
    const { opts, deps } = seam();
    const id = deps.haltMerging!('merged-at-unexpected-head: PR #1');
    expect(buildGuardLatchStore(opts).activeLatchIds('rollback')).toEqual([id]);
  });

  it('a stop that cannot be saved THROWS (so the watcher fails closed) and still gates this process', () => {
    const { latches, deps, file } = seam();
    fs.mkdirSync(file, { recursive: true }); // a directory where the file belongs: the write fails
    expect(() => deps.haltMerging!('merged-at-unexpected-head: PR #1')).toThrow(/not saved to disk/);
    expect(latches.isMergeAllowed().allowed).toBe(false);
  });
});

describe('update path (migration parity): a saved value is never changed', () => {
  type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/green-pr-automerge-fleet-default.test.ts:cleanup' }); });
  const project = (config: Record<string, unknown>): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-gpr-fleet-mig-'));
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify(config, null, 2));
    return dir;
  };
  const migrate = (dir: string): MigrationResult => {
    const m = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as Record<string, (r: MigrationResult) => void>).migrateConfig(result);
    return result;
  };
  const read = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, '.instar', 'config.json'), 'utf8')) as { monitoring: { greenPrAutoMerge: Record<string, unknown> } };
  const write = (dir: string, c: unknown) => fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify(c, null, 2));

  it('an agent with no saved value gets the new default (on, no login)', () => {
    const dir = project({ projectName: 'a' });
    expect(migrate(dir).errors).toEqual([]);
    expect(read(dir).monitoring.greenPrAutoMerge.enabled).toBe(true);
    expect(read(dir).monitoring.greenPrAutoMerge.expectedGhLogin).toBe('');
  });

  it('a saved false with no login is kept, stays kept after a login is added later, and through repeat migrations', () => {
    const dir = project({ projectName: 'a', monitoring: { greenPrAutoMerge: { enabled: false, expectedGhLogin: '' } } });
    migrate(dir);
    expect(read(dir).monitoring.greenPrAutoMerge.enabled).toBe(false);
    const c = read(dir);
    c.monitoring.greenPrAutoMerge.expectedGhLogin = 'some-bot';
    write(dir, c);
    migrate(dir);
    migrate(dir);
    expect(read(dir).monitoring.greenPrAutoMerge.enabled).toBe(false);
    expect(read(dir).monitoring.greenPrAutoMerge.expectedGhLogin).toBe('some-bot');
  });

  it('a saved false with the login absent, and a false beside a login, are kept', () => {
    const a = project({ projectName: 'a', monitoring: { greenPrAutoMerge: { enabled: false } } });
    const b = project({ projectName: 'b', monitoring: { greenPrAutoMerge: { enabled: false, expectedGhLogin: 'some-bot' } } });
    migrate(a); migrate(b);
    expect(read(a).monitoring.greenPrAutoMerge.enabled).toBe(false);
    expect(read(b).monitoring.greenPrAutoMerge.enabled).toBe(false);
  });

  it('a saved true is kept with its login', () => {
    const dir = project({ projectName: 'a', monitoring: { greenPrAutoMerge: { enabled: true, expectedGhLogin: 'echo-bot' } } });
    migrate(dir);
    expect(read(dir).monitoring.greenPrAutoMerge).toMatchObject({ enabled: true, expectedGhLogin: 'echo-bot' });
  });

  it('no one-time flip remains in the migrator', () => {
    expect('migrateConfigGreenPrFleetDefault' in PostUpdateMigratorModule).toBe(false);
  });
});
