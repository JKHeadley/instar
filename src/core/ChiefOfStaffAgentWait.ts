/**
 * "Waiting on us until DATE, because REASON" (Chief of Staff 0a62a73e, 2026-12-25).
 *
 * A project whose automatic checks all pass asks the owner to judge its last item. When the agents must finish something
 * first, the owner cannot answer yet. The Chief of Staff's own session then records one dated entry on that item: Needs
 * You leaves the project out until the date, and the project's row says so. The entry answers nothing for the owner,
 * moves no item and closes nothing; when the date passes, the question comes back by itself.
 *
 * Signal vs. Authority: a session decides that an entry is right; no rule here ever makes one. The code holds only the
 * bounds, and every doubt (another item, a changed item, an owner's act since) fails toward asking the owner.
 */
import { CHIEF_SESSION_WRITER } from './ChiefOfStaffMeasuredItems.js';

export const AGENT_WAIT_EVENT = 'agent-wait';
/** One entry lasts at most this long (the Chief's limit, equal to the owner's own "Not yet"). */
export const AGENT_WAIT_MAX_DAYS = 14;
export const AGENT_WAIT_MAX_MS = AGENT_WAIT_MAX_DAYS * 86_400_000;
/** The reason is one line on the project's row. */
export const AGENT_WAIT_REASON_MAX = 200;

export interface AgentWait { itemId: string; until: string; reason: string; at: string }

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** The entry's own fields, or null when one is not valid. `until: null` ends the entry before it. */
export function validateAgentWait(raw: Record<string, unknown>): Record<string, unknown> | null {
  if (raw.by !== CHIEF_SESSION_WRITER || !text(raw.itemId, 64) || typeof raw.checkRef !== 'string' || !/^[0-9a-f]{64}$/.test(raw.checkRef)) return null;
  if (!text(raw.reason, AGENT_WAIT_REASON_MAX) || !text(raw.session, 300) || !text(raw.requestId, 300)) return null;
  if (raw.until !== null) {
    if (typeof raw.until !== 'string' || !ISO.test(raw.until)) return null;
    const ms = Date.parse(raw.until) - Date.parse(String(raw.at));
    if (!(ms > 0 && ms <= AGENT_WAIT_MAX_MS)) return null;
  }
  return { by: raw.by, itemId: raw.itemId, checkRef: raw.checkRef, until: raw.until, reason: raw.reason, session: raw.session, requestId: raw.requestId };
}

/** The entry that counts now, or null. */
export function activeAgentWait(binding: { agentWait?: AgentWait | null }, now: number): AgentWait | null {
  const w = binding.agentWait;
  return w && Date.parse(w.until) > now ? w : null;
}

/** True when an entry began or ran out after the last check, so the next tick reads it instead of the next cadence. */
export function agentWaitTurnedSince(binding: { agentWait?: AgentWait | null }, lastCheckMs: number, now: number): boolean {
  const w = binding.agentWait;
  return !!w && [Date.parse(w.at), Date.parse(w.until)].some((t) => t > lastCheckMs && t <= now);
}

/** True when the entry covers everything still open: any other item the owner can judge today keeps the question. */
export function agentWaitCovers(w: AgentWait, open: ReadonlyArray<{ id: string }>, ownerChecks: Record<string, unknown> | undefined): boolean {
  return open.some((i) => i.id === w.itemId) && open.every((i) => i.id === w.itemId || !!ownerChecks?.[i.id]);
}

/** Two reasons are the same when only case, spacing or closing punctuation differ. */
export const reasonKey = (r: string): string => r.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.!\s]+$/, '');
