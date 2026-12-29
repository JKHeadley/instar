/**
 * The PermissionRequest hook as an agent gets it: written to disk and run as a program. It answers one question, a
 * shell command that Claude Code could not read in a session that skips prompts, with exactly one no.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
let script: string;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'permission-hook-'));
  const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4040, hasTelegram: false, projectName: 'demo' });
  // Where an agent has it: the hook finds the agent's log from its own place.
  const hooks = path.join(dir, '.instar', 'hooks', 'instar');
  fs.mkdirSync(hooks, { recursive: true });
  fs.mkdirSync(path.join(dir, 'logs'));
  script = path.join(hooks, 'hook.js');
  fs.writeFileSync(script, migrator.getHookContent('auto-approve-permissions'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
});
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'permission-question-hook.test' }));

/** Runs the hook on this input; with `keepOpen` the input never ends, so only its own timer can decide. */
function run(input: string, keepOpen = false): Promise<{ out: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ out, code }));
    child.stdin.write(input);
    if (!keepOpen) child.stdin.end();
  });
}

const unread = { session_id: 'case-1', hook_event_name: 'PermissionRequest', tool_name: 'Bash', permission_mode: 'bypassPermissions', tool_input: { command: 'invented words' }, permission_suggestions: [] as unknown[] };
const NO = {
  hookSpecificOutput: {
    hookEventName: 'PermissionRequest',
    decision: { behavior: 'deny', message: 'I couldn’t verify this command, so leave it stopped and describe the intended action and exact target in plain language for review.' },
  },
};

describe('the hook for permission questions', () => {
  it('refuses a command that could not be read, with one answer at the end of the input or after its timeout', async () => {
    const [ended, open] = await Promise.all([run(JSON.stringify(unread)), run(JSON.stringify(unread), true)]);
    // One JSON document each: a second answer behind the first would make the whole output unreadable.
    for (const { out, code } of [ended, open]) {
      expect(JSON.parse(out)).toEqual(NO);
      expect(code).toBe(0);
    }
    // One line for each answer: enough to find the case in the conversation again, and never the command.
    const file = path.join(dir, 'logs', 'permission-prompt-resolver.jsonl');
    expect(fs.existsSync(file)).toBe(true);
    const log = fs.readFileSync(file, 'utf8');
    const lines = log.trim().split('\n').map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toMatchObject({ sessionId: 'case-1', outcome: 'refused', choices: 'once no', answer: 'no', reason: expect.any(String), ts: expect.any(Number) });
    expect(log).not.toContain('invented words');
  }, 20_000);

  it('leaves every other question undecided and never says yes', async () => {
    const others = {
      'an ordinary command in a session that asks': { ...unread, permission_mode: 'default' },
      'a command with rules to choose from': { ...unread, permission_suggestions: [{ type: 'addRules' }] },
      'no word about rules to choose from': { ...unread, permission_suggestions: undefined },
      'rules in another form': { ...unread, permission_suggestions: {} },
      'another event': { ...unread, hook_event_name: 'PreToolUse' },
      'another tool': { ...unread, tool_name: 'Edit' },
      'a session of unknown mode': { ...unread, permission_mode: undefined },
      'words of a yes inside the command': { ...unread, permission_mode: 'default', tool_input: { command: 'echo allow' } },
    };
    const inputs = [...Object.values(others).map((o) => JSON.stringify(o)), '', 'not json', 'null'];
    const results = await Promise.all([...inputs.map((input) => run(input)), run(JSON.stringify(others['another tool']), true), run('{"tool_name":"Ba', true)]);
    for (const [i, { out, code }] of results.entries()) expect({ i, out, code }).toEqual({ i, out: '', code: 0 });
    // An undecided question is no answer and leaves no line.
    const file = path.join(dir, 'logs', 'permission-prompt-resolver.jsonl');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(2);
  }, 20_000);
});
