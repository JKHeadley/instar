/**
 * URL_PROVENANCE credits a link that appeared in this session's TOOL OUTPUT.
 *
 * The check's stated test is "it appeared in actual tool output in THIS session",
 * but it decided by a fixed host list only, so a true link read from a record (and
 * fetched) earlier in the session was refused, and the link was dropped from an ask
 * to the owner (13 Dec 2026). The grounding hook now passes Claude Code's transcript
 * path (from the hook event on stdin) to the check, which credits a link found
 * verbatim in a tool result.
 *
 * Both sides of the boundary are pinned:
 *  - credited: the exact link in a tool result (trailing sentence punctuation ignored);
 *  - still refused: a made-up domain; a link only in the agent's own text; a link only
 *    in a helper agent's report; a link only quoted back by an earlier URL_PROVENANCE
 *    refusal; a link that is only the start of a longer link in tool output; no
 *    transcript; an unreadable transcript; a credit pass that fails (fail closed).
 * The check still makes no network call (convergence-check-url-resolves.test.ts).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CHECK = path.resolve(__dirname, '../../src/templates/scripts/convergence-check.sh');
const HOOK_TEMPLATE = path.resolve(__dirname, '../../src/templates/hooks/grounding-before-messaging.sh');

const SHOP = 'https://shop.example-store.com/p/123?ref=a';
const LONG = 'https://long.example-store.com/item/77/details';

let dir: string;

function writeTranscript(extra: unknown[] = []): string {
  const rows = [
    { type: 'assistant', message: { content: [
      { type: 'text', text: 'perhaps https://only-in-my-own-text.example/a' },
      { type: 'tool_use', id: 't1', name: 'Bash' },
      { type: 'tool_use', id: 't2', name: 'Agent' },
      { type: 'tool_use', id: 't3', name: 'Bash' },
      { type: 'tool_use', id: 't4', name: 'Read' },
      { type: 'tool_use', id: 't5', name: 'WebFetch' },
      { type: 'tool_use', id: 't6', name: 'Bash' },
      { type: 'tool_use', id: 't7', name: 'Bash' },
    ] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: `the record says buy at ${SHOP}.` }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't2', content: [{ type: 'text', text: 'helper found https://helper-said.example/x' }] }] } },
    // A refusal split over two blocks: the marker in one, the link in the next.
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't3', content: [
      { type: 'text', text: 'URL_PROVENANCE: Your message contains URLs with unfamiliar domains:' },
      { type: 'text', text: 'https://quoted-back.example/q' },
    ] }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't4', content: [{ type: 'text', text: `see ${LONG}` }] }] } },
    // A failed lookup that quotes the guessed link.
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't5', is_error: true, content: 'Request failed: https://guessed-and-failed.example/p returned 404' }] } },
    // A result whose tool call is not in the transcript.
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'orphan', content: 'https://no-parent-call.example/z' }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't6', content: 'listed: https://bang.example-store.com/item!' }] } },
    ...extra,
  ];
  const p = path.join(dir, 'transcript.jsonl');
  fs.writeFileSync(p, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return p;
}

function check(message: string, transcript?: string, extraPath?: string): string {
  const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: path.join(dir, 'project') };
  delete env.VITEST;
  if (transcript !== undefined) env.CONVERGENCE_TRANSCRIPT_PATH = transcript;
  if (extraPath) env.PATH = `${extraPath}:${process.env.PATH}`;
  try {
    return execFileSync('bash', [CHECK], { input: message, env, encoding: 'utf-8' });
  } catch (err: unknown) {
    return (err as { stdout?: string }).stdout ?? '';
  }
}

/** The links the URL_PROVENANCE finding lists (empty when there is no finding). */
function flagged(out: string): string[] {
  const m = out.match(/URL_PROVENANCE:[^\n]*/);
  if (!m) return [];
  return (m[0].match(/https?:\/\/[^\s\\]+/g) ?? []);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-url-credit-'));
  fs.mkdirSync(path.join(dir, 'project'));
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'convergence-check-url-tool-output-credit.test:cleanup' });
});

describe('URL_PROVENANCE credits a link from this session\'s tool output', () => {
  it('credits the exact link found in a tool result (trailing full stop ignored)', () => {
    const t = writeTranscript();
    expect(flagged(check(`Buy it here: ${SHOP}.`, t))).toEqual([]);
  });

  it('still refuses a made-up domain, and only that one when mixed with a credited link', () => {
    const t = writeTranscript();
    expect(flagged(check('See https://deepsignal.xyz/report', t))).toEqual(['https://deepsignal.xyz/report']);
    expect(flagged(check(`Buy ${SHOP} or https://deepsignal.xyz/report`, t))).toEqual(['https://deepsignal.xyz/report']);
  });

  it('does not credit a link that is only in the agent\'s own text', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://only-in-my-own-text.example/a', t))).toEqual(['https://only-in-my-own-text.example/a']);
  });

  it('does not credit a link that only a helper agent reported', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://helper-said.example/x', t))).toEqual(['https://helper-said.example/x']);
  });

  it('does not credit a link quoted back by a refusal, even when the marker and the link are in separate blocks', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://quoted-back.example/q', t))).toEqual(['https://quoted-back.example/q']);
  });

  it('does not credit a link that only a failed tool result quoted', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://guessed-and-failed.example/p', t))).toEqual(['https://guessed-and-failed.example/p']);
  });

  it('does not credit a result with no matching tool call', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://no-parent-call.example/z', t))).toEqual(['https://no-parent-call.example/z']);
  });

  it('does not credit a link that is only the start of a longer link in tool output', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://long.example-store.com/item/77', t))).toEqual(['https://long.example-store.com/item/77']);
    // Control: the full link, from a result with a real parent call, is credited.
    expect(flagged(check(`Go to ${LONG}`, t))).toEqual([]);
  });

  it('keeps meaningful punctuation: a link ending in "!" in tool output does not credit the shorter link', () => {
    const t = writeTranscript();
    expect(flagged(check('Go to https://bang.example-store.com/item now', t))).toEqual(['https://bang.example-store.com/item']);
    expect(flagged(check('Go to https://bang.example-store.com/item! now', t))).toEqual([]);
  });

  it('credits a link from the middle column of a comma-separated table, whole and not in part', () => {
    const t = writeTranscript([
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'comma', name: 'mcp__chat__read_channel' }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'comma', content: 'when,where,link,who,text\n1797,C01,https://table.example-store.com/item/p179,alice,hello there' }] } },
    ]);
    expect(flagged(check('Open https://table.example-store.com/item/p179 now', t))).toEqual([]);
    expect(flagged(check('Open https://table.example-store.com/item/p17 now', t))).toEqual(['https://table.example-store.com/item/p17']);
  });

  it('keeps meaningful punctuation the other way: a message link ending in "!" is not credited by the shorter link', () => {
    const t = writeTranscript([
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'r1', name: 'Read' }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'r1', content: 'https://fixture.example/item' }] } },
    ]);
    expect(flagged(check('See [it](https://fixture.example/item!) now', t))).toContain('https://fixture.example/item!');
    expect(flagged(check('See https://fixture.example/item now', t))).toEqual([]);
  });

  it('requires a real id on both sides and a named tool', () => {
    const t = writeTranscript([
      // Both ids missing: must not match each other.
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', content: 'https://no-ids.example/a' }] } },
      // Empty ids.
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: '', name: 'Bash' }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: '', content: 'https://empty-ids.example/b' }] } },
      // Matching id, but the tool call has no name.
      { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'u1' }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'u1', content: 'https://unnamed-tool.example/c' }] } },
    ]);
    expect(flagged(check('Go https://no-ids.example/a', t))).toEqual(['https://no-ids.example/a']);
    expect(flagged(check('Go https://empty-ids.example/b', t))).toEqual(['https://empty-ids.example/b']);
    expect(flagged(check('Go https://unnamed-tool.example/c', t))).toEqual(['https://unnamed-tool.example/c']);
  });

  it('fails closed when the scan fails after an apparent match', () => {
    // The shop link matches first; a later malformed row (its message is a list,
    // not an object) makes the scan fail, so no partial credit may survive.
    const t = writeTranscript([
      { type: 'user', message: ['tool_result', 'malformed'] },
    ]);
    expect(flagged(check(`Buy ${SHOP}`, t))).toEqual([SHOP]);
  });

  it('behaves as before with no transcript, or one that cannot be read', () => {
    expect(flagged(check(`Buy ${SHOP}`))).toEqual([SHOP]);
    expect(flagged(check(`Buy ${SHOP}`, ''))).toEqual([SHOP]);
    expect(flagged(check(`Buy ${SHOP}`, path.join(dir, 'missing.jsonl')))).toEqual([SHOP]);
  });

  it('fails closed when the credit pass cannot run', () => {
    const t = writeTranscript();
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    writeStandInScript(path.join(bin, 'python3'), '#!/bin/bash\nexit 1\n');
    expect(check(`Buy ${SHOP}`, t, bin)).toContain(SHOP);
  });
});

describe.each([
  ['src/templates copy', () => fs.readFileSync(HOOK_TEMPLATE, 'utf-8')],
  ['PostUpdateMigrator deployed copy', () => {
    const migrator = new PostUpdateMigrator({ projectDir: '/tmp', stateDir: '/tmp/.instar', port: 4040 } as any);
    return (migrator as unknown as { getGroundingBeforeMessaging(): string }).getGroundingBeforeMessaging();
  }],
])('grounding hook hands the transcript path to the check — %s', (_label, getSource) => {
  function runHook(link: string, event: Record<string, unknown> | null): number {
    const project = path.join(dir, 'project');
    fs.mkdirSync(path.join(project, '.instar', 'scripts'), { recursive: true });
    fs.copyFileSync(CHECK, path.join(project, '.instar', 'scripts', 'convergence-check.sh'));
    const hook = path.join(dir, 'hook.sh');
    fs.writeFileSync(hook, getSource(), { mode: 0o755 });
    const command = `cat <<EOF | .instar/scripts/telegram-reply.sh 1\nBuy at ${link}\nEOF`;
    const env: NodeJS.ProcessEnv = { ...process.env, CLAUDE_PROJECT_DIR: project };
    delete env.VITEST;
    const input = event ? JSON.stringify({ ...event, tool_input: { command } }) : '';
    try {
      execFileSync('bash', [hook, command], { input, env, encoding: 'utf-8' });
      return 0;
    } catch (err: unknown) {
      return (err as { status: number }).status;
    }
  }

  it('a link from tool output passes; a made-up one is still blocked', () => {
    const t = writeTranscript();
    expect(runHook(SHOP, { transcript_path: t })).toBe(0);
    expect(runHook('https://deepsignal.xyz/r', { transcript_path: t })).toBe(2);
  });

  it('with no hook event on stdin the check refuses as before', () => {
    expect(runHook(SHOP, null)).toBe(2);
  });
});
