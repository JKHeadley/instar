/**
 * Tests for unanswered message detection in the hooks agents really run:
 * - compaction-recovery.sh (post-compaction context injection)
 * - telegram-topic-context.sh (per-message UserPromptSubmit hook)
 *
 * The core algorithm: walk through messages in order, tracking consecutive
 * user messages without agent responses. Whatever is left pending at the
 * end are the unanswered messages.
 *
 * Each case runs the hook PostUpdateMigrator installs, with a stand-in `curl`
 * that answers with the case's conversation, and reads the block it prints.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const TOPIC = 776;

interface Message { text: string; fromUser: boolean; timestamp: string }

/** A conversation, one message a minute. */
function conversation(...lines: Array<['user' | 'agent', string]>): Message[] {
  return lines.map(([who, text], i) => ({
    text, fromUser: who === 'user', timestamp: `2026-03-07T01:${String(i).padStart(2, '0')}:00Z`,
  }));
}

describe('Unanswered message detection', () => {
  let dir: string;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unanswered-'));
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir);
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'test-agent', port: 19999, authToken: 'test-token' }));
    // Every other request fails, as on a server without that route.
    writeStandInScript(path.join(dir, 'bin', 'curl'), [
      '#!/bin/bash',
      'case "$*" in',
      '  */health*) printf 200 ;;',
      `  */topic/${TOPIC}/prompt-context*) cat "${dir}/prompt-context.json"; printf '\\n200' ;;`,
      `  */topic/context/${TOPIC}*) cat "${dir}/topic-context.json" ;;`,
      '  *) exit 22 ;;',
      'esac',
      '',
    ].join('\n'));
    const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 19999, hasTelegram: true, projectName: 'test-agent' });
    for (const hook of ['telegram-topic-context', 'compaction-recovery'] as const) {
      fs.writeFileSync(path.join(dir, `${hook}.sh`), migrator.getHookContent(hook));
    }
  });

  afterAll(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/telegram-unanswered-detection.test.ts' });
  });

  /** The hook's output, and the messages it reports as unanswered. */
  function run(hook: string, messages: Message[]): { output: string; unanswered: string[] } {
    fs.writeFileSync(path.join(dir, 'prompt-context.json'), JSON.stringify({ schema: 'prompt-context/1', mode: 'full', briefing: '', messages, unanswered: [] }));
    fs.writeFileSync(path.join(dir, 'topic-context.json'), JSON.stringify({ totalMessages: messages.length, topicName: 'Test', summary: '', recentMessages: messages }));
    const { stdout } = spawnSync('bash', [path.join(dir, `${hook}.sh`)], {
      cwd: dir,
      input: JSON.stringify({ prompt: `[telegram:${TOPIC}] Continue the work` }),
      encoding: 'utf-8',
      timeout: waitDeadlineMs(20_000),
      env: {
        ...process.env,
        PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH ?? ''}`,
        CLAUDE_PROJECT_DIR: dir,
        INSTAR_AGENT_HOME: dir,
        INSTAR_AUTH_TOKEN: 'test-token',
        INSTAR_AGENT_ID: 'test-agent',
        INSTAR_FRAMEWORK: 'claude-code',
        INSTAR_SESSION_ID: '',
        INSTAR_TELEGRAM_TOPIC: String(TOPIC),
        CB_PACKET_OK: '',
      },
    });
    const block = stdout.split(/^.*UNANSWERED MESSAGE\(S\) FROM USER.*\n/m)[1] ?? '';
    const unanswered = block.split('\n\n')[0].split('\n').filter(Boolean).map(line => line.replace(/^ {2}\[[^\]]*\] "(.*)"$/, '$1'));
    return { output: stdout, unanswered };
  }

  describe.each(['telegram-topic-context', 'compaction-recovery'])('%s.sh', (hook) => {
    it.each<[string, Message[], string[]]>([
      ['nothing when the agent answered every message, also a run of several', conversation(
        ['user', 'First question'], ['agent', 'Answer to first'],
        ['user', 'Scope seems wrong'], ['user', 'Hello?'], ['agent', 'Let me fix the scope'],
      ), []],
      ['every message of the last run, not just the newest (the original bug scenario)', conversation(
        ['user', 'Can you build the export?'], ['agent', 'Done, the export is built.'], ['agent', 'The build passes.'],
        ['user', 'I meant the import, not the export'], ['user', 'Hello, please respond here'],
      ), ['I meant the import, not the export', 'Hello, please respond here']],
      ['the one message after the last answer', conversation(
        ['user', 'First question'], ['agent', 'Answer to first'], ['user', 'And the second?'],
      ), ['And the second?']],
      ['all messages when the agent never answered', conversation(
        ['user', 'First'], ['user', 'Second'], ['user', 'Third'],
      ), ['First', 'Second', 'Third']],
      ['no empty messages', conversation(
        ['agent', 'Agent said something'], ['user', ''], ['user', '  '],
      ), []],
    ])('reports %s', (_name, messages, expected) => {
      const { output, unanswered } = run(hook, messages);
      expect(output).toContain(`${messages[0].fromUser ? 'User' : 'Agent'}: ${messages[0].text}`); // the history arrived
      expect(unanswered).toEqual(expected);
    });

    it('reports nothing for a conversation without messages', () => {
      const { output, unanswered } = run(hook, []);
      expect(output).toContain(hook === 'compaction-recovery' ? 'IDENTITY RECOVERY' : 'CURRENT TIME'); // the hook ran
      expect(unanswered).toEqual([]);
    });
  });
});
