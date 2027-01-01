# When a conversation ends, its open promises are handed on: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 the session of a conversation had ended together with the timer inside it, and its open promise to a person had nobody who looked after it until it was found by chance — surface: the open promises of a conversation whose session has ended

Tier 1. Runtime file: src/core/SessionManager.ts, src/messaging/MessageRouter.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/promiseHandoff.ts, src/server/routes.ts. Test file: tests/unit/session-manager-terminate.test.ts, tests/unit/message-router.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts.

- **Harm removed.** A session promised something to a person and set itself a timer for it. Then the session ended, and the timer with it. The promise stayed in the record, but no session looked after it. On 31 December 2026 such a promise was found only by chance. The existing reminders go to a running session, so here they reached nobody.
- **Smallest change.** When the session of a conversation ends, its open promises are marked in their own records. After a deliberate stop, a project pause or a close by hand, one internal letter names them at once. After any other end the letter goes only if the conversation is still away 24 hours later. It goes to the conversation of the project, or to the Chief of Staff's conversation if no session runs there.
- **Left out on purpose.** Nobody is written to outside the agent, and no session is started. Stopped work stays stopped. The reminders for due promises, the notice for late ones and the rules for stopping stay as they are. Work orders between sessions are left out, because they have their own follow-up. A promise that comes due while nobody is there is a separate change.
- **Over-block and under-block.** Over: if a computer stays silent for three days, the letter can name promises of a conversation that still runs there, and it says so. A conversation that is stopped and started again at once has still caused one letter. Under: a short return between two looks, five minutes apart, can go unseen. Timers inside a session are not visible to the server, so the letter can only say that some may be missing.
- **Failure.** The mark stands in the promise's record and survives a restart. A refused letter is tried again every five minutes at most, and an expired one is written once more. If the typing of a letter had begun and its end is not known, it is never typed again, and its promises stay marked. A project card that cannot be read hides only the words of its own promise. A list of sessions that cannot be read means waiting.
- **Does the server wait?** The end of a session waits for nothing. The letter is written beside it, and the look happens within the regular check of promises.
- **Layer and authority.** No new authority. The letter says that stopped work stays stopped, that the record comes first and that it allows nobody to write to a person. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer on which the session ended keeps the mark and writes the letter. Before a letter that waits a day, it reads the list of running sessions of all computers, so a conversation that moved to another computer counts as back. If a computer that matters does not answer, the letter waits. After three days it goes anyway and says that not every computer could be checked. Two computers do not share one guard: if the same conversation ended on both, each can write once.
- **External surfaces.** Internal only: one letter to another conversation of the same agent. No page changes and no person is written to. Words of a promise stand in it only if the owner asked for it and both conversations are read by nobody but the owner. A conversation that anybody else can read, a team or a guest, counts as shared, and then only the number and the day go.
- **Rollback.** Revert the commit. The two fields in the promise records are then ignored and need no repair.
- LIVE: on with the installation, on every agent whose promises are recorded; a letter goes only where a project conversation or a Chief of Staff conversation exists

## Seen before

- **Searched:** every place where the session of a conversation ends, the reminders for due and late promises, the handoff to a running session, the internal letters and their repeats, and the list of running sessions on all computers.
- **Found:** the existing handoff needs a running session of the same conversation. A promise that only names a next update never reaches the late notice. An earlier change keeps a reminder from starting a stopped conversation again, and that stays so.
- **Used again:** the promise's own record holds the mark, the regular check of promises looks at it, and the existing internal letter carries it. There is no new store, timer or setting.
- **Not a repeat:** eighteen cases fail without the change and pass with it.

## Constitution check

One completed run on 31 December 2026 at 21:07 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code. Three led to clearer words in this record.

- **Why a fixed day of waiting after an ending nobody asked for (Judgment Within Floors)?** Kept, for a harm that was measured: in the two weeks before 31 December 2026 about six of seven conversations that were only cleaned up came back by themselves. A letter at once would mostly have been a false one. A promise that is due within that day is a real limit, and it now stands under under-block. The separate change for promises that come due without a session is meant for it.
- **Why three days with a silent computer (Judgment Within Floors)?** A computer can stay away for weeks. Waiting for it without an end would bring back the fault this change removes. The letter does not decide anything. It says that one computer could not be asked, and the reader judges the case.
- **Can a hard stop between the end and the mark lose a promise?** Yes, in that short moment, and the record says so. The promise itself stays in its store.
- **What about an agent without both conversations (Close the Loop)?** It gets what it had before. There is nobody to whom a letter could go, and writing to the person instead is ruled out on purpose.
- **Can two computers each write (Ownership-Gated Side Effects)?** Only if a session of the same conversation really ended on both. Each letter has one fixed number, so the same end never leads to two. A second letter costs one look and changes nothing.
- **Should another computer be able to take over the mark?** The mark belongs to the promise's record, and that record has one computer that writes it, as before. If that computer is gone for good, its promises need more than this letter.
- **Could members or guests read words that are not for them (An Instar Agent Always Serves a Team)?** No. This was checked in the code: a conversation that anybody besides the owner can read counts as shared, and then no words go, neither from it nor to it. The record said this too loosely and now says it plainly.
- **Is the look after the installation tied to a session that may be gone (No Deferrals)?** It is now a recorded promise with a day, and not only a sentence here.
- **Is the conclusion larger than the proof?** It was, and it is now limited. The eighteen cases have been run with and without the change.

## Framework generality

The server notices the end and writes the letter. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.
