# Side-Effects Review — Group: a design review leaves a record that design work can rely on, and a refused reply says that its message could not be verified

**Version / slug:** `group-design-reviews-leave-a-record-and-refusals-name-the-cause`

**Change class:** correction — corrects: observed: on 25 December 2026 a reply to an outside agent was refused on a machine that had no record of the message it answered, and the refusal spoke of approvals; read in the code on 26 December 2026, nothing writes the record that a design session must find before it may use the design model — surface: POST /operations/evaluate and POST /threadline/relay-send and POST /design/review/runs, which the review program calls

1. **Harm, one per member:** (1) An agent runs on two machines. A message from an outside agent had arrived on one, and a session on the other wanted to answer. The refusal was right, but it said only that approvals are not turned on, and so it led the session to look for an approval nobody needs. Seen once, on 25 December 2026. (2) A design session may use the strongest model only if a record shows that this login really gets answers from it. The part that reads the record is installed, the part that writes it never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for.
2. **Smallest change:** (1) If a plain reply names a message this machine cannot verify, and nothing else stands against the reply, the refusal says exactly that. (2) One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option.
3. **Left out:** (1) Every decision. What is refused stays refused, and no other machine is asked. (2) Pages, message checks, new settings and paid model access. Calls of the review program without the new options work as before. The proof with a real design session follows after the installation; until then this is built, not proven in use.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A reply that is refused because its message cannot be verified on this machine says so instead of speaking of approvals | group-design-reviews-leave-a-record-and-refusals-name-the-cause.md | upgrades/side-effects/design-reviews-leave-a-record-and-refusals-name-the-cause.eli16.md |
| The review program sends its result, the server writes down which model answered for which login, and the written review steps use this one command | group-design-reviews-leave-a-record-and-refusals-name-the-cause.md | upgrades/side-effects/design-reviews-leave-a-record-and-refusals-name-the-cause.eli16.md |

The members share src/server/routes.ts, in different places: one connects a new route, the other chooses the words of a refused reply. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen on a running server or read in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A review whose verdict cannot be read does not confirm the login, although the model did answer; one more review repairs that.
2. **Under-block:** A mistyped message number and a record that cannot be read get the same sentence as a message on another machine; it claims only that the message could not be verified, which is true for all of them. A program that holds the token of the agent could report a review that never happened; the same token already allows starting sessions.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** a recorded answer lets the existing choice of a model take the design model for that login, and every doubt confirms nothing; for the refused reply no decision changes. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/server/routes.ts, but no route and no function. The function that judges plain messages between agents is asked a second time, only to choose the words; that second answer lets nothing out and writes nothing. The reader of the review record is unchanged. The copy routine of an earlier step of the update is now shared and behaves as before; an installed copy of the instructions is changed only if its step is exactly the shipped one.
6. **External surfaces:** the reason in the answer to a refused reply, read by agent sessions; two more options in the review program, one more route in the server and one new step in the written review instructions.
7. **Multi-machine posture:** each computer writes the review record for its own logins and speaks only about its own records of messages; nothing new is sent to another one.
8. **Rollback cost:** revert the commit, or one member's files. The review record stays and is still read after a revert, because its reader is not part of this change; the changed step in the written instructions of an installed agent stays until the next update of that file. The refused reply stores nothing.

## Framework generality

Every program that can review is asked in the same way, claude-code, codex-cli, gemini-cli and the others that are enabled; only the program that runs the session itself can confirm its login. The words of a refused reply are written by the server and are the same for all of them.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The refused reply: with the repair all 1,458 cases of the 73 named files pass on a second machine, joined with main, none skipped. Without the repair exactly six of 80 cases in the two test files fail.
- The review record: with the repair all 17,775 cases of the 192 named files pass on a second machine, joined with main; 1 more is switched off in main itself. After that run one line changed, the answer to an unexpected error; the rule test that asked for it and the tests of the review record ran again on the final code. Without the repair exactly 10 of 16 cases in the three test files fail.

## 6b. Operator-surface quality

No page and no button changes. One refusal that an agent session reads gets other words.

## 6c. Delight the user

A review of a plan can now open the way to the strongest model, and a session that may not answer learns the true reason.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A recorded review asks each reviewer once; when the plan or a limit refuses the design model, the reviewer of the session itself asks the ordinary model once. The update changes a copy of the instructions once. The refused reply is judged once more to choose its words, and nothing is sent again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked twice for the refused reply on 25 December 2026 and once for the review record on 26 December 2026, all three runs completed; every point is answered in the member's record: two runs for the refused reply, the same two possible points both times, both answered in the record, and the sentence was changed after the first, one run for the review record, six possible points, one repaired in the change, one unclear sentence corrected, the others answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A refused reply names the unverified message

- **Harm:** an agent runs on two machines. An outside agent wrote to one of them, and a session on the other machine wanted to answer. The answer was refused, which is right, because this machine could not verify the message. But the refusal said only that the owner has not turned on approvals. That names no way to understand it, and it leads the session to look for an approval nobody needs. Seen once, on 25 December 2026.
- **Smallest change:** if a plain reply names a thread and a message that this machine cannot find in its records, and nothing else would stand against it, the refusal says so: "This machine could not verify the message you are answering in this thread. Nothing was sent. Do not retry."
- **Left out on purpose:** every decision. What is refused stays refused, what may go out goes out, a request that waits for the owner keeps its own words, and no other machine is asked. Letting this machine send the reply was built as a draft and dropped: it would have needed the proven sender, which was missing in the seen case as well.

### Summary of the change

messageUnverified looks for the message in the inbox and in the thread log of this machine and asks pairedChat again with the named agent as its writer. Three places use it: the local refusal, the refusal passed on from the leading machine, and the send door. Tier 1, the lightest of the review levels: only the words of a refusal change.

### Decision-point inventory

None. The decision is made before the sentence is chosen. The second question to pairedChat only chooses the words; its result never lets a message out.

### 1. Over-block

None. The same calls are refused as before.

### 2. Under-block

None. Nothing passes that was refused before.

### 3. Level-of-abstraction fit

Simplest sound route: the function that already judges plain messages between agents, asked once more. The general sentence is written deeper, where nothing is known about threads.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the sentence. The step that judges a tool call before it runs knows the send tool by its full name; a call under a shorter name passes that step, before this change as well, and gets the same words at the send door.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A request that was saved but whose delivery is not confirmed keeps its own words, because there something does wait for the owner. The hook of the send tool shows the reason as it is.

### 6. External surfaces

The answer of POST /operations/evaluate for the send tool, only its reason, and the error text of POST /threadline/relay-send, where the old words stay in front and the new sentence follows. Read by agent sessions.

### 7. Multi-machine posture

The machine the session runs on speaks about its own records. If another machine leads and decides, its refusal is passed on with the sentence of the asking machine; the leading machine says nothing about its own records for such a call. An older leading machine changes nothing: only the asking machine needs the new version.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

A session that cannot answer from this machine learns why, and no longer looks for an approval that would not help. One refusal of this kind on 25 December 2026. After the change such a refusal can be counted by its own words.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no retry and nothing stored. The sentence says not to try again.

### Evidence pointers

tests/integration/trust-governed-effects-routes.test.ts, tests/e2e/threadline-verified-pairing-alive.test.ts. One refusal of this kind on 25 December 2026. After the change such a refusal can be counted by its own words.

### Seen before

- **Searched:** both doors a reply passes, every place that writes the old sentence, the rule for a reply to the newest message of a thread, the tests of both doors, open pull requests and waiting changes.
- **Found:** the server already has one function that judges a plain message to an agent. The change asks the same function a second time, as if the message had arrived here. Only if the answer is yes does the new sentence appear.
- **Set aside:** asking the other machine who wrote the message and sending the reply from there. In the seen case the other machine had no proven sender either, so the reply would still have been refused.
- **Differs:** the general sentence about approvals stays for all other refusals, because there it is true.

### Constitution check

Two runs of the check on this record, on 25 December 2026, against 112 standards: on the first text and on the final sentence. Both times it named the same two points.

- **Verify the State, Not Its Symbol.** When the leading machine refuses, the asking machine explains it with its own records; the leading machine may have had another reason. Answer: the sentence speaks only about the machine it comes from and says only that this machine could not verify the message. After this point it was changed: it no longer claims that the message is absent, because a record that cannot be read looks the same. It replaces one answer only, the general one that no request was saved. A refusal with a reason of its own, such as a request that waits, keeps that reason.
- **Boundaries Come From Governance, Not Self-Declaration.** "Do not retry it" could also stop a later answer that would be allowed once the message is here. Answer: the general sentence said the same before. The new one speaks of this answer to this message on this machine. The words forbid nothing by themselves: if the message can be verified later, the same call is judged anew and goes out.

### Second-pass review

**Reviewer:** echo-no-security-stalls and echo-identity-and-security-levels, not the author
**Verdict:** PASS on the code

- Read whole on 25 December 2026. Identity asked for one correction: a record that cannot be read looks like a missing one, so the sentence may say only that the message could not be verified. It says that now.
- The second question to pairedChat writes nothing and lets nothing out. It stands inside the try, so an error while the words are chosen keeps the refusal.
- PASS of both on the head with these corrections at 23:49. Then three lines of one new test changed, because a test may not remove files directly; echo-no-security-stalls passed the final head 9d6effe9 at 23:51.
- 26 December: one case expected a refusal under the short name of the send tool, which passes this gate with and without the change. It was taken out and the paper corrected; echo-no-security-stalls passed the final head 74f22784. Nothing in the program changed.
- Identity's PASS also carries to 74f22784.

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/trust-governed-effects-routes.test.ts, tests/e2e/threadline-verified-pairing-alive.test.ts.

- **Harm removed.** An agent runs on two machines. An outside agent wrote to one of them, and a session on the other machine wanted to answer. The answer was refused, which is right, because this machine could not verify the message. But the refusal said only that the owner has not turned on approvals. That names no way to understand it, and it leads the session to look for an approval nobody needs. Seen once, on 25 December 2026.
- **Smallest change.** If a plain reply names a thread and a message that this machine cannot find in its records, and nothing else would stand against it, the refusal says so: "This machine could not verify the message you are answering in this thread. Nothing was sent. Do not retry."
- **Left out on purpose.** Every decision. What is refused stays refused, what may go out goes out, a request that waits for the owner keeps its own words, and no other machine is asked. Letting this machine send the reply was built as a draft and dropped: it would have needed the proven sender, which was missing in the seen case as well.
- **Over-block and under-block.** Over-block: none, no decision changes. Under-block: none for the same reason. A mistyped message number, a record that cannot be read and a very old message that has left the live log look the same as a message on another machine; the sentence claims only that it could not be verified, which is true for all of them. The case of 25 December does not prove that the missing record was the only cause.
- **Failure.** If one of the two record keepers is missing, or if anything fails while the words are chosen, the refusal stands with its old words.
- **Does the server wait?** Hardly. Two lookups in records the server already reads for a reply, and only for a reply that is refused.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine the session runs on speaks about its own records. If another machine leads and decides, its refusal is passed on with the sentence of the asking machine; the leading machine says nothing about its own records for such a call. An older leading machine changes nothing: only the asking machine needs the new version.
- **External surfaces.** The answer of POST /operations/evaluate for the send tool, only its reason, and the error text of POST /threadline/relay-send, where the old words stay in front and the new sentence follows. Read by agent sessions.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** both doors a reply passes, every place that writes the old sentence, the rule for a reply to the newest message of a thread, the tests of both doors, open pull requests and waiting changes.
- **Found:** the server already has one function that judges a plain message to an agent. The change asks the same function a second time, as if the message had arrived here. Only if the answer is yes does the new sentence appear.
- **Set aside:** asking the other machine who wrote the message and sending the reply from there. In the seen case the other machine had no proven sender either, so the reply would still have been refused.
- **Differs:** the general sentence about approvals stays for all other refusals, because there it is true.

### Constitution check

Two runs of the check on this record, on 25 December 2026, against 112 standards: on the first text and on the final sentence. Both times it named the same two points.

- **Verify the State, Not Its Symbol.** When the leading machine refuses, the asking machine explains it with its own records; the leading machine may have had another reason. Answer: the sentence speaks only about the machine it comes from and says only that this machine could not verify the message. After this point it was changed: it no longer claims that the message is absent, because a record that cannot be read looks the same. It replaces one answer only, the general one that no request was saved. A refusal with a reason of its own, such as a request that waits, keeps that reason.
- **Boundaries Come From Governance, Not Self-Declaration.** "Do not retry it" could also stop a later answer that would be allowed once the message is here. Answer: the general sentence said the same before. The new one speaks of this answer to this message on this machine. The words forbid nothing by themselves: if the message can be verified later, the same call is judged anew and goes out.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the server writes the sentence. The step that judges a tool call before it runs knows the send tool by its full name; a call under a shorter name passes that step, before this change as well, and gets the same words at the send door.

## Member: A design review can be recorded

- **Harm:** A design session may use the strongest model only if a record shows that this login really gets answers from it. The program part that reads this record is installed. The part that writes it was never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for.
- **Smallest change:** One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option. The first two come from an earlier finished piece that was never landed; everything else in that piece stays out.
- **Left out on purpose:** No page, no message check, no new setting and no paid model access. Calls of the review program without the new options work as before.

### Summary of the change

POST /design/review/runs validates a report against closed lists, resolves the running session, compares framework and login home, checks path and fingerprint of the document and appends one row to design-review-runs.jsonl. cross-model-review.mjs --all --record is its only caller; step 2 of spec-converge names it, and migrateRecordedDesignReview replaces only the exact shipped step (by hash) in installed copies.

### Decision-point inventory

One command now asks every enabled reviewer, also Grok and Antigravity where they are installed; the metered interface is never called by it. The text is not searched for secrets before it goes to the reviewers, as in every review today. If the server is away nothing is kept for a later try; the answers stay on the screen. A model name entered by hand that the program does not know makes the server refuse the whole report. The server does not ask the model itself; it trusts the signed-in review program that an answer came. The first record comes from the proof after installation, which has a named owner.

### 1. Over-block

An answer whose verdict cannot be read counts as a failed call and does not confirm the login, although the model did answer. A second review repairs that.

### 2. Under-block

A program that holds the agent token could report a review that never happened. The same token already allows starting sessions.

### 3. Level-of-abstraction fit

Simplest sound route: The server writes the record, because it alone knows which login a session has.

### Framework generality

All agent programs can review. Only the program that runs the session itself can confirm its login.

### 4. Signal and authority

A recorded answer lets the existing routing choose the design model for that login. Every doubt confirms nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The step replaced here was changed by no other migration of an installed agent; the older one that adds the disclosure line finds its line still there. The copy routine of an earlier migration is now shared and behaves as before. The reader of the record is unchanged. The last clear attempt of a login counts. Only the answer that the plan does not include the model takes a confirmation back; a reached limit, a timeout or a failed call changes nothing. Ordinary reviews of one family are untouched.

### 6. External surfaces

No page and no message changes. The review program has two options more, the server one route more, and one step of the review instructions is new.

### 7. Multi-machine posture

Each computer writes its own record for its own logins. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The record that design work looks for can now exist. Read on 26 December 2026: nothing on the main version writes the record. In the seven days before, no design start was refused because of the missing record. The proof with a real design session follows after installation; until then this is built, not proven in use.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop. The migration changes a copy once. One line is written for each recorded review; repeats of the same run write nothing.

### Evidence pointers

tests/unit/spec-converge-recorded-review.test.ts, tests/integration/design-review-driver.test.ts, tests/integration/design-review-routes.test.ts, tests/e2e/design-routing-spawn-lifecycle.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/designReviewRecord.test.ts, tests/unit/capabilities-discoverability.test.ts. Read on 26 December 2026: nothing on the main version writes the record. In the seven days before, no design start was refused because of the missing record. The proof with a real design session follows after installation; until then this is built, not proven in use.

### Seen before

- **Searched:** the approved design standard, what of it has landed, open and old branches, and every reader of the record.
- **Found:** the writing part was finished on 17 November 2026 on a branch and never landed. It would have written a run of an unknown session as proof for the default login.
- **Changed:** taken over in its smallest form; a run is accepted only from a running session under its own login.

### Constitution check

One completed run, 112 standards, six possible points, answered here. One was right and is repaired in this change; one came from an unclear sentence, which is corrected.

- **Verify the State, Not Its Symbol.** The program that reports is the one that made the call; it is signed in with the agent token, and that token already allows starting sessions on any login. The server checks what it can see itself: the running session, its login folder, the document and its fingerprint. A wrong report could at worst start a design session on a model that then refuses. Asking the model a second time from the server would double every review.
- **Judgment Within Floors (readable verdict).** A review without a verdict that can be read is a failed review. The cost is one more review; nothing is taken away from the login.
- **Judgment Within Floors (last attempt).** The sentence was unclear. Only the answer that the plan does not include the model takes a confirmation back. That is a statement about the login, not about the document. Limits, timeouts and failed calls change nothing.
- **Judgment Within Floors (one fallback).** The fallback exists so that the person still gets a review when the design model is refused. It has two candidates, so one fallback is all there is. A failed call can be repeated by running the review again.
- **No Manual Work.** This point was right and changed the code. The written review steps now use the option themselves, and installed agents get the step with the update.
- **No Deferrals.** The written steps are now part of this change. The live proof after installation has a named owner, the session that looks after the design standard. The record says built, not proven in use.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. One Decision Card, which looks after the design standard, read the meaning and wanted no change. The package reader reads it independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof is the run named in this record, not this reading.

1. The login is taken from the server record of the running session. An unknown session, another agent program or another login folder is refused before anything is written.
2. Another reviewer keeps its model and its verdict in the record, but its attempt at the design model never confirms the login of the session.
3. Only an answer with a clear verdict from the model that was asked counts. A refusal is stored as a refusal and one ordinary fallback follows; the fallback confirms nothing for the design model.
4. The document is read from the file that was checked. If it changed during the review, nothing is written.
5. The same run number is written once.
6. Checked against a real running session: its number, its program, its login folder and its account are all present where the program reads them.
7. The review steps name one command. The answers count for the review even if no record could be written, and the step says so.
8. An installed copy is changed only if its step is exactly the shipped one. A changed step, a linked folder or a learned skill stays as it is and is named in the report. The new review program is put in place before the step that needs it.
9. All reviewers run side by side with two minutes each, and at most one ordinary second try follows, so the one command stays within the time a session may wait.
10. Limits, all named in this record: an unreadable verdict confirms nothing although the model answered; the server trusts the signed-in review program; the proof with a real design session follows after installation.
11. After the long run one source line changed: the answer to an unexpected error now passes through the shared helper that names the machine when a disk or a database fails. A standing rule test had asked for it. That rule test, the design review tests, the abilities test and the end to end case ran again on the final code; every other named file counts from the run before this line.

Tier 1. Runtime file: skills/spec-converge/SKILL.md, src/core/PostUpdateMigrator.ts, skills/spec-converge/scripts/cross-model-review.mjs, src/server/designReviewRoutes.ts, src/core/designReviewRun.ts, src/core/designReviewRecord.ts, src/core/crossModelReviewer.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/data/state-coherence-registry.json. Test file: tests/unit/spec-converge-recorded-review.test.ts, tests/integration/design-review-driver.test.ts, tests/integration/design-review-routes.test.ts, tests/e2e/design-routing-spawn-lifecycle.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/designReviewRecord.test.ts, tests/unit/capabilities-discoverability.test.ts.

- **Harm removed.** A design session may use the strongest model only if a record shows that this login really gets answers from it. The program part that reads this record is installed. The part that writes it was never landed, read in the code on 26 December 2026. So no login can be confirmed and design work stays on the ordinary model. In the seven days before, no design start was refused for this reason, because none was asked for.
- **Smallest change.** One route that writes the record, one option in the review program that calls it, and the one step in the written instructions that names the option. The first two come from an earlier finished piece that was never landed; everything else in that piece stays out.
- **Left out on purpose.** No page, no message check, no new setting and no paid model access. Calls of the review program without the new options work as before.
- **Over-block and under-block.** An agent with its own wording of the step is not changed; the update names it in its report. A review is not recorded if its session has ended meanwhile or if the design lies in the agent state folder. The message says so, and the answers are still shown.
- **Failure.** Without a record everything stays as before: design work runs on the ordinary model.
- **Does the server wait?** Only somebody who asks for a review with all reviewers waits for them.
- **Layer and authority.** A recorded answer lets the existing routing choose the design model for that login. Every doubt confirms nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer writes its own record for its own logins. Nothing is sent to another one.
- **External surfaces.** No page and no message changes. The review program has two options more, the server one route more, and one step of the review instructions is new.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the approved design standard, what of it has landed, open and old branches, and every reader of the record.
- **Found:** the writing part was finished on 17 November 2026 on a branch and never landed. It would have written a run of an unknown session as proof for the default login.
- **Changed:** taken over in its smallest form; a run is accepted only from a running session under its own login.

### Constitution check

One completed run, 112 standards, six possible points, answered here. One was right and is repaired in this change; one came from an unclear sentence, which is corrected.

- **Verify the State, Not Its Symbol.** The program that reports is the one that made the call; it is signed in with the agent token, and that token already allows starting sessions on any login. The server checks what it can see itself: the running session, its login folder, the document and its fingerprint. A wrong report could at worst start a design session on a model that then refuses. Asking the model a second time from the server would double every review.
- **Judgment Within Floors (readable verdict).** A review without a verdict that can be read is a failed review. The cost is one more review; nothing is taken away from the login.
- **Judgment Within Floors (last attempt).** The sentence was unclear. Only the answer that the plan does not include the model takes a confirmation back. That is a statement about the login, not about the document. Limits, timeouts and failed calls change nothing.
- **Judgment Within Floors (one fallback).** The fallback exists so that the person still gets a review when the design model is refused. It has two candidates, so one fallback is all there is. A failed call can be repeated by running the review again.
- **No Manual Work.** This point was right and changed the code. The written review steps now use the option themselves, and installed agents get the step with the update.
- **No Deferrals.** The written steps are now part of this change. The live proof after installation has a named owner, the session that looks after the design standard. The record says built, not proven in use.

### Framework generality

All agent programs can review. Only the program that runs the session itself can confirm its login.
