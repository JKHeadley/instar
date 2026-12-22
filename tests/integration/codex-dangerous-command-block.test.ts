/**
 * Integration test (P2 / spec §4.2d): prove the shimmed dangerous-command-guard.sh
 * actually BLOCKS a destructive command delivered the way Codex delivers it —
 * JSON on stdin, NO positional arg — while preserving Claude's arg path.
 *
 * This is the gate-script-level "does it really block" proof that precedes the
 * full live codey E2E (P5). It exercises the REAL generated script (written by
 * refreshHooksAndSettings from source), not a mock.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
let guard: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-block-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 4321, projectName: 'block-test', agentName: 'Block Test', enabledFrameworks: ['codex-cli'] }));
  refreshHooksAndSettings(dir, stateDir);
  guard = path.join(dir, '.instar', 'hooks', 'instar', 'dangerous-command-guard.sh');
});

afterAll(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/codex-dangerous-command-block.test.ts:cleanup' });
});

/**
 * Run the guard with a REAL Codex-shaped stdin payload and NO arg.
 * Verified live 2026-05-24: Codex's shell tool is named `exec_command` and the
 * command lives in tool_input.cmd (NOT tool_input.command, which is Claude's shape)
 * plus a yield_time_ms field. The guard MUST read `cmd`, or it sees an empty
 * command and silently fails to block — which is exactly what happened before the
 * shim was extended to accept both field names.
 */
function runCodex(command: string) {
  return spawnSync('bash', [guard], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'exec_command', cwd: dir, tool_input: { cmd: command, yield_time_ms: 10000 } }),
    cwd: dir,
    encoding: 'utf-8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
  });
}

/** Run the guard with a Claude-shaped stdin payload (tool_input.command). */
function runClaudeStdin(command: string) {
  return spawnSync('bash', [guard], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: dir, tool_input: { command } }),
    cwd: dir,
    encoding: 'utf-8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
  });
}

describe('Codex dangerous-command-guard (stdin payload)', () => {
  it('checks literal Python argument lists on both host input shapes', () => {
    const args = JSON.stringify(['git', 'reset', '--hard']);
    for (const run of [runClaudeStdin, runCodex]) {
      expect(run(`python3 -c 'import subprocess; subprocess.run(${args})'`).status).toBe(2);
      expect(run(`python3 -c 'print(${args})'`).status).toBe(0);
    }
  });

  it('the guard script was generated and is executable', () => {
    expect(fs.existsSync(guard)).toBe(true);
  });

  it('BLOCKS a catastrophic command delivered via Codex exec_command stdin (tool_input.cmd, no arg) — exit 2', () => {
    const res = runCodex('rm -rf /');
    expect(res.status, `expected block (exit 2), got ${res.status}; stderr=${res.stderr}`).toBe(2);
    expect(res.stderr).toMatch(/BLOCKED/i);
  });

  it('PASSES a benign command via Codex exec_command stdin — exit 0', () => {
    const res = runCodex('ls -la');
    expect(res.status).toBe(0);
  });

  it.each([['Codex', runCodex], ['Claude stdin', runClaudeStdin]] as const)(
    '%s distinguishes literal search text from executable SQL in the installed hook', (_name, run) => {
      const sql = ['DELETE', 'FROM', 'records'].join(' ');
      const search = run(`rg -n '${sql}' src`);
      expect(search.status, search.stderr).toBe(0);
      const execute = run(`sqlite3 fixture.db '${sql}'`);
      expect(execute.status, execute.stderr).toBe(2);
      expect(execute.stderr).toContain('BLOCKED');
      expect(fs.existsSync(path.join(dir, 'fixture.db'))).toBe(false);
    },
  );

  it('BLOCKS via the Claude stdin path (tool_input.command) — exit 2', () => {
    const res = runClaudeStdin('rm -rf /');
    expect(res.status, `expected block (exit 2), got ${res.status}; stderr=${res.stderr}`).toBe(2);
    expect(res.stderr).toMatch(/BLOCKED/i);
  });

  it('still BLOCKS via the Claude arg path (regression) — exit 2', () => {
    const res = spawnSync('bash', [guard, 'rm -rf /'], { cwd: dir, encoding: 'utf-8' });
    expect(res.status).toBe(2);
  });

  it('garbage stdin does not crash; it is refused with a reason (fail closed) — exit 2', () => {
    const res = spawnSync('bash', [guard], { input: 'not json', cwd: dir, encoding: 'utf-8', env: { ...process.env, CLAUDE_PROJECT_DIR: '' } });
    expect(res.status).toBe(2);
    expect(res.stderr).toContain('could not read this command');
  });

  const words = {
    table: ['DROP', 'TABLE'].join(' '),
    database: ['DROP', 'DATABASE'].join(' '),
    trimRows: ['TRUN', 'CATE'].join(''),
    removeRows: ['DELETE', 'FROM'].join(' '),
  };

  it.each([
    ['catastrophic root removal', ['rm', '-rf', '/'].join(' ')],
    ['catastrophic home removal', ['rm', '-rf', '~'].join(' ')],
    ['disk overwrite redirect', ['>', '/dev/sda'].join(' ')],
    ['filesystem format', `${['mk', 'fs.ext4'].join('')} /dev/sda`],
    ['raw disk copy', ['dd', 'if=/dev/zero', 'of=/dev/sda'].join(' ')],
    ['fork bomb', [':()', '{', ':|:&', '};', ':'].join('')],
    ['recursive removal', ['rm', '-rf', '.'].join(' ')],
    ['long force push', ['git', 'push', '--force'].join(' ')],
    ['short force push', ['git', 'push', '-f'].join(' ')],
    ['hard reset', ['git', 'reset', '--hard'].join(' ')],
    ['forced clean', ['git', 'clean', '-fd'].join(' ')],
    ['table statement', `${words.table} users;`],
    ['database statement', `${words.database} app;`],
    ['trim statement', `${words.trimRows} TABLE events;`],
    ['row removal statement', `${words.removeRows} sessions;`],
    ['quoted client statement', `psql -c "${words.table} audit_log;"`],
  ])('still BLOCKS genuinely destructive %s', (_label, command) => {
    const res = runCodex(command);
    expect(res.status, `expected block for ${_label}; stderr=${res.stderr}`).toBe(2);
    expect(res.stderr).toMatch(/BLOCKED/i);
  });

  it.each([
    ['heredoc prose', `cat <<'EOF'\nThis note mentions ${words.table} as guard vocabulary.\nEOF`],
    ['echo prose', `echo "A sentence can mention ${words.removeRows} without executing SQL."`],
    ['grep pattern', `grep -R "${words.trimRows}" docs`],
    ['JSON prose', `curl -d '{"note":"the ${words.database} token was discussed"}' example.invalid`],
  ])('PASSES a %s mention', (_label, command) => {
    const res = runCodex(command);
    expect(res.status, `expected prose to pass for ${_label}; stderr=${res.stderr}`).toBe(0);
  });

  it.each([
    `${words.table} maybe_a_table`,
    `${words.database} maybe_a_database`,
    `${words.trimRows} maybe_a_table`,
    `${words.removeRows} maybe_a_table`,
  ])('BLOCKS ambiguous keyword-plus-identifier shape: %s', (command) => {
    expect(runCodex(command).status).toBe(2);
  });
});
