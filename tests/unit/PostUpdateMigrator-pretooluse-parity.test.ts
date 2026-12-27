/**
 * Integration-level test for the dark-guardrail migration gap fix
 * (docs/specs/EXISTING-AGENT-PRETOOLUSE-HOOK-PARITY-SPEC.md).
 *
 * Drives the REAL PostUpdateMigrator.migrateSettings against a temp agent
 * home whose .claude/settings.json predates the four guardrail hooks
 * (deferral-detector / grounding-before-messaging / external-communication-guard
 * / post-action-reflection). Asserts they are wired into the Bash PreToolUse
 * matcher after migration — i.e. an existing agent actually gets them, not just
 * the file on disk.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { instarHookFilename } from '../../src/core/instarSettingsHooks.js';

type MigrationResult = { upgraded: string[]; skipped: string[]; errors: string[] };

function newMigrator(projectDir: string): PostUpdateMigrator {
  return new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 4042,
    hasTelegram: false,
    projectName: 'test',
  });
}

function runMigrateSettings(migrator: PostUpdateMigrator): MigrationResult {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateSettings(r: MigrationResult): void }).migrateSettings(result);
  return result;
}

// The guardrails behind the one look are started by it; what settings must hold is the look itself.
const EXPECTED = ['dangerous-command-guard.sh', 'pretool-look.js', 'telegram-origin-guard.js'];
const PRE = '${CLAUDE_PROJECT_DIR}/.instar/hooks/instar';

describe('PostUpdateMigrator.migrateSettings — existing-agent PreToolUse parity', () => {
  let projectDir: string;
  let settingsPath: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pretooluse-parity-'));
    fs.mkdirSync(path.join(projectDir, '.claude'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    settingsPath = path.join(projectDir, '.claude', 'settings.json');
  });

  afterEach(() => {
    try {
      SafeFsExecutor.safeRmSync(projectDir, {
        recursive: true, force: true,
        operation: 'tests/unit/PostUpdateMigrator-pretooluse-parity.test.ts',
      });
    } catch { /* ignore */ }
  });

  /** Every PreToolUse instar filename under `Bash` or `*`, in settings order. */
  function readHookFilenames(): Array<string | null> {
    const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return (s.hooks?.PreToolUse ?? []).filter((e: { matcher?: string }) => e.matcher === 'Bash' || e.matcher === '*')
      .flatMap((e: { hooks?: Array<{ command?: string }> }) => (e.hooks ?? []).map((h) => (h.command ? instarHookFilename(h.command) : null)));
  }

  it('wires the four dark guardrails into an old agent that only had dangerous-command-guard', () => {
    // Simulate a pre-gap agent: Bash matcher with just dangerous-command-guard.
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: {
        PreToolUse: [
          { matcher: 'Bash', hooks: [
            { type: 'command', command: 'bash ${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/dangerous-command-guard.sh "$TOOL_INPUT"', blocking: true },
          ] },
        ],
      },
    }, null, 2));

    runMigrateSettings(newMigrator(projectDir));

    const names = readHookFilenames();
    for (const expected of EXPECTED) {
      expect(names).toContain(expected);
    }
    // no duplicate dangerous-command-guard
    expect(names.filter((n) => n === 'dangerous-command-guard.sh')).toHaveLength(1);
  });

  it('is idempotent — re-running migrateSettings adds nothing new', () => {
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [
        { type: 'command', command: 'bash ${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/dangerous-command-guard.sh "$TOOL_INPUT"', blocking: true },
      ] }] },
    }, null, 2));

    runMigrateSettings(newMigrator(projectDir));
    const after1 = readHookFilenames();
    const result2 = runMigrateSettings(newMigrator(projectDir));
    const after2 = readHookFilenames();

    expect(after2).toEqual(after1);
    expect(result2.upgraded.filter((u) => u.includes('dark-guardrail wiring'))).toHaveLength(0);
    // each guardrail present exactly once
    for (const expected of EXPECTED) {
      expect(after2.filter((n) => n === expected)).toHaveLength(1);
    }
  });

  it('reports each newly-wired guardrail in the migration result', () => {
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [] }] },
    }, null, 2));

    const result = runMigrateSettings(newMigrator(projectDir));
    const wired = result.upgraded.filter((u) => u.includes('dark-guardrail wiring'));
    expect(wired.some((u) => u.includes('dangerous-command-guard.sh'))).toBe(true);
    expect(result.upgraded.some((u) => u.includes('pretool-look.js'))).toBe(true);
  });

  it('replaces the separate registrations by the one look only when its file is there, keeping hand-made lines and order', () => {
    const own = { type: 'command', command: 'echo mine' };
    const byHand = { type: 'command', command: `node "${PRE}/deferral-detector.js" --verbose`, timeout: 5000 };
    const other = { matcher: 'Bash|Write', hooks: [{ type: 'command', command: `node "${PRE}/standdown-guard.js"` }] };
    fs.writeFileSync(settingsPath, JSON.stringify({ hooks: { PreToolUse: [
      { matcher: 'Bash', hooks: [
        own,
        { type: 'command', command: `bash "${PRE}/dangerous-command-guard.sh" "$TOOL_INPUT"`, blocking: true },
        { type: 'command', command: `bash "${PRE}/grounding-before-messaging.sh" "$TOOL_INPUT"`, blocking: false },
        byHand,
        { type: 'command', command: `node "${PRE}/pr-hand-lease-guard.js"`, blocking: true, timeout: 6000 },
        { type: 'command', command: `node "${PRE}/slopcheck-guard.js"`, timeout: 5000 },
      ] },
      other,
      { matcher: '*', hooks: [
        { type: 'command', command: `node "${PRE}/signin-profile-guard.js"`, blocking: true, timeout: 2000 },
        { type: 'command', command: `node "${PRE}/telegram-origin-guard.js"`, blocking: true, timeout: 2000 },
        { type: 'command', command: `node "${PRE}/standdown-guard.js"`, blocking: true, timeout: 2000 },
      ] },
    ] } }, null, 2));

    // Without the program on disk the checks keep their own registrations.
    runMigrateSettings(newMigrator(projectDir));
    for (const f of ['grounding-before-messaging.sh', 'pr-hand-lease-guard.js', 'slopcheck-guard.js', 'signin-profile-guard.js', 'standdown-guard.js']) {
      expect(readHookFilenames()).toContain(f);
    }

    const hooksDir = path.join(projectDir, '.instar', 'hooks', 'instar');
    fs.mkdirSync(hooksDir, { recursive: true });
    fs.writeFileSync(path.join(hooksDir, 'pretool-look.js'), '// installed');
    runMigrateSettings(newMigrator(projectDir));
    const pre = JSON.parse(fs.readFileSync(settingsPath, 'utf8')).hooks.PreToolUse as Array<{ matcher: string; hooks: Array<{ command: string }> }>;
    const bash = pre.find((e) => e.matcher === 'Bash')!.hooks;
    expect(bash[0]).toEqual(own);
    expect(instarHookFilename(bash[1].command)).toBe('dangerous-command-guard.sh');
    expect(bash[2]).toEqual(byHand);
    expect(bash).toHaveLength(3);
    expect(pre.find((e) => e.matcher === 'Bash|Write')).toEqual(other);
    expect(pre.find((e) => e.matcher === '*')!.hooks.map((h) => instarHookFilename(h.command))).toEqual(['telegram-origin-guard.js', 'pretool-look.js']);

    const settled = fs.readFileSync(settingsPath, 'utf8');
    expect(runMigrateSettings(newMigrator(projectDir)).upgraded.filter((u) => u.includes('pretool-look.js'))).toEqual([]);
    expect(fs.readFileSync(settingsPath, 'utf8')).toBe(settled);
  });
});
