/**
 * A word match stores no blocker. The detector hands over ONE ready command, and an
 * entry exists only once that command is run. It carries the MESSAGE, not the shell
 * command that sent it (2026-11-02: every ledger entry was `cat <<'EOF' | <reply
 * script> N` + text, signed links included, and the dashboard printed it verbatim).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { renderReferenceFiles } from '../../src/scaffold/claudeMdLayout.js';
import { blockerText } from '../../dashboard/console/plans-model.js';

let tmpDir: string;
let hookPath: string;
let server: http.Server;
let port = 0;
const posted: Array<{ detectedText: string; origin: string }> = [];

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deferral-blocker-text-'));
  hookPath = path.join(tmpDir, 'deferral-detector.js');
  const migrator = new PostUpdateMigrator({ projectDir: tmpDir, stateDir: path.join(tmpDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'blocker-text' });
  fs.writeFileSync(hookPath, (migrator as unknown as { getHookContent(n: string): string }).getHookContent('deferral-detector'), { mode: 0o755 });
  server = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => { if (req.url === '/blockers') posted.push(JSON.parse(b)); res.end('{}'); });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  port = (server.address() as { port: number }).port;
});

afterAll(() => {
  server.close();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/deferral-detector-blocker-text.test.ts:cleanup' });
});

const env = () => ({ ...process.env, INSTAR_AUTH_TOKEN: 't', INSTAR_SERVER_URL: `http://127.0.0.1:${port}` });

/** Runs the real hook to its end and returns the checklist it shows ('' when it says nothing). */
function runHook(command: string): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn('node', [hookPath], { env: env() });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.on('close', () => resolve(out ? JSON.parse(out).additionalContext : ''));
    child.stdin.end(JSON.stringify({ tool_name: 'Bash', tool_input: { command } }));
  });
}

const reply = ['telegram', 'reply.sh'].join('-');

/** Runs the command the checklist hands over, in a real shell, as an agent would. */
async function recordOnPurpose(checklist: string): Promise<void> {
  const line = checklist.split('\n').filter((l) => l.includes('/blockers'));
  expect(line).toHaveLength(1);
  await promisify(execFile)('/bin/sh', ['-c', line[0].slice(line[0].indexOf('curl '))], { env: env(), cwd: tmpDir });
}

describe('deferral detector: a word match stores nothing', () => {
  it('shows the checklist and posts no blocker; running its command records the message', async () => {
    posted.length = 0;
    const shown = await runHook(`cd /x; cat <<'EOF' | .claude/scripts/${reply} 52075\nI can't reach the laptop. Report: https://h.example/view/1?sig=deadbeef&x=1\nEOF`);
    expect(shown).toContain('Before claiming you cannot do something, verify:');
    expect(posted).toHaveLength(0);
    await recordOnPurpose(shown);
    expect(posted).toEqual([{ detectedText: "I can't reach the laptop. Report: https://h.example/view/1?sig=…&x=1", origin: 'agent' }]);
  });

  it('words with quotes, line breaks and shell signs arrive as written and run nothing', async () => {
    posted.length = 0;
    const text = `I can't open "it's" page.\n'; touch ran; echo ' $(touch ran) \`touch ran\` \\ end`;
    await recordOnPurpose(await runHook(`cat <<'EOF' | .claude/scripts/${reply} 1\n${text}\nEOF`));
    expect(posted.map((p) => p.detectedText)).toEqual([text]);
    expect(fs.existsSync(path.join(tmpDir, 'ran'))).toBe(false);
  });

  it('a command that writes a file mentioning the reply script is no message', async () => {
    expect(await runHook(`cat > notes.md <<'EOF'\nThe ${reply} path: I can't proceed without the release blocker fix.\nEOF`)).toBe('');
  });

  it('with several heredocs, the one piped into the reply script is taken', async () => {
    posted.length = 0;
    await recordOnPurpose(await runHook(`cat > a.txt <<'A'\nnot this one\nA\ncat <<'EOF' | .claude/scripts/${reply} 1\nI cannot reach the Laptop right now.\nEOF`));
    expect(posted.map((p) => p.detectedText)).toEqual(['I cannot reach the Laptop right now.']);
  });
});

describe('what agents read about blockers', () => {
  it('the text an update writes says that the agent records a real obstacle itself', () => {
    const m = new PostUpdateMigrator({ projectDir: tmpDir, stateDir: path.join(tmpDir, '.instar'), port: 4042, hasTelegram: true, projectName: 'blocker-text' });
    const text = [...renderReferenceFiles(m.buildCanonicalClaudeMd()).values()].join('\n');
    expect(text).toContain('YOU record it as a `candidate`');
    expect(text).not.toContain('auto-logged');
  });
});

describe('console blockerText (rows recorded before the hook fix)', () => {
  it('shows the first line of the message, masks signatures, and names a bare command', () => {
    expect(blockerText(`cat <<'EOF' | .claude/scripts/${reply} 52075\n14:10 status: see https://h.example/v?sig=abc&t=1\nmore\nEOF`)).toBe('14:10 status: see https://h.example/v?sig=…&t=1');
    expect(blockerText('cd /a; curl -s -X POST http://localhost:4042/commitments')).toBe('Flagged in a command I ran (no message text)');
    expect(blockerText('We cannot reach the laptop')).toBe('We cannot reach the laptop');
    expect(blockerText('x'.repeat(300))).toHaveLength(220);
    // Names, never ids: a quoted topic number reads as the conversation's name when known.
    expect(blockerText('Request from topic 136110 (cloud server test)', { '136110': 'Cloud VM trial' })).toBe('Request from “Cloud VM trial” (cloud server test)');
    expect(blockerText('Request from topic 999 here', { '136110': 'Cloud VM trial' })).toBe('Request from topic 999 here');
  });
});
