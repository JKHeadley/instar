/**
 * Project Momentum: read the daily purpose review (docs/specs/project-momentum-registry-additions.md §2a).
 *
 * The review is someone else's (on Echo, Project Alignment's evening review). Momentum only READS its output:
 * the newest dated folder `alignment-YYYYMMDD` under the configured directory, one `<id>.json` per project. Each
 * result maps to a conversation by the topic id in its quoted owner words. A missing, unreadable or stale review
 * (older than 36 hours) is "no purpose review", never a verdict.
 */
import fs from 'node:fs';
import path from 'node:path';

export const PURPOSE_REVIEW_MAX_AGE_MS = 36 * 3_600_000;
const RATINGS = new Set(['on-goal', 'drifting', 'stalled', 'unconfirmed', 'blocked', 'paused', 'finished', 'merged', 'closed']);

export interface PurposeReviewResult {
  conversationKey: string;
  id: string;
  rating: string;
  verdict: string | null;
  nextDeliverable: { what: string; date: string | null } | null;
  /** The review file this came from, relative to the review directory (cited by suggestions). */
  source: string;
  reviewedAt: number;
}

export interface PurposeReview { folder: string; reviewedAt: number; results: Map<string, PurposeReviewResult> }

/** The newest review folder that holds results, or null. Never throws. */
export function readPurposeReview(dir: string | null | undefined, now: number): PurposeReview | null {
  if (!dir) return null;
  let folders: string[] = [];
  try { folders = fs.readdirSync(dir).filter((f) => /^alignment-\d{8}$/.test(f)).sort().reverse(); } catch { return null; } // @silent-fallback-ok: no review directory means no purpose review
  for (const folder of folders.slice(0, 3)) {
    const full = path.join(dir, folder);
    let files: string[] = [];
    try { files = fs.readdirSync(full).filter((f) => /^[a-z0-9][a-z0-9-]*\.json$/.test(f) && f !== 'status.json'); } catch { continue; }
    const results = new Map<string, PurposeReviewResult>();
    const collided = new Set<string>();
    let newest = 0;
    for (const f of files) {
      let st: fs.Stats;
      try { st = fs.statSync(path.join(full, f)); } catch { continue; }
      if (st.size > 512 * 1024) continue;
      let d: Record<string, unknown>;
      try { d = JSON.parse(fs.readFileSync(path.join(full, f), 'utf8')); } catch { continue; } // @silent-fallback-ok: an unreadable result is skipped, the project reads as unreviewed
      if (!d || typeof d !== 'object' || typeof d.id !== 'string' || typeof d.rating !== 'string' || !RATINGS.has(d.rating)) continue;
      const quotes = Array.isArray(d.purposeQuotes) ? d.purposeQuotes as Array<{ topicId?: unknown }> : [];
      // The project's own topic: the origin quote's topic when there is one, else the first quote's.
      const origin = quotes.find((q) => (q as { kind?: unknown }).kind === 'origin') ?? quotes[0];
      const topic = [origin, ...quotes].map((q) => Number(q?.topicId)).find((n) => Number.isInteger(n) && n > 0);
      if (!topic) continue;
      const nd = d.nextDeliverable && typeof d.nextDeliverable === 'object' ? d.nextDeliverable as { what?: unknown; date?: unknown } : null;
      const key = `telegram:${topic}`;
      if (results.has(key) || collided.has(key)) { results.delete(key); collided.add(key); continue; } // two results claim one project: neither is trusted
      results.set(key, {
        conversationKey: key, id: d.id, rating: d.rating, verdict: typeof d.verdict === 'string' ? d.verdict : null,
        nextDeliverable: nd && typeof nd.what === 'string' ? { what: nd.what.slice(0, 400), date: typeof nd.date === 'string' ? nd.date : null } : null,
        source: path.join(folder, f), reviewedAt: st.mtimeMs,
      });
      newest = Math.max(newest, st.mtimeMs);
    }
    if (results.size === 0) continue;
    if (now - newest > PURPOSE_REVIEW_MAX_AGE_MS) return null; // the newest review is stale: no review, never an old verdict
    return { folder, reviewedAt: newest, results };
  }
  return null;
}

/** Is this review result evidence a priority suggestion may cite (drifting, stalled, or a missed deliverable date)? */
export function reviewConcern(r: PurposeReviewResult, today: string): string | null {
  // Stable facts only (the cited file is kept separately as the suggestion's reviewSource): the same concern on a
  // later day reads the same, so a refused change isn't re-proposed just because a new day's file exists.
  if (r.rating === 'drifting' || r.rating === 'stalled') return `the daily purpose review rates it ${r.rating}`;
  if (r.nextDeliverable?.date && /^\d{4}-\d{2}-\d{2}$/.test(r.nextDeliverable.date) && r.nextDeliverable.date < today) return `its next deliverable was due ${r.nextDeliverable.date}`;
  return null;
}
