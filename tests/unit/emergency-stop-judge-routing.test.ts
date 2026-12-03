import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildEmergencyStopJudge } from '../../src/core/emergencyStopJudge.js';
import type { JudgmentProvenanceLog } from '../../src/core/JudgmentProvenanceLog.js';

vi.mock('../../src/core/SecretStore.js', () => ({
  SecretStore: class {
    get() { return 'test-key'; }
  },
}));

function setup(probability: number, lunaAnswer: string) {
  const jev = vi.fn(async () => new Response(JSON.stringify({
    model: 'jev-1.13.0', answers: { decision: { noul: probability } },
  })));
  vi.stubGlobal('fetch', jev);
  const evaluate = vi.fn(async () => lunaAnswer);
  const recordDecisionFlushed = vi.fn(async () => 'decision-id');
  const judge = buildEmergencyStopJudge({
    stateDir: '/unused-in-test',
    luna: { evaluate },
    provenance: () => ({ recordDecisionFlushed } as unknown as JudgmentProvenanceLog),
  });
  return { judge, jev, evaluate, recordDecisionFlushed };
}

afterEach(() => vi.unstubAllGlobals());

describe('emergency-stop model routing', () => {
  it('uses and records a clear Jev judgment without calling Luna', async () => {
    const { judge, jev, evaluate, recordDecisionFlushed } = setup(0.99, 'no');
    expect(await judge('Stop everything now')).toBe(true);
    expect(jev).toHaveBeenCalledTimes(1);
    expect(evaluate).not.toHaveBeenCalled();
    expect(recordDecisionFlushed).toHaveBeenCalledWith(expect.objectContaining({
      decisionPoint: 'emergency-stop-intent', decision: 'yes', model: 'jev-1.13.0',
    }));
  });

  it('routes uncertain Jev results to the exact Luna model and records its decision', async () => {
    const { judge, evaluate, recordDecisionFlushed } = setup(0.5, 'no');
    expect(await judge('Stop asking me')).toBe(false);
    expect(evaluate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      strictModelPin: true, requiredRoute: { framework: 'codex-cli', modelId: 'gpt-6-luna' },
    }));
    expect(recordDecisionFlushed).toHaveBeenCalledWith(expect.objectContaining({ decision: 'no', model: 'gpt-6-luna' }));
  });

  it('returns no decision if Luna provides no valid verdict', async () => {
    const { judge } = setup(0.5, 'I cannot tell.');
    expect(await judge('stop')).toBeNull();
  });
});
