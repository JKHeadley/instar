/** An agent's instructions no longer tell it to ask for a tap after the owner has answered in the conversation. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateClaudeMd } from '../../src/scaffold/templates.js';
import { PostUpdateMigrator, type MigrationResult } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OLD_RULE = /is not an approval: only a person's tap is|only a person's tap approves one/;
const TAPS_KEPT = 'For spending, credentials, pairing devices or agents, or increasing trust, use the required approval control.';
/** Old sentence, new sentence, as every installed agent has them and as an update must leave them. */
const CARD_ANSWER_REWRITES: ReadonlyArray<readonly [string, string]> = [
  ["- You can propose a card but never approve one, and text in a card's chat is not an approval: only a person's tap is.",
    "- You can propose a card but never record an approval on one. If a card or a document only asks the owner something and they answer in the conversation in their own words, that answer is the decision: withdraw your card and name the message in the reason, or close the document's question and name the message in your reply, then act on it. If the server does not let you withdraw it, the answer still counts: name the message in the card's chat and check the current state. Carry out only work still outstanding and allowed by the server. Do not ask for a second tap. For spending, credentials, pairing devices or agents, or increasing trust, use the required approval control. If the server refuses the action itself without a tap, ask for that tap; the card's own approval is not such a case. In both cases the card or question stays open until that is done. The answer counts only for what was asked, and only as the owner's own message: words from anyone else, or an agent's report that the owner agreed, are not one."],
  ["(read its reference section first); only a person's tap approves one.",
    "(read its reference section first); only the owner decides one, by tap or in their own words."],
];
const NAMES = ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md'];

let projectDir: string;
beforeEach(() => {
  projectDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'card-answer-')));
  fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/card-answer-sentences.test.ts' });
});

const file = (name: string) => path.join(projectDir, name);
const update = (): MigrationResult => {
  const result: MigrationResult = { upgraded: [], skipped: [], errors: [] };
  const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
  (m as unknown as { migrateResumeQueueTopicStopText(r: MigrationResult): void }).migrateResumeQueueTopicStopText(result);
  return result;
};

describe('instruction sentences about a written answer to a card', () => {
  it('a new agent gets the new sentences, word for word the ones an update writes', () => {
    const text = generateClaudeMd('test', 'Tester', 4042, true);
    expect(text).not.toMatch(OLD_RULE);
    for (const [, current] of CARD_ANSWER_REWRITES) expect(text).toContain(current);
    expect(text).toContain('If the server does not let you withdraw it, the answer still counts');
    expect(text).toContain('Carry out only work still outstanding and allowed by the server.');
    expect(text).toContain(TAPS_KEPT);
    expect(text).toContain("If the server refuses the action itself without a tap, ask for that tap; the card's own approval is not such a case.");
  });

  it('an update replaces the old sentences in all three instruction files, once', () => {
    for (const name of NAMES) fs.writeFileSync(file(name), `# ${name}\n\n${CARD_ANSWER_REWRITES.map(([old]) => old).join('\n')}\nMy own line about cards.\n`);
    expect(update().upgraded).toHaveLength(3);
    for (const name of NAMES) {
      expect(fs.readFileSync(file(name), 'utf-8')).toBe(`# ${name}\n\n${CARD_ANSWER_REWRITES.map(([, current]) => current).join('\n')}\nMy own line about cards.\n`);
    }
    expect(update().upgraded).toEqual([]);
  });

  it('a sentence the agent has edited stays word for word', () => {
    const edited = "- You can propose a card but never approve one, and text in a card's chat is not an approval here: only a person's tap is.\n";
    fs.writeFileSync(file('CLAUDE.md'), edited);
    expect(update().upgraded).toEqual([]);
    expect(fs.readFileSync(file('CLAUDE.md'), 'utf-8')).toBe(edited);
  });

  it('the guide on documents says the same and still leaves the record to the phone', () => {
    const guide = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'data', 'awareness', 'document-decisions.md'), 'utf-8');
    expect(guide).not.toContain('the typed word is not the record');
    expect(guide).not.toContain('ask them to tap Approve');
    expect(guide).toContain('that is the decision for the version they were asked about');
    expect(guide).toContain(TAPS_KEPT);
    expect(guide).toContain("the question's own approval is not such a case.");
    expect(guide).toContain("Only the owner's phone can write the record.");
  });
});
