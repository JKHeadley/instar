/**
 * Unit test — a fresh `instar init` registers the same hooks an updated agent has.
 *
 * Bug (2026-11-29, practice rerun): init wrote no UserPromptSubmit entry, so a brand-new agent never ran
 * telegram-topic-context.sh (time injection + foreground-fold-prompt block) until its first update. Only
 * PostUpdateMigrator.migrateSettings added it. The registrations now share one source
 * (instarSettingsHooks.ts); this test locks the parity for EVERY hook event: run the migrator over a
 * fresh init's settings and require that it adds nothing the init did not already write.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { initProject } from '../../src/commands/init.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { INSTAR_USERPROMPTSUBMIT_HOOKS, ensureInstarUserPromptSubmitHooks } from '../../src/core/instarSettingsHooks.js';

type HookEntry = { matcher?: string; hooks?: Array<{ command?: string }> };

/** event -> sorted "matcher|command" strings */
function commandsByEvent(settings: { hooks?: Record<string, HookEntry[]> }): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [event, entries] of Object.entries(settings.hooks ?? {})) {
    const list: string[] = [];
    for (const e of entries ?? []) for (const h of e.hooks ?? []) list.push(`${e.matcher ?? ''}|${h.command ?? ''}`);
    out[event] = list.sort();
  }
  return out;
}

/**
 * Drift this test FOUND on 2026-11-29 and that is NOT fixed in the UserPromptSubmit change: hooks the
 * migrator registers that a fresh init still does not. Five already have their script installed by init
 * (registration only); four also need init to install the script first (registering a hook whose file is
 * missing is the MODULE_NOT_FOUND bug). One tracked follow-up change fixes all nine. The list is exact: a NEW drift fails the test, and fixing one of these also fails
 * it until the entry is removed here, so the list can only shrink.
 */
const KNOWN_DRIFT_ONLY_IN_MIGRATED: Record<string, string[]> = {
  PostToolUse: [
    'Skill|bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/model-tier-skill-entry.sh"',
    'Skill|bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/skill-usage-telemetry.sh"',
    'Write|Edit|MultiEdit|node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/working-set-artifact-recorder.js"',
  ],
  PreToolUse: [
    'Bash|bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/org-policy-gate.sh"',
    'Bash|node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/slopcheck-guard.js"',
    'mcp__.*|bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/org-policy-gate.sh"',
  ],
  Stop: [
    '|node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/action-claim-followthrough.js"',
    '|node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/completion-claim-observe.js"',
    '|node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/stop-gate-router.js"',
  ],
};

describe('fresh init settings vs migrated settings', () => {
  const FIXED_TMP = fs.existsSync('/tmp') ? '/tmp' : os.tmpdir();
  const originalCwd = process.cwd();
  let tmpDir: string;
  let projectDir: string;
  let fresh: Record<string, string[]>;
  let migrated: Record<string, string[]>;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(FIXED_TMP, 'instar-init-parity-'));
    projectDir = path.join(tmpDir, 'fresh-agent');
    process.chdir(tmpDir);
    try {
      await initProject({ name: 'fresh-agent', skipPrereqs: true, interactive: false });
    } finally {
      process.chdir(originalCwd);
    }
    const settingsPath = path.join(projectDir, '.claude', 'settings.json');
    fresh = commandsByEvent(JSON.parse(fs.readFileSync(settingsPath, 'utf-8')));
    const migrator = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042 } as never);
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    (migrator as unknown as { migrateSettings(r: typeof result): void }).migrateSettings(result);
    expect(result.errors).toEqual([]);
    migrated = commandsByEvent(JSON.parse(fs.readFileSync(settingsPath, 'utf-8')));
  });

  afterAll(() => {
    process.chdir(originalCwd);
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'init-settings-matches-migrated-settings.test:cleanup' });
  });

  it('a fresh init registers the UserPromptSubmit hooks (was: none)', () => {
    const commands = (fresh.UserPromptSubmit ?? []).join('\n');
    for (const canonical of INSTAR_USERPROMPTSUBMIT_HOOKS) expect(commands, canonical.id).toContain(canonical.id);
  });

  it('the migrator adds nothing to a fresh init beyond the listed known drift (the list can only shrink)', () => {
    const events = new Set([...Object.keys(fresh), ...Object.keys(migrated)]);
    const drift: Record<string, { onlyInMigrated: string[]; onlyInFresh: string[] }> = {};
    for (const event of events) {
      const f = fresh[event] ?? [];
      const m = migrated[event] ?? [];
      const onlyInMigrated = m.filter((c) => !f.includes(c));
      const onlyInFresh = f.filter((c) => !m.includes(c));
      if (onlyInMigrated.length || onlyInFresh.length) drift[event] = { onlyInMigrated, onlyInFresh };
    }
    // Nothing is ever only in a fresh init, and the migrator-only set is exactly the known list.
    const expected: typeof drift = {};
    for (const [event, onlyInMigrated] of Object.entries(KNOWN_DRIFT_ONLY_IN_MIGRATED)) {
      expected[event] = { onlyInMigrated: [...onlyInMigrated].sort(), onlyInFresh: [] };
    }
    expect(drift).toEqual(expected);
  });
});

describe('ensureInstarUserPromptSubmitHooks', () => {
  it('adds both canonical hooks to empty settings, in order, and is idempotent', () => {
    const hooks: Record<string, unknown> = {};
    expect(ensureInstarUserPromptSubmitHooks(hooks)).toEqual(['telegram-topic-context', 'model-tier-reconciler']);
    expect(ensureInstarUserPromptSubmitHooks(hooks)).toEqual([]);
    expect((hooks.UserPromptSubmit as unknown[]).length).toBe(2);
  });

  it('never duplicates or reorders an existing entry and keeps unrelated user hooks', () => {
    const custom = { matcher: '', hooks: [{ type: 'command', command: 'echo mine' }] };
    const existing = { matcher: '', hooks: [{ type: 'command', command: 'bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/telegram-topic-context.sh"', timeout: 5000 }] };
    const hooks: Record<string, unknown> = { UserPromptSubmit: [custom, existing] };
    expect(ensureInstarUserPromptSubmitHooks(hooks)).toEqual(['model-tier-reconciler']);
    const list = hooks.UserPromptSubmit as unknown[];
    expect(list[0]).toBe(custom);
    expect(list[1]).toBe(existing);
    expect(list.length).toBe(3);
  });
});
