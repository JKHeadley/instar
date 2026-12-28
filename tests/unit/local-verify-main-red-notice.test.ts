import { describe, it, expect } from 'vitest';
import { MainRedNotice } from '../../src/localVerify/mainRedNotice.js';

describe('MainRedNotice: one message per red state, one when green', () => {
  it('announces a red head once, with the failing file and the head', () => {
    const n = new MainRedNotice();
    const m = n.onRed('91a55da3a068224ece73f0b3', ['scripts/lint-model-registry-freshness.mjs'], 6);
    expect(m?.subject).toContain('91a55da3a068');
    expect(m?.body).toContain('scripts/lint-model-registry-freshness.mjs');
    expect(m?.body).toContain('6 PRs held');
    expect(new MainRedNotice().onRed('91a55da3a068224ece73f0b3', [], null)?.body).toContain('No PR is held for it.');
    expect(m?.body).toContain('last green commit (unknown)');
    const range = new MainRedNotice().onRed('d'.repeat(40), [], 0, 'a'.repeat(40));
    expect(range?.body).toContain('a'.repeat(40));
    expect(range?.body).toContain('d'.repeat(40));
    expect(n.onRed('91a55da3a068224ece73f0b3', ['scripts/lint-model-registry-freshness.mjs'], 7)).toBeNull();
  });

  it('stays quiet when main stays red on a new head, and announces the next red after green', () => {
    const n = new MainRedNotice();
    n.onRed('aaaaaaaaaaaaaaaa', ['a.ts'], 1);
    expect(n.onRed('bbbbbbbbbbbbbbbb', ['a.ts'], 1)).toBeNull();
    n.onGreen('cccccccccccccccc');
    expect(n.onRed('dddddddddddddddd', ['a.ts'], 1)?.subject).toContain('dddddddddddd');
  });

  it('announces green once, only after a red was announced', () => {
    const n = new MainRedNotice();
    expect(n.onGreen('cccccccccccccccc')).toBeNull();
    n.onRed('aaaaaaaaaaaaaaaa', ['a.ts'], 1);
    expect(n.onGreen('cccccccccccccccc')?.subject).toBe('Main is green again on cccccccccccc');
    expect(n.onGreen('cccccccccccccccc')).toBeNull();
  });
});
