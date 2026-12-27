# Side-Effects Review — Group: one lucky retry opens no notice, and a cut-off correction check is made later

**Version / slug:** `group-lucky-retry-and-later-check`

**Change class:** correction — corrects: observed: in December 2026 every test file that passed on its second try opened a notice of its own, and these notices stayed open because nobody works on a single one; a count over the month up to 27 December 2026 found messages of the owner that the check for corrections never read, because it gave up on time or the server stopped — surface: the notices of the local test line and the check that looks for corrections in what the owner writes

1. **Harm, one per member:** (1) Each file that once passed on its second try opened a notice of its own. Nobody works on such a single notice, so they pile up and hide the ones that matter. (2) A count over the month up to 27 December 2026 found messages of the owner that the check for corrections never read. Most of them because the check gave up on time, the others because the server stopped in the middle. A correction in such a message was not learned.
2. **Smallest change:** (1) Only removal: the first notice for each file and the list that remembered which file already had one. LIVE: on with the installation. (2) The check looks back once when the learning part is connected after a start, and once after each new message it has read. LIVE: on with the installation, where the check for corrections is on.
3. **Left out:** (1) The count for each file, the notice at three such passes in seven days, the names in the run record, the rule when a second try is allowed, and the separate notice when a repeated second try prevents the reuse of a result. (2) The question to the model, the limit from which something counts as a correction, and the daily limit stay as they are. Messages older than two days are not read later.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One pass on a second try is counted and opens no notice | group-lucky-retry-and-later-check.md | upgrades/side-effects/lucky-retry-and-later-check.eli16.md |
| A correction is not lost because its check was cut off | group-lucky-retry-and-later-check.md | upgrades/side-effects/lucky-retry-and-later-check.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one stops a separate notice for a test that passed on its second try, and one reads messages later whose check for corrections was cut off, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the second try a revert does. For the later check a revert does.

## Side-effects questions

1. **Over-block:** A message whose sender the store cannot show is not read later, although it may be from the owner.
2. **Under-block:** A test that stumbles less than three times in seven days is only seen by someone who looks at the count. A message older than two days stays unread, and so does one whose check failed three times. Without a restart and without a new message there is no second try.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody decides more or less than before about a test. The later check reads a stored message only if the store shows that the owner wrote it; a finding goes the same way as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. What counts as green or red and which test may have a second try stay as they are; GET /local-verify/status shows flakyFiles as before. The later check shares the daily limit and the limit of two checks at once with the ordinary one, and a second pass does not start while one runs.
6. **External surfaces:** Fewer notices named local-verify:flaky; notices that are open already stay open; The log of the correction check names the message in a line about a failed call.
7. **Multi-machine posture:** Only the machine that leads the test line counts and raises notices, as before. Each machine reads later only what it received itself; messages taken over from another machine are left out.
8. **Rollback cost:** revert the commit, or one member's files. The first notices come again; the count kept meanwhile is read as before. The log keeps its lines, and older code reads them without the new number.

## Framework generality

The test line runs in the server and is the same for claude-code, codex-cli, gemini-cli and any other framework. The check reads what the owner writes, before any session, and is the same for claude-code, codex-cli, gemini-cli or another framework.

## Self-action

unbounded-self-action: no timer or job is added; a missed check is made after a start or after a new message, at most three tries for one message.

## Tests

- The second try: joined with main, all 1359 cases of the 11 named files pass, all unit, none skipped. Without the change exactly the two planned cases fail.
- The later check: joined with main, all 2355 cases of the 125 named files pass; ten more are switched off in main itself. Without the change exactly the four planned cases fail.

## 6b. Operator-surface quality

No page changes with the second try. No page changes with the later check.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer; a check that was cut off is tried again, at most three times for one message, five messages in one pass, within two days and the daily limit. There is one notice less. The later check has no clock: a start or a new message begins it, at most five messages in one pass and three tries for one message.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Three places raise a notice about a second try; two mean a repeated problem, and only the third fired at the first lucky pass. The store already knew who wrote a message, but nothing looked back at messages without a finished check.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the second try; one run for the later check), every run completed; every point is answered in the member's record: two possible points for the second try, both answered in the record, six possible points for the later check, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A test that passes on its second try once no longer opens a notice of its own

- **Harm:** each file that once passed on its second try opened a notice of its own. Nobody works on such a single notice, so they pile up and hide the ones that matter.
- **Smallest change:** only removal: the first notice for each file and the list that remembered which file already had one.
- **Left out on purpose:** the count for each file, the notice at three such passes in seven days, the names in the run record, the rule when a second try is allowed, and the separate notice when a repeated second try prevents the reuse of a result.

### Summary of the change

noteFlaky no longer raises the notice at the first pass on a second try, and the set flakySignalled that kept it to one for each file goes. The notice at three passes in seven days and the one from reportEqualTreeRepeatRetry are unchanged.

### Decision-point inventory

None is added. One is removed: whether a file already had its first notice.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

A weak test that fails rarely is not brought to anybody. The count keeps it visible, and the third pass within a week raises the notice.

### 3. Level-of-abstraction fit

Simplest sound route: the test line that sees the second try keeps the count and decides about the notice.

### Framework generality

the same on all frameworks. The test line runs in the server.

### 4. Signal and authority

None. Which test may have a second try, and what counts as green or red, are unchanged. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. Every step is decided by code.

### 5. Interactions

The list of tests known to be unreliable reads the count, not the notice, so it works as before.

### 6. External surfaces

Fewer notices named local-verify:flaky. GET /local-verify/status shows flakyFiles as before. Notices that are open already stay open.

### 7. Multi-machine posture

Only the machine that leads the test line counts and raises notices, as before. Helper machines are not affected.

### 8. Rollback cost

Revert the commit and install. The count kept meanwhile is read as before.

### Conclusion

One lucky second try is a number. Three in a week are a notice. Nothing was measured for this record. The reason is the pile of open notices that nobody worked on one by one.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/localVerify/mainHealth.test.ts. Nothing was measured for this record. The reason is the pile of open notices that nobody worked on one by one.

### Seen before

- **Searched:** every place that raises a notice about a test that passed on a second try, its readers, the tests and the two design pages.
- **Found:** three places raise one. Two of them mean a repeated problem; only the third fired at the first lucky pass.
- **Differs:** nothing replaces it. The count that the first notice carried is kept and shown as before.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **Is a test that failed once and then passed left without an owner?** Such a pass is allowed only within limits that stay as they are: a few files, alone, and never when the change touched the test or the code it uses, apart from the one exception described in the design. It is written into the record of the run by name and counted for the file. What goes is only the separate notice at the first time. That notice did not bring a repair either: they stayed open. A test that needs its second try three times in seven days still raises one, and that is the point where a repair is asked for.
- **Is three in seven days the right limit?** The number is not new, and this change does not touch it. It existed beside the first notice and has marked a repeated weakness since then. Two stumbles in one week can still be seen by name and date in the state of the test line. Whether a failure is real is not decided by this number at all: a test that fails twice stops the change, however important it is.

### Second-pass review

**Reviewer:** No Security Stalls. They did not build the change.

**Verdict:** PASS on the code and on the four design pages, on 27 December 2026.

1. Only the first notice for each file goes. The count, the notice at three passes in seven days and the notice for a refused reuse stay.
2. Nothing changes in which test may have a second try, or in what counts as passed.
3. The two changed cases say what the program now does, and both fail on the state before.
4. The checksum of the related work in one design page was renewed with its text; the test that reads such pages is in the list.

Tier 1. Runtime file: src/localVerify/LocalVerifyService.ts. Test file: tests/unit/localVerify/mainHealth.test.ts.

- **Harm removed.** Each file that once passed on its second try opened a notice of its own. Nobody works on such a single notice, so they pile up and hide the ones that matter.
- **Smallest change.** Only removal: the first notice for each file and the list that remembered which file already had one.
- **Left out on purpose.** The count for each file, the notice at three such passes in seven days, the names in the run record, the rule when a second try is allowed, and the separate notice when a repeated second try prevents the reuse of a result.
- **Over-block and under-block.** A test that stumbles less than three times in seven days is only seen by someone who looks at the count.
- **Failure.** If the count cannot be written, the test run goes on as before, and the result of the run does not depend on it.
- **Does the server wait?** No. There is one notice less.
- **Layer and authority.** None. Which test may have a second try, and what counts as green or red, are unchanged. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads the test line counts and raises notices, as before. Helper machines are not affected.
- **External surfaces.** Fewer notices named local-verify:flaky. GET /local-verify/status shows flakyFiles as before. Notices that are open already stay open.
- **Rollback.** Revert the commit and install. The count kept meanwhile is read as before.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that raises a notice about a test that passed on a second try, its readers, the tests and the two design pages.
- **Found:** three places raise one. Two of them mean a repeated problem; only the third fired at the first lucky pass.
- **Differs:** nothing replaces it. The count that the first notice carried is kept and shown as before.

### Constitution check

One completed run, 113 standards, two possible points, both answered here. Neither changed the code.

- **Is a test that failed once and then passed left without an owner?** Such a pass is allowed only within limits that stay as they are: a few files, alone, and never when the change touched the test or the code it uses, apart from the one exception described in the design. It is written into the record of the run by name and counted for the file. What goes is only the separate notice at the first time. That notice did not bring a repair either: they stayed open. A test that needs its second try three times in seven days still raises one, and that is the point where a repair is asked for.
- **Is three in seven days the right limit?** The number is not new, and this change does not touch it. It existed beside the first notice and has marked a repeated weakness since then. Two stumbles in one week can still be seen by name and date in the state of the test line. Whether a failure is real is not decided by this number at all: a test that fails twice stops the change, however important it is.

### Framework generality

the same on all frameworks. The test line runs in the server.

## Member: A message whose correction check was cut off is read later

- **Harm:** a count over the month up to 27 December 2026 found messages of the owner that the check for corrections never read. Most of them because the check gave up on time, the others because the server stopped in the middle and left no line. A correction in such a message was not learned.
- **Smallest change:** the check looks back once when the learning part is connected after a start, and once after each new message it has read. It asks the same question about the messages it missed.
- **Left out on purpose:** the question to the model, the limit from which something counts as a correction, and the daily limit stay as they are. Older messages than two days are not read later.

### Summary of the change

JevCorrectionShadow finds messages of the owner without a finished check in the topic memory and checks them, up to five in one pass.

### Decision-point inventory

One, by fixed rules: was this message of the owner checked, or tried three times? The question to the model and its limit are the same as before.

### 1. Over-block

A message whose sender the store cannot show is not read later, although it may be from the owner.

### 2. Under-block

A message older than two days stays unread. So does one whose check failed three times, and one from the app where the store does not know whether it was forwarded.

### 3. Level-of-abstraction fit

Simplest sound route: the check itself, which knows what it has finished.

### Framework generality

The check reads what the owner writes, before any session. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The check gets no new right. It reads a stored message only if the store shows that the owner wrote it. A finding goes the same way as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The question to the model does not change. It can be asked again for a message that has no finished check: at most three failed tries for one message, five messages in one pass, all inside the daily limit that exists.

### 5. Interactions

The same daily limit and the same limit of two checks at once count for both kinds. A second pass does not start while one runs. The learning part gets the finding with the text and the number of that message.

### 6. External surfaces

The log of the check names the message in a line about a failed call. No page changes.

### 7. Multi-machine posture

Each machine reads later only what it received itself. Messages taken over from another machine are left out.

### 8. Rollback cost

Revert the commit. The log keeps its lines; older code reads them without the new number.

### Conclusion

A check that was cut off is made up for, within two days and within the same limits. The cases use invented messages and a temporary store.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most five messages in one pass and three tries for one message. There is no list and no timer that could grow.

### Evidence pointers

tests/unit/jev-correction-shadow.test.ts. The cases use invented messages and a temporary store.

### Seen before

- **Searched:** the check, its log, the store of messages, and earlier changes.
- **Found:** the store already knows who wrote a message and what stood before it. No new list and no timer is needed.
- **Not a repeat:** main drops such a message for good; four new cases show it.
- **Honest limit:** without a restart and without a new message there is no second try. A new message is checked before an older one that was missed; if both speak of the same wish, the older one is noted later. This was never seen.

### Constitution check

One completed run, 113 standards, six possible points, answered here; one sentence of the record was changed, the code stays.

- **Two days and three tries are chosen limits.** They are. They keep a long failure from asking for ever, and a correction from days ago can already be settled in the conversation. What lies outside is said in the record.
- **Five in one pass, two at once and the daily limit are chosen as well.** The last two are the limits of today and are not touched. Five keeps a pass short; the next message starts the next pass, so a sixth one waits and is not lost.
- **Without a restart and without a new message nothing is read later.** True, and said as an honest limit. A timer would be one more part that runs all the time; where messages come, the next one is enough.
- **Messages taken over from another machine are left out.** The store cannot show for them that the owner wrote them. The machine that received a message has its proof and reads it later itself.
- **Does the repeated work come to an end when the failure stays?** Yes: three tries for one message, two days, and the daily limit. New messages add to it only one by one.
- **The record promised to look for older corrections noted after newer ones, without naming who does it.** Right. The promise is taken out; the limit itself stays in the record.

### Second-pass review

**Reviewer:** No Security Stalls (the code) and Jev (the meaning), two sessions that did not write the change, read it on 27 December 2026.

**Verdict:** PASS, by both

1. Only the owner's own words are read: the sender must be the owner, and forwarded, imported and relayed messages stay out.
2. At most five messages in a pass, one after the other, only from the last two days. Three tries are counted from the log, also over restarts. The daily limit and the limit of two at once are the old ones.
3. A new message that arrives during a pass is asked once.
4. Noted, not held: a new message is checked before an older one that was missed. If both speak of the same wish, the older one is noted later. It was never seen.

Tier 1. Runtime file: src/core/JevCorrectionShadow.ts, src/memory/TopicMemory.ts, src/commands/server.ts. Test file: tests/unit/jev-correction-shadow.test.ts.

- **Harm removed.** A count over the month up to 27 December 2026 found messages of the owner that the check for corrections never read. Most of them because the check gave up on time, the others because the server stopped in the middle and left no line. A correction in such a message was not learned.
- **Smallest change.** The check looks back once when the learning part is connected after a start, and once after each new message it has read. It asks the same question about the messages it missed.
- **Left out on purpose.** The question to the model, the limit from which something counts as a correction, and the daily limit stay as they are. Older messages than two days are not read later.
- **Over-block and under-block.** Over-block: a message whose sender the store cannot show is not read later. Under-block: a message older than two days stays unread.
- **Failure.** If the log cannot be read, nothing is asked in this round, so no message is asked twice by mistake. If the log cannot be written, a message can be asked again, up to the daily limit. The message itself is stored and answered as always; this check never stands in its way.
- **Does the server wait?** No.
- **Layer and authority.** The check gets no new right. It reads a stored message only if the store shows that the owner wrote it. A finding goes the same way as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads later only what it received itself. Messages taken over from another machine are left out.
- **External surfaces.** The log of the check names the message in a line about a failed call. No page changes.
- **Rollback.** Revert the commit. The log keeps its lines; older code reads them without the new number.
- LIVE: on with the installation, where the check for corrections is on.

### Seen before

- **Searched:** the check, its log, the store of messages, and earlier changes.
- **Found:** the store already knows who wrote a message and what stood before it. No new list and no timer is needed.
- **Not a repeat:** main drops such a message for good; four new cases show it.
- **Honest limit:** without a restart and without a new message there is no second try. A new message is checked before an older one that was missed; if both speak of the same wish, the older one is noted later. This was never seen.

### Constitution check

One completed run, 113 standards, six possible points, answered here; one sentence of the record was changed, the code stays.

- **Two days and three tries are chosen limits.** They are. They keep a long failure from asking for ever, and a correction from days ago can already be settled in the conversation. What lies outside is said in the record.
- **Five in one pass, two at once and the daily limit are chosen as well.** The last two are the limits of today and are not touched. Five keeps a pass short; the next message starts the next pass, so a sixth one waits and is not lost.
- **Without a restart and without a new message nothing is read later.** True, and said as an honest limit. A timer would be one more part that runs all the time; where messages come, the next one is enough.
- **Messages taken over from another machine are left out.** The store cannot show for them that the owner wrote them. The machine that received a message has its proof and reads it later itself.
- **Does the repeated work come to an end when the failure stays?** Yes: three tries for one message, two days, and the daily limit. New messages add to it only one by one.
- **The record promised to look for older corrections noted after newer ones, without naming who does it.** Right. The promise is taken out; the limit itself stays in the record.

### Framework generality

The check reads what the owner writes, before any session. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.
