/**
 * singleMachineFailoverGapWiring — builds the SingleMachineFailoverGapDetector from the real server managers.
 *
 * Kept apart from the detector so that module stays free of real managers. The one mapping the wiring test pins:
 *   FailoverGapAttention { title, body, priority:'high', dedupKey, source }
 *     → { id: dedupKey, title, summary: body, category: 'monitoring', priority: 'HIGH', sourceContext: source }
 */
import { readPeer, type TakeoverAdvert, type TakeoverPeer } from '../core/takeoverReadiness.js';
import {
  SingleMachineFailoverGapDetector,
  type FailoverGapItemState,
} from './SingleMachineFailoverGapDetector.js';

export interface FailoverGapAttentionItemInput {
  id: string;
  title: string;
  summary: string;
  category: string;
  priority: 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW';
  sourceContext?: string;
  /** Sent also under quiet-by-default, unless the owner chose quiet. */
  outage: true;
}

/** The part of the attention queue the detector needs. Null: this agent has none to write to. */
export interface FailoverGapAttentionQueue {
  get: (id: string) => { status: string; closedBy?: string } | undefined;
  /** Stored and not sent yet. */
  unsent: (id: string) => boolean;
  /** Opens the item, or opens the same one again. Fire-and-forget. */
  open: (item: FailoverGapAttentionItemInput) => void;
  close: (id: string) => void;
}

export interface SingleMachineFailoverGapWiringDeps {
  enabled: () => boolean;
  dryRun: () => boolean;
  leads: () => boolean;
  /** Every machine of the pool, this one included. */
  getCapacities: () => TakeoverPeer[];
  selfMachineId: () => string | null;
  /** What this machine says about itself. */
  ownReadiness: () => TakeoverAdvert;
  attention: () => FailoverGapAttentionQueue | null;
  audit?: (event: string, detail: Record<string, unknown>) => void;
}

function stateOf(queue: FailoverGapAttentionQueue | null, id: string): FailoverGapItemState {
  if (!queue) return 'dismissed';
  const row = queue.get(id);
  if (!row) return 'none';
  if (row.status !== 'DONE' && row.status !== 'WONT_DO') return 'open';
  return row.closedBy === undefined || row.closedBy === 'operator' ? 'dismissed' : 'cleared';
}

export function makeSingleMachineFailoverGapDetector(
  deps: SingleMachineFailoverGapWiringDeps,
  now: () => number = Date.now,
): SingleMachineFailoverGapDetector {
  return new SingleMachineFailoverGapDetector({
    enabled: deps.enabled,
    dryRun: deps.dryRun,
    leads: deps.leads,
    selfName: () => deps.getCapacities().find((c) => c.machineId === deps.selfMachineId())?.nickname?.trim() || 'this computer',
    selfAnswers: () => !deps.ownReadiness().lacks.includes('model'),
    readOthers: () => {
      const self = deps.selfMachineId();
      const { lacks } = deps.ownReadiness();
      return deps.getCapacities().filter((c) => c.machineId !== self).map((c) => readPeer(c, now(), lacks));
    },
    itemState: (id) => stateOf(deps.attention(), id),
    unsent: (id) => deps.attention()?.unsent(id) === true,
    raiseAttention: (item) => deps.attention()?.open({
      id: item.dedupKey,
      title: item.title,
      summary: item.body,
      category: 'monitoring',
      priority: 'HIGH',
      sourceContext: item.source,
      outage: true,
    }),
    closeAttention: (id) => deps.attention()?.close(id),
    audit: deps.audit,
  }, now);
}
