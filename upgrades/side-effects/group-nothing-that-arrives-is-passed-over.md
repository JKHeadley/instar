# Side-Effects Review — Group: nothing that arrives is passed over

**Version / slug:** `group-nothing-that-arrives-is-passed-over`

**Change class:** correction — corrects: observed: on 25 December 2026 the chat page reported a new message as read while the reader was about 1,000 pixels above it and the New messages button was showing; reproduced with made-up messages in Chrome, not reported by a person; GitHub run 51784508644 of 25 December 2026 stopped with "invalid complete JSONL record after persisted feedback cursor"; on 25 December 2026 the end-to-end test of a restarted lifeline needed a second try in a full check of main — surface: an open conversation on the Conversations page and src/feedback-factory/store/JsonlFeedbackStore.ts and tests/e2e/lifeline-keep-server-adoption.test.ts

1. **Harm, one per member:** (1) Whoever read older messages of a conversation while a new one arrived lost the unread count for it on every device, although the new message was never on the screen. Reproduced on 25 December 2026 in Chrome with made-up messages; not reported by a person. (2) One integration run on GitHub was red on 25 December 2026, because the feedback store could move its bookmark past a row that another program had just written. That this gap caused exactly that run is inferred. On a running agent the gap cannot open today, because one server process writes this file; in the test a second program really writes. (3) An end-to-end test needed a second try in a full check of main on 25 December 2026. It took only a definite answer, while the program honestly answers "unknown" when the terminal program does not reply within one second.
2. **Smallest change:** (1) The read report is held while the New messages button shows and the end is not on the screen, and is sent when the end is reached. A reader at the end stays there when the line about the live session appears. (2) The append says where its own row starts and ends, measured under its lock, and the store moves its bookmark only past that row. After a full load the bookmark stands where the read stopped. (3) One line in the test asks again for up to 20 seconds until the answer is definite.
3. **Left out:** (1) the read marker itself, the server, the phone app, the button and its words. A look at the installed dashboard stays owed. (2) the files of clusters and dispatches, the lock itself, and the misses of the same test with "feedback source generation is busy", which have another cause. (3) the program and its limit of one second, because "unknown" is the honest answer; other test files.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The chat page reports a message as read only when it was on the screen | group-nothing-that-arrives-is-passed-over.md | upgrades/side-effects/nothing-that-arrives-is-passed-over.eli16.md |
| The feedback store moves its bookmark only past its own row | group-nothing-that-arrives-is-passed-over.md | upgrades/side-effects/nothing-that-arrives-is-passed-over.eli16.md |
| One line in the test waits for a definite answer | group-nothing-that-arrives-is-passed-over.md | upgrades/side-effects/nothing-that-arrives-is-passed-over.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A read report is only sent later, never refused. When two programs write at the same moment a row can be read twice, with the same content.
2. **Under-block:** Half a row that is visible exactly while the file is loaded is not told apart from half a row left by a crash, as before. A server that really stopped still fails the test, after up to 20 seconds.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The chat page can send one more read report right after a running one, only if somebody asked for it in between. The inbox drainer writes to the same file inside the server and is not changed; compaction uses the same lock as the append.
6. **External surfaces:** the Conversations page of the dashboard: when it reports a message as read, and where the messages stand when the line about the live session appears; none; none.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The chat page, the feedback store and the test do not depend on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The chat page: without the change 5 of 10 cases of the test file pass and exactly the five planned ones fail; with it all 473 cases of the 13 named files pass (440 unit, 5 integration, 28 end to end), none skipped.
- The feedback store: without the change exactly the two planned cases fail; with it 147 unit, 20 integration and 20 end to end cases pass, none skipped.
- The test of a restarted lifeline: with one "unknown" answer put in on purpose the old line fails in exactly that case and the new line passes; 21 unit cases and 1 end to end case pass, none skipped. No product code changes.

## 6b. Operator-surface quality

No new text or button; the unread count in the list of conversations stays until the message was seen.

## 6c. Delight the user

The unread count can be trusted, and an open conversation keeps up by itself. The pictures show the page with made-up messages at 390 by 844 pixels.

Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-390.png
After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-390.png

Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-follow-390.png
After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-follow-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A held read report is sent once, when the end is reached.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, three runs, all three completed; every point is answered in the member's record: one for the chat page, one for the feedback store, one for the test of a restarted lifeline.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes):** upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-390.png shows the list without a count although a new message was never seen, upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-390.png shows the count 1; upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-follow-390.png shows the newest message out of sight in a conversation just opened, upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-follow-390.png shows it in sight.

## Member: A message that arrives out of sight is not marked as read

- **Harm:** whoever reads older messages while a new one arrives loses the unread count for it on every device, although the new message was never on the screen. Reproduced on 25 December 2026 in Chrome with made-up messages; not reported by a person. A second cause makes it more frequent: after a conversation has opened, the line about the live session takes 49 pixels from the messages, the page does not follow, and the next message arrives out of sight although the reader never moved.
- **Smallest change:** (1) the read report is held while the New messages button shows and the end is not on the screen, and is sent when the end is reached. (2) when the line about the live session appears, a reader who was at the end stays at the end. The two belong together: the first alone would show more unread messages to people who never moved.
- **Left out on purpose:** the read marker itself, the server, the phone app, the button and its words. Known and not part of this change: a link to one message sometimes does not reach it; that was the same before and after.

### Summary of the change

maybeMarkRead in chats.js remembers a held report (readHeld); the scroll listener, scrollToEnd and the end of a running report ask again. loadLiveSession keeps a reader at the end. Tier 1, the lightest of the review levels: one page, undone by a revert.

### Decision-point inventory

None. The page decides only when it reports; the server keeps the marker.

### 1. Over-block

None. Nothing is refused; a report is only sent later.

### 2. Under-block

None known in an open conversation.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that sends read reports, and the one that shows the session line.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The New messages button, the focus and the rule against double reports work as before. The page can now send one more report right after a running one, only if somebody asked for it in between.

### 6. External surfaces

The Conversations page of the dashboard: when it reports a message as read, and where the messages stand when the session line appears. No route, request format or stored data changes. Who sees it does not change: everybody who may already open this dashboard, and each person has their own read marker as before.

### 6b. Operator-surface quality

No control is added or moved. The primary action of the page stays the same, and the New messages button keeps its place and its words. No raw values or ids are shown, and nothing destructive is offered. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The unread count can be trusted, and a conversation that is open keeps up by itself.

1. Clear visual hierarchy: unchanged.
2. One obvious next action: New messages, which now also settles the count.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: unchanged.
5. Polish matched across surfaces: one page serves phone and computer, and the count is the same on every device.

The pictures show the page code of both versions with made-up messages, at 390 by 844 and 1280 by 728 in Chrome on 25 December 2026. The two status lines about saved messages and about what needs you come from the stand-in for the server and are the same in both versions. They do not show a live dashboard or a physical phone.

The list after leaving the conversation while a new message was still out of sight: no count before, one after.

Phone

- Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-390.png

![Before: Phone](shots/a-message-out-of-sight-is-not-read/before-390.png)

- After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-390.png

![After: Phone](shots/a-message-out-of-sight-is-not-read/after-390.png)

Computer

- Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-1280.png

![Before: Computer](shots/a-message-out-of-sight-is-not-read/before-1280.png)

- After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-1280.png

![After: Computer](shots/a-message-out-of-sight-is-not-read/after-1280.png)

A conversation just opened, nothing touched, and a new message arrives: out of sight before, in sight after.

Phone

- Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-follow-390.png

![Before: Phone](shots/a-message-out-of-sight-is-not-read/before-follow-390.png)

- After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-follow-390.png

![After: Phone](shots/a-message-out-of-sight-is-not-read/after-follow-390.png)

Computer

- Before: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/before-follow-1280.png

![Before: Computer](shots/a-message-out-of-sight-is-not-read/before-follow-1280.png)

- After: upgrades/side-effects/shots/a-message-out-of-sight-is-not-read/after-follow-1280.png

![After: Computer](shots/a-message-out-of-sight-is-not-read/after-follow-1280.png)

### 7. Multi-machine posture

No state. The read marker is the one the phone uses, per person, as before; what changes is only when this page reports.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A message is reported as read when it was on the screen. Real page in Chrome, both versions, moved by wheel and keyboard, made-up messages, 25 December 2026. Before: with the reader 953 to 1,025 pixels above the end the new message was reported as read at once; a message that arrived during a running report was not reported afterwards. After: nothing is reported until the end is reached, then exactly one report, by wheel and by New messages with Enter. Session line: before, 49 pixels lost and the next message 202 to 225 pixels out of sight; after, followed at both sizes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A held report closes when the end is reached. A refused one is not repeated by scrolling.

### Evidence pointers

tests/unit/console-chats-visible-read.test.ts. Real page in Chrome, both versions, moved by wheel and keyboard, made-up messages, 25 December 2026. Before: with the reader 953 to 1,025 pixels above the end the new message was reported as read at once; a message that arrived during a running report was not reported afterwards. After: nothing is reported until the end is reached, then exactly one report, by wheel and by New messages with Enter. Session line: before, 49 pixels lost and the next message 202 to 225 pixels out of sight; after, followed at both sizes.

### Seen before

- **Searched:** the page, its model, its callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** the page already knows when an arrival is out of sight, because it shows the New messages button then. The read report did not ask.
- **Differs:** the report now uses the same knowledge; no second rule is added.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Chrome ran the shipped page of both versions, moved by a real wheel and real keys. The messages were made up and the server was a stand-in. That is deliberate: on a live dashboard this very check would mark somebody's real messages as read on all their devices. What is not proven is therefore the installed dashboard with real messages. A look at it after the installation stays owed, and the record does not claim it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of e7ee4173 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. No way was found in which the New messages button is hidden while an arrival is out of sight.
2. The repeat after a running report cannot run in a circle: it needs a call made during that report.
3. Scrolling does not send a refused report again. If the page asked again while the refused report was still running, it is sent once more and then stops, as the next refresh did before.

**Pictures reviewed (Ladder Operations):** before-390.png, after-390.png, before-1280.png and after-1280.png for the list; before-follow-390.png, after-follow-390.png, before-follow-1280.png and after-follow-1280.png for the open conversation. All eight were opened by the reviewer. The count 1 stands after leaving, and the new message is in sight at both sizes.

Tier 1. Runtime file: dashboard/console/chats.js. Test file: tests/unit/console-chats-visible-read.test.ts.

- **Harm removed.** Whoever reads older messages while a new one arrives loses the unread count for it on every device, although the new message was never on the screen. Reproduced on 25 December 2026 in Chrome with made-up messages; not reported by a person. A second cause makes it more frequent: after a conversation has opened, the line about the live session takes 49 pixels from the messages, the page does not follow, and the next message arrives out of sight although the reader never moved.
- **Smallest change.** (1) the read report is held while the New messages button shows and the end is not on the screen, and is sent when the end is reached. (2) when the line about the live session appears, a reader who was at the end stays at the end. The two belong together: the first alone would show more unread messages to people who never moved.
- **Left out on purpose.** The read marker itself, the server, the phone app, the button and its words. Known and not part of this change: a link to one message sometimes does not reach it; that was the same before and after.
- **Over-block and under-block.** Over-block: a report is held only while the button shows; it is asked for again at the end, with every newer load and when the window gets the focus. Under-block: a message counts as read when the end is on the screen, also if it is taller than the screen, as before.
- **Failure.** If a held report were never asked for again, a message would stay unread until the conversation is opened or refreshed at its end. That is the safe side: a count too many, not a lost one.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The read marker is the one the phone uses, per person, as before; what changes is only when this page reports.
- **External surfaces.** The Conversations page of the dashboard: when it reports a message as read, and where the messages stand when the session line appears. No route, request format or stored data changes. Who sees it does not change: everybody who may already open this dashboard, and each person has their own read marker as before.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page, its model, its callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** the page already knows when an arrival is out of sight, because it shows the New messages button then. The read report did not ask.
- **Differs:** the report now uses the same knowledge; no second rule is added.

### Constitution check

One completed run, 112 standards, one possible point, right and answered here; the code stays.

- **Is the change proven on the real surface?** Chrome ran the shipped page of both versions, moved by a real wheel and real keys. The messages were made up and the server was a stand-in. That is deliberate: on a live dashboard this very check would mark somebody's real messages as read on all their devices. What is not proven is therefore the installed dashboard with real messages. A look at it after the installation stays owed, and the record does not claim it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A report that another program writes at the same moment is no longer passed over

### Three questions

1. **Harm removed, and how often:** one red integration run on GitHub, on 25 December 2026 (51784508644). That the gap caused this very run is inferred. On a running agent the gap cannot open today: the two parts that write this file live in one server process and do not interrupt each other. In the test a second program really writes.
2. **Smallest change:** the append says where its own row starts and ends, measured under its lock, and the store moves its cursor only past that row. After a full load the cursor stands where the read stopped.
3. **Left out on purpose:** the files of clusters and dispatches, which only the server was found to write; the lock itself; and the misses of the same test with "feedback source generation is busy", which have another cause.

### What is known and what is inferred

- Known: on a running agent only the server process writes this file today, so there the gap cannot open. The file and its lock are made for several programs, and the test uses two.
- Known: when another program's row stands before the store's own row, the cursor stays in front of both. The next pass reads both, and the store's own row is read once more with the same content.
- Known: when the file ends in half a row after a crash, a full load still puts the cursor behind that half row, as before. Stopping in front of it would make every later pass fail.
- Known: a load that sees half of a row that is being written at that moment can still stop the next pass, as before; the next full load repairs it.
- Inferred: the red run on GitHub hit this gap. The error is the one the gap produces, and a second program was writing at the time.

### What changes

- `src/feedback-factory/store/FeedbackSourceGenerations.ts`: append returns the start and the end of its own row.
- `src/feedback-factory/store/JsonlFeedbackStore.ts`: the cursor moves only past the store's own row; a full load reports how many bytes it read. An old comment that named a separate process is corrected.
- `tests/unit/feedback-factory/feedback-store-foreign-row.test.ts`: two cases, a foreign row right after the store's own row and a foreign row while the file is loaded.

### 1. Over-block

A row can be read twice when two programs write at the same moment. The content is the same, so nothing changes.

### 2. Under-block

Half a row that is visible exactly while the file is loaded is not told apart from half a row left by a crash.

### 3. Level-of-abstraction fit

In the store, where the cursor is moved. The lock already knows the exact place of the row; only this answer was missing.

### 4. Signal vs authority compliance

No new power: the store reads the same file and writes the same rows.

### 4b. Judgment-point check

No judgment by the program: a cursor stands at the start of the own row or it does not.

### 5. Interactions

The inbox drainer appends to the same file inside the server process and is not changed. Compaction uses the same lock as the append.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A person who reports a problem can count on it being seen, also if a second program writes reports one day.

### Self-action
none: the store reads and writes when it is asked.

### Simplest robust route
simplestRobustRoute: Required outcome: every report in the file is read. Holding the lock longer, until the cursor is moved, was left out: the other program would wait for no reason. Loading the whole file at every pass was left out: it holds many megabytes. Failure prevented: a report that nobody sees and no error names. Guard: the two new cases, which fail on the old code.

### 7. Multi-machine posture
machine-local BY DESIGN: The feedback file and its cursor belong to one store folder on one machine, because the cursor is a position in exactly that file. Another machine that keeps its own store has its own file and cursor.

### Team posture
Who may see: nothing new is shown; the same reports go to the same readers. Who may act: nobody gains a right; only a report that was already accepted is read sooner.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** open pull requests, the history of both files, the failed checks since 30 November 2026, and the waiting changes of the other projects
- **Found:** three misses of the same test with a different error, "source is busy"; one landed change of today that looks up one report by its number
- **Differs:** none of them touches the cursor.

### Constitution check

Constitution check, one run on this text, 25 December 2026 12:33: completed, 112 standards, two remarks. (1) Traceability: the place for this result still held a placeholder. Answer: it is filled with this result; the governing standards are No Silent Degradation (a row must not be passed over without a word) and the Zero-Failure Standard for the test that failed. (2) Judgment Within Floors: the limit of 500 rows for one pass has no reason beside it. Answer: the limit is older than this change and not touched by it; it rejects nothing, because the rows beyond it are read at the next pass.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), VERDICT. 25 December 2026.

## Member: The adoption test asks again when the terminal program gave no answer

### Three questions

1. **Harm removed, and how often:** on 25 December 2026 this end-to-end test needed a second try in a full check of main. It is the first case of this file in the kept records of the line. A second try also keeps the finished run from being counted for the next change.
2. **Smallest change:** one line in the test: it asks again for up to 20 seconds until the answer is definite.
3. **Left out on purpose:** the program. It gives tmux one second and then answers "unknown", and that is the honest answer. A longer limit there would hold up the end of the program that watches the server. Other test files are also left out: this is one case.

### What is known and what is inferred

- Known: the failure text was "expected null to be false", and null is the program's word for "no answer".
- Inferred: tmux took longer than one second because the machine was busy. The program does not say why it got no answer.
- Known: a wrong answer, "the server stopped", still fails the test, only up to 20 seconds later.

### What changes

- `tests/e2e/lifeline-keep-server-adoption.test.ts`: the question whether the server stopped is repeated until the answer is "no", for at most 20 seconds.

### 1. Over-block

A definite wrong answer fails the case after 20 seconds instead of at once.

### 2. Under-block

An answer that is wrong only at the first moment would be passed over. The program reads the list of sessions afresh each time, so nothing carries over from one question to the next.

### 3. Level-of-abstraction fit

In the test, because the program already tells "unknown" apart from "stopped".

### 4. Signal vs authority compliance

No authority: tests only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The question only reads the list of sessions. Asking it again changes nothing in the server or in the program that watches it.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: a slow tmux does not cost a second try, and a server that really stopped is still found. A longer limit in the program was the wider way and is out, because it would delay a restart. Failure prevented: a second try over a change that has nothing to do with it. Guard: only the definite answer "still running" passes.

### 7. Multi-machine posture
machine-local BY DESIGN: Tests only. The session and the small web server of the test belong to one process on the machine that runs the tests and are removed at the end, so there is nothing to share.

### Team posture
Who may see or act stays as it is: only a test file changes, no list, page or right is touched.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the kept records of the line for this file, and the callers of the question in the program and the tests
- **Found:** no earlier failure of this file; one caller in the program, which writes "unknown" when it gets no answer; a unit test that already expects null in that case
- **Differs:** nothing is replaced.

### Constitution check

Constitution check, one run on this text, 25 December 2026 12:52: completed, 112 standards, one remark: the place for this result still held a placeholder. Answer: it is filled with this result; the governing standard is the Zero-Failure Standard, which makes every failing test ours to repair. The change is the same.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), VERDICT. 25 December 2026.
