/**
 * A child call ended by its own timeout says so. Before, a timed-out `ps` read of the isolated
 * group came back as "process group did not exit", the same as a group that really stayed alive
 * (realExecPreflight failed that way twice under load since 12 Dec, then passed alone).
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { killedByOwnTimeout } from '../../../src/localVerify/orchestratorSeams.js';
import { groupNotQuiescentReason } from '../../../src/localVerify/runFocusedPreflight.js';

function thrown(fn: () => unknown): unknown {
  try { fn(); } catch (err) { return err; }
  throw new Error('expected a throw');
}

describe('a synchronous child call ended by its own timeout', () => {
  it('is told apart from one that failed by itself', () => {
    expect(killedByOwnTimeout(thrown(() => execFileSync('sleep', ['5'], { timeout: 50 })))).toBe(true);
    expect(killedByOwnTimeout(thrown(() => execFileSync('sh', ['-c', 'exit 3'], { timeout: 5_000 })))).toBe(false);
    expect(killedByOwnTimeout(null)).toBe(false);
    expect(killedByOwnTimeout(new Error('ENOENT'))).toBe(false);
  });
});

describe('the preflight cleanup reason', () => {
  it('names a timed-out group read, and keeps the old text for a group that did not exit', () => {
    expect(groupNotQuiescentReason({ groupReadDeadlineKilled: true })).toBe('process group unknown: its last ps read was ended by its own timeout');
    expect(groupNotQuiescentReason({ groupReadUnknown: true })).toContain('no conclusive final read');
    expect(groupNotQuiescentReason({})).toBe('process group did not exit');
  });
});
