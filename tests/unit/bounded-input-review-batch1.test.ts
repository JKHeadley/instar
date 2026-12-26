/**
 * Bounded-input derivation review, batch 1 (STD-SUBCOUNTDOWN-bounded-input-derivation-review).
 *
 * Each case pins a BEHAVIOUR the review changed, not the wording of the code:
 *  - Gemini: the retry/defer decision reads the FULL stderr, so a capacity line
 *    printed after a long preamble still leads to a retry instead of a failure.
 *  (Job reflection's command bound is pinned in JobReflector.test.ts.)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const spawnMock = vi.fn();
vi.mock('../../src/providers/adapters/gemini-cli/transport/geminiSpawn.js', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, spawnGeminiAndWait: (...args: unknown[]) => spawnMock(...args) };
});

import { GeminiCliIntelligenceProvider } from '../../src/core/GeminiCliIntelligenceProvider.js';

describe('Gemini provider — capacity decision reads the whole stderr', () => {
  beforeEach(() => spawnMock.mockReset());

  it('retries when the RESOURCE_EXHAUSTED line comes after 2,000 chars of preamble', async () => {
    const preamble = 'warning: deprecated flag\n'.repeat(80); // ~2,000 chars, no capacity words
    spawnMock
      .mockResolvedValueOnce({ exitCode: 1, stdout: '', stderr: `${preamble}Error 429 RESOURCE_EXHAUSTED: retry after 0s` })
      .mockResolvedValueOnce({ exitCode: 0, stdout: 'ok', stderr: '' });
    const p = new GeminiCliIntelligenceProvider({ geminiPath: '/bin/false', capacityPolicy: { backoffMs: 1 } });
    await expect(p.evaluate('hi', { model: 'fast' })).resolves.toBe('ok');
    expect(spawnMock).toHaveBeenCalledTimes(2);
  });

  it('a non-capacity failure still fails, and its long stderr is disclosed as cut', async () => {
    spawnMock.mockResolvedValueOnce({ exitCode: 2, stdout: '', stderr: 'boom '.repeat(1000) });
    const p = new GeminiCliIntelligenceProvider({ geminiPath: '/bin/false' });
    const err = await p.evaluate('hi').catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/^Gemini CLI exited 2 — boom/);
    expect((err as Error).message).toContain('[BOUNDED INPUT:');
  });
});
