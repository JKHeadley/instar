# Side-Effects Review — Group: start a repair only from an agreed report, and keep work put off open

**Version / slug:** `group-agreed-reports-and-work-put-off`

**Change class:** correction — corrects: observed: the part that repairs problems refuses every report, because it cannot see whether its owner agreed; the agent asked for a yes to a delay with a long list of file names and then called the task finished — surface: the start, the public text and the clean-up of a repair that begins with a report and the reply when the owner puts the rest of a long task off, and the words at its end

1. **Harm, one per member:** (1) Somebody agrees to send a report so that the problem gets repaired, and no repair can ever start from it. (2) The agent could ask a person to confirm a delay with a long list of file names, then describe a task with work put off as finished.
2. **Smallest change:** (1) The repair part reads the list of agreed reports that the sorting already uses and starts from those alone. The words go to one closed-off session and are cleared away with the attempt. Before a repair is published it is compared with the report. LIVE: with the installation; repairs from reports stay off until their own step. (2) While a task is held because work is open, the judge that is already there recognizes the instruction to leave the rest for later. What was open then is noted once in the record of the run. At the end the agent says that the task has ended and that the rest was left for later. LIVE: with the installation, during a held task.
3. **Left out:** (1) Which work the repair part takes is still set by a switch of its own, and its daily limit stays. Joining reports about one problem is not part of this. (2) The approval on the dashboard with its permission check stays. An instruction before the task is held makes no note of its own.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A repair starts only from a report sent with a yes | group-agreed-reports-and-work-put-off.md | upgrades/side-effects/agreed-reports-and-work-put-off.eli16.md |
| Work put off by the owner stays open when a long task ends | group-agreed-reports-and-work-put-off.md | upgrades/side-effects/agreed-reports-and-work-put-off.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small correction of its own, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the agreed reports a revert is enough. For the work put off a revert of the server part and the script together is enough.

## Side-effects questions

1. **Over-block:** A repair is not published when its code needs a word from the report that stands nowhere else in our code, even a harmless one. A request about only a part of the work, a condition or an unclear answer leaves everything open.
2. **Under-block:** Other words for the same thing are not found by the comparison; the session is told to describe the fault from the code alone. If the judge gives no answer in time, nothing is put off and the person has to say it again.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The yes of the owner is asked at each step; nobody gets a new right. Only the verified owner of the conversation, or the owner in the paired app, can put work off; forwarded words do not count. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It reads the list that the sorting of reports keeps, and asks at each step whether the yes still stands. It writes into the run record that is already there; the script at the end of a turn reads the decision from the answer of the server.
6. **External surfaces:** A repair made from a report appears as a public draft in fixed words that names the changed file and nothing of the report; The ordinary reply in the same conversation, and the sentence at the end of the task.
7. **Multi-machine posture:** Only the computer that collects the reports starts repairs, and nothing is copied to another one. For the work put off the computer that receives the message checks the task and writes into its own run record.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the repair part refuses every report again; open drafts hold no words of a report. After a revert the old question with the list of files is back; notes already made stay readable.

## Framework generality

The repair session is the same program as before, and the reviewers of both model families get no word of the report. The work put off is noted by the server the same way for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eighteen planned cases fail. With it all 1373 cases of the 57 near files pass, none skipped.
- Without the change exactly the eight planned cases fail; one of them waits for a decision that the old code never makes and ends at its time limit. With it all 19262 cases of the 166 named files pass, none skipped. The real model gave no answer within 30 seconds in 13 of 113 attempts with invented examples; all 100 answers were the expected ones, and the cause of the late ones was not measured.

## 6b. Operator-surface quality

No page for the agreed reports changes. No page for the work put off changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new timer or job is added. The agreed reports bring no timer; a repair that repeated the report is written once more by a fresh session and then waits. The work put off brings no new timer; the judge has up to thirty seconds as before, and a second copy of the message puts nothing else off.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A repair starts only from a report sent with a yes: 2026-12-30 #5712 "A report its owner agreed to send reaches the sorting"; 2026-12-28 #5570 "The sorting of reports reads only what their senders agreed to"; 2026-12-29 #5667 "Only a yes to our own sentence lets an AI read a report".
  - Work put off by the owner stays open when a long task ends: Earlier landed changes: none near. Words searched: task, recognize, put, defer, judge, instruction, unclear, trips.
- **Differs:** Repairs of faults in our own code had fixed public words already; the same way now serves agreed reports. The judge for a clear yes was there; now it also recognizes the instruction to leave the rest for later.

## Constitution check

Checked for each change by 30 December 2026 (one check for the agreed reports; one check for the work put off), every run completed; every point is answered in the member's record: One completed check for the agreed reports with eight points, all answered in its record, One completed check for the work put off with one question, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A repair starts only from a report sent with a yes

- **Harm:** somebody agrees to send a report so that the problem gets repaired, and no repair can ever start from it.
- **Smallest change:** the repair part reads the list of agreed reports that the sorting already uses, starts from those alone, and treats the words as something that must leave again with the attempt.
- **Left out on purpose:** which work the repair part takes is still set by a switch of its own, and its daily limit stays as it is. Joining reports about one problem is not part of this.

### Summary of the change

FeedbackExecutorService gets agreedTexts and offers only groups made from an agreed report. workInputs reads the yes again at each call and returns null when it is gone; every caller stops then (withdrawn). The words go into the evidence file alone. Prompt, reviewers, title, body and commit use fixed sentences. repeatsReport compares the added lines and new file names with the report before the first push. Check output, findings, notes and held changes are not stored for such rows, and the folder of the session's own record is removed with the work copies.

### Decision-point inventory

The permission of the owner decides, read again at each step. Whether a change repeats the report is a fixed comparison, not the opinion of a model.

### 1. Over-block

A word that stands nowhere in our code stops the publication, also when it is harmless. A report in another language is stopped more often than needed, because a short word of it can lie inside an English one.

### 2. Under-block

The idea of a report told in other words is not found by the comparison. Words that stand in our code and in the report count only when six follow each other. What a model has read before a withdrawal cannot be called back. When the queue moves to another computer while a session runs, its record on the first computer goes only when that one owns the queue again.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that says what an attempt works from; all steps already asked it.

### Framework generality

The repair session is Claude Code, as before. The reviewers of both model families get no word of the report, so nothing differs between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. The permission of the owner is asked at each step. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The switch for the source of work, the daily limit, the queue of drafts and the stop paths stay as they are. Repairs of our own faults behave as before.

### 6. External surfaces

The public draft of such a repair, in fixed words with the name of the changed file.

### 7. Multi-machine posture

Only the machine that collects the reports starts repairs. Nothing is copied to another one. For a team: nobody may see more than before; the public draft names no sender.

### 8. Rollback cost

Revert the commit. The repair part then refuses every report again. Open drafts stay as they are and hold no words of a report.

### Conclusion

A yes to a report can lead to a repair, and the repair tells nobody what the report said. Without the change exactly 18 of 187 cases fail: an agreed report starts nothing, and a taken back one stops nothing. With the change all 1,373 cases of the 57 near files pass, these 187 among them.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A stopped publication is tried once more with a fresh session, then the item is held. A withdrawn report is held at once. Nobody is asked.

### Evidence pointers

two new files, tests/unit/feedback-factory/agreed-fixes.test.ts and report-words.test.ts beside it, one changed case in execute-own-faults, and the fixture of the repair part. Without the change exactly 18 of 187 cases fail: an agreed report starts nothing, and a taken back one stops nothing. With the change all 1,373 cases of the 57 near files pass, these 187 among them.

### Seen before

- **Searched:** every place in the repair part that reads, stores or publishes something made from a report, and the open changes on the same files.
- **Found:** the words could reach the evidence file, the prompt, the reviewers, the pull request, stored check output, the reviewers' findings, a change held back, and the record Claude keeps of the session.
- **Differs:** repairs of faults in our own code already had fixed public wording. The same path now serves agreed reports too.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named eight points.

- **A fixed comparison stops a publication, also a harmless one.** It decides about one thing only, whether something leaves this computer for good, and it errs on the side that can be undone. A stopped change is written once more by a fresh session, then it waits with its item. What the change is worth is judged by the reviewers, as before.
- **Six words have no proven basis.** They do not stand alone. The second sign is any single word of the report that occurs nowhere in our own code, such as a name, a path or a number, and that one finds the short private details. Ordinary terms of our code count only when six follow each other in the order of the report.
- **The daily limit has no stated basis.** The limit is older than this change and is not touched by it. It is a setting.
- **One new try is too few.** Two sessions that both repeat the report are a sign that the task cannot be described without it. The item is held, not lost, and a person or an agent can take it up.
- **Other words for the same thing are not found.** True, and it stands under under-block. The session is told to describe the fault from the code alone, and title, body and commit are fixed sentences. The owner agreed that the change itself can be public.
- **Throwing the findings away leaves nothing to grade.** The verdict, its reason as a code, the version it was given for and the time stay. The findings can repeat the report, so they go. Without that a withdrawn report would live on in them.
- **The session is Claude Code only.** As before this change. The reviewers of both families work as for every other repair.
- **Only the collecting computer repairs.** On purpose. The words are readable in one place, so a withdrawal has one place to clear.

**Simplest route.** One function says what an attempt works from, every step already asks it, and it now answers nothing when the yes is gone.

### Second-pass review

**Reviewer:** echo-claude-builder-four, not the author. The design and the privacy side were read by echo-identity-and-security-levels.
**Verdict:** PASS on the code for landing, from both. It is no permission to switch repairs from reports on.

- The whole change was read, then each later difference on its own.
- Added in the last round: the clearing of the session's record now also runs when the server went down after the draft was opened. One source line and its case.
- Accepted as a stated limit: the idea of a report told again in common words of our code is not found by the comparison.
- Owed before anybody sets the source of work to reports: a look for other programs on the computer that keep copies of a closed-off session's record, and a separate word of the privacy reader on its result.
- The reviewers read the cases and did not run them. The runs stand below as evidence of their own.

Tier 1. Runtime file: the repair service, its git helper, its wiring and one new file, src/feedback-factory/execute/reportWords.ts. Test file: two new files, tests/unit/feedback-factory/agreed-fixes.test.ts and report-words.test.ts beside it, one changed case in execute-own-faults, and the fixture of the repair part.

- **Harm removed.** Somebody agrees to send a report so that the problem gets repaired, and no repair can ever start from it.
- **Smallest change.** The repair part reads the list of agreed reports that the sorting already uses, starts from those alone, and treats the words as something that must leave again with the attempt.
- **Left out on purpose.** Which work the repair part takes is still set by a switch of its own, and its daily limit stays as it is. Joining reports about one problem is not part of this.
- **Over-block and under-block.** A repair is not published when its code needs a word from the report that stands nowhere else in our code, even a harmless one. It may be tried once more, then it waits for a person. A report that needs a design first is not started at all.
- **Failure.** If the list of agreed reports cannot be read, nothing starts and a running repair is stopped. If the search for unusual words gets no answer from git, nothing is published. If the machine stops between the end of a repair and its clearing, the next run does the clearing.
- **Does the server wait?** No. The list is read once at each step of a repair, and the comparison before publishing takes seconds.
- **Layer and authority.** No authority changes. The permission of the owner is asked at each step. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that collects the reports starts repairs. Nothing is copied to another one. For a team: nobody may see more than before; the public draft names no sender.
- **External surfaces.** The public draft of such a repair, in fixed words with the name of the changed file.
- **Rollback.** Revert the commit. The repair part then refuses every report again. Open drafts stay as they are and hold no words of a report.
- LIVE: with the installation. Repairs from reports stay off until their own step with the Chief.

### Seen before

- **Searched:** every place in the repair part that reads, stores or publishes something made from a report, and the open changes on the same files.
- **Found:** the words could reach the evidence file, the prompt, the reviewers, the pull request, stored check output, the reviewers' findings, a change held back, and the record Claude keeps of the session.
- **Differs:** repairs of faults in our own code already had fixed public wording. The same path now serves agreed reports too.

### Constitution check

The check was completed on this record on 29 December 2026, against 113 standards. The run named eight points.

- **A fixed comparison stops a publication, also a harmless one.** It decides about one thing only, whether something leaves this computer for good, and it errs on the side that can be undone. A stopped change is written once more by a fresh session, then it waits with its item. What the change is worth is judged by the reviewers, as before.
- **Six words have no proven basis.** They do not stand alone. The second sign is any single word of the report that occurs nowhere in our own code, such as a name, a path or a number, and that one finds the short private details. Ordinary terms of our code count only when six follow each other in the order of the report.
- **The daily limit has no stated basis.** The limit is older than this change and is not touched by it. It is a setting.
- **One new try is too few.** Two sessions that both repeat the report are a sign that the task cannot be described without it. The item is held, not lost, and a person or an agent can take it up.
- **Other words for the same thing are not found.** True, and it stands under under-block. The session is told to describe the fault from the code alone, and title, body and commit are fixed sentences. The owner agreed that the change itself can be public.
- **Throwing the findings away leaves nothing to grade.** The verdict, its reason as a code, the version it was given for and the time stay. The findings can repeat the report, so they go. Without that a withdrawn report would live on in them.
- **The session is Claude Code only.** As before this change. The reviewers of both families work as for every other repair.
- **Only the collecting computer repairs.** On purpose. The words are readable in one place, so a withdrawal has one place to clear.

**Simplest route.** One function says what an attempt works from, every step already asks it, and it now answers nothing when the yes is gone.

### Framework generality

The repair session is Claude Code, as before. The reviewers of both model families get no word of the report, so nothing differs between claude-code, codex-cli and gemini-cli.

## Member: Work put off by the owner stays open when a long task ends

- **Harm:** The agent could ask a person to confirm a delay with a long list of file names, then describe a task with deferred work as finished.
- **Smallest change:** Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set. The fixture check no longer lists parseDeferTrigger because the judge replaced that parser and its vocabulary test.
- **Left out on purpose:** The separate approval process and the dashboard permission check are unchanged. A new instruction before the first hold or after the circuit breaker trips does not create a deferral record. If the model gives no answer in time, the sentence is not judged again. The work stays open, nothing is recorded as put off, and the person has to say it again. Without the repair, one end-to-end case waits for a judgment the old code never makes, so it ends at the polling limit. Seven other cases fail on their assertions. The polling limit alone does not prove the repair.

### Summary of the change

If a long task is waiting on unfinished work, say “leave that for later.” The agent normally puts the remaining work off without asking again. If the answer comes too late, the work stays open and you need to say it again.

### Decision-point inventory

- Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set.
- Only the verified operator of this conversation or the owner in the paired app can put the work off. Forwarded words do not count.
- A question, a condition, a request about part of the work or an unclear answer leaves the rest open. If the judge cannot answer, no work is deferred.

### 1. Over-block

A new instruction before the first hold or after the circuit breaker trips does not create a deferral record.

### 2. Under-block

A question, a condition, a request about part of the work or an unclear answer leaves the rest open. If the judge cannot answer, no work is deferred.

### 3. Level-of-abstraction fit

Simplest sound route: Only the verified operator of this conversation or the owner in the paired app can put the work off. Forwarded words do not count.

### Framework generality

Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set.

### 4. Signal and authority

Only the verified operator of this conversation or the owner in the paired app can put the work off. Forwarded words do not count. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing permission judge reads the instruction. No response gives no permission.

### 5. Interactions

The separate approval process and the dashboard permission check are unchanged.

### 6. External surfaces

The person gets an ordinary reply and the session can recover the deferred items from the private run record.

### 7. Multi-machine posture

The receiving server checks the held task and saves the decision in its existing run record.

### 8. Rollback cost

Revert the observer, run review and stock hook together. Existing receipts remain readable.

### Conclusion

The person gets an ordinary reply and the session can recover the deferred items from the private run record. The tests exercise a set of 132 files, repeated messages, a changed list, a hold that ends during judgment, the paired app, and a reply from another person.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The end review or the fallback at the next session start lists deferred items separately. The full set stays in ratifications.

### Evidence pointers

tests/e2e/scope-accretion-lifecycle.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/scope-accretion-ratifier.test.ts, tests/unit/PostUpdateMigrator-autonomousStopHook.test.ts. The tests exercise a set of 132 files, repeated messages, a changed list, a hold that ends during judgment, the paired app, and a reply from another person.

### Seen before

The agent could ask a person to confirm a delay with a long list of file names, then describe a task with deferred work as finished.

### Constitution check

On 30 December 2026 at 13:29 Pacific, the completed run of the constitution check covered 113 standards and raised one question about instructions outside a hold.

The message still reaches the conversation. The observer records the verified message before it checks for a hold. Only a hold identifies the work the agent can put off automatically. Without one, recording a decision about a future list would also defer work the person never saw. The ordinary session handles the instruction in that case. The receipt is specific to the files still open from the original list.

### Second-pass review

**Reviewer:** No Security Stalls and Project Alignment

**Verdict:** The code reader accepted the binding between the instruction, the speaker, the held task and the original files. The wording reader asked for a reminder in the private record and an ending that remains accurate if the person later resumes the task. Those changes are included. The review of the model results is separate.

The first review found that new work could hide files from the list or invalidate a decision while the model was reading. The final update checks which of the original files are still open. The two lists have separate space in the private review.

The wording reader checked the final text and the trial records. The binding reviewer accepted the code. The trial used the production judge with invented examples. In 13 of 113 attempts, the model gave no answer within 30 seconds. All 100 answers matched the expected decisions. The cause of the timeouts was not measured. The task continues if no answer arrives. The trial repeated missing calls separately, while the product makes a single attempt.

The reviewer also compared the revised migration test and notification inventory with the earlier version. The test now reconstructs the exact older hook. Removing the confirmation question removed one place that could send a notification. The inventory now counts six in the route file. Neither change altered the judge or the installed hook.

Tier 1. Runtime file: src/core/ScopeAccretionRatifier.ts, src/core/AutonomousRunStore.ts, src/server/routes.ts, src/core/PostUpdateMigrator.ts, .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, docs/notification-default-posture-baseline.json, scripts/lint-scrape-fixture-realness.js. Test file: tests/e2e/scope-accretion-lifecycle.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/scope-accretion-ratifier.test.ts, tests/unit/PostUpdateMigrator-autonomousStopHook.test.ts.

- **Harm removed.** The agent could ask a person to confirm a delay with a long list of file names, then describe a task with deferred work as finished.
- **Smallest change.** Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set. The fixture check no longer lists parseDeferTrigger because the judge replaced that parser and its vocabulary test.
- **Left out on purpose.** The separate approval process and the dashboard permission check are unchanged. A new instruction before the first hold or after the circuit breaker trips does not create a deferral record. If the model gives no answer in time, the sentence is not judged again. The work stays open, nothing is recorded as put off, and the person has to say it again. Without the repair, one end-to-end case waits for a judgment the old code never makes, so it ends at the polling limit. Seven other cases fail on their assertions. The polling limit alone does not prove the repair.
- **Over-block and under-block.** A new instruction before the first hold or after the circuit breaker trips does not create a deferral record.
- **Failure.** A question, a condition, a request about part of the work or an unclear answer leaves the rest open. If the judge cannot answer, no work is deferred.
- **Does the server wait?** The existing judge has up to thirty seconds. The conversation continues while it decides.
- **Layer and authority.** Only the verified operator of this conversation or the owner in the paired app can put the work off. Forwarded words do not count. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The receiving server checks the held task and saves the decision in its existing run record.
- **External surfaces.** The person gets an ordinary reply and the session can recover the deferred items from the private run record.
- **Rollback.** Revert the observer, run review and stock hook together. Existing receipts remain readable.
- LIVE: after installation during a held task

### Seen before

The agent could ask a person to confirm a delay with a long list of file names, then describe a task with deferred work as finished.

### Constitution check

On 30 December 2026 at 13:29 Pacific, the completed run of the constitution check covered 113 standards and raised one question about instructions outside a hold.

The message still reaches the conversation. The observer records the verified message before it checks for a hold. Only a hold identifies the work the agent can put off automatically. Without one, recording a decision about a future list would also defer work the person never saw. The ordinary session handles the instruction in that case. The receipt is specific to the files still open from the original list.

### Framework generality

Use the existing judge to recognize an instruction to defer the remaining work while the task is held. Save one receipt for the work still open from that set.
