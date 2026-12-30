/** The five-minute check looks at the screen twice: old words on a still screen are no work. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { screenChanges, SCREEN_LOOK_GAP_MS } from '../../src/monitoring/screenChanges.js';

describe('screenChanges', () => {
  afterEach(() => { vi.useRealTimers(); });
  it.each([
    ['old tool names on a still screen', ['Read Bash 1200 tokens', 'Read Bash 1200 tokens'], false],
    ['a running clock', ['Working (12s)', 'Working (17s)'], true],
    ['no screen at the first look', [null, 'Working (17s)'], false],
    ['no screen at the second look', ['Working (12s)', null], false],
  ])('%s', async (_name, looks, works) => {
    vi.useFakeTimers();
    const screens = [...looks];
    const answer = screenChanges(() => screens.shift() ?? null);
    await vi.advanceTimersByTimeAsync(SCREEN_LOOK_GAP_MS);
    expect(await answer).toBe(works);
  });
});
