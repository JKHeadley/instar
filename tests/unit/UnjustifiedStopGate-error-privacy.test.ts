/**
 * A failed authority call must not copy the prompt / conversation content
 * (echoed into a CLI "Command failed: claude -p <prompt>" message) into the
 * failure detail that becomes a degradation report. The detail carries only
 * a fixed error class and, when known, the exit status.
 */
import { describe, it, expect } from 'vitest';
import { UnjustifiedStopGate, type EvaluateInput } from '../../src/core/UnjustifiedStopGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const PHRASE = 'zebra-quartz-lantern-7731';

function input(): EvaluateInput {
  return {
    evidenceMetadata: { artifacts: [], signals: {}, sessionStartTs: 1_700_000_000_000 },
    untrustedContent: {
      stopReason: `stopping now ${PHRASE}`,
      recentTurns: [{ source: 'agent', text: `agent said ${PHRASE}` }],
    },
  } as EvaluateInput;
}

describe('UnjustifiedStopGate — CLI failure detail privacy', () => {
  it('llmUnavailable detail omits prompt and conversation content, keeps class and exit status', async () => {
    const intel: IntelligenceProvider = {
      evaluate: async (prompt) => {
        const err = new Error(`Claude CLI error: Command failed: /opt/example/bin/claude -p ${prompt}`) as Error & { code?: number };
        err.code = 3;
        throw err;
      },
    };
    const gate = new UnjustifiedStopGate({ intelligence: intel });
    const out = await gate.evaluate(input());
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.failure.kind).toBe('llmUnavailable');
      expect(out.failure.detail).not.toContain(PHRASE);
      expect(out.failure.detail).not.toContain('UnjustifiedStopGate authority');
      expect(out.failure.detail).not.toContain('/opt/example');
      expect(out.failure.detail).toContain('cli-exit');
      expect(out.failure.detail).toContain('exit status 3');
    }
  });
});
