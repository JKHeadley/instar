import { describe, expect, it, vi } from 'vitest';
import { exactStopPhrases, isExactStopMessage, MessageSentinel, normalizeTelegramStopCommand } from '../../src/core/MessageSentinel.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

describe('emergency-stop intent', () => {
  it.each(exactStopPhrases())('stops immediately on %s', async (message) => {
    const judgeEmergencyStop = vi.fn(async () => true);
    const sentinel = new MessageSentinel({ judgeEmergencyStop });

    expect(await sentinel.decideInboundDisposition(message, undefined, undefined, true)).toMatchObject({ disposition: 'kill', method: 'fast-path' });
    expect(judgeEmergencyStop).not.toHaveBeenCalled();
  });

  it.each(['Stop everything.', 'STOP EVERYTHING!', 'Please stop.', 'Stop now!!!', 'Stop it.', 'Don\u2019t do that!', ' stop!!! '])(
    'stops on %s as typed on a phone while no model answers',
    async (message) => {
      const judgeEmergencyStop = vi.fn(async () => null);
      const sentinel = new MessageSentinel({ judgeEmergencyStop });
      expect(await sentinel.decideInboundDisposition(message, undefined, undefined, true)).toMatchObject({ disposition: 'kill', method: 'fast-path' });
      expect(judgeEmergencyStop).not.toHaveBeenCalled();
    },
  );

  it('lists every phrase with every end mark, for the server and for clients', () => {
    const forms = exactStopPhrases();
    const bare = forms.filter((entry) => !entry.startsWith('/') && !/[.!]$/.test(entry));
    expect(bare.length).toBeGreaterThan(30);
    for (const phrase of bare) {
      expect(forms).toEqual(expect.arrayContaining(['.', '!', '!!', '!!!'].map((marks) => phrase + marks)));
    }
  });

  it.each(['Stop the build.', 'stop?', 'Don\u2019t stop.', 'Stop. Then read the log.', 'stop everything but the build!', '...', '/stop the build.', 'Echo, stop'])(
    'leaves %s to the model',
    (message) => { expect(isExactStopMessage(message)).toBe(false); },
  );

  it.each(['stop asking me', "don't stop", 'the emergency stop is broken'])(
    'routes through when the model finds ordinary intent in %s',
    async (message) => {
      const judgeEmergencyStop = vi.fn(async () => false);
      const sentinel = new MessageSentinel({ judgeEmergencyStop });

      expect(await sentinel.decideInboundDisposition(message, undefined, undefined, true)).toMatchObject({ disposition: 'route-through', method: 'llm' });
      expect(judgeEmergencyStop).toHaveBeenCalledTimes(1);
      expect(judgeEmergencyStop).toHaveBeenCalledWith(message);
    },
  );

  it('routes a conversational request through when no model can decide', async () => {
    const sentinel = new MessageSentinel({ judgeEmergencyStop: async () => null });
    expect(await sentinel.decideInboundDisposition('Please end the current work', undefined, undefined, true)).toMatchObject({ disposition: 'route-through', degraded: true });
  });

  it('routes through normally when the judge rejects', async () => {
    const sentinel = new MessageSentinel({
      judgeEmergencyStop: async () => { throw new Error('judge unavailable'); },
    });
    expect(await sentinel.decideInboundDisposition('Please end the current work', undefined, undefined, true)).toMatchObject({ disposition: 'route-through', degraded: true });
  });

  it('stops waiting for the judge after eight seconds even when reporting throws', async () => {
    vi.useFakeTimers();
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {
      throw new Error('reporting unavailable');
    });
    try {
      const judgeEmergencyStop = vi.fn(() => new Promise<boolean>(() => {}));
      const pending = new MessageSentinel({ judgeEmergencyStop }).decideInboundDisposition('Could you halt the current work?', undefined, undefined, true);
      await vi.advanceTimersByTimeAsync(8_000);
      expect(await pending).toMatchObject({ disposition: 'route-through', degraded: true });
    } finally {
      report.mockRestore();
      vi.useRealTimers();
    }
  });

  it.each([
    ['/stop@Echo_Bot', 'echo_bot', '/stop'],
    ['/stop@other_bot', 'echo_bot', '/stop@other_bot'],
    ['/stop@echo_bot please', 'echo_bot', '/stop@echo_bot please'],
    ['STOP.', 'echo_bot', 'STOP.'],
    ['Stop!!!!', 'echo_bot', 'Stop!!!!'],
    ['stop?', 'echo_bot', 'stop?'],
  ])('normalizes only an exact command (%s)', (text, bot, expected) => {
    expect(normalizeTelegramStopCommand(text, bot)).toBe(expected);
  });

  it('does not select the Telegram judge on other channels', async () => {
    const judgeEmergencyStop = vi.fn(async () => true);
    const sentinel = new MessageSentinel({ judgeEmergencyStop });
    expect(await sentinel.decideInboundDisposition('Could you halt the current work?')).toMatchObject({ disposition: 'route-through' });
    expect(judgeEmergencyStop).not.toHaveBeenCalled();
  });

  it('does not interpret a model explanation as an emergency verdict', async () => {
    const intelligence = { evaluate: async () => 'This is normal, not emergency-stop.' } as IntelligenceProvider;
    const sentinel = new MessageSentinel({ intelligence });
    expect(await sentinel.decideInboundDisposition('stop asking me', undefined, undefined, true)).toMatchObject({ disposition: 'route-through', degraded: true });
  });
});
