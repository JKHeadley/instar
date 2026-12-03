/**
 * POST /chief-of-staff/projects/:key/question (needs-you-owner-source-adapters §6) — the route's decision, apart from
 * Express so it is tested directly. Who the caller is comes from how the request authenticated (a memory-scoped session
 * token resolves to `memorySession` on the holder), never from the body: only a session whose binding names this
 * project's conversation may ask. A token this machine does not know never resolves to a session, so a binding the
 * holder does not have is refused here.
 */
import type { ProjectQuestionInput, ProjectQuestionResult } from '../core/ChiefOfStaffWaitCards.js';
import { bindingNamesConversation } from './workBoardRoutes.js';

export interface ProjectQuestionLoop {
  projectQuestion(input: ProjectQuestionInput): Promise<ProjectQuestionResult> | ProjectQuestionResult;
  projectQuestionState(conversationKey: string): { ok: true; state: Record<string, unknown> | object } | { ok: false; status: number; error: string };
}

const refuseUnbound = { status: 403, body: { error: 'project-session-required', message: 'Only the session working in this project\'s own conversation can ask its question.' } };

/** GET: the open wait's public episode id and kind, and the question open now (what the POST must name). */
export function projectQuestionReadRoute(loop: ProjectQuestionLoop | null | undefined, session: { placeKey: string | null } | null | undefined, key: string): { status: number; body: Record<string, unknown> } {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  if (!session || !bindingNamesConversation(session.placeKey, key)) return refuseUnbound;
  const r = loop.projectQuestionState(key);
  return r.ok ? { status: 200, body: { ...(r.state as Record<string, unknown>) } } : { status: r.status, body: { error: r.error } };
}

export async function projectQuestionRoute(
  loop: ProjectQuestionLoop | null | undefined,
  session: { placeKey: string | null } | null | undefined,
  key: string,
  body: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!loop) return { status: 503, body: { error: 'chief-of-staff not enabled on this agent' } };
  if (!session || !bindingNamesConversation(session.placeKey, key)) return refuseUnbound;
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  // A body's `writer` (or any other field) is never read: the writer is stamped from the binding checked above.
  const r = await loop.projectQuestion({
    conversationKey: key, text: b.text, options: b.options, idempotencyKey: b.idempotencyKey,
    expectedWaitEpisode: b.expectedWaitEpisode, expectedQuestionId: b.expectedQuestionId,
  });
  if (!r.ok) return { status: r.status, body: { error: r.error, ...(r.detail ?? {}) } };
  return { status: r.replay ? 200 : 201, body: { ok: true, questionId: r.questionId, replay: r.replay } };
}
