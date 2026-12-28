import type { OwnerOrderResult } from './ChiefOfStaffLoop.js';
import { maybeStop, type MaybeStop } from './maybeStop.js';

type Judged = { disposition: 'kill' | 'interrupt' | 'pause' | 'route-through'; method?: string; reason?: string; degraded?: boolean };

/**
 * What an owner's message does before and with the judgment of a stop, the same on both Telegram roads
 * (docs/specs/cos-owner-pause-record.md §3.2b). A plain pause of a project needs no judge. A stop that a model judged is
 * not sure, nor is one that mentions another project: it interrupts, ends nothing, and the session gets the message.
 */
export async function ownerOrderBeforeStop(
  order: OwnerOrderResult | null | undefined,
  judge: () => Promise<Judged | null | undefined>,
): Promise<{ decision: Judged | null; possibleStop: MaybeStop | null }> {
  // Paused elsewhere is a decision too: the message goes on, and no missing judgment may interrupt this session.
  if (order?.kind === 'paused') return { decision: { disposition: order.here ? 'kill' : 'route-through', method: 'owner-pause', reason: order.here ? 'The owner paused this project' : 'The owner paused another project' }, possibleStop: null };
  if (order?.kind === 'unclear') return { decision: null, possibleStop: maybeStop(order.reason) };
  const decision = await judge() ?? null;
  return decision?.disposition === 'interrupt' || (order?.kind === 'mention' && decision?.disposition === 'kill')
    ? { decision: null, possibleStop: maybeStop(decision.reason ?? 'A stop may be meant') }
    : { decision, possibleStop: null };
}
