/**
 * Migration Parity (round 8, docs/specs/pr-description-route.md §8): an upgraded installation with no canary source
 * gets `github.prDescriptionGuard.enforcement: 'after-readiness'`, so the guard observes each repository until its
 * readiness is proven. Idempotent; never rewrites an operator's value; skipped when a canary source is configured.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const run = (projectDir: string): MigrationResult => {
  const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as Record<string, (r: MigrationResult) => void>).migrateConfig(result);
  return result;
};
const LINE = /description guard observes until its readiness is proven/;

describe('PostUpdateMigrator: pull request description guard enforcement after readiness', () => {
  let projectDir: string; let configPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-prdesc-mig-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    configPath = path.join(projectDir, '.instar', 'config.json');
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-prDescriptionGuardEnforcement.test.ts:cleanup' }); });
  const cfg = () => JSON.parse(fs.readFileSync(configPath, 'utf8'));

  it('an upgraded install with no canary source gets after-readiness once; a second run changes nothing', () => {
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'x', port: 4042, github: { prDescriptionGuard: { enabled: true } } }, null, 2));
    const r1 = run(projectDir);
    expect(r1.errors).toEqual([]);
    expect(r1.upgraded.some((l) => LINE.test(l))).toBe(true);
    expect(cfg().github.prDescriptionGuard).toEqual({ enabled: true, enforcement: 'after-readiness' });
    const r2 = run(projectDir);
    expect(r2.upgraded.some((l) => LINE.test(l))).toBe(false);
    expect(cfg().github.prDescriptionGuard.enforcement).toBe('after-readiness');
  });
  it('an operator value is never rewritten', () => {
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'x', github: { prDescriptionGuard: { enforcement: 'immediate' } } }, null, 2));
    expect(run(projectDir).upgraded.some((l) => LINE.test(l))).toBe(false);
    expect(cfg().github.prDescriptionGuard.enforcement).toBe('immediate');
  });
  it('an install with a canary source is left to enforce on readiness as before', () => {
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'x', trustJourney: { prDescriptionCanarySource: { host: '127.0.0.1', port: 4999 } } }, null, 2));
    expect(run(projectDir).upgraded.some((l) => LINE.test(l))).toBe(false);
    expect(cfg().github?.prDescriptionGuard?.enforcement).toBeUndefined();
  });
});
