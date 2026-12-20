/**
 * Migration Parity + Agent Awareness for queue pace (docs/specs/queue-pace.md): existing agents
 * learn GET /queue-pace on update, once; a fresh template carries the same section.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator, QUEUE_PACE_CLAUDEMD_SECTION, QUEUE_PACE_DEV_GATED_LINE_FRAGMENT, QUEUE_PACE_FLEET_LINE_FRAGMENT } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const MARKER = 'Queue Pace — is every work pile shrinking';

function run(projectDir: string): MigrationResult {
  const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

describe('PostUpdateMigrator — Queue Pace CLAUDE.md section', () => {
  let projectDir: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'instar-qp-mig-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-queuePaceSection.test.ts:cleanup' });
  });

  it('adds the section once and is idempotent', () => {
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n');
    expect(run(projectDir).upgraded).toContain('CLAUDE.md: added Queue Pace section');
    run(projectDir);
    const content = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8');
    expect(content.split(MARKER).length - 1).toBe(1);
    expect(content).toContain('http://localhost:4042/queue-pace?scope=pool');
    expect(content).toContain('queuePace.tuner.enabled');
  });

  it('refreshes the dev-gated "dark on the fleet" line in an installed section, once (fleet rung)', () => {
    const installed = QUEUE_PACE_CLAUDEMD_SECTION(4042).replace(QUEUE_PACE_FLEET_LINE_FRAGMENT, QUEUE_PACE_DEV_GATED_LINE_FRAGMENT);
    expect(installed).toContain(QUEUE_PACE_DEV_GATED_LINE_FRAGMENT);
    expect(QUEUE_PACE_CLAUDEMD_SECTION(4042)).toContain(QUEUE_PACE_FLEET_LINE_FRAGMENT);
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n' + installed);
    expect(run(projectDir).upgraded).toContain('CLAUDE.md: Queue Pace section now says it is on for every agent');
    const content = fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8');
    // Only queue pace's old line: other sections the migrator adds may truthfully say "dark on the fleet".
    expect(content).not.toContain(QUEUE_PACE_DEV_GATED_LINE_FRAGMENT);
    expect(content).toContain(QUEUE_PACE_FLEET_LINE_FRAGMENT);
    expect(content.split(MARKER).length - 1).toBe(1);
    expect(run(projectDir).upgraded.filter((u) => u.includes('Queue Pace'))).toEqual([]);
  });

  it('leaves an operator-edited section alone (no old line, no change)', () => {
    const edited = QUEUE_PACE_CLAUDEMD_SECTION(4042).replace(QUEUE_PACE_FLEET_LINE_FRAGMENT, '503 = my own note.');
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# CLAUDE.md\n' + edited);
    expect(run(projectDir).upgraded.filter((u) => u.includes('Queue Pace'))).toEqual([]);
    expect(fs.readFileSync(path.join(projectDir, 'CLAUDE.md'), 'utf-8')).toContain('503 = my own note.');
  });

  it('the template carries the same section, so a fresh agent is never double-patched', () => {
    expect(QUEUE_PACE_CLAUDEMD_SECTION(4040)).toContain(MARKER);
    expect(generateClaudeMd('fixture', 'Fixture', 4042, true)).toContain(MARKER);
  });
});
