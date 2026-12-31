/**
 * Project Momentum daily priority suggestions (docs/specs/project-momentum-registry-additions.md §2), pure rules.
 *
 * Once a day the Chief of Staff's assessment proposes priority changes. The floors (decision row "Daily priority
 * suggestions"): one summary card per assessment and none on a day with nothing to suggest; a suggestion never
 * becomes the priority by itself (the owner sets it with PR 3678's control); a refused suggestion isn't proposed
 * again unless it cites evidence newer than the refusal.
 */
import crypto from 'node:crypto';
import type { ProjectPriority } from './MomentumPriorityRegister.js';

export interface Suggestion { id: string; date: string; conversationKey: string; from: ProjectPriority; to: ProjectPriority; why: string; evidenceAt: number }
export interface Verdict { suggestionId: string; conversationKey: string; to: ProjectPriority; verdict: 'yes' | 'no'; at: number }

export function suggestionId(date: string, key: string, to: ProjectPriority): string {
  return crypto.createHash('sha256').update(`${date}\u0000${key}\u0000${to}`).digest('hex').slice(0, 24);
}

/** Drop proposals that change nothing, repeat today's, or repeat a refusal without newer evidence. */
export function filterProposals(
  proposals: ReadonlyArray<Omit<Suggestion, 'id' | 'date'>>,
  ctx: { date: string; current: (key: string) => ProjectPriority; verdicts: ReadonlyArray<Verdict>; alreadyToday: ReadonlySet<string> },
): Suggestion[] {
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  for (const p of proposals) {
    if (p.from !== ctx.current(p.conversationKey) || p.to === p.from) continue;
    const id = suggestionId(ctx.date, p.conversationKey, p.to);
    if (ctx.alreadyToday.has(id) || seen.has(id)) continue;
    const refused = ctx.verdicts.filter((v) => v.conversationKey === p.conversationKey && v.to === p.to && v.verdict === 'no');
    const lastNo = refused.reduce((m, v) => Math.max(m, v.at), -Infinity);
    if (Number.isFinite(lastNo) && !(p.evidenceAt > lastNo)) continue;
    seen.add(id);
    out.push({ ...p, id, date: ctx.date, why: p.why.slice(0, 300) });
  }
  return out;
}

/**
 * Parse the owner's answer to the card's one question. Strict: "all", "none", or numbers separated by commas or
 * spaces (each a listed suggestion). Anything else is null (ask again; never guess a verdict).
 */
export function parseAnswer(answer: string, count: number): Array<'yes' | 'no'> | null {
  const a = answer.trim().toLowerCase().replace(/[.!]$/, '');
  if (a === 'all' || a === 'yes' || a === 'all of them') return Array(count).fill('yes');
  if (a === 'none' || a === 'no') return Array(count).fill('no');
  if (!/^\d+(\s*[, ]\s*\d+)*$/.test(a)) return null;
  const nums = a.split(/[\s,]+/).map(Number);
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > count)) return null;
  const yes = new Set(nums);
  return Array.from({ length: count }, (_, i) => (yes.has(i + 1) ? 'yes' : 'no'));
}

/** The one summary card's text for an assessment, or null when there's nothing to suggest. */
export function cardText(suggestions: ReadonlyArray<Suggestion>, titleOf: (key: string) => string): { title: string; need: string; question: string } | null {
  if (suggestions.length === 0) return null;
  const label = { high: 'High', normal: 'Normal', low: 'Low' } as const;
  const lines = suggestions.map((s, i) => `${i + 1}. ${titleOf(s.conversationKey)}: ${label[s.from]} → ${label[s.to]}. ${s.why}`);
  return {
    title: `Priority suggestions for ${suggestions[0].date}`,
    need: `The Chief of Staff suggests ${suggestions.length === 1 ? 'one priority change' : `${suggestions.length} priority changes`}. Nothing changes unless you set it on the Work page.\n${lines.join('\n')}`,
    question: 'Which do you agree with? Reply with the numbers (for example 1, 3), all, or none.',
  };
}

/** The source is kept on the existing suggestion as its explanation, evidence time and concern fingerprint. */
export interface PriorityReason { why: string; at: number; source: string }

export function priorityReasons(views: readonly import('./ProjectMomentumFold.js').ProjectMomentumView[], now: number): Map<string, PriorityReason> {
  const result = new Map<string, PriorityReason>();
  const quotas = new Map<string, Map<string, number>>();
  for (const view of views) {
    const key = view.conversationKey;
    const roots = view.nodes.filter(n => n.parentId === null);
    if (roots.length && roots.every(n => n.status === 'done' && !n.doneProvisional && n.completedAt &&
        Date.parse(n.completedAt) <= now)) {
      const at = Math.max(...roots.map(n => Date.parse(n.completedAt!)));
      result.set(key, { at, source: JSON.stringify(roots.map(n => [n.nodeId, n.acceptanceHash]).sort()),
        why: `The project reached its goal. Its last required milestone was confirmed on ${new Date(at).toISOString().slice(0, 10)}.` });
      continue;
    }
    for (const w of view.waits) {
      if (w.synthetic || w.reason !== 'quota-throttle' || w.standing.ended || w.standing.unjudged ||
          !(Date.parse(w.reviewDeadline) > now) || (w.standing.recheckAt && !(Date.parse(w.standing.recheckAt) > now)) ||
          !w.standing.blockedNodes.some(id => view.nodes.some(n => n.nodeId === id && n.status === 'active'))) continue;
      const refs = w.evidence.filter(e => e.type === 'quota-reading');
      if (refs.length !== 1 || !refs[0].ref.trim()) continue;
      const group = quotas.get(refs[0].ref) ?? new Map<string, number>();
      group.set(key, Math.max(group.get(key) ?? 0, w.hlc.physical));
      quotas.set(refs[0].ref, group);
    }
  }
  for (const group of quotas.values()) {
    if (group.size < 2) continue;
    const at = Math.max(...group.values());
    for (const key of group.keys()) {
      if (!result.has(key)) result.set(key, {
        at, source: JSON.stringify([key, 'same-subscription']),
        why: 'This project and another project both need the same subscription. Both projects have confirmed waits for available capacity.',
      });
    }
  }
  return result;
}
