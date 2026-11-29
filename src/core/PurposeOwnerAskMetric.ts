/**
 * Project Momentum S11: the owner-ask volume metric (docs/specs/project-momentum-s11-purpose-review.md §Maturation plan,
 * completion list). Counts the asks the review creates for the owner: held-decision cards from proposed closes and
 * merges, and owner cards kept open after a tree mismatch on an owner-approved plan item expired. Per ISO week and per
 * project, for the coverage route and the maturation evidence. A high count is a reason to narrow what is held.
 */
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

/** The ISO week of an instant, `YYYY-Www` (UTC). */
export function isoWeek(ms: number): string {
  const d = new Date(ms);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export interface OwnerAskVolume {
  byWeek: Record<string, { heldDecisions: number; expiredPlanCards: number; total: number }>;
  byProject: Record<string, { heldDecisions: number; expiredPlanCards: number; total: number }>;
  /** Asks still open now. */
  openNow: number;
}

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);

export function ownerAskVolume(entries: ReadonlyArray<MomentumUnionEntry>, now: number): OwnerAskVolume {
  const byWeek: OwnerAskVolume['byWeek'] = {};
  const byProject: OwnerAskVolume['byProject'] = {};
  const bump = (week: string, key: string, field: 'heldDecisions' | 'expiredPlanCards') => {
    for (const [m, k] of [[byWeek, week], [byProject, key]] as const) {
      const row = m[k] ?? (m[k] = { heldDecisions: 0, expiredPlanCards: 0, total: 0 });
      row[field]++; row.total++;
    }
  };
  let openNow = 0;
  // One ask per held decision (its first, open record); settled later or not.
  const held = bodies(entries, 'purpose-held-decision');
  const settled = new Set(held.filter((b) => b.state === 'approved' || b.state === 'declined').map((b) => String(b.decisionId)));
  const seen = new Set<string>();
  for (const b of held.filter((x) => x.state === 'open').sort((a, z) => Number(a.at) - Number(z.at))) {
    const id = String(b.decisionId);
    if (seen.has(id)) continue;
    seen.add(id);
    bump(isoWeek(Number(b.at)), String(b.conversationKey), 'heldDecisions');
    if (!settled.has(id)) openNow++;
  }
  // One ask per owner-approved plan node whose mismatch expired and is still waiting for the owner (one card per node).
  const mism = bodies(entries, 'purpose-tree-mismatch');
  const releasedNodes = new Set(mism.filter((b) => b.release === 'change' || b.release === 'owner-card').map((b) => `${String(b.conversationKey)}\u0000${String(b.nodeId)}`));
  const counted = new Set<string>();
  for (const b of mism.filter((x) => x.release === 'expiry' && x.ownerApprovedPlanItem === true).sort((a, z) => Number(a.at) - Number(z.at))) {
    const node = `${String(b.conversationKey)}\u0000${String(b.nodeId)}`;
    if (counted.has(node)) continue;
    counted.add(node);
    bump(isoWeek(Number(b.at)), String(b.conversationKey), 'expiredPlanCards');
    if (!releasedNodes.has(node)) openNow++;
  }
  void now;
  return { byWeek, byProject, openNow };
}
