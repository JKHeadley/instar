/**
 * Unit tests for the existing-agent PreToolUse hook-parity fix (the
 * dark-guardrail migration gap, 2026-05-27).
 *
 * Spec: docs/specs/EXISTING-AGENT-PRETOOLUSE-HOOK-PARITY-SPEC.md
 *
 * Covers:
 *  - The anti-drift contract: the canonical Bash hook set is exactly the
 *    expected guardrails (a future accidental removal fails here).
 *  - ensureInstarBashPreToolUseHooks: adds-when-missing, idempotent no-op,
 *    hand-curated preservation, no-Bash-matcher creation, filename-robust
 *    presence detection.
 *  - init.ts consumes the shared constant (drift impossible by construction).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INSTAR_BASH_PRETOOLUSE_HOOKS,
  INSTAR_MCP_PRETOOLUSE_HOOKS,
  INSTAR_BASH_PRETOOLUSE_FILENAMES,
  INSTAR_WILDCARD_PRETOOLUSE_FILENAMES,
  instarHookFilename,
  ensureInstarBashPreToolUseHooks,
  type SettingsMatcherEntry,
} from '../../src/core/instarSettingsHooks.js';
import { PRETOOL_LOOK_CHECKS } from '../../src/core/PreToolLook.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const EXPECTED_BASH_FILENAMES = [
  'dangerous-command-guard.sh',
];

const cmd = (file: string, runner: 'bash' | 'node' = 'node') =>
  `${runner} \${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/${file}`;

describe('canonical instar PreToolUse hook sets (anti-drift contract)', () => {
  it('Bash set is exactly the expected guardrails, in canonical order', () => {
    expect(INSTAR_BASH_PRETOOLUSE_FILENAMES).toEqual(EXPECTED_BASH_FILENAMES);
  });

  it('every Bash entry has a resolvable instar hook filename', () => {
    for (const h of INSTAR_BASH_PRETOOLUSE_HOOKS) {
      expect(instarHookFilename(h.command)).not.toBeNull();
    }
  });

  it('MCP set is the external-operation-gate', () => {
    expect(INSTAR_MCP_PRETOOLUSE_HOOKS.map((h) => instarHookFilename(h.command)))
      .toEqual(['external-operation-gate.js']);
  });

  it('no check behind the one look also has a registration of its own (it would run twice)', () => {
    const registered = [...INSTAR_BASH_PRETOOLUSE_FILENAMES, ...INSTAR_WILDCARD_PRETOOLUSE_FILENAMES];
    expect(registered).toContain('pretool-look.js');
    expect(Object.values(PRETOOL_LOOK_CHECKS).flat().filter((f) => registered.includes(f))).toEqual([]);
  });

  it('entries carry no stray `filename` key (settings.json byte-stability)', () => {
    for (const h of INSTAR_BASH_PRETOOLUSE_HOOKS) {
      expect(Object.keys(h).sort()).toEqual(
        Object.keys(h).filter((k) => ['type', 'command', 'blocking', 'timeout'].includes(k)).sort(),
      );
    }
  });
});

describe('instarHookFilename', () => {
  it('extracts the script basename from a hook command', () => {
    expect(instarHookFilename(cmd('deferral-detector.js'))).toBe('deferral-detector.js');
    expect(instarHookFilename(cmd('grounding-before-messaging.sh', 'bash'))).toBe('grounding-before-messaging.sh');
  });
  it('works for an absolute path variant (robust to ${CLAUDE_PROJECT_DIR} expansion)', () => {
    expect(instarHookFilename('node /Users/x/.instar/hooks/instar/deferral-detector.js')).toBe('deferral-detector.js');
  });
  it('returns null for a non-instar command', () => {
    expect(instarHookFilename('node ./scripts/other.js')).toBeNull();
    expect(instarHookFilename('bash do-thing.sh')).toBeNull();
  });
});

describe('ensureInstarBashPreToolUseHooks', () => {
  it('adds all canonical hooks to an empty PreToolUse (creates the Bash matcher)', () => {
    const preToolUse: SettingsMatcherEntry[] = [];
    const added = ensureInstarBashPreToolUseHooks(preToolUse);
    expect(added).toEqual(EXPECTED_BASH_FILENAMES);
    const bash = preToolUse.find((e) => e.matcher === 'Bash');
    expect(bash).toBeDefined();
    expect(bash!.hooks!.map((h) => instarHookFilename(h.command!))).toEqual(EXPECTED_BASH_FILENAMES);
  });

  it('is idempotent — a second run is a no-op', () => {
    const preToolUse: SettingsMatcherEntry[] = [];
    ensureInstarBashPreToolUseHooks(preToolUse);
    const added2 = ensureInstarBashPreToolUseHooks(preToolUse);
    expect(added2).toEqual([]);
    const bash = preToolUse.find((e) => e.matcher === 'Bash')!;
    // no duplicates
    const names = bash.hooks!.map((h) => instarHookFilename(h.command!));
    expect(names).toEqual(EXPECTED_BASH_FILENAMES);
  });

  it('adds only the MISSING hooks, preserving an existing one', () => {
    const preToolUse: SettingsMatcherEntry[] = [
      { matcher: 'Bash', hooks: [{ type: 'command', command: cmd('dangerous-command-guard.sh', 'bash') }] },
    ];
    const added = ensureInstarBashPreToolUseHooks(preToolUse);
    expect(added).toEqual([]);
    const bash = preToolUse.find((e) => e.matcher === 'Bash')!;
    // dangerous-command-guard appears exactly once (not duplicated)
    const dcg = bash.hooks!.filter((h) => instarHookFilename(h.command!) === 'dangerous-command-guard.sh');
    expect(dcg).toHaveLength(1);
  });

  it('preserves hand-curated custom hooks and their position; appends instar ones after', () => {
    const customA = { type: 'command', command: 'bash ${CLAUDE_PROJECT_DIR}/.claude/hooks/custom/my-guard.sh' };
    const customB = { type: 'command', command: 'node ${CLAUDE_PROJECT_DIR}/.claude/hooks/custom/other.js' };
    const preToolUse: SettingsMatcherEntry[] = [
      { matcher: 'Bash', hooks: [customA, customB] },
    ];
    ensureInstarBashPreToolUseHooks(preToolUse);
    const bash = preToolUse.find((e) => e.matcher === 'Bash')!;
    // custom hooks remain first, in original order
    expect(bash.hooks![0].command).toBe(customA.command);
    expect(bash.hooks![1].command).toBe(customB.command);
    // instar hooks appended after, in canonical order
    const tail = bash.hooks!.slice(2).map((h) => instarHookFilename(h.command!));
    expect(tail).toEqual(EXPECTED_BASH_FILENAMES);
  });

  it('does not duplicate a hook already present under an ABSOLUTE path', () => {
    const preToolUse: SettingsMatcherEntry[] = [
      { matcher: 'Bash', hooks: [{ type: 'command', command: 'bash /Users/x/.instar/hooks/instar/dangerous-command-guard.sh' }] },
    ];
    const added = ensureInstarBashPreToolUseHooks(preToolUse);
    expect(added).toEqual([]);
    const bash = preToolUse.find((e) => e.matcher === 'Bash')!;
    const dd = bash.hooks!.filter((h) => instarHookFilename(h.command!) === 'dangerous-command-guard.sh');
    expect(dd).toHaveLength(1);
  });

  it('pushes fresh copies — never mutates the shared canonical objects', () => {
    const preToolUse: SettingsMatcherEntry[] = [];
    ensureInstarBashPreToolUseHooks(preToolUse);
    const bash = preToolUse.find((e) => e.matcher === 'Bash')!;
    const pushed = bash.hooks!.find((h) => instarHookFilename(h.command!) === 'dangerous-command-guard.sh')!;
    const canonical = INSTAR_BASH_PRETOOLUSE_HOOKS.find((h) => instarHookFilename(h.command) === 'dangerous-command-guard.sh')!;
    expect(pushed).not.toBe(canonical); // different object reference
    expect(pushed).toEqual(canonical); // same content
  });

  it('leaves a pre-existing non-Bash matcher untouched', () => {
    const mcp = { matcher: 'mcp__.*', hooks: [{ type: 'command', command: cmd('external-operation-gate.js') }] };
    const preToolUse: SettingsMatcherEntry[] = [mcp];
    ensureInstarBashPreToolUseHooks(preToolUse);
    expect(preToolUse.find((e) => e.matcher === 'mcp__.*')).toBe(mcp);
    expect(mcp.hooks).toHaveLength(1);
  });
});

describe('init.ts consumes the shared constant (drift impossible by construction)', () => {
  it('imports INSTAR_BASH_PRETOOLUSE_HOOKS from instarSettingsHooks', () => {
    const initPath = path.resolve(fileURLToPath(import.meta.url), '../../../src/commands/init.ts');
    const src = fs.readFileSync(initPath, 'utf8');
    expect(src).toMatch(/import\s*\{[^}]*INSTAR_BASH_PRETOOLUSE_HOOKS[^}]*\}\s*from\s*'\.\.\/core\/instarSettingsHooks\.js'/);
    // and no longer hand-rolls an inline deferral-detector hook literal
    expect(src).not.toMatch(/const instarBashHooks = \[\s*\{/);
  });
});

/**
 * The one look before the check programs. The fault only these cases catch: a check that would refuse
 * or warn is silently never started, because the look's condition is narrower than the check's own
 * first gate (or its answer is lost on the way back). The stand-in checks only write their name.
 */
describe('pretool-look: which checks a call starts, and what comes back', () => {
  let home: string;
  let dir: string;
  const files = Object.values(PRETOOL_LOOK_CHECKS).flat();
  const migrator = () => new PostUpdateMigrator({ projectDir: home, stateDir: path.join(home, '.instar'), port: 4042, hasTelegram: false, projectName: 't' });
  const content = (name: string) => migrator().getHookContent(name as Parameters<PostUpdateMigrator['getHookContent']>[0]);
  const standIn = (file: string, js = '') => fs.writeFileSync(path.join(dir, file), file.endsWith('.sh')
    ? `echo ${file} >> "$STARTED"\n`
    : `const fs = require('fs'); fs.appendFileSync(process.env.STARTED, '${file}\\n'); const input = fs.readFileSync(0, 'utf8');\n${js}\n`);
  const look = (event: unknown, env: Record<string, string> = {}) => {
    const started = path.join(home, 'started');
    fs.writeFileSync(started, '');
    const r = spawnSync(process.execPath, [path.join(dir, 'pretool-look.js')], {
      input: typeof event === 'string' ? event : JSON.stringify(event), encoding: 'utf8', timeout: 20_000,
      env: { PATH: process.env.PATH ?? '', CLAUDE_PROJECT_DIR: home, STARTED: started, ...env },
    });
    return { code: r.status, out: r.stdout, err: r.stderr, started: fs.readFileSync(started, 'utf8').split('\n').filter(Boolean).sort() };
  };
  const bash = (command: string) => ({ tool_name: 'Bash', tool_input: { command } });

  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'pretool-look-'));
    dir = path.join(home, '.instar', 'hooks', 'instar');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(home, '.instar', 'state', 'context-layers', '_fold-markers'), { recursive: true });
    fs.writeFileSync(path.join(home, '.instar', 'state', 'standdown-active.json'), JSON.stringify({ sessions: ['listed'] }));
    fs.writeFileSync(path.join(home, '.instar', 'state', 'context-layers', '_fold-markers', 'marked.json'), '{');
    fs.writeFileSync(path.join(dir, 'pretool-look.js'), content('pretool-look'));
    for (const f of files) standIn(f);
  });
  afterAll(() => SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/instar-settings-hooks.test.ts' }));

  // Each row names exactly the checks it starts, so it also shows which ones it leaves out.
  it.each<[string, unknown, Record<string, string>, string[]]>([
    ['an ordinary command', bash('ls -la && git status'), { INSTAR_SESSION_NAME: 'other', INSTAR_SESSION_ID: 'unmarked' }, []],
    ['a message to a person', bash("cat <<'E' | scripts/telegram-reply.sh 7\nhi\nE"), {},
      ['deferral-detector.js', 'external-communication-guard.js', 'grounding-before-messaging.sh', 'self-stop-guard.js']],
    ['a push', bash('git -C x push origin b'), {}, ['pr-hand-lease-guard.js']],
    ['a commit', bash('git commit -m x'), {}, ['post-action-reflection.js']],
    ['an outside post', bash('curl -X POST https://example.com/x'), {}, ['external-communication-guard.js']],
    ['a package install', bash('npm install left-pad'), {}, ['slopcheck-guard.js']],
    ['a script an interpreter runs, name in quotes', bash("'no''de' run.mjs"), {}, ['signin-profile-guard.js']],
    ['a browser tool', { tool_name: 'mcp__playwright__click', tool_input: {} }, {}, ['signin-profile-guard.js']],
    ['the allowlisted job session', bash('ls'), { INSTAR_JOB_SLUG: 'doorway-scan' }, ['doorway-scan-guard.js']],
    ['a session standing down', { tool_name: 'Write', tool_input: {} }, { INSTAR_SESSION_NAME: 'listed' }, ['standdown-guard.js']],
    ['a session inside a fold', { tool_name: 'Read', tool_input: {} }, { INSTAR_SESSION_ID: 'marked' }, ['fold-marker-guard.js']],
    ['an unreadable call', 'not json', {}, [...files].sort()],
    ['a command of an unknown shape', { tool_name: 'Bash', tool_input: { command: ['ls'] } }, {}, [...files].sort()],
  ])('%s', (_name, event, env, expected) => {
    expect(look(event, env).started).toEqual(expected);
  });

  it('starts a check whose condition cannot be settled (state is unreadable)', () => {
    const odd = path.join(home, 'odd');
    fs.mkdirSync(path.join(odd, '.instar', 'state', 'standdown-active.json'), { recursive: true }); // a folder, not a file
    expect(look(bash('ls'), { INSTAR_AGENT_HOME: odd, INSTAR_SESSION_NAME: 's' }).started).toEqual(['standdown-guard.js']);
  });

  it('passes a refusal, joins several answers with the strictest decision, and shows a broken check', () => {
    const say = (o: unknown) => `process.stdout.write(${JSON.stringify(JSON.stringify(o))});`;
    const call = bash('git commit -m x && git push && npm install left-pad');
    try {
      standIn('post-action-reflection.js', say({ decision: 'approve', additionalContext: 'one' }));
      expect(JSON.parse(look(call).out)).toEqual({ decision: 'approve', additionalContext: 'one' });

      standIn('slopcheck-guard.js', say({ additionalContext: 'two', hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'no' } }));
      const both = look(call);
      expect(both.code).toBe(0);
      expect(JSON.parse(both.out)).toEqual({ additionalContext: 'one\n\ntwo', hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'no' } });

      standIn('pr-hand-lease-guard.js', "process.stderr.write('held: ' + JSON.parse(input).tool_name); process.exit(2);");
      expect(look(call)).toMatchObject({ code: 2, out: '', err: 'held: Bash' });

      standIn('pr-hand-lease-guard.js', "process.stderr.write('broken'); process.exit(1);");
      expect(look(bash('git push'))).toMatchObject({ code: 0, out: expect.stringContaining('one'), err: 'broken' }); // an answer beside it still counts
      standIn('post-action-reflection.js');
      expect(look(bash('git push'))).toMatchObject({ code: 1, out: '', err: 'broken' });
    } finally {
      for (const f of files) standIn(f);
    }
  });

  // The look repeats each check's first gate more loosely. Pinned is everything a check holds up to the
  // end of that gate, so a new pattern in its list cannot slip in beside a look that does not know it.
  it.each<[string, string, string]>([
    ['grounding-before-messaging', 'MESSAGING="(telegram-reply|send-email|send-message|POST.*/telegram/reply|POST.*/message|/reply)"', '3a74eca0144f'],
    ['deferral-detector', 'if (!isComm(withoutHeredocBodies(command))) process.exit(0);', 'b35c31bf85e0'],
    ['self-stop-guard', 'if (!commPatterns.some(p => p.test(command))) process.exit(0);', '836fbf99e5b8'],
    ['external-communication-guard', 'if (/localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0/i.test(command)) process.exit(0);', '481774e5a0e2'],
    ['post-action-reflection', 'if (!reflectionPatterns.some(p => p.test(command))) process.exit(0);', '8b2ccda388f8'],
    ['pr-hand-lease-guard', 'push\\b/.test(command)) process.exit(0);', '05e61386ad1a'],
    ['doorway-scan-guard', "if (process.env.INSTAR_JOB_SLUG !== 'doorway-scan') return process.exit(0);", '11ef99c84eaa'],
    ['slopcheck-guard', 'if (!matched) process.exit(0);', '5eed8adda647'],
    ['signin-profile-guard', 'if (!automated) return;', 'e82c09257590'],
    ['standdown-guard', 'if (!listed) return process.exit(0);', '195cb72bf618'],
    ['fold-marker-guard', 'try { fsMod.lstatSync(markerFile); } catch (e0) { return process.exit(0); }', '0ed7b34a9ce1'],
  ])('%s is unchanged up to its first gate, for which the look was written', (name, gate, pinned) => {
    const source = name === 'grounding-before-messaging' ? migrator().getGroundingBeforeMessagingPublic() : content(name);
    expect(source.split(gate)).toHaveLength(2);
    const upToGate = source.slice(0, source.indexOf(gate) + gate.length);
    expect(crypto.createHash('sha256').update(upToGate).digest('hex').slice(0, 12),
      `${name} changed: check its condition in src/core/PreToolLook.ts, then renew this pin`).toBe(pinned);
  });
});
