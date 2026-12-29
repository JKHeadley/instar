/**
 * User Intent Alignment routes (docs/specs/user-intent-alignment.md §2 "Routes", §9, §10, §11).
 *
 * Read-only, but for one route that has a filed message judged again. Bearer auth like every route; a scoped session sees only requests from its own place, a team member
 * only their own requests. Confined places' words never reach an agent-wide reader. No route lets a session set a
 * state, close a request or edit words.
 */
import { Router, type Request, type Response } from 'express';
import type { IntentAlignmentRuntime } from '../intentAlignment/runtime.js';
import { visibleTo, isOpen, waiting, waitsLate } from '../intentAlignment/IntentLedger.js';
import { unseal, WORDS_UNAVAILABLE } from '../intentAlignment/SealedQuotes.js';
import type { AskWords } from '../intentAlignment/IntentIntake.js';
import type { IntentRequest, RequestState } from '../intentAlignment/types.js';
import { REQUEST_STATES } from '../intentAlignment/types.js';

// E2E-PAIRING: EXEMPT — the fix-up only renamed this constant; the routes' alive test is tests/e2e/intent-alignment-alive.test.ts.
export const ALIGNMENT_SWITCHED_OFF_DETAIL = 'User Intent Alignment is switched off on this agent';

type Reader =
  | { kind: 'agent-wide' }
  | { kind: 'place'; conversationKey: string | null }
  | { kind: 'person'; personKey: string };

type Locals = { memorySession?: { placeKey?: string | null; audience: { kind: string } } };
type DeviceReq = Request & { instarDevicePerson?: { role?: string; userId?: string }; instarPrincipal?: { kind: string } };

/** The conversation a session's place key belongs to (`telegram:topic:N` → `telegram:N`, `app:<uuid>`, `slack:<ch>`). */
export function placeConversation(placeKey: string): string | null {
  const t = /^telegram:topic:(-?\d{1,20})$/.exec(placeKey); if (t) return `telegram:${t[1]}`;
  if (/^app:[0-9a-f-]{36}$/.test(placeKey)) return placeKey;
  if (/^slack:[A-Z0-9]{2,40}$/.test(placeKey)) return placeKey;
  return null;
}

export function readerOf(req: Request, res: Response): Reader {
  const session = (res.locals as Locals).memorySession;
  if (session) {
    const a = session.audience.kind;
    if (a === 'open' || a === 'owner' || a === 'system') return { kind: 'agent-wide' };
    return { kind: 'place', conversationKey: placeConversation(session.placeKey ?? '') };
  }
  const person = (req as DeviceReq).instarDevicePerson;
  if (person) {
    if (person.role === 'owner') return { kind: 'agent-wide' };
    // Any other device role sees only that person's own requests; no person id means nothing (fail closed).
    return { kind: 'person', personKey: person.userId ?? '\u0000none' };
  }
  return { kind: 'agent-wide' };
}

/** The audience rule (§11) for a reader. */
export function readerSees(reader: Reader, r: IntentRequest): boolean {
  if (reader.kind === 'person') return r.requester === reader.personKey;
  if (reader.kind === 'place') return !!reader.conversationKey && visibleTo(r, (ck) => ck === reader.conversationKey);
  return !r.confined; // agent-wide: confined places never reach it
}

function requestJson(r: IntentRequest, rt: IntentAlignmentRuntime, withWords: boolean): Record<string, unknown> {
  const fold = rt.store.fold(false);
  const out: Record<string, unknown> = {
    id: r.id, aliases: r.aliases, requesterRole: r.role, requester: r.requester, createdAt: r.createdAt, conversationKey: r.conversationKey,
    state: r.state, standingRule: r.standingRule, rank: r.rank, rankReason: r.rankReason, checkedAt: r.checkedAt,
    lastOutcomeChangeAt: r.lastOutcomeChangeAt, expectedAt: r.expectedAt, dueAt: r.dueAt, link: r.link, ownerSession: r.ownerSession, waitsSince: r.waits?.listed ? r.waits.since : null, waitsLate: waitsLate(r, Date.now()),
    repeats: r.repeats, checkIns: r.checkIns, challengedAt: r.challengedAt, confirmedAt: r.confirmedAt, withdrawnAt: r.withdrawnAt,
    evidence: r.evidence,
    sources: r.sources.map((s) => {
      const rc = fold.receipts.find((x) => x.sourceKey === s.sourceKey);
      const base: Record<string, unknown> = { sourceKey: s.sourceKey, kind: s.kind, at: s.at, conversationKey: s.conversationKey, nativeId: rc?.nativeId ?? null };
      if (rc?.attachment === 'unread') base.attachment = 'not read';
      if (rc?.earlier) base.judgedBefore = rc.earlier.map((e) => ({ at: e.at, kinds: e.asks.map((a) => a.kind) }));
      if (withWords && rc) {
        const key = rt.keys.get(rc.sourceKey);
        const ask = rc.asks.find((a) => [r.id, ...r.aliases].includes((a.requestId ?? a.targetId) ?? ''));
        const v = key && ask?.sealed ? unseal<AskWords & { priorityWords: string[]; timing: string | null; reason: string }>(key, ask.sealed) : null;
        base.words = v ? { quotes: v.quotes, priorityWords: v.priorityWords, timing: v.timing, ...(v.proposed ? { agentHadOffered: v.proposed } : {}), ...(v.understood ? { agentUnderstood: v.understood } : {}) } : WORDS_UNAVAILABLE;
      }
      return base;
    }),
    promises: r.promises.map((p) => {
      const base: Record<string, unknown> = { at: p.at, dueAt: p.dueAt, claim: p.claim, commitment: p.commitment, replySourceKey: p.replySourceKey };
      if (withWords) {
        const rp = fold.replies.find((x) => x.sourceKey === p.replySourceKey);
        const key = rp ? rt.keys.get(rp.sourceKey) : null;
        const pe = rp?.promises.find((x) => x.requestId === r.id || r.aliases.includes(x.requestId));
        const v = key && pe?.sealed ? unseal<{ quote: string; statedTime: string | null }>(key, pe.sealed) : null;
        base.words = v ?? WORDS_UNAVAILABLE;
      }
      return base;
    }),
  };
  return out;
}

export function mountIntentAlignmentRoutes(router: Router, get: () => IntentAlignmentRuntime | null): void {
  const rt = (res: Response): IntentAlignmentRuntime | null => {
    const r = get();
    if (!r || !r.enabled()) { res.status(503).json({ error: 'intent-alignment-off', detail: ALIGNMENT_SWITCHED_OFF_DETAIL }); return null; }
    return r;
  };

  router.get('/intent/requests', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = rt(res); if (!r) return;
    const reader = readerOf(req, res);
    const fold = r.store.fold();
    const q = req.query;
    const stateFilter = typeof q.state === 'string' ? q.state.split(',').filter((s) => (REQUEST_STATES as readonly string[]).includes(s)) as RequestState[] : null;
    const project = typeof q.project === 'string' ? q.project : null;
    const conversation = typeof q.conversation === 'string' ? q.conversation : null;
    const openOnly = q.open === '1';
    const limit = Math.floor(Math.min(500, Math.max(1, Number(q.limit) || 200)));
    if (q.offset !== undefined && !/^\d{1,9}$/.test(String(q.offset))) { res.status(400).json({ error: 'bad-offset', detail: 'offset is a whole number, 0 or more' }); return; }
    const offset = Number(q.offset ?? 0);
    let list = [...fold.requests.values()].filter((x) => readerSees(reader, x));
    if (stateFilter?.length) list = list.filter((x) => stateFilter.includes(x.state));
    if (openOnly) list = list.filter((x) => isOpen(x));
    if (project) list = list.filter((x) => x.link.project === project || x.projectTag === project);
    if (conversation) list = list.filter((x) => x.places.includes(conversation));
    list.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (a.createdAt < b.createdAt ? 1 : -1));
    if (q.waiting === '1') list = waiting(list); // the requests nobody has, the longest wait first
    const body: Record<string, unknown> = { count: list.length, requests: list.slice(offset, offset + limit).map((x) => requestJson(x, r, false)) };
    // A list that is cut says so, and names the question that gives the following ones.
    const end = offset + limit;
    if (list.length > end) {
      const next = new URLSearchParams();
      for (const k of ['state', 'open', 'project', 'conversation', 'waiting']) if (typeof q[k] === 'string') next.set(k, q[k] as string);
      next.set('limit', String(limit)); next.set('offset', String(end));
      body.notShown = list.length - end;
      body.next = `/intent/requests?${next}`;
    }
    // Project Alignment (149932): a project's non-request receipts too, the owner's only, never a confined place.
    if (q.includeMessages === '1' && (project || conversation) && reader.kind === 'agent-wide') {
      const places = new Set<string>(conversation ? [conversation] : []);
      for (const x of list) for (const p of x.places) places.add(p);
      const msgs = fold.receipts.filter((rc) => rc.role === 'owner' && !rc.confined && places.has(rc.conversationKey) && rc.asks.every((a) => a.kind === 'conversation' || a.kind === 'answer-or-approval'))
        .sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 200)
        .map((rc) => { const key = r.keys.get(rc.sourceKey); return { sourceKey: rc.sourceKey, conversationKey: rc.conversationKey, nativeId: rc.nativeId, at: rc.at, text: key && rc.sealedText ? (unseal<string>(key, rc.sealedText) ?? WORDS_UNAVAILABLE) : WORDS_UNAVAILABLE }; });
      body.messages = msgs;
    }
    res.json(body);
  });

  router.get('/intent/requests/:id', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = rt(res); if (!r) return;
    const reader = readerOf(req, res);
    const fold = r.store.fold();
    const id = String(req.params.id);
    const canonical = fold.aliases.get(id) ?? id;
    const x = fold.requests.get(canonical);
    // Not found and not visible answer the same, so nobody can probe.
    if (!x || !readerSees(reader, x)) { res.status(404).json({ error: 'not-found' }); return; }
    res.json({ request: requestJson(x, r, true), ...(canonical !== id ? { mergedInto: canonical } : {}) });
  });

  // Judge one filed message again. The verdict before stays on the record; nobody writes a state, a request or words.
  router.post('/intent/messages/judge-again', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.headers['x-instar-request'] !== '1') { res.status(403).json({ error: 'missing-request-header' }); return; }
    const r = rt(res); if (!r) return;
    const reader = readerOf(req, res);
    const { conversationKey, messageId } = (req.body ?? {}) as { conversationKey?: unknown; messageId?: unknown };
    if (typeof conversationKey !== 'string' || !/^[\w.-]{1,200}$/.test(String(messageId ?? ''))) { res.status(400).json({ error: 'conversationKey and messageId required' }); return; }
    const rc = reader.kind === 'agent-wide' ? r.store.fold().receipts.find((x) => x.conversationKey === conversationKey && x.nativeId === String(messageId) && !x.confined) : undefined;
    const result = rc ? r.intake.judgeAgain(rc.sourceKey) : 'not-found';
    // Not found and not visible answer the same, so nobody can probe.
    if (result === 'not-found') { res.status(404).json({ error: 'not-found' }); return; }
    if (result === 'queued') { res.status(202).json({ result }); return; }
    res.status(409).json({ error: result });
  });

  router.get('/intent/watchlist', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = rt(res); if (!r) return;
    const reader = readerOf(req, res);
    const fold = r.store.fold();
    const canRead = (ck: string) => {
      if (reader.kind === 'place') return ck === reader.conversationKey;
      if (reader.kind === 'person') return fold.receipts.some((rc) => rc.conversationKey === ck && rc.requester === reader.personKey);
      // Agent-wide: the watch list never reveals a confined conversation.
      return !fold.receipts.some((rc) => rc.conversationKey === ck && rc.confined);
    };
    const items = r.review.watchlist(fold, canRead).filter((w) => w.kind === 'project' ? reader.kind === 'agent-wide' : canRead(w.key));
    res.json({ count: items.length, items });
  });

  router.get('/intent/review/latest', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = rt(res); if (!r) return;
    const reader = readerOf(req, res);
    const fold = r.store.fold();
    const full = fold.passes.find((p) => p.kind === 'full') ?? null;
    const light = fold.passes.find((p) => p.kind === 'light') ?? null;
    // The summary document is owner-only: its link goes to an agent-wide reader only.
    const strip = (p: typeof full) => p && (reader.kind === 'agent-wide' ? p : { ...p, summaryDocId: null, summaryUrl: null });
    res.json({ full: strip(full), light: strip(light), status: reader.kind === 'agent-wide' ? r.status() : undefined });
  });
}
