/**
 * The health alerts whose words are fixed.
 *
 * A health alert is normally read by the tone gate before a person sees it. These few texts were
 * read once, by people, and cannot change, so asking a model about them again can only lose them:
 * an alert that a server is down was refused because it asked no question, and nobody heard of it.
 *
 * A message is on this list only when EVERY word a person would see equals an entry. Where an entry
 * has a gap (the agent's name, a time, a number), only that gap is checked, by its form. Anything
 * else goes through the ordinary check. The credential wall and an organization's own rules are
 * never skipped; they run on the whole text (see POST /attention in routes.ts).
 *
 * The fleet watchdog is a shell script and cannot import this file. It holds the same words, and
 * tests/e2e/fleet-watchdog-outage-notice.test.ts runs it and checks each text against this list.
 */

/** `source` of every item the fleet watchdog raises. */
export const FLEET_WATCHDOG_SOURCE = 'fleet-watchdog';

/** What the DegradationReporter says when its own alert may not go out. "On my end" is right there: it speaks about its own agent. */
export const HELD_ALERT_NOT_REPAIRED = 'Something on my end stopped working, and it has not been repaired.';
export const HELD_ALERT_REPAIR_FAILED = 'Something on my end stopped working. I tried to repair it, and that did not work.';

export interface HealthAlertFields {
  id: string;
  title: string;
  summary: string;
  description?: unknown;
  sourceContext?: unknown;
}

const NAME = '[A-Za-z0-9._-]{1,64}';
const MONTH_DAYS: Readonly<Record<string, number>> = {
  January: 31, February: 29, March: 31, April: 30, May: 31, June: 30,
  July: 31, August: 31, September: 30, October: 31, November: 30, December: 31,
};
/** "14:10 PST", or "14:10 PST on 26 December" when it was not today. */
const TIME = `(?:[01]\\d|2[0-3]):[0-5]\\d (?:[A-Z]{2,5}|[+-]\\d{2}(?:\\d{2})?)(?: on [1-9]\\d? (?:${Object.keys(MONTH_DAYS).join('|')}))?`;

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (pattern: string): RegExp => new RegExp(`^(?:${pattern})$`);

/** The days named in a text exist ("31 February" does not). */
function realDates(text: string): boolean {
  for (const [, day, month] of text.matchAll(/ on (\d{1,2}) ([A-Z][a-z]+)/g)) {
    if (Number(day) > (MONTH_DAYS[month] ?? 0)) return false;
  }
  return true;
}

/** Texts without a gap. */
const FIXED: ReadonlyArray<{ title: string; summary: string; description: string; ids?: RegExp }> = [
  {
    title: "An agent's server is down",
    summary: 'The server of one of the agents on this computer stopped working, and I have not been able to repair it.',
    description: '',
    ids: /^fleet-watchdog-heal-fail-.+-safe$/,
  },
  {
    title: "The agent's server is back",
    summary: "The agent's server that had stopped is running again.",
    description: '',
    ids: /^fleet-watchdog-recovered-.+-safe$/,
  },
  // The words of watchdog scripts installed before this list existed. They name no source.
  {
    title: 'Something stopped working',
    summary: "Something on my end stopped working and I haven't been able to fix it on my own.",
    description: 'Want me to dig in?',
  },
];

/** Whether this is, word for word, one of the fixed health alerts. */
export function isFixedHealthAlert(item: HealthAlertFields): boolean {
  if (item.description !== undefined && item.description !== null && typeof item.description !== 'string') return false;
  const description = item.description ?? '';
  const fromWatchdog = item.sourceContext === FLEET_WATCHDOG_SOURCE;
  for (const entry of FIXED) {
    if (item.title !== entry.title || item.summary !== entry.summary || description !== entry.description) continue;
    if (entry.ids ? fromWatchdog && entry.ids.test(item.id) : fromWatchdog || !item.sourceContext) return true;
  }
  if (!fromWatchdog) return false;
  // The name comes from the id, so the same one must stand in every place.
  const id = new RegExp(`^fleet-watchdog-(heal-fail|recovered)-ai\\.instar\\.(${NAME})-\\d{1,12}$`).exec(item.id);
  if (!id) return false;
  const name = literal(id[2]);
  if (!realDates(item.summary)) return false;
  if (id[1] === 'heal-fail') {
    return whole(`${name}'s server is down`).test(item.title)
      && whole(`${name}'s server is down\\.(?: ${NAME} is using its port\\.)? (?:I first detected the outage at ${TIME}\\.|I do not know since when\\.) It does not answer messages until it is back\\.`).test(item.summary)
      && /^I looked [1-9]\d{0,2} times for something I could repair and did not get it running\. I keep trying and will tell you when it is back\.$/.test(description);
  }
  return whole(`${name}'s server is back`).test(item.title)
    && whole(`${name}'s server is running again\\. I confirmed the recovery at ${TIME}\\.(?: I first detected the outage at ${TIME}\\.)?`).test(item.summary)
    && description === '';
}
