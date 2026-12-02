import { describe, expect, it, vi } from 'vitest';
import { MessageSentinel } from '../../src/core/MessageSentinel.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

describe('emergency-stop intent', () => {
  it.each(['stop', '/stop'])('consults the model before acting on %s', async (message) => {
    const judgeEmergencyStop = vi.fn(async () => true);
    const sentinel = new MessageSentinel({ judgeEmergencyStop });

    expect(await sentinel.decideInboundDisposition(message)).toMatchObject({ disposition: 'kill', method: 'llm' });
    expect(judgeEmergencyStop).toHaveBeenCalledTimes(1);
    expect(judgeEmergencyStop).toHaveBeenCalledWith(message);
  });

  it.each(['stop asking me', "don't stop", 'the emergency stop is broken'])(
    'routes through when the model finds ordinary intent in %s',
    async (message) => {
      const judgeEmergencyStop = vi.fn(async () => false);
      const sentinel = new MessageSentinel({ judgeEmergencyStop });

      expect(await sentinel.decideInboundDisposition(message)).toMatchObject({ disposition: 'route-through', method: 'llm' });
      expect(judgeEmergencyStop).toHaveBeenCalledTimes(1);
      expect(judgeEmergencyStop).toHaveBeenCalledWith(message);
    },
  );

  it('routes a standalone stop through when no model can decide', async () => {
    const sentinel = new MessageSentinel({ judgeEmergencyStop: async () => null });
    expect(await sentinel.decideInboundDisposition('stop')).toMatchObject({ disposition: 'route-through', degraded: true });
  });

  it('routes through for confirmation when the judge rejects', async () => {
    const sentinel = new MessageSentinel({
      judgeEmergencyStop: async () => { throw new Error('judge unavailable'); },
    });
    expect(await sentinel.decideInboundDisposition('/stop')).toMatchObject({ disposition: 'route-through', degraded: true });
  });

  it('does not interpret a model explanation as an emergency verdict', async () => {
    const intelligence = { evaluate: async () => 'This is normal, not emergency-stop.' } as IntelligenceProvider;
    const sentinel = new MessageSentinel({ intelligence });
    expect(await sentinel.decideInboundDisposition('stop asking me')).toMatchObject({ disposition: 'route-through', degraded: true });
  });
});
