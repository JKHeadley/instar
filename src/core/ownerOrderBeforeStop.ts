import type { OwnerOrderResult } from './ChiefOfStaffLoop.js';
import { maybeStop, type MaybeStop } from './maybeStop.js';

type Judged = { disposition: 'kill' | 'pause' | 'route-through'; method?: string; reason?: string; degraded?: boolean };

/**
 * What an owner's message does before and with the judgment of a stop, the same on both Telegram roads
 * (docs/specs/cos-owner-pause-record.md §3.2b). A plain pause of a project needs no judge. When another project is only
 * mentioned, a stop judged from the message is not surely about this session: it interrupts and ends nothing.
 */
export async function ownerOrderBeforeStop(
  order: OwnerOrderResult | null | undefined,
  judge: () => Promise<Judged | null | undefined>,
): Promise<{ decision: Judged | null; possibleStop: MaybeStop | null }> {
  // Paused elsewhere is a decision too: the message goes on, and no missing judgment may interrupt this session.
  if (order?.kind === 'paused') return { decision: { disposition: order.here ? 'kill' : 'route-through', method: 'owner-pause', reason: order.here ? 'The owner paused this project' : 'The owner paused another project' }, possibleStop: null };
  if (order?.kind === 'unclear') return { decision: null, possibleStop: maybeStop(order.reason) };
  const decision = await judge() ?? null;
  return order?.kind === 'mention' && decision?.disposition === 'kill'
    ? { decision: null, possibleStop: maybeStop(decision.reason ?? 'another project is mentioned') }
    : { decision, possibleStop: null };
}
