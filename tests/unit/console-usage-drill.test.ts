/**
 * "Where the tokens went": a row whose dollars leave tokens out says how many. The page used to print
 * the amount alone, so it looked complete.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { usageSection } from '../../dashboard/console/usage.js';
import { buildUsageSection } from '../../dashboard/console/usage-model.js';

const fig = (total: number, equivUsd: number, unpricedTokens = 0) => ({ calls: 1, tokens: { total }, equivUsd, unpricedTokens, partialCalls: 0 });
const tree = (dim: string, rows: Array<[string, ReturnType<typeof fig>]>) => ({ ok: true, data: { root: { dim: 'agent', key: null, figure: fig(1, 1), children: rows.map(([key, figure]) => ({ dim, key, figure })) } } });
const none = { ok: false, reason: 'not part of this test' };

describe('unpriced tokens in the breakdown', () => {
  let dom: JSDOM;
  afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

  function draw(first: ReturnType<typeof tree>, next?: ReturnType<typeof tree>) {
    dom = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('window', dom.window); vi.stubGlobal('document', dom.window.document);
    const get = vi.fn(async () => next);
    const model = buildUsageSection({ summary: { ok: true, data: { total: fig(1, 1), machines: [] } }, tree: first, series: none, topTopic: none, topJob: none, topFeature: none, coverage: none } as never,
      { machineName: (id: string) => `Machine ${id}` } as never);
    dom.window.document.body.append(usageSection(model, { get, sinceMs: 0, state: { split: 'model', path: [] }, repaint: () => {} } as never));
    const rows = () => [...dom.window.document.querySelectorAll('.usage-drill .usage-row')].map((r) => [...r.querySelectorAll('.usage-row-label, .usage-row-value')].map((x) => x.textContent));
    return { rows, get, open: () => (dom.window.document.querySelector('.usage-drill .usage-row') as unknown as { click(): void }).click() };
  }

  it('a row with unpriced tokens says how many the amount leaves out; the fully priced row beside it does not', () => {
    const { rows } = draw(tree('machine', [['A', fig(5_000_000, 1200, 400_000)], ['B', fig(1_000_000, 2)]]));
    expect(rows()).toEqual([
      ['Machine A', '5.0M · $1200.00', '400k with no published price, not in the cost'],
      ['Machine B', '1.0M · $2.00'],
    ]);
  });

  it('a level opened with a tap says it too', async () => {
    const { rows, get, open } = draw(tree('machine', [['A', fig(3000, 1)]]), tree('framework', [['codex-cli', fig(3000, 1, 500)]]));
    open();
    await vi.waitFor(() => expect(rows()[0][0]).toBe('Codex'), { timeout: 5000, interval: 10 });
    expect(get).toHaveBeenCalledTimes(1);
    expect(rows()).toEqual([['Codex', '3,000 · $1.00', '500 with no published price, not in the cost']]);
  });

  it('fully priced rows stay as they were, also without a count in the answer', () => {
    const old = fig(3000, 1) as Partial<ReturnType<typeof fig>>; delete old.unpricedTokens;
    const { rows } = draw(tree('machine', [['A', fig(3000, 1)], ['B', old as ReturnType<typeof fig>]]));
    expect(rows()).toEqual([['Machine A', '3,000 · $1.00'], ['Machine B', '3,000 · $1.00']]);
  });
});
