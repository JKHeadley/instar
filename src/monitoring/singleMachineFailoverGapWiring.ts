/**
 * singleMachineFailoverGapWiring — builds the SingleMachineFailoverGapDetector from the real server managers.
 *
 * Kept apart from the detector so that module stays free of real managers. The one mapping the wiring test pins:
 *   FailoverGapAttention { title, body, priority:'high', dedupKey, source }
 *     → { id: dedupKey, title, summary: body, category: 'monitoring', priority: 'HIGH', sourceContext: source }
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { sendNoticeLetter } from '../threadline/peerDark.js';
import { readPeer, type TakeoverAdvert, type TakeoverPeer } from '../core/takeoverReadiness.js';
import {
  SingleMachineFailoverGapDetector,
  type FailoverGapItemState,
  type GapReader,
  type GapReceipt,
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
  reader?: () => unknown;
  stateDir?: string;
  sendLetter?: (to: GapReader, subject: string, body: string) => Promise<{ phase: string }>;
  enabled: () => boolean;
  dryRun: () => boolean;
  leads: () => boolean;
  /** Every machine of the pool, this one included. */
  getCapacities: () => TakeoverPeer[];
  selfMachineId: () => string | null;
  /** What this machine says about itself. */
  ownReadiness: () => TakeoverAdvert;
  /** See unreadableLogins.ts. */
  lockedLoginsStopAllWork: () => boolean;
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

function readerOf(value: unknown): GapReader | null {
  if (!value || typeof value !== 'object') return null;
  const { session, machine } = value as Partial<GapReader>;
  return typeof session === 'string' && session.trim() && typeof machine === 'string' && machine.trim()
    ? { session: session.trim(), machine: machine.trim() } : null;
}

function readReceipt(file: string, now: number): GapReceipt | null {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8')) as GapReceipt | null;
    const time = (t: number) => Number.isSafeInteger(t) && t >= 0 && t <= now;
    if (!r || !time(r.first) || !time(r.last)) return null;
    if (r.last < r.first) return null;
    if ([r.letter, r.owner, r.unreachable].every(t => t === null || (time(t) && t >= r.first))) return r;
  } catch { /* @silent-fallback-ok: missing or unreadable receipt starts a fresh warning */ }
  return null;
}

export function makeSingleMachineFailoverGapDetector(
  deps: SingleMachineFailoverGapWiringDeps,
  now: () => number = Date.now,
): SingleMachineFailoverGapDetector {
  const file = deps.stateDir && path.join(deps.stateDir, 'state', 'machine-local', 'failover-gap-letter.json');
  return new SingleMachineFailoverGapDetector({
    reader: () => readerOf(deps.reader?.()),
    hasOwner: () => !!deps.attention(),
    sendLetter: (to, body) => sendNoticeLetter(
      () => deps.sendLetter?.(to, 'No other computer could take over', body) ?? Promise.resolve({ phase: 'failed' }),
      line => console.warn(line),
    ),
    load: () => file ? readReceipt(file, now()) : null,
    save: receipt => {
      if (file) SafeFsExecutor.atomicWriteJsonSync(file, receipt, { operation: 'failover-gap-letter' });
    },
    enabled: deps.enabled,
    dryRun: deps.dryRun,
    leads: deps.leads,
    selfName: () => deps.getCapacities().find((c) => c.machineId === deps.selfMachineId())?.nickname?.trim() || 'this computer',
    selfAnswers: () => !deps.ownReadiness().lacks.includes('model'),
    lockedLoginsStopAllWork: deps.lockedLoginsStopAllWork,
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
