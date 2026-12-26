# Side-Effects Review — Group: the hourly usage copy no longer stops the server, old requests stand apart in the daily summary, and a project row shows that it opens

**Version / slug:** `group-usage-copy-beside-the-server-and-rows-that-show-they-open`

**Change class:** correction — corrects: observed: on 26 December 2026 two of the six paired fixtures of the project replay had opposite results before and after midnight, with the same total; on 26 December 2026 the server stood still once an hour, for 4.5 and 4.0 seconds, while it copied its usage record on its main thread; on 26 December 2026 the daily summary for the owner listed requests rescued from old messages as not started, although nothing had been verified about them; on 26 December 2026, on release 1.3.2645, the list of projects on the Work page showed two cut-off lines of an internal report in its rows, and nothing showed that a row can be opened — surface: the test that compares two ways of noticing a quiet project and every request that arrives while the usage record is copied and the daily summary for the owner and the list of projects on the Work page

1. **Harm, one per member:** (1) Two of six fixtures of a test gave another result between midnight and 05:59 Pacific than during the day, and also on a computer set to another time zone. One went from right to wrong while the other went from wrong to right, so the total stayed the same and hid it. Seen on 26 December 2026. (2) Once an hour the server makes a small backup copy of its usage record. It did this on its main thread and answered nothing meanwhile. On 26 December 2026 two copies in a row held it for 4.5 and 4.0 seconds. (3) The daily summary tells the owner which requests are not done. Requests rescued from old messages stood there as not started, although no result had been verified for them, and pushed the open requests of today down. Read in the summary of 26 December 2026. (4) A closed project row showed the first two lines of an internal report, cut off in the middle, and nothing showed that the row can be opened to read the rest. Seen on the installed page on 26 December 2026.
2. **Smallest change:** (1) The fixture says when its screen was read, and the comparison uses that time instead of the clock of the computer. (2) The copy is made by a worker, opened like the one that already reads for the same record. Same file, same contents, same rhythm. (3) Requests that come only from old messages, are open or unknown and have no measured result get their own part with one sentence. The rule that says what counts as old exists already. (4) The closed row keeps the name, the state, what it needs from the person and why it stopped. The report stands once, in full, in the opened row, and a small arrow shows the way.
3. **Left out:** (1) The labels, the scoring, the compared script and all program code are unchanged. No expected result was changed to fit. (2) How often the copy is made and what it holds stay the same. No timer ends a slow copy. (3) No request changes its state, nothing is closed or sent, and the full list stays as it is. (4) The words of the state, the buttons and links, the keyboard, and everything the server sends.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each made-up screen carries the time at which it was read, and six cases check every fixture by name | group-usage-copy-beside-the-server-and-rows-that-show-they-open.md | upgrades/side-effects/usage-copy-beside-the-server-and-rows-that-show-they-open.eli16.md |
| A worker with its own read-only connection makes the copy; the server goes on answering | group-usage-copy-beside-the-server-and-rows-that-show-they-open.md | upgrades/side-effects/usage-copy-beside-the-server-and-rows-that-show-they-open.eli16.md |
| They no longer stand among the most important things not done | group-usage-copy-beside-the-server-and-rows-that-show-they-open.md | upgrades/side-effects/usage-copy-beside-the-server-and-rows-that-show-they-open.eli16.md |
| The latest report stands inside the opened row, in full, and no longer cut off on the closed one | group-usage-copy-beside-the-server-and-rows-that-show-they-open.md | upgrades/side-effects/usage-copy-beside-the-server-and-rows-that-show-they-open.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was measured on a running server, read in a daily summary, seen on the installed page or in the results of a test, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** An old request that really is still open stands lower on the page until somebody checks it or it is mentioned again.
2. **Under-block:** The stand-in for the older script has only its rule for a stated time. Whether the script itself still behaves this way is shown only where the script is present. A very slow copy is reported and not ended. A request that a newer message takes up again keeps the words of its recorded state. A person who only looks at the closed list no longer reads that a report was not confirmed; the state beside the name still says how the project stands, and one tap shows the report.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The rest of the replay already runs on a made-up clock. The import of the copy after a loss reads the file as before, and the backup names the same file. The rule for old requests was used so far only to keep them from causing messages; it does not change. The page shows what it has already read; it asks the server for nothing more.
6. **External surfaces:** nothing outside the tests; nothing new is shown; requests are answered during the copy; the daily summary has one new part; the rows of the project list on the Work page.
7. **Multi-machine posture:** machine-local by design: each computer copies its own usage record; the daily summary is written by the computer that reads the requests, as before; the project page shows what it has already read, to the owner only, as before; the test gives the same results on a computer in any time zone.
8. **Rollback cost:** revert the commit, or one member's files. No migration; the copy has the same form as before.

## Framework generality

The usage record holds the work of claude-code, codex-cli and gemini-cli alike, and its copy does not depend on the engine; the daily summary is built by the server, the project list runs in the browser of the person, and one change is in a test only.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The paired replay: six new cases set the clock just before midnight, just after it and at noon, in two time zones. Two of them fail without the change, and all pass with it. The file also passes with the older script itself.
- The three new cases fail without the change and pass with it: the copy is made while the calling thread does nothing else, a failed copy is reported and leaves the last good one in place, and no second copy starts beside a running one. All tests naming the usage record passed; one older case kept its record only in memory and now uses a file, as the server does.
- The summary, with invented requests: an old request without a result leaves the main list and appears once in the new part; without the change it stands in the main list as not started.
- The page with invented projects: a row with only a report shows none of it closed and has it once, in full, when opened; every row carries one arrow that turns and is not read aloud. Both cases fail without the change. A third passes before and after: the keyboard opens the row and it stays open when the page reads again.

## 6b. Operator-surface quality

No new button. New in the daily summary are the heading and the one sentence of the part for older requests, and on a project row an arrow.

## 6c. Delight the user

The agent goes on answering while its usage record is copied once an hour, the daily summary starts with what is really open, a project row shows where the rest is, and a test gives the same single results at any hour.

Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-390.png
After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-390.png
Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-1280.png
After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-1280.png
Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-390.png
After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-390.png
Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-1280.png
After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The hourly copy keeps its rhythm, and no second one starts while one is running.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, all four runs completed; every point is answered in the member's record: one run for the paired replay, 113 standards, one possible point, answered in the record, one run for the usage copy, 113 standards, four possible points, two of them changed and two answered in the record, one run for the summary, 113 standards, two possible points, answered in the record, one run for the project rows, 113 standards, two possible points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built none of these changes, all eight opened):** upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-390.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-1280.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-390.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-1280.png show the closed rows with lines of a report and without a sign that they open; upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-390.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-1280.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-390.png, upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-1280.png show the arrow, the closed rows without a report, the reasons of the waiting and the stopped row still in place, and the whole report once in the opened row.

## Member: The paired project replay gives the same single results at any hour

- **Harm:** two of six paired fixtures of a test gave another result between midnight and 05:59 Pacific than during the day, and also on a computer set to another time zone. One went from right to wrong while the other went from wrong to right, so the total stayed the same and hid it (seen on 26 December 2026).
- **Smallest change:** the fixture says when its screen was read, at noon Pacific, and the probe uses that time and that time zone instead of the clock of the computer.
- **Left out on purpose:** the labels, the scoring, the compared script and all program code. No case was dropped and no expected result was changed to fit.

### Summary of the change

tests/replay/momentum/stopgap_probe.py: the part for the paired fixtures takes the time from its input and sets the time zone to Pacific. tests/replay/momentum/world.ts: one constant for that time and one function that asks the probe. tests/unit/momentum-replay.test.ts: uses the function, and six new cases check the fixtures by name. Tests only.

### Decision-point inventory

None added.

### 1. Over-block

None. The checks are the same.

### 2. Under-block

The stand-in has only the rule for a stated time. Whether the script itself still behaves this way is shown only in a run where the script is present.

### 3. Level-of-abstraction fit

Simplest sound route: the fixture, because it is the fixture that left out the time. The script is right to read the clock in daily use.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Only test files change.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other parts of the probe do not use the new time. The rest of the replay keeps its made-up clock.

### 6. External surfaces

None for an owner.

### 7. Multi-machine posture

Nothing changes on any machine of an owner. The test now gives the same results on a computer in any time zone.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The test proves the same as before, now at any hour. The compared script accepts a stated time only later on the same day and at most 18 hours ahead. A checkpoint at 11:59 pm therefore counts from 05:59 until midnight. With the old probe, two of the six new cases fail: just after midnight Pacific on a computer set to Pacific time, and at noon Pacific on one set to Tokyo time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new entry in any file.

### Evidence pointers

tests/unit/momentum-replay.test.ts, with the other tests that use the same made-up world. The compared script accepts a stated time only later on the same day and at most 18 hours ahead. A checkpoint at 11:59 pm therefore counts from 05:59 until midnight. With the old probe, two of the six new cases fail: just after midnight Pacific on a computer set to Pacific time, and at noon Pacific on one set to Tokyo time.

### Seen before

- **Searched:** every use of the probe and of the paired fixtures, and earlier changes of both, on main of 26 December 2026.
- **Found:** the paired fixtures came with the replay in November 2026, and the probe read the real time from the beginning. Nothing else calls this part of the probe.
- **Differs:** the rest of the replay already runs on a made-up clock. Only this comparison asked the computer.

### Constitution check

One completed run, 113 standards, one possible point, answered here. No code changed.

- **The compared script accepts only a time later on the same day and at most 18 hours ahead.** That is a rule of the older script, and this change does not touch the script. The test only describes the rule, because it explains why two results depended on the hour. The comparison exists to show where the older script decides worse; one of the two fixtures shows exactly such a case and keeps its label.

### Second-pass review

**Reviewer:** Project Momentum, a session that did not write the change. It reported the fault and read the whole difference on 26 December 2026. No Security Stalls reads the package before it is accepted.

**Verdict:** PASS on the meaning.

1. At noon Pacific the older script leaves both fixtures with a stated checkpoint alone. That is right for the third and wrong for the fourth, as their unchanged labels say.
2. All six single expectations fit the unchanged labels and rules.
3. The run with the script itself, which the reviewer asked for, passed all 119 cases of the file with none skipped.

Tier 1. Runtime file: none; only tests/unit/momentum-replay.test.ts, tests/replay/momentum/world.ts and tests/replay/momentum/stopgap_probe.py change. Test file: tests/unit/momentum-replay.test.ts, with the other tests that use the same made-up world.

- **Harm removed.** Two of six paired fixtures of a test gave another result between midnight and 05:59 Pacific than during the day, and also on a computer set to another time zone. One went from right to wrong while the other went from wrong to right, so the total stayed the same and hid it (seen on 26 December 2026).
- **Smallest change.** The fixture says when its screen was read, at noon Pacific, and the probe uses that time and that time zone instead of the clock of the computer.
- **Left out on purpose.** The labels, the scoring, the compared script and all program code. No case was dropped and no expected result was changed to fit.
- **Over-block and under-block.** None. No production code changes.
- **Failure.** If a fixture ever depends on the hour again, the case names the fixture and the hour. If the probe is called without a time, it stops with an error and does not read the clock.
- **Does the server wait?** No. The server is not part of this change.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing changes on any machine of an owner. The test now gives the same results on a computer in any time zone.
- **External surfaces.** None for an owner.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every use of the probe and of the paired fixtures, and earlier changes of both, on main of 26 December 2026.
- **Found:** the paired fixtures came with the replay in November 2026, and the probe read the real time from the beginning. Nothing else calls this part of the probe.
- **Differs:** the rest of the replay already runs on a made-up clock. Only this comparison asked the computer.

### Constitution check

One completed run, 113 standards, one possible point, answered here. No code changed.

- **The compared script accepts only a time later on the same day and at most 18 hours ahead.** That is a rule of the older script, and this change does not touch the script. The test only describes the rule, because it explains why two results depended on the hour. The comparison exists to show where the older script decides worse; one of the two fixtures shows exactly such a case and keeps its label.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. Only test files change.

## Member: The hourly copy of the usage record no longer stops the server

Tier 1. Files: src/monitoring/UsageLedger.ts, src/monitoring/UsageLedgerSnapshot.worker.ts (new), src/monitoring/usageLedgerTick.ts, four tests, docs/specs/unified-usage-ledger.md and its plain overview, upgrades/next/usage-copy-worker.md (release note).

- **Harm removed.** A standstill of more than four seconds every hour. Nothing is answered in that time.
- **Smallest change.** The same copy in a worker, opened the way the record's transcript reader already is. The approved design asked for a worker with a read-only connection; the code had not followed it.
- **Left out on purpose.** Copying less often. No timer ends a slow copy: a cut copy helps nobody, the tick starts no second one and already reports a long wait.

### Review

- **Over-block / under-block.** Nothing is refused or allowed.
- **Same moment.** All tables are read inside one read transaction, so the copy agrees with itself while the server goes on writing. Before, the blocked thread gave the same guarantee.
- **Failure.** The copy goes to a temporary file and is renamed only after the worker says it is written. A failed one is reported by the tick as before, and the last good copy stays. The temporary file now has one fixed name, so what a restart left half written goes at the next copy.
- **While it runs.** The record's own next tick waits for the copy, as it did on the blocked thread. The server's other work does not.
- **Shutdown.** When the ledger closes during a copy, nothing more is written to the closed database.
- **Memory.** Rows are passed one by one instead of being held together; the worker has the limit the transcript reader has.
- **A ledger in memory only.** The worker opens the record as a file, so such a ledger can no longer be copied. No program makes one; the server always uses a file. One older test did and now uses a file.
- **Environment.** The worker gets no environment variables.
- **Signal and authority.** See docs/signal-vs-authority.md. No decision point.
- **Interactions.** The import at start reads the file as before; the backup's list names the same file.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: the copy backs up this machine's own record and is made on each machine.
- **Rollback.** Revert the commit; the file has the same form.

### Seen before

- **Searched:** the record's design, its history, every worker in the source, and the callers and tests of the copy.
- **Found:** the transcript reading of the same record was moved to a worker earlier; the backup snapshot has one of its own.
- **Differs:** the first left the hourly copy where it was, the second copies files, not this record's tables.

### Constitution check

One run on the full text, 113 standards, four findings.

- **Verify the State, Not Its Symbol.** Right, and changed: the test accepted a copy that was only put off. It now holds the calling thread and sees the copy begin all the same.
- **Live-User-Channel Proof Before Done.** Right, and changed: the note no longer promises that the pause is gone. The server's own list of slow calls shows after an installation whether the hourly entry is missing.
- **No Unbounded Loops.** The wait holds only this record's own minute tick, where the same copy used to hold the whole server. The tick reports it after five skipped minutes and every five after.
- **Judgment Within Floors.** The limit does not have to grow with the record, because rows pass one by one and are not kept.

### Framework generality

The copy holds the record of claude-code, codex-cli and gemini-cli work alike; nothing depends on the engine.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The daily summary lists older requests without a verified result in a part of their own

- **Harm:** A daily page tells the owner which of the things asked for are not done. After old messages had been taken into the record, requests from them stood in that list as not started. For most of them the record simply holds no verified result, so the page said something it could not know, and it pushed today's open requests down. Read in the summary of 26 December 2026.
- **Smallest change:** Requests that come only from old messages, are open or unknown, and have no measured result get their own list with their own heading and one sentence. The main list keeps all others.
- **Left out on purpose:** No request changes its state, nothing is closed, nothing is sent, and the full list stays as it is. How a request counts as old is the rule that exists already.

### Summary of the change

summaryMarkdown splits the open owner requests with oldRequests(fold): open or unknown, no measured outcome, all sources old. The rest keeps its order and wording.

### Decision-point inventory

In progress and stalled stay in the main list, because these states rest on something that was read. The sentence speaks of requests and not of messages, because several can come from one message.

### 1. Over-block

A real open request from an old message is easier to overlook. It keeps its link and its place in the full list.

### 2. Under-block

An old request with a measured but outdated result stays in the main list.

### 3. Level-of-abstraction fit

Simplest sound route: The text is corrected where it is written. The record stays as it is.

### Framework generality

A page for the owner says only what was verified. Where nothing was verified it says that.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule for old requests also keeps them from causing messages; that use does not change.

### 6. External surfaces

Only the text of the summary changes. No route, setting or notice.

### 7. Multi-machine posture

The text is written from the record of the computer that keeps it, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The summary separates what is open from what was never verified, in the tests. The next daily summary after the installation is read once before it is shared again. In the tests a request from an old message without a result leaves the main list and appears once under the new heading; without the repair it stands in the main list as not started.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and no action.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. In the tests a request from an old message without a result leaves the main list and appears once under the new heading; without the repair it stands in the main list as not started.

### Seen before

- **Searched:** where the summary is written and how a request from an old message is recognised.
- **Found:** one function for the text, and one rule for old requests, used so far only to keep them from causing messages.
- **Changed:** the text uses the same rule. No second rule was written.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Verify the state, a request that a newer message takes up again:** the main list words it by the state in the record, as it did before this change. The line beside it says what was measured, or that nothing was measured yet. Recency decides only where it stands: what the owner has just asked about again belongs in front.
- **An agent serves a team:** who may read the summary does not change. It is written for the owner of the requests, and requests from confined conversations stay out of both lists. This change only moves lines within that page.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Operations read the code and Project Momentum the wording, both independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The rule for what is old is the one that exists; a newer source makes a request current again.
2. Only open and unknown requests move. In progress and stalled rest on something that was read and stay.
3. A measured result keeps a request in the main list, whatever its age.
4. The first version of the test for both lists would have passed without the repair. It now asks that the old request is not called not started.
5. The sentence says that no verified result exists, not that nobody looked.
6. Limit: a real open request from an old message stands lower on the page until it is checked or mentioned again.
7. After the readings the older list was sorted like the main one and the last sentence got its singular; both were wishes of the readers.

Tier 1. Runtime file: src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** A daily page tells the owner which of the things asked for are not done. After old messages had been taken into the record, requests from them stood in that list as not started. For most of them the record simply holds no verified result, so the page said something it could not know, and it pushed today's open requests down. Read in the summary of 26 December 2026.
- **Smallest change.** Requests that come only from old messages, are open or unknown, and have no measured result get their own list with their own heading and one sentence. The main list keeps all others.
- **Left out on purpose.** No request changes its state, nothing is closed, nothing is sent, and the full list stays as it is. How a request counts as old is the rule that exists already.
- **Over-block and under-block.** An old request that really is still open and matters stands lower on the page until somebody checks it or it is mentioned again.
- **Failure.** If a request has no date or an unreadable one, the existing rule decides as it does elsewhere. The text is built in memory; nothing new can fail.
- **Does the server wait?** Nobody waits. It is one more pass over a list that is already loaded.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The text is written from the record of the computer that keeps it, as before.
- **External surfaces.** Only the text of the summary changes. No route, setting or notice.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** where the summary is written and how a request from an old message is recognised.
- **Found:** one function for the text, and one rule for old requests, used so far only to keep them from causing messages.
- **Changed:** the text uses the same rule. No second rule was written.

### Constitution check

One completed run, 113 standards, two possible points, answered here; the code stays.

- **Verify the state, a request that a newer message takes up again:** the main list words it by the state in the record, as it did before this change. The line beside it says what was measured, or that nothing was measured yet. Recency decides only where it stands: what the owner has just asked about again belongs in front.
- **An agent serves a team:** who may read the summary does not change. It is written for the owner of the requests, and requests from confined conversations stay out of both lists. This change only moves lines within that page.

### Framework generality

A page for the owner says only what was verified. Where nothing was verified it says that.

## Member: A project row on the Work page shows with an arrow that it opens

- **Harm:** on the Work page a project row shows the first two lines of an internal report, cut off in the middle ("Not confirmed: ..."), and nothing shows that the row can be opened to read the rest. Seen on the installed page, release 1.3.2645, on 26 December 2026.
- **Smallest change:** the closed row keeps the name, the state, what it needs from you and why it stopped. The report stands once, in full, in the opened row. A small arrow shows that the row opens.
- **Left out on purpose:** the words of the state, "not checked yet", the buttons and links of the apps, the keyboard, a row that stays open when the page reads again, and everything the server sends.

### Summary of the change

projects.js no longer puts the ordinary report into the closed row and adds one arrow; console.css gives the arrow its place and its turn. Tier 1, the lightest of the review levels: how one list looks, undone by a revert.

### Decision-point inventory

None. The row tells; it decides nothing about a project.

### 1. Over-block

None. Nothing is refused, and the report is one tap away.

### 2. Under-block

The closed row does not say that a report exists. The arrow shows that there is more.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that draws a project row.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change to the words of the state (1362) works on the server; both orders work.

### 6. External surfaces

The rows of the project list on the Work page of the dashboard. No route, request format or stored data changes.

### 6b. Operator-surface quality

One small arrow is added to a row that already opens. No control is moved. The report moves from the closed row into the opened row, where it stands in full. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The list can be read at a glance, and it shows that there is more.

1. Clear visual hierarchy: the name, then the state, then what is needed from you.
2. One obvious next action: a row that needs you says so; every row shows that it opens.
3. Calm spacing and type: rows without a request are two lines instead of four.
4. No internal ids or raw formatting: the words of an internal report no longer stand in the closed row.
5. Polish matched across surfaces: phone and computer show the same rows, and the arrow is the one the page already uses for parts that open.

The pictures show both versions with made-up projects, at 390 by 844 and 1280 by 728 in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone.

The closed list. Phone

- Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-390.png

![Before: The closed list. Phone](shots/a-project-row-shows-that-it-opens/before-closed-390.png)

- After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-390.png

![After: The closed list. Phone](shots/a-project-row-shows-that-it-opens/after-closed-390.png)

The closed list. Computer

- Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-closed-1280.png

![Before: The closed list. Computer](shots/a-project-row-shows-that-it-opens/before-closed-1280.png)

- After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-closed-1280.png

![After: The closed list. Computer](shots/a-project-row-shows-that-it-opens/after-closed-1280.png)

The first row opened. Phone

- Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-390.png

![Before: The first row opened. Phone](shots/a-project-row-shows-that-it-opens/before-open-390.png)

- After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-390.png

![After: The first row opened. Phone](shots/a-project-row-shows-that-it-opens/after-open-390.png)

The first row opened. Computer

- Before: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/before-open-1280.png

![Before: The first row opened. Computer](shots/a-project-row-shows-that-it-opens/before-open-1280.png)

- After: upgrades/side-effects/shots/a-project-row-shows-that-it-opens/after-open-1280.png

![After: The first row opened. Computer](shots/a-project-row-shows-that-it-opens/after-open-1280.png)

### 7. Multi-machine posture

No state. The page shows what it has already read. Who can see it: only the owner, as before. The server gives the names of the projects and their reports to nobody else on a team; every other member gets an empty list. This change asks the server for nothing more, and sharing a conversation does not change it.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The list says what a person needs, and shows where the rest is. The shipped page of both versions in Chrome on 26 December 2026, four made-up projects. Closed, before: two of four rows show two cut-off lines of a report. After: none does; the row that waits for the person and the row that stopped still say why. Opened with the Enter key: the report stands there once, in full. The space bar closes the row. No sideways movement at 390 pixels.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/console-project-rows.test.ts. The shipped page of both versions in Chrome on 26 December 2026, four made-up projects. Closed, before: two of four rows show two cut-off lines of a report. After: none does; the row that waits for the person and the row that stopped still say why. Opened with the Enter key: the report stands there once, in full. The space bar closes the row. No sideways movement at 390 pixels.

### Seen before

- **Searched:** the page and its styles, the paper for the project rows, the tests, open pull requests and waiting changes.
- **Found:** the report was put on the row on purpose, so that a person sees how a project stands (docs/specs/work-door-project-rows.md, whose heading names its origin). The aim stays: the report is moved, not removed, and the row now shows where it is. The arrow is the sign that the page already uses for parts that open.
- **Differs:** the change to the words of the state (1362) is made on the server and shares no file with this one.

### Constitution check

One completed run on 26 December 2026, 113 standards, two possible points, both answered in the text; the code stays.

- **Is a statement credited to the owner without its source?** The first text said so. The sentence is gone. The record now names the paper in which the project rows were designed, and that paper carries its own origin.
- **Who on a team can see it?** The first text did not say. It now does: only the owner, as before (read in workProjectsRoutes.ts). Every other member of a team gets an empty list from the server.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of cff8bd94 on 26 December 2026 (95510fa3 on the present base has the same lines); three files read whole and four of the eight pictures opened. Design Standards (non-author) looked at all eight pictures and approved them as shown. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The arrow is there and turns, and nothing is cut off any more.
2. Asked for by the reviewer, and named in this record: a row that is stalled, drifting or says it is done, and has no line of its own for waiting or stopped, shows only its state word and color when closed. Its reason stands in the opened row.
3. Design Standards: both closed lists keep the request of one project and the stop reason of another, and drop the two routine reports.
4. Not shown by the pictures: in the two long phone pictures the fixed bar at the bottom lies over one row, so they do not prove how the page behaves while it moves. That bar and its place are not changed here.

**Pictures reviewed (Design Standards, all eight; Ladder Operations, the closed pair and the opened row at 390 and the opened row at 1280):** before-closed-390.png, after-closed-390.png, before-closed-1280.png, after-closed-1280.png, before-open-390.png, after-open-390.png, before-open-1280.png and after-open-1280.png.

Tier 1. Runtime file: dashboard/console/projects.js and dashboard/console/console.css. Test file: tests/unit/console-project-rows.test.ts.

- **Harm removed.** On the Work page a project row shows the first two lines of an internal report, cut off in the middle ("Not confirmed: ..."), and nothing shows that the row can be opened to read the rest. Seen on the installed page, release 1.3.2645, on 26 December 2026.
- **Smallest change.** The closed row keeps the name, the state, what it needs from you and why it stopped. The report stands once, in full, in the opened row. A small arrow shows that the row opens.
- **Left out on purpose.** The words of the state, "not checked yet", the buttons and links of the apps, the keyboard, a row that stays open when the page reads again, and everything the server sends.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: a person who only looks at the closed list no longer reads that a report was not confirmed; the state beside the name still says how the project stands, and one tap shows the report. A row that is stalled, drifting or says it is done, and has no line of its own for waiting or stopped, shows only its state word and color when closed; its reason stands in the opened row.
- **Failure.** If the projects cannot be read, the page says so as before.
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page shows what it has already read. Who can see it: only the owner, as before. The server gives the names of the projects and their reports to nobody else on a team; every other member gets an empty list. This change asks the server for nothing more, and sharing a conversation does not change it.
- **External surfaces.** The rows of the project list on the Work page of the dashboard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the page and its styles, the paper for the project rows, the tests, open pull requests and waiting changes.
- **Found:** the report was put on the row on purpose, so that a person sees how a project stands (docs/specs/work-door-project-rows.md, whose heading names its origin). The aim stays: the report is moved, not removed, and the row now shows where it is. The arrow is the sign that the page already uses for parts that open.
- **Differs:** the change to the words of the state (1362) is made on the server and shares no file with this one.

### Constitution check

One completed run on 26 December 2026, 113 standards, two possible points, both answered in the text; the code stays.

- **Is a statement credited to the owner without its source?** The first text said so. The sentence is gone. The record now names the paper in which the project rows were designed, and that paper carries its own origin.
- **Who on a team can see it?** The first text did not say. It now does: only the owner, as before (read in workProjectsRoutes.ts). Every other member of a team gets an empty list from the server.

### Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
