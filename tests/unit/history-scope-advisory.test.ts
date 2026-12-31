// All candidate messages in this fixture are synthetic illustrations.
import { describe, expect, it, vi } from 'vitest';
import { CORRECTS_EARLIER_RULE, MessagingToneGate, VALID_RULES, RULE_CLASSES, RULE_DISPOSITIONS, resolveRuleDisposition, resolveToneGateOperatorConfig } from '../../src/core/MessagingToneGate.js';
import type { ToneGateConfig } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceOptions, IntelligenceProvider } from '../../src/core/types.js';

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

describe('the correction question asked alone, where only the light model checks', () => {
  const correction = 'Correction: I said the bakery opens at eight, it is nine.';
  const PASS = JSON.stringify({ pass: true, rule: '', issue: '' });
  const HELD = JSON.stringify({ pass: false, rule: 'B29_CORRECTS_EARLIER', issue: 'It corrects an opening time.' });
  const LEAK = JSON.stringify({ pass: false, rule: 'B6_ENV_VAR', issue: 'x', suggestion: 'y' });
  function agent(o: { alone?: () => Promise<string>; ordinary?: string; provider?: Partial<IntelligenceProvider>; config?: ToneGateConfig; brake?: () => boolean } = {}) {
    const calls: Array<{ question: 'alone' | 'ordinary'; prompt: string; opts?: IntelligenceOptions }> = [];
    const gate = new MessagingToneGate({ singleSubscription: true, frameworkId: 'claude-code', evaluate: async (prompt, opts) => {
      const question = prompt.startsWith('You check ONE message') ? 'alone' : 'ordinary';
      calls.push({ question, prompt, opts });
      opts?.provenance?.onCorrelationId?.(question);
      return question === 'alone' ? (o.alone ?? (async () => HELD))() : o.ordinary ?? PASS;
    }, ...o.provider } as IntelligenceProvider, o.config ?? {});
    if (o.brake) gate.setCorrectionBrake?.(o.brake);
    const send = (context = {}) => gate.review(correction, { channel: 'telegram', askCorrections: true, ...context });
    return { calls, send, asked: () => calls.map((c) => c.question).sort() };
  }

  it('hands a correction back as a hint, on the subscription, with its own mark in the record', async () => {
    const a = agent();
    const recentMessages = Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? 'agent' as const : 'user' as const, text: `line ${i}` }));
    expect(await a.send({ recentMessages })).toMatchObject({ pass: false, rule: 'B29_CORRECTS_EARLIER', advisory: true, decisionRef: 'alone' });
    const alone = a.calls.find((c) => c.question === 'alone')!, ordinary = a.calls.find((c) => c.question === 'ordinary')!;
    expect(alone.opts).toMatchObject({ model: 'balanced', singleSubscription: true, pinnedFramework: 'claude-code' });
    expect(alone.opts?.provenance?.promptId).not.toBe(ordinary.opts?.provenance?.promptId);
    expect(alone.prompt).toContain(CORRECTS_EARLIER_RULE.slice(CORRECTS_EARLIER_RULE.indexOf('- **B29')));
    expect(alone.prompt).toContain(JSON.stringify(correction));
    expect(alone.prompt).toContain('USER: "line 2"');
    expect(alone.prompt).not.toContain('line 1"');
    expect(ordinary.prompt).not.toContain('B29_CORRECTS_EARLIER');
  });

  it('sends an ordinary reply, and what the light check finds comes first', async () => {
    const plain = agent({ alone: async () => PASS });
    expect((await plain.send()).pass).toBe(true);
    expect(plain.asked()).toEqual(['alone', 'ordinary']);
    expect(await agent({ ordinary: LEAK }).send()).toMatchObject({ pass: false, rule: 'B6_ENV_VAR', decisionRef: 'ordinary' });
  });

  it.each([
    ['fails', async () => { throw new Error('unavailable'); }],
    ['cannot be read', async () => 'perhaps'],
    ['names another rule', async () => LEAK],
  ])('never holds a reply when the question %s', async (_how, alone) => {
    expect((await agent({ alone }).send()).pass).toBe(true);
  });

  it('waits ten seconds at most, and less when the whole check has less time', async () => {
    vi.useFakeTimers();
    try {
      for (const [left, wait] of [[20_000, 10_000], [5_000, 4_000]]) {
        const a = agent({ alone: () => new Promise<string>(() => {}) });
        let done = false;
        const sent = a.send({ deadlineAt: Date.now() + left }).then((r) => { done = true; return r; });
        await vi.advanceTimersByTimeAsync(wait - 1);
        expect(done).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect((await sent).pass).toBe(true);
        expect(a.calls.find((c) => c.question === 'alone')!.opts?.signal?.aborted).toBe(true);
      }
    } finally { vi.useRealTimers(); }
  });

  it.each<[string, Parameters<typeof agent>[0], object]>([
    ['only Gemini answers', { provider: { frameworkId: 'gemini-cli' } }, {}],
    ['there is no subscription', { provider: { singleSubscription: false } }, {}],
    ['the chooser of engines knows no subscription', { provider: { subscriptionOn: () => false } }, {}],
    ['the quota brake is on', { brake: () => false }, {}],
    ['the quota cannot be read', { brake: () => { throw new Error('no figures'); } }, {}],
    ['the owner switched it off', { config: resolveToneGateOperatorConfig({ toneGate: { correctionCheck: { enabled: false } } }) }, {}],
    ['no writer can react (job, resend, notice, second try with a harm)', {}, { askCorrections: false }],
  ])('is not asked, and the reply goes out, when %s', async (_when, options, context) => {
    const a = agent(options);
    expect((await a.send(context)).pass).toBe(true);
    expect(a.asked()).toEqual(['ordinary']);
  });

  it.each<[string, Partial<IntelligenceProvider>, string]>([
    ['only Codex answers', { frameworkId: 'codex-cli' }, 'codex-cli'],
    ['both are signed in', { subscriptionOn: () => true, defaultFramework: 'claude-code' }, 'claude-code'],
    ['the agent runs on Codex, and a Claude program is there too', { subscriptionOn: () => true, defaultFramework: 'codex-cli' }, 'codex-cli'],
    ['the agent runs on Codex, and only Claude has a subscription', { subscriptionOn: (f) => f === 'claude-code', defaultFramework: 'codex-cli' }, 'claude-code'],
  ])('asks one engine once when %s', async (_when, provider, engine) => {
    const a = agent({ provider, alone: async () => { throw new Error('unavailable'); } });
    expect((await a.send()).pass).toBe(true);
    expect(a.calls.filter((c) => c.question === 'alone').map((c) => c.opts?.pinnedFramework)).toEqual([engine]);
  });

  it('is never a second question where the stronger check already asks it', async () => {
    const a = agent({ config: { strongCheck: { enabled: true } } });
    await a.send();
    expect(a.calls.map((c) => [c.question, c.opts?.model])).toEqual([['ordinary', 'balanced']]);
  });

  describe('where the stronger check gives no answer', () => {
    const TAKES_BACK = async () => HELD;
    function strongAgent(o: { strong?: () => Promise<string>; light?: string; alone?: () => Promise<string>; config?: ToneGateConfig; brake?: () => boolean } = {}) {
      const calls: Array<{ question: string; promptId?: string }> = [];
      const gate = new MessagingToneGate({ singleSubscription: true, frameworkId: 'claude-code', evaluate: async (prompt, opts) => {
        const question = prompt.startsWith('You check ONE message') ? 'alone' : opts?.model === 'balanced' ? 'strong' : 'light';
        calls.push({ question, promptId: opts?.provenance?.promptId });
        opts?.provenance?.onCorrelationId?.(question);
        return question === 'alone' ? (o.alone ?? TAKES_BACK)() : question === 'strong' ? (o.strong ?? (async () => ''))() : o.light ?? PASS;
      } } as IntelligenceProvider, { strongCheck: { enabled: true }, ...o.config });
      if (o.brake) gate.setCorrectionBrake?.(o.brake);
      const send = (context = {}) => gate.review(correction, { channel: 'telegram', askCorrections: true, ...context });
      return { calls, send, asked: () => calls.map((c) => c.question).sort() };
    }

    it('hands a correction back, asked once beside the light call, with a mark of its own', async () => {
      const a = strongAgent();
      expect(await a.send()).toMatchObject({ pass: false, rule: 'B29_CORRECTS_EARLIER', advisory: true, decisionRef: 'alone' });
      expect(a.asked()).toEqual(['alone', 'light', 'strong']);
      expect(a.calls.find((c) => c.question === 'alone')!.promptId).toBe('tone-gate-b29-stand-in-v1');
    });

    it('is not asked when the stronger check answers in time, whatever it says', async () => {
      for (const strong of [async () => PASS, async () => LEAK]) {
        const a = strongAgent({ strong });
        expect((await a.send()).pass).toBe((await strong()) === PASS);
        expect(a.asked()).toEqual(['strong']);
      }
    });

    it('lets the message go when the harm is named, the owner switched it off, or the question fails', async () => {
      const named = strongAgent();
      expect((await named.send({ askCorrections: false })).pass).toBe(true);
      const off = strongAgent({ config: { correctionCheck: { enabled: false } } });
      expect((await off.send()).pass).toBe(true);
      for (const a of [named, off]) expect(a.asked()).toEqual(['light', 'strong']);
      for (const alone of [async () => { throw new Error('unavailable'); }, async () => 'perhaps', async () => LEAK]) {
        expect((await strongAgent({ alone }).send()).pass).toBe(true);
      }
    });

    it('is asked while the quota brake is on too, as the stronger check would have been', async () => {
      const a = strongAgent({ brake: () => false });
      expect(await a.send()).toMatchObject({ pass: false, rule: 'B29_CORRECTS_EARLIER' });
    });

    it('leaves the reason of the light check when that one holds the message', async () => {
      expect(await strongAgent({ light: LEAK }).send()).toMatchObject({ pass: false, rule: 'B6_ENV_VAR', decisionRef: 'light' });
    });

    it('keeps the writer waiting six seconds at most behind the ten of the stronger check', async () => {
      vi.useFakeTimers();
      try {
        const never = () => new Promise<string>(() => {});
        const a = strongAgent({ strong: never, alone: never });
        let done = false;
        const sent = a.send({ deadlineAt: Date.now() + 40_000 }).then((r) => { done = true; return r; });
        await vi.advanceTimersByTimeAsync(9_999);
        expect(a.asked()).toEqual(['strong']);
        await vi.advanceTimersByTimeAsync(1);
        expect(a.asked()).toEqual(['alone', 'light', 'strong']);
        await vi.advanceTimersByTimeAsync(5_999);
        expect(done).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect((await sent).pass).toBe(true);
      } finally { vi.useRealTimers(); }
    });
  });
});
