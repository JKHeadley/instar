import { describe, it, expect } from 'vitest';
import { measureSwitchedOff, parseUniverseOutput, diffSets, type EvalResult } from '../../src/localVerify/switchedOffSet.js';

const ok = (keys: string[]): EvalResult => ({ ok: true, keys });
const fail = (retryable = true): EvalResult => ({ ok: false, reason: 'timeout', retryable });
function deps(head: EvalResult[], main: EvalResult[], cached: string[] | null = null) {
  const calls = { head: 0, main: 0, set: [] as string[][] };
  return {
    calls,
    d: {
      evaluateHead: async () => head[Math.min(calls.head++, head.length - 1)],
      evaluateMain: async () => main[Math.min(calls.main++, main.length - 1)],
      cache: { get: () => cached, set: (k: string[]) => { calls.set.push(k); } },
    },
  };
}

describe('the switched-off set step (fix-classification §4)', () => {
  it('measures added and left between main and the merge tree', async () => {
    const { d, calls } = deps([ok(['a', 'new'])], [ok(['a', 'gone'])]);
    expect(await measureSwitchedOff(d)).toEqual({ status: 'measured', added: ['new'], left: ['gone'] });
    expect(calls.set).toEqual([['a', 'gone']]); // main cached on success
  });
  it('uses main\'s cached result and does not evaluate main again', async () => {
    const { d, calls } = deps([ok(['a'])], [fail()], ['a']);
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'measured', added: [], left: [] });
    expect(calls.main).toBe(0);
  });
  it('re-measures once on a timeout or loader failure, and that result replaces it', async () => {
    const { d, calls } = deps([fail(), ok(['a'])], [ok(['a'])]);
    expect((await measureSwitchedOff(d)).status).toBe('measured');
    expect(calls.head).toBe(2);
  });
  it('stays unmeasurable after the one re-measure, and never caches a failure', async () => {
    const { d, calls } = deps([ok(['a'])], [fail(), fail()]);
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'unmeasurable', reason: expect.stringMatching(/^main:/) });
    expect(calls.main).toBe(2);
    expect(calls.set).toEqual([]);
  });
  it('does not retry a non-retryable failure', async () => {
    const { d, calls } = deps([fail(false)], [ok([])]);
    expect((await measureSwitchedOff(d)).status).toBe('unmeasurable');
    expect(calls.head).toBe(1);
  });
  it('never throws, even if a dependency throws', async () => {
    const d = { evaluateHead: async () => { throw new Error('boom'); }, evaluateMain: async () => ok([]), cache: { get: () => null, set: () => {} } };
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'unmeasurable' });
  });
  it('parses the last output line strictly', () => {
    expect(parseUniverseOutput('vite noise\n["b","a","a"]\n')).toEqual(['a', 'b']);
    expect(parseUniverseOutput('not json')).toBeNull();
    expect(parseUniverseOutput('[1,2]')).toBeNull();
    expect(diffSets(['x', 'y'], ['y', 'z'])).toEqual({ added: ['z'], left: ['x'] });
  });
});
