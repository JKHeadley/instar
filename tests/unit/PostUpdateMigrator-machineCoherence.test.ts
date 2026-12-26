/**
 * Verifies PostUpdateMigrator backfills the "Machine-Coherence Guard" CLAUDE.md
 * awareness section into existing agents on update (Agent Awareness + Migration
 * Parity Standards). New agents get it via generateClaudeMd; existing agents only
 * through migrateClaudeMd. This proves it at runtime and that it's idempotent —
 * the awareness surface for GET /pool/machine-coherence.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
function runClaudeMdMigration(migrator: PostUpdateMigrator): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}
const MARKER = 'Machine-Coherence Guard';

const oldNotice = 'When the pool DIVERGES on something that halves a cross-machine guarantee (e.g. the F4 conversation-move pair live on one machine, dark on the other), exactly ONE elected machine narrates ONE episode-scoped attention item — priority-mapped, calm-first (calm-alerting): a routine patch-version skew during a rolling update posts CALM and SILENT (visible in the hub/dashboard, no buzz — the self-heal is watched), while a real capability split, a STALLED update (past the stall ceiling), or a KEEPS-RECURRING pattern raises loud HIGH with the fix prompt (reply **fix it**) or hold-open (reply **leave it**).';

function expectReportOnly(md: string) {
  const section = md.split('### Machine-Coherence Guard')[1]?.split('\n### ')[0];
  expect(section).toContain('A reply by itself neither changes settings nor silences the notice; when the operator asks for a change in their own words, I treat it like any other request.');
  expect(section).not.toMatch(/reply \*\*(fix it|leave it)\*\*/);
}

it('teaches new agents that the machine notice only reports differences', () => {
  expectReportOnly(generateClaudeMd('test', 'Test', 4042, true));
});

describe('PostUpdateMigrator — Machine-Coherence Guard CLAUDE.md section', () => {
  let projectDir: string;
  let claudeMdPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-mc-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-machineCoherence.test.ts:cleanup' });
  });
  function newMigrator(): PostUpdateMigrator {
    return new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  }

  it('adds the section (with the /pool/machine-coherence route + configured port) when CLAUDE.md lacks it', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nMy existing CLAUDE.md.\n');
    const result = runClaudeMdMigration(newMigrator());
    const content = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(content).toContain(MARKER);
    expectReportOnly(content);
    expect(content).toContain('http://localhost:4042/pool/machine-coherence');
    expect(content).toContain('why did I get a machine-coherence alarm?');
    expect(result.upgraded.some((u) => u.includes('Machine-Coherence Guard'))).toBe(true);
  });

  it('is idempotent — a second run does not duplicate the section', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nMy existing CLAUDE.md.\n');
    runClaudeMdMigration(newMigrator());
    const after1 = fs.readFileSync(claudeMdPath, 'utf-8');
    const result2 = runClaudeMdMigration(newMigrator());
    const after2 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after2).toBe(after1);
    expect(after2.split(`### ${MARKER}`).length - 1).toBe(1);
    expect(result2.upgraded.some((u) => u.includes('Machine-Coherence Guard'))).toBe(false);
  });
});

describe('calm-alerting doc parity migrations', () => {
  let projectDir: string;
  let claudeMdPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-mc-calm-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-machineCoherence.test.ts:calm-cleanup' });
  });
  function newMigrator(): PostUpdateMigrator {
    return new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  }

  it('CONTENT-UPDATES the stale "raises ONE HIGH" narration on deployed agents (idempotent)', () => {
    const stale = 'exactly ONE elected machine raises ONE HIGH, episode-scoped attention item — impact-first, with a fix I perform on your approval (reply **fix it**) or hold open without nagging (reply **leave it**). Signal-only.';
    // A deployed agent: the section marker EXISTS (install-if-missing can never fire) with stale text.
    fs.writeFileSync(claudeMdPath, `# CLAUDE.md\n\n### Machine-Coherence Guard — x\n\n${stale}\n`);
    const r1 = runClaudeMdMigration(newMigrator());
    const after1 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after1).not.toContain('raises ONE HIGH');
    expectReportOnly(after1);
    expect(after1).toContain('calm-first (calm-alerting)');
    expect(r1.upgraded.some((u) => u.includes('calm-alerting semantics'))).toBe(true);
    runClaudeMdMigration(newMigrator());
    const after2 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after2).toBe(after1);
  });

  it.each([
    ['template', oldNotice],
    ['backfill', oldNotice.replace('the F4 conversation-move', 'the conversation-move')],
  ])('updates the installed %s notice once and leaves the surrounding text intact', (_, stock) => {
    fs.writeFileSync(claudeMdPath, `# CLAUDE.md\n\n### Machine-Coherence Guard — x\n\nBefore. ${stock} After.\n`);
    runClaudeMdMigration(newMigrator());
    const after = fs.readFileSync(claudeMdPath, 'utf8');
    expectReportOnly(after);
    expect(after).toContain('Before. ');
    expect(after).toContain(' After.');
    runClaudeMdMigration(newMigrator());
    expect(fs.readFileSync(claudeMdPath, 'utf8')).toBe(after);
  });

  it('leaves a customized notice alone', () => {
    const own = oldNotice.replace('When the pool DIVERGES', 'When my lab differs');
    fs.writeFileSync(claudeMdPath, `# CLAUDE.md\n\n### Machine-Coherence Guard — x\n\n${own}\n`);
    runClaudeMdMigration(newMigrator());
    expect(fs.readFileSync(claudeMdPath, 'utf8')).toContain(own);
  });

  it('appends the rope-notice audit-row guidance ONCE (its own marker)', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\n### Machine-Coherence Guard — x\n\nnarrates ONE episode-scoped attention item — already calm.\n');
    runClaudeMdMigration(newMigrator());
    const after1 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after1).toContain('Rope-notice audit rows');
    expect(after1).toContain('sentinel-events.jsonl');
    runClaudeMdMigration(newMigrator());
    const after2 = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after2.split('Rope-notice audit rows').length).toBe(after1.split('Rope-notice audit rows').length);
  });
});
