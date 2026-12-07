/**
 * Project Momentum S11: a project's evidence for one window (docs/specs/project-momentum-s11-purpose-review.md §5, §6).
 *
 * Model-free. Shipped items (delivery) come only from trusted progress: merged pull requests credited to the project by
 * worktree readings (PurposePrCredit), and server-recorded check results. In-progress items (direction) are new commits
 * on the project's open pull requests and bound worktrees (new by patch id against the previous baseline), and the
 * project session's own outgoing messages read from the durable store. Anything unreadable, rotated without every file
 * read, truncated, or past the latest worktree reading's watermark is incomplete coverage, never "nothing happened".
 */
import { safeFailureClass } from './safeErrorDetail.js';
import { creditFor, type ReadingView, type PrLink, type CreditState } from './PurposePrCredit.js';
import { newWorkSince, baselineSets, readingCoversWindow, entryComplete } from './PurposeWorktreeReader.js';
import type { ProjectEvidence } from './PurposeReviewService.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';
import type { VerdictItem } from './PurposeVerdict.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

/** Excerpt bound per item and the open-PR diff excerpt (32 KB, a starting value) kept in pages. */
export const ITEM_EXCERPT_CHARS = 600;

export interface RotatedFile { name: string; from: number; to: number; read: () => string | null }

/**
 * §6 Rotated sources: read every rotated file the window spans, not just the newest and its predecessor. If any file
 * in the span cannot be read the result is null ("couldn't check (source rotated)").
 */
export function readRotatedSpan(files: ReadonlyArray<RotatedFile>, window: { start: number; end: number }): string[] | null {
  const span = files.filter((f) => f.to >= window.start && f.from <= window.end).sort((a, b) => a.from - b.from);
  const out: string[] = [];
  for (const f of span) {
    let text: string | null = null;
    try { text = f.read(); } catch { text = null; } // @silent-fallback-ok: an unreadable rotated file makes the whole span couldn't-check (returned as null below)
    if (text === null) return null;
    out.push(text);
  }
  return out;
}

/**
 * Amendment ask 1: a direction source's read. An array is a complete read (possibly empty: nothing in the window); null
 * is a failed reader (the project is couldn't-check, §5); `{ unknown }` is a source that cannot be read for this project
 * (an app-bound conversation's topic history, a session whose messages sit on another machine). Unknown is never empty.
 */
export type SourceRead<T> = T[] | null | { unknown: string };

const isUnknown = (v: unknown): v is { unknown: string } => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { unknown?: unknown }).unknown === 'string';

/** A session-to-session or Chief of Staff check-in message the project's session sent (the local message store). */
export interface SessionMessage { id: string; at: number; to: string; subject: string; body: string }

export interface EvidenceSources {
  /** Merged pull requests in the window: number, head commit, forge createdAt and mergedAt. Null = the forge read failed. */
  mergedPrs: (window: { start: number; end: number }) => Array<{ pr: number; headSha: string; createdAt: number; mergedAt: number; title: string }> | null;
  /** Open pull requests credited to the project with their commits (id + patch id); null patch ids = no checkout here. */
  openPrs: (conversationKey: string) => SourceRead<{ pr: number; head: string; commits: Array<{ id: string; patchId: string | null }>; truncated?: boolean }>;
  /** The project session's outgoing messages in the window, with any verified reply link. Null = unreadable. */
  outgoing: (conversationKey: string, window: { start: number; end: number }) => SourceRead<{ id: string; at: number; text: string; path: string; replyLink?: VerdictItem['replyLink']; linkedText?: string | null }>;
  /**
   * Amendment ask 1: the session's messages to other sessions and its Chief of Staff check-ins, from the local message
   * store (the prototype's `checkins()` read, without its 200-message inbox limit). Absent: not wired, which is unknown.
   */
  sessionMessages?: (conversationKey: string, window: { start: number; end: number }) => SourceRead<SessionMessage>;
  /** Amendment ask 3: whether the project's bound session can be reached now. Absent: not known. */
  sessionReach?: (conversationKey: string) => import('./PurposeVerdict.js').SessionReach;
  /** Server-recorded accepted check results in the window for this project. */
  checks: (conversationKey: string, window: { start: number; end: number }) => Array<{ ref: string; at: number }>;
  /** The registry lifecycle state. */
  lifecycle: (conversationKey: string) => ProjectEvidence['lifecycle'];
  /** Paired machine ids, so a machine with no reading at all shows as incomplete coverage. */
  machines: () => string[];
  /** Settled credit per pull request, kept by the caller so a settled credit is never recomputed away (§6). */
  creditStates?: Map<number, CreditState>;
}

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => ({ body: (e.data.body ?? {}) as Record<string, unknown>, origin: e.origin }));

/** The worktree readings in the union, as PurposePrCredit reads them. */
export function readingsFromUnion(entries: ReadonlyArray<MomentumUnionEntry>): ReadingView[] {
  return bodies(entries, 'purpose-worktree-reading').filter((r) => r.body.machineId === r.origin).map((r) => ({
    machineId: String(r.body.machineId), readAt: Number(r.body.readAt),
    entries: (Array.isArray(r.body.entries) ? r.body.entries as Array<Record<string, unknown>> : []).map((e) => ({ conversationKey: typeof e.conversationKey === 'string' ? e.conversationKey : null, commits: Array.isArray(e.commits) ? e.commits as Array<{ id: string; pushed: boolean }> : [] })),
  }));
}

export function linksFromUnion(entries: ReadonlyArray<MomentumUnionEntry>): PrLink[] {
  return bodies(entries, 'purpose-pr-link').filter((r) => r.body.machineId === r.origin).map((r) => ({ pr: Number(r.body.pr), headSha: String(r.body.headSha), conversationKey: String(r.body.conversationKey), linkedAt: Number(r.body.linkedAt), machineId: String(r.body.machineId) }));
}

/** The previous baseline for a project (§5 Only what is new counts). */
export function previousBaseline(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string): Record<string, unknown> | null {
  const rows = bodies(entries, 'purpose-baseline').map((r) => r.body).filter((b) => b.conversationKey === conversationKey).sort((a, b) => Number(b.at) - Number(a.at));
  return rows[0] ?? null;
}

/** Gather one project's evidence for a window. */
export function gatherEvidence(entries: ReadonlyArray<MomentumUnionEntry>, src: EvidenceSources, conversationKey: string, window: { start: number; end: number }, now: number): ProjectEvidence {
  const couldnt: string[] = [];
  const truncations: string[] = [];
  const unknownSources: string[] = [];
  const readings = readingsFromUnion(entries);
  const links = linksFromUnion(entries);
  const base = baselineSets(previousBaseline(entries, conversationKey));
  const shipped: ProjectEvidence['shipped'] = [];
  const inProgress: ProjectEvidence['inProgress'] = [];
  const earlier: string[] = [];
  const unattributed: number[] = [];
  const merged = src.mergedPrs(window);
  if (merged === null) couldnt.push('evidence reader failed (merged pull requests)');
  for (const pr of merged ?? []) {
    const st = creditFor({ state: src.creditStates?.get(pr.pr) ?? null, headSha: pr.headSha, links: links.filter((l) => l.pr === pr.pr), readings, prCreatedAt: pr.createdAt, now });
    src.creditStates?.set(pr.pr, st);
    const c = st.credit;
    if (c.state === 'credited' && c.conversationKey === conversationKey) shipped.push({ ref: `pr:${pr.pr}`, source: 'merged-pr', excerpt: pr.title.slice(0, ITEM_EXCERPT_CHARS) });
    else if (c.state === 'unattributed') unattributed.push(pr.pr);
  }
  for (const c of src.checks(conversationKey, window)) shipped.push({ ref: c.ref, source: 'check-result', excerpt: 'server-recorded accepted check' });
  const open = src.openPrs(conversationKey);
  const prBase: Array<Record<string, unknown>> = [];
  if (open === null) couldnt.push('evidence reader failed (open pull requests)');
  else if (isUnknown(open)) unknownSources.push(`open pull requests (${open.unknown.slice(0, 100)})`);
  for (const pr of Array.isArray(open) ? open : []) {
    if (pr.commits.some((c) => c.patchId === null)) { couldnt.push('couldn\'t check (no checkout)'); break; }
    if (pr.truncated) truncations.push(`open pull request ${pr.pr}: only its newest commits were read`);
    const fresh = newWorkSince(base, pr.commits);
    if (fresh.length) inProgress.push({ ref: `pr:${pr.pr}@${pr.head.slice(0, 12)}`, source: 'open-pr-commit', excerpt: `${fresh.length} new commit(s)` });
    else earlier.push(`open pull request ${pr.pr}, unchanged since the last baseline`);
    prBase.push({ ref: `pr:${pr.pr}`, head: pr.head, commitIds: pr.commits.map((c) => c.id).slice(0, 500), patchIds: pr.commits.map((c) => c.patchId).filter(Boolean).slice(0, 500) });
  }
  // Worktree readings bound to the project, per machine: incomplete coverage when a machine's latest reading ends before
  // the window end, or an entry is truncated.
  const wtBase: Array<Record<string, unknown>> = [];
  const latestByMachine = new Map<string, number>();
  for (const r of readings) latestByMachine.set(r.machineId, Math.max(latestByMachine.get(r.machineId) ?? 0, r.readAt));
  for (const m of src.machines()) if (!readingCoversWindow(latestByMachine.get(m) ?? null, window.end)) truncations.push(`worktree readings from ${m} end before the window end`);
  const rawReadings = bodies(entries, 'purpose-worktree-reading').filter((r) => r.body.machineId === r.origin);
  for (const r of rawReadings) {
    for (const e of (Array.isArray(r.body.entries) ? r.body.entries as Array<Record<string, unknown>> : [])) {
      if (e.conversationKey !== conversationKey) continue;
      if (!entryComplete({ truncated: e.truncated === true, readError: typeof e.readError === 'string' ? e.readError : undefined })) truncations.push(`a worktree's commit list on ${String(r.body.machineId)} is truncated`);
      const commits = (Array.isArray(e.commits) ? e.commits as Array<{ id: string; pushed: boolean; patchId?: string | null }> : []).filter((c) => !c.pushed);
      const fresh = newWorkSince(base, commits);
      if (fresh.length) inProgress.push({ ref: `wt:${String(e.pathHash).slice(0, 12)}@${String(r.body.machineId)}`, source: 'worktree-commit', excerpt: `${fresh.length} unpushed new commit(s)` });
      wtBase.push({ ref: `wt:${String(e.pathHash)}`, head: e.head ?? null, commitIds: commits.map((c) => c.id).slice(0, 500), patchIds: commits.map((c) => c.patchId).filter(Boolean).slice(0, 500) });
    }
  }
  const out = src.outgoing(conversationKey, window);
  if (out === null) couldnt.push('evidence reader failed (session messages)');
  else if (isUnknown(out)) unknownSources.push(`topic posts (${out.unknown.slice(0, 100)})`);
  for (const m of Array.isArray(out) ? out : []) {
    inProgress.push({ ref: `msg:${m.id}`, source: m.path === 'threadline' ? 'threadline' : 'message', excerpt: m.text.slice(0, ITEM_EXCERPT_CHARS), replyLink: m.path === 'threadline' ? null : m.replyLink ?? null, linkedMessage: m.linkedText ? m.linkedText.slice(0, ITEM_EXCERPT_CHARS) : null });
  }
  // Session-to-session messages and Chief of Staff check-ins: direction only, never a requester (no reply link is read
  // from them here), never delivery. Each message names its recipient so the call can class relays for other projects.
  const sm = src.sessionMessages ? src.sessionMessages(conversationKey, window) : { unknown: 'not wired on this machine' };
  if (sm === null) couldnt.push('evidence reader failed (session-to-session messages)');
  else if (isUnknown(sm)) unknownSources.push(`session-to-session messages and check-ins (${sm.unknown.slice(0, 100)})`);
  for (const m of Array.isArray(sm) ? sm : []) {
    if (!(m.at > window.start && m.at <= window.end)) continue;
    inProgress.push({ ref: `smsg:${m.id}`.slice(0, 200), source: 'message', excerpt: `to ${m.to}: ${m.subject} | ${m.body}`.slice(0, ITEM_EXCERPT_CHARS), replyLink: null, linkedMessage: null });
  }
  let sessionReach: import('./PurposeVerdict.js').SessionReach | undefined;
  try { sessionReach = src.sessionReach?.(conversationKey); } catch (e) {
    // A reach probe that throws is "not known", never "unreachable": the verdict then rests on the evidence alone.
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.sessionReach', primary: 'Learn whether the project session can be reached', fallback: 'Treat the reach as not known', reason: safeFailureClass(e), impact: 'An unreachable session in a quiet window reads as quiet, not unreachable.' }, conversationKey);
    sessionReach = { state: 'unknown', reason: 'probe-failed' };
  }
  const inputChars = [...shipped, ...inProgress].reduce((s, i) => s + i.excerpt.length + 80, 0) + earlier.join('').length;
  return {
    couldntCheck: couldnt[0] ?? null, shipped, inProgress, earlierContext: earlier, truncations,
    coverage: { window, machines: [...latestByMachine.keys()], unattributed: unattributed.slice(0, 50), truncations: truncations.slice(0, 20), uninstrumented: ['threadline'], ...(unknownSources.length ? { unknown: unknownSources.slice(0, 10) } : {}), ...(sessionReach ? { sessionReach } : {}) },
    lifecycle: src.lifecycle(conversationKey), baseline: { prs: prBase, worktrees: wtBase }, inputChars,
    ...(unknownSources.length ? { unknownSources } : {}), ...(sessionReach ? { sessionReach } : {}),
  };
}
