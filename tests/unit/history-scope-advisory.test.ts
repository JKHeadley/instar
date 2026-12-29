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
