import { scrubForStore } from './durableSecretScrub.js';

// One bounded counter per distinct scrubbed failure. Report the first and powers
// of ten. DegradationReporter would write a second, multiline entry for each.
const seen = new Map<string, number>();
const MAX_KINDS = 200;

function noteTimerFailure(name: string, error: unknown): void {
  let message = 'unreadable error';
  try {
    const raw = error instanceof Error ? error.message : String(error);
    message = scrubForStore(raw, { maxBytes: 4096 }).text.replace(/[\r\n\u2028\u2029]+/g, ' ').slice(0, 300);
  } catch { /* @silent-fallback-ok: a throwing error conversion is reported without the original text */ }
  const key = name + '\n' + message.replace(/\d+/g, '#');
  const count = (seen.get(key) ?? 0) + 1;
  if (count === 1 && seen.size >= MAX_KINDS) seen.delete(seen.keys().next().value!);
  seen.set(key, count);
  if (count !== 1 && !/^10+$/.test(String(count))) return;
  try {
    console.error(count === 1 ? `[timer] ${name} failed: ${message}` :
      `[timer] ${name} has failed ${count} times the same way: ${message}`);
  } catch { /* @silent-fallback-ok: a broken log stream must not reject the timer's rejection handler */ }
}

/** A timer has no caller to handle a throw or rejection. Keep cleanup in the
 * task's finally, or supply a single recovery action for a missed schedule. */
export function runTimer(name: string, work: () => unknown, afterFailure?: () => unknown): void {
  const failed = (error: unknown): void => {
    noteTimerFailure(name, error);
    if (afterFailure) runTimer(name + ' (after a failure)', afterFailure);
  };
  try { void Promise.resolve(work()).catch(failed); }
  catch (error) { failed(error); }
}
