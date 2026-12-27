# Side-Effects Review — Group: a filed report no longer reads as sent and a test waits for a slow disk

**Version / slug:** `group-honest-reports-and-a-patient-test`

**Change class:** correction — corrects: observed: since 4 December 2026 ten reports of one regular review in a row were only filed, and the script called each of them sent; on 27 December 2026 a test run of a change was red with "expected null to be 6", although that change had no part in it — surface: the line an agent reads after it handed over a report and one test of the health page

1. **Harm, one per member:** (1) An agent can believe a report arrived that nobody got: when an automated report is kept in the notification feed, the script that sent it still said "Sent". Since 4 December 2026 that happened to ten reports of one regular review in a row. (2) A test run of a change was red although that change had no part in it. Seen once, on 27 December 2026: "expected null to be 6".
2. **Smallest change:** (1) The server already says in its answer that the report was only filed. The script now reads that and prints "FILED, NOT DELIVERED" with the reason; six lines in the script and one in the list of its older versions. LIVE: on with the installation. (2) One wait in one test file may last 30 seconds instead of 10. It ends at once when the value is there. LIVE: nothing to switch on, test code only.
3. **Left out:** (1) Which reports are kept quiet does not change, and nothing more is delivered than before. Reports that were called sent in the past stay as they are. (2) The health page itself: giving up a slow read is right there. A neighbouring test file has shorter waits on the same value; no failure of it is on record.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A filed report is called filed, not sent | group-honest-reports-and-a-patient-test.md | upgrades/side-effects/honest-reports-and-a-patient-test.eli16.md |
| One test waits long enough for a slow disk | group-honest-reports-and-a-patient-test.md | upgrades/side-effects/honest-reports-and-a-patient-test.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the reply script say when a report was only filed and one lets a test wait long enough for a slow disk, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the filed report a revert does. For the test a revert does.

## Side-effects questions

1. **Over-block:** A message that did arrive could be called filed only if the server answered so, and it gives that answer only before a message number exists.
2. **Under-block:** A report whose answer is lost on the way is still reported as unknown, as before. If the value never comes for another reason, the test still fails, 20 seconds later than before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The script repeats what the server decided and decides nothing. No permission is touched by the test. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The script still ends with 0 for a filed report, because filing is what the server is meant to do with it. The case may last 120 seconds in all, so the longer wait fits.
6. **External surfaces:** The reply script prints one new line after a report that was only filed.
7. **Multi-machine posture:** The script prints what the server of its own machine answers; a machine with the old script keeps saying “Sent” until its next update. The test code runs on the machine that tests.
8. **Rollback cost:** revert the commit, or one member's files. The script says “Sent” for a filed report again. The test waits ten seconds again.

## Framework generality

Every agent framework sends through the same script; it does not look at which one runs. The test is the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The filed report: joined with main, 2009 unit cases in 107 files, 429 integration cases in 43 files and 415 end-to-end cases in 50 files pass. Without the change exactly the planned cases fail.
- The test of the health page: joined with main, all 212 cases of the 10 named files pass, none skipped. With reads that are slow on purpose the old wait fails in two cases with the words of the red run, and the new wait passes.

## 6b. Operator-surface quality

For the filed report no page changes. For the test no page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The script reads one more field and starts nothing. The longer wait is in a test and ends when the value is there.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The same script once said “Sent” for a repeated message the server had dropped; that was repaired in the same place. The shared helper for waits existed; this test did not use it.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the filed report; one run for the test of the health page), every run completed; every point is answered in the member's record: two possible points for the filed report, both answered in the record, no point for the test of the health page.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A report that was only filed no longer reads as sent

- **Harm:** An agent can believe a report arrived that nobody got. When an automated report is kept in the notification feed, the script that sent it still says "Sent". Since 4 December 2026 ten reports of one regular review in a row were only filed, and the script called each of them sent. It came out only when somebody looked for the messages.
- **Smallest change:** The server already says in its answer that the report was only filed. The script now reads that and prints "FILED, NOT DELIVERED" with the reason. Six lines in the script and one in the list of its older versions, so agents that have it already get the new one.
- **Left out on purpose:** Which reports are kept quiet does not change, and nothing more is delivered than before. Reports that were called sent in the past stay as they are. No setting, timer or store.

### Summary of the change

`telegram-reply.sh` reads `recorded: true` in the 200 answer of the reply route and prints that the report was filed and not delivered. The checksum of the script before this change joins the list of earlier versions, so the updater replaces installed copies.

### Decision-point inventory

None. The server has decided; the script reads its field.

### 1. Over-block

A message that did arrive could be called filed. That needs the server to answer `recorded: true` for a message it sent, and it gives that answer only before a message number exists. The check asks for exactly `true`, as the one for repeated messages above it does.

### 2. Under-block

A report whose answer is lost on the way is still reported as unknown, as before. Reports that were called sent earlier stay as they are. The scripts for the other channels are untouched, because their routes do not file reports.

### 3. Level-of-abstraction fit

Simplest sound route: the false word is printed in one place, and the true one already stands in the answer. A check at the end of every job would only find out later what this line can say at once.

### Framework generality

Every agent framework sends through the same script; it does not look at which one runs.

### 4. Signal and authority

The script repeats what the server decided; it decides nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No words are compared and no model is asked.

### 5. Interactions

If the answer cannot be read, the check does not match and the script goes on as before. Nothing is sent twice. Programs that look for "Sent N chars to topic" as proof of delivery no longer find it for a filed report, which is right. One more reader uses the words only as a sign that a session is working, beside others.

### 6. External surfaces

The words an agent reads after handing over a report. Nothing is sent to a person, and no route changes.

### 6b. Operator-surface quality

No page and no message to a person changes.

### 7. Multi-machine posture

The script runs on the machine of the session and prints what the server of that machine answers. Machines with the old script keep saying "Sent" until their next update.

### 8. Rollback cost

Revert the commit and add the checksum of this version to the list. No stored data. LIVE: on with the installation.

### Conclusion

A filed report is called filed. One case in the existing test of this script runs the real script against the answer the server gives for a filed report: it ends with 0, says "FILED, NOT DELIVERED" and does not say "Sent". On the old code exactly this case fails. The cases beside it show that a real sending still reads as sent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/telegram-reply-suppressed-duplicate.test.ts. One case in the existing test of this script runs the real script against the answer the server gives for a filed report: it ends with 0, says "FILED, NOT DELIVERED" and does not say "Sent". On the old code exactly this case fails. The cases beside it show that a real sending still reads as sent.

### Seen before

- **Searched:** our records, the pull requests and the readers of the line "Sent N chars".
- **Found:** the same script once said "Sent" for a repeated message the server had dropped. That was repaired in the same place and in the same way. Filed reports were not known then.
- **Changed:** the existing branch and its existing test file. Nothing stands beside it.

### Constitution check

One run, two points. The code stays; both stand here now.

- **Verify the state, not its symbol (an answer of 200 that cannot be read still reads as sent):** true, and it was so before. No such answer has been seen; the server that writes it is on the same machine. This change makes the one known false word true and does not widen the case.
- **A refusal stays a refusal (the script ends with 0 for a filed report):** filing is no refusal. The server did what it is meant to do with an automated report. An error would end a job that worked and invite a second sending, which would only be filed again. A repeated message the server dropped still ends with 1.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026.

- The server answers with this field before any message number exists, so a message that was really sent never carries it, and a report that is let through still reads "Sent".
- The checksum added to the list is that of the script on the base, so installed copies are replaced.
- The other readers of the old words were followed: the two that ask for proof of delivery now count a filed report as not delivered, which is right.
- Ending with 0 is right: the server did what it was meant to do, and an error would invite a second sending.

Tier 1. Runtime files: src/templates/scripts/telegram-reply.sh, src/core/PostUpdateMigrator.ts. Test file: tests/unit/telegram-reply-suppressed-duplicate.test.ts.

- **Harm removed.** An agent can believe a report arrived that nobody got. When an automated report is kept in the notification feed, the script that sent it still says "Sent". Since 4 December 2026 ten reports of one regular review in a row were only filed, and the script called each of them sent. It came out only when somebody looked for the messages.
- **Smallest change.** The server already says in its answer that the report was only filed. The script now reads that and prints "FILED, NOT DELIVERED" with the reason. Six lines in the script and one in the list of its older versions, so agents that have it already get the new one.
- **Left out on purpose.** Which reports are kept quiet does not change, and nothing more is delivered than before. Reports that were called sent in the past stay as they are. No setting, timer or store.
- **Over-block.** A message that did arrive could be called filed. That needs the server to answer `recorded: true` for a message it sent, and it gives that answer only before a message number exists. The check asks for exactly `true`, as the one for repeated messages above it does.
- **Under-block.** A report whose answer is lost on the way is still reported as unknown, as before. Reports that were called sent earlier stay as they are. The scripts for the other channels are untouched, because their routes do not file reports.
- **Failure.** If the answer cannot be read, the check does not match and the script goes on as before. Nothing is sent twice.
- **Does the server wait?** No. Nothing is read or asked.
- **Layer and authority.** The script repeats what the server decided; it decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The script runs on the machine of the session and prints what the server of that machine answers. Machines with the old script keep saying "Sent" until their next update.
- **External surfaces.** The words an agent reads after handing over a report. Nothing is sent to a person, and no route changes.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** our records, the pull requests and the readers of the line "Sent N chars".
- **Found:** the same script once said "Sent" for a repeated message the server had dropped. That was repaired in the same place and in the same way. Filed reports were not known then.
- **Changed:** the existing branch and its existing test file. Nothing stands beside it.

### Constitution check

One run, two points. The code stays; both stand here now.

- **Verify the state, not its symbol (an answer of 200 that cannot be read still reads as sent):** true, and it was so before. No such answer has been seen; the server that writes it is on the same machine. This change makes the one known false word true and does not widen the case.
- **A refusal stays a refusal (the script ends with 0 for a filed report):** filing is no refusal. The server did what it is meant to do with an automated report. An error would end a job that worked and invite a second sending, which would only be filed again. A repeated message the server dropped still ends with 1.

### Framework generality

Every agent framework sends through the same script; it does not look at which one runs.

## Member: A test of the health page waits for more than two samples

### Three questions

1. **Harm removed, and how often:** a test run of a change was red although that change had no part in it. Seen once, on 27 December 2026 at about 08:25: "expected null to be 6".
2. **Smallest change:** one wait in one test file may last 30 seconds instead of 10. It ends at once when the value is there.
3. **Left out on purpose:** any change of the health page: giving up a slow read is right there. A neighbouring test file has waits of 1 second on the same value; no failure of it is on record, so it stays as it is.

### What is known and what is inferred

- Known: the health page gives up a read of a job's state after 1 second and takes the next sample 5 seconds after the last one. So 10 seconds hold two samples.
- Known: with reads that are slow on purpose, the old wait fails with the same words as in the red run, and the new wait passes.
- Not measured: that the reads of that run were slow. The run kept no times. It is the likely cause, not a proven one.

### What changes

- `tests/e2e/job-failure-owner-alive.test.ts`: the wait for the first value of the health page uses the shared helper `waitDeadlineMs(10_000)`, up to 30 seconds.

### 1. Over-block

None.

### 2. Under-block

If the value never comes for another reason, the case still fails, 20 seconds later than before.

### 3. Level-of-abstraction fit

In the one test that waits too briefly, with the helper the tests already share.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

A case may last 120 seconds in all, so the longer wait fits.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: two slow disk reads in a row do not fail this test. A second attempt of the whole test is out: it would hide a value that never comes. Failure prevented: a red run for a change that is not the cause. Guard: with planted slow reads the old wait is red and the new one green.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the end-to-end and integration tests for waits on the same value
- **Found:** the shared helper for waits under load; one neighbouring file with short waits and no failure on record
- **Differs:** nothing new is built.

### Constitution check

The constitution check was run once on 27 December 2026, at 08:36, on the complete text. It completed and named no point.

### Second-pass review

**Reviewer:** No Security Stalls (non-author) read the code on 27 December 2026. VERDICT: PASS. The reason is right: a read of a job's state is given up after 1 s and sampled again only 5 s later, so 10 s hold two samples. No assertion is weaker: a value that never comes still fails, only later. Its first question was whether a part can go: no, it is one line and its reason. It asked that this paper says plainly what was not measured.
