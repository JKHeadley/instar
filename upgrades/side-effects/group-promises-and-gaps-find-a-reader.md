# Side-Effects Review — Group: open promises are handed on, and a session hears first of a takeover gap

**Version / slug:** `group-promises-and-gaps-find-a-reader`

**Change class:** correction — corrects: observed: The session of a conversation had ended together with the timer inside it, and its open promise to a person had nobody who looked after it until it was found by chance.; The guard stood in its default practice mode and a lasting gap would have been told to nobody, since its only reader is the owner. — surface: the open promises of a conversation whose session has ended and who hears first that no other computer could take over

1. **Harm, one per member:** (1) A session promised something to a person and set itself a timer for it. The session ended and the timer with it. The promise stayed in the record, but the existing reminders go to a running session, so they reached nobody. (2) The guard knew only one reader, the owner. What is wrong is often something a session can repair, so the owner should not be the first to hear it. That is why the guard stands in practice mode, and there a real gap is told to nobody.
2. **Smallest change:** (1) A mark on each open promise when its session ends, and one internal letter that names them: at once after a deliberate stop, otherwise only if the conversation is still away a day later. LIVE: on with the installation, where promises are recorded. (2) One optional setting names a session and its computer. The first warning goes there through the message path that exists, and the owner hears of it only if the gap is still there an hour later. LIVE: off until somebody names the reader and switches practice mode off, which is a step of its own.
3. **Left out:** (1) Nobody is written to outside the agent and no session is started. The reminders for due promises, the notice for late ones and the rules for stopping stay as they are. A promise that comes due while nobody is there is a separate change. (2) Who leads, the limits on notices, the words to the owner and the single notice of an agent with one computer stay as they are. Practice mode stays the default, and nobody is entered as the reader.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Open promises are handed on when a conversation ends | group-promises-and-gaps-find-a-reader.md | upgrades/side-effects/promises-and-gaps-find-a-reader.eli16.md |
| A gap in the takeover goes first to a session that can repair it | group-promises-and-gaps-find-a-reader.md | upgrades/side-effects/promises-and-gaps-find-a-reader.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both give something that nobody was reading to a session that can act on it, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the handing on of promises no setting is added. One optional setting names the session and its computer; without it everything stays as before.

## Side-effects questions

1. **Over-block:** If a computer stays silent for three days, the letter can name promises of a conversation that still runs there, and it says so. A conversation that is stopped and started again at once has still caused one letter. After a stop at the wrong moment a second letter can go to the session, which is the smaller harm against a warning that nobody got.
2. **Under-block:** A short return between two looks, five minutes apart, can go unseen. Timers inside a session are not visible to the server, so the letter can only say that some may be missing. Until a session is named and practice mode is switched off, a gap is told to nobody, as before. A new leading computer looks for itself and starts its own hour.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The letter allows nobody to write to a person. Words of a promise go along only if both conversations are read by nobody but the owner. The letter asks a session of the same agent for a repair and allows nothing new. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It uses the record of the promise, the regular check of promises and the internal letters that exist, and adds no new store. It uses the guard, its look every half minute and the message path between sessions, all of which exist.
6. **External surfaces:** One internal letter to another conversation of the same agent; no page and no message to a person; One letter to a named session of the same agent; the words to the owner are the ones from before.
7. **Multi-machine posture:** The computer on which the session ended keeps the mark and asks the other computers before a letter that waits a day. If one of them stays silent for three days, the letter goes and says so. Only the leading computer warns. When the lead moves, the new leader looks for itself.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the two fields in the promise records are ignored and need no repair. After a revert there is again only the path to the owner; the setting is ignored and the small note stays unread.

## Framework generality

The server notices the end of a session and writes the letter, the same for every engine. The guard runs in the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eighteen planned cases of 142 fail. With it all 21734 cases of the 291 named files pass, and none is skipped.
- Without the change exactly the thirteen planned cases of 37 fail. With it all 21641 cases of the 234 named files pass, and 4 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the handing on of promises. Only the guide changes: the section about this guard names the setting.

## 6c. Delight the user

A promise outlives the conversation that made it, and a fault is repaired before anybody has to read about it.

The pictures come from a real browser with invented content.

The section of the guide about the guard, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-390.png
- After: upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-390.png

- Before: upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-1280.png
- After: upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. A refused letter is tried again every five minutes at most, an expired one is written once more, and a letter whose typing had begun is never typed again. A refused letter is tried four times at most, then the owner is told. Only where the owner cannot be reached does a try go on every fifteen minutes until one is accepted.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Open promises are handed on when a conversation ends: 2026-12-26 #5331 "A promise made before a stop does not start the conversation again"; 2026-12-26 #5331 "Group: a promise made before a stop does not start the conversation again"; 2026-12-31 #5742 "Quiet request cards ask in one letter a day, and not before the promised day".
  - A gap in the takeover goes first to a session that can repair it: 2026-12-31 #5726 "Group: the leading machine says so when no other machine could take over and answer"; 2026-12-29 #5636 "A session hears when the agent relay is out of reach"; 2026-12-25 #5259 "After a takeover the waiting message goes on at once".
- **Differs:** A promise of a conversation that still runs was already handed to that running session. The warning to the owner existed already; who hears first is new.

## Constitution check

Checked for each change by 31 December 2026 (one check for the handing on of promises; one check for the warning about the takeover), every run completed; every point is answered in the member's record: One completed check for the handing on of promises with nine points, all answered in the record, One completed check for the warning about the takeover with ten points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-390.png, upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-390.png, upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-1280.png, upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-1280.png. Before, the section says that the owner gets one notice. After, it also names the setting and what the named session and the owner hear, and when. Nothing is cut off at 390 points.

## Member: Open promises are handed on when a conversation ends

- **Harm:** a session promised something to a person and set itself a timer for it. Then the session ended, and the timer with it. The promise stayed in the record, but no session looked after it. On 31 December 2026 such a promise was found only by chance. The existing reminders go to a running session, so here they reached nobody.
- **Smallest change:** when the session of a conversation ends, its open promises are marked in their own records. After a deliberate stop, a project pause or a close by hand, one internal letter names them at once. After any other end the letter goes only if the conversation is still away 24 hours later. It goes to the conversation of the project, or to the Chief of Staff's conversation if no session runs there.
- **Left out on purpose:** Nobody is written to outside the agent, and no session is started. Stopped work stays stopped. The reminders for due promises, the notice for late ones and the rules for stopping stay as they are. Work orders between sessions are left out, because they have their own follow-up. A promise that comes due while nobody is there is a separate change.

### Summary of the change

SessionManager.ts reports the end of a session at each place where one ends. promiseHandoff.ts marks the open promises, waits where a return is possible, chooses the address and writes the letter. CommitmentTracker.ts keeps two small fields per promise. MessageRouter.ts gives its existing internal letter a second use. routes.ts connects them.

### Decision-point inventory

Was this end deliberate? Only the stop command, a project pause and the close by hand count as such. Is the conversation away? Only after 24 hours and a readable list, or after three days with a warning. May the words be shown? Only if nobody but the owner reads any of the places involved.

### 1. Over-block

Nothing is refused. In the two cases named in the member's record a letter can be unnecessary. It is internal and asks the reader to check the record first.

### 2. Under-block

A promise that is due within the day of waiting is not handed on sooner after an ending that nobody asked for. An agent without a project conversation and without a Chief of Staff conversation gets no letter, and its promises stay in the record as before. If the server stops hard in the moment between the end of a session and the mark, that end is not noticed.

### 3. Level-of-abstraction fit

Simplest sound route: The mark sits on the promise, because the promise outlives the session. The look happens in the check that already goes through promises.

### Framework generality

The server notices the end and writes the letter. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. The letter says that stopped work stays stopped, that the record comes first and that it allows nobody to write to a person. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No meaning is judged and no model is called. The code goes by facts: how the session ended, how long ago, whether one runs now, who may see the words.

### 5. Interactions

The reminder to a running session and the notice for a late promise are unchanged. The letter for a wait that has ended uses the same function with its old rules, and its cases stay green. A planned change for promises that come due without a session touches the same place and comes after this one.

### 6. External surfaces

Internal only: one letter to another conversation of the same agent. No page changes and no person is written to. Words of a promise stand in it only if the owner asked for it and both conversations are read by nobody but the owner. A conversation that anybody else can read, a team or a guest, counts as shared, and then only the number and the day go.

### 7. Multi-machine posture

The computer on which the session ended keeps the mark and writes the letter. Before a letter that waits a day, it reads the list of running sessions of all computers, so a conversation that moved to another computer counts as back. If a computer that matters does not answer, the letter waits. After three days it goes anyway and says that not every computer could be checked. Two computers do not share one guard: if the same conversation ended on both, each can write once.

### 8. Rollback cost

Revert the commit. The two fields in the promise records are then ignored and need no repair.

### Conclusion

An open promise is handed on when its session ends, as far as the record knows the promise and somebody is there to take it. To be looked at after the installation, within two days, by the session that wrote the papers, which has recorded that look as a promise of its own with a day: whether an ended conversation with an open promise leads to one letter, and a return within the day to none.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. An open mark is looked at every five minutes at most, by the existing check. It ends with the delivery, with the return of the conversation or when the promise is closed. One end leads to at most one delivered letter, a promise that was handed on is remembered, and the letter starts no session, so no circle can arise.

### Evidence pointers

tests/unit/session-manager-terminate.test.ts, tests/unit/message-router.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. To be looked at after the installation, within two days, by the session that wrote the papers, which has recorded that look as a promise of its own with a day: whether an ended conversation with an open promise leads to one letter, and a return within the day to none.

### Seen before

- **Searched:** every place where the session of a conversation ends, the reminders for due and late promises, the handoff to a running session, the internal letters and their repeats, and the list of running sessions on all computers.
- **Found:** the existing handoff needs a running session of the same conversation. A promise that only names a next update never reaches the late notice. An earlier change keeps a reminder from starting a stopped conversation again, and that stays so.
- **Used again:** the promise's own record holds the mark, the regular check of promises looks at it, and the existing internal letter carries it. There is no new store, timer or setting.
- **Not a repeat:** eighteen cases fail without the change and pass with it.

### Constitution check

One completed run on 31 December 2026 at 21:07 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code. Three led to clearer words in this record.

- **Why a fixed day of waiting after an ending nobody asked for (Judgment Within Floors)?** Kept, for a harm that was measured: most conversations that were only cleaned up come back by themselves. A letter at once would mostly have been a false one. A promise that is due within that day is a real limit, and it now stands under under-block. The separate change for promises that come due without a session is meant for it.
- **Why three days with a silent computer (Judgment Within Floors)?** A computer can stay away for weeks. Waiting for it without an end would bring back the fault this change removes. The letter does not decide anything. It says that one computer could not be asked, and the reader judges the case.
- **Can a hard stop between the end and the mark lose a promise?** Yes, in that short moment, and the record says so. The promise itself stays in its store.
- **What about an agent without both conversations (Close the Loop)?** It gets what it had before. There is nobody to whom a letter could go, and writing to the person instead is ruled out on purpose.
- **Can two computers each write (Ownership-Gated Side Effects)?** Only if a session of the same conversation really ended on both. Each letter has one fixed number, so the same end never leads to two. A second letter costs one look and changes nothing.
- **Should another computer be able to take over the mark?** The mark belongs to the promise's record, and that record has one computer that writes it, as before. If that computer is gone for good, its promises need more than this letter.
- **Could members or guests read words that are not for them (An Instar Agent Always Serves a Team)?** No. This was checked in the code: a conversation that anybody besides the owner can read counts as shared, and then no words go, neither from it nor to it. The record said this too loosely and now says it plainly.
- **Is the look after the installation tied to a session that may be gone (No Deferrals)?** It is now a recorded promise with a day, and not only a sentence here.
- **Is the conclusion larger than the proof?** It was, and it is now limited. The eighteen cases have been run with and without the change.

### Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code, on condition that the test runs are green and the run without the change is red in exactly the eighteen planned cases.

1. The reviewer read the whole second version and the whole difference to the third one, with the tests.
2. Two versions were sent back before. The first compared an id that changes at every restart and so left out most promises. The second took a letter that was given up for one still on its way, and waited without an end for a conversation that no computer claims. All three points are in.
3. A letter that already waits for the project's conversation is not doubled by the one to the Chief of Staff. Both carry one delivery number, and the second is made only after the first was given up untyped.
4. A work card that cannot be read hides its own words and no others, and does not hold the letter back.
5. Two limits belong into the record, and they stand there: after three days with a silent computer the letter can name promises of a conversation that runs there, and a letter whose typing began and whose end is not known is never typed again.
6. After this pass the change was carried to a newer state of the program. The changed lines of the source were compared and are the same. One older test case had an invented letter without an address and was repaired.
7. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning of all but the last version and asked for three things: an end for conversations that no computer claims, the way to the Chief of Staff when nobody runs in the project's conversation, and the unreadable card. The final source was read again for this record.
8. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.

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

### Seen before

- **Searched:** every place where the session of a conversation ends, the reminders for due and late promises, the handoff to a running session, the internal letters and their repeats, and the list of running sessions on all computers.
- **Found:** the existing handoff needs a running session of the same conversation. A promise that only names a next update never reaches the late notice. An earlier change keeps a reminder from starting a stopped conversation again, and that stays so.
- **Used again:** the promise's own record holds the mark, the regular check of promises looks at it, and the existing internal letter carries it. There is no new store, timer or setting.
- **Not a repeat:** eighteen cases fail without the change and pass with it.

### Constitution check

One completed run on 31 December 2026 at 21:07 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code. Three led to clearer words in this record.

- **Why a fixed day of waiting after an ending nobody asked for (Judgment Within Floors)?** Kept, for a harm that was measured: most conversations that were only cleaned up come back by themselves. A letter at once would mostly have been a false one. A promise that is due within that day is a real limit, and it now stands under under-block. The separate change for promises that come due without a session is meant for it.
- **Why three days with a silent computer (Judgment Within Floors)?** A computer can stay away for weeks. Waiting for it without an end would bring back the fault this change removes. The letter does not decide anything. It says that one computer could not be asked, and the reader judges the case.
- **Can a hard stop between the end and the mark lose a promise?** Yes, in that short moment, and the record says so. The promise itself stays in its store.
- **What about an agent without both conversations (Close the Loop)?** It gets what it had before. There is nobody to whom a letter could go, and writing to the person instead is ruled out on purpose.
- **Can two computers each write (Ownership-Gated Side Effects)?** Only if a session of the same conversation really ended on both. Each letter has one fixed number, so the same end never leads to two. A second letter costs one look and changes nothing.
- **Should another computer be able to take over the mark?** The mark belongs to the promise's record, and that record has one computer that writes it, as before. If that computer is gone for good, its promises need more than this letter.
- **Could members or guests read words that are not for them (An Instar Agent Always Serves a Team)?** No. This was checked in the code: a conversation that anybody besides the owner can read counts as shared, and then no words go, neither from it nor to it. The record said this too loosely and now says it plainly.
- **Is the look after the installation tied to a session that may be gone (No Deferrals)?** It is now a recorded promise with a day, and not only a sentence here.
- **Is the conclusion larger than the proof?** It was, and it is now limited. The eighteen cases have been run with and without the change.

### Framework generality

The server notices the end and writes the letter. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A gap in the takeover goes first to a session that can repair it

- **Harm:** the guard knew only one reader, the owner. What is wrong is often something a session can repair, so the owner should not be the first to hear it. Where the guard runs, practice mode is the default, and in practice mode a real gap is told to nobody.
- **Smallest change:** one optional setting names a session and its computer. The first warning goes there through the message path that exists, with the helper that an older warning already used. The look every half minute, the address and the words to the owner are the same.
- **Left out on purpose:** who leads, the limits on notices, the words to the owner and the single notice of an agent with one computer stay as they are. Nothing is switched on: the guard itself stays off on ordinary agents, practice mode stays the default where it runs, and nobody is entered as the reader.

### Summary of the change

The detector asks for a reader at every look. With one, it hands the first warning to sendLetter and keeps the time of the first try, of the last try and of the acceptance. At the hour it takes the old path to the owner. The wiring reads the setting, checks it and keeps the note with an atomic write. sendNoticeLetter in peerDark.ts is the helper of the older relay warning, moved out so that both use it. server.ts hands over the message path and reads the setting and practice mode at every look.

### Decision-point inventory

Whether the owner is told: after an hour from the first try, when the gap is still there. Whether a letter goes out again: only when the one before was not taken, and not sooner than fifteen minutes.

### 1. Over-block

The owner can be told although the session is already working on the repair, when that takes longer than an hour. The notice closes by itself when a computer is ready again.

### 2. Under-block

With a reader set, the owner hears an hour later than without one. If the leading computer stops within that hour, the owner was not warned. A session that gets the letter and does nothing is noticed only at the hour.

### 3. Level-of-abstraction fit

Simplest sound route: the guard that already decides when to warn also decides whom first. The message path, the notices and the look every half minute are the ones that exist.

### Framework generality

An agent on several computers keeps answering when one stops, because another takes over. A guard on the leading computer asks all the time whether one could, and warns when none has been ready for fifteen minutes.

### 4. Signal and authority

None. The guard changes nothing about who leads and stops nothing. Who is the reader is written in the settings of the agent. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The older warning about a lost connection of the agent’s relay uses the same helper and keeps its own check that its session is running. Practice mode is now read at every look, so switching it counts without a restart. Practice mode wins over everything: no letter and no notice, only an entry that names who would have been told.

### 6. External surfaces

One optional setting, six fields in an existing read-only address, one paragraph in the instructions of the agent and two in the public guide.

### 6b. Operator-surface quality

No screen of the dashboard and no page with a form or a button changes. One page of the public guide, the technical reference of machine operations, has one changed sentence and two new paragraphs. The pictures went to another session for an independent screen decision.

**First contact:** Reference, Machine operations, the section of this guard. **Words:** one setting, what happens in the hour after the letter, and what the status shows.

### 6c. Delight the user

I opened all four pictures, at 390 by 844 and at 1280 by 728. They show the public guide only, no data of anybody.

1. Clear visual hierarchy: the same heading, then what the guard asks, then the setting, then the status.
2. One obvious next action: the page is for reading; the setting is named in the first line of its paragraph.
3. Calm spacing and type: the paragraphs use the form of their neighbors.
4. No internal ids or raw formatting: the names of settings and status fields are set as code, as on the whole page.
5. On a phone the long name of the setting stands on a line of its own and stays within the edge.

The section of this guard in the guide. Phone

- Before: upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-390.png

![Before: The section of this guard in the guide. Phone](shots/takeover-gap-to-a-session/before-guide-390.png)

- After: upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-390.png

![After: The section of this guard in the guide. Phone](shots/takeover-gap-to-a-session/after-guide-390.png)

The section of this guard in the guide. Computer

- Before: upgrades/side-effects/shots/takeover-gap-to-a-session/before-guide-1280.png

![Before: The section of this guard in the guide. Computer](shots/takeover-gap-to-a-session/before-guide-1280.png)

- After: upgrades/side-effects/shots/takeover-gap-to-a-session/after-guide-1280.png

![After: The section of this guard in the guide. Computer](shots/takeover-gap-to-a-session/after-guide-1280.png)

### 7. Multi-machine posture

Only the leading computer writes. The reader may sit on any computer of the agent; the letter takes the same path as every letter between its sessions. The note about the letter stays on the computer that wrote it and is cleared when the gap ends, or when this computer has not led for fifteen minutes. During an update an older version on the leading computer behaves as before.

### 8. Rollback cost

Reverting the commit brings back the one path to the owner. The setting is then ignored and the small note stays unread.

### Conclusion

A session can repair the gap first, and the owner still hears of it within a fixed time. To be looked at after the installation: Machine Stewardship enters the reader, reads it back and has practice mode switched off on 7 January 2027, and one real or provoked gap is looked at on a test agent by 8 January 18:00. Until then it stays in practice mode and changes nothing for anybody. GET /pool/failover-gap shows whether a reader is set, when the letter was taken and when the owner would be told.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The letter ends with the gap: the note is cleared, and the next gap starts afresh. A notice to the owner closes by itself when a computer is ready.

### Evidence pointers

tests/unit/singleMachineFailoverGapWiring.test.ts, tests/unit/SingleMachineFailoverGapDetector.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts. To be looked at after the installation: Machine Stewardship enters the reader, reads it back and has practice mode switched off on 7 January 2027, and one real or provoked gap is looked at on a test agent by 8 January 18:00. Until then it stays in practice mode and changes nothing for anybody. GET /pool/failover-gap shows whether a reader is set, when the letter was taken and when the owner would be told.

### Seen before

- **Where the guard runs, with a reader set and practice mode off:** when no other computer has been ready for fifteen minutes, one letter goes to that session. It names each computer and its reason, and the time at which the owner would be told.
- **Repaired within the hour:** the owner hears nothing, and no second letter says that all is well.
- **Still there an hour after the first try:** the owner gets the same single notice as today.
- **The letter is refused or its path is missing:** it is tried again every fifteen minutes, so four times at most before the owner is told. The hour counts from the first try, so a broken path never keeps the warning from the owner.
- **The leading computer cannot write to the owner at all:** the session gets one second letter with the words “I have no way to tell the owner.” Before, this case was silent. If that letter is refused as well, it is tried every fifteen minutes until it is taken or the gap ends, because nobody else can be told.
- **After a restart:** the hour and the letter are remembered in one small file. The server first watches for fifteen minutes before it writes to anybody, because a fresh server takes every other computer for switched off until it has heard from it. So the owner can hear up to fifteen minutes later than the hour.
- **Found by the reader and repaired:** an earlier draft told the owner at the first look after such a restart, although the other computer had been repaired meanwhile. One case holds this now.
- **Without a reader, with an odd one, or with one computer only:** exactly as today.
- **Limit:** a new leading computer knows nothing of the letter of the one before. It starts its own fifteen minutes and its own hour. A change of the leading computer also shows that another one could take over.
- **Limit:** a server that was off for a long time and then finds a new gap can still count from the old hour. Then the owner hears after fifteen minutes instead of an hour.
- **Limit:** if the server stops in the moment between sending the letter and noting it, the letter can go out twice. The same holds if the note cannot be written and the server then restarts.
- **Limit:** an accepted letter is one that the message path has taken. It does not prove that anybody read it. That is why the hour runs on.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 31 December 2026 at 9:09 Pacific in the evening, 113 standards, 10 possible points, all answered here:

- **The hour before the owner is told (Judgment Within Floors):** the hour stops no work and asks no agent for anything. It only orders who hears first, and it exists only where somebody has named a session for it. The notice to the owner is a promise with a fixed end: it must come even when no model and no session answers, so its time is a clock and not a judgment. What the session does within the hour is its own judgment. A session that is nearly done can say so to the owner itself.
- **The owner hears although the repair is running or the letter never arrived (Self-Heal Before Notify):** the repair gets its hour first, which is new; before this change it got none. That the owner hears when the letter was never taken is the purpose: a broken message path must not hide the gap. The notice closes by itself when a computer is ready.
- **The fifteen minutes before any warning (Judgment Within Floors):** they belong to the guard as it is and are kept for a harm that was shown: on 31 December 2026 a small program proved that a draft without them told the owner of a gap that had been repaired, because a server that has just started takes every other computer for switched off until it has heard from it. The reading itself is shown at once at GET /pool/failover-gap.
- **Retries at a fixed distance (No Unbounded Loops):** right that the text did not name the bound, and it does now. A refused letter is tried four times at most, then the owner is told. One case counts them. Only where the owner cannot be reached at all does the second letter go on every fifteen minutes until it is taken. Each try is one small request on the look that exists, without a model and without a new timer.
- **A gap that never ends (No Unbounded Self-Action):** with the owner in reach it settles after four letters and one notice. An accepted letter is never repeated. Without a way to the owner, one try each quarter of an hour is the last voice left, and it ends with the first acceptance.
- **A new leading computer starts afresh (Cross-Machine Coherence Under Degraded Conditions):** a warning says that no other computer could take over. When the lead moves, another one has just done so. The new leader therefore has to look for itself whether there is a gap on its side. Named as a limit.
- **The note is cleared after fifteen minutes without the lead (Judgment Within Floors):** for the same reason. Another computer leads by then, so the gap that was noted is over. A shorter time without the lead, as after a start, keeps the note, and one case holds that.
- **An old note and a new gap after a long time switched off (Verify the State, Not Its Symbol):** right, and named as a limit. It happens only if the server was off while the first gap ended and the second began. The note then never hides anything: the gap itself is always read afresh for fifteen minutes, and the owner hears earlier, not later.
- **A letter that goes out twice after a stop at the wrong moment (an irreversible act follows its durable cause):** the first try is written down before the letter goes, so the hour is safe. Only the acceptance can be lost. A second letter to a session of the agent is then the smaller harm against a warning that nobody got. Nothing is sent to a person by this way twice: the notice to the owner has its own fixed name, and one case holds that it is opened exactly once.
- **Practice mode stays the default (User-Facing Fixes Ship Live):** the change cannot know which session of an agent should repair such a gap, so a default would write to the wrong place. Acting wrongly here sends something to a person. So the change names who enters the session and switches practice mode off, and by when: Machine Stewardship, on 7 January 2027, as a step of its own. That is some days after the installation, because changes of what the owner is told are switched on one at a time.

### Second-pass review

**Reviewer:** Machine Stewardship, not the author

**Verdict:** CODE PASS on December 31, 2026, read on ded84665cfa2ad330697cf9f758dedc1393f6cd5; 87401bc34576440a00f86c9536b5dd9aeb0785b9 adds two comment lines and nothing else, compared by program

1. The first reading said not yet: after a restart past the hour, the owner was told at the first look, although the other computer had been repaired while the server was off. The reviewer showed it with a small program of their own. Now the fifteen minutes always count from the start of this server, and the same program finds no line to the owner.
2. The stored hour stays, so a restart does not give the gap a new hour. A server that only follows for a few minutes after its start keeps the letter and its hour.
3. One limit came from this reading: a server that was off for a long time and then finds a new gap can count from the old hour. The record names it.
4. An hour for the session and the setting with a session and a computer were found right.
5. This is a reading of the code. The test runs are listed apart.

**Pictures, for the independent screen decision:** before-guide-390.png, after-guide-390.png, before-guide-1280.png, after-guide-1280.png. All four were opened by the reviewer of the page, Dashboard Makeover, who did not write it and said yes on December 31, 2026. The phone pictures begin within the heading, and the new text goes on past the lower edge of the picture.

**Carried:** the same own lines stand on release 1.3.3119 as 0c5e3fa33aaf608214f56bb51c1b2b47bdf38b62, compared by program on December 31, 2026.

Tier 1. Runtime file: src/monitoring/SingleMachineFailoverGapDetector.ts, src/monitoring/singleMachineFailoverGapWiring.ts, src/threadline/peerDark.ts, src/commands/server.ts, src/core/types.ts, src/data/awareness/failover-gap-reader.md, site/src/content/docs/reference/machine-operations.md. Test file: tests/unit/singleMachineFailoverGapWiring.test.ts, tests/unit/SingleMachineFailoverGapDetector.test.ts, tests/e2e/single-machine-failover-gap-alive.test.ts.

- **Harm removed.** The guard knew only one reader, the owner. What is wrong is often something a session can repair, so the owner should not be the first to hear it. Where the guard runs, practice mode is the default, and in practice mode a real gap is told to nobody.
- **Smallest change.** One optional setting names a session and its computer. The first warning goes there through the message path that exists, with the helper that an older warning already used. The look every half minute, the address and the words to the owner are the same.
- **Left out on purpose.** Who leads, the limits on notices, the words to the owner and the single notice of an agent with one computer stay as they are. Nothing is switched on: the guard itself stays off on ordinary agents, practice mode stays the default where it runs, and nobody is entered as the reader.
- **Over-block and under-block.** Over-block and under-block: when the owner is told.
- **Failure.** An unreadable note counts as no letter sent, never as settled. If the note cannot be written, the hour goes on in memory. An error of the message path is written to the log and the letter is tried again. In none of these cases does the owner hear later than an hour and, after a restart, the fifteen minutes of watching.
- **Does the server wait?** Nobody waits. The guard looks every half minute, as before, and does not stand still for the letter: it goes out beside the look, and its answer is noted when it comes.
- **Layer and authority.** None. The guard changes nothing about who leads and stops nothing. Who is the reader is written in the settings of the agent. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading computer writes. The reader may sit on any computer of the agent; the letter takes the same path as every letter between its sessions. The note about the letter stays on the computer that wrote it and is cleared when the gap ends, or when this computer has not led for fifteen minutes. During an update an older version on the leading computer behaves as before.
- **External surfaces.** One optional setting, six fields in an existing read-only address, one paragraph in the instructions of the agent and two in the public guide.
- **Rollback.** Reverting the commit brings back the one path to the owner. The setting is then ignored and the small note stays unread.
- LIVE: off until Machine Stewardship enters the reader and switches practice mode off on 7 January 08:45, a message change of its own (Operations)

### Seen before

- **Where the guard runs, with a reader set and practice mode off:** when no other computer has been ready for fifteen minutes, one letter goes to that session. It names each computer and its reason, and the time at which the owner would be told.
- **Repaired within the hour:** the owner hears nothing, and no second letter says that all is well.
- **Still there an hour after the first try:** the owner gets the same single notice as today.
- **The letter is refused or its path is missing:** it is tried again every fifteen minutes, so four times at most before the owner is told. The hour counts from the first try, so a broken path never keeps the warning from the owner.
- **The leading computer cannot write to the owner at all:** the session gets one second letter with the words “I have no way to tell the owner.” Before, this case was silent. If that letter is refused as well, it is tried every fifteen minutes until it is taken or the gap ends, because nobody else can be told.
- **After a restart:** the hour and the letter are remembered in one small file. The server first watches for fifteen minutes before it writes to anybody, because a fresh server takes every other computer for switched off until it has heard from it. So the owner can hear up to fifteen minutes later than the hour.
- **Found by the reader and repaired:** an earlier draft told the owner at the first look after such a restart, although the other computer had been repaired meanwhile. One case holds this now.
- **Without a reader, with an odd one, or with one computer only:** exactly as today.
- **Limit:** a new leading computer knows nothing of the letter of the one before. It starts its own fifteen minutes and its own hour. A change of the leading computer also shows that another one could take over.
- **Limit:** a server that was off for a long time and then finds a new gap can still count from the old hour. Then the owner hears after fifteen minutes instead of an hour.
- **Limit:** if the server stops in the moment between sending the letter and noting it, the letter can go out twice. The same holds if the note cannot be written and the server then restarts.
- **Limit:** an accepted letter is one that the message path has taken. It does not prove that anybody read it. That is why the hour runs on.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 31 December 2026 at 9:09 Pacific in the evening, 113 standards, 10 possible points, all answered here:

- **The hour before the owner is told (Judgment Within Floors):** the hour stops no work and asks no agent for anything. It only orders who hears first, and it exists only where somebody has named a session for it. The notice to the owner is a promise with a fixed end: it must come even when no model and no session answers, so its time is a clock and not a judgment. What the session does within the hour is its own judgment. A session that is nearly done can say so to the owner itself.
- **The owner hears although the repair is running or the letter never arrived (Self-Heal Before Notify):** the repair gets its hour first, which is new; before this change it got none. That the owner hears when the letter was never taken is the purpose: a broken message path must not hide the gap. The notice closes by itself when a computer is ready.
- **The fifteen minutes before any warning (Judgment Within Floors):** they belong to the guard as it is and are kept for a harm that was shown: on 31 December 2026 a small program proved that a draft without them told the owner of a gap that had been repaired, because a server that has just started takes every other computer for switched off until it has heard from it. The reading itself is shown at once at GET /pool/failover-gap.
- **Retries at a fixed distance (No Unbounded Loops):** right that the text did not name the bound, and it does now. A refused letter is tried four times at most, then the owner is told. One case counts them. Only where the owner cannot be reached at all does the second letter go on every fifteen minutes until it is taken. Each try is one small request on the look that exists, without a model and without a new timer.
- **A gap that never ends (No Unbounded Self-Action):** with the owner in reach it settles after four letters and one notice. An accepted letter is never repeated. Without a way to the owner, one try each quarter of an hour is the last voice left, and it ends with the first acceptance.
- **A new leading computer starts afresh (Cross-Machine Coherence Under Degraded Conditions):** a warning says that no other computer could take over. When the lead moves, another one has just done so. The new leader therefore has to look for itself whether there is a gap on its side. Named as a limit.
- **The note is cleared after fifteen minutes without the lead (Judgment Within Floors):** for the same reason. Another computer leads by then, so the gap that was noted is over. A shorter time without the lead, as after a start, keeps the note, and one case holds that.
- **An old note and a new gap after a long time switched off (Verify the State, Not Its Symbol):** right, and named as a limit. It happens only if the server was off while the first gap ended and the second began. The note then never hides anything: the gap itself is always read afresh for fifteen minutes, and the owner hears earlier, not later.
- **A letter that goes out twice after a stop at the wrong moment (an irreversible act follows its durable cause):** the first try is written down before the letter goes, so the hour is safe. Only the acceptance can be lost. A second letter to a session of the agent is then the smaller harm against a warning that nobody got. Nothing is sent to a person by this way twice: the notice to the owner has its own fixed name, and one case holds that it is opened exactly once.
- **Practice mode stays the default (User-Facing Fixes Ship Live):** the change cannot know which session of an agent should repair such a gap, so a default would write to the wrong place. Acting wrongly here sends something to a person. So the change names who enters the session and switches practice mode off, and by when: Machine Stewardship, on 7 January 2027, as a step of its own. That is some days after the installation, because changes of what the owner is told are switched on one at a time.

### Framework generality

An agent on several computers keeps answering when one stops, because another takes over. A guard on the leading computer asks all the time whether one could, and warns when none has been ready for fifteen minutes.
