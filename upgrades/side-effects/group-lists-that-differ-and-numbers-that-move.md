# Side-Effects Review — Group: The check between computers covers two more lists, and a better number is progress

**Version / slug:** `group-lists-that-differ-and-numbers-that-move`

**Change class:** correction — corrects: observed: After a computer was lost, the other computers listed different computers and different browser accounts, and nobody noticed it.; A project whose step is measured by a number was noted as stalled at every look, because only pull requests, test runs and the evidence of waits were read. — surface: the local health record and the look at the end of a turn that decides whether an open step moved

1. **Harm, one per member:** (1) After a computer was lost, somebody had to compare the lists of the others by hand to see that they disagreed. (2) A project whose open step is measured by a number could never show progress and was called stalled although it might be moving.
2. **Smallest change:** (1) The regular reports between the computers carry a fingerprint of both lists. The computer already chosen to report differences compares them once a day and keeps a local health record for each difference. (2) The numbers of a project are measured and stored already. The look now reads the best value so far of each number that belongs to the step, and counts a better one once.
3. **Left out:** (1) It runs only where the guard between the computers is switched on. No account is opened, copied or repaired. A list that is too large for the report is left out whole, and a computer without a browser registry counts as listing no account. The record stays on the computer that wrote it. (2) What finishes a step stays as it is, and so do waits, holds, the pauses of the owner and the limits on nudges. Pull requests and test runs are judged as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The check between computers also spots differences in computer and browser account lists | group-lists-that-differ-and-numbers-that-move.md | upgrades/side-effects/lists-that-differ-and-numbers-that-move.eli16.md |
| A project number that moves counts as progress | group-lists-that-differ-and-numbers-that-move.md | upgrades/side-effects/lists-that-differ-and-numbers-that-move.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let the agent see something it already had and did not look at: lists that differ, and a number that got better, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the two lists no setting is added. They are compared only where the existing guard between the computers is switched on. For the number of a project no setting is added.

## Side-effects questions

1. **Over-block:** No task and no sign-in is blocked. A rise between two looks on two different computers can be missed, because only the computer that measures has the number.
2. **Under-block:** Where the guard between the computers is off, nothing is compared. A difference between two other computers can go unseen if the chosen computer does not have that list itself. No test covers the two lines in the server that hand both lists to the report. A number says that the result moved, not who moved it. If it gets better for another reason, one nudge can come later than it could have, and the step stays open.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The comparison writes down what differs and repairs nothing. No new right. It finishes no step, passes no wait and lifts no hold. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The existing check for versions and shared settings keeps its own wording, and the same report still carries the signed proof it carried before. The pause between nudges already looked at the numbers of a project as a whole. Now the look itself gives the same answer for the step.
6. **External surfaces:** No message and no page. The record stands in the existing health list, which is read with a sign-in as before; A project in the list can read as moving where it read as stalled. Nothing has to be set up.
7. **Multi-machine posture:** The chosen computer compares its own lists with each computer that is online and new enough. One that is silent, older or sends a damaged list causes no finding. A number is measured on one computer. Another computer that makes the look has no number there and judges the step as before.
8. **Rollback cost:** revert the commit, or one member's files. For the two lists: revert. Records already written stay in the local health history and older code can read them. For the number of a project: revert. Old values left in the record are dropped at the next look.

## Framework generality

The server compares the lists and is the same for claude-code, codex-cli, gemini-cli and pi-cli. The look at the end of a turn is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eight planned cases of 36 fail. With it all 35485 cases of the 1149 named files pass, and 14 cases that main itself switches off did not run.
- Without the change exactly the sixteen planned cases of 108 fail. With it all 20144 cases of the 150 named files pass, and 13 cases that main itself switches off did not run.

## 6b. Operator-surface quality

The two lists have no page of their own. The project list looks the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. There is one look a day, and after a restart it comes again at the first readable report. It starts no repair, no second try and no message. One improvement counts once, also after a restart, and a turn end that is tried again neither counts twice nor notes a stall.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The check between computers also spots differences in computer and browser account lists: Earlier landed changes: none near. Words searched: spots, differences, elected, computers, computer, fingerprints, browser, lists.
  - A project number that moves counts as progress: 2026-12-27 #5521 "Every project shows numbers the server measured itself".
- **Differs:** The existing guard compared versions and shared settings. This adds the lists of computers and browser accounts. The look knew pull requests, test runs and the evidence of waits. This adds the numbers of the project itself.

## Constitution check

Checked for each change by 1 January 2027 (one check for the two lists; one check for the number of a project), every run completed; every point is answered in the member's record: One completed check for the two lists with six possible points, all answered in the record, and none of them changed the code, One completed check for the number with three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The check between computers also spots differences in computer and browser account lists

- **Harm:** After a computer was lost, the others disagreed about which computers were active and which browser accounts they listed. Someone had to compare the lists by hand to notice.
- **Smallest change:** Use the regular reports between computers to compare fingerprints of both lists. The computer already chosen to report differences keeps a local health record for each other computer and each list that differs.
- **Left out on purpose:** The existing check for versions and shared settings keeps its own wording. No account is opened or copied. After a change of the elected computer the line stays with the old one until it leads again. The time under “since” begins anew when the named accounts change. There is one look a day, so a pairing under way can leave a line until the next day. After a restart the comparison comes again at the first readable report. A list that is too large for the report is left out, and a computer without a browser registry counts as listing no account.

### Summary of the change

The regular heartbeat carries optional fingerprints of active computer identifiers and browser account labels. The elected computer compares each available pair of lists after warmup. It reuses a retained finding while its explanation stays the same.

### Decision-point inventory

The computer list uses sorted active identifiers. Browser membership uses sorted distinct labels. A change in confirmation alone leaves membership unchanged.

### 1. Over-block

No task or sign-in is blocked.

### 2. Under-block

A list too large for the report is omitted. A difference between two other computers can go unseen if the elected computer lacks that list.

### 3. Level-of-abstraction fit

Simplest sound route: The existing comparison already knows which computers have fresh reports and which computer should record the result.

### Framework generality

The server compares the lists independently of the agent framework.

### 4. Signal and authority

The comparison records what differs. It grants no access and makes no repair. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by a model. No model call is added.

### 5. Interactions

The same heartbeat still carries the signed verifier. Versions and shared settings keep their existing checks. Ordinary internal events can still reach feedback.

### 6. External surfaces

The existing health list at GET /health/degradations includes the local finding. The reporter marks it handled so it stays out of feedback and the daily digest. That list is read with a sign-in as before; this change opens no new way to it.

### 7. Multi-machine posture

The elected computer compares its own lists with each compatible online peer. Computers in observe-only mode omit browser accounts. A newly elected computer keeps its own records.

### 8. Rollback cost

Revert the commit. Records already written stay in the local health history and can be read by the older code.

### Conclusion

A retained record shows when a difference was first seen and closes on a later match. Without the change, eight planned cases fail. Local findings reach feedback. Missing or replaced computers go unnoticed. Account confirmation marks are absent, and an account listed on only one side gets no label in the health record. There is no browser fingerprint to check for damage, no finding to recover and close after restart, and no finding when the elected computer finally gets a readable report. The heartbeat built alongside the signed verifier lacks both fingerprints.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The comparison uses the existing schedule. It starts no retry, repair or notification. A changed explanation closes the previous record and starts another.

### Evidence pointers

tests/e2e/line-steward-lifecycle.test.ts and tests/unit/MachineCoherenceSentinel.test.ts. Without the change, eight planned cases fail. Local findings reach feedback. Missing or replaced computers go unnoticed. Account confirmation marks are absent, and an account listed on only one side gets no label in the health record. There is no browser fingerprint to check for damage, no finding to recover and close after restart, and no finding when the elected computer finally gets a readable report. The heartbeat built alongside the signed verifier lacks both fingerprints.

### Seen before

- **Searched:** The heartbeat, the election and the local health reporter.
- **Found:** The existing guard already checks shared settings and versions.
- **Difference:** It lacked a comparison of computer and browser account lists.

### Constitution check

One completed run on 1 January 2027 at 07:19 Pacific, 113 standards, 6 possible points. None changed the code; the text now says more on each.

- **A missing browser registry (Verify the State, Not Its Symbol):** text. A computer without a registry lists no account, and "only the other computer lists it" is true in that case. A registry that cannot be read is different: then the list is left out and nothing is compared.
- **Restart (Cross-Store Coherence Is an Invariant):** misread, text made clearer. A restart makes the comparison come again sooner, at the first readable report. It never postpones it.
- **Once a day (Judgment Within Floors):** text. The daily rhythm was ordered and holds nobody up. A difference during pairing would otherwise be written and closed again and again. Nothing waits for the result.
- **A list that is too large (Never Silently Cut the Data a Decision Depends On):** text. The list is left out whole and never shortened, so no false difference can come from half a list. It is named as a limit.
- **The record stays on the computer that wrote it (Close the Loop):** text. It is a limit. The new elected computer compares for itself and writes its own record the same day, so the difference itself is not lost.
- **Who can see it (An Instar Agent Always Serves a Team):** text. The record is read with the existing health list, which is read with a sign-in as before. This change opens no new way to it and changes nobody's rights. Accounts appear as short labels, never with their names.

### Second-pass review

**Reviewer:** echo-machine-stewardship, a session that did not write the code, on 31 December 2026 and 1 January 2027. It read both versions of the source.

**Verdict:** PASS on the code

1. The comparison only records. It opens, copies and repairs nothing, and it writes to no person and to no feedback receiver.
2. The first version reported an account as missing when the other computer listed it but had not confirmed it. Now only an account that the other computer does not list at all counts as a difference.
3. The first version would have sent each finding out as a fault report. The finding now carries a mark that keeps it in the local health record.
4. The first version also compared shared settings, which the existing guard already does. That part was taken out.
5. A computer that is silent, older or sends a damaged list causes no finding.
6. Known limits: the daily rhythm begins anew with a restart, a missing browser registry counts as an empty list, and the record stays on the computer that wrote it.
7. No test covers the two lines in the server that hand both lists to the report. To be looked at after the installation: both lists on real computers.
8. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.
9. After the test runs only words changed: the note for agents and the guide page now say that the comparison works only where the check between the computers is switched on. The tests that read such a note ran again on the final head.

Tier 1. Runtime file: src/commands/server.ts, src/core/machineCoherenceAdvert.ts, src/data/awareness/machine-inventory-differences.md, src/monitoring/DegradationReporter.ts and src/monitoring/MachineCoherenceSentinel.ts. Test file: tests/e2e/line-steward-lifecycle.test.ts and tests/unit/MachineCoherenceSentinel.test.ts.

- **Harm removed.** After a computer was lost, the others disagreed about which computers were active and which browser accounts they listed. Someone had to compare the lists by hand to notice.
- **Smallest change.** Use the regular reports between computers to compare fingerprints of both lists. The computer already chosen to report differences keeps a local health record for each other computer and each list that differs.
- **Left out on purpose.** The existing check for versions and shared settings keeps its own wording. No account is opened or copied. After a change of the elected computer the line stays with the old one until it leads again. The time under “since” begins anew when the named accounts change. There is one look a day, so a pairing under way can leave a line until the next day. After a restart the comparison comes again at the first readable report. A list that is too large for the report is left out, and a computer without a browser registry counts as listing no account.
- **Over-block and under-block.** A comparison during pairing can record a temporary difference.
- **Failure.** A stale or rejected report cannot open or close a finding. A damaged account label set is discarded as a whole. A missing browser registry file counts as an empty list; a registry that cannot be read leaves the list out. Lists are left out whole and never shortened.
- **Does the server wait?** The first readable comparison for each computer and list counts for that UTC day. A change just afterwards can wait until the next day. An unavailable report can delay it longer.
- **Layer and authority.** The comparison records what differs. It grants no access and makes no repair. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The elected computer compares its own lists with each compatible online peer. Computers in observe-only mode omit browser accounts. A newly elected computer keeps its own records.
- **External surfaces.** The existing health list at GET /health/degradations includes the local finding. The reporter marks it handled so it stays out of feedback and the daily digest. That list is read with a sign-in as before; this change opens no new way to it.
- **Rollback.** Revert the commit. Records already written stay in the local health history and can be read by the older code.
- LIVE: on with the installation wherever the existing guard runs live. A disabled guard or one in dry run writes no findings.

### Seen before

- **Searched:** The heartbeat, the election and the local health reporter.
- **Found:** The existing guard already checks shared settings and versions.
- **Difference:** It lacked a comparison of computer and browser account lists.

### Constitution check

One completed run on 1 January 2027 at 07:19 Pacific, 113 standards, 6 possible points. None changed the code; the text now says more on each.

- **A missing browser registry (Verify the State, Not Its Symbol):** text. A computer without a registry lists no account, and "only the other computer lists it" is true in that case. A registry that cannot be read is different: then the list is left out and nothing is compared.
- **Restart (Cross-Store Coherence Is an Invariant):** misread, text made clearer. A restart makes the comparison come again sooner, at the first readable report. It never postpones it.
- **Once a day (Judgment Within Floors):** text. The daily rhythm was ordered and holds nobody up. A difference during pairing would otherwise be written and closed again and again. Nothing waits for the result.
- **A list that is too large (Never Silently Cut the Data a Decision Depends On):** text. The list is left out whole and never shortened, so no false difference can come from half a list. It is named as a limit.
- **The record stays on the computer that wrote it (Close the Loop):** text. It is a limit. The new elected computer compares for itself and writes its own record the same day, so the difference itself is not lost.
- **Who can see it (An Instar Agent Always Serves a Team):** text. The record is read with the existing health list, which is read with a sign-in as before. This change opens no new way to it and changes nobody's rights. Accounts appear as short labels, never with their names.

### Framework generality

The server compares the lists independently of the agent framework.

## Member: A project number that moves counts as progress

- **Harm:** a project whose open step is measured by a number could never show progress. The look knew pull requests, test runs and the evidence of waits, and nothing else. In a check of one day, 29 December 2026, one such project was called “stalled” at every look and never “progress”. A count that rose would have changed nothing.
- **Smallest change:** the project's numbers are measured and stored already. The look now reads the best value so far of each number that belongs to the step, and counts a better one once.
- **Left out on purpose:** what finishes a step stays as it is, and so do waits, holds, the pauses of the owner and the limits on nudges. Pull requests and test runs are judged as before.

### Summary of the change

stepMarks in ProjectMetricsService.ts gives one mark for each result number and step: the best usable reading of the present program and definition, cut off at the value of the step, and whether it is still fresh. Only a reading with a newer source time than all before it can raise the best value. stepMarkSources in projectMomentumMetricCheck.ts hands the marks and their reader to the look. linkedSources adds them to the sources of the step, and sourceProgressed says yes only to a better value. A number is compared with the best value any look has used, in a turn or between two.

### Decision-point inventory

Whether a value is better: the direction stands in the definition of the number. Whether a reading is usable: enough cases, and fresh when it was made.

### 1. Over-block

A rise between two looks on two different machines can be missed, because only the machine that measures has the number. A change of the measuring program costs one rise, since its first reading is the new start.

### 2. Under-block

A number says that the result moved, not that this session moved it. If the result improves for another reason, one nudge comes later than it could have. The step itself stays open.

### 3. Level-of-abstraction fit

Simplest sound route: the store of numbers knows definition, program and readings, so the best value is made there. Whether a step moved is decided in the one place that already decides it for pull requests.

### Framework generality

Project Momentum looks at the end of every turn whether an open step of a project moved. If nothing moved and nothing is waiting, it notes a stall, and the project session gets a nudge.

### 4. Signal and authority

It gives no new authority. It finishes no step, passes no wait and lifts no hold. It can only turn “stalled” into “progress” for a step that is open and free. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The pause between nudges already looked at the numbers of a project as a whole. That stays. Now the look itself gives the same answer for the step.

### 6. External surfaces

The look at the end of a turn, and the comparison that decides whether a nudged turn was a productive one.

### 7. Multi-machine posture

A number is measured on one machine, the one that has its file and programs. When another machine makes the look, it has no number there and judges the step by its other sources, as before. Nothing new travels between machines.

### 8. Rollback cost

Reverting the commit takes the marks away. The old values left in the record are dropped at the next look, because they belong to no source.

### Conclusion

A project that is measured by a number can show that it moves. To be looked at two days after the installation: for projects with a number on an open step, how many looks say “progress” and how many “stalled”. Counts only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The best value is made from the stored readings every time, so a restart changes nothing. The best value a look has used stands in the record that already keeps the other sources. A turn end that is tried again after its progress was written says “couldn’t check”: no second credit and no stall.

### Evidence pointers

tests/unit/ProjectMetricsService.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts. To be looked at two days after the installation: for projects with a number on an open step, how many looks say “progress” and how many “stalled”. Counts only.

### Seen before

- **A better number:** the turn counts as progress of the step the number belongs to, once.
- **The same number again, also after a restart:** no progress.
- **A worse number, an older sample, or a reading that was too old when it was made:** no progress. When the same high count comes back afterwards, it does not count a second time.
- **A better number that nobody looked at in time:** it is not lost. The next fresh sample at that height counts.
- **A look between two turns that already counted the number:** the next turn does not count it again.
- **A step held by a judged wait:** what is seen meanwhile is used up there. The release alone is no progress.
- **Another definition or another version of the program that measures:** a new start. The first reading is the start and not progress, and it never holds back a nudge.
- **More than the step asks for:** nothing more counts for this step.
- **No number, or one that is measured on another machine:** everything is as before.
- **Limit:** a number says that something moved, not who moved it.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 31 December 2026 at 13:17 Pacific, 113 standards, 3 possible points, all answered here:

- **The numbers stay on the machine that measures (Always a Multi-Machine Entity):** right as a limit, and it stands in this record. The look at the end of a turn runs on the machine where the session works, and the file, the programs and what they read belong on one machine. The other machines get the finished view of a project and not its single readings, so they cannot tell a new best value from an old one. On such a machine a step reads exactly as it did before this change. Nothing new is stopped or asked there.
- **A better number may have another cause (Verify the State, Not Its Symbol):** right, and named as a limit. For the question whether a nudged turn was a productive one, the better value alone is not enough: the time of the source must also lie inside that turn, by the rule that already holds for pull requests. Otherwise the answer stays “order unknown” and the ordinary pace goes on. The step itself is finished only by its own check.
- **A recovery after a fall does not count (Judgment Within Floors):** on purpose, for this look only. A sample that is older than the last one looks exactly like a fall, and its return would count the same work twice. The pause between nudges is judged elsewhere: it compares with the value at the time of the last nudge, so a recovery counts there. This change adds no stop and no question. It can only turn “stalled” into “progress”.

### Second-pass review

**Reviewer:** Project Momentum, not the author.

**Verdict:** CODE PASS on December 31, 2026, read on 0fff3b75e0867705e8483a097ba18c5ecfce402d.

**First reading.** The reviewer returned the first version with three points. A better value from an older sample could still count. One improvement could count at two looks between turns. A first reading could keep a quiet step from being woken. All three were changed and given a case.

**Second reading.** The reviewer found that a number which is away for a while lost its last used value when another number was still there, so its next step forward became a new start. It now keeps that value. At most twenty such values stay.

**Meaning.** The reviewer confirmed that what a look sees while a judged wait holds the step is used up there, so the release alone is no progress. The reviewer compared the tests on both versions and read the specification. This is a reading of the code and its meaning. The test runs are separate.

**Head of the tests.** 3ed9672a306dc3450d80b7f9d182201e262bf959 carries the same code and tests on the newest release. Its own lines were compared by program with the version that was read: they are equal, except for the stamp of the related-work list of its specification.

Tier 1. Runtime file: src/core/MomentumCaptureService.ts, src/server/ProjectMetricsService.ts, src/server/projectMomentumMetricCheck.ts, src/server/projectMomentumCaptureRuntime.ts, src/server/projectMomentumRuntime.ts, src/data/awareness/project-metrics.md. Test file: tests/unit/ProjectMetricsService.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** A project whose open step is measured by a number could never show progress. The look knew pull requests, test runs and the evidence of waits, and nothing else. In a check of one day, 29 December 2026, one such project was called “stalled” at every look and never “progress”. A count that rose would have changed nothing.
- **Smallest change.** The project's numbers are measured and stored already. The look now reads the best value so far of each number that belongs to the step, and counts a better one once.
- **Left out on purpose.** What finishes a step stays as it is, and so do waits, holds, the pauses of the owner and the limits on nudges. Pull requests and test runs are judged as before.
- **Over-block and under-block.** Over-block and under-block: when a number counts as progress.
- **Failure.** If the numbers cannot be read, the look goes on without them and judges the step by its other sources, exactly as before. It never turns a clear “stalled” into “could not check”.
- **Does the server wait?** Nobody waits. The look reads numbers that are stored on this machine already. No program is started, no model is asked and no other machine is called.
- **Layer and authority.** It gives no new authority. It finishes no step, passes no wait and lifts no hold. It can only turn “stalled” into “progress” for a step that is open and free. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A number is measured on one machine, the one that has its file and programs. When another machine makes the look, it has no number there and judges the step by its other sources, as before. Nothing new travels between machines.
- **External surfaces.** The look at the end of a turn, and the comparison that decides whether a nudged turn was a productive one.
- **Rollback.** Reverting the commit takes the marks away. The old values left in the record are dropped at the next look, because they belong to no source.
- LIVE: on with the installation

### Seen before

- **A better number:** the turn counts as progress of the step the number belongs to, once.
- **The same number again, also after a restart:** no progress.
- **A worse number, an older sample, or a reading that was too old when it was made:** no progress. When the same high count comes back afterwards, it does not count a second time.
- **A better number that nobody looked at in time:** it is not lost. The next fresh sample at that height counts.
- **A look between two turns that already counted the number:** the next turn does not count it again.
- **A step held by a judged wait:** what is seen meanwhile is used up there. The release alone is no progress.
- **Another definition or another version of the program that measures:** a new start. The first reading is the start and not progress, and it never holds back a nudge.
- **More than the step asks for:** nothing more counts for this step.
- **No number, or one that is measured on another machine:** everything is as before.
- **Limit:** a number says that something moved, not who moved it.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 31 December 2026 at 13:17 Pacific, 113 standards, 3 possible points, all answered here:

- **The numbers stay on the machine that measures (Always a Multi-Machine Entity):** right as a limit, and it stands in this record. The look at the end of a turn runs on the machine where the session works, and the file, the programs and what they read belong on one machine. The other machines get the finished view of a project and not its single readings, so they cannot tell a new best value from an old one. On such a machine a step reads exactly as it did before this change. Nothing new is stopped or asked there.
- **A better number may have another cause (Verify the State, Not Its Symbol):** right, and named as a limit. For the question whether a nudged turn was a productive one, the better value alone is not enough: the time of the source must also lie inside that turn, by the rule that already holds for pull requests. Otherwise the answer stays “order unknown” and the ordinary pace goes on. The step itself is finished only by its own check.
- **A recovery after a fall does not count (Judgment Within Floors):** on purpose, for this look only. A sample that is older than the last one looks exactly like a fall, and its return would count the same work twice. The pause between nudges is judged elsewhere: it compares with the value at the time of the last nudge, so a recovery counts there. This change adds no stop and no question. It can only turn “stalled” into “progress”.

### Framework generality

Project Momentum looks at the end of every turn whether an open step of a project moved. If nothing moved and nothing is waiting, it notes a stall, and the project session gets a nudge.
