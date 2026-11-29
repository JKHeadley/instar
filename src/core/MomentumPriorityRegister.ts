/**
 * Project Momentum priority register, read side (docs/specs/project-momentum-registry-additions.md §2).
 *
 * The owner sets High / Normal / Low per project through PR 3678's control, stored as a replicated Chief of Staff
 * `project-priority` record (key `priority:<conversationKey>`, `confirmedBy: 'owner'`). This module only READS that
 * record; it adds nothing to its write path. The validation mirrors PR 3678's own fold, so a record that fold would
 * drop is dropped here too.
 */
import { compareHlc } from './TopicPinReplicatedStore.js';
import { isValidConversationKey } from './ChiefOfStaffStore.js';

export type ProjectPriority = 'high' | 'normal' | 'low';
export interface PriorityRecord { conversationKey: string; priority: ProjectPriority; confirmedAt: string }

const isIso = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const isPriority = (v: unknown): v is ProjectPriority => v === 'high' || v === 'normal' || v === 'low';

/** The latest owner-confirmed priority per project from the Chief of Staff union. */
export function readPriorities(entries: ReadonlyArray<{ data: Record<string, unknown> }>): Map<string, PriorityRecord> {
  // As PR 3678's fold does: the LATEST record per key wins first; a winner that is a delete or invalid drops the key
  // (an older valid value never comes back).
  const latest = new Map<string, { d: Record<string, unknown>; hlc: never }>();
  for (const e of entries) {
    const d = e.data as Record<string, unknown>;
    if (!d.hlc) continue;
    const key = typeof d.recordKey === 'string' ? d.recordKey : typeof d.key === 'string' ? d.key : null;
    if (!key || !key.startsWith('priority:')) continue;
    const prev = latest.get(key);
    if (!prev || compareHlc(d.hlc as never, prev.hlc) > 0) latest.set(key, { d, hlc: d.hlc as never });
  }
  const out = new Map<string, PriorityRecord>();
  for (const [key, { d }] of latest) {
    const ck = d.conversationKey;
    if (d.recordType !== 'project-priority' || d.op === 'delete' || !isValidConversationKey(ck) || key !== `priority:${ck}`) continue;
    if (!isPriority(d.priority) || d.confirmedBy !== 'owner' || !isIso(d.confirmedAt)) continue;
    out.set(ck, { conversationKey: ck, priority: d.priority, confirmedAt: d.confirmedAt as string });
  }
  return out;
}

export interface RegisterRow { conversationKey: string; title: string; priority: ProjectPriority | null; confirmedAt: string | null; label: string }

/**
 * The register rows for every bound project. `available` is false while PR 3678's record type isn't part of this
 * build: every row then reads "priority not available yet". An unrated project reads "Normal (not set)".
 */
export function registerRows(projects: ReadonlyArray<{ conversationKey: string; title: string }>, priorities: ReadonlyMap<string, PriorityRecord>, available: boolean): RegisterRow[] {
  const label = { high: 'High', normal: 'Normal', low: 'Low' } as const;
  return projects.map((p) => {
    if (!available) return { conversationKey: p.conversationKey, title: p.title, priority: null, confirmedAt: null, label: 'priority not available yet' };
    const r = priorities.get(p.conversationKey);
    if (!r) return { conversationKey: p.conversationKey, title: p.title, priority: null, confirmedAt: null, label: 'Normal (not set)' };
    return { conversationKey: p.conversationKey, title: p.title, priority: r.priority, confirmedAt: r.confirmedAt, label: `${label[r.priority]} (set ${r.confirmedAt.slice(0, 10)})` };
  });
}
