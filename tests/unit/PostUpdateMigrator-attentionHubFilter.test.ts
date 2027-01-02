/**
 * Migration parity for the Attention hub filter (operator report 2026-10-23):
 * existing agents learn what now reaches the user's Attention topic, and the
 * old "queue every failed job / CI failure" proactive line is replaced.
 * Sniff key: `attention-hub-held.jsonl`.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateClaudeMd } from '../../src/scaffold/templates.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
const LABEL = 'CLAUDE.md: added Attention hub filter bullet';

describe('PostUpdateMigrator — Attention hub filter', () => {
  let projectDir: string;
  let claudeMdPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-hub-filter-mig-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });
  afterEach(() => SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-attentionHubFilter.test.ts' }));

  const run = () => {
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'test' });
    const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
    return result;
  };

  const legacy = '- **Durable cross-machine ack (WS4.1, ships DARK behind a switch):** POST /attention/ATT-ID/remote-ack';

  it('removes the retired command from both framework copies once and preserves their notes', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n**Attention Queue**\n');
    const copies = ['AGENTS.md', 'GEMINI.md'].map(name => path.join(projectDir, name));
    for (const file of copies) {
      fs.writeFileSync(file, ['**Attention Queue**', legacy, 'Keep my local note.', ''].join('\n'));
    }
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4321, hasTelegram: false, projectName: 'test' });
    const mirror = () => {
      const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
      (migrator as unknown as { migrateFrameworkShadowCapabilities(r: MigrationResult): void }).migrateFrameworkShadowCapabilities(result);
      return copies.map(file => fs.readFileSync(file, 'utf8'));
    };
    const first = mirror();
    for (const copy of first) {
      expect(copy).not.toContain('/ATT-ID/remote-ack');
      expect(copy).toContain('Keep my local note.');
    }
    expect(mirror()).toEqual(first);
  });

  it('removes the retired pooled command on update and keeps the local instructions', () => {
    const local = '- Resolve: PATCH /attention/ATT-ID';
    fs.writeFileSync(claudeMdPath, ['# CLAUDE.md', '**Attention Queue**', local, legacy, 'Keep this note.', ''].join('\n'));
    for (let pass = 0; pass < 2; pass++) {
      run();
      const updated = fs.readFileSync(claudeMdPath, 'utf8');
      expect(updated).not.toContain('/ATT-ID/remote-ack');
      expect(updated).toContain(local);
      expect(updated).toContain('Keep this note.');
    }
    expect(generateClaudeMd('sample', 'Sample', 1234, true)).not.toContain('/ATT-ID/remote-ack');
  });

  it('adds the bullet and replaces the old proactive line, once', () => {
    fs.writeFileSync(claudeMdPath, [
      '# CLAUDE.md', '',
      '**Attention Queue** — Signal important items to the user.',
      "- **Proactive use**: when you detect something the user should know (stale relationships, failed jobs, CI failures, overdue actions), don't just log it — queue it so it gets seen.",
      '',
    ].join('\n'));
    expect(run().upgraded).toContain(LABEL);
    const after = fs.readFileSync(claudeMdPath, 'utf8');
    expect(after).toContain('logs/attention-hub-held.jsonl');
    expect(after).not.toContain('failed jobs, CI failures, overdue actions');
    expect(after).toContain('queue an item only when the user must decide, tap or act');
    expect(run().upgraded).not.toContain(LABEL);
    expect(fs.readFileSync(claudeMdPath, 'utf8').split("What reaches the user's Attention topic").length).toBe(2);
  });

  it('new agents get the same wording from the template', () => {
    const md = generateClaudeMd('test', 'Test', 4321, true);
    expect(md).toContain("What reaches the user's Attention topic (hub filter, default on)");
    expect(md).toContain('queue an item only when the user must decide, tap or act');
    expect(md).not.toContain('failed jobs, CI failures, overdue actions');
  });

  const JOB_LABEL = 'CLAUDE.md: added scheduled-job attention source bullet';
  const JOB_SNIFF = 'never claims `source: "agent"`';

  it('adds the scheduled-job source bullet after the hub bullet, once (operator report 2026-11-02)', () => {
    fs.writeFileSync(claudeMdPath, [
      '# CLAUDE.md', '',
      '**Attention Queue** — Signal important items to the user.',
      "- **Proactive use**: when you detect something the user should know (stale relationships, failed jobs, CI failures, overdue actions), don't just log it — queue it so it gets seen.",
      '',
    ].join('\n'));
    const first = run();
    expect(first.upgraded).toContain(JOB_LABEL);
    const after = fs.readFileSync(claudeMdPath, 'utf8');
    expect(after.indexOf(JOB_SNIFF)).toBeGreaterThan(after.indexOf('logs/attention-hub-held.jsonl'));
    expect(run().upgraded).not.toContain(JOB_LABEL);
    expect(fs.readFileSync(claudeMdPath, 'utf8').split(JOB_SNIFF).length).toBe(2);
  });

  it('new agents get the scheduled-job source bullet from the template, so the migration skips them', () => {
    const md = generateClaudeMd('test', 'Test', 4321, true);
    expect(md.split(JOB_SNIFF).length).toBe(2);
    fs.writeFileSync(claudeMdPath, md);
    expect(run().upgraded).not.toContain(JOB_LABEL);
  });
});
