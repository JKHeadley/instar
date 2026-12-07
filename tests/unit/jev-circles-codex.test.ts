/**
 * jev-circles-shadow — Codex parity (CMT-2299).
 *
 * The circling watcher read only Claude Code transcripts, so every Codex
 * session was skipped as `no-transcript` (905 of 949 such skips on the Studio
 * were Codex thread ids). These tests pin: the Codex rollout path shape the
 * hook really reports, the Codex rollout record format (code-mode `exec`,
 * `function_call`, their outputs, assistant notes), a Codex session reaching a
 * real check, and the scrubbed excerpt kept for would-nudges only.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  JevCirclesShadow,
  buildJevCirclesShadow,
  buildActions,
  isSessionTranscriptPath,
  CIRCLES_COOLDOWN_MS,
  EXCERPT_FILE_MAX_BYTES,
} from '../../src/core/JevCirclesShadow.js';

// A Codex thread id (UUID v7) and the rollout path shape a Studio PostToolUse hook reported.
const SID = '01a239df-3821-7281-bd9b-b5144de66314';
const ROLLOUT = `/Users/x/.codex-followme-codex-a/sessions/2026/12/02/rollout-2026-12-02T19-07-39-${SID}.jsonl`;

let n = 0;
const item = (payload: Record<string, unknown>) => JSON.stringify({ timestamp: '2026-12-02T19:08:00.000Z', type: 'response_item', payload });

function say(text: string): string {
  return item({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] });
}
/** A code-mode `exec` call and its output, as Codex writes them. */
function exec(code: string, output: string): string[] {
  const call_id = `call_${++n}`;
  return [
    item({ type: 'custom_tool_call', status: 'completed', call_id, name: 'exec', input: code }),
    item({ type: 'custom_tool_call_output', call_id, output: [{ type: 'input_text', text: 'Script completed\nWall time 0.1 seconds\nOutput:\n' }, { type: 'input_text', text: output }] }),
  ];
}
function shell(cmd: string, exitCode: number, out: string): string[] {
  return exec(
    `const r = await tools.exec_command({cmd:${JSON.stringify(cmd)},max_output_tokens:2000});\ntext(r.output);\n`,
    JSON.stringify({ chunk_id: 'c', wall_time_seconds: 0.2, exit_code: exitCode, original_token_count: 5, output: out }),
  );
}
function fcall(name: string, args: Record<string, unknown>, output: string): string[] {
  const call_id = `call_${++n}`;
  return [
    item({ type: 'function_call', name, arguments: JSON.stringify(args), call_id }),
    item({ type: 'function_call_output', call_id, output }),
  ];
}

/** A Codex session patching the same file and failing the same test, over and over. */
function codexLoop(pairs: number): string {
  const lines: string[] = [JSON.stringify({ type: 'session_meta', payload: { id: SID } })];
  for (let i = 0; i < pairs; i++) {
    lines.push(say('Trying the parser fix again.'));
    lines.push(...exec('const p = "*** Begin Patch\\n*** Update File: src/parser.ts\\n@@\\n-a\\n+b\\n*** End Patch";\nawait tools.apply_patch(p);\n', 'Success. Updated the following files:\nM src/parser.ts'));
    lines.push(...shell('npm test -- parser', 1, 'FAIL parser.test.ts > parses dates'));
  }
  return lines.join('\n') + '\n';
}

describe('isSessionTranscriptPath — Codex rollout files', () => {
  it('accepts the rollout path a Codex hook reports, under any .codex* home', () => {
    expect(isSessionTranscriptPath(ROLLOUT, SID)).toBe(true);
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/11/29/rollout-2026-11-29T01-58-06-${SID}.jsonl`, SID)).toBe(true);
  });
  it('rejects anything that is not that session\'s own rollout file', () => {
    const other = '01a239df-3821-7281-bd9b-b5144de66315';
    expect(isSessionTranscriptPath(ROLLOUT, other)).toBe(false); // another session's file
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/12/02/${SID}.jsonl`, SID)).toBe(false); // not a rollout-* name
    expect(isSessionTranscriptPath(`/h/.codex/archive/2026/12/02/rollout-x-${SID}.jsonl`, SID)).toBe(false); // not under sessions
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/xx/02/rollout-x-${SID}.jsonl`, SID)).toBe(false); // not a date
    expect(isSessionTranscriptPath(`/h/work/sessions/2026/12/02/rollout-x-${SID}.jsonl`, SID)).toBe(false); // not a .codex* home
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/12/rollout-x-${SID}.jsonl`, SID)).toBe(false); // wrong depth
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/12/02/../../../../etc/rollout-x-${SID}.jsonl`, SID)).toBe(false);
    expect(isSessionTranscriptPath(`.codex/sessions/2026/12/02/rollout-x-${SID}.jsonl`, SID)).toBe(false); // relative
    expect(isSessionTranscriptPath(`/h/.codex/sessions/2026/12/02/rollout-x-${SID}.jsonl.bak`, SID)).toBe(false);
  });
});

describe('buildActions — Codex rollout records', () => {
  it('shows a code-mode shell command as Bash, a non-zero exit as ERROR, and the note before it', () => {
    const acts = buildActions([say('Run the parser tests.'), ...shell('npm test -- parser', 1, 'FAIL parser.test.ts')].join('\n'));
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ head: 'Bash: npm test -- parser', flag: 'ERROR', note: 'Run the parser tests.' });
    expect(acts[0].tail).toContain('FAIL parser.test.ts');
  });

  it('a zero exit with clean output is ok; an error word in shell output is ERROR, as for Claude Bash', () => {
    expect(buildActions(shell('ls', 0, 'a b c').join('\n'))[0].flag).toBe('ok');
    expect(buildActions(shell('cat x', 0, 'cat: x: No such file or directory').join('\n'))[0].flag).toBe('ERROR');
  });

  it('a failing command with a long output is still ERROR (the exit code comes before the output)', () => {
    expect(buildActions(shell('npm test', 1, 'x'.repeat(5000)).join('\n'))[0].flag).toBe('ERROR');
    expect(buildActions(shell('npm test', 0, 'x'.repeat(5000)).join('\n'))[0].flag).toBe('ok');
  });

  it('unified exec "Process exited with code N" is read as the exit', () => {
    const bad = fcall('exec_command', { cmd: 'pnpm build' }, 'Chunk ID: 1\nProcess exited with code 2\nOutput:\nbuild broke');
    expect(buildActions(bad.join('\n'))[0]).toMatchObject({ head: 'Bash: pnpm build', flag: 'ERROR' });
    const good = fcall('exec_command', { cmd: 'pnpm build' }, 'Chunk ID: 1\nProcess exited with code 0\nOutput:\ndone');
    expect(buildActions(good.join('\n'))[0].flag).toBe('ok');
  });

  it('shows a patch as an Edit of the file it touches', () => {
    const acts = buildActions(codexLoop(1));
    expect(acts.map((a) => a.head)).toEqual(['Edit parser.ts: patch', 'Bash: npm test -- parser']);
    expect(acts[0].flag).toBe('ok');
  });

  it('skips calls that only wait, sleep or read the clock, as Claude TodoWrite is skipped', () => {
    const lines = [
      ...exec('text(await tools.clock__curr_time({}));', '12:00'),
      ...fcall('sleep', { seconds: 30 }, 'slept'),
      ...fcall('wait', { cell_id: '1' }, 'Script running'),
      ...shell('git status', 0, 'clean'),
    ];
    expect(buildActions(lines.join('\n')).map((a) => a.head)).toEqual(['Bash: git status']);
  });

  it('reads function_call shell commands and names other tools by their own name', () => {
    const lines = [
      ...fcall('exec_command', { cmd: 'pnpm build' }, 'Process exited with code 0'),
      ...fcall('shell', { command: ['bash', '-lc', 'echo hi'] }, 'hi'),
      ...fcall('send_message', { to: 'x', text: 'hello' }, 'sent'),
      ...exec('const r = await tools.mcp__threadline__threadline_history({});\ntext(r);', '[]'),
    ];
    expect(buildActions(lines.join('\n')).map((a) => a.head)).toEqual([
      'Bash: pnpm build',
      'Bash: bash -lc echo hi',
      'send_message: {"to": "x", "text": "hello"}',
      expect.stringMatching(/^mcp__threadline__threadline_history: const r = await/),
    ]);
  });

  it('a code-mode script with no tool call is shown as exec', () => {
    expect(buildActions(exec('text(1 + 1);', '2').join('\n'))[0].head).toBe('exec: text(1 + 1);');
  });

  it('scrubs a secret in a Codex command before it reaches the window', () => {
    const acts = buildActions(shell('curl -H "Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345" https://x', 0, 'ok').join('\n'));
    expect(acts[0].head).not.toContain('abcdefghijklmnopqrstuvwxyz012345');
  });

  it('an output whose call is outside the tail is ignored; a Claude transcript still parses the same way', () => {
    const orphan = item({ type: 'custom_tool_call_output', call_id: 'call_gone', output: 'x' });
    expect(buildActions(orphan)).toEqual([]);
    const claude = [
      JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'ls' } }] } }),
      JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'a' }] } }),
    ];
    expect(buildActions(claude.join('\n')).map((a) => a.head)).toEqual(['Bash: ls']);
  });
});

function jev(pCircling: number) {
  const probabilities = { circling: pCircling, converging: 1 - pCircling, polling: 0, normal: 0, cannot_tell: 0 };
  const choice = pCircling >= 0.5 ? 'circling' : 'converging';
  return { ok: true, status: 200, json: async () => ({ model: 'jev-1.13.0', answers: { state: { choice, probabilities } }, usage: { input_tokens: 900 } }) } as unknown as Response;
}

function harness(opts: { pCircling?: number; readTail?: boolean; transcriptPath?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-circles-codex-'));
  const logPath = path.join(dir, 'logs', 'jev-circles-shadow.jsonl');
  let nowMs = Date.parse('2026-12-03T12:00:00Z');
  const fetchImpl = vi.fn(async () => jev(opts.pCircling ?? 0.9));
  const shadow = new JevCirclesShadow({
    getConfig: () => ({ enabled: true }),
    readKey: () => 'k',
    logPath,
    fetchImpl: fetchImpl as never,
    now: () => nowMs,
    ...(opts.readTail === false ? {} : { readTail: async () => ({ text: codexLoop(10), truncated: false }) }),
  });
  const read = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const act = async (k: number) => {
    for (let i = 0; i < k; i++) {
      shadow.observe({ sessionId: SID, transcriptPath: opts.transcriptPath ?? ROLLOUT });
      await shadow.lastCheck;
    }
  };
  return { dir, shadow, fetchImpl, logPath, rows: () => read(logPath), excerpts: () => read(shadow.excerptPath), act, advance: (ms: number) => { nowMs += ms; } };
}

describe('JevCirclesShadow — a Codex session is checked, not skipped', () => {
  it('a Codex session with 15 actions reaches a real check', async () => {
    const h = harness({ pCircling: 0.2 });
    await h.act(5);
    expect(h.fetchImpl).toHaveBeenCalledTimes(1);
    expect(h.rows()).toEqual([expect.objectContaining({ kind: 'check', session: SID, label: 'converging', errorActions: 8 })]);
    const sent = JSON.parse((h.fetchImpl.mock.calls[0] as unknown as [string, { body: string }])[1].body).state as string;
    expect(sent).toContain('Bash: npm test -- parser => ERROR');
    expect(sent).toContain('Edit parser.ts: patch => ok');
  });

  it('reads a real rollout file through the path guard (symlink-resolved)', async () => {
    const h = harness({ pCircling: 0.2, readTail: false });
    const file = path.join(fs.realpathSync(h.dir), '.codex', 'sessions', '2026', '12', '02', `rollout-2026-12-02T19-07-39-${SID}.jsonl`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, codexLoop(10));
    const h2 = harness({ pCircling: 0.2, readTail: false, transcriptPath: file });
    await h2.act(5);
    expect(h2.rows()).toEqual([expect.objectContaining({ kind: 'check', session: SID })]);
  });
});

describe('JevCirclesShadow — would-nudge excerpts', () => {
  it('a would-nudge keeps the scrubbed window in the excerpt file; the main log stays content-free', async () => {
    const h = harness({ pCircling: 0.9 });
    await h.act(5);
    expect(h.rows()[0]).toMatchObject({ kind: 'check', wouldNudge: true });
    expect(fs.readFileSync(h.logPath, 'utf8')).not.toContain('parser');
    const ex = h.excerpts();
    expect(ex).toHaveLength(1);
    expect(ex[0]).toMatchObject({ session: SID, label: 'circling', pCircling: 0.9, ts: h.rows()[0].ts });
    expect(ex[0].window).toContain('Bash: npm test -- parser');
    expect(h.shadow.excerptPath).toBe(path.join(path.dirname(h.logPath), 'jev-circles-excerpts.jsonl'));
  });

  it('a below-threshold check and a cooldown hold write no excerpt', async () => {
    const low = harness({ pCircling: 0.3 });
    await low.act(5);
    expect(low.excerpts()).toEqual([]);
    const h = harness({ pCircling: 0.9 });
    await h.act(5);
    h.advance(CIRCLES_COOLDOWN_MS - 1);
    await h.act(5);
    expect(h.rows().map((r) => r.cooldown ?? false)).toEqual([false, true]);
    expect(h.excerpts()).toHaveLength(1);
  });

  it('the excerpt file stops growing at its cap, and the check row is still written', async () => {
    const h = harness({ pCircling: 0.9 });
    fs.mkdirSync(path.dirname(h.shadow.excerptPath), { recursive: true });
    fs.writeFileSync(h.shadow.excerptPath, '');
    fs.truncateSync(h.shadow.excerptPath, EXCERPT_FILE_MAX_BYTES);
    await h.act(5);
    expect(fs.statSync(h.shadow.excerptPath).size).toBe(EXCERPT_FILE_MAX_BYTES);
    // The check row is written, and the stop is said once in the main log.
    h.advance(CIRCLES_COOLDOWN_MS);
    await h.act(5);
    const rows = h.rows();
    expect(rows.filter((r) => r.kind === 'check' && r.wouldNudge)).toHaveLength(2);
    expect(rows.filter((r) => r.kind === 'skipped' && r.reason === 'excerpt-file-full')).toHaveLength(1);
  });

  it('a row that would cross the cap is not written, so the file never passes it (near-full)', async () => {
    const h = harness({ pCircling: 0.9 });
    fs.mkdirSync(path.dirname(h.shadow.excerptPath), { recursive: true });
    fs.writeFileSync(h.shadow.excerptPath, '');
    fs.truncateSync(h.shadow.excerptPath, EXCERPT_FILE_MAX_BYTES - 10);
    await h.act(5);
    expect(fs.statSync(h.shadow.excerptPath).size).toBe(EXCERPT_FILE_MAX_BYTES - 10);
    expect(h.rows().filter((r) => r.kind === 'skipped' && r.reason === 'excerpt-file-full')).toHaveLength(1);
  });

  it('the excerpt file is readable by its owner only', async () => {
    const h = harness({ pCircling: 0.9 });
    await h.act(5);
    expect(fs.statSync(h.shadow.excerptPath).mode & 0o777).toBe(0o600);
  });

  it('the server build keeps excerpts under the state folder\'s logs, which init ignores in git', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-circles-build-'));
    const s = buildJevCirclesShadow({ readLiveIntelligence: () => ({}), developmentAgent: true, readSecret: () => 'k', stateDir: path.join(dir, '.instar') });
    expect(s.excerptPath).toBe(path.join(dir, '.instar', 'logs', 'jev-circles-excerpts.jsonl'));
  });
});
