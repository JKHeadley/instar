/**
 * Rung 6: a "no session holds" sender notice names the one other pool machine that
 * runs the session name, so the sender resends in one step. Zero or several holders,
 * a failed lookup, another failure reason, or a message for another machine: the
 * notice keeps today's reason.
 */
import { describe, it, expect } from 'vitest';
import { SenderNotifier } from '../../src/messaging/SenderNotifier.js';
import { soleHolderMachine, heldElsewhereReason, NO_HOLDER_REASON } from '../../src/messaging/holderElsewhere.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

const OTHER = 'm_0123456789abcdef0123456789abcdef';

const env = (id: string, opts: { toMachine?: string; failureReason?: string } = {}) => ({
  message: {
    id, type: 'handoff', subject: 'Subj',
    from: { agent: 'echo', session: 'echo-sender', machine: 'm1' },
    to: { agent: 'echo', session: 'echo-target', ...(opts.toMachine === undefined ? {} : { machine: opts.toMachine }) },
  },
  delivery: { phase: 'failed', transitions: [], attempts: 1, failureReason: opts.failureReason ?? NO_HOLDER_REASON },
}) as unknown as MessageEnvelope;

function make(holderElsewhere?: (name: string) => Promise<string | null>) {
  const typed: string[] = [];
  const asked: string[] = [];
  const n = new SenderNotifier({
    localMachine: 'm1', isRunningExact: (x) => x === 'echo-sender',
    typeInto: async (_s, t) => { typed.push(t); return true; },
    markNotice: async () => {},
    ...(holderElsewhere ? { holderElsewhere: async (name: string) => { asked.push(name); return holderElsewhere(name); } } : {}),
  });
  return { n, typed, asked };
}

describe('soleHolderMachine', () => {
  it('names the machine only when exactly one peer reports the name', () => {
    expect(soleHolderMachine([{ machineId: 'a', found: false }, { machineId: 'b', found: true }])).toBe('b');
    expect(soleHolderMachine([{ machineId: 'a', found: true }, { machineId: 'b', found: true }])).toBeNull();
    expect(soleHolderMachine([{ machineId: 'a', found: false }, { machineId: 'b', failed: true }])).toBeNull();
    expect(soleHolderMachine([])).toBeNull();
  });
});

describe('sender notice names the holding machine (rung 6)', () => {
  it('one other machine holds the name: the notice says which, with the id whole', async () => {
    const { n, typed, asked } = make(async () => OTHER);
    await n.onFailure(env('a', { toMachine: 'local' }), 'no session holds "echo-target"');
    expect(asked).toEqual(['echo-target']);
    expect(typed).toHaveLength(1);
    expect(typed[0]).toContain(heldElsewhereReason(OTHER));
    expect(heldElsewhereReason(OTHER).length).toBeLessThanOrEqual(120);
    n.stop();
  });

  it('a message with no machine, or this machine by id, is treated the same as local', async () => {
    for (const toMachine of [undefined, 'm1']) {
      const { n, typed } = make(async () => OTHER);
      await n.onFailure(env('b', toMachine === undefined ? {} : { toMachine }), 'no session holds "echo-target"');
      expect(typed[0]).toContain(OTHER);
      n.stop();
    }
  });

  it('no single holder, or a lookup that throws: the notice keeps today\'s reason', async () => {
    for (const lookup of [async () => null, async () => { throw new Error('peer down'); }]) {
      const { n, typed } = make(lookup);
      await n.onFailure(env('c'), 'no session holds "echo-target"');
      expect(typed).toHaveLength(1);
      expect(typed[0]).toContain('no session holds');
      expect(typed[0]).not.toContain('held on machine');
      n.stop();
    }
  });

  it('other failure reasons and messages for another machine are not looked up', async () => {
    const { n, typed, asked } = make(async () => OTHER);
    await n.onFailure(env('d', { failureReason: 'TTL expired' }), 'TTL expired');
    n.stop();
    const second = make(async () => OTHER);
    await second.n.onFailure(env('e', { toMachine: 'm_somewhere_else' }), 'no session holds "echo-target"');
    second.n.stop();
    expect(asked).toEqual([]);
    expect(second.asked).toEqual([]);
    expect(typed[0]).toContain('TTL expired');
    expect(second.typed[0]).not.toContain('held on machine');
  });

  it('without the lookup wired, nothing changes', async () => {
    const { n, typed } = make();
    await n.onFailure(env('f'), 'no session holds "echo-target"');
    expect(typed[0]).toContain('no session holds');
    n.stop();
  });
});
