/** The whole messages that stop a session without asking a model. No imports: a file that only needs this check brings nothing else with it. */

/**
 * The ways one stop phrase is typed: with the straight or the curly apostrophe of a phone keyboard,
 * and bare or with a full stop or exclamation marks at the end. Each form is its own list entry, so
 * the match stays an exact match of the whole message ("stop the build." is not a stop).
 */
const typedForms = (phrase: string): string[] => [phrase, phrase.replaceAll("'", '\u2019')]
  .flatMap((p) => ['', '.', '!', '!!', '!!!'].map((marks) => p + marks));

/**
 * Exact-match patterns that bypass LLM classification.
 * These are unambiguous emergency signals.
 */
export const FAST_STOP_EXACT: ReadonlySet<string> = new Set([
  'stop',
  'abort',
  'cancel',
  'kill',
  'kill it',
  'stop now',
  'stop immediately',
  'cancel everything',
  'abort everything',
  'stop right now',
  'cease',
  'halt',
  'quit',
  'terminate',
  // ── Enumerated 2026-08-07 under *Structure Decides Alone Only on an Exact
  // Match* (operator ruling A). These were previously reached by PREFIX regexes
  // (`/^stop\b/i`, `/^please stop/i`, `/^no!?\s*stop/i`, `/^don'?t do (that|this|anything)/i`).
  // A prefix is a substring, and the rule forbids structure deciding alone on a
  // substring — so each unambiguous WHOLE-message phrasing is enumerated here
  // and the prefix layer is gone. What the prefixes also caught and this
  // deliberately does NOT — "stop the build please", "stop deploying for now" —
  // are scoped requests that structure must not read as "halt everything".
  'stop everything',
  'stop it now',
  'stop this now',
  'stop that now',
  "no stop don't",
  'no stop dont',
  'stop it',
  'stop this',
  'stop that',
  'please stop',
  'no stop',
  'no! stop',
  'no, stop',
  "don't do that",
  'dont do that',
  "don't do this",
  'dont do this',
  "don't do anything",
  'dont do anything',
].flatMap(typedForms));

/**
 * Slash command patterns — always fast-path.
 */
export const SLASH_STOP: ReadonlySet<string> = new Set([
  '/stop',
  '/kill',
  '/abort',
  '/cancel',
  '/terminate',
]);

export function isExactStopMessage(message: string): boolean {
  const t = (message ?? '').toLowerCase().trim();
  if (!t) return false;
  return SLASH_STOP.has(t) || FAST_STOP_EXACT.has(t);
}
