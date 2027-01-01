- **Harm:** a session promised something to a person and set itself a timer for it. Then the session ended, and the timer with it. The promise stayed in the record, but no session looked after it. On 31 December 2026 such a promise was found only by chance. The existing reminders go to a running session, so here they reached nobody.
- **Smallest change:** when the session of a conversation ends, its open promises are marked in their own records. After a deliberate stop, a project pause or a close by hand, one internal letter names them at once. After any other end the letter goes only if the conversation is still away 24 hours later. It goes to the conversation of the project, or to the Chief of Staff's conversation if no session runs there.
- **Left out on purpose:** Nobody is written to outside the agent, and no session is started. Stopped work stays stopped. The reminders for due promises, the notice for late ones and the rules for stopping stay as they are. Work orders between sessions are left out, because they have their own follow-up. A promise that comes due while nobody is there is a separate change.

# Side-Effects Review — Group: when a conversation ends, its open promises are handed on

**Version / slug:** `group-open-promises-are-handed-on`

**Change class:** correction — corrects: observed: on 31 December 2026 the session of a conversation had ended together with the timer inside it, and its open promise to a person had nobody who looked after it until it was found by chance — surface: the open promises of a conversation whose session has ended

## Summary of the change

SessionManager.ts reports the end of a session at each place where one ends. promiseHandoff.ts marks the open promises, waits where a return is possible, chooses the address and writes the letter. CommitmentTracker.ts keeps two small fields per promise. MessageRouter.ts gives its existing internal letter a second use. routes.ts connects them.

## Composition

The single member is upgrades/side-effects/open-promises-are-handed-on.md, with its plain record upgrades/side-effects/open-promises-are-handed-on.eli16.md and its release fragment upgrades/next/open-promises-are-handed-on.md.

## Decision-point inventory

Was this end deliberate? Only the stop command, a project pause and the close by hand count as such. Is the conversation away? Only after 24 hours and a readable list, or after three days with a warning. May the words be shown? Only if nobody but the owner reads any of the places involved.

## 1. Over-block

Nothing is refused. In the two cases named in the member's record a letter can be unnecessary. It is internal and asks the reader to check the record first.

## 2. Under-block

A promise that is due within the day of waiting is not handed on sooner after an ending that nobody asked for. An agent without a project conversation and without a Chief of Staff conversation gets no letter, and its promises stay in the record as before. If the server stops hard in the moment between the end of a session and the mark, that end is not noticed.

## 3. Level-of-abstraction fit

Simplest sound route: The mark sits on the promise, because the promise outlives the session. The look happens in the check that already goes through promises.

## Framework generality

The server notices the end and writes the letter. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new authority. The letter says that stopped work stays stopped, that the record comes first and that it allows nobody to write to a person. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No meaning is judged and no model is called. The code goes by facts: how the session ended, how long ago, whether one runs now, who may see the words.

## 5. Interactions

The reminder to a running session and the notice for a late promise are unchanged. The letter for a wait that has ended uses the same function with its old rules, and its cases stay green. A planned change for promises that come due without a session touches the same place and comes after this one.

## 6. External surfaces

Internal only: one letter to another conversation of the same agent. No page changes and no person is written to. Words of a promise stand in it only if the owner asked for it and both conversations are read by nobody but the owner. A conversation that anybody else can read, a team or a guest, counts as shared, and then only the number and the day go.

## 7. Multi-machine posture

The computer on which the session ended keeps the mark and writes the letter. Before a letter that waits a day, it reads the list of running sessions of all computers, so a conversation that moved to another computer counts as back. If a computer that matters does not answer, the letter waits. After three days it goes anyway and says that not every computer could be checked. Two computers do not share one guard: if the same conversation ended on both, each can write once.

## 8. Rollback cost

Revert the commit. The two fields in the promise records are then ignored and need no repair.

## Conclusion

An open promise is handed on when its session ends, as far as the record knows the promise and somebody is there to take it. To be looked at after the installation, within two days, by the session that wrote the papers, which has recorded that look as a promise of its own with a day: whether an ended conversation with an open promise leads to one letter, and a return within the day to none.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. An open mark is looked at every five minutes at most, by the existing check. It ends with the delivery, with the return of the conversation or when the promise is closed. One end leads to at most one delivered letter, a promise that was handed on is remembered, and the letter starts no session, so no circle can arise.

## Evidence pointers

tests/unit/session-manager-terminate.test.ts, tests/unit/message-router.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. To be looked at after the installation, within two days, by the session that wrote the papers, which has recorded that look as a promise of its own with a day: whether an ended conversation with an open promise leads to one letter, and a return within the day to none.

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

## Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code (message 58c63ae0), on condition that the test runs are green and the run without the change is red in exactly the eighteen planned cases.

1. The reviewer read the whole second version and the whole difference to the third one, with the tests.
2. Two versions were sent back before. The first compared an id that changes at every restart and so left out most promises. The second took a letter that was given up for one still on its way, and waited without an end for a conversation that no computer claims. All three points are in.
3. A letter that already waits for the project's conversation is not doubled by the one to the Chief of Staff. Both carry one delivery number, and the second is made only after the first was given up untyped.
4. A work card that cannot be read hides its own words and no others, and does not hold the letter back.
5. Two limits belong into the record, and they stand there: after three days with a silent computer the letter can name promises of a conversation that runs there, and a letter whose typing began and whose end is not known is never typed again.
6. After this pass the change was carried to a newer state of the program. The changed lines of the source were compared and are the same. One older test case had an invented letter without an address and was repaired.
7. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning of all but the last version (message 67b889c3) and asked for three things: an end for conversations that no computer claims, the way to the Chief of Staff when nobody runs in the project's conversation, and the unreadable card. The final source was read again for this record.
8. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.
