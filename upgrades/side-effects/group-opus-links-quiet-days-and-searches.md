# Side-Effects Review — Group: design work uses Opus 5.6, saved documents link up, quiet days need no model, searches go through

**Version / slug:** `group-opus-links-quiet-days-and-searches`

**Change class:** correction — corrects: observed: on 27 December 2026 the operator replaced Fable 5.2 with Opus 5.6 for design work and design reviews, and the pinned design model of the Claude door still named Fable 5.2; an address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection; simple daily checks could start model conversations even when there was nothing to review, and an old overdue notice could stay open after the work was done; on 27 December 2026 a plain search in source text was refused as if it started a browser — surface: the design routing of sessions and the Claude reviewer and the document service when it saves and three daily jobs with their schedule, attention list and report topic and the guard that looks at each command before it runs

1. **Harm, one per member:** (1) Design sessions and design reviews on Claude asked for Fable 5.2, although the operator had named Opus 5.6 for this work. (2) An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection. (3) Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done. (4) A session that searched source files for certain words was refused, although the command only read text and started nothing. Seen on 27 December 2026.
2. **Smallest change:** (1) One pinned name with its entry in the model registry; the default of the escalation, which is switched off, and the texts follow. LIVE: on with the installation. (2) When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once. LIVE: on with the installation. (3) The overdue check updates one notice and closes it when clear, the health report sends the summary of the server only to the configured destination, and the relationship check starts a review only for a significant contact overdue for attention. LIVE: on with the installation. (4) One function says whether a command demonstrably only reads; the guard, its two refusals and its record stay. LIVE: on with the installation.
3. **Left out:** (1) A model that an agent names in its own config stays, and nothing on disk is rewritten. (2) Older documents stay as they are until saved. Taking an address out of the text keeps the link, and a removal already recorded stays respected. (3) A contact file that cannot be read, with nothing else due, gives a line on standard error, and that run is skipped. (4) Scripts, bundles and code inside a command are still judged by their words.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Design work and its reviews use Opus 5.6 | group-opus-links-quiet-days-and-searches.md | upgrades/side-effects/opus-links-quiet-days-and-searches.eli16.md |
| Saving a document adds links to the documents it mentions | group-opus-links-quiet-days-and-searches.md | upgrades/side-effects/opus-links-quiet-days-and-searches.eli16.md |
| Routine daily checks use a model only when needed | group-opus-links-quiet-days-and-searches.md | upgrades/side-effects/opus-links-quiet-days-and-searches.eli16.md |
| A plain search is no longer refused as a browser start | group-opus-links-quiet-days-and-searches.md | upgrades/side-effects/opus-links-quiet-days-and-searches.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one names the model the owner chose, one records a connection a text already names, one stops conversations that had nothing to do, and one takes a false refusal away, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the design model a revert does. A link that was made stays after a revert and can be removed on its own. For the daily checks the earlier job files come back with the update. For the guard the update writes the earlier file again.

## Side-effects questions

1. **Over-block:** No model, session or review is refused that was accepted before. Each save checks up to fifty new addresses; fifty inaccessible ones at the beginning can keep later ones from being checked. An address the check does not know is still refused in the report; a known nickname of a machine appears with a space for its dot. A search with an unusual option, or by a program that is not on the list, is judged by its words as before.
2. **Under-block:** After the update no account has a proof for the new model yet, so design sessions start on their ordinary model until the first design review has finished. A link that a save missed is found only when the document is saved again. A contact without a rating is not covered, as before. A program on the list that somebody replaced on the machine would pass; the guard reads text and is not a wall.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The model an owner names still counts. The writer must be allowed to make the link and to read its target; hidden documents do not appear. The daily checks keep the permissions they had, and no name of a contact goes into a report. The guard gives no new right; what such a command does was always allowed. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An account that is full is taken out by the ordinary choice of accounts first; the record then says "not-confirmed" where it said "no-room" before. The document is saved first; a failed link leaves it intact and can be tried again without a second document. The checks use the existing schedule, attention list and configured report topic; disabled jobs and custom hours stay. The record of the guard has one new value, "read"; nobody decides by it, and the spending check is untouched.
6. **External surfaces:** The requests of design sessions and design reviews to Claude name another model; The references of a document can name documents that its text mentions; On a quiet day the three checks end without a conversation; The record of the guard names each read.
7. **Multi-machine posture:** Each machine has the design model with its own update and keeps its own proof that an account may use it. A save uses the documents and the rights of the machine that accepts it; a later save can add a link that was missing there. Setup and updates install the scripts on each machine. Each machine checks its own commands.
8. **Rollback cost:** revert the commit, or one member's files. Design work asks for Fable 5.2 again. New links are no longer found; saved links stay readable. The daily checks start a model each time again; a report already delivered cannot be recalled. A plain search can be refused again; lines with "read" in the record stay readable.

## Framework generality

The new design model is for the Claude door; the doors of Codex and Gemini keep their own. The links of documents do not depend on an engine. The scripts of the daily checks run without an engine. The guard reads the text of a command, whatever engine sent it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Opus 5.6 for design work, joined with main, on 27 December 2026: without the repair but with the new tests 294 of 313 cases of the sixteen test files pass and exactly nineteen fail. With it all 1446 cases of the 93 named files pass, none skipped.
- The links of documents, joined with main, on 27 December 2026: without the repair but with the new tests 28 of 33 cases of the three test files pass and exactly five fail. With it all 18921 cases of the 145 named files pass; three more are switched off in main itself.
- The daily checks, joined with main, on 27 December 2026: without the repair but with the new tests all four cases of the three test files fail, as named. With it all 19480 cases of the 206 named files pass; three more are switched off in main itself.
- The guard, joined with main, on 27 December 2026: without the repair but with the new tests 73 of 76 cases of the two test files pass and exactly three fail. With it all 18622 cases of the 133 named files pass; three more are switched off in main itself.

## 6b. Operator-surface quality

No page names the design model. No page is new for the links. No page is new for the daily checks. No page shows the guard.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The design model adds no model call. The links are looked for once in each save. The daily checks keep their schedule. The guard runs once for each command, as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** One pinned name already served routing, review and registry. The addresses are looked for where the document is saved. The three checks stand in the job files that already ran them. The rule stands in the guard that already reads the text of a command.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the design model; two runs for the links of documents; two runs for the daily checks; one run for the guard), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three possible points, all answered in the record of the change, Two runs on 27 December 2026; the limits they named are written in the record of the change, Two runs on 27 December 2026; what they named is answered in the record of the change, One completed run on 27 December 2026, four points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Design work and design reviews use Opus 5.6 on the Claude door

- **Harm:** design sessions and design reviews on the Claude door asked for Fable 5.2, although the operator has named Opus 5.6 as the model for this work.
- **Smallest change:** one value, the design model of the Claude door, with its entry in the model registry. The shipped default of the model escalation, which is switched off, names Opus 5.6 too, and the texts that named the old model follow.
- **Left out on purpose:** what an agent already has on disk: a model that its config names, and the installed text of the spec-converge skill, which describes that config. No migration touches them, because the value may be a choice of the owner. The approved design of the review standard keeps its text of that time, which names Fable; the model registry holds the current model with date and reason. The design models of the Codex and the Gemini door stay.

### Summary of the change

Tier 1. DESIGN_LANE_CLAUDE_CODE is claude-opus-5-6, and the registry entry follows it. The default of the escalation names the same model twice; the function that lists escalated models already leaves out one that equals the default. One sentence in the instructions for new agents, and the same sentence where the updater adds it, no longer names a model. The rest is comments and one line of a skill.

### Decision-point inventory

None new. Which session counts as design work is decided as before; only the model it gets has another name.

### 1. Over-block

No model, session or review is refused that was accepted before.

### 2. Under-block

An agent whose config names Fable for the escalation keeps it, by intention. After the update no account has a proof for the new model yet, so design sessions start on their ordinary model until the first design review has finished.

### 3. Level-of-abstraction fit

Simplest sound route: one pinned name already serves routing, review and registry. A setting for it would be one more place to keep right.

### Framework generality

The Claude door of claude-code only. codex-cli and gemini-cli keep their own design models, and a door without one is as before.

### 4. Signal and authority

No permission changes; the model an owner names still counts. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An account that is full is taken out by the ordinary choice of accounts first, because the limit is the same; the record then says "not-confirmed" where it said "no-room" before. The session starts on its ordinary model in both cases.

### 6. External surfaces

The requests of design sessions and design reviews to Claude name another model. No route and no page changes.

### 7. Multi-machine posture

The value is part of the program, so each machine has it with its own update. The proof that an account may use the design model is kept on each machine, as before.

### 8. Rollback cost

Revert the commit. No migration and no state repair.

### Conclusion

Design work and its reviews ask for the model the operator chose. The freshness check of the model registry passes with the new entry.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop, no schedule and no model call.

### Evidence pointers

tests/unit/designRouting.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/crossModelReviewer-clean-door.test.ts, tests/unit/modelTierEscalation-resolver.test.ts, tests/integration/sessions-spawn-design-routing.test.ts, tests/integration/clean-door-reviewer-driver.test.ts. The freshness check of the model registry passes with the new entry.

### Seen before

- **Searched:** every place in the source, the scripts, the skills and the specs that names a Fable model.
- **Found:** one pinned value decides for routing, review and registry; the others are defaults, price tables, lists of accepted models and texts.
- **Differs:** price tables and lists of accepted models keep Fable, so an owner can still name it.

### Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **The installed text of the spec-converge skill is not migrated. Do existing agents keep outdated instructions?** The old line there names, in brackets, the model of the escalation setting. That setting is saved in the config of the same agent, and the line stays true for it. The setting may be the owner's choice, so an update does not rewrite it. The design model itself is part of the program, not of the text: every agent has the new one with its update.
- **The decision of the operator is named without a pointer.** The message is logged, and its number and words are in the private record of the project. The public text gives only the day and the content, because messages of an operator are not published.
- **Design sessions start on their ordinary model until a review has shown that the account may use the design model.** This rule stood before and is not changed here. A start that names a model the account may not use would fail and leave no session. One finished design review gives the proof; it is run soon after the installation.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author.

**Verdict:** PASS on the code, on b81ad7c6 (3aa46fb2), carried to 1f13d4da after one comment was corrected (8c11737b) and to 4fed6ef8 after one line of a reviewed document was taken out again (5b4ba090). Read closely: whether naming the same model twice could make a program take every session for an escalated one. It cannot; all seven readers go through the one function that leaves an equal model out. To know: until the first design review after the update, design sessions start on their ordinary model.

Tier 1. Runtime file: src/core/designLane.ts, src/core/ModelTierEscalation.ts, src/core/crossModelReviewer.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts. Test file: tests/unit/designRouting.test.ts, tests/unit/designReviewRun.test.ts, tests/unit/crossModelReviewer-clean-door.test.ts, tests/unit/modelTierEscalation-resolver.test.ts, tests/integration/sessions-spawn-design-routing.test.ts, tests/integration/clean-door-reviewer-driver.test.ts.

- **Harm removed.** Design sessions and design reviews on the Claude door asked for Fable 5.2, although the operator has named Opus 5.6 as the model for this work.
- **Smallest change.** One value, the design model of the Claude door, with its entry in the model registry. The shipped default of the model escalation, which is switched off, names Opus 5.6 too, and the texts that named the old model follow.
- **Left out on purpose.** What an agent already has on disk: a model that its config names, and the installed text of the spec-converge skill, which describes that config. No migration touches them, because the value may be a choice of the owner. The approved design of the review standard keeps its text of that time, which names Fable; the model registry holds the current model with date and reason. The design models of the Codex and the Gemini door stay.
- **Over-block and under-block.** Nothing is refused that was accepted before: Fable and Opus 5.5 can still be named by an owner.
- **Failure.** A refused design model falls back once to Opus 5.5, and the record of the review names the refusal. That helps a plan without Opus 5.6; the two share one weekly limit, so it seldom helps when that is used up.
- **Does the server wait?** No. A fixed name changes; no new call and no new wait.
- **Layer and authority.** No permission changes; the model an owner names still counts. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The value is part of the program, so each machine has it with its own update. The proof that an account may use the design model is kept on each machine, as before.
- **External surfaces.** The requests of design sessions and design reviews to Claude name another model. No route and no page changes.
- **Rollback.** Revert the commit. No migration and no state repair.
- LIVE: on with the installation; a design review and a declared design session use it from then on

### Seen before

- **Searched:** every place in the source, the scripts, the skills and the specs that names a Fable model.
- **Found:** one pinned value decides for routing, review and registry; the others are defaults, price tables, lists of accepted models and texts.
- **Differs:** price tables and lists of accepted models keep Fable, so an owner can still name it.

### Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **The installed text of the spec-converge skill is not migrated. Do existing agents keep outdated instructions?** The old line there names, in brackets, the model of the escalation setting. That setting is saved in the config of the same agent, and the line stays true for it. The setting may be the owner's choice, so an update does not rewrite it. The design model itself is part of the program, not of the text: every agent has the new one with its update.
- **The decision of the operator is named without a pointer.** The message is logged, and its number and words are in the private record of the project. The public text gives only the day and the content, because messages of an operator are not published.
- **Design sessions start on their ordinary model until a review has shown that the account may use the design model.** This rule stood before and is not changed here. A start that names a model the account may not use would fail and leave no session. One finished design review gives the proof; it is run soon after the installation.

### Framework generality

The Claude door of claude-code only. codex-cli and gemini-cli keep their own design models, and a door without one is as before.

## Member: Saving a document adds links to the documents it mentions

- **Harm:** An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection.
- **Smallest change:** When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.
- **Left out on purpose:** Older documents stay as they are until saved. Taking an address out of the text keeps the link. A removal already recorded stays respected.

### Summary of the change

When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once. Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save.

### Decision-point inventory

- When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.
- Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save.

### 1. Over-block

Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save.

### 2. Under-block

The cases cover common formatting, longer paths, hidden targets, repeated saves and a second pass for the fifty-first link.

### 3. Level-of-abstraction fit

Simplest sound route: When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.

### Framework generality

The document is saved first. A failed link can be retried without duplicating the document. This works in the store on the machine handling the save. The behavior follows the data available to each installation.

### 4. Signal and authority

The caller must be allowed to create the link and read the target. Hidden documents do not appear in the result. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No decision is delegated to a model.

### 5. Interactions

The document service records references during a save. Older documents stay as they are until saved. Taking an address out of the text keeps the link. A removal already recorded stays respected.

### 6. External surfaces

The document service records references during a save.

### 7. Multi-machine posture

A save uses the document store and reader permissions of the machine that accepts it. This keeps the access decision with the service that can read the target. Machines with different visible records can discover different links. Saving again after the records arrive can add missing links.

### 8. Rollback cost

Revert the change to stop discovering new links. The saved documents and existing reference events remain readable in the previous version. No automatic cleanup runs. To undo a particular link, review its event and use a separately authorized removal. The old version cannot distinguish all generated links from manual links.

### Conclusion

Saving a document adds links to the documents it mentions. Five cases cover formatted references, access checks, the limit per save and recovery after a failed link.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The caller must be allowed to create the link and read the target. Hidden documents do not appear in the result.

### Evidence pointers

tests/e2e/documents-alive.test.ts, tests/integration/documents-routes.test.ts, tests/unit/documents-service.test.ts. Five cases cover formatted references, access checks, the limit per save and recovery after a failed link.

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The second covered all 4,992 characters. The first raised the rollback cost, local visibility and work per save. The record now explains what remains after a revert. Three limits remain. The save reads each eligible target synchronously. Fifty is a work limit, not a measured optimum. Fifty inaccessible targets can prevent later ones from being considered. Machines may have different visible documents. A later save can recover a missing link, but reconnecting alone does not rescan documents. The server must use the saving reader's permissions for every target.

### Second-pass review

**Reviewer:** No Security Stalls, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The save checks the reader’s access for each candidate. Hidden targets do not appear in the response or the log. Recorded removals stay in force and a link failure leaves the saved document intact.

Tier 1. Runtime file: src/documents/service.ts, src/server/documentRoutes.ts. Test file: tests/e2e/documents-alive.test.ts, tests/integration/documents-routes.test.ts, tests/unit/documents-service.test.ts.

- **Harm removed.** An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection.
- **Smallest change.** When the agent saves a document through the API, the server checks the addresses in the text and records eligible links once.
- **Left out on purpose.** Older documents stay as they are until saved. Taking an address out of the text keeps the link. A removal already recorded stays respected.
- **Over-block and under-block.** Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save.
- **Failure.** Each save checks up to fifty new addresses. Already linked documents take no space in that count. Fifty inaccessible addresses at the beginning can keep later ones from being checked on a future save.
- **Does the server wait?** The document is saved first. A failed link can be retried without duplicating the document. This works in the store on the machine handling the save.
- **Layer and authority.** The caller must be allowed to create the link and read the target. Hidden documents do not appear in the result. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A save uses the document store and reader permissions of the machine that accepts it. This keeps the access decision with the service that can read the target. Machines with different visible records can discover different links. Saving again after the records arrive can add missing links.
- **External surfaces.** The document service records references during a save.
- **Rollback.** Revert the change to stop discovering new links. The saved documents and existing reference events remain readable in the previous version. No automatic cleanup runs. To undo a particular link, review its event and use a separately authorized removal. The old version cannot distinguish all generated links from manual links.
- LIVE: on with the installation

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. An address pasted into a document could remain ordinary text, so a reader following related documents could miss the connection.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The second covered all 4,992 characters. The first raised the rollback cost, local visibility and work per save. The record now explains what remains after a revert. Three limits remain. The save reads each eligible target synchronously. Fifty is a work limit, not a measured optimum. Fifty inaccessible targets can prevent later ones from being considered. Machines may have different visible documents. A later save can recover a missing link, but reconnecting alone does not rescan documents. The server must use the saving reader's permissions for every target.

### Framework generality

The document is saved first. A failed link can be retried without duplicating the document. This works in the store on the machine handling the save. The behavior follows the data available to each installation.

## Member: Routine daily checks use a model only when a relationship review is due

- **Harm:** Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done.
- **Smallest change:** The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.
- **Left out on purpose:** An unreadable contact file with nothing else due produces a diagnostic on standard error. The scheduler treats the exit code of two as nothing due.

### Summary of the change

The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention. A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address.

### Decision-point inventory

- The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.
- A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address.

### 1. Over-block

A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address.

### 2. Under-block

The cases cover quiet days, the report destination, the overdue notice and the review threshold. After installation, check the three scheduled runs over a day.

### 3. Level-of-abstraction fit

Simplest sound route: The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.

### Framework generality

Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place. The behavior follows the data available to each installation.

### 4. Signal and authority

The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A relationship review can still use a model when a significant contact passes the two-week threshold.

### 5. Interactions

The checks use the existing schedule, attention list and configured report topic. An unreadable contact file with nothing else due produces a diagnostic on standard error. The scheduler treats the exit code of two as nothing due.

### 6. External surfaces

The checks use the existing schedule, attention list and configured report topic.

#### Team posture

Contact files stay with the agent running the job. The check sends no names or contact details to the health report or the overdue notice. The owner configures the health report destination. With no destination the summary stays in the job result. The overdue notice uses the existing attention permissions. This change adds no sharing option and gives no teammate new access.

### 7. Multi-machine posture

Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place.

### 8. Rollback cost

Revert the job definitions and restore the previous managed templates on update. Preserve local schedules and overrides. An already delivered report cannot be recalled.

### Conclusion

Routine daily checks use a model only when a relationship review is due. Four cases cover the daily checks, including what happens when no relationship review is due.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing permissions and ownership checks still apply.

### Evidence pointers

tests/e2e/daily-job-upgrade.test.ts, tests/integration/daily-check-scripts.test.ts, tests/unit/relationship-maintenance-gate.test.ts. Four cases cover the daily checks, including what happens when no relationship review is due.

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The second covered all 5,419 characters. The record now explains team visibility. One finding concerns the existing contact criteria. The prior job already asked for contacts with significance of at least three after more than two weeks. The scheduled check does not cover earlier events or contacts with no rating. Two findings concern the same incomplete read. An unreadable file with no other work due produces a diagnostic and exit code two. The scheduler skips that run. Its ordinary skip result cannot prove that nothing was due.

### Second-pass review

**Reviewer:** Operations, independent of the author, reviewed the code and tests.

**Verdict:** PASS

The job installer copies the scripts on setup and update. The check treats a known nickname with a dot as a label and still refuses unrelated addresses. A file read failure with no work due appears on standard error.

Tier 1. Runtime file: src/scaffold/templates/jobs/instar/evolution-overdue-check.md, src/scaffold/templates/jobs/instar/relationship-maintenance.md, src/scaffold/templates/jobs/instar/rope-health-digest.md, src/scaffold/templates/jobs/instar/scripts/evolution-overdue-check.mjs, src/scaffold/templates/jobs/instar/scripts/relationship-maintenance.mjs, src/scaffold/templates/jobs/instar/scripts/rope-health-digest.mjs. Test file: tests/e2e/daily-job-upgrade.test.ts, tests/integration/daily-check-scripts.test.ts, tests/unit/relationship-maintenance-gate.test.ts.

- **Harm removed.** Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done.
- **Smallest change.** The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.
- **Left out on purpose.** An unreadable contact file with nothing else due produces a diagnostic on standard error. The scheduler treats the exit code of two as nothing due.
- **Over-block and under-block.** A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address.
- **Failure.** A known machine nickname such as desk.local appears as desk local in the report. The check still refuses an unrelated address.
- **Does the server wait?** Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place.
- **Layer and authority.** The existing permissions and ownership checks still apply. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place.
- **External surfaces.** The checks use the existing schedule, attention list and configured report topic.

#### Team posture

Contact files stay with the agent running the job. The check sends no names or contact details to the health report or the overdue notice. The owner configures the health report destination. With no destination the summary stays in the job result. The overdue notice uses the existing attention permissions. This change adds no sharing option and gives no teammate new access.
- **Rollback.** Revert the job definitions and restore the previous managed templates on update. Preserve local schedules and overrides. An already delivered report cannot be recalled.
- LIVE: on with the installation

### Seen before

The earlier behavior at 11a158300c70 was checked against the callers in the change record. Simple daily checks could start model conversations even when there was nothing to review. An old overdue notice could stay open after the work was done.

### Constitution check

Two runs checked 113 standards each on 27 December 2026. The second covered all 5,419 characters. The record now explains team visibility. One finding concerns the existing contact criteria. The prior job already asked for contacts with significance of at least three after more than two weeks. The scheduled check does not cover earlier events or contacts with no rating. Two findings concern the same incomplete read. An unreadable file with no other work due produces a diagnostic and exit code two. The scheduler skips that run. Its ordinary skip result cannot prove that nothing was due.

### Framework generality

Setup and updates install the scripts on each machine. Disabled jobs and custom hours stay in place. The behavior follows the data available to each installation.

## Member: A command that only reads and searches is no longer taken for the start of a browser

- **Harm:** a session that searched source files for certain words was refused, although the command only read text and started nothing. Seen on 27 December 2026. The session then loses the search, and a guard that refuses reading teaches its readers to distrust it.
- **Smallest change:** the guard, its place, its two refusals and its record stay. New is one function that says whether a command demonstrably only reads.
- **Left out on purpose:** the guard still judges scripts, bundles and code inside a command by their words, also where the code only recognises such a check. That is on purpose and stays.

### Summary of the change

SigninProfileGuard.ts gets the function readsOnly with a list of programs and options. The refusal about a check meant for a person is skipped only for a read; the spending check and the record come after it.

### Decision-point inventory

Whether a command is a read: only when each part and each option is on the list. Whether git may count: only when every possible folder lies in the agent home. Whether money is touched: judged as before for everything.

### 1. Over-block

A reading command with an unusual option, a program that is not on the list, a comparison made with git, or git in a folder outside the agent home is judged by its words as before. A search in such a form can still be refused. That is the safe side.

### 2. Under-block

The guard reads text and is not a wall. A program on the list that somebody replaced on the machine by another one of the same name would pass. Whoever can do that needs no such command.

### 3. Level-of-abstraction fit

Simplest sound route: it is a rule about the text of a command, so it stands in the guard that already reads that text; no new guard and no setting.

### Framework generality

Before a session runs a command, a guard looks whether it starts a browser that is controlled by a program, and whether that browser would answer a check meant for a person. It looks for words in the text of the command.

### 4. Signal and authority

It takes one refusal away for commands that demonstrably only read. It gives no new right: what such a command does was always allowed. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record of the guard has one new value, “read”, beside “allowed” and the two refusals. Nobody else reads that field to decide something. The spending check, the profile record and the browser tools are untouched. One small program looks at each call first and starts this guard only when its first check can pass. That first check decides as before: every older line in front of it is kept in its order, and the new lines there only define things and never end the guard.

### 6. External surfaces

The guard that runs before each command, and one new word in its record.

### 7. Multi-machine posture

Each machine checks its own commands. The guard is a file that every update writes anew, so the change is there with the installation. Nothing is shared between machines.

### 8. Rollback cost

Reverting the commit and updating writes the older guard back. Lines with “read” in the record stay readable.

### Conclusion

Reading about a thing is no longer treated as doing it, and whatever is not surely a read is checked as before. The guard’s own record names each read. A look after a week shows how many there were and whether a plain search was refused again.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each command is judged once and nothing stays open.

### Evidence pointers

tests/unit/signin-profile-guard.test.ts, tests/unit/instar-settings-hooks.test.ts. The guard’s own record names each read. A look after a week shows how many there were and whether a plain search was refused again.

### Seen before

- **What counts as a read:** every single command in the line is on a short fixed list, such as search, print, count, sort, compare and hash, and every option of it is on that program’s own list.
- **How it is judged:** the line is taken apart into words as a shell does it, with quotes, joints and lines. The raw text is never enough. What the function cannot take apart is not a read.
- **What is never a read:** a script, a bundle, code inside a command, a variable, a command inside a command, a setting in front, a file as the target, a program in the background, and every program that is not on the list.
- **Options that look harmless and are not** are left off the list: those that write a file, open a pager, call a second program or change the file in place.
- **Git counts only inside the agent’s own home,** because the settings of a repository can name programs. Every folder in which the command may be running has to lie there, also when a change of folder fails.
- **What a read passes:** only the refusal about a check meant for a person. The refusal about spending money stands for reads too.
- **In the record** a read is written down as “read”, after both checks, so that it can be counted.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named four points; each is answered here.

- **Signal vs. Authority.** Right as a description of the guard, and not changed here. The refusals are two decisions of the owner: money, and a check meant for a person. This change takes one case out of the second one, the surely reading command, and adds no refusal.
- **Judgment Within Floors.** The lists do not claim to hold every reading command. They are the floor: what is on them is surely a read, everything else meets the check that it met before. A refused search can be written in a form that is on the list, and the record counts the reads, so a missing program is found and added with a case of its own.
- **Verify the State, Not Its Symbol.** The place alone is not enough here either. Inside the agent home only three kinds of git command count, search, history without differences, and the text of one file, and only with options that call no other program. A pager is not used, because the output goes into a pipe or to the caller. Whoever can write into the agent home can also write the guard itself, so a further look at the settings would not add safety.
- **Bug-Fix Evidence Bar.** The first case of the test starts the real guard as its own program, exactly as it is installed, and gives it lines of the same shape as the refused one: a change of folder, searches with several options, pipes for sorting, counting and cutting, over several lines. On the code of main this case is refused, with the repair it passes.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 6d700fd131483f32fd06a4c2d738f996d851c731

- The reviewer ran the function alone on 43 command lines of their own, with neutral words and nothing started, and asked for no new head.
- Found right: only the check about a person is passed; the spending check stands before the word “read” is written; scripts, bundles and inline code are untouched; git counts only when every folder it may run in lies in the agent home.
- First read on e181cf488ac944eb32fe19c2c2632eb15c65f758. The new head stands on a newer main with the same own lines, and one test line was renewed.
- That line is the fingerprint of the guard up to its first check. The reviewer compared the condition behind it: the added text in front only defines things, it neither ends, refuses nor records, so the program that looks first stays right.

Tier 1. Runtime file: src/core/SigninProfileGuard.ts. Test file: tests/unit/signin-profile-guard.test.ts, tests/unit/instar-settings-hooks.test.ts.

- **Harm removed.** A session that searched source files for certain words was refused, although the command only read text and started nothing. Seen on 27 December 2026. The session then loses the search, and a guard that refuses reading teaches its readers to distrust it.
- **Smallest change.** The guard, its place, its two refusals and its record stay. New is one function that says whether a command demonstrably only reads.
- **Left out on purpose.** The guard still judges scripts, bundles and code inside a command by their words, also where the code only recognises such a check. That is on purpose and stays.
- **Over-block and under-block.** Over-block and under-block: which commands pass.
- **Failure.** If the function cannot take the line apart, or a folder cannot be resolved, the command is not a read and all checks run. If the guard itself fails, it says so in one line and lets the command pass, as before.
- **Does the server wait?** Nobody waits. The extra look takes far less than a millisecond, asks no model and starts nothing.
- **Layer and authority.** It takes one refusal away for commands that demonstrably only read. It gives no new right: what such a command does was always allowed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own commands. The guard is a file that every update writes anew, so the change is there with the installation. Nothing is shared between machines.
- **External surfaces.** The guard that runs before each command, and one new word in its record.
- **Rollback.** Reverting the commit and updating writes the older guard back. Lines with “read” in the record stay readable.
- LIVE: on with the installation

### Seen before

- **What counts as a read:** every single command in the line is on a short fixed list, such as search, print, count, sort, compare and hash, and every option of it is on that program’s own list.
- **How it is judged:** the line is taken apart into words as a shell does it, with quotes, joints and lines. The raw text is never enough. What the function cannot take apart is not a read.
- **What is never a read:** a script, a bundle, code inside a command, a variable, a command inside a command, a setting in front, a file as the target, a program in the background, and every program that is not on the list.
- **Options that look harmless and are not** are left off the list: those that write a file, open a pager, call a second program or change the file in place.
- **Git counts only inside the agent’s own home,** because the settings of a repository can name programs. Every folder in which the command may be running has to lie there, also when a change of folder fails.
- **What a read passes:** only the refusal about a check meant for a person. The refusal about spending money stands for reads too.
- **In the record** a read is written down as “read”, after both checks, so that it can be counted.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named four points; each is answered here.

- **Signal vs. Authority.** Right as a description of the guard, and not changed here. The refusals are two decisions of the owner: money, and a check meant for a person. This change takes one case out of the second one, the surely reading command, and adds no refusal.
- **Judgment Within Floors.** The lists do not claim to hold every reading command. They are the floor: what is on them is surely a read, everything else meets the check that it met before. A refused search can be written in a form that is on the list, and the record counts the reads, so a missing program is found and added with a case of its own.
- **Verify the State, Not Its Symbol.** The place alone is not enough here either. Inside the agent home only three kinds of git command count, search, history without differences, and the text of one file, and only with options that call no other program. A pager is not used, because the output goes into a pipe or to the caller. Whoever can write into the agent home can also write the guard itself, so a further look at the settings would not add safety.
- **Bug-Fix Evidence Bar.** The first case of the test starts the real guard as its own program, exactly as it is installed, and gives it lines of the same shape as the refused one: a change of folder, searches with several options, pipes for sorting, counting and cutting, over several lines. On the code of main this case is refused, with the repair it passes.

### Framework generality

Before a session runs a command, a guard looks whether it starts a browser that is controlled by a program, and whether that browser would answer a check meant for a person. It looks for words in the text of the command.
