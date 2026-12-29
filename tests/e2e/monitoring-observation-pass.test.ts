import { describe, expect, it, vi } from 'vitest';
import { ContextWedgeSentinel } from '../../src/monitoring/ContextWedgeSentinel.js';
import { buildContextWedgeDeps } from '../../src/monitoring/sentinelWiring.js';

describe('A grouped observation in the running context monitor', () => {
  it('checks a suspected wedge directly and keeps a recovered session', async () => {
    vi.useFakeTimers();
    const freshRespawn = vi.fn(async () => true);
    const direct = vi.fn(async () => 'work resumed');
    const detected = vi.fn();
    const sentinel = new ContextWedgeSentinel(buildContextWedgeDeps({
      sessions: {
        listRunningSessions: () => [{ tmuxSession: 'garden' }],
        isSessionAlive: () => true,
        sendKey: () => false,
        captureOutput: () => null,
        captureOutputAsync: direct,
        observeScreens: async () => () =>
          'API Error: 400 messages.9.content.20: `thinking` or `redacted_thinking` blocks in the latest assistant message cannot be modified.',
      },
      escalate: async () => {}, autoRecovery: { enabled: true }, freshRespawn,
    }));
    try {
      sentinel.on('detected', detected);
      sentinel.tick();
      await vi.advanceTimersByTimeAsync(0);
      expect(detected).toHaveBeenCalledTimes(1);
      expect(direct).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(sentinel.effectiveTiming.confirmWindowMs);
      expect(direct).toHaveBeenCalledWith('garden', 30);
      expect(freshRespawn).not.toHaveBeenCalled();
    } finally {
      sentinel.shutdown();
      vi.useRealTimers();
    }
  });
});
