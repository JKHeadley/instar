# Side-Effects Review — Group: the owner is not asked or warned for nothing

**Version / slug:** `group-owner-is-not-asked-or-warned-for-nothing`

**Change class:** correction — corrects: observed: between 2026-12-18 and 2026-12-25 owners were warned daily about a job that is switched off on purpose, asked again about a project they had marked Done, and shown a failed job for an unchanged dashboard link, and one approval request could not be raised on a day without a waiting card — surface: job warnings, Needs you, the daily note, the health page and one approval request

1. **Harm, one per member:** (1) Agents warn their owner every day that the job "Script Job Supervisor" is not running, although a built-in switch holds it off: four reports from three agents between 21 and 25 December 2026. (2) After the owner marked a project confirmation Done, the first fresh list and the next daily note asked for the same project again: seen on 25 December 2026 in one test project, in both places. (3) The request that lets agent-only work cards start by themselves could not be raised on 25 December 2026, because it refuses while no card waits. (4) Refreshing an unchanged dashboard link counts as a failed job and makes the health page say degraded: seven reports between 18 and 21 December 2026.
2. **Smallest change:** (1) The silence check passes over this one job while its switch is off. (2) The list and the daily note first ask the card whether the owner has answered exactly this confirmation. (3) The request can also be built with an empty list and then speaks of new cards only. (4) The server keeps a short mark of the text last accepted for the pinned link; a held repeat counts as unchanged only if the mark fits.
3. **Left out:** (1) other jobs whose feature is off keep their warning; (2) closing the project itself, every other reminder and the time until another machine has the answer; (3) who may raise the request, how it is confirmed and what it releases; (4) the rule that holds back repeats, the route and the schedule of the job.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Quiet only while the switch of this one job is off; every other warning stays | group-owner-is-not-asked-or-warned-for-nothing.md | upgrades/side-effects/owner-is-not-asked-or-warned-for-nothing.eli16.md |
| Without evidence of the answer the request stays visible | group-owner-is-not-asked-or-warned-for-nothing.md | upgrades/side-effects/owner-is-not-asked-or-warned-for-nothing.eli16.md |
| Same confirmation with Face ID; anything sent outside still asks | group-owner-is-not-asked-or-warned-for-nothing.md | upgrades/side-effects/owner-is-not-asked-or-warned-for-nothing.eli16.md |
| A held repeat counts as unchanged only if the last accepted text is the same | group-owner-is-not-asked-or-warned-for-nothing.md | upgrades/side-effects/owner-is-not-asked-or-warned-for-nothing.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all four take away a needless warning, question or refusal the owner met this week, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused. The approval request refuses less than before.
2. **Under-block:** each member keeps the warning, question or error whenever its evidence is missing: the switch is on, the answer cannot be read, or the mark does not fit.
3. **Level of abstraction:** each condition stands in the check that raises the warning, the question or the error.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** the list and the approval request use the same work cards, but one reads closed confirmations and the other waiting agent-only cards.
6. **External surfaces:** none. Nothing new is sent outside.
7. **Multi-machine posture:** as in the members' records: a machine without the owner's answer keeps asking until it arrives; the other three work on the machine that runs the job, the request or the pinned message.
8. **Rollback cost:** revert the commit, or one member's files.

## Framework generality

No member branches on the program that runs a session (claude-code, codex-cli or gemini-cli). The pinned link belongs to the message channel, not to a session program.

## Self-action

unbounded-self-action: no timer, retry or message is added. Two repeated messages and one repeated question stop.

## Tests

- Job warning: without the repair 1 of the 13 cases of the changed test file fails; with it, joined with main of 25 December 2026, 191 unit, 7 integration and 4 end-to-end cases pass, none skipped.
- Project marked Done: without the repair unit 9 of 10 and integration 14 of 16; with it unit 10 of 10 and integration 17 of 17, 0 not run.
- Approval request: without the change unit 17 of 19 and integration 5 of 7; with it unit 106 of 106, integration 15 of 15 and end to end 2 of 2, 0 not run.
- Dashboard link: without the repair 26 of 30 cases of the two test files pass and exactly the four planned fail; with it all 178 cases of the 22 named files pass, none skipped.

## 6b. Operator-surface quality

One list shows one entry less, and one existing request card has other words on a day when no card waits. No new button.

## 6c. Delight the user

The owner sees an answered project no longer, is not warned about a job that is off on purpose, and does not see a failed job for a link that is right. The pictures show the list before and after, with two made-up projects at 390 by 844 pixels.

Before: upgrades/side-effects/shots/project-confirmation-done/before-390.png
After: upgrades/side-effects/shots/project-confirmation-done/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Four existing checks read one more fact before they warn, ask, refuse or fail; no action is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** #4178 combines two visible rows and #5114 postpones a decision after "Not yet"; the other members name theirs.
- **Differs:** here the warning or question does not arise, instead of being shown better.

## Constitution check

Checked once for each change on 25 December 2026, 112 standards each, all four runs completed; every point is answered in the member's record. Job warning: two points, a limit in a neighbouring check that is older and not touched, and the wish for more than a unit test; the case runs the real scheduler check. Project marked Done: one point, another machine can still ask until it has received the answer; until then it keeps the request visible. Approval request: three points about the quoted words, their scope and outward cards; the confirmation with Face ID decides, as before. Dashboard link: three points.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Ladder Operations, with the member):** before-390.png shows two projects waiting, after-390.png shows only the one that still needs a reply.

## Member: No daily warning about a job that is switched off on purpose

### Summary of the change

Harm. Agents warn their owner every day that the job "Script Job Supervisor" is not running. The job ships enabled, but a built-in switch holds it off, so it can only be skipped. Four reports from three agents between December 21 and 25; one agent sent the warning on 15 of 15 days.
Smallest change. The silence check passes over this one job while its switch is off. It asks the same switch that skips the job.
Left out. Other jobs whose feature is off (the feedback-factory jobs, the decision grading) keep their warning. Their records do not tell a feature that is off from a real fault, so silence there could hide a stopped job.

### Decision-point inventory

One existing decision changes: whether an overdue job raises a warning. It stays a fixed check, without a model call.

### 1. Over-block

Nothing is refused. One warning is no longer raised.

### 1b. Simplest robust route

Ask the switch that already decides the skip. Keep.
Ship the job disabled. Cut: installed agents keep their own setting for enabled, so it would need a migration, and a second one to bring the job back.
Count every skip with the reason disabled as healthy. Cut: that reason is also written when the job list cannot be read or an imported job no longer matches its approval.

### 2. Under-block

If a person switches script runners off for all jobs, this job is quiet too. That is the wish of that person, and the job cannot run then. A safety hold, an unread run history or a machine that is too full does not turn the switch off, so the warning still comes.

### 3. Level-of-abstraction fit

The check for silent jobs already decides which jobs to leave out, for example disabled ones. The new condition stands beside them.

### Framework generality

The change is framework-agnostic. It launches and addresses no session.

### 4. Signal and authority

The warning is information for the owner and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment by a model.

### 5. Interactions

The skip of the job and its entry in the skip record stay as they are. The warnings after three failed gates and after repeated failures are separate and unchanged. A warning that already stands is not taken back; it is only not repeated. While the job is off, the time of its last finished run stays old. On the day it is switched on, one warning therefore comes at once, unless it has finished a run by then. Whoever switches it on should know that.

### 6. External surfaces

One daily message to the owner ends. No route, field or page changes.

### 7. Multi-machine posture

Unchanged. The check runs on the machine that runs the jobs, and the switch is part of the program and of the settings of that machine.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Installed agents

The change is in the server program and works after the next update. No migration is needed, and the agent briefing does not describe this check.

### Conclusion

Tier 1. Two lines in the source, reversible with one revert.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one repeated message ends.

### Evidence pointers

tests/unit/job-continuity-alert.test.ts holds one new case with three steps: quiet while the switch is off, a warning for another job with script runners off, and a warning for the same job when it is switched on but held.

### Seen before

- **Searched:** the silence check, the skip reasons, the script runner switch, their tests and the reports of this week.
- **Found:** the check already leaves out disabled jobs and treats a gate that answers "nothing to do" as healthy. No other change to checkSilentJobs is known; S839 changes a neighbouring function in the same file.
- **Differs:** this job is skipped before its gate and stays enabled, so neither rule reached it.

### Constitution check

One run on this record on December 25, completed, 112 rules, two possible violations. No code was changed.

- **Judgment within floors.** Named because a warning after failed gates waits for three failures. That limit is older, belongs to another check and is not touched here.
- **Bug-fix evidence bar.** Named because only a unit test is cited. The case runs the real scheduler and its real check and replaces only the sending of the message. It is red without the change. The proof on an installed agent is a look after the next update: no new warning for this job, while others still arrive.

### Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (52b15ec6). The reviewer confirmed that the scheduler asks the same switch before it skips this job, and named the first warning after switching on, now in section 5. No code changed after the reading. No type check or test by the reviewer.

## Member: A project marked Done is not asked about again

On 25 December 2026 one test project produced two repeat requests. After the owner marked the card Done, the list said “Agent Management is waiting on you.” The next daily note asked for another Done tap on the very same check. Now both reminders respect the answer.

### Decision points

The project has to be waiting for confirmation. Its card must reflect the same wait and a check later than the current project definition. Only a standing Done by the owner counts. Missing evidence, a plain archive, a restored card or a different wait leaves the request visible.

If a check fails and later passes on the same checklist, the project starts a new wait. Both the list and the daily note must ask again.

### Self-action

unbounded-self-action: none. The check only reads existing records.

### Signal vs authority

No authority added (docs/signal-vs-authority.md). Marking the card Done stops that reminder. Only the existing project actions can close the project.

### Interactions

The board's card and the separate reminder ordinarily share a row. Removing the card exposed the reminder. The daily note also collected confirmations from both checks and queued messages. The same test of the owner's answer now covers both at the point of sending. Other alerts, including stalled progress, keep their own rules. A cached list may take a refresh to change.

### External surfaces

The project summary may include waitDone when the answer matches. Older readers ignore it. No new stored field, route, button or notification.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The open request remains.
2. **Zero raw internals as primary content?** Yes.
3. **Destructive actions de-emphasized?** No action is added.
4. **Plain language and phone width?** Yes. Both lists fit at 390 pixels.

### 6c. Delight the user (Delight the User standard)

The owner sees the unanswered project once. Chromium at 390 by 844 pixels ran the console list and its row builder with two made-up project summaries. Weekly Report has a standing Done and Welcome Page still needs a reply. The integration test checks the real server separately.

- Before: upgrades/side-effects/shots/project-confirmation-done/before-390.png
- After: upgrades/side-effects/shots/project-confirmation-done/after-390.png

### Simplest robust route

simplestRobustRoute: this is it. Read the card's existing close and the record that began the wait. Saving a second answer would require keeping two records in step.

### Team posture

Only a person's recorded owner action counts. No other team member gains access or loses a separate request.

### Multi-machine posture

A machine missing the close can still ask until the records arrive. Each machine uses its own copy of the same records. No extra synchronization is needed.

### Rollback cost

Revert the change. The separate reminder can appear again. The owner's answer remains on the card.

### Seen before

- **Searched:** project card history, list consolidation and the daily note.
- **Found:** #4178 combines two visible rows and #5114 postpones a decision after “Not yet”.
- **Differs:** a closed card has left the list, so the remaining reminder has no visible duplicate.

### Constitution check

One run on 25 December 2026 checked 112 standards. Rule 117 raised the delay before another machine receives the close. Until it arrives, that machine cannot distinguish an answered request from one still waiting. The reader keeps the request visible in that case. The existing board journal carries the answer, and the next fresh read after synchronization uses it. No new copy of the answer is stored.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 25 December 2026. The reviewer requested a new test for a failed check that later passes on the same checklist.

**Pictures reviewed (Ladder Operations):** before-390.png shows Weekly Report and Welcome Page waiting, count 2. after-390.png shows only Welcome Page waiting, count 1.

## Member: The approval for agent-only cards can be asked on a quiet day

- Harm and count: the owner's choice that agent-only cards start by themselves could not be put before him for confirmation, because the request refuses to be built while no card waits. Observed on 25 December 2026 on one installation; no request of this kind has been raised there since the form exists.
- Smallest change: the two conditions that refuse an empty list go away, and three sentences speak of new cards when none waits.
- Taken back on purpose: the specification said the request is never sent with an empty list. The row now allows it and says that it covers later cards only.
- Left out: who may raise the request, how it is confirmed, and what it releases stay as they are.

### Decision points
None is added; two conditions are removed. The owner still decides with Face ID on an accepted device.

### Side-effects questions
1. **Over-block:** less than before: a request with an empty list is no longer refused.
2. **Under-block:** none found. The approval releases what it released before: the cards on its list, and later cards that the server marked and that send nothing outside. The exact check before the tap also runs for an empty list: a card that came in between makes the request stale.
3. **Level of abstraction:** the same builder, check and store as before. The store already accepted an empty list.
4. **Signal vs authority:** no new authority (docs/signal-vs-authority.md). The authority is the owner's Face ID confirmation.
5. **Interactions:** the "approve and widen" control uses the same builder and also works with an empty list now. A refresh after a changed board is built the same way, at most three times in one window.
6. **External surfaces:** the text of the request when no card waits. No route, field or setting is added.
7. **Multi-machine posture:** unchanged: the approval record is replicated as before, and older machines read it as the strict rule.
8. **Rollback cost:** revert the commit. An approval already given stays valid and can be taken back on the Work page.

### Self-action
unbounded-self-action: none is added. The request is raised by a call, not by a timer. After the owner's approval agent-only cards start without a tap each; that is the approval's purpose, and the limits on parallel work are unchanged.

### 6c. Delight the user
The request says in one sentence what happens and that nothing goes outside without a question. It stays under 60 words.

- Screenshots: no visible change — the same request card, other words when no card waits

### Class-Closure Declaration
`unbounded-self-action`: closure n/a. No timer, retry or message is added.

### Seen before
- **Searched:** the specification, the code, the tests and the history of main for this approval
- **Found:** the specification excluded an empty list on purpose, in the row on when to send the request, on a day with several hundred waiting cards
- **Differs:** this change takes that one condition back, in the specification too, and adds none

### Second-pass review

**Reviewer:** Ladder Operations, who did not write this change.

### Constitution check

One completed run on 25 December 2026, 112 standards, three findings. The quoted words: the server itself reads them from the logged message of the owner and refuses the request when they do not match; that is unchanged and tested. The scope of those words: they do not authorize anything; the request states the scope in plain words and the confirmation with Face ID decides. Outward cards always ask: that rule is older and is not part of this change.

## Member: An unchanged dashboard link is no failed job

- **Harm:** a job refreshes the pinned message with the link to the dashboard. If the link is still the same, the edit is held back as a repeat of a text already accepted. The refresh then ends as an error, the job counts as failed, and the health page says degraded, although the right link is in place. Seven reports came in between 18 and 21 December 2026.
- **Smallest change:** the server keeps a short mark of the text last accepted for this message, next to the saved message number. A held repeat counts as unchanged only if this mark fits. The mark is deleted before an edit to another text.
- **Left out on purpose:** the rule that holds back repeats, the route, the schedule of the job, and the way a deleted message is replaced.

### Summary of the change

A refresh of the pinned dashboard link that finds the same text is no longer an error. Tier 1, one runtime file.

### Decision-point inventory

One changed: a held repeat of the pinned link counts as unchanged if the mark of the last accepted text fits.

### 1. Over-block

None. Without a fitting mark the refresh ends as an error, as before.

### 2. Under-block

The case A, B and back to A is covered: the mark is deleted before the edit to B, so the held repeat of A is still an error.

### 3. Level-of-abstraction fit

Simplest sound route: the function that writes the pinned message is the only one that knows which text it last wrote. The rule against repeats looks at time and text and cannot know what the message shows now.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a message of the server and no session program.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule against repeats, the replacement of a deleted message and Telegram's own answer that nothing changed work as before.

### 6. External surfaces

POST /telegram/dashboard-refresh answers 200 instead of 502 when the link is unchanged. No new message is sent.

### 7. Multi-machine posture

The mark is kept on the machine that sends, next to the message number that was already kept there. If the sending machine changes, the other one has no mark and stays as strict as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An unchanged link no longer makes a job fail, and a link that changed back is still noticed. Seven reports (90376dd2, b5060574, ba94f11b, 8bcbdb5c, 0a408b70, 160310f2 and e5cce900), received between 18 and 21 December 2026.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a false failure falls away.

### Evidence pointers

tests/unit/telegram-dashboard-edit-rejection.test.ts and tests/integration/telegram-dashboard-edit-rejection.test.ts, and the seven reports.

### Seen before

- **Searched:** the history of the pinned dashboard message, all places that treat a held repeat, and open changes that touch src/messaging/TelegramAdapter.ts.
- **Found:** two other places in the same file already treat a held repeat as fine. An earlier correction made this place strict, so that an uncertain edit never leads to a second message.
- **Differs:** here the text can change and change back, so a held repeat alone is no proof. The strictness of the earlier correction stays.

### Constitution check

One completed run, 112 standards, three possible points, all about how far the mark can be trusted. Each is answered here; the code stays.

- **Can the mark be out of date?** A held repeat exists only within a quarter of an hour after this same machine had the same text accepted. The mark is asked only then. If somebody deletes or changes the message by hand in that time, the refresh can call it unchanged once. The next refresh after that time really writes, notices a deleted message and replaces it.
- **Why is the mark kept per machine?** The message number and the record of accepted texts are kept per machine as well. The mark only speaks together with that record. A machine that never wrote the message has no mark and gets no held repeat from its own record.
- **Does a refusal stay visible?** Yes. Only the held repeat with a fitting mark counts as unchanged, exactly as Telegram's own answer that nothing changed, and the log says so. Every other held edit is still an error.

### Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. A, B and back to A: the old mark is deleted before the edit to another text is sent. After an accepted, lost or unanswered B, a held repeat of A is not taken as unchanged.
2. If the mark cannot be deleted, no edit goes out. If only the new mark cannot be stored, nothing wrong stays behind.
3. The text holds no time and no PIN, so the mark is stable. Chat and message number are part of it.
4. An edit that Telegram refuses frees its place in the check for repeats, so the answer that nothing changed needs no mark of its own.
5. An edit that is still under way stays an error, as before.
6. Two notes, no condition: the first refresh after the update may still answer with the old error once, and two refreshes with different links at the same moment could store the wrong mark.

Tier 1. Runtime file: src/messaging/TelegramAdapter.ts. Test files: tests/unit/telegram-dashboard-edit-rejection.test.ts and tests/integration/telegram-dashboard-edit-rejection.test.ts.

- **Harm removed.** A job refreshes the pinned message with the link to the dashboard. If the link is still the same, the edit is held back as a repeat of a text already accepted. The refresh then ends as an error, the job counts as failed, and the health page says degraded, although the right link is in place. Seven reports came in between 18 and 21 December 2026.
- **Smallest change.** The server keeps a short mark of the text last accepted for this message, next to the saved message number. A held repeat counts as unchanged only if this mark fits. The mark is deleted before an edit to another text.
- **Left out on purpose.** The rule that holds back repeats, the route, the schedule of the job, and the way a deleted message is replaced.
- **Over-block and under-block.** Every other held or uncertain edit is still an error and never leads to a second message.
- **Failure.** If the old mark cannot be deleted, no edit goes out. If the new mark cannot be stored, the next held repeat is an error as before.
- **After the update.** A saved file without a mark is still read. The first refresh may end with the old error once, until one edit was accepted.
- **Known and left.** Two refreshes with different links at the same moment could store the wrong mark. This was never seen, so nothing was built for it.
- **A test setup.** The made-up PIN left the setup of the integration test. It plays no part, because the message never holds it, and the type check rejected it there.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The mark is kept on the machine that sends, next to the message number that was already kept there. If the sending machine changes, the other one has no mark and stays as strict as before.
- **External surfaces.** The refresh route answers 200 instead of 502 when the link is unchanged. No new text is sent.
- **Rollback.** Revert the commit. The older version ignores the mark in the saved file. No migration or state repair.

### Seen before

- **Searched:** the history of the pinned dashboard message, all places that treat a held repeat, and open changes that touch src/messaging/TelegramAdapter.ts.
- **Found:** two other places in the same file already treat a held repeat as fine. An earlier correction made this place strict, so that an uncertain edit never leads to a second message.
- **Differs:** here the text can change and change back, so a held repeat alone is no proof. The strictness of the earlier correction stays.

### Constitution check

One completed run, 112 standards, three possible points, all about how far the mark can be trusted. Each is answered here; the code stays.

- **Can the mark be out of date?** A held repeat exists only within a quarter of an hour after this same machine had the same text accepted. The mark is asked only then. If somebody deletes or changes the message by hand in that time, the refresh can call it unchanged once. The next refresh after that time really writes, notices a deleted message and replaces it.
- **Why is the mark kept per machine?** The message number and the record of accepted texts are kept per machine as well. The mark only speaks together with that record. A machine that never wrote the message has no mark and gets no held repeat from its own record.
- **Does a refusal stay visible?** Yes. Only the held repeat with a fitting mark counts as unchanged, exactly as Telegram's own answer that nothing changed, and the log says so. Every other held edit is still an error.

### Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a message of the server and no session program.
