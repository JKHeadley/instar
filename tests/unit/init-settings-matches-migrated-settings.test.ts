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
import {
  INSTAR_USERPROMPTSUBMIT_HOOKS,
  ensureInstarOrgPolicyPreToolUseHooks,
  ensureInstarPostToolUseHooks,
  ensureInstarSlopcheckPreToolUseHook,
  ensureInstarStopHooks,
  ensureInstarUserPromptSubmitHooks,
} from '../../src/core/instarSettingsHooks.js';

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

describe('fresh init settings vs migrated settings', () => {
  const FIXED_TMP = fs.existsSync('/tmp') ? '/tmp' : os.tmpdir();
  const originalCwd = process.cwd();
  let tmpDir: string;
  let projectDir: string;
  let fresh: Record<string, string[]>;
  let freshStopOrder: string[] = [];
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
    const freshSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    fresh = commandsByEvent(freshSettings);
    freshStopOrder = (freshSettings.hooks.Stop as HookEntry[]).flatMap((e) => (e.hooks ?? []).map((h) => h.command ?? ''));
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

  it('a fresh init puts stop-gate-router first in Stop, with the autonomous stop hook right after it', () => {
    expect(freshStopOrder[0]).toContain('stop-gate-router.js');
    expect(freshStopOrder[1]).toContain('autonomous-stop-hook');
  });

  it('a fresh init registers the UserPromptSubmit hooks (was: none)', () => {
    const commands = (fresh.UserPromptSubmit ?? []).join('\n');
    for (const canonical of INSTAR_USERPROMPTSUBMIT_HOOKS) expect(commands, canonical.id).toContain(canonical.id);
  });

  it('the migrator adds nothing to a fresh init for any hook event (no drift)', () => {
    const events = new Set([...Object.keys(fresh), ...Object.keys(migrated)]);
    const drift: Record<string, { onlyInMigrated: string[]; onlyInFresh: string[] }> = {};
    for (const event of events) {
      const f = fresh[event] ?? [];
      const m = migrated[event] ?? [];
      const onlyInMigrated = m.filter((c) => !f.includes(c));
      const onlyInFresh = f.filter((c) => !m.includes(c));
      if (onlyInMigrated.length || onlyInFresh.length) drift[event] = { onlyInMigrated, onlyInFresh };
    }
    expect(drift).toEqual({});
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

describe('shared PostToolUse / Stop / PreToolUse ensure functions', () => {
  it('Stop: puts stop-gate-router first, appends the two observers, idempotent, keeps user hooks', () => {
    const mine = { matcher: '', hooks: [{ type: 'command', command: 'echo mine' }] };
    const hooks: Record<string, unknown> = { Stop: [mine] };
    expect(ensureInstarStopHooks(hooks).length).toBe(3);
    const cmds = (hooks.Stop as Array<{ hooks: Array<{ command: string }> }>).map((e) => e.hooks[0].command);
    expect(cmds[0]).toContain('stop-gate-router.js');
    expect(cmds[1]).toBe('echo mine');
    expect(cmds[2]).toContain('action-claim-followthrough.js');
    expect(cmds[3]).toContain('completion-claim-observe.js');
    expect(ensureInstarStopHooks(hooks)).toEqual([]);
    expect((hooks.Stop as unknown[]).length).toBe(4);
  });

  it('PostToolUse: a pre-existing Skill entry gets the model-tier hook appended, not a second Skill entry', () => {
    const skill = { matcher: 'Skill', hooks: [{ type: 'command', command: 'echo mine' }] };
    const hooks: Record<string, unknown> = { PostToolUse: [skill] };
    ensureInstarPostToolUseHooks(hooks);
    const list = hooks.PostToolUse as Array<{ matcher: string; hooks: Array<{ command: string }> }>;
    expect(list[0]).toBe(skill);
    expect(skill.hooks.map((h) => h.command)).toEqual(['echo mine', expect.stringContaining('model-tier-skill-entry.sh')]);
    expect(list.filter((e) => e.matcher === 'Skill').length).toBe(2); // yours + telemetry's own entry
  });

  it('PostToolUse: recorder and telemetry get their own entries on empty settings', () => {
    const hooks: Record<string, unknown> = {};
    expect(ensureInstarPostToolUseHooks(hooks).length).toBe(3);
    const list = hooks.PostToolUse as Array<{ matcher: string; hooks: Array<{ command: string; timeout: number }> }>;
    expect(list.map((e) => e.matcher)).toEqual(['Write|Edit|MultiEdit', 'Skill']);
    expect(list[1].hooks.map((h) => h.command.split('/').pop())).toEqual(['skill-usage-telemetry.sh"', 'model-tier-skill-entry.sh"']);
    expect(list[1].hooks.map((h) => h.timeout)).toEqual([3000, 3000]);
    expect(ensureInstarPostToolUseHooks(hooks)).toEqual([]);
  });

  it('PreToolUse: org-policy gate per matcher (blocking, timeout 12) and slopcheck on the Bash matcher; creates Bash when missing', () => {
    const withBash: unknown[] = [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo guard' }] }];
    expect(ensureInstarOrgPolicyPreToolUseHooks(withBash).length).toBe(2);
    expect(ensureInstarSlopcheckPreToolUseHook(withBash)).toEqual(['.claude/settings.json: added PreToolUse slopcheck-guard hook']);
    const bash = (withBash as Array<{ matcher: string; hooks: Array<{ command: string }> }>)[0];
    expect(bash.hooks.map((h) => h.command)).toEqual(['echo guard', expect.stringContaining('slopcheck-guard.js')]);
    const entries = withBash as Array<{ matcher: string; hooks: Array<{ command: string; blocking?: boolean; timeout: number }> }>;
    for (const matcher of ['Bash', 'mcp__.*']) {
      const org = entries.find((e) => e.matcher === matcher && e.hooks[0].command.includes('org-policy-gate.sh'));
      expect(org, `${matcher} org-policy entry`).toBeDefined();
      expect(org!.hooks[0].blocking).toBe(true);
      expect(org!.hooks[0].timeout).toBe(12);
    }
    expect(ensureInstarOrgPolicyPreToolUseHooks(withBash)).toEqual([]);
    expect(ensureInstarSlopcheckPreToolUseHook(withBash)).toEqual([]);

    const noBash: unknown[] = [];
    expect(ensureInstarSlopcheckPreToolUseHook(noBash)).toEqual(['.claude/settings.json: created PreToolUse Bash matcher with slopcheck-guard']);
  });
});
