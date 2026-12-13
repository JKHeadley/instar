import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { executionFailureCategory } from '../../../src/messaging/telegram-origin/TelegramOriginService.js';
import { compileOriginWorker } from '../../helpers/telegramOriginStore.js';
import { lateCapacityHarness } from '../../helpers/telegramLateCapacity.js';

let worker: URL;
const closes: Array<() => Promise<void>> = [];
beforeAll(async () => { worker = await compileOriginWorker(); });
afterEach(async () => {
  for (const close of closes.splice(0)) await close();
  vi.restoreAllMocks();
});

const PRIVATE = 'Dear Justin, the private plan for Tuesday is ready';

describe('the catch-all execution hold names where it failed, never what the error said', () => {
  it('an Error carrying private text: the hold is unchanged and the line has only fixed labels', async () => {
    const h = await lateCapacityHarness(worker); closes.push(h.close);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(h.runtime.service, 'executePreparedBot').mockRejectedValue(new TypeError(PRIVATE));
    await expect(h.send()).rejects.toMatchObject({ reason: 'origin-execution-state-unavailable' });
    const lines = warn.mock.calls.map((call) => call.map(String).join(' '));
    expect(lines.some((line) => /^\[telegram-origin\] origin-execution-state-unavailable: held \S+ at execute \(type-error\)$/.test(line))).toBe(true);
    expect(lines.join('\n')).not.toContain('private plan');
  });

  it('a thrown object whose string conversion throws: still held, logged as non-error-thrown', async () => {
    const h = await lateCapacityHarness(worker); closes.push(h.close);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hostile = { toString() { throw new Error('boom'); }, note: PRIVATE };
    vi.spyOn(h.runtime.service, 'executePreparedBot').mockImplementation(async () => { throw hostile; });
    await expect(h.send()).rejects.toMatchObject({ reason: 'origin-execution-state-unavailable' });
    const lines = warn.mock.calls.map((call) => call.map(String).join(' '));
    expect(lines.some((line) => line.endsWith(' at execute (non-error-thrown)'))).toBe(true);
    expect(lines.join('\n')).not.toContain('private plan');
  });

  it('maps only to fixed labels', () => {
    expect([new RangeError(PRIVATE), new SyntaxError(PRIVATE), new Error(PRIVATE), PRIVATE, null].map(executionFailureCategory))
      .toEqual(['range-error', 'syntax-error', 'error', 'non-error-thrown', 'non-error-thrown']);
  });
});
