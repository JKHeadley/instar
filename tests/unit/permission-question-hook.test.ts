/**
 * The PermissionRequest hook as an agent gets it: written to disk and run as a program. It answers one question, a
 * shell command that Claude Code could not read in a session that skips prompts, with what the guard beside it says.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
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
  // A stand-in guard: the invented command names what it does with it.
  fs.writeFileSync(path.join(hooks, 'dangerous-command-guard.sh'), [
    'IN=$(cat)',
    'case "$IN" in',
    '  *refused-words*) echo "BLOCKED: invented" >&2; exit 2;;',
    `  *check-words*) echo '{"decision":"approve","additionalContext":"=== SELF-VERIFICATION REQUIRED ==="}';;`,
    '  *spoken-words*) echo "";;',
    '  *warned-words*) echo "invented warning" >&2;;',
    '  *split-words*✓*) ;;',
    '  *split-words*) exit 7;;',
    '  *broken-words*) exit 7;;',
    'esac',
    'exit 0',
  ].join('\n'));
});
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'permission-question-hook.test' }));

/** Runs the hook on this input; with `keepOpen` the input never ends, so only its own timer can decide. */
function run(input: string | Buffer[], keepOpen = false, file = script): Promise<{ out: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ out, code }));
    const pieces = typeof input === 'string' ? [input] : input;
    child.stdin.write(pieces[0]);
    // Further pieces come later, so that the hook reads them on their own.
    if (pieces[1]) setTimeout(() => child.stdin.end(pieces[1]), 300);
    else if (!keepOpen) child.stdin.end();
  });
}

const unread = { session_id: 'case-1', hook_event_name: 'PermissionRequest', tool_name: 'Bash', permission_mode: 'bypassPermissions', tool_input: { command: 'invented words' }, permission_suggestions: [] as unknown[] };
const YES = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } };
const NO = {
  hookSpecificOutput: {
    hookEventName: 'PermissionRequest',
    decision: { behavior: 'deny', message: 'I couldn’t verify this command, so leave it stopped and describe the intended action and exact target in plain language for review.' },
  },
};

describe('the hook for permission questions', () => {
  const log = () => {
    const file = path.join(dir, 'logs', 'permission-prompt-resolver.jsonl');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean) : [];
  };
  const asks = (command: unknown, id: string) => JSON.stringify({ ...unread, session_id: id, tool_input: { command } });

  it('says yes to a command that could not be read when the guard has nothing against it', async () => {
    const [ended, open] = await Promise.all([run(asks('invented words', 'yes-1')), run(asks('invented words', 'yes-2'), true)]);
    // One JSON document each: a second answer behind the first would make the whole output unreadable.
    for (const { out, code } of [ended, open]) {
      expect(JSON.parse(out)).toEqual(YES);
      expect(code).toBe(0);
    }
    // One line for each answer: enough to find the case in the conversation again, and never the command.
    const lines = log().map((l) => JSON.parse(l)).filter((l) => l.sessionId.startsWith('yes-'));
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toMatchObject({ outcome: 'allowed', choices: 'once yes, once no', answer: 'yes', reason: 'guard passed', ts: expect.any(Number) });
    expect(log().join()).not.toContain('invented words');
  }, 20_000);

  it('keeps the no when the guard refuses, asks for a check first, or gives no clear answer', async () => {
    const cases: Array<[unknown, string]> = [
      ['refused-words', 'guard refused'],
      ['check-words', 'guard asks for a check first'],
      ['spoken-words', 'guard said something unknown'],
      ['warned-words', 'guard said something unknown'],
      ['broken-words', 'guard failed'],
      ['  ', 'no command to check'],
      [undefined, 'no command to check'],
    ];
    const results = await Promise.all(cases.map(([command], i) => run(asks(command, `no-${i}`))));
    for (const [i, { out, code }] of results.entries()) expect({ i, out: JSON.parse(out), code }).toEqual({ i, out: NO, code: 0 });
    const reasons = Object.fromEntries(log().map((l) => JSON.parse(l)).map((l) => [l.sessionId, `${l.answer}: ${l.reason}`]));
    for (const [i, [, reason]] of cases.entries()) expect(reasons[`no-${i}`]).toBe(`no: ${reason}`);
    expect(log().join()).not.toMatch(/-words|BLOCKED|invented/);
  }, 20_000);

  it('gives the guard the same text when a character arrives in two pieces', async () => {
    const input = Buffer.from(asks('split-words ✓', 'split'));
    const cut = input.indexOf(Buffer.from('✓')) + 1;
    expect(JSON.parse((await run([input.subarray(0, cut), input.subarray(cut)])).out)).toEqual(YES);
  }, 20_000);

  it('keeps the no when the guard does not take the whole command', async () => {
    const deaf = path.join(dir, 'deaf', 'hook.js');
    fs.mkdirSync(path.dirname(deaf));
    fs.copyFileSync(script, deaf);
    fs.writeFileSync(path.join(dir, 'deaf', 'dangerous-command-guard.sh'), 'exec 0<&-\nsleep 0.3\nexit 0\n');
    expect(JSON.parse((await run(asks('invented '.repeat(100_000), 'deaf'), false, deaf)).out)).toEqual(NO);
  }, 20_000);

  it('keeps the no when there is no guard', async () => {
    const alone = path.join(dir, 'alone', 'hook.js');
    fs.mkdirSync(path.dirname(alone));
    fs.copyFileSync(script, alone);
    expect(JSON.parse((await run(asks('invented words', 'alone'), false, alone)).out)).toEqual(NO);
  }, 20_000);

  it('leaves a fingerprint of the exact command, with the answer, where only this computer has it, and never the command', async () => {
    const folder = path.join(dir, '.instar', 'state', 'machine-local');
    const file = path.join(folder, 'unread-commands.jsonl');
    const clear = () => SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'permission-question-hook.test' });
    clear();
    const free = 'invented words\n\t"zwölf” 🌲 $(more)\n';
    const whole = Buffer.from(asks(free, 'print-yes'), 'utf8');
    // The cut goes through the middle of the tree: pieces read one by one would give other letters and another fingerprint.
    const cut = whole.indexOf(Buffer.from('🌲', 'utf8')) + 2;
    const inputs = [[whole.subarray(0, cut), whole.subarray(cut)], asks('refused-words 🌲', 'print-no'), asks(undefined, 'print-none'), JSON.stringify({ ...unread, permission_mode: 'default' })];
    const answers: string[] = [];
    for (const input of inputs) answers.push((await run(input)).out);
    expect(answers.map((out) => out && JSON.parse(out))).toEqual([YES, NO, NO, '']);
    expect(fs.existsSync(file)).toBe(true);
    const print = (command: string) => ({ sha256: createHash('sha256').update(command, 'utf8').digest('hex'), bytes: Buffer.byteLength(command, 'utf8') });
    // A question without a command and one that stays undecided leave no line.
    expect(fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l))).toEqual([
      { ts: expect.any(Number), sessionId: 'print-yes', answer: 'yes', reason: 'guard passed', ...print(free) },
      { ts: expect.any(Number), sessionId: 'print-no', answer: 'no', reason: 'guard refused', ...print('refused-words 🌲') },
    ]);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);

    // Beyond its limit the file starts anew: the next line stands in the new file, and all from before in the older one.
    fs.appendFileSync(file, `${' '.repeat(262_144)}\n`);
    const before = fs.readFileSync(file, 'utf8');
    await run(asks('invented words', 'print-3'));
    expect(fs.readdirSync(folder).sort()).toEqual(['unread-commands.jsonl', 'unread-commands.jsonl.older']);
    expect(fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).sessionId)).toEqual(['print-3']);
    expect(fs.readFileSync(`${file}.older`, 'utf8')).toBe(before);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);

    // A place that cannot be written changes neither answer.
    clear();
    fs.writeFileSync(folder, 'no folder');
    const [yes, no] = await Promise.all([run(asks('invented words', 'print-5')), run(asks('refused-words', 'print-6'))]);
    expect([JSON.parse(yes.out), yes.code, JSON.parse(no.out), no.code]).toEqual([YES, 0, NO, 0]);
    expect(fs.readFileSync(folder, 'utf8')).toBe('no folder');
  }, 20_000);

  it('leaves every other question undecided', async () => {
    const before = log().length;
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
    expect(log()).toHaveLength(before);
  }, 20_000);
});
