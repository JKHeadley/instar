/**
 * What a person reads when their message still waits because the computer of that conversation is
 * away and no other one has taken it over yet: one sentence after 90 minutes, one reminder the next
 * morning, then nothing more until they write again on a later day. Never at night, unless they wrote within the last two hours. Pure: no clock, no I/O.
 */
export const STILL_WAITING_AFTER_MS = 90 * 60_000;
const JUST_WROTE_MS = 2 * 60 * 60_000;
const MORNING = 8;
const EVENING = 21;
/** The answer on the button: it reaches the session behind the message it is about. */
export const NO_LONGER_NEEDED = 'No longer needed';

export interface WaitingMessage {
  writtenAt: number;
  text: string;
  /** How often the person was told about it, and when last. CANCELLED: they no longer need it. */
  told: number;
  toldAt: number | null;
}

/** In place of the count: the person tapped "No longer needed" after they were told about this message. */
export const CANCELLED = -1;

/**
 * Said to the session, not to the person, before a message that waited for an absent machine. Another
 * machine may have led meanwhile, or the absent one was only cut off and took the message before that.
 */
export const WAITED_LINE = '[This message waited while the computer of this chat was away. Another computer may have answered it in this chat already. If it is dealt with, do nothing and send nothing. If not, look first whether the request still makes sense, then answer it.]';
/** A slash command stays as it is: the receiving machine knows it by its first character. */
export const withWaitedLine = (payload: string, cancelled = false): string =>
  payload.startsWith('/') ? payload : `${cancelled ? CANCELLED_LINE : WAITED_LINE}\n${payload}`;
/** Before a message the person has cancelled, and before the tap that did it. */
export const CANCELLED_LINE = "[The person has since said that this is no longer needed. Don't carry it out and don't answer it.]";
/** The person's own words again, for everything that quotes them. Null: they cancelled it, nobody waits for an answer. */
export const withoutWaitedLine = (text: string): string | null =>
  text.includes(`${CANCELLED_LINE}\n`) ? null : text.replace(`${WAITED_LINE}\n`, '');

/**
 * Which of one conversation's waiting messages a "No longer needed" settles: each one the person had been
 * told about when they tapped, and the tap itself. A message they were not told about stays as it is, and
 * so do the same words without such a sentence before them. `plainOnly`: a tap with own words behind it
 * ends the reminders, but cancels nothing: the session decides by what those words mean.
 */
export function settledByTap(waiting: readonly WaitingMessage[], plainOnly = false): boolean[] {
  const taps = waiting.filter((m) => m.text.trim() === NO_LONGER_NEEDED || (!plainOnly && isTapWithWords(m.text)));
  const settles = (tap: WaitingMessage, m: WaitingMessage): boolean => m !== tap && m.toldAt !== null && m.writtenAt <= tap.writtenAt && m.toldAt <= tap.writtenAt;
  return waiting.map((m) => m.told === CANCELLED
    || (taps.includes(m) ? waiting.some((other) => settles(m, other)) : taps.some((tap) => settles(tap, m))));
}

/** The sentence due now for one conversation's waiting messages (oldest first), or null. */
export function stillWaitingNotice(waiting: readonly WaitingMessage[], now: number, timeZone?: string): string | null {
  const first = waiting[0];
  if (!first || now - first.writtenAt < STILL_WAITING_AFTER_MS) return null;
  const hour = local(now, timeZone, { hour: 'numeric', hourCycle: 'h23' });
  const night = Number(hour) >= EVENING || Number(hour) < MORNING;
  const last = waiting[waiting.length - 1].writtenAt;
  if (night && now - last > JUST_WROTE_MS) return null;
  const told = Math.max(...waiting.map((m) => m.told));
  const toldAt = Math.max(...waiting.map((m) => m.toldAt ?? 0));
  // They wrote again on a later day: that message does not wait in silence.
  const wroteAgain = told > 0 && last > toldAt && day(last, timeZone) !== day(toldAt, timeZone) && now - last >= STILL_WAITING_AFTER_MS;
  if (!wroteAgain && (told >= 2 || (told === 1 && (night || day(toldAt, timeZone) === day(now, timeZone))))) return null;

  const time = local(first.writtenAt, timeZone, { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ');
  const from = day(first.writtenAt, timeZone) === day(now, timeZone) ? time : `${day(first.writtenAt, timeZone)}, ${time}`;
  const words = opening(first.text);
  const which = waiting.length === 1
    ? `your message from ${from} yet${words ? `: “${words}”` : ''}`
    : `${waiting.length} of your messages yet. The first is from ${from}${words ? `: “${words}”` : ''}`;
  return `I haven't answered ${which}. I can't reach the computer this chat runs on. You'll get your ${waiting.length === 1 ? 'answer' : 'answers'} as soon as a computer can take it over or that one is back.`;
}

/** The tap as it arrives when the person wrote something after the question (tapWithWords). */
function isTapWithWords(text: string): boolean {
  return text.startsWith('(Button tapped at ') && text.includes(`: "${NO_LONGER_NEEDED}". `);
}

function local(at: number, timeZone: string | undefined, form: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { ...form, timeZone }).format(new Date(at));
}
function day(at: number, timeZone?: string): string {
  return local(at, timeZone, { month: 'long', day: 'numeric' });
}
/** The first words of the message, without the lines Instar put before them (files, a quoted message). */
function opening(text: string): string {
  const words = text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (words.length <= 60) return words;
  return `${words.slice(0, 60).replace(/\s+\S*$/, '')}…`;
}
