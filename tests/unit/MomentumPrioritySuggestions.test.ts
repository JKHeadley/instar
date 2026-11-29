import { describe, it, expect } from 'vitest';
import { filterProposals, parseAnswer, cardText, suggestionId } from '../../src/core/MomentumPrioritySuggestions.js';

const P = (key: string, from: 'high' | 'normal' | 'low', to: 'high' | 'normal' | 'low', evidenceAt = 10) => ({ conversationKey: key, from, to, why: 'w', evidenceAt });
const ctx = (over: Record<string, unknown> = {}) => ({ date: '2026-11-29', current: () => 'normal' as const, verdicts: [], alreadyToday: new Set<string>(), ...over });

describe('MomentumPrioritySuggestions', () => {
  it('drops no-op, stale-from, duplicate and already-made-today proposals', () => {
    const out = filterProposals([P('a', 'normal', 'high'), P('a', 'normal', 'high'), P('b', 'normal', 'normal'), P('c', 'low', 'high')], ctx());
    expect(out.map((s) => s.conversationKey)).toEqual(['a']);
    expect(filterProposals([P('a', 'normal', 'high')], ctx({ alreadyToday: new Set([suggestionId('2026-11-29', 'a', 'high')]) }))).toEqual([]);
  });

  it('a refused suggestion returns only with evidence newer than the refusal', () => {
    const verdicts = [{ suggestionId: 'x', conversationKey: 'a', to: 'high' as const, verdict: 'no' as const, at: 50 }];
    expect(filterProposals([P('a', 'normal', 'high', 40)], ctx({ verdicts }))).toEqual([]);
    expect(filterProposals([P('a', 'normal', 'high', 60)], ctx({ verdicts }))).toHaveLength(1);
  });

  it('parses answers strictly; anything else asks again', () => {
    expect(parseAnswer('1, 3', 3)).toEqual(['yes', 'no', 'yes']);
    expect(parseAnswer('All', 2)).toEqual(['yes', 'yes']);
    expect(parseAnswer('none', 2)).toEqual(['no', 'no']);
    expect(parseAnswer('4', 3)).toBeNull();
    expect(parseAnswer('yes to the first one', 3)).toBeNull();
  });

  it('one card per assessment, none when empty', () => {
    expect(cardText([], () => 't')).toBeNull();
    const c = cardText(filterProposals([P('a', 'normal', 'high')], ctx()), () => 'Easy Setup')!;
    expect(c.need).toContain('1. Easy Setup: Normal → High.');
    expect(c.need).toContain('Nothing changes unless you set it');
  });
});
