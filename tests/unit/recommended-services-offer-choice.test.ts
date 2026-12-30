/**
 * Which offers fit what the person said (docs/specs/recommended-services.md, Offers): what the small model may
 * read, which answers count, and that an unusable one offers nothing.
 */
import { describe, expect, it } from 'vitest';
import { OFFER_LINES, chooseOffers, messagesForChoice, readChoice } from '../../src/recommended/offerChoice.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';
import { refuseLeaveNoRecord } from '../../src/core/leaveNoRecord.js';
import { RECOMMENDED_SERVICE_CATALOG } from '../../src/recommended/catalog.js';

describe('which offers fit what the person said', () => {
  const open = new Set(['email', 'telegram', 'tailscale']);

  it('takes only open services, each once, each tied to a message that exists', () => {
    expect(readChoice('telegram 2\nemail 1\n', open, 2)).toEqual(['email', 'telegram']);
    expect(readChoice('NONE', open, 2)).toEqual([]);
    for (const bad of ['', 'email', 'email 3', 'email 0', 'jev 1', 'email 1\nemail 2', 'Sure: email 1', 'NONE\nemail 1', 'email 1\ntelegram 1\ntailscale 1\nemail 2']) {
      expect(readChoice(bad, open, 2), bad).toBeNull();
    }
  });

  it('sends only the newest messages within both limits, with secrets taken out', () => {
    expect(messagesForChoice(Array.from({ length: 30 }, (_, i) => `note ${i}`))).toEqual(Array.from({ length: 20 }, (_, i) => `note ${i + 10}`));
    expect(messagesForChoice(['a'.repeat(3_000), 'b'.repeat(3_000)])).toEqual(['b'.repeat(3_000)]);
    const secret = `ghp_${'a1B2'.repeat(9)}`;
    expect(messagesForChoice([`my key is ${secret}`]).join()).not.toContain(secret);
  });

  it('asks once without a record or tools, and an unusable answer is an error that repeats nothing of it', async () => {
    const asked: Array<{ prompt: string; options?: IntelligenceOptions }> = [];
    let answer = 'email 1';
    const model: IntelligenceProvider = { evaluate: async (prompt, options) => { asked.push({ prompt, options }); return answer; } };
    const rows = RECOMMENDED_SERVICE_CATALOG;
    expect(await chooseOffers(model, rows, ['Mail me the tide table on Fridays.'])).toEqual(['email']);
    expect(asked[0]!.options).toMatchObject({ leaveNoRecord: true, noLocalTools: true });
    expect(await chooseOffers(model, rows, ['  '])).toEqual([]);
    expect(asked).toHaveLength(1);
    answer = 'the tide table';
    const failed = await chooseOffers(model, rows, ['Mail me the tide table.']).catch((e: Error) => e.message);
    expect(failed).toContain('no usable service');
    expect(failed).not.toContain('tide');
  });

  it('an engine that always keeps a record offers nothing, and that is no error', async () => {
    const engine: IntelligenceProvider = { evaluate: async (_prompt, options) => { refuseLeaveNoRecord(options, 'Any engine'); return 'email 1'; } };
    expect(await chooseOffers(engine, RECOMMENDED_SERVICE_CATALOG, ['Mail me the tide table on Fridays.'])).toEqual([]);
  });

  it('every line names a service of the catalog', () => {
    for (const id of Object.keys(OFFER_LINES)) expect(RECOMMENDED_SERVICE_CATALOG.some((r) => r.id === id), id).toBe(true);
  });
});
