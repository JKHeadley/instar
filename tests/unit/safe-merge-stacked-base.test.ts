import { describe, expect, it } from 'vitest';
import { capabilities, parseArgs, runStackedMergeWithGuard, stackedBaseRefusal, stackedMainHealthRefusal, UsageError } from '../../scripts/safe-merge.mjs';

describe('stacked-tree merge base guard', () => {
  const base = 'a'.repeat(40);
  const head = 'b'.repeat(40);
  const current = { state: 'OPEN', baseRefName: 'main', baseRefOid: '9'.repeat(40), headRefOid: head, isDraft: false, title: 'safe change', labels: [] };

  it('accepts only the exact open, unheld main base and pinned head', () => {
    expect(stackedBaseRefusal(current, base, head, base)).toBeNull();
    expect(stackedBaseRefusal({ ...current, baseRefOid: 'c'.repeat(40) }, base, head, base)).toBeNull();
    expect(stackedBaseRefusal(current, base, head, 'c'.repeat(40))).toBe('stacked-base-moved');
    expect(stackedBaseRefusal(current, base, head, null)).toBe('stacked-base-unreadable');
    expect(stackedBaseRefusal({ ...current, headRefOid: 'c'.repeat(40) }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, state: 'CLOSED' }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, isDraft: true }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, title: '[HOLD] safe change' }, base, head, base)).toBe('stacked-base-moved');
    expect(stackedBaseRefusal({ ...current, labels: [{ name: 'hold' }] }, base, head, base)).toBe('stacked-base-moved');
  });

  it('refuses an unreadable base and validates the CLI pin as a full SHA', () => {
    expect(stackedBaseRefusal(null, base, head, base)).toBe('stacked-base-unreadable');
    expect(parseArgs(['12', '--expected-base-sha', base]).expectedBaseSha).toBe(base);
    expect(() => parseArgs(['12', '--expected-base-sha', 'abc1234'])).toThrow(UsageError);
  });

  it('requires a fresh healthy main read and fails closed for red or unreadable health', () => {
    expect(stackedMainHealthRefusal({ state: 'healthy' })).toBeNull();
    expect(stackedMainHealthRefusal({ state: 'main-red' })).toBe('refused:main-red');
    expect(stackedMainHealthRefusal(null)).toBe('refused:main-red');
  });

  it('does not merge when main turns red while the final PR and live-main reads are in flight', async () => {
    const events: string[] = [];
    let health: { state: string } = { state: 'healthy' };
    const guarded = await runStackedMergeWithGuard({
      expectedBaseSha: base,
      pinnedHead: head,
      readCurrentPr: async () => { events.push('pr'); health = { state: 'main-red' }; return current; },
      readLiveMain: async () => { events.push('main'); return base; },
      readMainHealth: async () => { events.push('health'); return health; },
      merge: async () => { events.push('merge'); return 'merged'; },
    });
    expect(guarded.reason).toBe('main-red');
    expect(events).toEqual(['pr', 'main', 'health']);
    expect(events).not.toContain('merge');
  });

  it('advertises support so an older safe-merge refuses the stacked attempt', () => {
    expect(capabilities().features).toContain('expected-base-sha');
  });
});
