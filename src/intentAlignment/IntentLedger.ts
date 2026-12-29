/**
 * The request ledger as a pure fold over records (docs/specs/user-intent-alignment.md §2).
 *
 * Receipts create and touch requests; reply receipts carry promises; the lease holder's state, merge and episode
 * records carry the review's conclusions. A merged request's id stays resolvable as an alias. Nothing here reads a
 * clock, a file or a network.
 */
import type {
  IntentRecord, IntentRequest, ReceiptRecord, ReplyRecord, StateRecord, MergeRecord, EpisodeRecord, CursorRecord,
  PassRecord, SpendRecord, AskKind,
} from './types.js';

export interface LedgerFold {
  requests: Map<string, IntentRequest>;
  /** alias id → canonical id */
  aliases: Map<string, string>;
  receipts: ReceiptRecord[];
  replies: ReplyRecord[];
  episodes: EpisodeRecord[];
  cursors: CursorRecord[];
  passes: PassRecord[];
  spend: SpendRecord[];
  tombstones: Set<string>;
  merges: MergeRecord[];
}

/** Resolve an id through merges (bounded, cycle-safe). */
export function resolveId(aliases: Map<string, string>, id: string): string {
  let cur = id;
  for (let i = 0; i < 32; i++) { const next = aliases.get(cur); if (!next || next === cur) return cur; cur = next; }
  return cur;
}

/** Kinds that act only after the frontier re-judge (§3 floors). */
const ACT_AFTER_REJUDGE: ReadonlySet<AskKind> = new Set(['withdrawal', 'confirmed-done']);

export function foldLedger(records: Iterable<IntentRecord>): LedgerFold {
  const receipts: ReceiptRecord[] = []; const replies: ReplyRecord[] = []; const states = new Map<string, StateRecord>();
  const merges: MergeRecord[] = []; const episodes: EpisodeRecord[] = []; const cursors: CursorRecord[] = [];
  const passes: PassRecord[] = []; const spend: SpendRecord[] = []; const tombstones = new Set<string>();
  for (const r of records) {
    switch (r.t) {
      case 'receipt': receipts.push(r); break;
      case 'reply': replies.push(r); break;
      case 'state': { const prev = states.get(r.requestId); if (!prev || prev.checkedAt <= r.checkedAt) states.set(r.requestId, r); break; }
      case 'merge': merges.push(r); break;
      case 'episode': episodes.push(r); break;
      case 'cursor': cursors.push(r); break;
      case 'pass': passes.push(r); break;
      case 'spend': spend.push(r); break;
      case 'tombstone': tombstones.add(r.sourceKey); break;
    }
  }
  receipts.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.sourceKey < b.sourceKey ? -1 : 1));
  const aliases = new Map<string, string>();
  for (const m of merges) aliases.set(m.fromId, m.intoId);
  const requests = new Map<string, IntentRequest>();

  // 1. requests are created by new-request / standing-rule asks; an unknown-status receipt with an ask creates one in `unknown`.
  for (const rc of receipts) {
    if (!rc.requester || !rc.role) continue;
    for (const a of rc.asks) {
      if ((a.kind !== 'new-request' && a.kind !== 'standing-rule') || !a.requestId) continue;
      if (requests.has(a.requestId)) continue;
      requests.set(a.requestId, {
        id: a.requestId, aliases: [], requester: rc.requester, role: rc.role, createdAt: rc.at,
        conversationKey: rc.conversationKey, projectTag: a.projectTag ?? null, standingRule: a.kind === 'standing-rule',
        sources: [], promises: [], state: a.kind === 'standing-rule' ? 'standing-rule' : rc.status === 'unknown' ? 'unknown' : 'open',
        evidence: [], checkedAt: null, lastOutcomeChangeAt: null, link: { project: null, card: null, commitment: null },
        ownerSession: null, waits: null, expectedAt: null, rank: null, rankReason: null, priorityWeight: 0, repeats: 0, checkIns: 0,
        challengedAt: null, confirmedAt: null, withdrawnAt: null, dueAt: a.dueAt ?? null, places: [], confined: false,
      });
    }
  }
  // 2. merges move a request's sources to its target; the merged id stays an alias.
  const target = (id: string): IntentRequest | undefined => requests.get(resolveId(aliases, id));
  // 3. every ask (creation and reference) becomes a source of its request.
  for (const rc of receipts) {
    if (!rc.requester) continue;
    for (const a of rc.asks) {
      const id = a.requestId ?? a.targetId; if (!id || a.kind === 'conversation') continue;
      const req = target(id); if (!req) continue;
      // A requester's words affect only that requester's records (§11).
      if (req.requester !== rc.requester) continue;
      if (ACT_AFTER_REJUDGE.has(a.kind) && !rc.rejudged) continue;
      req.sources.push({ sourceKey: rc.sourceKey, kind: a.kind, at: rc.at, conversationKey: rc.conversationKey, confined: rc.confined });
      if (!req.places.includes(rc.conversationKey)) req.places.push(rc.conversationKey);
      if (rc.confined) req.confined = true;
      req.priorityWeight += a.priorityWeight ?? 0;
      if (a.dueAt && (!req.dueAt || a.dueAt < req.dueAt)) req.dueAt = a.dueAt;
      if (a.kind === 'more-of') req.repeats += 1;
      if (a.kind === 'check-in') req.checkIns += 1;
      if (a.kind === 'challenges-done') req.challengedAt = rc.at;
      if (a.kind === 'confirmed-done') req.confirmedAt = rc.at;
      if (a.kind === 'withdrawal') req.withdrawnAt = rc.at;
      if (a.projectTag && !req.projectTag) req.projectTag = a.projectTag;
    }
  }
  for (const m of merges) {
    const into = requests.get(resolveId(aliases, m.intoId)); if (!into || !requests.has(m.fromId)) continue;
    const from = requests.get(m.fromId)!;
    if (from.requester !== into.requester) continue;
    into.aliases.push(m.fromId, ...from.aliases);
    into.sources.push(...from.sources);
    for (const p of from.places) if (!into.places.includes(p)) into.places.push(p);
    into.confined = into.confined || from.confined;
    into.repeats += from.repeats + 1; into.checkIns += from.checkIns; into.priorityWeight += from.priorityWeight;
    for (const k of ['challengedAt', 'confirmedAt', 'withdrawnAt'] as const) if (from[k] && (!into[k] || from[k]! > into[k]!)) into[k] = from[k];
    if (from.dueAt && (!into.dueAt || from.dueAt < into.dueAt)) into.dueAt = from.dueAt;
    if (from.createdAt < into.createdAt) into.createdAt = from.createdAt;
    requests.delete(m.fromId);
  }
  // 4. promises from reply receipts.
  for (const rp of replies) {
    for (const p of rp.promises) {
      const req = target(p.requestId); if (!req) continue;
      if (req.promises.some((x) => x.replySourceKey === rp.sourceKey && x.dueAt === p.dueAt && x.claim === p.claim)) continue;
      req.promises.push({ replySourceKey: rp.sourceKey, at: rp.at, dueAt: p.dueAt, claim: p.claim, commitment: p.commitment ?? null });
    }
  }
  // 5. the review's conclusions.
  for (const [id, st] of states) {
    const req = target(id); if (!req) continue;
    if (req.checkedAt && req.checkedAt > st.checkedAt) continue;
    req.state = req.standingRule && st.state !== 'withdrawn' ? 'standing-rule' : st.state;
    req.evidence = st.evidence; req.checkedAt = st.checkedAt; req.lastOutcomeChangeAt = st.lastOutcomeChangeAt;
    req.link = st.link; req.ownerSession = st.ownerSession; req.waits = st.waits ?? null; req.expectedAt = st.expectedAt; req.rank = st.rank; req.rankReason = st.rankReason;
  }
  // A challenge reopens at once (§3 floors), before any review: a done request challenged later is not done, and one that was over is not over.
  for (const req of requests.values()) {
    if ((req.state === 'done' || req.state === 'over') && req.challengedAt && (!req.confirmedAt || req.challengedAt > req.confirmedAt) && (!req.checkedAt || req.challengedAt > req.checkedAt)) req.state = 'stalled';
    if (req.withdrawnAt && (!req.checkedAt || req.withdrawnAt > req.checkedAt)) req.state = 'withdrawn';
  }
  return { requests, aliases, receipts, replies, episodes, cursors, passes, spend, tombstones, merges };
}

/** The audience rule (§11): a reader sees a request only if they could already read every place it came from. */
export function visibleTo(req: Pick<IntentRequest, 'places'>, canRead: (conversationKey: string) => boolean): boolean {
  return req.places.length > 0 && req.places.every((p) => canRead(p));
}

/** The requests nobody has, the longest wait first. */
export function waiting(requests: Iterable<IntentRequest>): IntentRequest[] {
  return [...requests].filter((r) => r.waits?.listed && isOpen(r)).sort((a, b) => (a.waits!.since + a.createdAt < b.waits!.since + b.createdAt ? -1 : 1));
}

/** A request may wait three days; then the list calls it late. */
export const waitsLate = (r: Pick<IntentRequest, 'waits'>, now: number): boolean => !!r.waits?.listed && now - Date.parse(r.waits.since) > 3 * 86_400_000;

/** Is a request open for routing and review (not closed)? */
export function isOpen(req: Pick<IntentRequest, 'state'>): boolean {
  return req.state !== 'done' && req.state !== 'withdrawn' && req.state !== 'standing-rule' && req.state !== 'over';
}
