# Side-Effects Review — Group: judged samples are kept and a sleeping computer keeps its version

**Version / slug:** `group-judged-samples-and-last-version`

**Change class:** correction — corrects: observed: on 27 December 2026 the decision record held not one decision with a verdict of an outside reader; what somebody had read and judged by hand could not be entered anywhere; read in the running system on 27 December 2026, the versions of the other machines are known only from their reports since the last start of the server and stand only in memory, so after a restart a machine that is asleep has none and an everyday answer on the phone asks for Face ID again — surface: the decision record and its read route GET /decision-quality and how an everyday answer is confirmed on the phone

1. **Harm, one per member:** (1) The question was how well the models decide and what has to change. The record keeps many model decisions, but only automatic rules can grade them. When somebody reads a sample and judges it, the result stays in a note, so the page can only say that nothing was judged from outside. (2) An everyday answer needs one touch on the phone when every other machine of the agent can read such an answer. Which version a machine runs was only kept in memory. After each restart of the server the version of a sleeping machine was unknown, and Face ID came back until that machine woke up.
2. **Smallest change:** (1) One route takes at most 100 verdicts, one small table keeps them and one the conversation a decision was about. The read route shows the counts beside the grades. LIVE: on with the installation. (2) The version of the last direct contact is kept on disk, in the file that already holds the time of that contact. The check for everyday answers reads it there after a restart. A lower version replaces a higher one, and a contact without a version takes the old one away. LIVE: on with the installation.
3. **Left out:** (1) Every existing grade, which grade wins, the switch that keeps a model from grading, the hourly automatic pass, every decision and every message. (2) Face ID stays where the version is missing, too old or not readable, where the machine was paired again, and where the contact is older than 90 days. All other readers of the version of a machine work as before. Nothing wakes a machine.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Verdicts of a judged sample get their own place | group-judged-samples-and-last-version.md | upgrades/side-effects/judged-samples-and-last-version.eli16.md |
| A sleeping computer keeps its last reported version | group-judged-samples-and-last-version.md | upgrades/side-effects/judged-samples-and-last-version.eli16.md |

S1874 and S1858 both change src/server/routes.ts, in places far apart: a new route beside the decision record, and one line in the check for everyday answers. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps the verdicts of somebody who has judged a sample of model decisions and one remembers what version a sleeping computer last reported, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the verdicts a revert does; if the decision record is off, the route says so and stores nothing. For the remembered version a revert does.

## Side-effects questions

1. **Over-block:** A judge who changed their mind cannot correct a verdict; the first one stays. A machine that never reported directly, or not since the update, still leads to Face ID.
2. **Under-block:** Where the record does not know the conversation of a decision, a judge could judge their own case; those verdicts are counted apart. If the disk refuses both the new version and the removal of the old one, the earlier version stays until a later report can be written.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No decision changes by a verdict and nothing gets a new right; sessions that work for a guest or a team member do not reach the route. Which answers count as everyday and which phone may confirm them is decided as before. See docs/signal-vs-authority.md.
5. **Interactions:** S1874 and S1858 change src/server/routes.ts in places far apart, and neither uses what the other one adds. The verdicts stand in a table of their own beside the grades; the read route shows both. The check for everyday answers reads the last reported version from the store of the last direct contact.
6. **External surfaces:** POST /decision-quality/judged, and the field judgedSample per kind of decision in GET /decision-quality; The phone shows one touch for an everyday answer where it would have asked for Face ID after a restart.
7. **Multi-machine posture:** Each machine keeps the verdicts for its own decisions in the database of the decisions; the read over all machines shows them per machine. Each machine keeps the versions it heard itself; nothing is copied, and an older server ignores the two new fields.
8. **Rollback cost:** revert the commit, or one member's files. The two small tables of the verdicts stay behind unused. Two fields stay in the file that nothing reads, and Face ID comes back after a restart while a machine sleeps.

## Framework generality

A session of any engine can enter verdicts with its two session headers. The check for everyday answers is made by the server; no session is involved.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The verdicts, joined with main, on 27 December 2026: without the repair but with the new tests 320 of 335 cases of the six test files pass and exactly fifteen fail. With it all 24156 cases of the 520 named files pass, taken over four runs; 5 more are switched off in main itself. In the first two runs one case failed, because a new line for agents was not yet named in the list of tracked lines; it is now.
- The version of a sleeping machine, joined with main, on 27 December 2026: without the repair but with the new tests 16 of 23 cases of the two test files pass and exactly seven fail. With it all 1836 cases of the 140 named files pass, taken over three runs, none skipped. In the first run one new case failed because of a mistake in the order of the test itself; only test lines changed since.

## 6b. Operator-surface quality

The verdicts stand on no page by themselves. The phone shows one touch it already knows; no page is changed for it.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The verdicts are written when a list is sent; no timer is added. The version is written when a report arrives; no timer is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A sample read by hand goes into a table of its own, so the ranking of the grades is not touched. The highest version ever seen is not used, because it would hide that a machine went back to an older one.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the verdicts; one run for the version of a sleeping machine), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, four possible points: one corrected in the text, three answered in the record of the change, One completed run on 27 December 2026, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Verdicts of a judged sample get their own place

- **Harm:** the owner asked how well the models decide and what has to change. The record keeps thousands of model decisions, but only automatic rules can grade them. When somebody reads a sample and judges it, the result stays in a note. The page can therefore only say that nothing was judged from outside.
- **Smallest change:** one route that takes at most 100 verdicts, one small table for them and one for the conversation a decision was about. The read route shows the counts beside the grades.
- **Left out on purpose:** every existing grade, which grade wins, the switch that keeps a model from grading, the hourly automatic pass, every decision, and every message. A verdict changes none of them.

### Summary of the change

addJudgedSample writes all verdicts in one immediate transaction or none. The table has one row per decision and judge. The judge is the conversation of the calling session, which callerSession finds from the two headers and the running sessions. conversationOf keeps the conversation of a decision from now on, where the place that decides names it. Tier 1, the lightest of the review levels: an added record that nothing acts on.

### Decision-point inventory

Two, both exact: does the calling session have a live conversation, and is the judged decision about that same conversation? Neither is a judgement.

### 1. Over-block

A corrected verdict of the same judge is refused. That is wanted and was asked for in the order: a verdict never overwrites an older one. A second reader can disagree; the count then says disputed.

### 2. Under-block

A different conversation is not proof of an independent reader: one reader can work in two. The count named "shown" says only that the record names another conversation than the judge's. The binding of a session is a record of who acted, not a proof against a session that sends the headers of another one. The count named "stated" rests on the word of the judge. Both are said on the page that shows the numbers.

### 3. Level-of-abstraction fit

Simplest sound route: the route sits beside the read and the grading pass, and the table beside the decisions, because the refusals need both.

### Framework generality

The decision record is the same for every engine. A session of any engine can enter verdicts with its two session headers.

### 4. Signal and authority

No decision changes and nothing gets a new right. The parts that decide have no session and no conversation, so none of them can enter a verdict here. A session that works for a guest or a team member is refused before this route: such sessions reach only a fixed list of routes, and this one is not on it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is called. The verdicts are the judgement of a reader outside this code; the code only stores and counts them.

### 5. Interactions

The hourly grading pass and the grade that wins do not read the new table; a case holds that. Old rows are removed by the same clean-up as the grades, after the same time.

### 6. External surfaces

New: POST /decision-quality/judged, and the field judgedSample per kind of decision in GET /decision-quality. The conversation of a decision is stored but never shown.

### 7. Multi-machine posture

Each machine keeps the verdicts for its own decisions, in the same database as the decisions. The read over all machines shows them per machine and adds nothing up.

### 8. Rollback cost

Revert the commit. The two small tables stay behind unused; the old code does not read them.

### Conclusion

A judged sample can be entered once, by a session with a conversation, for decisions that the record does not place in that same conversation. The counts stand beside the grades and move none of them. The reader of the new counts is the program behind the page of project metrics. It reads judgedSample from GET /decision-quality every day and shows, per kind of decision, how many were judged and how many of them were right. The first sample is entered after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or further try is added.

### Evidence pointers

tests/unit/decision-judged-samples.test.ts, tests/integration/decision-quality-routes.test.ts, tests/e2e/decision-quality-alive.test.ts, tests/unit/decision-quality-claudemd-migration.test.ts, tests/unit/judgment-provenance-fd9-unconditional.test.ts. The reader of the new counts is the program behind the page of project metrics. It reads judgedSample from GET /decision-quality every day and shows, per kind of decision, how many were judged and how many of them were right. The first sample is entered after the installation.

### Seen before

- **Searched:** the record, its grading pass, its design document, open pull requests and landed changes.
- **Found:** a grade is stored per rule, and an automatic "unknown" outranks any later reader. The lowest rank for a model as reader exists but is switched off on purpose.
- **Differs:** a sample read by hand goes into a table of its own, so neither the ranking nor that switch has to be touched.
- **Set aside:** a flag at the old grades. It would have changed what the winning grade means.

### Constitution check

One completed run on 27 December 2026, 113 standards, four possible points. One changed the text, three are answered.

- **Another conversation is no proof of an outside judge.** Right, and corrected: the line for agents said the record "proves" it. It now says that the record names another conversation than the judge's. The record states that one reader can work in two conversations, and that the binding of a session is a record of who acted.
- **At most 100 verdicts in one call.** Answered: the limit bounds one database transaction and one request. A larger sample is sent in parts; each part is all or none, and an exact repeat adds nothing, so no part is lost or counted twice.
- **A corrected verdict is refused.** Answered: the order for this change asks that a verdict never overwrites an older one. A second reader can disagree, and the count then says "disputed".
- **A guest or team member could enter verdicts.** Answered after a look in the code: a session that works for such a person reaches only a fixed list of routes, and this route is not on it. It is refused before the route is asked.

### Second-pass review

**Reviewer:** echo-ladder-operations, who did not write the change
**Verdict:** PASS on the code

- Read on 27 December 2026: the first head in full, then the difference to the second head, one changed sentence in the third, and one entry in a test's list in the fourth, which has the PASS.
- The first reading found one fault. A kind of decision that was renamed could lose counts, because its retired and its current name were put together too late. The name is now settled before anything is counted, and one case through the route holds it.
- The reader confirmed: a table of its own, the basis fixed when a verdict is stored, all or none, no later change, the judge taken from the session the server knows, and the step for instructions that are already installed.
- Condition of the reader: this change does not land beside another change of the updater without a check that both join.
- Known and accepted: the binding of a session is a record of who acted, not a proof; where the conversation of a decision is unknown, the count rests on the word of the judge and is shown apart.

The plan of the red cases, written before the run, named the files, the blocks and their numbers (8, 1, 1, 4, 1). The result fits it exactly; the single titles were copied from the result afterwards.

611 test files that only name one of the large shared files run in the joined run, not in this package's list: 136 of them were already green with this change, 475 have not run with it yet.

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts, src/core/DecisionQualityRecorderImpl.ts, src/server/routes.ts, src/core/WriteDomainRegistry.ts, src/server/CapabilityIndex.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/decision-judged-samples.test.ts, tests/integration/decision-quality-routes.test.ts, tests/e2e/decision-quality-alive.test.ts, tests/unit/decision-quality-claudemd-migration.test.ts, tests/unit/judgment-provenance-fd9-unconditional.test.ts.

- **Harm removed.** The owner asked how well the models decide and what has to change. The record keeps thousands of model decisions, but only automatic rules can grade them. When somebody reads a sample and judges it, the result stays in a note. The page can therefore only say that nothing was judged from outside.
- **Smallest change.** One route that takes at most 100 verdicts, one small table for them and one for the conversation a decision was about. The read route shows the counts beside the grades.
- **Left out on purpose.** Every existing grade, which grade wins, the switch that keeps a model from grading, the hourly automatic pass, every decision, and every message. A verdict changes none of them.
- **Over-block and under-block.** Over-block: a judge who changed their mind cannot correct a verdict; the first one stays. Under-block: where the record does not know the conversation of a decision, a judge could judge their own case and say otherwise. Those verdicts are counted apart.
- **Failure.** If the record is off, the route says so and stores nothing. One wrong entry refuses the whole list, with the ids. If the conversation of a decision cannot be stored, the decision itself is kept and counts as "stated" when it is judged.
- **Does the server wait?** No. One short database transaction for at most 100 verdicts.
- **Layer and authority.** No decision changes and nothing gets a new right. The parts that decide have no session and no conversation, so none of them can enter a verdict here. A session that works for a guest or a team member is refused before this route: such sessions reach only a fixed list of routes, and this one is not on it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps the verdicts for its own decisions, in the same database as the decisions. The read over all machines shows them per machine and adds nothing up.
- **External surfaces.** New: POST /decision-quality/judged, and the field judgedSample per kind of decision in GET /decision-quality. The conversation of a decision is stored but never shown.
- **Rollback.** Revert the commit. The two small tables stay behind unused; the old code does not read them.
- LIVE: on with the installation, no practice period

### Seen before

- **Searched:** the record, its grading pass, its design document, open pull requests and landed changes.
- **Found:** a grade is stored per rule, and an automatic "unknown" outranks any later reader. The lowest rank for a model as reader exists but is switched off on purpose.
- **Differs:** a sample read by hand goes into a table of its own, so neither the ranking nor that switch has to be touched.
- **Set aside:** a flag at the old grades. It would have changed what the winning grade means.

### Constitution check

One completed run on 27 December 2026, 113 standards, four possible points. One changed the text, three are answered.

- **Another conversation is no proof of an outside judge.** Right, and corrected: the line for agents said the record "proves" it. It now says that the record names another conversation than the judge's. The record states that one reader can work in two conversations, and that the binding of a session is a record of who acted.
- **At most 100 verdicts in one call.** Answered: the limit bounds one database transaction and one request. A larger sample is sent in parts; each part is all or none, and an exact repeat adds nothing, so no part is lost or counted twice.
- **A corrected verdict is refused.** Answered: the order for this change asks that a verdict never overwrites an older one. A second reader can disagree, and the count then says "disputed".
- **A guest or team member could enter verdicts.** Answered after a look in the code: a session that works for such a person reaches only a fixed list of routes, and this route is not on it. It is refused before the route is asked.

### Framework generality

The decision record is the same for every engine. A session of any engine can enter verdicts with its two session headers.

## Member: A sleeping computer keeps its last reported version for everyday answers

- **Harm:** An everyday answer needs one touch on the phone when every other machine of the agent can read such an answer. Which version a machine runs was only kept in memory. After each restart of the server the version of a sleeping machine was unknown, and Face ID came back until that machine woke up.
- **Smallest change:** The version of the last direct contact is now kept on disk, in the file that already holds the time of that contact. The check for everyday answers reads it there after a restart. A lower version replaces a higher one, and a contact without a version takes the old one away.
- **Left out on purpose:** Face ID stays where the version is missing, too old or not readable, where the machine was paired again, and where the contact is older than 90 days. All other readers of a machine's version work as before. The record of the highest version ever seen is neither read nor changed. Nothing wakes a machine.

### Summary of the change

The version of a machine's last direct contact is kept over a restart for the check on everyday answers.

### Decision-point inventory

Which version does another machine run? The answer is that of its last direct contact, only for the same pairing and no older than 90 days. Without an answer Face ID stays.

### 1. Over-block

Face ID is asked for once more than needed when a machine has not reported since the update.

### 2. Under-block

A machine that is given an older version while it sleeps is seen with it only at its next contact.

### 3. Level-of-abstraction fit

Simplest sound route: The version is kept where a direct contact already arrives and is already written down, and it is judged in the one check that asks for it.

### Framework generality

The same for every framework: the server decides, no session is involved.

### 4. Signal and authority

No authority changes. Which answers count as everyday and which phone may confirm them is decided as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The time and the load of the last contact stand in the same row and are read as before. When a write fails, those of the other machines are missing on disk until the next write; memory keeps them.

### 6. External surfaces

No page is changed. The phone shows one touch where it would have asked for Face ID.

### 7. Multi-machine posture

Each machine keeps what it heard itself. Nothing is copied to another machine, and an older version of the server ignores the two new fields.

### 8. Rollback cost

Reverting leaves two fields in the file that nothing reads. Face ID then comes back after a restart while a machine sleeps.

### Conclusion

One touch survives a restart, and every doubt still leads to Face ID. To be looked at after the installation: once a second machine has reported, the server is restarted while that machine sleeps, and the next everyday answer must be offered with one touch. Before that on a throwaway agent.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A row ends with the next contact, a new pairing or after 90 days. The number of rows is bounded by the number of paired machines.

### Evidence pointers

tests/unit/machine-pool-evidence.test.ts, tests/e2e/phone-work-cards-alive.test.ts. To be looked at after the installation: once a second machine has reported, the server is restarted while that machine sleeps, and the next everyday answer must be offered with one touch. Before that on a throwaway agent.

### Seen before

- **Searched:** every reader of a machine's version, every store that is written when a machine reports, and the way of a pairing.
- **Who calls it:** one place, the check whether a phone may confirm an everyday answer with one touch.
- **Reused:** the store of the last direct contact, one row a machine, kept 90 days. There is no new file and no timer.
- **Not used:** the record of the highest version ever seen, because it would hide that a machine went back to an older one; and the version in the machine list, because it can be older than the last contact.
- **Every direct contact names the version:** a running machine reports about twice a minute.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors (90 days).** Kept. The 90 days are the age at which this file already drops a contact. They do not claim that a version expires on that day; they bound how long an answer that nobody has confirmed may count. Past that age the phone asks for Face ID once more, and the machine's next contact ends it.
- **Verify the state, not its symbol (a machine changed while asleep).** Right as a limit, and named above under what the change does not cover. A machine that sleeps cannot be asked. Until now the last answer counted as long as the server had not been restarted; a restart changes nothing about that machine. What can be seen is stricter now: a lower version, a contact without a version and a new pairing each take the earlier answer away.
- **No deferrals (the look after the installation).** The look needs the installed server and a machine that sleeps, and cannot be made earlier. It is recorded as a task with a date and an owner outside this change. What can be proved before is proved by the tests, one of them with the whole server.

### Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the design before it was built and then the whole code on 27 December 2026, and ran the store and the machine list of the change with a fixed clock.

**Verdict:** CODE PASS on 27 December 2026 on head 751015f3b4746d6136848feabadcc9655eb5caa7

1. Two contacts within the same millisecond left the earlier version on disk. Repaired: a changed version or pairing at an equal time is written. The reader ran the case again after the repair.
2. A version that is not whole, such as "9..9", would have passed the comparison. Repaired: only a whole version counts, for a live and for a saved contact.
3. When a lower version cannot be written, the earlier row must not come back at a restart. The file is then removed; if the disk refuses that as well, the earlier row stays, which is named above as a limit.
4. A version with only a build suffix, such as 1.3.2816+build.1, is kept but not accepted by the comparison, so Face ID stays for that form. No build in use has it.
5. A machine that was revoked and is allowed again without a new pairing keeps its mark; its last report counts until a later one replaces it.
6. Afterwards only the order of two steps in one test was put right: an offer of the phone is asked for when the machine can take it, and the offer that is refused is the newest one. No source line changed; the reader confirmed the verdict for this head.

Tier 1. Runtime file: src/core/MachineEvidenceStore.ts, src/core/MachinePoolRegistry.ts, src/core/MachineIdentity.ts, src/commands/server.ts, src/server/routes.ts, src/data/state-coherence-registry.json. Test file: tests/unit/machine-pool-evidence.test.ts, tests/e2e/phone-work-cards-alive.test.ts.

- **Harm removed.** An everyday answer needs one touch on the phone when every other machine of the agent can read such an answer. Which version a machine runs was only kept in memory. After each restart of the server the version of a sleeping machine was unknown, and Face ID came back until that machine woke up.
- **Smallest change.** The version of the last direct contact is now kept on disk, in the file that already holds the time of that contact. The check for everyday answers reads it there after a restart. A lower version replaces a higher one, and a contact without a version takes the old one away.
- **Left out on purpose.** Face ID stays where the version is missing, too old or not readable, where the machine was paired again, and where the contact is older than 90 days. All other readers of a machine's version work as before. The record of the highest version ever seen is neither read nor changed. Nothing wakes a machine.
- **Over-block and under-block.** A machine that sleeps through the update and has not reported since still leads to Face ID until its first report. The version in the machine list no longer counts for this check, so a machine that never reported directly leads to Face ID as well.
- **Failure.** If the new version cannot be written, the file is removed, so that a restart finds nothing instead of an old answer. If the disk refuses that too, the earlier row stays until a later report can be written.
- **Does the server wait?** No. A changed version is written when the report arrives, everything else at most once a minute as before.
- **Layer and authority.** No authority changes. Which answers count as everyday and which phone may confirm them is decided as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps what it heard itself. Nothing is copied to another machine, and an older version of the server ignores the two new fields.
- **External surfaces.** No page is changed. The phone shows one touch where it would have asked for Face ID.
- **Rollback.** Reverting leaves two fields in the file that nothing reads. Face ID then comes back after a restart while a machine sleeps.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader of a machine's version, every store that is written when a machine reports, and the way of a pairing.
- **Who calls it:** one place, the check whether a phone may confirm an everyday answer with one touch.
- **Reused:** the store of the last direct contact, one row a machine, kept 90 days. There is no new file and no timer.
- **Not used:** the record of the highest version ever seen, because it would hide that a machine went back to an older one; and the version in the machine list, because it can be older than the last contact.
- **Every direct contact names the version:** a running machine reports about twice a minute.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors (90 days).** Kept. The 90 days are the age at which this file already drops a contact. They do not claim that a version expires on that day; they bound how long an answer that nobody has confirmed may count. Past that age the phone asks for Face ID once more, and the machine's next contact ends it.
- **Verify the state, not its symbol (a machine changed while asleep).** Right as a limit, and named above under what the change does not cover. A machine that sleeps cannot be asked. Until now the last answer counted as long as the server had not been restarted; a restart changes nothing about that machine. What can be seen is stricter now: a lower version, a contact without a version and a new pairing each take the earlier answer away.
- **No deferrals (the look after the installation).** The look needs the installed server and a machine that sleeps, and cannot be made earlier. It is recorded as a task with a date and an owner outside this change. What can be proved before is proved by the tests, one of them with the whole server.

### Framework generality

The same for every framework: the server decides, no session is involved.
