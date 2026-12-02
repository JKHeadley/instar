/**
 * CMT-2537: a newer tracked delivery waits behind an older one the drain will still dispatch.
 */
import { describe, expect, it } from 'vitest';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { hasEarlierDrainablePrepared } from '../../src/core/preparedDeliveryOrder.js';

function store() {
  const s = InboundDeliveryStore.openMemory();
  const prep = (incarnation: string, envelope: string) =>
    s.prepare({ conversationId: 'c', incarnation, framework: 'codex-cli', envelope, hmacKey: 'k' });
  return { s, prep };
}

describe('hasEarlierDrainablePrepared', () => {
  it('holds a newer row behind an older undispatched one on the same pane, and releases it once dispatched', () => {
    const { s, prep } = store();
    const first = prep('pane', '1');
    const second = prep('pane', '2');
    const drainable = () => s.dispatchablePrepared(Number.MAX_SAFE_INTEGER);
    expect(hasEarlierDrainablePrepared(second, drainable())).toBe(true);
    expect(hasEarlierDrainablePrepared(first, drainable())).toBe(false);
    s.transition('c', first.deliveryId, 'prepared', 'dispatch-armed');
    expect(hasEarlierDrainablePrepared(second, drainable())).toBe(false);
  });

  it('a stale row for a pane that is gone never blocks a new pane', () => {
    const { s, prep } = store();
    prep('old-pane', '1');
    const fresh = prep('new-pane', '2');
    expect(hasEarlierDrainablePrepared(fresh, s.dispatchablePrepared(Number.MAX_SAFE_INTEGER))).toBe(false);
  });

  it('a row under a different owner epoch never blocks', () => {
    const older = { conversationId: 'c', deliveryId: 'a', ordinal: 1, incarnation: 'p', framework: 'codex-cli', ownerMachineId: 'm', ownerEpoch: 1 };
    const me = { ...older, deliveryId: 'b', ordinal: 2, ownerEpoch: 2 };
    expect(hasEarlierDrainablePrepared(me, [older])).toBe(false);
    expect(hasEarlierDrainablePrepared(me, [{ ...older, ownerEpoch: 2 }])).toBe(true);
  });
});
