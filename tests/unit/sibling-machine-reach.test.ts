import { describe, expect, it, vi } from 'vitest';
import { buildAgentReach } from '../../src/core/agent-reach.js';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';

describe('Local access evidence', () => {
  it('keeps the local account and ignores old peer data and references', async () => {
    const reach = buildAgentReach({ listProfiles: () => [{
      id: 'local', accounts: [{ service: 'garden', identity: 'orchard@example.org', owner: 'agent' }],
    }] });
    const legacy = {
      ...reach,
      otherMachines: [{ machineId: 'remote', nickname: 'Distant orchard' }],
    };
    const evaluate = vi.fn(async (_prompt: string) => JSON.stringify({
      pass: false, rule: 'B21_USER_TASK_SUBSTITUTION', issue: 'procedure',
      suggestion: 'Check available access.', siblingProfileRef: 'S1',
    }));
    const result = await new MessagingToneGate({ evaluate } as never).review(
      'Please sign in to the garden portal to renew the membership.',
      { channel: 'telegram', agentReach: legacy },
    );
    expect(evaluate).toHaveBeenCalledTimes(1);
    const prompt = evaluate.mock.calls[0][0];
    expect(prompt).toContain('orchard@example.org');
    expect(prompt).not.toContain('=== OTHER MACHINES');
    expect(prompt).not.toContain('Distant orchard');
    expect(result.rule).toBe('B21_USER_TASK_SUBSTITUTION');
    expect(result).not.toHaveProperty('siblingProfileRef');
  });
});
