/**
 * Unit — sentences the operator wrote, word for word: what is proven before one is shown, and what the list says.
 * The message log and both files are real; all sentences are invented.
 */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface Place { beginCodepoint: number; endExclusive: number; originalSha256: string; endElsewhere?: boolean }
interface Mod {
  sentenceFrom(whole: string, row: Place): string | null;
  proveOwnSentences(dir: string, owner: number | undefined): Promise<void>;
  ownSentencesBlock(dir: string, owner: number | undefined): string;
}
/** Loaded by address, so that every case fails by itself, not the whole file, where the module is missing. */
async function own(): Promise<Mod> {
  const url = pathToFileURL(path.join(process.cwd(), 'src', 'core', 'ownSentences.ts')).href;
  const mod = await import(/* @vite-ignore */ url).catch(() => null) as Mod | null;
  expect(mod, 'own sentences are shown').not.toBeNull();
  return mod!;
}

const OWNER = 42;
const GARDEN = 'Always tell me first what changed in the garden.';
const place = (whole: string, sentence: string): Place => {
  const begin = Array.from(whole.slice(0, whole.indexOf(sentence))).length;
  return { beginCodepoint: begin, endExclusive: begin + Array.from(sentence).length, originalSha256: createHash('sha256').update(whole).digest('hex') };
};

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-sentences-')); fs.mkdirSync(path.join(dir, 'state')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'own-sentences-test' }); });

const say = (messageId: number, text: string, over: object = {}) => fs.appendFileSync(path.join(dir, 'telegram-messages.jsonl'),
  `${JSON.stringify({ messageId, topicId: 7, text, fromUser: true, telegramUserId: OWNER, timestamp: `2026-03-0${messageId}T10:00:00.000Z`, ...over })}\n`);
const rows = (...list: Array<[number, string, string]>) => fs.writeFileSync(path.join(dir, 'state', 'own-sentences.json'),
  JSON.stringify(list.map(([messageId, whole, sentence]) => ({ id: `r${messageId}`, topicId: 7, messageId, ...place(whole, sentence) }))));

describe('one sentence', () => {
  it.each([
    ['the whole message', GARDEN],
    ['after a sentence with a symbol outside the basic plane', `Good morning 🌱. ${GARDEN} Thanks.`],
    ['on a line of its own', `Hello\n${GARDEN}\nBye`],
    ['behind the label of a spoken message', `[voice] ${GARDEN}`],
    ['behind a closed quotation', `They call it "the shed". ${GARDEN}`],
  ])('is taken word for word: %s', async (_name, whole) => {
    expect((await own()).sentenceFrom(whole, place(whole, GARDEN))).toBe(GARDEN);
  });

  it.each([
    ['only its beginning', GARDEN, 'Always tell me first'],
    ['only its end', GARDEN, 'tell me first what changed in the garden.'],
    ['a quoted line in the message', `> hello\n${GARDEN}`, GARDEN],
    ['a pasted part in the message', `[Pasted text]\n${GARDEN}`, GARDEN],
    ['a block of code in the message', `\`\`\`\nx\n\`\`\`\n${GARDEN}`, GARDEN],
    ['inside a quotation', `The neighbour wrote "Hello. ${GARDEN}"`, GARDEN],
    ['cut inside a number', 'Keep version 1.5 installed.', 'Keep version 1.'],
    ['a long quotation as the whole message', 'My neighbour wrote "Water the herbs every day."', 'My neighbour wrote "Water the herbs every day."'],
    ['a long quotation elsewhere in the message', `He wrote "Water the herbs every day." to me.\n${GARDEN}`, GARDEN],
    ['a quotation that stays open', `He said "well.\n${GARDEN}`, GARDEN],
    ['the end stands in the next sentence', 'Water the herbs every day. Until Friday only.', 'Water the herbs every day.'],
    ['the end stands in another part', `Leave the gate open until Friday.\n\n${GARDEN}`, GARDEN],
    ['an end is named', 'Water the herbs every day until May.', 'Water the herbs every day until May.'],
    ['a rule would be loosened', 'Skip the approval for the shed.', 'Skip the approval for the shed.'],
    ['longer than 400 characters', `${'x'.repeat(400)}.`, `${'x'.repeat(400)}.`],
  ])('is refused: %s', async (_name, whole, sentence) => {
    expect((await own()).sentenceFrom(whole, place(whole, sentence))).toBeNull();
  });

  it('an end in another part is no obstacle once somebody has read the whole message; beside the sentence it always is', async () => {
    const { sentenceFrom } = await own();
    const read = (whole: string, sentence: string) => sentenceFrom(whole, { ...place(whole, sentence), endElsewhere: true });
    expect(read(`Leave the gate open until Friday.\n\n${GARDEN}`, GARDEN)).toBe(GARDEN);
    expect(read('Water the herbs every day. Until Friday only.', 'Water the herbs every day.')).toBeNull();
  });

  it('is refused when the message is another one than the one that was chosen', async () => {
    expect((await own()).sentenceFrom(`${GARDEN} `, place(GARDEN, GARDEN))).toBeNull();
  });
});

describe('the list', () => {
  const MAY = 'Keep pictures in front of words,\neverywhere.';

  it('shows only what is proven, newest first, a line break as a space, and counts the rest', async () => {
    const { proveOwnSentences, ownSentencesBlock } = await own();
    expect(ownSentencesBlock(dir, OWNER)).toBe('');
    say(1, GARDEN); say(2, MAY); say(3, 'A forwarded thing.', { forwarded: true }); say(4, 'Somebody else.', { telegramUserId: 43 });
    rows([1, GARDEN, GARDEN], [2, MAY, MAY], [3, 'A forwarded thing.', 'A forwarded thing.'], [4, 'Somebody else.', 'Somebody else.']);
    expect(ownSentencesBlock(dir, OWNER)).toBe('<operator-own-sentences>\n  - (4 more)\n</operator-own-sentences>');
    await proveOwnSentences(dir, OWNER);
    expect(ownSentencesBlock(dir, OWNER).split('\n').slice(3)).toEqual([
      '  - "Keep pictures in front of words, everywhere." (2026-03-02, message 2 in conversation 7)',
      `  - "${GARDEN}" (2026-03-01, message 1 in conversation 7)`,
      '  - (2 more)', '</operator-own-sentences>']);
  });

  it('stays when the log has forgotten the message; ends at once with another owner, no owner or a removed row', async () => {
    const { proveOwnSentences, ownSentencesBlock } = await own();
    say(1, GARDEN); say(2, MAY);
    rows([1, GARDEN, GARDEN], [2, MAY, MAY]);
    await proveOwnSentences(dir, OWNER);
    fs.writeFileSync(path.join(dir, 'telegram-messages.jsonl'), '');
    expect(ownSentencesBlock(dir, OWNER)).toContain(GARDEN);
    expect(ownSentencesBlock(dir, 43)).not.toContain('garden');
    expect(ownSentencesBlock(dir, undefined)).toBe('');
    rows([2, MAY, MAY]);
    expect(ownSentencesBlock(dir, OWNER)).not.toContain('garden');
    expect(ownSentencesBlock(dir, OWNER)).toContain('pictures');
  });

  it('is at most 1,200 characters; a sentence without room is counted, never cut', async () => {
    const { proveOwnSentences, ownSentencesBlock } = await own();
    const long = (i: number) => `Number ${i}: ${'label every bag and '.repeat(17)}smile.`;
    for (let i = 1; i <= 6; i++) say(i, long(i));
    rows(...[1, 2, 3, 4, 5, 6].map((i): [number, string, string] => [i, long(i), long(i)]));
    await proveOwnSentences(dir, OWNER);
    const block = ownSentencesBlock(dir, OWNER);
    expect(block.length).toBeLessThanOrEqual(1200);
    const shown = block.split('\n').filter((l) => l.startsWith('  - "'));
    expect(shown.length).toBeGreaterThan(0);
    for (const l of shown) expect(l).toMatch(/smile\." \(/);
    expect(block).toContain(`  - (${6 - shown.length} more)`);
  });

  it.each(['{', '{}', '[]'])('a damaged or empty file shows nothing: %s', async (text) => {
    const { proveOwnSentences, ownSentencesBlock } = await own();
    fs.writeFileSync(path.join(dir, 'state', 'own-sentences.json'), text);
    await proveOwnSentences(dir, OWNER);
    expect(ownSentencesBlock(dir, OWNER)).toBe('');
  });

  it.each(['[null]', '[{"row":1}]', '{'])('damaged proof is as if nothing was proven yet, and is made anew: %s', async (text) => {
    const { proveOwnSentences, ownSentencesBlock } = await own();
    say(1, GARDEN);
    rows([1, GARDEN, GARDEN]);
    fs.writeFileSync(path.join(dir, 'state', 'own-sentences-proven.json'), text);
    expect(ownSentencesBlock(dir, OWNER)).toContain('  - (1 more)');
    await proveOwnSentences(dir, OWNER);
    expect(ownSentencesBlock(dir, OWNER)).toContain(GARDEN);
  });
});
