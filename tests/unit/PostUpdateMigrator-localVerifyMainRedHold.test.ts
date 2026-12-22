// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Local Verify main-red hold (CMT-1033) — Agent Awareness + Migration Parity.
 *  - generateClaudeMd carries the hold (new agents learn `mainRedHold`, the repair rule, the switch).
 *  - migrateClaudeMd appends ONE line to an existing CLAUDE.md that already has the Local Verify
 *    section, idempotently, and leaves a CLAUDE.md without that section alone (it gets the whole
 *    section from the earlier migration first).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator, LOCAL_VERIFY_MAIN_RED_HOLD_CLAUDEMD_LINE, LOCAL_VERIFY_MERGE_THROUGHPUT_CLAUDEMD_LINE } from '../../src/core/PostUpdateMigrator.js';
import { generateClaudeMd, LOCAL_MAIN_WINDOW_LINE, LOCAL_VERIFY_RENTAL_LINE, LOCAL_VERIFY_RESERVATION_LINE, LOCAL_VERIFY_RESERVATION_NEW_PHRASE, LOCAL_VERIFY_RESERVATION_OLD_PHRASE, LOCAL_VERIFY_TRAIN_LINE } from '../../src/scaffold/templates.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const UPGRADE_LINE = 'CLAUDE.md: added Local Verify main-red hold awareness (CMT-1033)';
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-localVerifyMainRedHold.test.ts' }); });

function runMigrateClaudeMd(m: PostUpdateMigrator): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

function project(initial: string): { projectDir: string; claudeMd: string } {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-lv-hold-mig-'));
  dirs.push(projectDir);
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  const claudeMd = path.join(projectDir, 'CLAUDE.md');
  fs.writeFileSync(claudeMd, initial);
  return { projectDir, claudeMd };
}

describe('Local Verify main-red hold + merge-throughput awareness', () => {
  it('generateClaudeMd names mainRedHold, repairPrs/heldPrs, the repair rule, the item key and the kill switch', () => {
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    for (const s of ['mainRedHold', 'repairPrs', 'heldPrs', 'name the failing file in its title or body', 'local-verify:main-red-hold', 'monitoring.localVerify.mainRedHold: false']) {
      expect(md).toContain(s);
    }
  });

  it('the migration line carries the same facts', () => {
    for (const s of ['mainRedHold', 'repairPrs', 'heldPrs', 'local-verify:main-red-hold', 'monitoring.localVerify.mainRedHold: false']) {
      expect(LOCAL_VERIFY_MAIN_RED_HOLD_CLAUDEMD_LINE).toContain(s);
    }
  });

  it('appends the line to a CLAUDE.md that already has the Local Verify section, once', () => {
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify` · Queue: `GET /local-verify`\n- Local Verify merge line: … `monitoring.localVerify.mergeLine: false` …\n- Local Verify merge-status loop: `GET /local-verify/status` …\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain(UPGRADE_LINE);
    const after1 = fs.readFileSync(claudeMd, 'utf-8');
    expect(after1).toContain(LOCAL_VERIFY_MAIN_RED_HOLD_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain(UPGRADE_LINE);
    expect(fs.readFileSync(claudeMd, 'utf-8').split('monitoring.localVerify.mainRedHold').length - 1).toBe(1);
  });

  it('a CLAUDE.md without the Local Verify section gets the whole section (which carries the hold) and no stray line', () => {
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\nSome prior content.\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    runMigrateClaudeMd(m);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after).toContain('/local-verify');
    expect(after.split('monitoring.localVerify.mainRedHold').length - 1).toBe(1);
  });

  it('the merge-throughput label: the template and the migration line name the label, its place under main and the repair, the bound and the priority field', () => {
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    for (const text of [md, LOCAL_VERIFY_MERGE_THROUGHPUT_CLAUDEMD_LINE]) {
      for (const k of ['merge-throughput', '90 minutes', 'local-verify:starved', 'priority', 'gh pr edit <n> --add-label merge-throughput']) expect(text).toContain(k);
    }
  });

  it('appends the merge-throughput line once to a CLAUDE.md that has the Local Verify section', () => {
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify merge-throughput label awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_MERGE_THROUGHPUT_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify merge-throughput label awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8').split('Local Verify merge-throughput label').length - 1).toBe(1);
  });
});

describe('Local Verify peer-verifier awareness', () => {
  it('the template and the migration line name the settings and the read surfaces; appended once', async () => {
    const { LOCAL_VERIFY_PEERS_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    expect(md).toContain('monitoring.localVerify.queueCap');
    for (const text of [md, LOCAL_VERIFY_PEERS_CLAUDEMD_LINE]) {
      for (const k of ['monitoring.localVerify.peer.slots', 'monitoring.localVerify.peers', 'monitoring.localVerify.peer.enabled', 'peer-status', 'local-verify:peer-breaker', 'at most 3']) expect(text).toContain(k);
    }
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n- merge-throughput\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify peer-verifier awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_PEERS_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify peer-verifier awareness');
  });

  it('updates the old peer limit once and preserves custom text on the same line', () => {
    const { projectDir, claudeMd } = project(
      '# CLAUDE.md\n\n- **Peer verifiers (a second machine).** A second machine can run single PR verifies the serving-lease holder hands it. '
      + 'Set `monitoring.localVerify.peers` (at most 2). Keep the Laptop on AC power.\n',
    );
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    const notice = 'CLAUDE.md: documented the three-peer Local Verify limit';
    expect(runMigrateClaudeMd(m).upgraded).toContain(notice);
    const text = fs.readFileSync(claudeMd, 'utf-8');
    expect(text).toContain('Up to three remote machines can each run one PR verification at a time by default');
    expect(text).toContain('monitoring.localVerify.peer.slots');
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: documented isolated peer slots');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toBe(text);
    expect(text).toContain('`monitoring.localVerify.peers` (at most 3). Keep the Laptop on AC power.');
    expect(runMigrateClaudeMd(m).upgraded).not.toContain(notice);
  });
});

describe('Local Verify throughput overflow awareness', () => {
  it('updates the old fixed overflow limit without changing nearby operator notes', () => {
    const { projectDir, claudeMd } = project(
      '# CLAUDE.md\n\n- Local Verify throughput overflow: an eligible PR is admitted even when the queue is full (10), up to 5 extra entries. Keep the Laptop on AC power.\n',
    );
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    const notice = 'CLAUDE.md: clarified the default Local Verify admission limit';
    expect(runMigrateClaudeMd(m).upgraded).toContain(notice);
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(
      'when the queue reaches its configured cap (default 10), up to 5 extra entries. Keep the Laptop on AC power.',
    );
    expect(runMigrateClaudeMd(m).upgraded).not.toContain(notice);
  });

  it('the template and the migration line carry it; appended once to an existing section', async () => {
    const { LOCAL_VERIFY_THROUGHPUT_OVERFLOW_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    expect(generateClaudeMd('fixture', 'Fixture', 4042, true)).toContain('Local Verify throughput overflow');
    expect(LOCAL_VERIFY_THROUGHPUT_OVERFLOW_CLAUDEMD_LINE).toContain('queue-full');
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n- merge-throughput\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify merge-throughput overflow awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_THROUGHPUT_OVERFLOW_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify merge-throughput overflow awareness');
  });
});

describe('Local Verify fail-fast awareness', () => {
  it('the template and the migration line name the behaviour, the reason and the switch', async () => {
    const { LOCAL_VERIFY_FAIL_FAST_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    for (const text of [md, LOCAL_VERIFY_FAIL_FAST_CLAUDEMD_LINE]) {
      for (const k of ['lane-stopped-early', 'monitoring.localVerify.failFast: false', 'flaky on `main`']) expect(text).toContain(k);
    }
  });
  it('appends the fail-fast line once to a CLAUDE.md that has the Local Verify section', async () => {
    const { LOCAL_VERIFY_FAIL_FAST_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n- merge-throughput\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify fail-fast awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_FAIL_FAST_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify fail-fast awareness');
  });
});

describe('Local Verify waiting-list awareness (fb-7fde7f49-8ee)', () => {
  it('the template and the migration line name the list, the audit row and the read surface; appended once', async () => {
    const { LOCAL_VERIFY_WAITING_LIST_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    for (const text of [md, LOCAL_VERIFY_WAITING_LIST_CLAUDEMD_LINE]) {
      for (const k of ['Local Verify waiting list', 'queue-full-waiting', 'firstRefusedAt', '`waiting`']) expect(text).toContain(k);
    }
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n- merge-throughput\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify waiting-list awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_WAITING_LIST_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify waiting-list awareness');
  });
});

describe('Local Verify balanced-shards awareness', () => {
  it('the template and the migration line name the setting and the rollback', async () => {
    const { LOCAL_VERIFY_LANE_SHARDS_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    for (const text of [md, LOCAL_VERIFY_LANE_SHARDS_CLAUDEMD_LINE]) {
      for (const k of ['monitoring.localVerify.laneShards', 'file-durations.json', '"integration": 1, "e2e": 2', 'unitParts', 'defaulting to 1', 'parallel rest after the existing serial first part', 'any part failure fails the unit lane']) expect(text).toContain(k);
    }
  });
  it('appends the line once to a CLAUDE.md that has the Local Verify section', async () => {
    const { LOCAL_VERIFY_LANE_SHARDS_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n- `monitoring.localVerify.mainRedHold: false`\n- `GET /local-verify/status`\n- `monitoring.localVerify.mergeLine: false`\n- merge-throughput\n- `monitoring.localVerify.failFast`\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify balanced-shards awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_LANE_SHARDS_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify balanced-shards awareness');
  });
  it('refreshes the old shard limits in an existing generated agent guide once', () => {
    const oldGuide = generateClaudeMd('fixture', 'Fixture', 4042, true)
      .replace('; `unitParts` splits unit tests into 1..4 processes, defaulting to 1; with likely-failing-first, this count applies to the parallel rest after the existing serial first part; read at each start). Unit parts assign every unit file to exactly one process; any part failure fails the unit lane.', '; read at each start).')
      .replace('integration 1..5 and e2e 1..4', '1..4 each');
    const { projectDir, claudeMd } = project(oldGuide);
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    const receipt = 'CLAUDE.md: updated Local Verify integration shard limit';

    const upgraded = runMigrateClaudeMd(migrator).upgraded;
    expect(upgraded).toContain(receipt);
    expect(upgraded).toContain('CLAUDE.md: added Local Verify unit-parts setting awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain('integration 1..5 and e2e 1..4');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain('unitParts 1..4 splits unit tests into that many processes, defaulting to 1');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain('parallel rest after the existing serial first part');
    expect(runMigrateClaudeMd(migrator).upgraded).not.toContain(receipt);
    expect(runMigrateClaudeMd(migrator).upgraded).not.toContain('CLAUDE.md: added Local Verify unit-parts setting awareness');
  });
});

describe('Local Verify focused-preflight awareness', () => {
  it('ships the same default, replay and green-authority facts to new and existing agents', async () => {
    const { LOCAL_VERIFY_PREFLIGHT_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    for (const text of [generateClaudeMd('fixture', 'Fixture', 4042, true), LOCAL_VERIFY_PREFLIGHT_CLAUDEMD_LINE]) {
      for (const phrase of ['monitoring.localVerify.preflightMode', 'default off', 'full-suite replay', 'only the complete full-suite record', 'GET /local-verify']) expect(text).toContain(phrase);
    }
  });
  it('appends one line on update and leaves operator content intact', async () => {
    const { LOCAL_VERIFY_PREFLIGHT_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n\nMy operator note.\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain('CLAUDE.md: added Local Verify focused-preflight awareness');
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain(LOCAL_VERIFY_PREFLIGHT_CLAUDEMD_LINE);
    expect(fs.readFileSync(claudeMd, 'utf-8')).toContain('My operator note.');
    expect(runMigrateClaudeMd(m).upgraded).not.toContain('CLAUDE.md: added Local Verify focused-preflight awareness');
  });
});

describe('Local Verify failed-file diagnosis migration', () => {
  it('teaches new and existing agents that a diagnosis is advisory', async () => {
    const { LOCAL_VERIFY_FAILED_FILE_DIAGNOSIS_CLAUDEMD_LINE } = await import('../../src/core/PostUpdateMigrator.js');
    for (const text of [generateClaudeMd('fixture', 'Fixture', 4042, true), LOCAL_VERIFY_FAILED_FILE_DIAGNOSIS_CLAUDEMD_LINE]) {
      for (const phrase of ['monitoring.localVerify.failedFileDiagnosis', 'default off', '/local-verify/diagnosis',
        'no diagnosis changes the red record', 'full verify preempts']) expect(text.toLowerCase()).toContain(phrase.toLowerCase());
    }
    const { projectDir, claudeMd } = project('# CLAUDE.md\n\n### Local Verify\n- Ask: `POST /local-verify`\n');
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'),
      port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(migrator).upgraded).toContain('CLAUDE.md: added Local Verify failed-file diagnosis awareness');
    expect(fs.readFileSync(claudeMd, 'utf8')).toContain(LOCAL_VERIFY_FAILED_FILE_DIAGNOSIS_CLAUDEMD_LINE);
    expect(runMigrateClaudeMd(migrator).upgraded).not.toContain('CLAUDE.md: added Local Verify failed-file diagnosis awareness');
  });

  it('adds an off default only when a verifier is configured and preserves a chosen mode', () => {
    const { projectDir } = project('# CLAUDE.md\n');
    const configPath = path.join(projectDir, '.instar', 'config.json');
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'),
      port: 4042, hasTelegram: true, projectName: 'test-agent' });
    const migrate = () => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      (migrator as unknown as { migrateConfig(r: MigrationResult): void }).migrateConfig(result);
      return result;
    };
    fs.writeFileSync(configPath, JSON.stringify({ monitoring: { localVerify: { enabled: true } } }));
    expect(migrate().upgraded).toContain('config.json: added monitoring.localVerify.failedFileDiagnosis default (off)');
    expect(JSON.parse(fs.readFileSync(configPath, 'utf8')).monitoring.localVerify.failedFileDiagnosis).toBe('off');
    fs.writeFileSync(configPath, JSON.stringify({ monitoring: { localVerify: { enabled: true, failedFileDiagnosis: 'observe' } } }));
    migrate();
    expect(JSON.parse(fs.readFileSync(configPath, 'utf8')).monitoring.localVerify.failedFileDiagnosis).toBe('observe');
  });
});

describe('Local Verify reservation guidance', () => {
  const receipt = 'CLAUDE.md: reservation guidance names the peer breaker signal';

  it('an existing guide gets the breaker signal once, with everything around the phrase kept', () => {
    const oldLine = LOCAL_VERIFY_RESERVATION_LINE.replace(LOCAL_VERIFY_RESERVATION_NEW_PHRASE, LOCAL_VERIFY_RESERVATION_OLD_PHRASE);
    expect(oldLine).not.toBe(LOCAL_VERIFY_RESERVATION_LINE);
    const { projectDir, claudeMd } = project('# CLAUDE.md\n### Local Verify\n- Ask with `POST /local-verify`.\n' + oldLine + ' My own note.\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain(receipt);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after).toContain(LOCAL_VERIFY_RESERVATION_LINE + ' My own note.');
    expect(after).not.toContain(LOCAL_VERIFY_RESERVATION_OLD_PHRASE);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain(receipt);
  });

  it('a new guide names the signal and needs no migration', () => {
    expect(generateClaudeMd('fixture', 'Fixture', 4042, true)).toContain('`local-verify:peer-breaker` signal');
    expect(LOCAL_VERIFY_RESERVATION_LINE).not.toContain(LOCAL_VERIFY_RESERVATION_OLD_PHRASE);
  });
});

describe('Local Verify train guidance', () => {
  const receipt = 'CLAUDE.md: added Local Verify train guidance';
  const key = 'monitoring.localVerify.routineMainDispatch.train';

  it('shows the opt-in and distinguishes filtering from prediction in a new guide', () => {
    const md = generateClaudeMd('fixture', 'Fixture', 4042, true);
    expect(md.split(LOCAL_MAIN_WINDOW_LINE)).toHaveLength(2);
    expect(md.split(LOCAL_VERIFY_RESERVATION_LINE)).toHaveLength(2);
    expect(md).toContain(LOCAL_VERIFY_TRAIN_LINE);
    expect(md.split(key)).toHaveLength(2);
    for (const fact of [key, 'off by default', '{"enabled":true,"machineId":"peer-id","predict":true}',
      'independently of `routineMainDispatch.enabled`', 'filtering only', 'main checks and retries',
      'own passing run', 'until the first lands']) {
      expect(LOCAL_VERIFY_TRAIN_LINE).toContain(fact);
    }
  });

  it.each(['', '### Local Verify\n- Ask with `POST /local-verify`.\n'])('adds the same guidance once and preserves local notes (%s)', section => {
    const note = 'My note about ' + key + ' stays here.';
    const { projectDir, claudeMd } = project('# CLAUDE.md\n' + section + note + '\n');
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'test-agent' });
    expect(runMigrateClaudeMd(m).upgraded).toContain(receipt);
    expect(fs.readFileSync(claudeMd, 'utf-8').split(LOCAL_VERIFY_RESERVATION_LINE)).toHaveLength(2);
    expect(runMigrateClaudeMd(m).upgraded).not.toContain(receipt);
    const after = fs.readFileSync(claudeMd, 'utf-8');
    expect(after.split(LOCAL_MAIN_WINDOW_LINE)).toHaveLength(2);
    expect(after.split(LOCAL_VERIFY_RESERVATION_LINE)).toHaveLength(2);
    expect(after.split(LOCAL_VERIFY_TRAIN_LINE)).toHaveLength(2);
    expect(after).toContain(note);
  });
});

it('explains one-use bookings on fresh installs and upgrades without duplicating guidance', () => {
  expect(generateClaudeMd('fixture', 'Fixture', 4042, true).split(LOCAL_VERIFY_RENTAL_LINE)).toHaveLength(2);
  const { projectDir, claudeMd } = project('# Notes\nGET /local-verify\n');
  const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'),
    port: 4042, hasTelegram: true, projectName: 'test-agent' });
  runMigrateClaudeMd(m);
  runMigrateClaudeMd(m);
  expect(fs.readFileSync(claudeMd, 'utf8').split(LOCAL_VERIFY_RENTAL_LINE)).toHaveLength(2);
  expect(LOCAL_VERIFY_RENTAL_LINE).toContain('POST /local-verify/rental/v1');
});
