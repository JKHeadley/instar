/**
 * Disk Steward migration parity (spec docs/specs/disk-steward.md §6): existing
 * agents get the CLAUDE.md section once; an agent without a value gets the cleanup
 * on; where it already ran it keeps every kind; set values are left alone; the
 * defaults block arrives through applyDefaults; everything is idempotent.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { withNewAgentFeatures } from '../../src/config/ConfigDefaults.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const run = (m: PostUpdateMigrator, method: 'migrateClaudeMd' | 'migrateConfig'): MigrationResult => {
  const r: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as Record<string, (r: MigrationResult) => void>)[method](r);
  return r;
};

describe('PostUpdateMigrator — Disk Steward', () => {
  let dir: string;
  const migrator = () => new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const cfgPath = () => path.join(dir, '.instar', 'config.json');
  const readCfg = () => JSON.parse(fs.readFileSync(cfgPath(), 'utf8'));
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-disk-steward-mig-')); fs.mkdirSync(path.join(dir, '.instar'), { recursive: true }); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-diskSteward.test.ts' }); });

  it('replaces the old disk warning schedule once without changing local notes', () => {
    const file = path.join(dir, 'CLAUDE.md');
    const old = 'Every machine watches its own free space (every 15 minutes, inside the agent server, standbys included) and posts in the "Disk space (all machines)" topic when it gets low: under 15% or 100 GiB free (capped at 30% of small disks), more often under 10% or 60 GiB or when it is on track to fill within 3 days, and always when it reaches the 5% line where uploads are refused.';
    fs.writeFileSync(file, ['# CLAUDE.md', '## Disk Steward', old, 'Read /disk-steward. Local note.', ''].join('\n'));
    run(migrator(), 'migrateClaudeMd');
    run(migrator(), 'migrateClaudeMd');
    const text = fs.readFileSync(file, 'utf8');
    expect(text).not.toContain(old);
    expect(text.split('another upload refusal only after a full day')).toHaveLength(2);
    expect(text).toContain('Local note.');
  });

  it('adds the CLAUDE.md section once', () => {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# CLAUDE.md\n');
    expect(run(migrator(), 'migrateClaudeMd').errors).toEqual([]);
    const once = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    expect(once).toContain('## Disk Steward');
    expect(once).toContain('http://localhost:4042/disk-steward');
    expect(once).toContain('on the target machine for the result');
    run(migrator(), 'migrateClaudeMd');
    expect(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8').split('## Disk Steward').length).toBe(2);
  });

  it('corrects what an existing file says about the cleanup, once, and leaves other text alone', () => {
    const file = path.join(dir, 'CLAUDE.md');
    const was = "Before warning it clears two tool caches if its cleanup is on (npm cache over 5 GiB, Xcode build files older than a day) and stays quiet if that fixed it. Cleanup is off by default and on for development agents; it never touches worktrees, agent state or the operator's files.";
    fs.writeFileSync(file, ['# CLAUDE.md', '## Disk Steward', was, 'Read /disk-steward. My own note.', ''].join('\n'));
    run(migrator(), 'migrateClaudeMd');
    const once = fs.readFileSync(file, 'utf8');
    expect(once).not.toContain('off by default and on for development agents');
    expect(once).toContain('Cleanup is on by default');
    expect(once).toContain('My own note.');
    run(migrator(), 'migrateClaudeMd');
    expect(fs.readFileSync(file, 'utf8').split('Cleanup is on by default').length).toBe(2);
  });

  it('updates only the stock remote cleanup instruction and locates the result on the target', () => {
    const file = path.join(dir, 'CLAUDE.md');
    const old = `- Someone replies "clear disk on <machine>" in the Disk space topic → find that machine's id in \`/disk-steward?scope=pool\`, then \`curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:4042/disk-steward/prune -d '{"machineId":"<id>","requestedBy":{"topicId":<topic>}}'\` (202 with a run id; \`GET /disk-steward/prune/<runId>\` for the result). It clears only the two caches, on that machine, and posts what it freed.`;
    const custom = old + ' Local note.';
    fs.writeFileSync(file, ['# CLAUDE.md', '## Disk Steward', old, custom, ''].join('\n'));
    run(migrator(), 'migrateClaudeMd');
    const once = fs.readFileSync(file, 'utf8');
    expect(once.split('\n')).not.toContain(old);
    expect(once.split('\n')).toContain(custom);
    expect(once).toContain('on the target machine for the result');
    run(migrator(), 'migrateClaudeMd');
    expect(fs.readFileSync(file, 'utf8').split('on the target machine for the result').length).toBe(2);
    // The line of the version in between is brought to the same text: what a requested cleanup really clears.
    const between = old.replace(' for the result)', ' on the target machine for the result)');
    expect(between).toContain('It clears only the two caches');
    fs.writeFileSync(file, ['# CLAUDE.md', '## Disk Steward', between, custom, ''].join('\n'));
    run(migrator(), 'migrateClaudeMd');
    expect(fs.readFileSync(file, 'utf8')).toBe(once);
    expect(once).toContain('Old transcripts go only on this machine and only with `oldTranscripts` on.');
  });

  it('a development agent gets cleanup on (explicit), plus the defaults; idempotent', () => {
    fs.writeFileSync(cfgPath(), JSON.stringify({ developmentAgent: true, monitoring: {} }));
    run(migrator(), 'migrateConfig');
    const c = readCfg();
    expect(c.monitoring.diskSteward.enabled).toBe(true);
    expect(c.monitoring.diskSteward.prune).toMatchObject({ enabled: true, xcodeBuildFiles: true, oldTranscripts: true });
    expect(c.monitoring.diskSteward.prune.npmCacheMaxGiB).toBe(5);
    run(migrator(), 'migrateConfig');
    expect(readCfg().monitoring.diskSteward.prune.enabled).toBe(true);
  });

  it('a new agent has the cleanup on in its first settings, and never gets the two other kinds by an update', () => {
    const first = withNewAgentFeatures<Record<string, any>>({ projectName: 'demo' });
    expect(first.monitoring.diskSteward?.prune).toMatchObject({ enabled: true, xcodeBuildFiles: false, oldTranscripts: false });
    expect(withNewAgentFeatures<Record<string, any>>({ monitoring: { diskSteward: { prune: { enabled: false } } } }).monitoring.diskSteward.prune.enabled).toBe(false);
    fs.writeFileSync(cfgPath(), JSON.stringify(first));
    // Somebody switches the cleanup off, and later on again.
    for (const enabled of [false, true]) {
      const cfg = readCfg();
      cfg.monitoring.diskSteward.prune.enabled = enabled;
      fs.writeFileSync(cfgPath(), JSON.stringify(cfg));
      run(migrator(), 'migrateConfig');
      expect(readCfg().monitoring.diskSteward.prune).toMatchObject({ enabled, xcodeBuildFiles: false, oldTranscripts: false });
    }
  });

  it('an agent whose cleanup already runs keeps every kind; its own choice for one kind stays', () => {
    const update = (prune: unknown) => {
      fs.writeFileSync(cfgPath(), JSON.stringify({ monitoring: { diskSteward: { prune } } }));
      run(migrator(), 'migrateConfig');
      const once = readCfg();
      run(migrator(), 'migrateConfig');
      expect(readCfg().monitoring.diskSteward.prune).toEqual(once.monitoring.diskSteward.prune);
      return once.monitoring.diskSteward.prune;
    };
    expect(update({ enabled: true })).toMatchObject({ enabled: true, xcodeBuildFiles: true, oldTranscripts: true });
    expect(update({ enabled: true, oldTranscripts: false })).toMatchObject({ enabled: true, xcodeBuildFiles: true, oldTranscripts: false });
    // A written "false" stays, also where nobody can tell a choice from the old default.
    expect(update({ enabled: false })).toMatchObject({ enabled: false, xcodeBuildFiles: false, oldTranscripts: false });
  });

  it('an agent without a value gets the cleanup on, without Xcode build files and transcripts; an operator choice is never changed', () => {
    fs.writeFileSync(cfgPath(), JSON.stringify({ monitoring: {} }));
    run(migrator(), 'migrateConfig');
    expect(readCfg().monitoring.diskSteward).toMatchObject({ enabled: true, prune: { enabled: true, xcodeBuildFiles: false, oldTranscripts: false } });
    run(migrator(), 'migrateConfig');
    expect(readCfg().monitoring.diskSteward.prune).toMatchObject({ enabled: true, xcodeBuildFiles: false, oldTranscripts: false });
    fs.writeFileSync(cfgPath(), JSON.stringify({ developmentAgent: true, monitoring: { diskSteward: { enabled: false, prune: { enabled: false } } } }));
    run(migrator(), 'migrateConfig');
    expect(readCfg().monitoring.diskSteward).toMatchObject({ enabled: false, prune: { enabled: false } });
  });
});
