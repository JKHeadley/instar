import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createMockSessionManager, createTempProject, type TempProject } from '../helpers/setup.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { prepareSync } from '../helpers/scheduledSync.js';
import * as syncGate from '../../src/core/gitSyncGate.js';
import { getDefaultJobs } from '../../src/commands/init.js';
import type { JobDefinition } from '../../src/core/types.js';

let project: TempProject;
let scheduler: JobScheduler;
afterEach(() => {
  scheduler?.stop();
  vi.unstubAllEnvs();
  project?.cleanup();
});

function start(model = 'haiku', gate?: string) {
  project = createTempProject();
  const jobsFile = path.join(project.stateDir, 'jobs.json');
  const stock = (getDefaultJobs(4042) as JobDefinition[]).find(j => j.slug === 'git-sync')!;
  expect(stock.enabled).toBe(false);
  const job = { ...stock, enabled: true, model, gate: gate ?? stock.gate, schedule: '0 0 1 1 *' };
  const script = prepareSync(project.dir, 'clean');
  fs.writeFileSync(jobsFile, JSON.stringify([job]));
  const sessions = createMockSessionManager();
  scheduler = new JobScheduler({
    jobsFile, enabled: true, maxParallelJobs: 2, gateRetries: 2, gateRetryDelayMs: 1,
    quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 },
  }, sessions as never, project.state, project.stateDir);
  scheduler.start();
  return { sessions, script, jobsFile, job };
}

describe('scheduled sync selection', () => {
  it.each([
    ['clean', 'haiku', 'haiku'],
    ['state', 'haiku', 'sonnet'],
    ['code', 'haiku', 'opus'],
    ['state', 'opus', 'opus'],
    ['code', 'sonnet', 'sonnet'],
  ])('uses %s for the scheduled job with configured model %s', async (hint, model, expected) => {
    const { sessions } = start(model);
    vi.stubEnv('SCENARIO', hint);
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
    expect(sessions._lastSpawnArgs?.model).toBe(expected);
    expect(sessions._lastSpawnArgs?.prompt).toContain('SEVERITY=' + hint);
  });

  it.each(['state extra', 'code\nstate', 'code\n\n', 'unknown', ''])('ignores non-protocol output %j', output => {
    expect(syncGate.syncHintFrom(output)).toBeUndefined();
  });

  it('preserves a no-work decision', async () => {
    const { sessions } = start();
    vi.stubEnv('SCENARIO', 'skip');
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('skipped');
    expect(sessions._spawnCount).toBe(0);
  });

  it('keeps output from a customized script out of the prompt', async () => {
    const { sessions, script } = start();
    fs.writeFileSync(script, 'echo code');
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
    expect(sessions._lastSpawnArgs?.model).toBe('haiku');
    expect(sessions._lastSpawnArgs?.prompt).not.toContain('SEVERITY=');
  });

  it('respects a custom admission command without selecting a model from it', async () => {
    const { sessions } = start('haiku', 'echo code');
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
    expect(sessions._lastSpawnArgs?.model).toBe('haiku');
    expect(sessions._lastSpawnArgs?.prompt).not.toContain('SEVERITY=');
  });

  it('runs the checked managed contents across a replacement before launch', async () => {
    const { sessions, script } = start();
    const inspect = syncGate.syncGateInvocation;
    const spy = vi.spyOn(syncGate, 'syncGateInvocation').mockImplementationOnce(dir => {
      const checked = inspect(dir);
      fs.writeFileSync(script, 'echo code');
      return checked;
    });
    try {
      expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(sessions._lastSpawnArgs?.prompt).toContain('SEVERITY=clean');
      expect(sessions._lastSpawnArgs?.model).toBe('haiku');
    } finally {
      spy.mockRestore();
    }
  });

  it('takes only the result of the successful attempt', async () => {
    const { sessions, script } = start();
    fs.renameSync(script, script + '.saved');
    fs.writeFileSync(script, 'mv "$0.saved" "$0"\necho code\nexit 2');
    vi.stubEnv('SCENARIO', 'state');
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
    expect(sessions._lastSpawnArgs?.model).toBe('sonnet');
    expect(sessions._lastSpawnArgs?.prompt).toContain('SEVERITY=state');
  });

  it('drops a cancelled start and does not carry its result into the next invocation', async () => {
    const { sessions, script, jobsFile, job } = start();
    fs.writeFileSync(script, 'echo "[]" > "$INSTAR_STATE_DIR/jobs.json"\necho code');
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('skipped');
    expect(sessions._spawnCount).toBe(0);
    fs.writeFileSync(jobsFile, JSON.stringify([job]));
    fs.writeFileSync(script, 'exit 0');
    scheduler.refreshJobs();
    expect(await scheduler.triggerJob('git-sync', 'test')).toBe('triggered');
    expect(sessions._lastSpawnArgs?.model).toBe('haiku');
    expect(sessions._lastSpawnArgs?.prompt).not.toContain('SEVERITY=');
  });
});

describe('sync helper configuration during updates', () => {
  it.each(['missing', 'unreadable', 'malformed'])('reports %s configuration without creating a helper', issue => {
    project = createTempProject();
    const config = path.join(project.stateDir, 'config.json');
    expect(fs.existsSync(config)).toBe(false);
    if (issue === 'unreadable') fs.mkdirSync(config);
    if (issue === 'malformed') fs.writeFileSync(config, '{');
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    const migrator = new PostUpdateMigrator({
      projectDir: project.dir, stateDir: project.stateDir, port: 49999, hasTelegram: false, projectName: 'fixture',
    });
    migrator['migrateGitSyncGate'](result);
    if (issue === 'missing') {
      expect(result.skipped).toEqual(['git-sync gate: config.json missing, restore configuration before retrying']);
      expect(result.errors).toEqual([]);
    } else {
      expect(result.skipped).toEqual([]);
      expect(result.errors).toEqual([expect.stringMatching(/^git-sync gate:/)]);
    }
    expect(result.upgraded).toEqual([]);
    expect(fs.existsSync(path.join(project.dir, '.claude', 'scripts', 'git-sync-gate.sh'))).toBe(false);
  });
});
