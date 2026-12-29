/**
 * Unit tests — buildTelegramRelayBlock.
 *
 * Phase-gap fix for v1.0.0: every Telegram-spawned session must see the
 * MANDATORY relay instruction inline in its bootstrap, not via a hook
 * that Codex CLI can't run. These tests pin the wording so a future
 * refactor can't silently weaken the block.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ANSWER_PEOPLE, withAnswerPeople } from '../../src/messaging/shared/answerPeople.js';
import { buildTelegramRelayBlock, helperReportsTo } from '../../src/messaging/shared/telegramRelayPrompt.js';

describe('buildTelegramRelayBlock', () => {
  it('emits the MANDATORY directive verbatim for claude-code', () => {
    const block = buildTelegramRelayBlock({ topicId: 9984, framework: 'claude-code' });
    expect(block).toContain('--- Telegram Relay (MANDATORY) ---');
    expect(block).toContain('You MUST run this exact bash command');
  });

  it('emits the MANDATORY directive verbatim for codex-cli', () => {
    const block = buildTelegramRelayBlock({ topicId: 9984, framework: 'codex-cli' });
    expect(block).toContain('--- Telegram Relay (MANDATORY) ---');
    expect(block).toContain('You MUST run this exact bash command');
  });

  it('includes the relay command with the topic id', () => {
    const block = buildTelegramRelayBlock({ topicId: 2525, framework: 'codex-cli' });
    expect(block).toContain("cat <<'EOF' | .claude/scripts/telegram-reply.sh 2525");
    expect(block).toMatch(/EOF\s*$/m);
  });

  it('honors a custom relay script path', () => {
    const block = buildTelegramRelayBlock({
      topicId: 1,
      framework: 'codex-cli',
      relayScriptPath: '.instar/scripts/telegram-reply.sh',
    });
    expect(block).toContain('.instar/scripts/telegram-reply.sh 1');
    expect(block).not.toContain('.claude/scripts/telegram-reply.sh');
  });

  it('instructs the agent to strip the [telegram:N] prefix', () => {
    const block = buildTelegramRelayBlock({ topicId: 42, framework: 'claude-code' });
    expect(block).toContain('Strip the [telegram:42] prefix');
  });

  it('warns about sentinel fallback so the agent understands stakes', () => {
    const block = buildTelegramRelayBlock({ topicId: 1, framework: 'codex-cli' });
    expect(block.toLowerCase()).toContain('sentinel');
  });

  it('demands an ACK before the long reply', () => {
    const block = buildTelegramRelayBlock({ topicId: 1, framework: 'codex-cli' });
    expect(block).toContain('Send a short ACK first');
  });

  it('names the listed session only for the listed conversation, and never a name that is no session name', () => {
    const list = { '4711': 'example-project', '4712': 'two words; $(id)', '4713': 7 };
    expect(helperReportsTo(list, 4711)).toBe('example-project');
    for (const topic of [4712, 4713, 4714, 'constructor']) expect(helperReportsTo(list, topic)).toBeUndefined();
    for (const broken of [undefined, null, 'x', [], 5]) expect(helperReportsTo(broken, 4711)).toBeUndefined();
  });
});

describe('what a session is told to send to a person', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf-8');
  /** Each file that tells a session how to answer, and in how many places it does. */
  const PLACES: Record<string, number> = {
    '.claude/skills/setup-wizard/SKILL.md': 1,
    'src/commands/init.ts': 2,
    'src/commands/server.ts': 6,
    'src/core/IdentityRenderer.ts': 1,
    'src/core/PostUpdateMigrator.ts': 3,
    'src/core/appInboundDispatch.ts': 2,
    'src/messaging/shared/telegramRelayPrompt.ts': 2,
    'src/scaffold/templates.ts': 3,
    'src/templates/hooks/compaction-recovery.sh': 1,
    'src/templates/hooks/slack-channel-context.sh': 1,
  };
  /** The old order, in every wording it had: send what you wrote, whatever it was. */
  const EVERY_RESPONSE = /after every response|after responding, (?:you must|relay)|after completing your work, relay|relay (?:your|the|all|conversational) (?:response|text|repl|message)\w*(?: \w+)? back|must relay your|applies to every turn/i;

  it('every place asks for an answer to a person, and none for every response', () => {
    for (const [file, places] of Object.entries(PLACES)) {
      const told = read(file).split('\n').filter(line => !line.startsWith('import ') && (/\$\{(?:ANSWER_PEOPLE\w*|ANSWER_THERE|system \? FROM_WORK_CARD : ANSWER_THERE)\}|^\s+ANSWER_PEOPLE,$/.test(line) || line.includes(ANSWER_PEOPLE)));
      expect(told.length, file).toBe(places);
    }
    // A new place with the old order fails here, whichever file it stands in.
    const files = fs.readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf-8' })
      .filter(file => /\.(?:ts|js|mjs|sh|md|json)$/.test(file)).map(file => `src/${file}`);
    expect(files.length).toBeGreaterThan(500);
    const old = [...files, '.claude/skills/setup-wizard/SKILL.md']
      .filter(file => file !== 'src/messaging/shared/answerPeople.ts')
      .flatMap(file => read(file).split('\n').filter(line => EVERY_RESPONSE.test(line)).map(line => `${file}: ${line.trim().slice(0, 160)}`));
    expect(old).toEqual([]);
  });

  it('the block of a new session carries it in both forms, with the command and the short first word', () => {
    for (const noMessageYet of [false, true]) {
      const block = buildTelegramRelayBlock({ topicId: 4711, framework: 'claude-code', noMessageYet });
      expect(block).toContain(ANSWER_PEOPLE);
      expect(block).toContain('telegram-reply.sh 4711');
      expect(block).toContain('a short ACK first');
    }
  });

  it('instructions an agent has get the new words once; every other text stays', () => {
    const own = 'After responding, I water the plants.\nMy note: relay the parcel to the shop.\n';
    for (const before of [
      'A message arrives with a prefix. After responding, relay the response back:\n',
      'It has a prefix. After responding, you MUST run this exact bash command to send the user your reply — without it, the user only sees sentinel messages and thinks you ignored them:\n',
      '**Response relay:** After completing your work, relay your response back:\n',
    ]) {
      const after = withAnswerPeople(own + before + own);
      expect(after.split(ANSWER_PEOPLE)).toHaveLength(2);
      expect(after.startsWith(own) && after.endsWith(own)).toBe(true);
      expect(EVERY_RESPONSE.test(after.slice(own.length, -own.length))).toBe(false);
      expect(withAnswerPeople(after)).toBe(after);
    }
    expect(withAnswerPeople(own)).toBe(own);
  });
});
