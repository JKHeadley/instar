/**
 * Tier-1 migration-parity tests for mergerunner-auto-arm-handoff (M1 + §k).
 * Migration Parity Standard: an EXISTING agent (one that already has the
 * Green-PR section) MUST receive the corrected disarm-reach + mergeStrategy
 * awareness on update — the OLD content-sniff only APPENDED when the route
 * string was absent, so the exact agent that most needs the new facts (Echo)
 * took the SKIP branch and never got them. This verifies the content-sniff
 * REPLACE and the config-defaults backfill.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { migrateConfigGreenPrAutoArmDefaults, PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };
function runClaudeMdMigration(projectDir: string): MigrationResult {
  const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateClaudeMd(r: MigrationResult): void }).migrateClaudeMd(result);
  return result;
}

/** The OLD Green-PR section verbatim (route present, NO mergeStrategy marker). */
const OLD_SECTION = `
## Green-PR Auto-Merge (Phase 7 becomes machinery)

When one of my own PRs goes green, a background watcher merges it.

- Status: \`curl http://localhost:4042/green-pr-automerge\` — last tick, breaker, episodes.
- **Holds always win.** A \`[HOLD: …]\` title excludes a PR.
- **Kill switch:** \`POST /green-pr-automerge/rollback\`.
- Proactive: operator asks "why didn't my PR merge?" → GET /green-pr-automerge.
`;

describe('migrateConfigGreenPrAutoArmDefaults — config defaults (Migration Parity §k)', () => {
  it('NO-OP when monitoring.greenPrAutoMerge is absent (never force-creates the feature)', () => {
    const config: Record<string, unknown> = { authToken: 'x' };
    expect(migrateConfigGreenPrAutoArmDefaults(config)).toBe(false);
    expect(config).toEqual({ authToken: 'x' });
  });

  it('adds all FIVE defaults when the greenPrAutoMerge block exists without them', () => {
    const config: Record<string, unknown> = { monitoring: { greenPrAutoMerge: { enabled: true, expectedGhLogin: 'echo-bot' } } };
    expect(migrateConfigGreenPrAutoArmDefaults(config)).toBe(true);
    const block = (config.monitoring as Record<string, Record<string, unknown>>).greenPrAutoMerge;
    expect(block.mergeStrategy).toBe('auto');
    expect(block.armedConfirmCeilingMs).toBe(86_400_000);
    expect(block.armedOverdueReraiseMs).toBe(86_400_000);
    expect(block.armTimeoutMs).toBe(60_000);
    expect(block.unconfirmedArmCeiling).toBe(3);
    // Existing fields are preserved.
    expect(block.enabled).toBe(true);
    expect(block.expectedGhLogin).toBe('echo-bot');
  });

  it("NEVER clobbers an operator's explicit override", () => {
    const config: Record<string, unknown> = { monitoring: { greenPrAutoMerge: { enabled: true, mergeStrategy: 'admin', armTimeoutMs: 120_000 } } };
    expect(migrateConfigGreenPrAutoArmDefaults(config)).toBe(true); // still backfills the missing 3
    const block = (config.monitoring as Record<string, Record<string, unknown>>).greenPrAutoMerge;
    expect(block.mergeStrategy).toBe('admin');   // preserved
    expect(block.armTimeoutMs).toBe(120_000);    // preserved
    expect(block.unconfirmedArmCeiling).toBe(3); // backfilled
  });

  it('is IDEMPOTENT — a second run is a no-op', () => {
    const config: Record<string, unknown> = { monitoring: { greenPrAutoMerge: { enabled: true } } };
    expect(migrateConfigGreenPrAutoArmDefaults(config)).toBe(true);
    const snapshot = JSON.parse(JSON.stringify(config));
    expect(migrateConfigGreenPrAutoArmDefaults(config)).toBe(false);
    expect(config).toEqual(snapshot);
  });
});

describe('migrateClaudeMd — Green-PR section REPLACE for already-armed agents (M1)', () => {
  let projectDir: string;
  let claudeMdPath: string;
  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-gpr-autoarm-md-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    claudeMdPath = path.join(projectDir, 'CLAUDE.md');
  });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/PostUpdateMigrator-mergeRunnerAutoArm.test.ts:md-cleanup' });
  });

  it('REPLACES the OLD section (route present, mergeStrategy absent) with the new disarm-reach content', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + OLD_SECTION + '\n## Next Section\n\nAfter.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.errors).toEqual([]);
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    // The behavior-changing safety correction landed.
    expect(after).toContain('a HOLD label alone does NOT stop');
    expect(after).toContain('mergeStrategy');
    expect(after).toContain('--disable-auto');
    expect(after).toContain('armedCount');
    // The following section is preserved (the replace did not eat it).
    expect(after).toContain('## Next Section');
    expect(after).toContain('After.');
    // No duplicated heading.
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
  });

  it('RE-SYNCS a current-looking section that predates agent stop release, and stays idempotent after', () => {
    // Every earlier marker present: only the release route is missing.
    const PRE = OLD_SECTION + '\nmergeStrategy approval-required needs-independent-review notAgentOwnedCount\n';
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + PRE + '\n## Next Section\n\nAfter.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('/green-pr-automerge/release');
    expect(after).toContain('A stop a person asked for NEVER carries the claim');
    expect(after).toContain('## Next Section');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
    expect(runClaudeMdMigration(projectDir).upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
  });

  // Fleet rung (2026-12-18). The section as a previously current agent has it: the shipped
  // section text with the old opening sentence. Taken from a real migration run so it is the
  // exact text, not a hand copy.
  const OLD_INTRO = 'Off fleet-wide (`monitoring.greenPrAutoMerge`); armed per dev agent with `expectedGhLogin`.';
  function previouslyCurrentSection(): string {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n');
    runClaudeMdMigration(projectDir);
    const full = fs.readFileSync(claudeMdPath, 'utf-8');
    const from = full.indexOf('\n## Green-PR Auto-Merge (Phase 7 becomes machinery)');
    const lastBullet = full.indexOf('- **A human approval is required by the repo (approval-required):**', from);
    const to = full.indexOf('\n', lastBullet);
    const current = full.slice(from, to + 1);
    expect(current).toContain('single development agent (Echo)');
    const old = current.replace(/On by default \(`monitoring\.greenPrAutoMerge`\)[^\n]*?the PIN\)\./, OLD_INTRO);
    expect(old).toContain(OLD_INTRO);
    expect(old).not.toContain('single development agent (Echo)');
    return old;
  }

  it('fleet rung: a previously current section LAST in the file gets only its opening sentence changed; a line appended in the same run and an owner line after it survive', () => {
    const oldSection = previouslyCurrentSection();
    const ownerLine = 'My own note after the section: keep this line exactly.';
    // No /secrets/provision-entry marker yet, so this same run appends the provision line after the section.
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + oldSection + '\n' + ownerLine + '\n');
    const before = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(before).not.toContain('/secrets/provision-entry');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded).toContain('CLAUDE.md: updated Green-PR Auto-Merge opening sentence (fleet-rung wording)');
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge section/.test(u))).toBe(false);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('single development agent (Echo)');
    expect(after).not.toContain('Off fleet-wide');
    expect(after).toContain(ownerLine);
    expect(after).toContain('/secrets/provision-entry');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
    // Every other line of the old section is still there, unchanged.
    for (const line of oldSection.split('\n').filter((l) => l.trim() && !l.includes(OLD_INTRO))) {
      expect(after).toContain(line);
    }
    // Second pass: nothing changes at all.
    const second = runClaudeMdMigration(projectDir);
    expect(second.upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
    expect(second.skipped).toContain('CLAUDE.md: Green-PR Auto-Merge section already up to date');
    expect(fs.readFileSync(claudeMdPath, 'utf-8')).toBe(after);
  });

  it('fleet rung: a hand-edited opening sentence is left alone (no replace, no duplicate) and the run reports it', () => {
    const oldSection = previouslyCurrentSection().replace(OLD_INTRO, 'Owner wording here.');
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + oldSection + '\nOwner tail.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.skipped).toContain('CLAUDE.md: Green-PR Auto-Merge opening sentence hand-edited; left as is');
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('Owner wording here.');
    expect(after).toContain('Owner tail.');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
  });

  it('APPENDS the section for a brand-new agent that has no Green-PR section at all', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nNo green-pr here.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded.some((u) => /added Green-PR Auto-Merge/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('## Green-PR Auto-Merge');
    expect(after).toContain('mergeStrategy');
  });

  it('RE-SYNCS a section that already carries mergeStrategy but predates approval-required (2026-08-22) — and stays idempotent after', () => {
    // An agent migrated by the PREVIOUS re-sync has the mergeStrategy marker, so
    // the old content-sniff would SKIP it forever and it would never learn the
    // approval-required flow (request-the-review + link, never loop).
    const MID_SECTION = OLD_SECTION.replace('## Green-PR Auto-Merge (Phase 7 becomes machinery)', '## Green-PR Auto-Merge (Phase 7 becomes machinery)\n\n- (prior re-sync) mergeStrategy is auto.');
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + MID_SECTION + '\n## Next Section\n\nAfter.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('approval-required');
    expect(after).toContain('Review changes');
    expect(after).toContain('## Next Section');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
    const second = runClaudeMdMigration(projectDir);
    expect(second.upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
  });

  it('RE-SYNCS a section that has approval-required but still says protected paths route to the operator (2026-10-22) — idempotent after', () => {
    // Directive 2026-10-22: the operator approves constitution changes only. An agent
    // whose section predates it still believes protected-path PRs go to the operator.
    const PRE = OLD_SECTION.replace('## Green-PR Auto-Merge (Phase 7 becomes machinery)',
      '## Green-PR Auto-Merge (Phase 7 becomes machinery)\n\n- mergeStrategy auto; refused:approval-required. A PR touching protected paths routes to the operator.');
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + PRE + '\n## Next Section\n\nAfter.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('needs-independent-review');
    expect(after).toContain('constitution changes only');
    expect(after).not.toContain('A PR touching protected paths routes to the operator');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
    const second = runClaudeMdMigration(projectDir);
    expect(second.upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
  });

  it('RE-SYNCS an up-to-date-before-this section that predates author ownership (2026-10-25) — idempotent after', () => {
    // merge-line-author-eligibility: an agent whose section has every earlier marker
    // still believes only echo/ branches are its own.
    const PRE = OLD_SECTION.replace('## Green-PR Auto-Merge (Phase 7 becomes machinery)',
      '## Green-PR Auto-Merge (Phase 7 becomes machinery)\n\n- mergeStrategy auto; refused:approval-required; needs-independent-review.');
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + PRE + '\n## Next Section\n\nAfter.\n');
    const result = runClaudeMdMigration(projectDir);
    expect(result.upgraded.some((u) => /updated Green-PR Auto-Merge.*author ownership/.test(u))).toBe(true);
    const after = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(after).toContain('notAgentOwnedCount');
    expect(after).toContain('A fork is never mine.');
    expect(after).toContain('## Next Section');
    expect(after.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
    const second = runClaudeMdMigration(projectDir);
    expect(second.upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
  });

  it('is IDEMPOTENT for the Green-PR section — once the new marker is present, a second run skips and does not duplicate', () => {
    fs.writeFileSync(claudeMdPath, '# CLAUDE.md\n\nIntro.\n' + OLD_SECTION);
    runClaudeMdMigration(projectDir);
    // Re-read, then run AGAIN from the migrated content (the green-pr marker is
    // now present), and assert the green-pr migration itself is a no-op + the
    // heading is not duplicated. (The full-file pass touches other sections too;
    // this test is scoped to THIS migration's idempotency.)
    const second = runClaudeMdMigration(projectDir);
    const afterSecond = fs.readFileSync(claudeMdPath, 'utf-8');
    expect(second.upgraded.some((u) => /Green-PR Auto-Merge/.test(u))).toBe(false);
    expect(second.skipped.some((u) => /Green-PR Auto-Merge section already up to date/.test(u))).toBe(true);
    expect(afterSecond.match(/## Green-PR Auto-Merge/g)!.length).toBe(1);
  });
});
