# Side-Effects Review — Group: one alarm for one project problem, documents finish steps, and notices lead with you

**Version / slug:** `group-one-alarm-documents-notices`

**Change class:** correction — corrects: observed: one failed delivery and a later failure to read its evidence could alert the same internal team twice, and repeated attempts to wake the project could add another alert; and a step whose check is a published document could never count as done, because nothing read the document, although the guide says that the leading machine does; and ordering a long history compared each change with other changes repeatedly and could delay unrelated requests; and on 28 December 2026 most unread notices on the Notifications page were reports of the watch programs the agent runs, and the notices meant for the person stood between them — surface: the monitoring of projects, the checks of project steps, documents and the list of documents, and the Notifications page of the dashboard and the list behind it

1. **Harm, one per member:** (1) A request that seemed lost and, a little later, evidence that could not be read each sent somebody to investigate. Repeated attempts to wake the project could add one more alert. (2) A project step with the check "document published" could never count as done, because no part of the program looked for the document. A finished step stayed on the list of open steps. (3) To open a document with many changes the server compared each change with the others again and again. Other requests waited meanwhile. (4) The Notifications page mixed what the programs of the agent report to the agent with what is meant for the person, who had to search for the few notices that concern them.
2. **Smallest change:** (1) A project keeps one open alarm that names every cause. Before sending, the agent looks once more for the receipt of the delivery. LIVE: the grouping is on with the installation; a message for diagnosis goes out only after `projectMomentum.diagnosticsConversationKey` is set on every computer that can lead. (2) One reader for the kind of check that the guide already describes. LIVE: on with the installation. (3) The server looks only at the earliest open change of each stream and takes the first one that may come, with the same rule for ties. LIVE: on with the installation. (4) One list of known reports, one filter, one number in the answer, and one closed section on the page that opens with a tap. LIVE: on with the installation, on the Notifications page.
3. **Left out:** (1) The history of repair attempts stays as it is. Questions about approval, security and sign-in keep their ways. (2) The other kinds of checks stay as they are, and so does the rule that an independent judgment is needed before a step counts as done. (3) The work still grows with the number of changes times the number of streams; the measured documents had few streams. Histories that contradict themselves keep the earlier fallback order. (4) Which notices are written stays as it is. There is no new setting, no second page and no model that judges a notice.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Related signs of one project problem lead to one alarm | group-one-alarm-documents-notices.md | upgrades/side-effects/one-alarm-documents-notices.eli16.md |
| A published document can finish a project step | group-one-alarm-documents-notices.md | upgrades/side-effects/one-alarm-documents-notices.eli16.md |
| A document with a long history opens with less work | group-one-alarm-documents-notices.md | upgrades/side-effects/one-alarm-documents-notices.eli16.md |
| The Notifications page leads with what is for the person | group-one-alarm-documents-notices.md | upgrades/side-effects/one-alarm-documents-notices.eli16.md |

S2270 and S2150 both change src/server/projectMomentumRuntime.ts: S2270 the evidence for a new try and the place of an alarm, S2150 the reader of a published document. S2270 and S2150 both add cases to tests/unit/ProjectMetricsService.test.ts, each for its own part. S2150 is built on top of S2270, so both are already joined there. The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each belongs to what a person is told about the work: one alarm for one problem, a step that is really done, a document that opens sooner, and notices that lead with the person, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** A document that is found published is evidence for its own step only; whether a project stands still is still read from its movement. An alarm about a project is not among the known reports that fold.
- **Which setting removes it?** For the alarms a revert does, together with the earlier setting for the diagnosis. For the published document a revert does. For the documents a revert does. For the Notifications page a revert does.

## Side-effects questions

1. **Over-block:** A counter that was set back can look like progress for up to a day. A step stays open while the leading machine cannot read the document. No change is left out that was shown before. No notice is refused or held back. A report that folds is one tap away.
2. **Under-block:** When evidence is missing, a real problem can stay visible until the next pass. A destination that keeps refusing can leave the alarm open. A published document proves only that it is published; it proves no number and no claim in it. A document that very many computers write to still takes longer. A kind of report that the list does not know stays on top.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** An alarm carries information only and gives no right to approve, repair or sign in. The result is one piece of evidence; the judgment is made as before. No right is touched. The rule sorts a list and stops no message. See docs/signal-vs-authority.md.
5. **Interactions:** A document that is found published is evidence for its own step only; whether a project stands still is still read from its movement. An alarm about a project is not among the known reports that fold. When it is not clear whether a message arrived, the agent notes that and does not send again by itself. A definite refusal allows another attempt, an hour later after repeated refusals. Every fault while reading gives "couldn’t check", and the step stays open. The order that people see is the same as before, also for changes made at the same moment. When the section cannot be read, it says so and offers another try; the notices on top do not depend on it.
6. **External surfaces:** The view of a project shows related causes together; the messages stay internal; The result of a project step, and one line in the guide for the checks of project steps; A long document and the list of documents need less work of the server; GET /notifications/quiet leaves these reports out when no category and no conversation is asked for, and says their number as ownReports; with category=own-reports it gives only them.
7. **Multi-machine posture:** Every computer reads the shared journal; the grouping holds once all of them have this version. Only the machine that leads runs this check, with the documents it holds; without the document it answers "couldn’t check" and tries again later. Every computer reaches the same order; the stored changes stay as they are. Each computer sorts its own notices and tells its number, and the page adds them up; one with an older version keeps its reports on top until its update.
8. **Rollback cost:** revert the commit, or one member's files. The journal stays; an older version may show the causes separately again. The check answers "couldn’t check" again; results that were written stay in the record. The earlier way of ordering comes back; nothing is stored. The reports stand among the notices again; no stored data changes its form.

## Framework generality

The journal and the messages are the same for every engine. The check is the same for every engine. Documents are the same for every engine. The notices are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The alarms, joined with main, on 29 December 2026: without the repair 32 cases fail; 29 of them are planned cases that fail on an expectation and count as evidence. With it all 20277 cases of the 168 named files pass, on Linux and on the Mac mini; 13 more are switched off in main itself.
- The published document, joined with main, on 29 December 2026: without the repair but with the new tests exactly the six planned cases of 124 fail. With it all 20339 cases of the 206 named files pass, on Linux and on a Mac; 13 more are switched off in main itself.
- The order of changes, joined with main, on the Mac mini on 29 December 2026: without the repair but with the new test exactly the one planned case of 6 fails. With it all 243 cases of the 18 named files pass, none skipped.
- The Notifications page, joined with main, on 29 December 2026: without the repair but with the new tests exactly the nine planned cases of 11 fail. With it all 893 cases of the 46 named files pass, on Linux and on a Mac, none skipped.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part. No page changes for this part. One closed section is new on the Notifications page, and the number on top counts only what is for the person.

## 6c. Delight the user

Fewer alarms say more, and the page of notices begins with what is meant for the person.

The pictures come from a real browser with invented content.

The page with the section closed, 390 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-390.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-closed-390.png

The section opened, 390 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-390.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-open-390.png

All notices, read ones too, 390 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-390.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-all-390.png

The page with the section closed, 1280 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-1280.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-closed-1280.png

The section opened, 1280 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-1280.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-open-1280.png

All notices, read ones too, 1280 points wide:

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-1280.png
- After: upgrades/side-effects/shots/own-reports-stand-folded/after-all-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing pass; no new timer. The document is read in the look that runs the other checks anyway. No loop. No loop.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The journal, the pass and the messages existed; only the grouping and the second look are new. The kind of check stood in the guide; its reader is new. The rule of the order existed; only the way to it is shorter. The page and its notices existed; only the reports of the agent are kept apart.

## Constitution check

Checked for each change by 29 December 2026 (one check for the alarms; one check for the published document; one check for the documents; one check for the Notifications page), every run completed; every point is answered in the member's record: One completed check for the alarms against 113 standards with three findings; all are answered in its record, One completed check for the published document against 113 standards with three points: one made the text more exact, all are answered in its record, One completed check for the order of changes against 113 standards; each finding is answered in its record, One completed check for the Notifications page against 113 standards with three possible points, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/own-reports-stand-folded/before-390.png, upgrades/side-effects/shots/own-reports-stand-folded/after-closed-390.png, upgrades/side-effects/shots/own-reports-stand-folded/after-open-390.png, upgrades/side-effects/shots/own-reports-stand-folded/after-all-390.png, upgrades/side-effects/shots/own-reports-stand-folded/before-1280.png, upgrades/side-effects/shots/own-reports-stand-folded/after-closed-1280.png, upgrades/side-effects/shots/own-reports-stand-folded/after-open-1280.png, upgrades/side-effects/shots/own-reports-stand-folded/after-all-1280.png. Before, five invented notices stood in one list. Now the two that are for the person stand on top, and below them the closed section "The agent’s own reports (3)". Opened, it begins with "What its watch programs told the agent. It handles these itself." and shows the three reports, each with its own button. With read notices shown too, a report that was marked stays there and says "Read." A computer that did not answer is named under the reports.

## Member: Related signs of one project problem lead to one alarm

- **Harm:** One failed delivery and a later failure to read its evidence could alert the same internal team twice. Repeated attempts to wake the project could add another alert.
- **Smallest change:** Keep one open alarm for the project and show the separate causes together. Check for a receipt again before sending. Acknowledging an alert leaves unresolved causes open.
- **Left out on purpose:** Repair attempts keep their own history. Approval, security and sign-in decisions keep their existing routes. An open request that never joined an alarm is withdrawn after a day without sending. If the cause still stands, it does not automatically create a second request.

### Summary of the change

Keep one open alarm for the project and show the separate causes together. Check for a receipt again before sending. Acknowledging an alert leaves unresolved causes open.

### Decision-point inventory

- An alarm carries information only. It grants no authority to approve, repair or sign in. The existing action gate can hold a repeated wake without consuming an attempt.
- If the agent cannot tell whether a message arrived, it records the uncertainty and avoids an automatic second send. A definite refusal permits another attempt.

### 1. Over-block

A counter reset can look like progress when a lower number is better. If evidence is missing, a genuine problem may stay visible until the next check. A fresh cause can raise another alarm after resolution.

### 2. Under-block

If the agent cannot tell whether a message arrived, it records the uncertainty and avoids an automatic second send. A definite refusal permits another attempt.

### 3. Level-of-abstraction fit

Simplest sound route: Keep one open alarm for the project and show the separate causes together. Check for a receipt again before sending. Acknowledging an alert leaves unresolved causes open.

### Framework generality

The server uses the same journal and message service across session engines.

### 4. Signal and authority

An alarm carries information only. It grants no authority to approve, repair or sign in. The existing action gate can hold a repeated wake without consuming an attempt. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Each machine reads the shared journal. Use the updated readers across the pool before relying on grouping. A local lock alone cannot coordinate machines.

### 6. External surfaces

The existing project view shows related causes. Delivery stays internal.

### 7. Multi-machine posture

Each machine reads the shared journal. Use the updated readers across the pool before relying on grouping. A local lock alone cannot coordinate machines.

### 8. Rollback cost

Revert the commit and restore the prior diagnostics setting. Keep the journal. Older readers may show separate causes again and may not understand the additional alarm fields.

### Conclusion

Repair attempts keep their own history. Approval, security and sign-in decisions keep their existing routes. An open request that never joined an alarm is withdrawn after a day without sending. If the cause still stands, it does not automatically create a second request. The checks cover both arrival orders, a restart, a receipt between passes and a new problem after resolution.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing scheduler owns the pass. Grouping adds no scheduler. The existing pass checks an unresolved cause against current evidence, then looks for a previous delivery or an uncertain send before dispatch. A confirmed send suppresses a repeat to that destination. After repeated refusals the service waits an hour before another attempt. Persistent refusal can leave the alarm open indefinitely. An acknowledgment alone cannot resolve it.

### Evidence pointers

tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-routes.test.ts, tests/unit/ChiefOfStaffActionProtocol.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/MomentumCaptureService.test.ts, tests/unit/MomentumOwnerFix.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/projectMomentumS12bWiring.test.ts. The checks cover both arrival orders, a restart, a receipt between passes and a new problem after resolution.

### Seen before

One failed delivery and a later failure to read its evidence could alert the same internal team twice. Repeated attempts to wake the project could add another alert.

### Constitution check

The run on 29 December 2026 at 03:32 Pacific checked 113 standards and returned three findings. The responses follow.

A project can improve without finishing. A reading from before a counter reset can mislead the comparison. Project Metrics and Project Momentum chose one day from the wake as the longest time to rely on a single observation of improvement. The deadline returns the project to the usual decision process. It does not force a wake.

Grouping adds no scheduler. The existing pass checks an unresolved cause against current evidence, then looks for a previous delivery or an uncertain send before dispatch. A confirmed send suppresses a repeat to that destination. After repeated refusals the service waits an hour before another attempt. Persistent refusal can leave the alarm open indefinitely. An acknowledgment alone cannot resolve it.

The shortest route uses the existing project request and its journal. It starts when a project has an unresolved escalation, retains separate causes, and ends when evidence settles the last cause. A missing destination leaves the issue visible locally. No additional delivery service or operator approval path is needed.

### Second-pass review

**Reviewer:** Claude Builder Four, Project Momentum and Project Metrics

**Verdict:** PASS on the code.

Claude Builder Four checked the implementation and the joined lines. Project Momentum checked the behavior and Project Metrics checked the comparison across readings. The keyed lookup remains immediately before the complete retry check. The move to the release kept all five lines and both patches unchanged.

Claude Builder Four checked three test changes on both heads. The integration test removes its temporary directory through the safe filesystem service. The metrics test now reads at the 120-minute boundary. With equal timestamps, the other request went first and the sample stayed pending without being sent until the next pass withdrew it. Giving the sample a one-millisecond lead exercises receipt arrival between lookup and sending. The assertions and production code are unchanged.

A full replay then caught two missing withdrawals. An expired open request from before grouping now receives its withdrawal record. An attached alarm still requires evidence before it closes. A third replay counted attachment and dispatch records as new requests. It now checks one initial request, a single identifier across the records and one actual send.
Claude Builder Four checked the withdrawal condition and the new replay assertions. An ungrouped request can expire unsent after a day. The same cause does not automatically raise a replacement.

Claude Builder Four checked the new replay setup. Only this case sets a diagnosis recipient. There must be exactly one send and it must go to that conversation. The runtime comment explaining why an unknown answer prevents action moved inside the error handler. The handler still returns the same value.
The reader checked the final comment on the write gate. A failed read keeps that gate closed.
The final comment is at the end of the gate line so the wiring check can still verify the full call. The fallback and text reader checks both passed.

The reader checked the last test fixture on both heads. The case supplies its own invented Chief conversation and confirms that it cannot receive a diagnosis. The executable code is unchanged.

Tier 1. Runtime file: src/core/ChiefOfStaffActionProtocol.ts, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffStore.ts, src/core/MomentumCaptureService.ts, src/core/MomentumOwnerFix.ts, src/core/MomentumOwnerFixService.ts, src/core/ProjectMomentumFold.ts, src/core/ProjectMomentumRecords.ts, src/server/ProjectMetricsService.ts, src/server/projectMomentumCaptureRuntime.ts, src/server/projectMomentumRoutes.ts, src/server/projectMomentumRuntime.ts, src/server/projectMomentumS10Runtime.ts, src/server/projectMomentumS12bWiring.ts. Test file: tests/e2e/project-momentum-alive.test.ts, tests/integration/project-momentum-routes.test.ts, tests/unit/ChiefOfStaffActionProtocol.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/MomentumCaptureService.test.ts, tests/unit/MomentumOwnerFix.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/projectMomentumS12bWiring.test.ts.

- **Harm removed.** One failed delivery and a later failure to read its evidence could alert the same internal team twice. Repeated attempts to wake the project could add another alert.
- **Smallest change.** Keep one open alarm for the project and show the separate causes together. Check for a receipt again before sending. Acknowledging an alert leaves unresolved causes open.
- **Left out on purpose.** Repair attempts keep their own history. Approval, security and sign-in decisions keep their existing routes. An open request that never joined an alarm is withdrawn after a day without sending. If the cause still stands, it does not automatically create a second request.
- **Over-block and under-block.** A counter reset can look like progress when a lower number is better. If evidence is missing, a genuine problem may stay visible until the next check. A fresh cause can raise another alarm after resolution.
- **Failure.** If the agent cannot tell whether a message arrived, it records the uncertainty and avoids an automatic second send. A definite refusal permits another attempt.
- **Does the server wait?** The server awaits the existing journal and delivery calls during the background check. It does not wait for a reply. A qualifying improvement can defer a repeat wake for at most 24 hours after that wake.
- **Layer and authority.** An alarm carries information only. It grants no authority to approve, repair or sign in. The existing action gate can hold a repeated wake without consuming an attempt. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads the shared journal. Use the updated readers across the pool before relying on grouping. A local lock alone cannot coordinate machines.
- **External surfaces.** The existing project view shows related causes. Delivery stays internal.
- **Rollback.** Revert the commit and restore the prior diagnostics setting. Keep the journal. Older readers may show separate causes again and may not understand the additional alarm fields.
- LIVE: After installation, configure projectMomentum.diagnosticsConversationKey on each computer that can lead. Project Momentum confirms the internal destination and Machine Stewardship applies it. Verify one receipt and no repeat. Without this setting a diagnosis stays recorded but unsent.

### Seen before

One failed delivery and a later failure to read its evidence could alert the same internal team twice. Repeated attempts to wake the project could add another alert.

### Constitution check

The run on 29 December 2026 at 03:32 Pacific checked 113 standards and returned three findings. The responses follow.

A project can improve without finishing. A reading from before a counter reset can mislead the comparison. Project Metrics and Project Momentum chose one day from the wake as the longest time to rely on a single observation of improvement. The deadline returns the project to the usual decision process. It does not force a wake.

Grouping adds no scheduler. The existing pass checks an unresolved cause against current evidence, then looks for a previous delivery or an uncertain send before dispatch. A confirmed send suppresses a repeat to that destination. After repeated refusals the service waits an hour before another attempt. Persistent refusal can leave the alarm open indefinitely. An acknowledgment alone cannot resolve it.

The shortest route uses the existing project request and its journal. It starts when a project has an unresolved escalation, retains separate causes, and ends when evidence settles the last cause. A missing destination leaves the issue visible locally. No additional delivery service or operator approval path is needed.

### Framework generality

The server uses the same journal and message service across session engines.

## Member: A published document can finish a project step

- **Harm:** a step with the check “document published” could never count as done. The guide says that the leading machine runs this check, but no part of the program did. Seen with version 1.3.2894: such a step was finished and stayed on the list of open steps.
- **Smallest change:** one reader for the kind of check that the guide already describes. No new setting and no new kind of check.
- **Left out on purpose:** the other kinds of checks, and the rule that an independent judgment is needed before a step counts as done.

### Summary of the change

publishedVersion in the document service answers only with the version, for exactly this project. MomentumCheckService runs the check on the leading machine. MomentumJudgeService refuses it for a step with a measured target, reads it again before the judgment and before writing, and tells the judge that being published proves nothing else.

### Decision-point inventory

Whether a step may count as done: the document is published here in the wanted version, the step has no measured target, and an independent judgment agrees.

### 1. Over-block

If the leading machine cannot read the document or the measured targets of the project, the step stays open although the document may be there.

### 2. Under-block

The check does not know what the document says. A judgment that accepts a poor document is possible, as with every other check.

### 3. Level-of-abstraction fit

Simplest sound route: the check stands beside the other read-only checks, and the document service alone decides who may read a document.

### Framework generality

A project keeps a list of steps. Each step names a check that shows when it is done. One kind of check says: the document has been published.

### 4. Signal and authority

It gives no new authority. A result of the check is one piece of evidence; the judgment is made as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A project’s own word does not finish such a step, with or without this change. The checks for merged changes, test runs and measured numbers are unchanged.

### 6. External surfaces

The result of a project step, and one line in the guide for the checks of project steps.

### 7. Multi-machine posture

Only the machine that leads runs this check, with the documents it holds itself. If it has not received the document yet, the answer is “couldn’t check” and it tries again later. The result is written into the shared record like that of the other checks.

### 8. Rollback cost

Reverting the commit makes the check answer “couldn’t check” again. Results that were written stay in the record.

### Conclusion

The check that the guide describes now exists. To be looked at after the installation: whether the first step with this check gets a result, and whether steps with a measured target stay open when only a document is there.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The check runs only while the step is open and accepted. After an answer “couldn’t check” the next try waits 30 minutes, then twice as long each time, up to four hours. Once it has passed, the result stands and is not made again.

### Evidence pointers

tests/unit/MomentumCheckService.test.ts, tests/unit/MomentumJudgeService.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/documents-service.test.ts, tests/integration/documents-routes.test.ts, tests/e2e/documents-alive.test.ts. To be looked at after the installation: whether the first step with this check gets a result, and whether steps with a measured target stay open when only a document is there.

### Seen before

- **What is checked:** the document exists, belongs to exactly this project, can be read, and has the wanted version or a newer one.
- **How a step names it:** the number of the document, and if wanted `#` and the lowest version. Without a version any complete one is enough.
- **Being published proves only that.** It proves no number and no claim in the document. A step with a measured target cannot be finished by a document, also not when an earlier judgment accepted it.
- **An independent judgment is still needed.** A project cannot finish such a step by its own word.
- **It is read again** before the judgment and once more before the result is written. If the document cannot be read any more by then, the step stays open.
- **No hint about other documents:** missing, too old, unreadable or of another project all give the same answer, “couldn’t check”. No title and no text of a document goes into the result.
- **Limit:** a step stays open while the leading machine cannot read the document or cannot say whether the step has a measured target.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named three points. One made the text more exact, two are answered here.

- **A document that can never be read.** The tries are bounded by the rule that exists for all checks: after “couldn’t check” the next one waits 30 minutes, then twice as long each time, up to four hours. This now stands in the text. No model is asked while the document cannot be read.
- **The look after the installation.** It is no part of the change that was left out. The behaviour itself is covered by the cases, and the look stands in the list of looks after installations, with the project that owns the checks as reader.
- **What proves the repair.** The reader read the code and ran nothing; that is said openly. The proof is the pair of runs named in this record: the planned cases fail on the code before, and they are green with the change, also over the real web route.

### Second-pass review

**Reviewer:** echo-claude-builder-two, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on 1fe8cf7aba172d80199146dd263fcbe155059204

- The last revision differs from the one before only in two test files. The new cases run the real way: publication over the web route, the check in the running server, and another conversation gets nothing.
- The meaning was read by the project that owns the checks: PASS on 28 December 2026 on the revision before, whose source lines are the same. A newer version meets the minimum on both reads, lost access prevents the end, and measured targets still need their measure.
- One line of a test helper that this change brought already stands on the newer release, so it is no longer part of the difference.

Laid on a newer release as 5834ddb7d0e3749ca947318f4e2565708ab08ba0: its added and removed lines equal those that were read, compared by program, except the one test line named above.

Laid on the change it stands on, as c25771f4171e71dc2a20ee92af33f71e61b32f36: own lines equal again. The one joined place, two import lines in src/server/projectMomentumRuntime.ts, was read by the builder of that other change, who did not make the join: both imports are kept correctly.

Laid on the sealed change it stands on, as 885fb0dfd86055ce5b05e65d437482fc247302b5: own lines equal again, compared by program.

For the seal as cd99a65e01698a2e42d1e7f2b8472a27e42f9ae4: only the plain overview of the specification, one line under its related work and the stamp were added; no line of code or test differs.

Tier 1. Runtime file: src/commands/server.ts, src/core/MomentumCheckService.ts, src/core/MomentumJudgeService.ts, src/core/MomentumJudgment.ts, src/core/MomentumSelfJudge.ts, src/documents/service.ts, src/server/AgentServer.ts, src/server/projectMomentumChecksRuntime.ts, src/server/projectMomentumMetricCheck.ts, src/server/projectMomentumRuntime.ts, docs/specs/project-momentum-registry-additions.md. Test file: tests/unit/MomentumCheckService.test.ts, tests/unit/MomentumJudgeService.test.ts, tests/unit/ProjectMetricsService.test.ts, tests/unit/documents-service.test.ts, tests/integration/documents-routes.test.ts, tests/e2e/documents-alive.test.ts.

- **Harm removed.** A step with the check “document published” could never count as done. The guide says that the leading machine runs this check, but no part of the program did. Seen with version 1.3.2894: such a step was finished and stayed on the list of open steps.
- **Smallest change.** One reader for the kind of check that the guide already describes. No new setting and no new kind of check.
- **Left out on purpose.** The other kinds of checks, and the rule that an independent judgment is needed before a step counts as done.
- **Over-block and under-block.** Over-block and under-block: when a document counts.
- **Failure.** Every fault while reading gives “couldn’t check”, and the step stays open.
- **Does the server wait?** Nobody waits. The document is read on the machine that leads, in the look that runs the other checks anyway. The question to the model that judges a finished step is the one of before, with one paragraph more.
- **Layer and authority.** It gives no new authority. A result of the check is one piece of evidence; the judgment is made as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads runs this check, with the documents it holds itself. If it has not received the document yet, the answer is “couldn’t check” and it tries again later. The result is written into the shared record like that of the other checks.
- **External surfaces.** The result of a project step, and one line in the guide for the checks of project steps.
- **Rollback.** Reverting the commit makes the check answer “couldn’t check” again. Results that were written stay in the record.
- LIVE: on with the installation

### Seen before

- **What is checked:** the document exists, belongs to exactly this project, can be read, and has the wanted version or a newer one.
- **How a step names it:** the number of the document, and if wanted `#` and the lowest version. Without a version any complete one is enough.
- **Being published proves only that.** It proves no number and no claim in the document. A step with a measured target cannot be finished by a document, also not when an earlier judgment accepted it.
- **An independent judgment is still needed.** A project cannot finish such a step by its own word.
- **It is read again** before the judgment and once more before the result is written. If the document cannot be read any more by then, the step stays open.
- **No hint about other documents:** missing, too old, unreadable or of another project all give the same answer, “couldn’t check”. No title and no text of a document goes into the result.
- **Limit:** a step stays open while the leading machine cannot read the document or cannot say whether the step has a measured target.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named three points. One made the text more exact, two are answered here.

- **A document that can never be read.** The tries are bounded by the rule that exists for all checks: after “couldn’t check” the next one waits 30 minutes, then twice as long each time, up to four hours. This now stands in the text. No model is asked while the document cannot be read.
- **The look after the installation.** It is no part of the change that was left out. The behaviour itself is covered by the cases, and the look stands in the list of looks after installations, with the project that owns the checks as reader.
- **What proves the repair.** The reader read the code and ran nothing; that is said openly. The proof is the pair of runs named in this record: the planned cases fail on the code before, and they are green with the change, also over the real web route.

### Framework generality

A project keeps a list of steps. Each step names a check that shows when it is done. One kind of check says: the document has been published.

## Member: A document with a long history opens with less work

- **Harm:** Ordering a long history compared each change with other changes repeatedly and could delay unrelated requests.
- **Smallest change:** Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.
- **Left out on purpose:** After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.

### Summary of the change

Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.

### Decision-point inventory

Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.

### 1. Over-block

The same visibility checks apply to the ordered history. Nothing is saved between requests.

### 2. Under-block

After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.

### 3. Level-of-abstraction fit

Simplest sound route: The same visibility checks apply to the ordered history. Nothing is saved between requests.

### Framework generality

Long documents take less time to rebuild.

### 4. Signal and authority

The same visibility checks apply to the ordered history. Nothing is saved between requests. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Tests compare the reference order across streams, gaps, duplicates and cycles. A long alternating history bounds the number of dependency reads.

### 6. External surfaces

People opening documents and document lists.

### 7. Multi-machine posture

The same visibility checks apply to the ordered history. Nothing is saved between requests.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Check the earliest remaining change from each stream and select the first eligible one in the existing tie order. In a comparison on copied data the longest document took 4.9 milliseconds to rebuild at the median, down from 101.7 milliseconds. A separate comparison of six thousand generated histories found identical order.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. In a comparison on copied data the longest document took 4.9 milliseconds to rebuild at the median, down from 101.7 milliseconds. A separate comparison of six thousand generated histories found identical order.

### Evidence pointers

tests/unit/documents-fold-order.test.ts. In a comparison on copied data the longest document took 4.9 milliseconds to rebuild at the median, down from 101.7 milliseconds. A separate comparison of six thousand generated histories found identical order.

### Seen before

- **Searched:** src/documents/fold.ts
- **Who calls it:** People opening documents and document lists.
- **Reused:** Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.
- **Not used:** After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.

### Constitution check

The review checked 113 standards and raised one question.

- Rule 116. The simplestRobustRoute retains the original tie order and considers the smallest remaining sequence in each stream. Every later row depends on that earlier one. If a dependency covers any unplaced row in another stream, it covers the smallest one. Once that minimum exceeds the dependency it can only increase, so the scan can resume at the first blocker. Selecting the earliest eligible tie position gives the original next row. When no candidate qualifies, the original cycle fallback applies. A persistent index would add state to synchronize and invalidate without changing those decisions.

### Second-pass review

**Reviewer:** App Performance
**Verdict:** PASS on the code.

App Performance checked the order, the completed owner view and the cost of rebuilding documents. The independent comparison included reversed input and cyclic histories.

Tier 1. Runtime file: src/documents/fold.ts. Test file: tests/unit/documents-fold-order.test.ts.

- **Harm removed.** Ordering a long history compared each change with other changes repeatedly and could delay unrelated requests.
- **Smallest change.** Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.
- **Left out on purpose.** After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.
- **Over-block and under-block.** The same visibility checks apply to the ordered history. Nothing is saved between requests. After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.
- **Failure.** After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.
- **Does the server wait?** The change introduces no new network request or timer.
- **Layer and authority.** The same visibility checks apply to the ordered history. Nothing is saved between requests. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same visibility checks apply to the ordered history. Nothing is saved between requests.
- **External surfaces.** People opening documents and document lists.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

### Seen before

- **Searched:** src/documents/fold.ts
- **Who calls it:** People opening documents and document lists.
- **Reused:** Check the earliest remaining change from each stream and select the first eligible one in the existing tie order.
- **Not used:** After sorting, the work grows with the number of rows times the number of streams. The measured documents had few streams. Inconsistent histories keep the previous fallback order.

### Constitution check

The review checked 113 standards and raised one question.

- Rule 116. The simplestRobustRoute retains the original tie order and considers the smallest remaining sequence in each stream. Every later row depends on that earlier one. If a dependency covers any unplaced row in another stream, it covers the smallest one. Once that minimum exceeds the dependency it can only increase, so the scan can resume at the first blocker. Selecting the earliest eligible tie position gives the original next row. When no candidate qualifies, the original cycle fallback applies. A persistent index would add state to synchronize and invalidate without changing those decisions.

### Framework generality

Long documents take less time to rebuild.

## Member: The Notifications page leads with what is for you

- **Harm:** The Notifications page mixed what the agent's own programs report to the agent with what is meant for the person. A person had to search for the few notices that concern them, and a pull request that waited for a person's review could stand among routine reports.
- **Smallest change:** one list of known reports, one filter in the store, one number in the answer, and one section on the page that can be opened. This is the simplest way that holds: nothing is deleted, moved or marked as read.
- **Left out on purpose:** any change of which notices are written, a setting, a second page, and a model that judges a notice.

### Summary of the change

The agent's own reports are recognised by program and whole text, counted apart, and shown in one section that opens with a tap.

### Decision-point inventory

One: whether a notice is a known report of the agent itself. It decides only the place on the page.

### 1. Over-block

A letter between two agents that gives a bare order without a question, a please or another asking word folds. An agent reads and answers these letters.

### 2. Under-block

Two notices of one source within a minute still share one row, as before, so a second request can stand behind the first. A report whose wording changes, and a new report, stay on top until their form is added. The page is then longer, and nothing is hidden.

### 3. Level-of-abstraction fit

Simplest sound route: the store of the notices, because every reader of the list and every count then gets the same answer.

### Framework generality

No framework difference. The rule reads the text of a notice, whichever framework a session runs on.

### 4. Signal and authority

None is added. The rule sorts a list and stops no message. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part. The rule compares texts with known reports.

### 5. Interactions

The list of files behind the Stage-B canary names the new file as excluded, with its reason. Two notices of one source within a minute share one row. A report and a notice that stays on top no longer share one, because a row shows only its first text. The words for a notice that can only be marked on its own computer are unchanged.

### 6. External surfaces

GET /notifications/quiet leaves these reports out when no category and no conversation is asked for, and says their number as ownReports. With category=own-reports it gives only them. A question for one category or one conversation still gives everything. The count of unread notices and of notices over three days old no longer contains them.

### 6b. Operator-surface quality

The page shows the notices for the person first. Below them one closed line says how many reports of the agent itself there are. The reports are read only when somebody opens it.

### 6c. Delight the user

1. Clear visual hierarchy: what is for the person leads, the routine reports stand below in one line.
2. One obvious next action: open the section, or leave it closed.
3. Calm spacing and type: the same cards and sizes as before, far fewer at once.
4. No internal ids or raw formatting: computers are shown by name.
5. Polish matched across surfaces: phone and computer show the same words in the same place.

The pictures show the real page files with invented notices in Chrome on 29 December 2026. They do not show a live dashboard or a physical phone.

The page as it opens. Phone

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-390.png

![Before: The page as it opens. Phone](shots/own-reports-stand-folded/before-390.png)

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-closed-390.png

![After: The page as it opens. Phone](shots/own-reports-stand-folded/after-closed-390.png)

The page as it opens. Computer

- Before: upgrades/side-effects/shots/own-reports-stand-folded/before-1280.png

![Before: The page as it opens. Computer](shots/own-reports-stand-folded/before-1280.png)

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-closed-1280.png

![After: The page as it opens. Computer](shots/own-reports-stand-folded/after-closed-1280.png)

The section opened. Phone

- Before: none — new screen: there was no such section.

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-open-390.png

![After: The section opened. Phone](shots/own-reports-stand-folded/after-open-390.png)

The section opened. Computer

- Before: none — new screen: there was no such section.

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-open-1280.png

![After: The section opened. Computer](shots/own-reports-stand-folded/after-open-1280.png)

All notices, one report marked as read. Phone

- Before: none — new screen: there was no such section.

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-all-390.png

![After: All notices, one report marked as read. Phone](shots/own-reports-stand-folded/after-all-390.png)

All notices, one report marked as read. Computer

- Before: none — new screen: there was no such section.

- After: upgrades/side-effects/shots/own-reports-stand-folded/after-all-1280.png

![After: All notices, one report marked as read. Computer](shots/own-reports-stand-folded/after-all-1280.png)

### 7. Multi-machine posture

Each computer sorts its own notices and tells its number; the page adds them up. A computer with an older version sends no number and its reports stay on top until it is updated. A computer that does not answer is named, also inside the opened section.

### 8. Rollback cost

Revert the commit. No stored data changes its form.

### Conclusion

The page leads with what is for the person, and in doubt a notice stays in sight. The rule was tried on a saved list of real unread notices before the change: most of them are such reports and fold, and every notice that does not fit a known report as a whole stayed on top.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/own-reports-folded.test.ts, tests/e2e/notification-preferences-alive.test.ts. The rule was tried on a saved list of real unread notices before the change: most of them are such reports and fold, and every notice that does not fit a known report as a whole stayed on top.

### Seen before

- **Searched:** the store of quiet notices, its route, the read of other computers, the page, and the code that writes each of the folded reports.
- **Found:** no mark that says whether a notice is for a person. The name of the program alone is not enough, because one program also passes on requests.
- **Differs:** a report folds only when a known program wrote it and its whole text is a known report.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Do keywords decide what a letter between agents means?** They decide only its place on the page, and only towards showing it: an asking word, or a word for a person, keeps a letter on top. Every other text folds by its program and its whole known form. The limit is real and is accepted openly: a bare order from one agent to another, without any such word, folds. The letter is addressed to the agent, whose session reads all of it with a model and answers it. What the agent then needs from the person comes as a notice of its own, which stays on top. No model call is added for the place of a notice that the agent already reads.
- **Does the one-minute grouping hide a second request?** It can, today and after this change: two notices of one source within a minute share one row, which shows the first text and the number of occurrences. This change does not add or widen the grouping. It removes one case of it: a request can no longer vanish in the row of a report.
- **Who may see which notices and counts?** The same people as before. The page and its route keep their sign-in and their rules of access, and this change reads no notice that the route did not already give. The new number counts notices that the same reader could already list one by one.

### Second-pass review

**Reviewer:** Codex Builder Two, a session on another model family that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first four readings each asked for changes. A request could fold behind the known beginning of a report, share a row with a report, or stand in a letter from a source nobody knew. All of it was repaired and got cases of its own.
2. The fifth reading ran every check of the rule again and found the earlier examples on top.
3. A machine or topic name that holds a dash and is repeated exactly on the second line counts as a name.
4. Accepted openly: a fixed hint at the end of a known report, and a bare order from one agent to another, do not keep a notice on top.
5. The author opened the pictures before-390.png, before-1280.png, after-closed-390.png, after-closed-1280.png, after-open-390.png, after-open-1280.png, after-all-390.png and after-all-1280.png.
6. This is a reading. The test runs are listed apart.
7. After this reading one entry was added to the list of files behind the Stage-B canary: the new file is excluded, with its reason. The reviewer read it and found the reason accurate; the PASS holds for the final version.

Tier 1. Runtime file: src/messaging/ownReports.ts, src/data/stageBCertifiedSet.ts, src/messaging/QuietNotificationStore.ts, src/server/notificationRoutes.ts, src/server/notificationPoolRead.ts, dashboard/console/notifications.js. Test file: tests/unit/own-reports-folded.test.ts, tests/e2e/notification-preferences-alive.test.ts.

- **Harm removed.** The Notifications page mixed what the agent's own programs report to the agent with what is meant for the person. A person had to search for the few notices that concern them, and a pull request that waited for a person's review could stand among routine reports.
- **Smallest change.** One list of known reports, one filter in the store, one number in the answer, and one section on the page that can be opened. This is the simplest way that holds: nothing is deleted, moved or marked as read.
- **Left out on purpose.** Any change of which notices are written, a setting, a second page, and a model that judges a notice.
- **Over-block and under-block.** None is refused or held back. A report that folds is one tap away.
- **Failure.** If the section cannot be read, it says so and offers another try. The notices on top do not depend on it.
- **Does the server wait?** None. Each notice is judged once, when it is first listed.
- **Layer and authority.** None is added. The rule sorts a list and stops no message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer sorts its own notices and tells its number; the page adds them up. A computer with an older version sends no number and its reports stay on top until it is updated. A computer that does not answer is named, also inside the opened section.
- **External surfaces.** GET /notifications/quiet leaves these reports out when no category and no conversation is asked for, and says their number as ownReports. With category=own-reports it gives only them. A question for one category or one conversation still gives everything. The count of unread notices and of notices over three days old no longer contains them.
- **Rollback.** Revert the commit. No stored data changes its form.
- LIVE: with the installation, on the Notifications page; no setting has to be changed

### Seen before

- **Searched:** the store of quiet notices, its route, the read of other computers, the page, and the code that writes each of the folded reports.
- **Found:** no mark that says whether a notice is for a person. The name of the program alone is not enough, because one program also passes on requests.
- **Differs:** a report folds only when a known program wrote it and its whole text is a known report.

### Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Do keywords decide what a letter between agents means?** They decide only its place on the page, and only towards showing it: an asking word, or a word for a person, keeps a letter on top. Every other text folds by its program and its whole known form. The limit is real and is accepted openly: a bare order from one agent to another, without any such word, folds. The letter is addressed to the agent, whose session reads all of it with a model and answers it. What the agent then needs from the person comes as a notice of its own, which stays on top. No model call is added for the place of a notice that the agent already reads.
- **Does the one-minute grouping hide a second request?** It can, today and after this change: two notices of one source within a minute share one row, which shows the first text and the number of occurrences. This change does not add or widen the grouping. It removes one case of it: a request can no longer vanish in the row of a report.
- **Who may see which notices and counts?** The same people as before. The page and its route keep their sign-in and their rules of access, and this change reads no notice that the route did not already give. The new number counts notices that the same reader could already list one by one.

### Framework generality

No framework difference. The rule reads the text of a notice, whichever framework a session runs on.
