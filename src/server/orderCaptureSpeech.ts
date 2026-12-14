/**
 * Which dated session-to-session messages are NOT orders (ledger row B14, 13 Dec 2026).
 *
 * POST /messages/send records a handoff or request whose body holds a future "by <time>" as an
 * unconfirmed order on the receiver. Every reply hint tells sessions to answer with type
 * `handoff`, so reports carrying a time were filed as orders the receiver never owed: a builder's
 * own hand-over promise ("I'll have it to Turns by 17:45") and a quoted deadline someone else set
 * ("the Chief ruled ... by 17:15"). False orders made the late-and-unanswered count wrong and
 * buried owed work. An order is the SENDER asking the RECEIVER; these three shapes are not:
 *
 * - `report`: the sender marked the message `"report": true` (it asks nothing).
 * - `senders-own-promise`: the dated sentence is the sender's own future commitment
 *   ("I'll / I will / we'll ... by") and does not ask the receiver ("I'll need ...").
 * - `quoted-deadline`: the dated sentence attributes the time to someone else (ruled, said, set
 *   by, asked, decided, according to).
 *
 * A sentence that addresses the receiver ("you", "your") or says "please" is never excused. The
 * caller judges EVERY dated sentence and records the first one that is an ask, so a status line
 * ahead of a real ask ("I'll have part 2 by 17:00. Please screen part 1 by 18:00.") keeps the ask.
 *
 * Narrow on purpose: anything else with a "by <time>" stays an order, as before. A missed
 * exclusion costs one dismiss; a wrong exclusion only loses the reminder, never the message.
 */

export type NotAnOrderReason = 'report' | 'senders-own-promise' | 'quoted-deadline';

const SECOND_PERSON = /\b(you|your|yours|you['’](?:ll|re|ve|d))\b/i;
const OWN_PROMISE = /\b(?:I|we)(?:['’]ll|\s+will|\s+shall|\s+am\s+going\s+to|\s+are\s+going\s+to)\b|\bI['’]m\s+going\s+to\b/i;
const PROMISE_ASKS_RECEIVER = /\b(?:I|we)(?:['’]ll|\s+will)\s+(?:need|want|expect|require|ask)\b/i;
const ATTRIBUTION = /\b(ruled|said|says|set\s+by|asked|decided|according\s+to)\b/i;
const PLEASE = /\bplease\b/i;

export function notAnOrder(input: { report?: boolean; sentence: string }): NotAnOrderReason | null {
  if (input.report === true) return 'report';
  const s = typeof input.sentence === 'string' ? input.sentence : '';
  // A sentence that addresses the receiver ("you", "your") or asks ("please") is never excused.
  if (SECOND_PERSON.test(s) || PLEASE.test(s)) return null;
  if (OWN_PROMISE.test(s) && !PROMISE_ASKS_RECEIVER.test(s)) return 'senders-own-promise';
  if (ATTRIBUTION.test(s)) return 'quoted-deadline';
  return null;
}
