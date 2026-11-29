/**
 * host-wide-spawn-cap D2 — the lane rule is "a reply to a person", and a shed says why.
 *
 * The gate's LLM call rides the interactive lane when a human is waiting on THIS message
 * (`synchronousReply`, derived by the reply route) AND the recipient is a known person: the
 * verified operator (`recipientClass === 'operator'`) OR `recipientIsPerson` — the second input,
 * because `recipientClass` returns 'external' for every multi-operator agent (fail-closed for
 * tiered delivery, by design) and so backgrounded every reply on such an agent (the incident).
 */
import { describe, it, expect } from 'vitest';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import { LlmCapacityUnavailableError, capacityShedLine } from '../../src/core/SpawnCapIntelligenceProvider.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';

function capturing(seen: IntelligenceOptions['attribution'][]): IntelligenceProvider {
  return {
    evaluate: async (_p: string, o?: IntelligenceOptions) => {
      seen.push(o?.attribution);
      return JSON.stringify({ pass: true, rule: '', issue: '', suggestion: '' });
    },
  };
}
const lane = (seen: IntelligenceOptions['attribution'][]) => (seen[0] as { lane?: string } | undefined)?.lane;
const TEXT = 'I have finished the change you asked for and the tests are green.';

describe('MessagingToneGate — D2 lane rule: a reply to a person', () => {
  it('a synchronous reply to a known PERSON on a multi-operator agent (recipientClass external) is interactive', async () => {
    const seen: IntelligenceOptions['attribution'][] = [];
    await new MessagingToneGate(capturing(seen)).review(TEXT, { channel: 'telegram', recipientClass: 'external', recipientIsPerson: true, synchronousReply: true });
    expect(lane(seen)).toBe('interactive');
  });

  it('the verified operator alone still qualifies (recipientIsPerson omitted)', async () => {
    const seen: IntelligenceOptions['attribution'][] = [];
    await new MessagingToneGate(capturing(seen)).review(TEXT, { channel: 'telegram', recipientClass: 'operator', synchronousReply: true });
    expect(lane(seen)).toBe('interactive');
  });

  it('a PROACTIVE send to a person (no synchronous reply) stays background', async () => {
    const seen: IntelligenceOptions['attribution'][] = [];
    await new MessagingToneGate(capturing(seen)).review(TEXT, { channel: 'telegram', recipientClass: 'operator', recipientIsPerson: true, synchronousReply: false });
    expect(lane(seen)).toBeUndefined();
  });

  it('a synchronous reply to NO known person (external, recipientIsPerson false) stays background', async () => {
    const seen: IntelligenceOptions['attribution'][] = [];
    await new MessagingToneGate(capturing(seen)).review(TEXT, { channel: 'telegram', recipientClass: 'external', recipientIsPerson: false, synchronousReply: true });
    expect(lane(seen)).toBeUndefined();
  });
});

describe('MessagingToneGate — D2 the shed says why and how many', () => {
  const detail = { lane: 'interactive' as const, refusal: 'cap-full' as const, liveBackground: 12, liveInteractive: 2, effectiveCap: 14, effectiveCapSource: 'declarations' };
  const shedding: IntelligenceProvider = { async evaluate() { throw new LlmCapacityUnavailableError('acquire-timeout', 5028, detail); } };

  it('the hold carries the refusal, the counts and the fixed-template line (still fail-closed)', async () => {
    const r = await new MessagingToneGate(shedding).review(TEXT, { channel: 'telegram', recipientClass: 'external', recipientIsPerson: true, synchronousReply: true });
    expect(r.pass).toBe(false);
    expect(r.capacityUnavailable).toBe(true);
    expect(r.capacityReason).toBe('cap-full');
    const { refusal: _why, ...counts } = detail; // the refusal rides `capacityReason`; the detail is the counts
    expect(r.capacityDetail).toEqual(counts);
    expect(r.issue).toBe('waited 5 s for a spawn slot: cap-full; 14 of 14 slots held, 12 by background work');
  });

  it('the template renders integers only — never text from a file', () => {
    const line = capacityShedLine('acquire-timeout', 61_400, { lane: 'background', liveBackground: 3, liveInteractive: 0, effectiveCap: 8, effectiveCapSource: 'own:kill-switch' });
    expect(line).toBe('waited 61 s for a spawn slot: acquire-timeout; 3 of 8 slots held, 3 by background work');
    expect(line).not.toContain('own:kill-switch'); // the source is a field, not part of the line
  });

  it('an older shed with no detail keeps the generic hold wording and the reason from the error', async () => {
    const legacy: IntelligenceProvider = { async evaluate() { throw new LlmCapacityUnavailableError('waiters-full', 0); } };
    const r = await new MessagingToneGate(legacy).review(TEXT, { channel: 'telegram', recipientClass: 'external', synchronousReply: true });
    expect(r.capacityUnavailable).toBe(true);
    expect(r.capacityReason).toBe('waiters-full');
    expect(r.capacityDetail).toBeUndefined();
    expect(r.issue).toContain('host spawn capacity saturated');
  });
});
