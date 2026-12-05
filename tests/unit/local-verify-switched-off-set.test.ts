import { describe, it, expect } from 'vitest';
import { measureSwitchedOff, parseUniverseOutput, diffSets, withOneRetry, type EvalResult } from '../../src/localVerify/switchedOffSet.js';

const ok = (keys: string[]): EvalResult => ({ ok: true, keys });
const fail = (retryable = true): EvalResult => ({ ok: false, reason: 'timeout', retryable });
function deps(head: EvalResult[], main: EvalResult) {
  const calls = { head: 0 };
  return {
    calls,
    d: {
      evaluateHead: async () => head[Math.min(calls.head++, head.length - 1)],
      main,
    },
  };
}

describe('the switched-off set step (fix-classification §4)', () => {
  it('measures added and left using the precomputed main baseline', async () => {
    const { d } = deps([ok(['a', 'new'])], ok(['a', 'gone']));
    expect(await measureSwitchedOff(d)).toEqual({ status: 'measured', added: ['new'], left: ['gone'] });
  });
  it('does not evaluate the merge tree when the trusted baseline is unavailable', async () => {
    const { d, calls } = deps([ok(['a'])], fail());
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'unmeasurable', reason: expect.stringMatching(/^main:/) });
    expect(calls.head).toBe(0);
  });
  it('re-measures once on a timeout or loader failure, and that result replaces it', async () => {
    const { d, calls } = deps([fail(), ok(['a'])], ok(['a']));
    expect((await measureSwitchedOff(d)).status).toBe('measured');
    expect(calls.head).toBe(2);
  });
  it('can retry the trusted baseline before comparing it', async () => {
    let attempts = 0;
    const main = await withOneRetry(async () => (attempts++ === 0 ? fail() : ok(['a'])), 'main');
    const { d } = deps([ok(['a'])], main);
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'measured', added: [], left: [] });
    expect(attempts).toBe(2);
  });
  it('does not retry a non-retryable failure', async () => {
    const { d, calls } = deps([fail(false)], ok([]));
    expect((await measureSwitchedOff(d)).status).toBe('unmeasurable');
    expect(calls.head).toBe(1);
  });
  it('never throws, even if a dependency throws', async () => {
    const d = { evaluateHead: async () => { throw new Error('boom'); }, main: ok([]) };
    expect(await measureSwitchedOff(d)).toMatchObject({ status: 'unmeasurable' });
  });
  it('parses the last output line strictly', () => {
    expect(parseUniverseOutput('vite noise\n["b","a","a"]\n')).toEqual(['a', 'b']);
    expect(parseUniverseOutput('not json')).toBeNull();
    expect(parseUniverseOutput('[1,2]')).toBeNull();
    expect(diffSets(['x', 'y'], ['y', 'z'])).toEqual({ added: ['z'], left: ['x'] });
  });
});
