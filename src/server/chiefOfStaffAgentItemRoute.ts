/**
 * POST /chief-of-staff/projects/:key/items/:itemId/agent-report (docs/specs/cos-measured-done-items.md §2.2): the project's own
 * session reports on one item the Chief moved: not met yet (with nextCheckBy) or met, with evidence, naming the current
 * assignment and generation. Who the caller is comes from how the
 * request authenticated (a memory-scoped session token resolves to `memorySession` on the holder), never from the body:
 * only a session whose binding names this project's conversation may report, exactly as for the project question.
 */
import { bindingNamesConversation } from './workBoardRoutes.js';
import { CHIEF_SESSION_WRITER, PROJECT_SESSION_WRITER, type RemeasureSender } from '../core/ChiefOfStaffMeasuredItems.js';
import type { ChiefOfStaffLoop } from '../core/ChiefOfStaffLoop.js';

type R = { ok: true; [k: string]: unknown } | { ok: false; status: number; error: string };

export interface AgentItemReportLoop {
  rootKey(): string | null;
  classifyItem(input: { conversationKey: string; itemId: string; checkRef?: unknown; classification: unknown; reason: unknown; reviewerConversation: string; session: string }): Promise<R>;
  measureReview(input: { conversationKey: string; itemId: string; checkRef?: unknown; verdict: unknown; condition: unknown; restoreKey: unknown; note?: unknown; reviewerConversation: string; session: string }): Promise<R>;
  designate(input: { conversationKey: string; itemId: string; condition: unknown; why: unknown; firstReportBy?: unknown; expectedBy?: unknown; reviewKey: unknown; restoreKey: unknown; session: string }): Promise<R>;
  setAgentWait(input: { conversationKey: string; itemId: string; until: unknown; reason: unknown; session: string }): Promise<R>;
  recordMoveNotice(input: { conversationKey: string; itemId: string; assignmentId: unknown; messageRef: unknown }): Promise<R>;
  restoreItem(input: { conversationKey: string; itemId: string; token?: string }): Promise<R>;
  restoreCheckFor(conversationKey: string, itemId: string, token: string): boolean;
  restoreView(conversationKey: string, itemId: string, token: string): { itemText: string; projectTitle: string; state: 'current' | 'restored' | 'superseded' } | null;
  agentItemReport(input: { conversationKey: string; itemId: string; state: unknown; evidence: unknown; assignmentId: unknown; generation: unknown; nextCheckBy: unknown; session: string }): Promise<{ ok: true } | { ok: false; status: number; error: string }>;
}

const refuseUnbound = { status: 403, body: { error: 'project-session-required', message: 'Only the session working in this project\'s own conversation can report on its done items.' } };

export async function agentItemReportRoute(
  loop: AgentItemReportLoop | null | undefined,
  session: { placeKey: string | null; sessionId?: string | null } | null | undefined,
  key: string,
  itemId: string,
  body: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  if (!session || !bindingNamesConversation(session.placeKey, key)) return refuseUnbound;
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  // The writer is stamped from the binding checked above; a body field never names it.
  const r = await loop.agentItemReport({ conversationKey: key, itemId, state: b.state, evidence: b.evidence, assignmentId: b.assignmentId, generation: b.generation, nextCheckBy: b.nextCheckBy, session: String(session.sessionId || session.placeKey || 'project-session') });
  return r.ok ? { status: 201, body: { ok: true } } : { status: r.status, body: { error: r.error } };
}

/** The conversation a place binding names (`app:X` → X, `telegram:topic:N` → `telegram:N`), or null. */
export function placeConversation(placeKey: string | null | undefined): string | null {
  if (!placeKey) return null;
  if (placeKey.startsWith('app:')) return placeKey.slice(4) || null;
  const tg = /^telegram:topic:(-?\d+)$/.exec(placeKey);
  return tg ? `telegram:${tg[1]}` : placeKey;
}

type Session = { placeKey: string | null; sessionId?: string | null } | null | undefined;
const out = (r: R, created = 201): { status: number; body: Record<string, unknown> } => {
  if (r.ok) { const { ok: _ok, ...rest } = r; return { status: created, body: { ok: true, ...rest } }; }
  return { status: r.status, body: { error: r.error } };
};
const sessionName = (s: NonNullable<Session>, fallback: string) => String(s.sessionId || s.placeKey || fallback);

/**
 * POST …/items/:itemId/review (cos-measured-done-items §2.1, check A): a session in a conversation other than the root and
 * the project's records agree or dissent. The reviewer conversation is stamped from the token's place binding; a body
 * field never names it, and an unbound token (the full agent key) is refused.
 */
export async function measureReviewRoute(loop: AgentItemReportLoop | null | undefined, session: Session, key: string, itemId: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const rc = placeConversation(session?.placeKey);
  if (!session || !rc) return { status: 403, body: { error: 'place-bound-session-required', message: 'A review must come from a session working in its own conversation.' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  return out(await loop.measureReview({ conversationKey: key, itemId, checkRef: b.checkRef, verdict: b.verdict, condition: b.condition, restoreKey: b.restoreKey, note: b.note, reviewerConversation: rc, session: sessionName(session, 'review-session') }));
}

/** POST …/items/:itemId/designate (§2.1): only the Chief of Staff's own session (binding names the root). */
export async function designateRoute(loop: AgentItemReportLoop | null | undefined, session: Session, key: string, itemId: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const root = loop.rootKey();
  if (!session || !root || !bindingNamesConversation(session.placeKey, root)) return { status: 403, body: { error: 'chief-session-required', message: 'Only the Chief of Staff session can move a done item to agents.' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const r = await loop.designate({ conversationKey: key, itemId, condition: b.condition, why: b.why, firstReportBy: b.firstReportBy, expectedBy: b.expectedBy, reviewKey: b.reviewKey, restoreKey: b.restoreKey, session: sessionName(session, 'chief-of-staff-session') });
  return out(r, r.ok && (r as { retry?: boolean }).retry ? 200 : 201);
}

/** POST …/items/:itemId/agent-wait: only the Chief of Staff's own session says that the agents must finish something first. */
export async function agentWaitRoute(loop: AgentItemReportLoop | null | undefined, session: Session, key: string, itemId: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const root = loop.rootKey();
  if (!session || !root || !bindingNamesConversation(session.placeKey, root)) return { status: 403, body: { error: 'chief-session-required' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const r = await loop.setAgentWait({ conversationKey: key, itemId, until: b.until, reason: b.reason, session: sessionName(session, 'chief-of-staff-session') });
  return out(r, r.ok && (r as { retry?: boolean }).retry ? 200 : 201);
}

/**
 * POST …/projects/:key/unpark: the project's own session, or the Chief of Staff's, ends a park this program made, with a
 * reason. Anyone else gets one and the same refusal, whether or not such a project exists.
 */
export async function agentUnparkRoute(loop: Pick<ChiefOfStaffLoop, 'rootKey' | 'agentUnpark'> | null | undefined, session: Session, key: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const root = loop.rootKey();
  const by = session && bindingNamesConversation(session.placeKey, key) ? PROJECT_SESSION_WRITER
    : session && root && bindingNamesConversation(session.placeKey, root) ? CHIEF_SESSION_WRITER : null;
  if (!by) return { status: 403, body: { error: 'project-or-chief-session-required' } };
  return out(await loop.agentUnpark({ conversationKey: key, by, reason: (body as { reason?: unknown } | null | undefined)?.reason }));
}

/** POST …/items/:itemId/move-notice (§2.1): the Chief's session records the message id of the notice it sent. */
export async function moveNoticeRoute(loop: AgentItemReportLoop | null | undefined, session: Session, key: string, itemId: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const root = loop.rootKey();
  if (!session || !root || !bindingNamesConversation(session.placeKey, root)) return { status: 403, body: { error: 'chief-session-required' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  return out(await loop.recordMoveNotice({ conversationKey: key, itemId, assignmentId: b.assignmentId, messageRef: b.messageRef }));
}

/**
 * GET/POST …/items/:itemId/restore?t=TOKEN (§2.3): the owner's one-tap restore from the notice. GET is the check-only form
 * (200 only for this item's stable token); POST writes the restore. The token is the authority, as on the console's
 * other owner links; a wrong token is 403 and writes nothing.
 */
export function restoreCheckRoute(loop: AgentItemReportLoop | null | undefined, key: string, itemId: string, token: string) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  return loop.restoreCheckFor(key, itemId, token) ? { status: 200, body: { ok: true } } : { status: 403, body: { error: 'bad-restore-token' } };
}
export async function restoreRoute(loop: AgentItemReportLoop | null | undefined, key: string, itemId: string, token: string) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  if (!token) return { status: 403, body: { error: 'bad-restore-token' } };
  return out(await loop.restoreItem({ conversationKey: key, itemId, token }), 200);
}

/** POST …/items/:itemId/classify (§2.1): the protective classification, from a distinct place-bound conversation. */
export async function classifyRoute(loop: AgentItemReportLoop | null | undefined, session: Session, key: string, itemId: string, body: unknown) {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  const rc = placeConversation(session?.placeKey);
  if (!session || !rc) return { status: 403, body: { error: 'place-bound-session-required' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  return out(await loop.classifyItem({ conversationKey: key, itemId, checkRef: b.checkRef, classification: b.classification, reason: b.reason, reviewerConversation: rc, session: sessionName(session, 'review-session') }));
}

/** The path of the notice's restore link. The token is the only query value, last, so the loop can read it back. */
export function restorePath(key: string, itemId: string, token: string): string {
  return `/chief-of-staff/projects/${encodeURIComponent(key)}/items/${encodeURIComponent(itemId)}/restore?t=${token}`;
}
/** The one path shape a phone may open or post without a bearer token; the stable token in it is checked by the route. */
export const RESTORE_PATH = /^\/chief-of-staff\/projects\/[^/]+\/items\/[^/]+\/restore$/;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/**
 * The page behind the notice's link. Opening it writes nothing on the server side: a link preview only fetches the page.
 * In a browser, a link that is still current restores by itself (one tap from the notice); any other shows its state and
 * a button. `nonce` is the script's CSP nonce.
 */
export function restorePage(loop: AgentItemReportLoop | null | undefined, key: string, itemId: string, token: string, nonce: string): { status: number; html: string } {
  const page = (title: string, body: string, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>`
    + `<style nonce="${nonce}">:root{color-scheme:light dark}body{font:17px/1.45 system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:2.5rem 1.25rem}h1{font-size:1.4rem;margin:0 0 .75rem}button{font:inherit;font-weight:600;width:100%;min-height:3rem;border:0;border-radius:.75rem;background:#0b57d0;color:#fff;margin-top:1rem}.p{opacity:.75}</style></head><body><main>${body}</main>${script}</body></html>`;
  if (!loop) return { status: 503, html: page('Not available', '<h1>This is not available right now</h1><p>Nothing was changed.</p>') };
  const v = loop.restoreView(key, itemId, token);
  if (!v) return { status: 403, html: page('Link not valid', '<h1>This link is not valid</h1><p>Nothing was changed. You can take the item back from its project on the Projects page.</p>') };
  const what = `<p><strong>${esc(v.itemText)}</strong></p><p class="p">${esc(v.projectTitle)}</p>`;
  if (v.state === 'restored') return { status: 200, html: page('Back with you', `<h1>This is your decision again</h1>${what}`) };
  const note = v.state === 'superseded' ? '<p>This link is from an earlier notice. Agents are measuring this item now.</p>' : '';
  const body = `<h1 id="h">Take this decision back?</h1>${what}${note}<p id="m" role="status"></p><button id="b" type="button">This is my decision</button>`;
  const script = `<script nonce="${nonce}">(function(){var h=document.getElementById('h'),m=document.getElementById('m'),b=document.getElementById('b');`
    + `function go(){b.disabled=true;m.textContent='Saving\u2026';fetch(location.href,{method:'POST',headers:{'X-Instar-Request':'1'}}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.ok)throw 0;h.textContent='This is your decision again';m.textContent=j.checked?'It is back on your list.':'Saved. It will be back on your list within a few minutes.';b.remove();});}).catch(function(){b.disabled=false;b.textContent='Try again';m.textContent='That did not save. Nothing was changed.';});}`
    + `b.addEventListener('click',go);${v.state === 'current' ? 'go();' : ''}})();</script>`;
  return { status: 200, html: page('Take this decision back', body, script) };
}

/**
 * §2.5: sends a remeasure request to the project's own running session and follows that message. Its thread id is made
 * from the request key and the router keeps threads on disk, so a restart finds the same message again. While the router
 * still holds it (a busy session) the router retries by itself, so no copy is sent.
 */
export function remeasureSender(d: {
  sessionFor: (conversationKey: string) => string | null;
  send: (session: string, subject: string, body: string, threadId: string) => Promise<{ phase: string }>;
  /** The delivery phase of the newest message in a thread, or null when there is none. */
  phaseOf: (threadId: string) => Promise<string | null>;
}): RemeasureSender {
  const thread = (requestKey: string) => `cos-remeasure-${requestKey}`;
  const reached = (phase: string | null) => phase === 'delivered' || phase === 'read';
  return {
    state: async (conversationKey, requestKey) => {
      const phase = await d.phaseOf(thread(requestKey));
      if (reached(phase)) return 'reached';
      if (phase === 'sent' || phase === 'queued' || phase === 'undelivered') return 'held';
      return d.sessionFor(conversationKey) ? 'open' : 'no-session';
    },
    send: async (conversationKey, requestKey, subject, body) => {
      const session = d.sessionFor(conversationKey);
      return session !== null && reached((await d.send(session, subject, body, thread(requestKey))).phase);
    },
  };
}
