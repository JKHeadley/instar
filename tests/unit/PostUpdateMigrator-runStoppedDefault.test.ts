/**
 * The update takes back the block it once wrote for monitoring.autonomousHeartbeat, once, and leaves every
 * block that an owner changed: left in place, our own dryRun would silence the message that a run has stopped.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const WRITTEN = { dryRun: true, silenceThresholdMinutes: 25, tickIntervalMs: 60_000, maxHeartbeatsPerRun: 6, recentOutputChangeWindowMs: 300_000 };

describe('the written default of the run-stopped message', () => {
  let dir: string, file: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-stopped-default-')); file = path.join(dir, '.instar', 'config.json'); fs.mkdirSync(path.dirname(file)); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-runStoppedDefault.test.ts' }); });

  const update = () => {
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.dirname(file), port: 0, hasTelegram: false, projectName: 'demo' });
    (migrator as unknown as { migrateAutonomousHeartbeatDefaults(r: typeof result): void }).migrateAutonomousHeartbeatDefaults(result);
    expect(result.errors).toEqual([]);
    return result.upgraded.join('\n');
  };
  const block = () => JSON.parse(fs.readFileSync(file, 'utf8')).monitoring.autonomousHeartbeat;
  const agent = (autonomousHeartbeat: object | undefined, before = ['autonomous-heartbeat-defaults-2026-06-17T00:00:00.000Z']) =>
    fs.writeFileSync(file, JSON.stringify({ monitoring: { autonomousHeartbeat }, _instar_migrations: before }));

  it('is removed once; the same block set again by the owner stays', () => {
    agent(WRITTEN);
    update();
    expect(block()).toBeUndefined();
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...config, monitoring: { ...config.monitoring, autonomousHeartbeat: WRITTEN } }));
    update();
    expect(block()).toEqual(WRITTEN);
  });

  it('is removed also when the same update has already added the new default to it', () => {
    agent({ ...WRITTEN, enabled: true });
    update();
    expect(block()).toBeUndefined();
  });

  it.each([{ ...WRITTEN, enabled: false }, { ...WRITTEN, silenceThresholdMinutes: 60 }, { dryRun: true }])('leaves an owner\'s block alone: %j', (own) => {
    agent(own);
    expect(update()).toContain('off here because monitoring.autonomousHeartbeat.dryRun is true');
    expect(block()).toEqual(own);
    expect(update()).not.toContain('off here');
  });

  it('is no longer written into an agent that never had it', () => {
    agent(undefined, []);
    update();
    expect(block()).toBeUndefined();
  });
});
