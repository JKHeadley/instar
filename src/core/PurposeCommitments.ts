/**
 * Project Momentum S11: a project's own open commitments as on-purpose deliverables (docs/specs/project-momentum-s11-
 * purpose-review.md, "Amendment after PR review", A2).
 *
 * Model-free. A commitment belongs to the project only when it is bound to the project's own conversation: its
 * `sourceConversationKey` equals the project's key, or, when it records none, its `topicId` is the project's topic. Only
 * open commitments count (pending, verified or violated, not past their expiry); a delivered, withdrawn or expired one
 * drops out at the next read. The list is attached fresh on every read, never carried over from a cached purpose record,
 * so a commitment closed since the last slot never keeps crediting work.
 */
import type { PurposeFacts } from './PurposeReviewService.js';
import { COMMITMENT_DELIVERABLE_PREFIX } from './PurposeVerdict.js';

export interface CommitmentView {
  id: string;
  status: string;
  agentResponse?: string;
  userRequest?: string;
  topicId?: number;
  sourceConversationKey?: string;
  expiresAt?: string;
}

const OPEN = new Set(['pending', 'verified', 'violated']);

/** The open commitments bound to this project's own conversation, as `{ id, what }` (the text scrubbed for the store). */
export function projectCommitments(all: ReadonlyArray<CommitmentView>, conversationKey: string, now: number, scrub: (t: string) => string = (t) => t): Array<{ id: string; what: string }> {
  const topic = /^telegram:(\d{1,20})$/.exec(conversationKey);
  return all
    .filter((c) => OPEN.has(c.status) && !(c.expiresAt && Date.parse(c.expiresAt) < now))
    .filter((c) => (c.sourceConversationKey ? c.sourceConversationKey === conversationKey : !!topic && c.topicId === Number(topic[1])))
    .map((c) => ({ id: c.id, what: scrub(String(c.agentResponse || c.userRequest || '')).slice(0, 400) }));
}

/**
 * Attach the current list to a project's facts, replacing whatever a cached record carried: an empty list clears it.
 * Ids take the `cmt:` prefix the verdict reads.
 */
export function withOpenCommitments(facts: PurposeFacts, current: ReadonlyArray<{ id: string; what: string }>): PurposeFacts {
  const { commitments: _stale, ...rest } = facts;
  void _stale;
  return { ...rest, commitments: current.slice(0, 50).map((c) => ({ id: `${COMMITMENT_DELIVERABLE_PREFIX}${c.id}`.slice(0, 200), what: c.what.slice(0, 400) })) };
}

/** The facts as cached by the record builder: without commitments, which are always read fresh. */
export function withoutCommitments(facts: PurposeFacts): PurposeFacts {
  const { commitments: _drop, ...rest } = facts;
  void _drop;
  return rest;
}
