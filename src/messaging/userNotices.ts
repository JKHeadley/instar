/**
 * userNotices — the catalog of fixed notices the SERVER writes to the user
 * itself (not a session reply, not an LLM-composed message).
 *
 * Standard: docs/UX-AND-AGENT-AGENCY-STANDARD.md → Rule 8 "Plain and
 * Complete". Every notice here must say, in plain language, what happened,
 * what it means for the person, and what they need to do (if anything) —
 * never so vague it is useless, never so technical it can't be digested.
 *
 * Why a catalog: these notices go out on deterministic delivery paths that
 * deliberately bypass the LLM tone gate (an alarm must still arrive when the
 * model is down — "The Operator Channel Is Sacred"). So their wording is
 * checked at TEST time instead: tests/unit/userNotices.test.ts renders every
 * entry in USER_NOTICE_CATALOG with realistic inputs and runs it through
 * findPlainNoticeProblems(). scripts/lint-plain-user-notices.mjs keeps new
 * raw internal reasons from being pasted into user text at send sites.
 *
 * Internal detail (timeouts, reason codes, ids) belongs in logs, never here.
 */

/** A machine name safe to show the person; never an id. Rule 7: an
 *  unresolved name is stated plainly ("another machine"), not replaced by an id. */
const MACHINE_NAME_RE = /^[A-Za-z0-9 '’-]{1,40}$/;
export function plainMachineName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!MACHINE_NAME_RE.test(n)) return 'another machine';
  // A bare machine id (hex/uuid-ish, no spaces) is not a name.
  if (!/\s/.test(n) && /^[0-9a-f-]{8,}$/i.test(n)) return 'another machine';
  // "the Mac Studio", but "Justin's Laptop" and "The Den" stay as they are.
  if (/^the\s/i.test(n) || /['’]s\b/i.test(n)) return n;
  return `the ${n}`;
}

/**
 * The conversation moved to another machine before the session reached a
 * stopping point (the move waited its full allowance, then closed it).
 * Nothing re-checks the cut-off step automatically, so the notice tells the
 * person how to get it checked rather than promising a check.
 */
export function movedMachinesMidStepNotice(targetMachineName: string | null | undefined): string {
  const where = plainMachineName(targetMachineName);
  return `I moved this conversation to ${where} before I'd finished my last step, so that step may be incomplete. `
    + `The conversation carries on there. If that step matters, ask me to check it.`;
}

/**
 * The same cut-off move, but the machine the conversation moved to confirmed it has
 * picked the step back up (src/core/InterruptedMoveResume.ts). Said once, plainly; the
 * resumed session itself reports the result.
 */
export function movedMachinesResumingNotice(targetMachineName: string | null | undefined): string {
  const where = plainMachineName(targetMachineName);
  return `I moved this conversation to ${where} before I'd finished my last step. `
    + `I'm picking that step back up there now, and I'll tell you when it's done.`;
}

/** A message arrived with no live session, so a new one is starting. Says nothing has stopped: the conversation carries on. */
export const SESSION_RESTARTING_NOTICE =
  `🔄 Starting a new session for this conversation. Your message is saved and I'll answer it once I'm back.`;

/** The session ended at its usage limit and every connected account reads full, so none was started.
 *  Nothing answers this message later by itself, so it says so and asks for it again. `when` = the
 *  next known reset, with its time zone. */
export function allAccountsFullNotice(when: string | null): string {
  return `I can't answer here right now: every subscription account I can use has reached its usage limit. `
    + (when
      ? `The next limit should reset at about ${when}. I won't come back to this message by myself, so please send it again after that.`
      : `I don't know yet when the next limit resets. I won't come back to this message by myself, so please send it again later.`);
}

/** The session ended at its usage limit, and nothing says whether that limit still holds. Sent once:
 *  the next message starts a session anyway, so nobody is locked out by a limit that has passed. */
export const LIMIT_MAY_STILL_HOLD_NOTICE =
  `I got your message, but I haven't started on it. My last session here ended at a usage limit, and I can't tell whether it still holds. Send me any message and I'll try.`;

/** An autonomous run is still open, but its session ended and no restart brought it back. Told once per stop. */
export const RUN_STOPPED_NOTICE =
  `My work here has stopped: the session doing it ended and did not come back, so nothing is being done on it right now. Write anything here and I'll pick it up again.`;

/** The same for a run whose move to another computer was not completed. */
export const RUN_MOVE_UNFINISHED_NOTICE =
  `My work here is on hold: moving it to another computer did not finish, so nothing is being done on it right now. Write anything here and I'll pick it up again.`;

/** A run ended although work it had begun is still open. Said once, in place of the run's usual last line. */
export function openWorkNotice(open: number, timeUp: boolean): string {
  const one = open === 1;
  return `My long task here has ${timeUp ? 'reached its time limit' : 'ended'}, but not everything in it is finished: ` +
    `${one ? 'one piece is' : `${open} pieces are`} still open. Ask me which ${one ? 'one' : 'ones'}, or write "finish ${one ? 'it' : 'them'}" and I'll continue.`;
}

/** No longer sent: the answer itself shows that a restarted session is back. Kept to recognise it in older history. */
export const SESSION_BACK_NOTICE = `I've restarted my session for this conversation and I'm ready.`;

/** The session came up inside the Telegram conversation's privacy boundary. */
export const SESSION_LIMITED_ACCESS_NOTICE = 'This session started with limited access.';

/** Boot sweep found the conversation running without the model settings the person chose. */
export const PROFILE_REAPPLY_NOTICE =
  `The model settings you chose for this conversation didn't take effect when I last restarted. `
  + `I'm applying them now, which means a brief restart once I'm idle.`;

/** Scheduler notices never include an exception or command line: both may hold secrets. */
export function jobFailureNotice(name: string, failures: number, error: string): string {
  const cause = /session killed/i.test(error) ? 'the session stopped before finishing'
    : /drain status unreadable/i.test(error) ? "I couldn't confirm that its previous run had ended"
    : /max sessions|session slots/i.test(error) ? 'all available session slots were in use'
    : /timeout|timed out/i.test(error) ? 'the run took longer than allowed'
    : /spawn|start|launch/i.test(error) ? 'it could not start'
    : /auth|login/i.test(error) ? 'the account needs to be signed in again'
    : 'it could not start or finish';
  return `${name} has failed ${failures} times in a row because ${cause}. `
    + `I will keep trying on its schedule. Please ask me to investigate if this continues.`;
}

export function jobCapacityNotice(names: string[], ageMs: number): string {
  const time = ageMs >= 60 * 60_000
    ? `${Math.floor(ageMs / (60 * 60_000))} hour${Math.floor(ageMs / (60 * 60_000)) === 1 ? '' : 's'}`
    : `${Math.floor(ageMs / 60_000)} minutes`;
  const jobs = names.slice(0, 4).join(', ') + (names.length > 4 ? `, and ${names.length - 4} more jobs` : '');
  return `${jobs} ${names.length === 1 ? 'is' : 'are'} waiting for room to run; the first wait began ${time} ago. `
    + `I'm checking for room every 15 seconds and will start the most urgent job first. `
    + `I cannot safely close active conversations. Please close one you no longer need if you want these jobs to run sooner.`;
}

/**
 * Exact texts of server lifecycle notices that are NOT agent replies.
 * isSystemOrProxyMessage() reads this so a reworded notice is never mistaken
 * for a real answer. Old wordings stay listed: they are still in message history.
 */
export const INBOUND_RECEIVED_NOTICE = 'Received by Instar.';

const TELEGRAM_INBOUND_LABELS = {
  waiting: 'Waiting for the session.',
  delivered: 'Delivered to the session.',
  expired: 'Message expired without delivery confirmation.',
} as const;

export function telegramInboundStatusNotice(
  status: keyof typeof TELEGRAM_INBOUND_LABELS,
  messageId: number,
): string {
  return `${TELEGRAM_INBOUND_LABELS[status]} Telegram message #${messageId}.`;
}

// Recognize complete service notices only. A receipt has no message anchor.
// The reply route checks producer identity separately before assigning a category.
export function parseTelegramInboundStatusNotice(text: string): { messageId?: string } | null {
  if (text === INBOUND_RECEIVED_NOTICE) return {};
  for (const label of Object.values(TELEGRAM_INBOUND_LABELS)) {
    const prefix = label + ' Telegram message #';
    if (!text.startsWith(prefix) || !text.endsWith('.')) continue;
    const messageId = text.slice(prefix.length, -1);
    return /^[1-9]\d*$/.test(messageId) && Number.isSafeInteger(Number(messageId))
      ? { messageId } : null;
  }

  const recovery = 'Server recovered. ';
  const body = text.startsWith(recovery) ? text.slice(recovery.length) : text;
  const prefix = 'Instar received ';
  if (!body.startsWith(prefix)) return null;
  const fields = body.slice(prefix.length).split(' ');
  if (fields.length !== 3) return null;
  const [count, kind, noun] = fields;
  if (kind !== 'queued' && kind !== 'delayed') return null;
  if (count === 'your') return noun === 'message.' ? {} : null;
  return /^[1-9]\d*$/.test(count) && noun === 'messages.' ? {} : null;
}

export function isTelegramInboundStatusNotice(text: string): boolean {
  return parseTelegramInboundStatusNotice(text) !== null;
}

const DOCUMENT_TOO_LARGE = 'This file exceeds the 20 MB limit for Telegram bots, so please send a smaller file or a link.';

/** Only after a failed getFile. A missing size or an HTTP 400 alone proves nothing. */
export function oversizedDocumentNotice(fileSize?: number): string | undefined {
  return typeof fileSize === 'number' && fileSize > 20 * 1024 * 1024 ? DOCUMENT_TOO_LARGE : undefined;
}

/** The kinds of Telegram message that arrive without text and that nobody here can open. */
const unreadable = (what: string) =>
  `I can't open the ${what} you just sent, so I don't know what is in it. Please send it to me as text.`;
export const UNREADABLE_KIND_NOTICES = {
  voice: unreadable('voice message'),
  audio: unreadable('audio file'),
  video: unreadable('video'),
  video_note: unreadable('video message'),
} as const;

/** Which of those kinds a Telegram message is, or null. */
export function unreadableKind(msg: object): keyof typeof UNREADABLE_KIND_NOTICES | null {
  const fields = msg as Record<string, unknown>;
  return (Object.keys(UNREADABLE_KIND_NOTICES) as Array<keyof typeof UNREADABLE_KIND_NOTICES>)
    .find((kind) => !!fields[kind]) ?? null;
}

export const LIFECYCLE_NOTICE_EXACT: ReadonlySet<string> = new Set([
  DOCUMENT_TOO_LARGE,
  ...Object.values(UNREADABLE_KIND_NOTICES),
  RUN_STOPPED_NOTICE,
  RUN_MOVE_UNFINISHED_NOTICE,
  SESSION_BACK_NOTICE,
  SESSION_LIMITED_ACCESS_NOTICE,
  INBOUND_RECEIVED_NOTICE,
  'Session respawned.',
  'Session terminated.',
]);
export const LIFECYCLE_NOTICE_PREFIXES: readonly string[] = [
  '🔄 Session restarting', // legacy wording, still in history
  '🔄 My session for this conversation had stopped', // legacy wording, still in history
  '🔄 Starting a new session', // SESSION_RESTARTING_NOTICE
  'I moved this conversation to ',
  'This conversation moved machines mid-task', // legacy wording
  'Session starting up', // spawn acknowledgement; the person's turn is still open
];

/** Every catalogued notice rendered with realistic inputs — the test surface. */
export const USER_NOTICE_CATALOG: ReadonlyArray<{ id: string; render: () => string }> = [
  { id: 'moved-machines-mid-step', render: () => movedMachinesMidStepNotice('Mac Studio') },
  { id: 'moved-machines-mid-step:unnamed', render: () => movedMachinesMidStepNotice(null) },
  { id: 'moved-machines-mid-step:id-only', render: () => movedMachinesMidStepNotice('m_03b30f5b32c6ef3eb0afd3ca7054e252') },
  { id: 'moved-machines-resuming', render: () => movedMachinesResumingNotice('Mac Studio') },
  { id: 'moved-machines-resuming:unnamed', render: () => movedMachinesResumingNotice(null) },
  { id: 'session-restarting', render: () => SESSION_RESTARTING_NOTICE },
  { id: 'run-stopped', render: () => RUN_STOPPED_NOTICE },
  { id: 'run-move-unfinished', render: () => RUN_MOVE_UNFINISHED_NOTICE },
  { id: 'open-work', render: () => openWorkNotice(3, false) },
  { id: 'open-work:one-time-up', render: () => openWorkNotice(1, true) },
  { id: 'all-accounts-full', render: () => allAccountsFullNotice('Tue 3:40 PM PST') },
  { id: 'all-accounts-full:unknown', render: () => allAccountsFullNotice(null) },
  { id: 'limit-may-still-hold', render: () => LIMIT_MAY_STILL_HOLD_NOTICE },
  { id: 'session-limited-access', render: () => SESSION_LIMITED_ACCESS_NOTICE },
  { id: 'profile-reapply', render: () => PROFILE_REAPPLY_NOTICE },
  { id: 'document-too-large', render: () => DOCUMENT_TOO_LARGE },
  ...Object.entries(UNREADABLE_KIND_NOTICES).map(([kind, text]) => ({ id: `unreadable-kind:${kind}`, render: () => text })),
  { id: 'job-failure:killed', render: () => jobFailureNotice('Health Check', 2, 'Session killed (expired)') },
  { id: 'job-failure:drain', render: () => jobFailureNotice('Health Check', 2, 'drain status unreadable') },
  { id: 'job-failure:unknown', render: () => jobFailureNotice('Health Check', 3, 'command with secret') },
  { id: 'job-capacity', render: () => jobCapacityNotice(['Health Check', 'Topic issue tracker'], 12 * 60_000) },
];
