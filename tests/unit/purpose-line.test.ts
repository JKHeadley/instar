import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PURPOSE_APPROVED_MAX_CHARS, purposeLine, type PurposeSources } from '../../src/monitoring/contextLayers/purposeLine.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/purpose-line.test.ts' }); });

const HIS = 'Good morning. Please teach the parrot to whistle, every day. Do not stop at noon.';
function ask(file: unknown, more: Partial<PurposeSources> = {}) {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-')); dirs.push(stateDir);
  fs.mkdirSync(path.join(stateDir, 'state'));
  if (file !== undefined) fs.writeFileSync(path.join(stateDir, 'state', 'purpose-sentences.json'), typeof file === 'string' ? file : JSON.stringify(file));
  return purposeLine(12, { stateDir, operatorMessage: (t, m) => (t === 12 && m === 5 ? { text: HIS, timestamp: '2026-11-10T12:00:00.000Z' } : null), ...more });
}
const row = (words: string, more: object = {}) => [{ topicId: 12, messageTopicId: 12, messageId: 5, words, ...more }];

describe('what a conversation is for', () => {
  it('his own sentence, with number and day, named as chosen by an agent', () => {
    expect(ask(row('teach the parrot to whistle'))).toEqual({ line: '"…teach the parrot to whistle…" (the operator\'s own words, message 5 of November 10, 2026; chosen by an agent, not approved by the operator as the purpose)' });
  });

  it('part of a sentence is marked as part, a whole one is not', () => {
    const shown = (words: string) => (ask(row(words)) as { line: string }).line.split(' (the operator')[0];
    expect(shown('stop at noon')).toBe('"…stop at noon"');
    expect(shown('Do not stop at noon.')).toBe('"Do not stop at noon."');
    expect(shown('Good morning')).toBe('"Good morning"');
  });

  it.each([['with a line of dashes', 'Look at this.\n---\nPlease teach the parrot to whistle.'], ['longer than he types', `Please teach the parrot to whistle.${' And so on.'.repeat(400)}`]])('a message %s may hold the words of somebody else: not shown', (_what, text) => {
    expect(ask(row('teach the parrot to whistle'), { operatorMessage: () => ({ text, timestamp: '2026-11-10T12:00:00.000Z' }) })).toEqual({ problem: "message #5 may hold pasted text, so the sentence chosen from it may not be the operator's" });
  });

  it.each([
    ['words he did not write', row('teach the parrot to sing')],
    ['words that begin inside one of his', row('each the parrot to whistle')],
    ['words that end inside one of his', row('Do not stop at no')],
    ['no words', row(' ')],
    ['a message that is not his, or gone', row('teach the parrot to whistle', { messageId: 6 })],
  ])('%s: not shown, and the packet can say why', (_what, file) => {
    expect(ask(file)).toEqual({ problem: expect.stringMatching(/^the sentence chosen for it does not stand in message #[56] of the operator$/) });
  });

  it.each([['no file', undefined], ['a torn file', '['], ['no row for this conversation', [{ topicId: 13, messageTopicId: 12, messageId: 5, words: 'teach' }, null]]])('%s: nothing', (_what, file) => {
    expect(ask(file)).toBeNull();
  });

  it('what he approved comes first, whole up to its limit, and the rest is counted', () => {
    const approved = (purpose: string): Partial<PurposeSources> => ({ approved: (key) => (key === 'telegram:12' ? { status: 'resolved', projectId: 'parrot', anchor: { revision: 1, purpose, sourceMessages: [], done: [], outOfScope: [] } } : { status: 'missing' }) });
    expect(ask(row('teach the parrot to whistle'), approved('A parrot\nthat whistles.'))).toEqual({ line: 'Approved by the operator as the purpose: "A parrot that whistles."' });
    expect(ask(undefined, approved('a'.repeat(PURPOSE_APPROVED_MAX_CHARS + 3)))).toEqual({ line: `Approved by the operator as the purpose: "${'a'.repeat(PURPOSE_APPROVED_MAX_CHARS)}" … (3 more characters: GET /projects/parrot)` });
    expect(ask(row('teach the parrot to whistle'), { approved: () => ({ status: 'ambiguous' }) })).toMatchObject({ line: expect.stringContaining('chosen by an agent') });
  });
});
