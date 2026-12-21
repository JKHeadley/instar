/**
 * Change-caused failure marks (spec: docs/specs/local-verify-change-caused-failure-mark.md).
 *
 * A mark says: this exact (repo, pr, head) failed its full run on its own change, so the line must
 * not run that exact head again. It is carried as a PR comment written by the agent's own GitHub
 * identity, so every lease holder reads the same marks and an install cannot erase them. A mark only
 * ever blocks; there is no supported clear (new code is a new key).
 *
 * This module holds the pure parts (the comment format, reading a page set, fencing) and a small
 * in-memory cache. GitHub I/O is behind seams; the service decides where the guard is consulted.
 */
/*
 * RULE 3.1 rationale (state-detector registry: localVerify/changeCausedMarks.ts):
 *  - Upstream: GitHub REST API JSON through gh: `api user`, the PR's issue comments (--paginate --slurp), `api pulls/N`,
 *    and the posted comment's author id.
 *  - Criticality: MEDIUM. A read decides whether a queued head is held as change-caused. A misread can cost at most one
 *    repeat full run (the behaviour before this feature); it never runs anything else, and never merges.
 *  - Frequency: one listing per queued PR head per lease epoch (at most 4 at once), plus one post per confirmed failure.
 *  - Stability: stable, versioned REST JSON with fields read by name, never text matching.
 *  - Fallback: any shape the code does not expect is "not read", never "no mark": a failed command, unparseable JSON, a
 *    non-list or empty page set, a comment without a readable id or body (the listing is then incomplete), an unreadable
 *    author or identity. A failed read never changes a known value, so a mark already seen keeps blocking; a write
 *    refuses on any unknown identity, author or pending state.
 *  - → Verdict: Partial. No canary against live GitHub yet; unit and integration tests drive every shape above through
 *    the real seams. Registry row added with this change.
 */
import crypto from 'node:crypto';

/** The fixed sentence a person reading the PR sees. It names nobody and carries no at-sign. */
export const MARK_SENTENCE =
  'Local Verify: this exact version failed its full run on its own change; it will not be run again until new code is pushed.';

const SHA = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const EVIDENCE = /^[0-9a-f]{16}$/;
const MARK_LINE = /^<!-- local-verify-change-caused v1 repo=(\S+) pr=(\d+) head=([0-9a-f]{40}) evidence=([0-9a-f]{16}) -->$/;

export interface MarkKey { repo: string; pr: number; head: string }

export function markKey(k: MarkKey): string { return `${k.repo}#${k.pr}@${k.head}`; }

/** First 16 hex of SHA-256 over the local failureRef: ties the comment to local evidence without publishing it. */
export function evidenceHash(failureRef: string): string {
  return crypto.createHash('sha256').update(failureRef, 'utf8').digest('hex').slice(0, 16);
}

/** The exact comment body. Throws on a malformed key, so a bad call can never post free text. */
export function markBody(k: MarkKey, evidence: string): string {
  if (!REPO.test(k.repo) || !(Number.isInteger(k.pr) && k.pr > 0) || !SHA.test(k.head) || !EVIDENCE.test(evidence)) {
    throw new Error('change-caused mark: malformed key or evidence');
  }
  return `${MARK_SENTENCE}\n\n<!-- local-verify-change-caused v1 repo=${k.repo} pr=${k.pr} head=${k.head} evidence=${evidence} -->`;
}

/**
 * The key a comment body marks, or null. Valid only when the body is EXACTLY the fixed sentence,
 * a blank line, and one well-formed hidden line: an edited body that no longer has this shape stops
 * counting.
 */
export function parseMarkBody(body: unknown): (MarkKey & { evidence: string }) | null {
  if (typeof body !== 'string') return null;
  const text = body.replace(/\r\n/g, '\n').trim();
  const parts = text.split('\n\n');
  if (parts.length !== 2 || parts[0] !== MARK_SENTENCE) return null;
  const m = MARK_LINE.exec(parts[1]);
  if (!m) return null;
  const pr = Number(m[2]);
  if (!REPO.test(m[1]) || !(Number.isSafeInteger(pr) && pr > 0)) return null;
  return { repo: m[1], pr, head: m[3], evidence: m[4] };
}

/** One PR comment as the seam returns it. `userId` is null when GitHub did not return a readable author. */
export interface PrComment { id: number; userId: number | null; body: string }

/** A whole comment listing: `complete` is false when any page failed or the listing may be cut short. */
export interface CommentListing { complete: boolean; comments: readonly PrComment[] }

export type MarkReadResult =
  | { state: 'marked'; commentId: number }
  | { state: 'not-marked' }
  | { state: 'failed'; reason: 'listing-incomplete' | 'listing-unreadable' | 'author-unreadable' | 'trusted-identity-unknown' };

/**
 * Read one key's state from a listing. Any valid matching comment by the trusted identity marks the
 * key (no event ordering). Absence is established only by a COMPLETE listing in which every comment
 * that matches the key has a readable author: a matching comment with an unreadable author makes the
 * read fail, never shows absence. Other readable authors are ignored.
 */
export function readMark(listing: CommentListing | null, k: MarkKey, trustedUserId: number | null): MarkReadResult {
  if (!listing) return { state: 'failed', reason: 'listing-unreadable' };
  if (trustedUserId === null || !Number.isSafeInteger(trustedUserId)) return { state: 'failed', reason: 'trusted-identity-unknown' };
  let authorUnreadable = false;
  for (const c of listing.comments) {
    const parsed = parseMarkBody(c.body);
    if (!parsed || parsed.repo !== k.repo || parsed.pr !== k.pr || parsed.head !== k.head) continue;
    if (c.userId === null) { authorUnreadable = true; continue; }
    if (c.userId === trustedUserId) return { state: 'marked', commentId: c.id };
  }
  if (authorUnreadable) return { state: 'failed', reason: 'author-unreadable' };
  if (!listing.complete) return { state: 'failed', reason: 'listing-incomplete' };
  return { state: 'not-marked' };
}

export type CachedState = 'marked' | 'not-marked' | 'unknown';

interface CacheEntry {
  state: 'marked' | 'not-marked';
  /** When the read that set this started (ms), or the write time for a local write. */
  at: number;
  /** Monotonic sequence of the read or write that set this. */
  seq: number;
  epoch: number | null;
}

/**
 * The per-machine, in-memory copy of the GitHub truth. The guard reads only this (never GitHub).
 *
 * Fencing: a read result is applied only when no later read or local write for the key has already
 * been applied, and the lease epoch did not change while it was in flight. A failed read never changes
 * a known value, so known marks survive outages. A complete, newer read is the truth: if the only
 * valid comment was deleted or edited, the key reads not-marked (that is not a supported clear route,
 * but it is what GitHub says, and the spec discloses it).
 */
export class ChangeCausedMarkCache {
  private readonly entries = new Map<string, CacheEntry>();
  private seq = 0;
  private lastAppliedSeq = new Map<string, number>();
  /** The lease epoch in which the key's last read FINISHED (applied or failed). */
  private readonly finishedIn = new Map<string, number | null>();

  /** Start a read: returns the token to pass to `applyRead`. */
  beginRead(k: MarkKey, now: number, epoch: number | null): { key: string; seq: number; at: number; epoch: number | null } {
    return { key: markKey(k), seq: ++this.seq, at: now, epoch };
  }

  /**
   * Apply a read result. Returns whether it was applied. A failed read, a read older than the last
   * applied read or write for the key, or a read across a lease change is dropped.
   */
  applyRead(token: { key: string; seq: number; at: number; epoch: number | null }, result: MarkReadResult, currentEpoch: number | null): boolean {
    if (result.state === 'failed') return false;
    if (token.epoch !== currentEpoch) return false;
    const last = this.lastAppliedSeq.get(token.key) ?? 0;
    if (token.seq < last) return false;
    this.entries.set(token.key, { state: result.state, at: token.at, seq: token.seq, epoch: currentEpoch });
    this.lastAppliedSeq.set(token.key, token.seq);
    return true;
  }

  /**
   * Record that a read begun under `token.epoch` has finished, whatever its result. A key counts as read
   * for the current lease only when a read BEGUN in that epoch finished, so a read that crossed a lease
   * change never counts, and a failed read in the current epoch counts (the key is then unknown, as today).
   */
  noteFinished(token: { key: string; epoch: number | null }): void { this.finishedIn.set(token.key, token.epoch); }

  /** Whether a read begun in `epoch` has finished for the key (or this machine wrote or confirmed the mark in it). */
  readIn(k: MarkKey, epoch: number | null): boolean {
    const key = markKey(k);
    return this.finishedIn.has(key) && this.finishedIn.get(key) === epoch;
  }

  /** A local mark write (or a confirmed existing mark): marked at once, fencing every older read. */
  noteMarked(k: MarkKey, now: number, epoch: number | null): void {
    const key = markKey(k);
    const seq = ++this.seq;
    this.entries.set(key, { state: 'marked', at: now, seq, epoch });
    this.lastAppliedSeq.set(key, seq);
    this.finishedIn.set(key, epoch);
  }

  state(k: MarkKey): CachedState { return this.entries.get(markKey(k))?.state ?? 'unknown'; }

  /** ms since the key's last applied read or write, or null when never read. */
  age(k: MarkKey, now: number): number | null {
    const e = this.entries.get(markKey(k));
    return e ? now - e.at : null;
  }

  /** Forget keys not in `keep` (queue entries that left), so the cache is bounded by the queue. */
  retainOnly(keep: ReadonlySet<string>): void {
    for (const key of [...this.entries.keys()]) {
      if (keep.has(key)) continue;
      const e = this.entries.get(key);
      if (e?.state === 'marked') continue; // a known mark is kept: it costs one entry and only ever blocks
      this.entries.delete(key);
      this.lastAppliedSeq.delete(key);
      this.finishedIn.delete(key);
    }
  }
}

// ── GitHub seams ───────────────────────────────────────────────────────

/** The live PR as the write route needs it. `openerId` is null when the author cannot be read. */
export interface MarkPrView { state: 'open' | 'closed'; headSha: string; openerId: number | null }

/**
 * A post's outcome. `authorId` is the numeric id GitHub reports as the posted comment's author (null when
 * it cannot be read). `ambiguous` when it may have landed (timeout, no answer, 5xx).
 */
export type MarkPostResult =
  | { ok: true; authorId: number | null }
  /** `notSent`: refused before anything was sent; `detail` then names why (a FailureMarkRefusal code or 'not a mark body'). */
  | { ok: false; ambiguous: boolean; detail: string; notSent?: true };

/**
 * What the post needs from its caller: the account id it must be acting as, and a synchronous last
 * check run after the seam's final await and immediately before the POST (null = go, else the reason).
 */
export interface MarkPostGuard {
  expectedUserId: number;
  beforePost: () => string | null;
}

export interface FailureMarkSeams {
  /** Every comment on the PR, or null when the listing cannot be read whole. */
  listComments(pr: number): Promise<CommentListing | null>;
  /** The live PR, or null when it cannot be read. */
  readPr(pr: number): Promise<MarkPrView | null>;
  /**
   * The stable numeric id of the account the agent is acting as right now, read fresh on every call
   * (never cached, so a credential rotation is seen), and only when that account's login is the
   * configured `expectedGhLogin`. Null when it cannot be read, no login is configured, or it differs.
   */
  trustedUserId(): Promise<number | null>;
  /**
   * Post exactly one comment (callers pass only `markBody` output), through ONE pinned GitHub
   * environment: it reads the acting account through that environment, refuses unless it is the
   * expected login and id, runs `guard.beforePost()` with no await after it, and posts through the
   * same environment.
   */
  postComment(pr: number, body: string, guard: MarkPostGuard): Promise<MarkPostResult>;
}

type GhCall = (args: string[]) => Promise<{ ok: true; stdout: string } | { ok: false; status: number | null; timedOut: boolean; detail: string }>;

/** Build the seams over the agent's own GitHub identity (the same env the other local-verify reads use). */
/**
 * `pin` returns a gh caller bound to one resolved GitHub environment (null when none resolves); when it
 * is absent, `call` serves (tests). The identity read before a post and the post itself go through
 * one pinned caller, so a credential that changes between calls cannot post.
 */
export function buildFailureMarkSeams(repo: string, expectedGhLogin: string, call: GhCall, pin?: () => GhCall | null): FailureMarkSeams {
  const expected = expectedGhLogin.trim();
  const posInt = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
  const actingId = async (run: GhCall): Promise<number | null> => {
    if (!expected) return null;
    const r = await run(['api', 'user', '--jq', '{id: .id, login: .login}']);
    if (!r.ok) return null;
    try {
      const v = JSON.parse(r.stdout) as { id?: unknown; login?: unknown };
      if (typeof v.login !== 'string' || v.login !== expected) return null;
      return posInt(v.id);
    } catch { return null; } // @silent-fallback-ok: an unreadable identity is unknown, and unknown refuses every write
  };
  return {
    async listComments(pr) {
      if (!Number.isSafeInteger(pr) || pr < 1) return null;
      const r = await call(['api', `repos/${repo}/issues/${pr}/comments?per_page=100`, '--paginate', '--slurp']);
      if (!r.ok) return null;
      let pages: unknown;
      try { pages = JSON.parse(r.stdout); } catch { return null; } // @silent-fallback-ok: an unparseable listing is a failed read, never "no marks"
      if (!Array.isArray(pages)) return null;
      // --slurp gives [[]] for a PR with no comments; zero pages is not that answer, so it proves nothing.
      let complete = pages.length > 0;
      const comments: PrComment[] = [];
      for (const page of pages) {
        if (!Array.isArray(page)) return null; // a page that is not a list is a failed read, never a short one
        for (const c of page as Array<{ id?: unknown; user?: { id?: unknown } | null; body?: unknown } | null>) {
          const id = posInt(c?.id);
          if (id === null) return null;
          // A comment whose body cannot be read could be a mark: the listing can no longer show absence. The readable
          // comments are kept, so a valid mark elsewhere on the PR still blocks.
          if (typeof c?.body !== 'string') { complete = false; continue; }
          comments.push({ id, userId: posInt(c?.user?.id), body: c.body });
        }
      }
      return { complete, comments };
    },
    async readPr(pr) {
      if (!Number.isSafeInteger(pr) || pr < 1) return null;
      const r = await call(['api', `repos/${repo}/pulls/${pr}`, '--jq', '{state, head: .head.sha, user: .user.id}']);
      if (!r.ok) return null;
      try {
        const v = JSON.parse(r.stdout) as { state?: unknown; head?: unknown; user?: unknown };
        if ((v.state !== 'open' && v.state !== 'closed') || typeof v.head !== 'string' || !SHA.test(v.head)) return null;
        return { state: v.state, headSha: v.head, openerId: posInt(v.user) };
      } catch { return null; } // @silent-fallback-ok: an unreadable PR refuses the write (pr-unreadable)
    },
    async trustedUserId() { return actingId(call); },
    async postComment(pr, body, guard) {
      if (parseMarkBody(body) === null) return { ok: false, ambiguous: false, notSent: true, detail: 'not a mark body' };
      const run = pin ? pin() : call;
      if (!run) return { ok: false, ambiguous: false, notSent: true, detail: 'identity-unverified' };
      const id = await actingId(run);
      if (id === null || id !== guard.expectedUserId) return { ok: false, ambiguous: false, notSent: true, detail: 'identity-unverified' };
      // No await between this last check and the POST below.
      const stop = guard.beforePost();
      if (stop !== null) return { ok: false, ambiguous: false, notSent: true, detail: stop };
      const r = await run(['api', '-X', 'POST', `repos/${repo}/issues/${pr}/comments`, '-f', `body=${body}`, '--jq', '.user.id']);
      if (r.ok) return { ok: true, authorId: posInt(Number(r.stdout.trim())) };
      // A 4xx is a clear refusal; a timeout, no HTTP answer or a 5xx may have landed.
      const ambiguous = r.timedOut || r.status === null || r.status >= 500;
      return { ok: false, ambiguous, detail: r.detail.slice(0, 200) };
    },
  };
}
