/**
 * Project Momentum S11: which project a pull request (or a direct commit to main) is credited to
 * (docs/specs/project-momentum-s11-purpose-review.md §6, F16, F21).
 *
 * Credit rests only on machine-written worktree readings. A branch name, a committer and a `Project:` line never credit
 * anything: sessions share git identities. Once credit settles it is never taken away by a later reading or link.
 *
 * - With a link: accepted only when a reading bound to the SAME project held the head commit while it was still
 *   unpushed, the link arrived within 10 minutes of the forge's `createdAt`, and link-free credit had not settled.
 * - Without a link: the project whose bound reading was the earliest to hold the head commit while unpushed. It settles
 *   the first time it is found after the link window closes, and is then frozen. A tie between projects is unattributed.
 * - A commit no reading ever saw unpushed is unattributed, even with a link.
 */

/** The link window (a starting value, Fixed limits). */
export const PR_LINK_WINDOW_MS = 10 * 60_000;

export interface ReadingEntryView { conversationKey: string | null; commits: ReadonlyArray<{ id: string; pushed: boolean }> }
export interface ReadingView { machineId: string; readAt: number; entries: ReadonlyArray<ReadingEntryView> }

export interface PrLink { pr: number; headSha: string; conversationKey: string; linkedAt: number; machineId: string }

export type Credit =
  | { state: 'credited'; conversationKey: string; via: 'link' | 'reading'; settledAt: number; machineId: string | null }
  | { state: 'unattributed'; reason: 'no-qualifying-reading' | 'tie' | 'never-seen-unpushed'; settledAt: number | null }
  | { state: 'pending' };

/** Every reading (time-ordered) in which a worktree bound to some project held this commit unpushed. */
export function unpushedSightings(headSha: string, readings: ReadonlyArray<ReadingView>): Array<{ conversationKey: string; readAt: number; machineId: string }> {
  const out: Array<{ conversationKey: string; readAt: number; machineId: string }> = [];
  for (const r of readings) {
    for (const e of r.entries) {
      if (!e.conversationKey) continue; // a worktree with no recorded binding belongs to no project
      if (e.commits.some((c) => c.id === headSha && c.pushed === false)) out.push({ conversationKey: e.conversationKey, readAt: r.readAt, machineId: r.machineId });
    }
  }
  return out.sort((a, b) => a.readAt - b.readAt);
}

/** Was this commit seen at all (pushed or not) in any reading? For the first-seen-already-pushed metric. */
export function firstSighting(headSha: string, readings: ReadonlyArray<ReadingView>): { readAt: number; pushed: boolean; machineId: string } | null {
  let best: { readAt: number; pushed: boolean; machineId: string } | null = null;
  for (const r of readings) for (const e of r.entries) for (const c of e.commits) {
    if (c.id !== headSha) continue;
    if (!best || r.readAt < best.readAt) best = { readAt: r.readAt, pushed: c.pushed, machineId: r.machineId };
  }
  return best;
}

export type LinkVerdict = { accepted: true } | { accepted: false; reason: 'already-settled' | 'second-link' | 'outside-window' | 'no-bound-unpushed-reading' | 'no-forge-created-at' };

/**
 * Judge one link. `settled` is the PR's current credit (a settled credit is never re-opened); `priorLinkAccepted` says a
 * link for this PR was already accepted. `prCreatedAt` comes from the forge, never from the caller.
 */
export function evaluateLink(link: PrLink, readings: ReadonlyArray<ReadingView>, prCreatedAt: number | null, settled: Credit, priorLinkAccepted = false): LinkVerdict {
  if (priorLinkAccepted) return { accepted: false, reason: 'second-link' };
  if (settled.state !== 'pending') return { accepted: false, reason: 'already-settled' };
  if (prCreatedAt === null || !Number.isFinite(prCreatedAt)) return { accepted: false, reason: 'no-forge-created-at' };
  if (link.linkedAt - prCreatedAt > PR_LINK_WINDOW_MS || link.linkedAt < prCreatedAt - PR_LINK_WINDOW_MS) return { accepted: false, reason: 'outside-window' };
  const seen = unpushedSightings(link.headSha, readings).filter((s) => s.readAt <= link.linkedAt);
  if (!seen.some((s) => s.conversationKey === link.conversationKey)) return { accepted: false, reason: 'no-bound-unpushed-reading' };
  return { accepted: true };
}

/** Link-free credit: only once the link window has closed; the earliest bound unpushed sighting wins; a tie is unattributed. */
export function linkFreeCredit(headSha: string, readings: ReadonlyArray<ReadingView>, linkWindowClosed: boolean, now: number): Credit {
  if (!linkWindowClosed) return { state: 'pending' };
  const seen = unpushedSightings(headSha, readings);
  if (seen.length === 0) {
    return { state: 'unattributed', reason: firstSighting(headSha, readings) ? 'never-seen-unpushed' : 'no-qualifying-reading', settledAt: now };
  }
  const t = seen[0].readAt;
  const projects = new Set(seen.filter((s) => s.readAt === t).map((s) => s.conversationKey));
  if (projects.size > 1) return { state: 'unattributed', reason: 'tie', settledAt: now };
  return { state: 'credited', conversationKey: seen[0].conversationKey, via: 'reading', settledAt: now, machineId: seen[0].machineId };
}

export interface CreditState { credit: Credit; acceptedLink: PrLink | null; refusedLinks: Array<{ link: PrLink; reason: string }> }

/**
 * Advance a PR's credit with the links received so far. Settled credit never changes. Links are taken in arrival order;
 * the first accepted one settles credit; every later link is recorded and refused. After the link window closes with no
 * accepted link, link-free credit settles once and is then frozen.
 */
export function creditFor(args: {
  state: CreditState | null;
  headSha: string;
  links: ReadonlyArray<PrLink>;
  readings: ReadonlyArray<ReadingView>;
  prCreatedAt: number | null;
  now: number;
}): CreditState {
  const st: CreditState = args.state ? { credit: args.state.credit, acceptedLink: args.state.acceptedLink, refusedLinks: [...args.state.refusedLinks] } : { credit: { state: 'pending' }, acceptedLink: null, refusedLinks: [] };
  const known = new Set(st.refusedLinks.map((r) => `${r.link.conversationKey}:${r.link.linkedAt}`));
  if (st.acceptedLink) known.add(`${st.acceptedLink.conversationKey}:${st.acceptedLink.linkedAt}`);
  for (const l of [...args.links].sort((a, b) => a.linkedAt - b.linkedAt)) {
    const k = `${l.conversationKey}:${l.linkedAt}`;
    if (known.has(k)) continue;
    known.add(k);
    const v = evaluateLink(l, args.readings, args.prCreatedAt, st.credit, st.acceptedLink !== null);
    if (v.accepted) {
      st.acceptedLink = l;
      st.credit = { state: 'credited', conversationKey: l.conversationKey, via: 'link', settledAt: args.now, machineId: l.machineId };
    } else st.refusedLinks.push({ link: l, reason: v.reason });
  }
  if (st.credit.state === 'pending' && args.prCreatedAt !== null) {
    const closed = args.now - args.prCreatedAt > PR_LINK_WINDOW_MS;
    st.credit = linkFreeCredit(args.headSha, args.readings, closed, args.now);
  }
  return st;
}

/** A direct commit to main: credited only through the earliest bound reading that held it unpushed (no link window). */
export function directCommitCredit(sha: string, readings: ReadonlyArray<ReadingView>, now: number): Credit {
  return linkFreeCredit(sha, readings, true, now);
}

/** Graduation metrics per machine (§Maturation plan): unattributed rate and first-seen-already-pushed share. */
export function creditMetrics(prs: ReadonlyArray<{ headSha: string; credit: Credit }>, readings: ReadonlyArray<ReadingView>): Record<string, { prs: number; unattributed: number; firstSeenPushed: number }> {
  const out: Record<string, { prs: number; unattributed: number; firstSeenPushed: number }> = {};
  for (const p of prs) {
    const first = firstSighting(p.headSha, readings);
    const m = first?.machineId ?? 'unseen';
    const row = out[m] ?? (out[m] = { prs: 0, unattributed: 0, firstSeenPushed: 0 });
    row.prs++;
    if (p.credit.state === 'unattributed') row.unattributed++;
    if (first?.pushed) row.firstSeenPushed++;
  }
  return out;
}
