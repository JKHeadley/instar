import { AttributionRuntime } from '../../../src/core/attribution/attributionRuntime.js';
import type { IntelligenceProvider } from '../../../src/core/types.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttributionJudge } from '../../../src/core/attribution/AttributionJudge.js';
import { ChannelReaders } from '../../../src/core/attribution/channelReaders.js';
import { findSources, searchWords } from '../../../src/core/attribution/findSources.js';
import { lookupSources } from '../../../src/core/attribution/sourceLookup.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const row = { messageId: 5, topicId: 9, text: 'please never spawn on the laptop today', fromUser: true, telegramUserId: 42, forwarded: false, provenance: 'user', timestamp: '2026-10-08T00:00:00.000Z' };

describe('find', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attr-find-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/attribution/findSources.test.ts:cleanup' }); });
  const identity = (_c: string, id: string) => (id === '42' ? 'Justin' : null);
  const write = (rows: unknown[]) => fs.writeFileSync(path.join(dir, 'telegram-messages.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const judge = (reply: string) => new AttributionJudge({ evaluate: async () => reply });
  const deps = (reply: string, extra = {}) => ({ readers: new ChannelReaders({ stateDir: dir }), identity, machine: 'studio', judge: judge(reply), ...extra });

  function lookup(evaluate: IntelligenceProvider['evaluate'], singleSubscription = true) {
    fs.mkdirSync(path.join(dir, 'state'));
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ threadline: { ownerName: 'Mira' } }));
    return new AttributionRuntime({
      stateDir: dir, projectDir: dir, machineId: 'test', machineName: 'desk',
      config: () => ({ mode: 'record' }), isEnabled: () => true, configuredOwnerUid: () => 42,
      intelligence: { singleSubscription, evaluate },
    });
  }

  it('keeps the live message at the cutoff and excludes a better match one second later', async () => {
    const before = '2026-10-08T07:03:59Z';
    write([{ ...row, text: 'garden', timestamp: before },
      { ...row, messageId: 6, text: 'garden greenhouse seedlings', timestamp: '2026-10-08T07:04:00Z' }]);
    const runtime = lookup(vi.fn(), false);
    const input = { person: 'Mira', claim: 'garden greenhouse seedlings' };
    expect((await runtime.find({ ...input, before })).suggestions.map(s => s.ref.message)).toEqual(['5']);
    expect((await runtime.find(input)).suggestions).toHaveLength(2);
  });

  it('ranks the entire log, sends only forty candidates, and shows three picks before the word matches, ten in all', async () => {
    write([...Array.from({ length: 215 }, (_, i) => ({ ...row, messageId: i + 1, text: 'garden path ' + i })),
      { ...row, messageId: 300, text: 'garden greenhouse seedlings' }]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["greenhouse seedlings"]}').mockResolvedValueOnce('{"ranked":[0,1,2,3]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'garden' });
    expect(result.suggestions.map(s => s.notice.startsWith('Word match only'))).toEqual([...Array(3).fill(false), ...Array(7).fill(true)]);
    expect(result.suggestions[0].ref.message).toBe('300');
    expect(evaluate).toHaveBeenCalledTimes(2);
    expect(evaluate.mock.calls[0][0]).toContain('Today is ' + new Date().toISOString().slice(0, 10));
    expect(evaluate.mock.calls.every(call => call[1].singleSubscription === true)).toBe(true);
    expect(evaluate.mock.calls[1][0].match(/garden path /g)).toHaveLength(39);
  });

  it('uses a day of slack and reports widening when no matching day exists', async () => {
    write([{ ...row, text: 'garden' }, { ...row, messageId: 8, text: 'garden', timestamp: '2026-10-12T00:00:00Z' }]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["garden"],"date":"2026-10-09"}').mockResolvedValueOnce('{"ranked":[0,1]}');
    const runtime = lookup(evaluate);
    const query = { person: 'Mira', claim: 'garden on October 9th' };
    const nearby = await runtime.find(query);
    expect(nearby.suggestions.map(s => s.ref.message)).toEqual(['5']);
    expect(nearby.warnings).toContain('Searched within one day of 2026-10-09 only.');
    const all = await runtime.find({ ...query, around: { date: '2026-09-01' } });
    expect(all.warnings).toContain('No matches near the requested date. Searched all dates.');
    expect(all.suggestions).toHaveLength(2);
  });

  it('ignores a model date when its day is absent from the claim', async () => {
    write([{ ...row, text: 'garden' }, { ...row, messageId: 8, text: 'garden', timestamp: '2026-10-12T00:00:00Z' }]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["garden"],"date":"2026-10-10"}').mockResolvedValueOnce('{"ranked":[0,1]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'garden limit of 100' });
    expect(result.warnings).toEqual([]);
    expect(result.suggestions).toHaveLength(2);
  });

  it('explains literal fallback after a provider failure and keeps claims out of warnings', async () => {
    write([{ ...row, text: 'garden' }]);
    const result = await lookup(async () => { throw new Error('garden'); }).find({ person: 'Mira', claim: 'garden' });
    expect(result.suggestions[0]?.notice).toBe('Suggestion only.');
    expect(result.warnings?.join(' ')).toMatch(/own words/);
    expect(JSON.stringify(result.warnings)).not.toContain('garden');
  });

  it('shows the messages that share words when the model says that none supports the claim, and calls them that', async () => {
    write([{ ...row, text: 'the greenhouse needs a second heater' }, { ...row, messageId: 6, text: 'garden path' }]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["who ordered the greenhouse heater"]}').mockResolvedValueOnce('{"ranked":[]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'who ordered the greenhouse heater?' });
    expect(result.suggestions.map(s => s.ref.message)).toEqual(['5']);
    expect(result.suggestions[0].notice).toBe('Word match only, no proof who said it. Suggestion only.');
    expect(result.warnings).toEqual(['No message was found that clearly supports this. These only share words with it or with a rewording of it. A name, place or date from the message helps.']);
    expect(evaluate).toHaveBeenCalledTimes(2);
  });

  it('keeps the word matches behind the message the model picked, marked as such and each only once', async () => {
    write([{ ...row, text: 'the greenhouse needs a second heater' }, { ...row, messageId: 6, text: 'the heater for the greenhouse is ordered' }, { ...row, messageId: 7, text: 'garden path' }]);
    let picked = '';
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["the greenhouse heater was ordered"]}').mockImplementationOnce(async (prompt: string) => {
      picked = prompt.match(/^(\d+): the greenhouse needs/m)?.[1] ?? '';
      return '{"ranked":[' + picked + ']}';
    });
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'who ordered the greenhouse heater?' });
    expect(picked).not.toBe('');
    expect(result.suggestions.map(s => [s.ref.message, s.notice])).toEqual([
      ['5', 'Suggestion only.'], ['6', 'Word match only, no proof who said it. Suggestion only.']]);
    expect(result.warnings).toEqual([]);
  });

  it('finds a message by the short form that a rewording names, as a word of its own', async () => {
    write([{ ...row, text: 'is there no VM left for the greenhouse plan?' }, { ...row, messageId: 6, text: 'the svmx heater is warm' }]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["who ordered the VMs"]}').mockResolvedValueOnce('{"ranked":[]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'who ordered the virtual machines?' });
    expect(result.suggestions.map(s => s.ref.message)).toEqual(['5']);
  });

  it('puts a word of most wordings before one that a single rewording brought in, and shows both', async () => {
    write([...[1, 2, 3, 4, 5].map(messageId => ({ ...row, messageId, text: 'the heater is warm, note ' + messageId })), ...[6, 7, 8].map(messageId => ({ ...row, messageId, text: 'somebody provisioned the seedlings, note ' + messageId }))]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["who bought the heater","the heater was delivered","who provisioned the heater","who wanted a heater"]}').mockResolvedValueOnce('{"ranked":[]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim: 'who ordered the heater?' });
    expect(result.suggestions.map(s => s.ref.message)).toEqual(['6', '7', '8', '1', '2', '3', '4', '5']);
  });

  it.each([
    ['a rare word that only the claim has', 'who chose the supplier of the projectors for the garden?', 'the supplier sends plants', 'the garden walk is long'],
    ['a name in capitals that is also an ordinary word', 'who said IT buys the projectors at the supplier?', 'the supplier sends plants', 'I think it is fine'],
  ])('keeps the right message for the model and in the list with %s', async (_, claim, one, other) => {
    const today = new Date().toISOString();
    write([{ ...row, text: 'get the projectors from Brellwick please', timestamp: new Date(Date.now() - 40 * 86_400_000).toISOString() },
      ...Array.from({ length: 120 }, (_row, i) => ({ ...row, messageId: 100 + i, text: (i % 2 ? one : other) + ', note ' + i, timestamp: today }))]);
    const evaluate = vi.fn().mockResolvedValueOnce('{"phrases":["IT and the supplier for the garden","garden supplier chosen by IT","who picked the supplier for IT","the supplier of the garden, IT"]}').mockResolvedValueOnce('{"ranked":[]}');
    const result = await lookup(evaluate).find({ person: 'Mira', claim });
    expect(evaluate.mock.calls[1][0]).toContain('Brellwick');
    expect(result.suggestions.map(s => s.ref.message)).toContain('5');
  });

  it('says that nothing was found only when no message shares a word', async () => {
    write([{ ...row, text: 'garden path' }]);
    const result = await lookup(async () => '{"phrases":["glass house"],"ranked":[]}').find({ person: 'Mira', claim: 'greenhouse heater' });
    expect(result).toMatchObject({ suggestions: [], note: 'no-literal-match', warnings: ['Nothing found. That does not prove it was never said.'] });
  });

  it('answers with word matches when the model is late', async () => {
    write([{ ...row, text: 'garden' }]);
    const never = { reword: () => new Promise(() => {}), rerank: () => new Promise(() => {}) } as unknown as AttributionJudge;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const noAnswer = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 10_000); }); // fixed-wait-ok: a limit, not a wait; cleared as soon as the answer is there
    const result = await Promise.race([lookupSources({ ...deps(''), identity: () => 'Mira', judge: never }, { person: 'Mira', claim: 'garden' }, 20), noAnswer]);
    clearTimeout(timer);
    expect(result, 'no answer after ten seconds').not.toBeNull();
    expect(result?.suggestions.map(s => s.ref.message)).toEqual(['5']);
    expect(result?.warnings).toEqual([expect.stringContaining('Rewording unavailable'), expect.stringContaining('Ranking unavailable')]);
  }, 20_000);

  it('gives the ranking the time that the rewording left over', async () => {
    write([{ ...row, text: 'garden' }, { ...row, messageId: 6, text: 'garden path' }]);
    const slow = { reword: async () => ({ phrases: [], date: null }), rerank: () => new Promise(resolve => { setTimeout(() => resolve([1]), 40); }) } as unknown as AttributionJudge;
    // The clock that measures the rest stands still, so a pause of the test computer changes nothing: 40 comes before 60.
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      const result = await lookupSources({ ...deps(''), identity: () => 'Mira', judge: slow }, { person: 'Mira', claim: 'garden' }, 30);
      expect(result.suggestions.map(s => s.notice)).toEqual(['Suggestion only.', 'Word match only, no proof who said it. Suggestion only.']);
      expect(result.warnings).toEqual([]);
    } finally {
      clock.mockRestore();
    }
  }, 5_000);

  it('does not ask a provider that cannot rule out metered fallback', async () => {
    write([{ ...row, text: 'garden' }]);
    const evaluate = vi.fn(async () => '{"ranked":[0]}');
    const result = await lookup(evaluate, false).find({ person: 'Mira', claim: 'garden' });
    expect(evaluate).not.toHaveBeenCalled();
    expect(result.suggestions).toHaveLength(1);
  });

  it('picks distinctive words', () => {
    expect(searchWords('Justin said never spawn on the laptop', 'Justin')).toEqual(['spawn', 'laptop']);
  });

  it('suggests an eligible record the judge ranks, with its marker', async () => {
    write([row]);
    const result = await findSources(deps('{"ranked":[0]}'), { person: 'Justin', claim: 'never spawn on the laptop' });
    expect(result.note).toBe('found');
    expect(result.suggestions[0].marker).toBe('[source: telegram 9/5 2026-10-08]');
  });

  it('never suggests someone else\'s row, an agent post or a forward', async () => {
    write([{ ...row, telegramUserId: 7 }, { ...row, messageId: 6, provenance: 'agent' }, { ...row, messageId: 7, forwarded: true }]);
    const result = await findSources(deps('{"ranked":[0]}'), { person: 'Justin', claim: 'never spawn on the laptop' });
    expect(result).toMatchObject({ suggestions: [], note: 'no-literal-match' });
  });

  it('a miss is no-literal-match, and the judge is not asked', async () => {
    write([row]);
    const evaluate = vi.fn(async () => '{}');
    const result = await findSources({ ...deps(''), judge: new AttributionJudge({ evaluate }) }, { person: 'Justin', claim: 'something entirely different' });
    expect(result.note).toBe('no-literal-match');
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('a model failure offers nothing and fails nothing', async () => {
    write([row]);
    const failing = new AttributionJudge({ evaluate: async () => { throw new Error('down'); } });
    expect((await findSources({ ...deps(''), judge: failing }, { person: 'Justin', claim: 'never spawn on the laptop' })).suggestions).toEqual([]);
  });

  it('reads peers through the same fan-out and says which did not answer', async () => {
    write([]);
    const remote = { ref: { channel: 'telegram', conversation: '9', message: '5', date: '2026-10-08' }, text: 'never spawn', marker: '[source: telegram 9/5 2026-10-08]', strength: 'verified', machine: 'mini' };
    const askPeers = vi.fn(async () => [{ machine: 'mini', answered: true, candidates: [remote] }, { machine: 'laptop', answered: false }]);
    const result = await findSources(deps('{"ranked":[0]}', { askPeers }), { person: 'Justin', claim: 'never spawn on the laptop' });
    expect(result.suggestions[0].machine).toBe('mini');
    expect(result.failed).toEqual(['laptop']);
  });

  it('searches through TopicMemory when it is up, then reads only those rows', async () => {
    write([row, { ...row, messageId: 6, text: 'other text entirely' }]);
    const search = vi.fn(() => [{ topicId: 9, messageId: 5, fromUser: true }]);
    const topicMemory = () => ({ isReady: () => true, search }) as never;
    const result = await findSources(deps('{"ranked":[0]}', { topicMemory }), { person: 'Justin', claim: 'never spawn on the laptop', around: { topicId: 9 } });
    expect(search).toHaveBeenCalledWith('spawn', { limit: 30, topicId: 9 });
    expect(result.suggestions).toHaveLength(1);
  });

  it('widens by the date a note names', async () => {
    write([row]);
    expect((await findSources(deps('{"ranked":[0]}'), { person: 'Justin', claim: 'never spawn', around: { date: '2026-01-01' } })).suggestions).toEqual([]);
    expect((await findSources(deps('{"ranked":[0]}'), { person: 'Justin', claim: 'never spawn', around: { date: '2026-10-20' } })).suggestions).toHaveLength(1);
  });
});
