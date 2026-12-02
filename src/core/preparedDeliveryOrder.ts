/**
 * Conversation order for durable Codex deliveries when a pane is busy (CMT-2537).
 *
 * When a pane is mid-submit, a new tracked delivery is left `prepared` for the
 * prepared-FIFO drain instead of being dispatched now. A LATER delivery of the
 * same conversation must then also wait, or it would overtake the older one the
 * moment the pane frees. This decides that from the rows the drain itself would
 * still dispatch (`InboundDeliveryStore.dispatchablePrepared`): an older row for
 * the same pane, owner machine and owner epoch. A row the drain can no longer
 * dispatch (gone pane, stale owner) never blocks a newer one.
 *
 * Kept outside InboundDeliveryStore on purpose: the store is part of the
 * Stage-B certified set, and this rule is SessionManager's dispatch policy.
 */

export interface PreparedRowShape {
  conversationId: string;
  deliveryId: string;
  ordinal: number;
  incarnation: string;
  framework: string;
  ownerMachineId: string;
  ownerEpoch: number;
}

export function hasEarlierDrainablePrepared(
  me: PreparedRowShape,
  drainable: ReadonlyArray<PreparedRowShape>,
): boolean {
  return drainable.some((row) => row.conversationId === me.conversationId
    && row.deliveryId !== me.deliveryId
    && row.ordinal < me.ordinal
    && row.incarnation === me.incarnation
    && row.framework === me.framework
    && row.ownerMachineId === me.ownerMachineId
    && row.ownerEpoch === me.ownerEpoch);
}
