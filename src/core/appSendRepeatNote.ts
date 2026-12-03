/**
 * appSendRepeatNote.ts — the one server-written line that tells a session a message may be a
 * repeat (docs/specs/app-send-replicated-repeat.md §2, §3.1).
 *
 * A phone resend reaching a second machine after a takeover is handed off again; the stored
 * records cannot prove the agent acted on the first hand-off, so nothing is skipped. Instead,
 * when the message's delivery events include an earlier hand-off (`delivered`) or an
 * unconfirmed one (`unknown`), the session is told so, with what to do either way.
 *
 * Signal only: the line never suppresses, reroutes or changes what the phone shows.
 */
import { cleanConversationTitle } from './appConversationText.js';

export interface RepeatDeliveryEvent { state: string; at: string; machineId: string }

const DONE_OR_DO = 'If it was already done, say so and do not repeat it. If it was not, do it now.';
const MAX_MACHINE_NAME = 40;

/** The machine name as shown: cleaned, capped, or "another machine" when unknown. */
function shownMachine(name: string | null | undefined): string {
  const cleaned = name ? cleanConversationTitle(name) : null;
  if (!cleaned) return 'another machine';
  return cleaned.length > MAX_MACHINE_NAME ? cleaned.slice(0, MAX_MACHINE_NAME) : cleaned;
}

/** An event time as an ISO string; anything unparseable reads as "an earlier time". */
function shownTime(at: string): string {
  const t = Date.parse(at);
  return Number.isFinite(t) ? new Date(t).toISOString() : 'an earlier time';
}

/**
 * The repeat line for a message about to be handed off, or null when no earlier hand-off is on
 * record (no events, or only `refused` / `pending` ones). The earliest `delivered` event wins over
 * any `unknown` one. `machineName` returns null for a writer outside the current pool, which then
 * reads as "another machine"; a throwing lookup reads the same and never blocks the hand-off.
 */
export function buildRepeatNote(events: ReadonlyArray<RepeatDeliveryEvent>, machineName: (machineId: string) => string | null): string | null {
  const delivered = events.find((e) => e.state === 'delivered');
  const unknown = events.find((e) => e.state === 'unknown');
  const ev = delivered ?? unknown;
  if (!ev) return null;
  let name: string | null = null;
  try { name = machineName(ev.machineId); } catch { name = null; } // @silent-fallback-ok — the line then names "another machine"; the hand-off is unaffected
  const who = shownMachine(name), when = shownTime(ev.at);
  return delivered
    ? `This may be a repeat: this message was already handed to the agent at ${when} (recorded by ${who}). Check what was done before acting on it again. ${DONE_OR_DO}`
    : `This message may already have been handed to the agent at ${when} (recorded by ${who}, which could not confirm it). Check before acting on it again. ${DONE_OR_DO}`;
}
