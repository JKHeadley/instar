# Side-Effects Review — Group: one approval for signing counts on every machine, a sent email is known, hidden requests give space back

**Version / slug:** `group-one-approval-for-signing-counts-on-every-machine`

**Change class:** capability — ladder: not applicable: it only finds an approval that the owner has already given and allows nothing by itself

1. **Harm, one per member:** (1) An agent can work on several machines. When the owner approved the signing of a file on one of them and the work went on at another, that machine did not find the approval and asked again. The owner answered the same question more than once. (2) One machine of an agent sends the emails to the owner. Another machine that hands an email over looked for its number in the wrong part of the answer, so by the code a sent email is called failed and a planned report also goes into the conversation. Read in the code; how often it happened is not counted. (3) After someone tapped Hide on Home, a single line of text still occupied the space of the full request. On a phone the closed row occupied 224 pixels.
2. **Smallest change:** (1) Before it asks, a session puts the step to the one machine that decides approvals. If an approval for the same step was given in the same conversation, the step is assigned and nobody is asked. LIVE: on with the installation, for the signing of a file. (2) The answer is read where the leading machine puts it, a refusal keeps its own reason, and a missing answer is called not known instead of failed. LIVE: on with the installation. (3) Home keeps space for the first request while it loads, and a tap on Hide releases that space. Opening the request again restores the larger area. LIVE: on with the installation.
3. **Left out:** (1) How an approval is given, what a card looks like and what a standing permission covers stay as they are. Spending, sign-ins and trust keep their own proof. (2) Which machine sends, to whom, the limits and the check for secrets in an email stay as they are. (3) The headline keeps its room for a late status, Home starts open each time, and nothing about which requests appear is changed.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One yes for one file is enough, wherever the work goes on | group-one-approval-for-signing-counts-on-every-machine.md | upgrades/side-effects/one-approval-for-signing-counts-on-every-machine.eli16.md |
| The answer of the leading machine to a forwarded email is read where it stands | group-one-approval-for-signing-counts-on-every-machine.md | upgrades/side-effects/one-approval-for-signing-counts-on-every-machine.eli16.md |
| A tap on Hide leaves a compact row instead of a large empty area | group-one-approval-for-signing-counts-on-every-machine.md | upgrades/side-effects/one-approval-for-signing-counts-on-every-machine.eli16.md |

The approval of a step and the forwarded email change the same file in different places (`src/commands/server.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one finds an approval that the owner gave on another machine, one reads the answer about an email that another machine sent, and one gives back the empty space after Hide on Home, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the approval of a step a revert does. For the forwarded email a revert does. For the closed row a revert does.

## Side-effects questions

1. **Over-block:** Two approvals that both fit lead to a new question instead of a guess, and a worker that is only slow is not replaced for two hours. An email whose answer was lost and that really did not go out is not sent again by itself; a second email to a person is the worse mistake. The closed row keeps at least 44 pixels, so that a finger can open it again.
2. **Under-block:** The signer is read from the file itself only on a Mac; elsewhere the word of the worker is compared with the approval, and that word can only fail the step. Without an answer the agent says that it does not know whether the email went out. The check measures a short line at the usual text size; larger text may take more room.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the approval of the owner leads to an assignment; six facts, the conversation and the person must be the same, and nothing gets wider. No email goes to anybody new, and no right is changed. The closed row changes no permission and saves nothing. See docs/signal-vs-authority.md.
5. **Interactions:** The approval of a step and the forwarded email change the same file in different places (`src/commands/server.ts`). The approval of a step uses the same single use as every approved action, so one approval never serves twice. The forwarded email uses the signed call between the machines that exists, with the same time limit. The closed row on Home uses the open state that the page already keeps.
6. **External surfaces:** Two routes, one call between the machines of an agent, and one sentence at the top of the card that exists; By the code, a planned report that was sent no longer also goes into the conversation; The space on Home below a request that was hidden.
7. **Multi-machine posture:** Only the machine that leads decides on an approval, and only when the records of the one before it have arrived; if it cannot be reached, the step waits and the owner is not asked. The leading machine sends; the others read its answer. An answer from another machine that comes late does not change the height of the closed row.
8. **Rollback cost:** revert the commit, or one member's files. The other machine asks the owner again; the added records are passed over. Sent emails are called failed again on the machines that do not lead. The closed row takes the space of the full request again.

## Framework generality

A session of any engine asks the server, and the server knows the session itself. Emails go through the server on every engine. The layout follows the browser, whichever engine runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The approval of one step, joined with main, on 28 December 2026: without the repair but with the new test 3 of 4 cases of the two test files pass, exactly the one planned case fails, and one file does not load, because it tests a new source file. With it all 2198 cases of the 97 named files pass; 2 long checks of a very large history are switched off in main itself.
- The forwarded email, joined with main, on 27 and 28 December 2026: without the repair but with the new tests 20 of 28 cases of the two test files pass and exactly the eight planned ones fail. With it all 1248 cases of the 86 named files pass, none skipped.
- The closed row on Home, joined with main, on 27 and 28 December 2026: without the repair but with the new test 8 of 9 cases of the test file pass and exactly the planned one fails. With it all 452 cases of the 23 named files pass, none skipped.

## 6b. Operator-surface quality

No page is added; the card for an approval opens with one more sentence. No page changes with the forwarded email. Home shows a compact row after Hide.

## 6c. Delight the user

The same question is not asked twice.

The pictures come from a real browser with invented content.

A hidden request on Home. Phone:

- Before: upgrades/side-effects/shots/home-hide/before-closed-390.png
- After: upgrades/side-effects/shots/home-hide/after-closed-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/home-hide/before-closed-1280.png
- After: upgrades/side-effects/shots/home-hide/after-closed-1280.png

The open request, which stays as it was: `upgrades/side-effects/shots/home-hide/before-open-390.png`, `upgrades/side-effects/shots/home-hide/after-open-390.png`, `upgrades/side-effects/shots/home-hide/before-open-1280.png`, `upgrades/side-effects/shots/home-hide/after-open-1280.png`.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The approval of a step starts nothing and repeats nothing. The forwarded email is never sent a second time by itself. The closed row adds no request, timer or wait.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The approvals existed; another machine could not find them. The answer was read, but in the wrong place. The open and the closed state shared one large reservation.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the approval of one step; one run for the forwarded email; one run for the closed row on Home), every run completed; every point is answered in the member's record: One completed run on 27 December 2026 for the approval of one step, six points, all answered in the record of the change, One completed run for the forwarded email, three points, all answered in the record of the change, One completed run for the closed row on Home, two points, both answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/home-hide/before-closed-390.png, upgrades/side-effects/shots/home-hide/after-closed-390.png, upgrades/side-effects/shots/home-hide/before-closed-1280.png, upgrades/side-effects/shots/home-hide/after-closed-1280.png, upgrades/side-effects/shots/home-hide/before-open-390.png, upgrades/side-effects/shots/home-hide/after-open-390.png, upgrades/side-effects/shots/home-hide/before-open-1280.png, upgrades/side-effects/shots/home-hide/after-open-1280.png. Before, the hidden request is one line in the middle of a large empty box. After, it is one compact row directly above the next control. Open, the request looks as before. The names are invented. Nothing is cut off or overlaps, on the phone and on the computer.

## Member: An approval to sign a file is found on every machine of the agent

- **Harm:** An agent can work on several machines. When the owner approved the signing of a file on one of them and the work went on at another, the other machine did not find the approval and asked again. The owner answered the same question more than once.
- **Smallest change:** Before it asks, a session puts the step to its own server. The server asks the one machine that decides approvals. If an approval for the same step was given in the same conversation, the step is assigned to that worker and nobody is asked. If another worker has it already, that is said, also without a question. Only when nothing fits does one card open. The first and only kind of step is the signing of a file.
- **Left out on purpose:** How an approval is given, what a card looks like, and what a standing permission already covers. Spending, sign-ins and trust keep their own proof. An answer in a chat and the word of another agent are never taken for an approval here.

### Summary of the change

One yes for signing one file is enough, wherever the agent goes on with the work.

### Decision-point inventory

Does an approval fit? Six facts must be equal: the kind of step, the file's name, its content, the signer, the account and the destination; and it must come from the same conversation and the same person. Who asks? The machine proved by the signed call and the conversation its server knows; never what a body says. May another take over? Only after two hours or after the time limit, and only with a new yes that replaces the first.

### 1. Over-block

Two approvals that both fit lead to a new question instead of a choice. A worker that is only slow is not replaced for two hours.

### 2. Under-block

The signer is read from the file itself only on a Mac; elsewhere the worker's word is compared with the approval. The step is not tried by the server itself.

### 3. Level-of-abstraction fit

Simplest sound route: The decision is made where approvals are recorded and used once, by the one machine that leads.

### Framework generality

The same for every framework: a session asks the server, and the server tells who it is from the session itself.

### 4. Signal and authority

Nothing gets wider. The owner's own approval is the only thing that leads to an assignment. The answer about a finished step gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Uses the same single use as every approved action, so the same approval cannot be used twice. What a standing permission covers does not come here. The hint that a question was answered before is separate and is never a reason to go on.

### 6. External surfaces

No new screen. The card that exists opens with one sentence that names the file, the signer, the destination and the time limit.

### 7. Multi-machine posture

Made for several machines. Only the machine that holds the lead decides, and only when all records of the one before it have arrived. If it cannot be reached, the step waits; the owner is not asked. When the records of an earlier leading machine are not coming any more, one question opens that says an earlier attempt may have finished.

### 8. Rollback cost

Reverting makes the other machine ask again. The added records are passed over by the older version.

### Conclusion

An approval belongs to the step, not to the machine on which it was given. To be looked at after the installation: with an invented file and an invented signer, two machines of a test agent ask for the same step; one card, one assignment and one result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The records live with the other approval records and end with them. A signed file is kept under the approval it belongs to.

### Evidence pointers

tests/unit/trust-journey-task-step.test.ts, tests/e2e/trust-account-path-alive.test.ts. To be looked at after the installation: with an invented file and an invented signer, two machines of a test agent ask for the same step; one card, one assignment and one result.

### Seen before

- **Searched:** the records of approvals, the way one approved action is used once, the machine that decides, and the signed calls between machines.
- **Who calls it:** a session, before it asks the owner about signing a file, and once after it has signed.
- **Reused:** the existing request, card and approval records, the existing single use of an approval, and the existing signed call between machines. New are one kind of record for a finished step, one call between machines and two routes.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Intelligence infers.** Kept. Two requests with the same file content, name, signer, account and destination, from the same conversation, ask for the same signature. Judging whether they "mean" the same would let an approval stretch. Equality is the narrow answer, and everything else asks the person.
- **The state, not its symbol.** Kept as a limit, and named in the record. On a Mac the signer is read from the signed file. Elsewhere the server cannot read it and compares the worker's word with the approval. That word gives no permission; it can only fail the step.
- **Judgment within floors.** Kept. No program can prove that a silent worker is lost. The two hours only decide when a question may be asked; the person decides whether another takes over.
- **Every authorization is a candidate standing grant.** Kept. An approval that is unused and valid never asks again. It asks only when it was already assigned to somebody whose attempt may have finished, when two approvals fit and one would have to be guessed, or when the records of the machine that led before are lost.
- **A maturation path.** Kept. Nothing acts by itself here that has to be watched first. A session asks, the server looks up what the person has approved, and without an approval the same card opens as before.
- **No deferrals.** Kept. The proof with two machines is in the cases, with the real server and an invented signer. The look after the installation repeats it on a test agent; it has an owner and a day outside this record.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code and then the differences after the repairs on 27 and 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 38e719bf26e11e740182d95b14ab9b09712c5cf8. The code was read on b44f27a3; since then one answer to a failed reading of a file was passed through the rule for error texts, the wording of one refusal, proposed by the reviewer, was changed, and in two test files the stand-in for the chat no longer counts a reply to the owner as a question.

1. A machine that leads anew now waits for the earlier records before it answers. Changed after the first reading.
2. An unsigned copy can no longer become the one result. Changed after the first reading.
3. The word about an earlier attempt stands only where there may have been one. Changed after the first reading.
4. The answer names the machine that holds the file. Changed after the first reading.

Tier 1. Runtime file: src/commands/server.ts, src/core/MeshRpc.ts, src/core/WriteDomainRegistry.ts, src/core/meshVerbFenceClass.ts, src/core/trustJourney/TrustJourneyRuntime.ts, src/core/trustJourney/TrustJourneyStore.ts, src/core/trustJourney/taskStep.ts, src/data/awareness/task-step-approval.md, src/server/CapabilityIndex.ts, src/server/routes.ts. Test file: tests/unit/trust-journey-task-step.test.ts, tests/e2e/trust-account-path-alive.test.ts.

- **Harm removed.** An agent can work on several machines. When the owner approved the signing of a file on one of them and the work went on at another, the other machine did not find the approval and asked again. The owner answered the same question more than once.
- **Smallest change.** Before it asks, a session puts the step to its own server. The server asks the one machine that decides approvals. If an approval for the same step was given in the same conversation, the step is assigned to that worker and nobody is asked. If another worker has it already, that is said, also without a question. Only when nothing fits does one card open. The first and only kind of step is the signing of a file.
- **Left out on purpose.** How an approval is given, what a card looks like, and what a standing permission already covers. Spending, sign-ins and trust keep their own proof. An answer in a chat and the word of another agent are never taken for an approval here.
- **Over-block and under-block.** A step whose file changed by a single character is a new question. That is on purpose: the approval was for the other file.
- **Failure.** If the deciding machine cannot be reached, or its records are not complete after a change of the lead, the answer is wait. When those records are not coming any more, the owner is asked once, with the word that an earlier attempt may have finished. If the result cannot be recorded, the signed file stays and the same worker can report it again.
- **Does the server wait?** One question to the server and at most one call to another machine, before a step at which a person would otherwise be asked.
- **Layer and authority.** Nothing gets wider. The owner's own approval is the only thing that leads to an assignment. The answer about a finished step gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Made for several machines. Only the machine that holds the lead decides, and only when all records of the one before it have arrived. If it cannot be reached, the step waits; the owner is not asked. When the records of an earlier leading machine are not coming any more, one question opens that says an earlier attempt may have finished.
- **External surfaces.** No new screen. The card that exists opens with one sentence that names the file, the signer, the destination and the time limit.
- **Rollback.** Reverting makes the other machine ask again. The added records are passed over by the older version.
- LIVE: on with the installation

### Seen before

- **Searched:** the records of approvals, the way one approved action is used once, the machine that decides, and the signed calls between machines.
- **Who calls it:** a session, before it asks the owner about signing a file, and once after it has signed.
- **Reused:** the existing request, card and approval records, the existing single use of an approval, and the existing signed call between machines. New are one kind of record for a finished step, one call between machines and two routes.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Intelligence infers.** Kept. Two requests with the same file content, name, signer, account and destination, from the same conversation, ask for the same signature. Judging whether they "mean" the same would let an approval stretch. Equality is the narrow answer, and everything else asks the person.
- **The state, not its symbol.** Kept as a limit, and named in the record. On a Mac the signer is read from the signed file. Elsewhere the server cannot read it and compares the worker's word with the approval. That word gives no permission; it can only fail the step.
- **Judgment within floors.** Kept. No program can prove that a silent worker is lost. The two hours only decide when a question may be asked; the person decides whether another takes over.
- **Every authorization is a candidate standing grant.** Kept. An approval that is unused and valid never asks again. It asks only when it was already assigned to somebody whose attempt may have finished, when two approvals fit and one would have to be guessed, or when the records of the machine that led before are lost.
- **A maturation path.** Kept. Nothing acts by itself here that has to be watched first. A session asks, the server looks up what the person has approved, and without an approval the same card opens as before.
- **No deferrals.** Kept. The proof with two machines is in the cases, with the real server and an invented signer. The look after the installation repeats it on a test agent; it has an owner and a day outside this record.

### Framework generality

The same for every framework: a session asks the server, and the server tells who it is from the session itself.

## Member: An email the leading machine has sent counts as sent

- **Harm:** An agent on several machines lets one of them, the leading one, send its emails to the owner. Another machine hands the email over and reads the answer. It looked for the number of the email in the wrong part of the answer. By the code, an email that was really sent is therefore called failed, and a planned report also goes into the conversation. This was read in the code; how often it happened is not counted.
- **Smallest change:** The answer is read where the leading machine puts it. A refusal is passed on with its own reason. When no answer comes, nobody knows whether the email went out: the agent is told exactly that and that it must not send it again, and a planned report then also comes into the conversation with the line that this is not certain.
- **Left out on purpose:** Which machine sends, to whom, the limits and the check for secrets in an email stay as they are. An email that could not be handed over at all is still reported as such.

### Summary of the change

A sent email is called sent, and an unknown one is called unknown.

### Decision-point inventory

Was the email sent? Yes only when the leading machine says so. Not handed over? Only when the connection was never made or the machine refused before taking it over. Everything else is not known.

### 1. Over-block

None.

### 2. Under-block

An unknown result is not looked up by itself; the machine that handed the email over cannot see the list of the leading one.

### 3. Level-of-abstraction fit

Simplest sound route: The answer is read in one place that both callers use.

### Framework generality

The same for every framework: emails go through the server.

### 4. Signal and authority

No right is changed, and no email goes to anybody new. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The planned reports use the same reading. The way orders are handed over is the model and is not touched.

### 6. External surfaces

No page is changed. By the code, a planned report that was sent no longer also goes into the conversation.

### 7. Multi-machine posture

It concerns only an agent on several machines. On the leading machine itself nothing changes.

### 8. Rollback cost

Reverting calls sent emails failed again. Nothing stored changes.

### Conclusion

The answer of the other machine is read as it is written. To be looked at after the installation: the next planned report that goes out from a machine that does not lead is called sent and does not also come into the conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/email-recipe.test.ts, tests/e2e/email-sending-lifecycle.test.ts. To be looked at after the installation: the next planned report that goes out from a machine that does not lead is called sent and does not also come into the conversation.

### Seen before

- **Searched:** every place that hands an email to the leading machine and every place that reads such an answer; the same way for orders already reads it right.
- **Who calls it:** the route for an email to the owner and the planned reports.
- **Reused:** the signed call between the machines and its answer. Nothing new is stored.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **No manual work.** Kept. An unknown result is rare, and looking it up by itself would be a second call to the machine that has just not answered. The agent is told that the result is not certain and says so; the person has nothing to do.
- **No deferrals.** Kept. The cases use the real form of the answer. The look at the next planned report repeats it on running machines; it has an owner and a day outside this record.
- **Evidence for a repaired fault.** Right, and the sentences are corrected. The fault was read in the code and is shown by a case that fails without the repair. How often it happened is not known, and the record says so.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole code on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 47506726bf7f0525e76f568782fbadbdf2d11f45.

1. The answer without a sure result no longer points to a list that never holds the email. Changed after the first reading.
2. A scheduled report whose sending is not sure now comes into the conversation with the line that says so. Changed after the first reading.

Tier 1. Runtime file: src/commands/server.ts, src/email/emailCore.ts, src/server/AgentServer.ts, src/server/emailRoutes.ts. Test file: tests/unit/email-recipe.test.ts, tests/e2e/email-sending-lifecycle.test.ts.

- **Harm removed.** An agent on several machines lets one of them, the leading one, send its emails to the owner. Another machine hands the email over and reads the answer. It looked for the number of the email in the wrong part of the answer. By the code, an email that was really sent is therefore called failed, and a planned report also goes into the conversation. This was read in the code; how often it happened is not counted.
- **Smallest change.** The answer is read where the leading machine puts it. A refusal is passed on with its own reason. When no answer comes, nobody knows whether the email went out: the agent is told exactly that and that it must not send it again, and a planned report then also comes into the conversation with the line that this is not certain.
- **Left out on purpose.** Which machine sends, to whom, the limits and the check for secrets in an email stay as they are. An email that could not be handed over at all is still reported as such.
- **Over-block and under-block.** An email whose answer was lost and that really did not go out is not sent again by itself. A second email to a person is the worse mistake.
- **Failure.** Without an answer the result is called not known, and a planned report also comes into the conversation, with that line.
- **Does the server wait?** No. The same call with the same time limit of fifteen seconds.
- **Layer and authority.** No right is changed, and no email goes to anybody new. See docs/signal-vs-authority.md.
- **Multi-machine posture.** It concerns only an agent on several machines. On the leading machine itself nothing changes.
- **External surfaces.** No page is changed. By the code, a planned report that was sent no longer also goes into the conversation.
- **Rollback.** Reverting calls sent emails failed again. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that hands an email to the leading machine and every place that reads such an answer; the same way for orders already reads it right.
- **Who calls it:** the route for an email to the owner and the planned reports.
- **Reused:** the signed call between the machines and its answer. Nothing new is stored.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **No manual work.** Kept. An unknown result is rare, and looking it up by itself would be a second call to the machine that has just not answered. The agent is told that the result is not certain and says so; the person has nothing to do.
- **No deferrals.** Kept. The cases use the real form of the answer. The look at the next planned report repeats it on running machines; it has an owner and a day outside this record.
- **Evidence for a repaired fault.** Right, and the sentences are corrected. The fault was read in the code and is shown by a case that fails without the repair. How often it happened is not known, and the record says so.

### Framework generality

The same for every framework: emails go through the server.

## Member: Give back space after hiding a request on Home

- **Harm:** After someone tapped Hide on Home, a single line of text still occupied the space of the full request. On a phone the closed row occupied 224 pixels.
- **Smallest change:** Home keeps space for the first request while it loads. A tap on Hide releases that space and leaves a compact row. Opening the request again restores the larger area.
- **Left out on purpose:** The headline still has room for a late status update. Home starts open each time. This change does not save a preference or change which requests appear.

### Summary of the change

After someone tapped Hide on Home, a single line of text still occupied the space of the full request. On a phone the closed row occupied 224 pixels. Home keeps space for the first request while it loads. A tap on Hide releases that space and leaves a compact row. Opening the request again restores the larger area.

### Decision-point inventory

Home keeps space for the first request while it loads. A tap on Hide releases that space and leaves a compact row. Opening the request again restores the larger area. The browser uses the existing open state of the request strip. A delayed reply from another machine does not determine its height.

### 1. Over-block

The headline still has room for a late status update. Home starts open each time. This change does not save a preference or change which requests appear.

### 2. Under-block

A narrow row must leave enough room to reopen the request. The check fails if the closed row is shorter than 44 pixels or taller than 64, if the next control shifts after a late response, or if the page scrolls sideways.

### 3. Level-of-abstraction fit

Simplest sound route: Keep the initial reservation. On Hide, use the existing closed state to lower the minimum without limiting larger text. On reopening, restore the original reservation. A late reply leaves the state and the next control in place.

### Framework generality

The layout responds to a browser control independently of which agent is running.

### 4. Signal and authority

No change to permissions or saved data. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Reopening restores the space for the full request. Other pages retain their existing layout.

### 6. External surfaces

The Home page reserves space for a request before the first response. Only an explicit tap on Hide changes the size of that area.

### 6b. Operator-surface quality

Hide keeps its existing meaning. The closed row remains a target large enough to reopen. The user can return to the full request without leaving Home. The first drawing still makes room for a delayed answer.

### 6c. Delight the user

After Hide, the request takes one row. On the phone the status control moves up 200 pixels. On the computer it moves up 172 pixels. The open views in the review show that reopening restores the original height.

Before: upgrades/side-effects/shots/home-hide/before-closed-390.png

After: upgrades/side-effects/shots/home-hide/after-closed-390.png

Before: upgrades/side-effects/shots/home-hide/before-closed-1280.png

After: upgrades/side-effects/shots/home-hide/after-closed-1280.png

### 7. Multi-machine posture

The browser uses the existing open state of the request strip. A delayed reply from another machine does not determine its height.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The control moves only when the person changes the layout. The original browser test measured 224 pixels after Hide. At phone and desktop widths the repaired version releases more than 100 pixels and keeps the next control steady while a delayed response arrives.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The page adds no background work.

### Evidence pointers

tests/integration/console-project-list-first-screen.test.ts. The original browser test measured 224 pixels after Hide. At phone and desktop widths the repaired version releases more than 100 pixels and keeps the next control steady while a delayed response arrives.

### Seen before

- **Searched:** The Home layout, the request strip and the browser check for delayed answers.
- **Found:** The open and closed states shared a large height reservation.
- **Reused:** The existing open state identifies when the person has tapped Hide.

### Constitution check

The review checked 113 standards and raised two questions.

**Judgment Within Floors.** The compact control already has a 44-pixel minimum height. The browser check measures a short label at the default text size. Its 64-pixel upper bound allows 20 pixels beyond the tap target in that fixture and catches the original 224-pixel gap. The stylesheet sets a minimum and places no maximum on the height. Larger text can use more space. The check does not certify enlarged text.

**Simplest robust route.** The initial view keeps its existing reservation. Only the explicit closed state reduces the minimum space. Reopening restores it, and the delayed answer cannot change the closed state. The browser checks the vertical position of the next control and that the document fits the frame. No new listener, timer or persistent preference is needed.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS. Another session approved the code on 27 December 2026. The builder checked the browser on 28 December using an invented request and delayed replies on the release with the phone width correction.

At 390 pixels wide, Hide reduced the request panel from 224 to 44 pixels. At 1280 pixels wide, it went from 188 to 44 pixels. The status control moved up by 200 and 172 pixels respectively when Hide was tapped. It stayed in place when the delayed replies arrived. Reopening the request restored its original height at both widths. The phone preview still shortens the long question, which is shown in full in the heading and expanded request. The pictures cover the dark theme at the default text size.

The closed request at 390 pixels appears in before-closed-390.png and after-closed-390.png.

The open request at 390 pixels appears in before-open-390.png and after-open-390.png.

The closed request at 1280 pixels appears in before-closed-1280.png and after-closed-1280.png.

The open request at 1280 pixels appears in before-open-1280.png and after-open-1280.png.

Tier 1. Runtime file: dashboard/console/console.css. Test file: tests/integration/console-project-list-first-screen.test.ts.

- **Harm removed.** After someone tapped Hide on Home, a single line of text still occupied the space of the full request. On a phone the closed row occupied 224 pixels.
- **Smallest change.** Home keeps space for the first request while it loads. A tap on Hide releases that space and leaves a compact row. Opening the request again restores the larger area.
- **Left out on purpose.** The headline still has room for a late status update. Home starts open each time. This change does not save a preference or change which requests appear.
- **Over-block and under-block.** The headline still has room for a late status update. Home starts open each time. This change does not save a preference or change which requests appear.
- **Failure.** A narrow row must leave enough room to reopen the request. The check fails if the closed row is shorter than 44 pixels or taller than 64, if the next control shifts after a late response, or if the page scrolls sideways.
- **Does the server wait?** The style adds no request, timer or wait.
- **Layer and authority.** No change to permissions or saved data. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The browser uses the existing open state of the request strip. A delayed reply from another machine does not determine its height.
- **External surfaces.** The Home page reserves space for a request before the first response. Only an explicit tap on Hide changes the size of that area.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Check the closed row and the position of the next control during a delayed reply.

### Seen before

- **Searched:** The Home layout, the request strip and the browser check for delayed answers.
- **Found:** The open and closed states shared a large height reservation.
- **Reused:** The existing open state identifies when the person has tapped Hide.

### Constitution check

The review checked 113 standards and raised two questions.

**Judgment Within Floors.** The compact control already has a 44-pixel minimum height. The browser check measures a short label at the default text size. Its 64-pixel upper bound allows 20 pixels beyond the tap target in that fixture and catches the original 224-pixel gap. The stylesheet sets a minimum and places no maximum on the height. Larger text can use more space. The check does not certify enlarged text.

**Simplest robust route.** The initial view keeps its existing reservation. Only the explicit closed state reduces the minimum space. Reopening restores it, and the delayed answer cannot change the closed state. The browser checks the vertical position of the next control and that the document fits the frame. No new listener, timer or persistent preference is needed.

### Framework generality

The layout responds to a browser control independently of which agent is running.
