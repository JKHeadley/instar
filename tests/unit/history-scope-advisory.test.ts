// All candidate messages in this fixture are synthetic illustrations.
import { describe, expect, it, vi } from 'vitest';
import { MessagingToneGate, VALID_RULES, RULE_CLASSES, RULE_DISPOSITIONS, resolveRuleDisposition } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const rule = 'B27_HISTORY_SCOPE';
function capture(pass = true) {
  const prompts: string[] = [];
  const evaluate = vi.fn(async (prompt: string) => {
    prompts.push(prompt);
    return JSON.stringify({ pass, rule: pass ? '' : rule, issue: pass ? '' : 'The historical denial exceeds the evidence described.', suggestion: pass ? '' : 'Search relevant history or state the sources and limits.' });
  });
  return { prompts, evaluate, gate: new MessagingToneGate({ evaluate } as IntelligenceProvider) };
}

describe('historical evidence scope advisory', () => {
  it.each([rule, 'B30_NOT_GROUNDED'])('%s is meaning-judged and advisory with either migration setting', (rule) => {
    expect(VALID_RULES.has(rule)).toBe(true);
    expect(RULE_CLASSES[rule]).toBe('behavioral-judgment');
    expect(RULE_DISPOSITIONS[rule]).toBe('advisory');
    expect(resolveRuleDisposition(rule, false)).toBe('advisory');
    expect(resolveRuleDisposition(rule, true)).toBe('advisory');
  });

  it.each(['None of the earlier sandbox trials have ever been executed.', 'We have never tried this.', 'The combined policy scenario is untested in the records I checked.', 'I will check the history.'])('renders the scope check without a phrase prefilter: %s', async (message) => {
    const c = capture();
    await c.gate.review(message, { channel: 'telegram' });
    expect(c.prompts).toHaveLength(1);
    expect(c.prompts[0]).toContain('B27_HISTORY_SCOPE');
    expect(c.prompts[0]).toContain('B30_NOT_GROUNDED');
    expect(c.prompts[0]).toContain('bounded absence');
    expect(c.prompts[0]).toContain('handoff');
    expect(c.prompts[0]).toContain('cannot establish historical truth');
    expect(c.prompts[0]).toContain('combined acceptance scenario');
  });

  it('preserves the model verdict as an advisory rather than an invalid rule or hard block', async () => {
    const c = capture(false);
    const result = await c.gate.review('We have never exercised this sandbox before.', { channel: 'telegram' });
    expect(result.pass).toBe(false);
    expect(result.rule).toBe(rule);
    expect(result.advisory).toBe(true);
    expect(result.invalidRule).not.toBe(true);
  });
});

describe('a message that only corrects an earlier one', () => {
  const corrects = 'B29_CORRECTS_EARLIER';
  it('is a nudge judged by meaning, with either migration setting', () => {
    expect(VALID_RULES.has(corrects)).toBe(true);
    expect(RULE_CLASSES[corrects]).toBe('behavioral-judgment');
    expect(resolveRuleDisposition(corrects, false)).toBe('advisory');
    expect(resolveRuleDisposition(corrects, true)).toBe('advisory');
  });

  /** The scripted model names the correction whenever it is asked about it, and otherwise the leaked setting. */
  function asked(o: { strong?: boolean; answers?: Record<string, string> } = {}) {
    const calls: Array<{ model: unknown; asks: boolean; promptId?: string }> = [];
    const gate = new MessagingToneGate({ singleSubscription: true, evaluate: async (prompt, opts) => {
      const asks = prompt.includes(corrects);
      calls.push({ model: opts?.model, asks, promptId: opts?.provenance?.promptId });
      const scripted = o.answers?.[String(opts?.model)];
      return scripted ?? JSON.stringify({ pass: false, rule: asks ? corrects : 'B6_ENV_VAR', issue: 'x', suggestion: 'y' });
    } } as IntelligenceProvider, { strongCheck: { enabled: o.strong !== false } });
    return { calls, gate };
  }
  const correction = 'Correction: I said the bakery opens at eight, it is nine.';

  it('comes back as a hint when the stronger model names it, in its one call', async () => {
    const a = asked();
    expect(await a.gate.review(correction, { channel: 'telegram', askCorrections: true })).toMatchObject({ pass: false, rule: corrects, advisory: true });
    expect(a.calls).toMatchObject([{ model: 'balanced', asks: true }]);
    await a.gate.review('The kitchen lamp is out.', { channel: 'telegram' }); // the caller did not say that a writer can react
    expect(a.calls[1]).toMatchObject({ model: 'balanced', asks: false });
    expect(a.calls[0].promptId).toBe(`${a.calls[1].promptId}-b29v1`);
  });

  it('is never asked of the light model, which goes on judging every other fault of the message', async () => {
    const text = `${correction} The oven answers to OVEN_KEY=made-up-value.`;
    const silent = asked({ answers: { balanced: '' } }); // the stronger model gives no answer in time
    expect(await silent.gate.review(text, { channel: 'telegram', askCorrections: true })).toMatchObject({ pass: false, rule: 'B6_ENV_VAR' });
    expect(silent.calls.map(c => [c.model, c.asks])).toEqual([['balanced', true], ['fast', false]]);
    const lightOnly = asked({ strong: false });
    expect(await lightOnly.gate.review(text, { channel: 'telegram', askCorrections: true })).toMatchObject({ pass: false, rule: 'B6_ENV_VAR' });
    expect(lightOnly.calls.map(c => [c.model, c.asks])).toEqual([['fast', false]]);
    expect(lightOnly.calls[0].promptId).toBe(silent.calls[1].promptId);
  });
});
