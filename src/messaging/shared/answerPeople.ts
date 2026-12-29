/**
 * What an agent sends to a person, in one sentence for every place that tells a session about it: the start of a
 * session, the return after a compaction, a new message, and the instructions an agent keeps. The old sentences
 * asked for "every response", so work steps and answers to other sessions reached the person too.
 */
export const ANSWER_PEOPLE = 'After every message from a PERSON, send your answer; if the result comes later, send it too. Work steps and letters from other sessions are not sent. On your own: at most three real updates a day, unless the person asked for more.';

export const ANSWER_PEOPLE_COMMAND = `${ANSWER_PEOPLE} To send it, you MUST run this exact bash command; without it, the person only sees sentinel messages and thinks you ignored them:`;
export const ANSWER_PEOPLE_LIKE_THIS = `${ANSWER_PEOPLE} Send it like this:`;

/** The short form for one line into a session: the file that line names carries the whole sentence, and a longer line would go to a file itself. */
export const ANSWER_THERE = 'You MUST send the person your answer there; work steps are not sent.';
/** For a turn that a work card starts: an answer or a tap on it, or a card that went quiet. No message of a person stands there. */
export const FROM_WORK_CARD = 'This turn comes from a work card: send here what came of it, or what blocks it.';

/** The sentences instar wrote into CLAUDE.md, AGENTS.md and GEMINI.md before, each with its new words. */
const WRITTEN_BEFORE: ReadonlyArray<readonly [string, string]> = [
  ['After responding, you MUST run this exact bash command to send the user your reply — without it, the user only sees sentinel messages and thinks you ignored them:', ANSWER_PEOPLE_COMMAND],
  ['**Response relay:** After completing your work, relay your response back:', `**Your answer:** ${ANSWER_PEOPLE_LIKE_THIS}`],
  ['After responding, relay the response back:', ANSWER_PEOPLE_LIKE_THIS],
  ['this convention applies to EVERY turn in a Telegram-spawned session, not just the first one.', 'this convention applies to EVERY message from a person in a Telegram-spawned session, not just the first one.'],
];

/** Gives instructions an agent already has the new words. Only our own sentences, word for word; all other text stays. */
export function withAnswerPeople(text: string): string {
  return WRITTEN_BEFORE.reduce((t, [before, now]) => t.split(before).join(now), text);
}
