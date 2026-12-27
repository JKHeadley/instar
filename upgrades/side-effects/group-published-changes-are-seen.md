# Side-Effects Review — Group: the daily check sees published changes, and the weekly forecast no longer mixes two weeks

**Version / slug:** `group-published-changes-are-seen`

**Change class:** correction — corrects: observed: on 27 December 2026 all four requests that name a pull request read its state as unknown; on 27 December 2026 weekly forecasts were far too low after an early reset, some below zero; on 27 December 2026 one test case was red in the code host's full run of main although main was healthy — surface: the daily check of what the owner asked for reads whether a change is in the published version, and says when it could not and the forecast of how much of a week will be used counts only the present week and one test file

1. **Harm, one per member:** (1) The daily check of what the owner asked for is written to read pull requests and releases, but the server never gave it a way to do so. Since 2 December 2026 every pull request read as unknown, four of four on 27 December, and no request was ever closed because its change went live. (2) On 27 December 2026 weekly forecasts were far too low, some of them below zero. The week had begun anew early, and its next end had moved by about a day only. The program took that for the same week and drew one line through the readings of both, and the line fell. (3) One test case was red in the code host's full run of main on 27 December 2026, although main was healthy, because that machine has no Claude Code. The red started a second full check of main, more than half an hour of machine time.
2. **Smallest change:** (1) The server hands over the two readers it already has. Because this path runs for the first time, five faults in it are repaired: an answer "Not Found" counted as "not in the release", a failed read could change a state, every new release counted as progress, the first answer would have counted as a change of something the owner had rejected, and nothing told the judge that a live change may cover only a part of the request. LIVE: on with the installation. (2) Only readings since the beginning of the present week count, and a falling line is not used as a pace. LIVE: on with the installation. (3) The case writes the path of a program that is there on every machine into its example configuration.
3. **Left out:** (1) No new read, route, setting, timer or store. Requests without a pull request as proof are not closed by this. (2) The readings, their history and the smallest number of readings for a forecast stay as they are. (3) The case is not skipped where Claude Code is missing, because then the code host would never check it. That the program refuses to start without an engine stays.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A request can be closed because the change that fulfils it is in the published version | group-published-changes-are-seen.md | upgrades/side-effects/published-changes-are-seen.eli16.md |
| After an early reset the forecast uses the new week alone, or says that it does not know yet | group-published-changes-are-seen.md | upgrades/side-effects/published-changes-are-seen.eli16.md |
| One of our own tests also passes on a machine without Claude Code | group-published-changes-are-seen.md | upgrades/side-effects/published-changes-are-seen.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets the daily check of requests see that a change is published, one keeps the forecast of an account to the present week, and one lets a test pass on a machine without Claude Code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the daily check a revert does. For the forecast a revert does. For the test a revert does.

## Side-effects questions

1. **Over-block:** A request could be closed although the live change covers only a part of it; the judge is told to keep it open in doubt, and closed requests are looked at again every day. For up to about twelve hours after an early reset an account has no forecast; before, a wrong one could stand there.
2. **Under-block:** A change that landed inside a group carries the title of the group, so it closes nothing; the request is then only shown longer. The words "not enough readings to tell" also appear when there are plenty of readings but they fall.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The judge decides by meaning whether a live change covers the whole request; the code checks that the change really is in the published version. Closing a request sends nobody a message and approves nothing. The forecast follows one fixed rule and approves nothing. The test decides nothing in the program. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The daily check already read commitments and messages; it now also gets an answer about pull requests and releases, from the reader the server uses elsewhere. The balancing of accounts reads this forecast. An account whose forecast was too low was preferred until now; with the right forecast it no longer is. The rules of the balancing are not changed.
6. **External surfaces:** The result of the daily check can say "could not check: releases", and it asks the code host about the pull requests that a request names, through the reader that exists; The forecast can be empty more often, with a reason that existed before.
7. **Multi-machine posture:** The machine that makes the daily check reads the code host; the record is shared as before. Each machine forecasts from the readings it has, and the overview joins them for each login, as before. The changed test runs on one machine.
8. **Rollback cost:** revert the commit, or one member's files. Requests closed by then stay closed, and pull requests read as unknown again. The forecast can mix two weeks again; no stored data changes. The test fails again where Claude Code is missing.

## Framework generality

The record of requests is the same for claude-code, codex-cli, gemini-cli and any other framework. The forecast counts percent of a week and is the same for accounts of claude-code, codex-cli, gemini-cli or another framework. The test does not depend on which framework is installed any more.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The published changes: joined with main, 2916 unit cases in 201 files, 145 integration and 249 end-to-end cases pass; 4 did not run, three need a speech program and one a real Windows machine. Without the change exactly the planned cases fail. In a trial with 23 finished requests and the real judge, the rule as it stands closed the same 3 in each of four runs, all rightly, and none when the change belonged to another request.
- The forecast: joined with main, all 112 cases of the 6 named files pass, 96 unit, 14 integration and 2 end-to-end. Without the change exactly the five new cases fail. Old readings were replayed through both versions: before, the forecast was lower than what was already used 62 times, with the change no time.
- The test: on a machine without Claude Code 1 of its 9 cases failed before the change and all 9 pass with it; joined with main, all 218 cases of 10 files pass, 166 unit, 50 integration and 2 end-to-end.

## 6b. Operator-surface quality

No page changes with the daily check. No page is changed for the forecast; an existing sentence can stand there more often. No page changes with the test.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The daily check runs as often as before. The forecast starts nothing. The changed test starts nothing new.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check and the readers exist; the server never connected them. The program already parts two weeks when the end moves far; a small move was not noticed. The other cases of the file need no program.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the published changes; one run for the forecast; two runs for the test), every run completed; every point is answered in the member's record: three points for the published changes, all answered in the record, four possible points for the forecast, all answered in the record, two possible points for the test in two runs, both about sentences of its paper, corrected there.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The daily check sees when a change is published

- **Harm:** The daily check of what the owner asked for is written to read pull requests and releases, but the server never gave it a way to do so. Since 2 December 2026 every pull request read as unknown, four of four on 27 December, and no request was ever closed because its change went live.
- **Smallest change:** The server hands over the two readers it already has. Because this path runs for the first time, five faults in it are repaired: an answer "Not Found" counted as "not in the release", a failed read could change a state, every new release counted as progress, the first answer of GitHub would have counted as a change of something the owner had rejected, and nothing told the judge that a live change may cover only a part of the request. A review that could not read says so in its result.
- **Left out on purpose:** No new read, route, setting, timer or store. Requests without a pull request as proof are not closed by this.

### Summary of the change

attachIntentAlignment hands both readers to startUserIntentAlignment: the server's own GitHub runner, its answer parsed, and the last result of the update check. released() accepts only a real comparison and carries the title of the change; its detail holds only in or not in. evaluate() keeps the state when a read that answered before fails now, and a rejection by the person holds on when GitHub answers for the first time. The pass record has the optional couldNotCheck. statePrompt has one more rule for the reads named release-pr.

### Decision-point inventory

One. Does this live change cover all that the person asked for? The judge that already decides each state decides it, from the title of the change and the person's words.

### 1. Over-block

A request can stay open although its change covers it, when the title of the change does not say so. A change that landed inside a group has the title of the group, so it closes nothing. That is the safe side: the request is only shown longer. After the installation the first answer about a landed change counts once as movement, so a late request can look fresh for one round.

### 2. Under-block

A title can promise more than the change does. Then a request is closed too early; the owner's next word about it opens it again, as before. A number such as PR 123 without a link is taken as one of the repository the agent is set to; for an agent that works on another one, the rule about the title is the only guard. Requests whose proof is a message or a look at a page are not touched by this.

### 3. Level-of-abstraction fit

Simplest sound route: the check already knows how to read a release; it gets the reader. A second program that closes requests would be a second authority.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The two reads are signals. The judge that already decides each state decides here too, and the code only allows done when a release was really read. Nothing is blocked. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No fixed list of words is used. Only the answers GitHub gives to a comparison are named in the code; everything else is no comparison.

Real requests, real pull request titles, real release comparisons, the real judge; read only, nothing was written to the record. Twenty-three finished requests that name a landed change:

- **Without the new rule:** 17 of 23 were closed in at least one of two runs. Many of these were wrong, because the change covered only a part. With a change that belongs to another request, 3 were closed.
- **With the first wording:** one of two runs closed a complaint about a whole kind of failure on the repair of one case. So the rule was sharpened before this change went on.
- **With the rule as it stands here:** four runs, the same 3 of 23 closed in every run. Each was compared with the person's own words and is right. With a change that belongs to another request, none of 23 was closed.

So this check closes few requests, on purpose. The others stay open until the person says so or another proof exists.

### 5. Interactions

No GitHub sign-in, no program, no answer or no comparison: the read counts as not made, the result says `couldNotCheck: releases`, and a state that rested on an earlier read stays. While GitHub cannot be read, a request it answered for once is not judged again, so it does not turn stalled in that time either; the result says so. The person's own word is still taken at once. A letter about a stuck request is sent as before; one fewer when the change is live.

### 6. External surfaces

The review asks GitHub for the state and title of the pull requests that a reply or a promise names, and compares their commit with the published release. It uses the sign-in the server already holds and the version from the update check the server already makes. Nothing is written there. No message and no card goes to the owner when a request is closed.

### 6b. Operator-surface quality

No page or form is touched. The owner's daily summary links to the message, as for every request, and copies no words.

### 7. Multi-machine posture

Only the machine that holds the lease runs the review, and its result is shared as before. The result has one more optional field; a machine with the older version ignores it.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

The check can now see that a change is live; before, it never could. It closes only what a title plainly covers, see the trial. One case starts the real server with a small program in the place of the GitHub one: the review it started reads the pull request and the release, and closes the request; without the connection it is red. One line over the real route shows that a server without an update check answers `couldNotCheck: releases`. One case in the review tests shows the three failures: no comparison is no miss, a silent GitHub leaves the state, and a newer release alone asks nobody again. Two cases hold a rejection: the first answer of GitHub closes nothing, a merge after it may.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The review runs as often as before.

### Evidence pointers

tests/e2e/intent-alignment-alive.test.ts, tests/unit/intent-alignment-review.test.ts. One case starts the real server with a small program in the place of the GitHub one: the review it started reads the pull request and the release, and closes the request; without the connection it is red. One line over the real route shows that a server without an update check answers `couldNotCheck: releases`. One case in the review tests shows the three failures: no comparison is no miss, a silent GitHub leaves the state, and a newer release alone asks nobody again. Two cases hold a rejection: the first answer of GitHub closes nothing, a merge after it may.

### Seen before

- **Searched:** the record of requests, the review, the server's other users of the GitHub reader, and the changes in work on the same files.
- **Found:** the design of 2 December names both reads. The code and its tests with stand-ins came with it; the connection did not.
- **Changed:** the existing check and the existing reader. Nothing stands beside them.

### Constitution check

One completed run, three points.

- **Verify the state, not its symbol (a title may promise more than the change delivers):** right as a limit, and named above. The title is not taken alone: the change must really be in the published release, and the judge must find everything the person asked for in it. In doubt the request stays open. The trial below was made for exactly this point.
- **The agent carries the loop (the person would have to notice a wrong closing):** the person is not the only one. The full review looks at closed requests again every day, and Jobs and Projects checks every request closed this way in the first week against the person's own words.
- **Simplest robust route (the trial was still being counted):** the trial is done and stands above. Its pull requests, titles and release comparisons are real reads of GitHub, not stand-ins.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** One reading by a non-author on 27 December 2026, the source files and their readers, and once more the difference to the final version.

- One finding, repaired before this pass: the first answer of GitHub would have lifted the hold on a request the person had rejected. It now stays until something really changes. A hold that a real change had already lifted is not put back.
- Five ways through that rule were followed: never read before, silent in the pass that first sees the rejection, first "not in the release" and later in it, open at the first answer and merged later, merged unseen during the gap.
- A wrong number in a page, "Not Found", a rate limit and a missing sign-in were checked: each counts as not read. Nothing polls.

Jobs and Projects looks at the first full review after the installation: how many requests it closed, each against the words.

Tier 1. Runtime files: src/server/AgentServer.ts, src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentRecords.ts, src/intentAlignment/types.ts. Test file: tests/e2e/intent-alignment-alive.test.ts, tests/unit/intent-alignment-review.test.ts. The description docs/specs/user-intent-alignment.md names the kinds that are stored, and those stay the same.

- **Harm removed.** The daily check of what the owner asked for is written to read pull requests and releases, but the server never gave it a way to do so. Since 2 December 2026 every pull request read as unknown, four of four on 27 December, and no request was ever closed because its change went live.
- **Smallest change.** The server hands over the two readers it already has. Because this path runs for the first time, five faults in it are repaired: an answer "Not Found" counted as "not in the release", a failed read could change a state, every new release counted as progress, the first answer of GitHub would have counted as a change of something the owner had rejected, and nothing told the judge that a live change may cover only a part of the request. A review that could not read says so in its result.
- **Left out on purpose.** No new read, route, setting, timer or store. Requests without a pull request as proof are not closed by this.
- **Over-block.** A request can stay open although its change covers it, when the title of the change does not say so. A change that landed inside a group has the title of the group, so it closes nothing. That is the safe side: the request is only shown longer. After the installation the first answer about a landed change counts once as movement, so a late request can look fresh for one round.
- **Under-block.** A title can promise more than the change does. Then a request is closed too early; the owner's next word about it opens it again, as before. A number such as PR 123 without a link is taken as one of the repository the agent is set to; for an agent that works on another one, the rule about the title is the only guard. Requests whose proof is a message or a look at a page are not touched by this.
- **Failure.** No GitHub sign-in, no program, no answer or no comparison: the read counts as not made, the result says `couldNotCheck: releases`, and a state that rested on an earlier read stays. While GitHub cannot be read, a request it answered for once is not judged again, so it does not turn stalled in that time either; the result says so. The person's own word is still taken at once.
- **Does the server wait?** No. The same question is asked once per message, away from the delivery.
- **Layer and authority.** The two reads are signals. The judge that already decides each state decides here too, and the code only allows done when a release was really read. Nothing is blocked. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that holds the lease runs the review, and its result is shared as before. The result has one more optional field; a machine with the older version ignores it.
- **External surfaces.** The review asks GitHub for the state and title of the pull requests that a reply or a promise names, and compares their commit with the published release. It uses the sign-in the server already holds and the version from the update check the server already makes. Nothing is written there. No message and no card goes to the owner when a request is closed.
- **Rollback.** Revert the commit. Requests made by then stay as ordinary requests.

### Trial on real messages

Real requests, real pull request titles, real release comparisons, the real judge; read only, nothing was written to the record. Twenty-three finished requests that name a landed change:

- **Without the new rule:** 17 of 23 were closed in at least one of two runs. Many of these were wrong, because the change covered only a part. With a change that belongs to another request, 3 were closed.
- **With the first wording:** one of two runs closed a complaint about a whole kind of failure on the repair of one case. So the rule was sharpened before this change went on.
- **With the rule as it stands here:** four runs, the same 3 of 23 closed in every run. Each was compared with the person's own words and is right. With a change that belongs to another request, none of 23 was closed.

So this check closes few requests, on purpose. The others stay open until the person says so or another proof exists.

### Seen before

- **Searched:** the record of requests, the review, the server's other users of the GitHub reader, and the changes in work on the same files.
- **Found:** the design of 2 December names both reads. The code and its tests with stand-ins came with it; the connection did not.
- **Changed:** the existing check and the existing reader. Nothing stands beside them.

### Constitution check

One completed run, three points.

- **Verify the state, not its symbol (a title may promise more than the change delivers):** right as a limit, and named above. The title is not taken alone: the change must really be in the published release, and the judge must find everything the person asked for in it. In doubt the request stays open. The trial below was made for exactly this point.
- **The agent carries the loop (the person would have to notice a wrong closing):** the person is not the only one. The full review looks at closed requests again every day, and Jobs and Projects checks every request closed this way in the first week against the person's own words.
- **Simplest robust route (the trial was still being counted):** the trial is done and stands above. Its pull requests, titles and release comparisons are real reads of GitHub, not stand-ins.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

## Member: The weekly forecast never mixes two weeks

- **Harm:** on 27 December 2026 weekly forecasts were far too low, some of them below zero. The week had begun anew early, and the next end of the week had moved by about a day only. The program took that for the same week, drew one line through the readings of both weeks, and the line fell.
- **Smallest change:** only readings since the beginning of the present week count, and a falling line is not used as a pace. Nothing is stored or read differently.
- **Left out on purpose:** the readings, their history and the smallest number of readings for a forecast stay as they are.

### Summary of the change

forecastWindow leaves out readings from before the beginning of the present window, for every length of line, and drops a pace below zero.

### Decision-point inventory

One, by a fixed rule: is there a usable pace of the present week? No text is interpreted and no model is asked.

### 1. Over-block

For up to about twelve hours after an early reset an account has no forecast. Before, a wrong one could stand there.

### 2. Under-block

A pace of exactly zero is still a pace: an account that nobody uses is forecast to stay where it is.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that makes the forecast; every place that shows or uses it gets the corrected value.

### Framework generality

The forecast counts percent of a week. It is the same for accounts used with claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The balancing of accounts reads this forecast and prefers the account with the lowest one. So until now an account whose forecast was too low, but above zero, was preferred, even if it would really reach its limit. With the right forecast it is no longer chosen for that. An account whose forecast was below zero was passed over. Now, right after a reset and with nothing used, the existing rule for freshly reset accounts can choose it. With something used but no pace yet, it is passed over until there is a forecast. The rules of the balancing are not changed.

### 6. External surfaces

The answer of GET /quota-pacing keeps its form. Its forecast can be empty more often, with the reason "not-enough-readings", which existed before. Only the owner can read it, as before.

### 7. Multi-machine posture

Each machine forecasts from the readings it has, and the overview joins the results of all machines for each login, both as before. Nothing new is shared.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

A forecast is made from the present week alone, or not at all. The five new cases use invented readings.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing grows. The beginning of the week is calculated from the end that is already known.

### Evidence pointers

tests/unit/quota-pacing.test.ts, tests/integration/quota-pacing-routes.test.ts, tests/e2e/quota-pacing-alive.test.ts; run as they are: tests/unit/manual-quota-balance.test.ts, tests/integration/manual-quota-balance.test.ts. The five new cases use invented readings.

### Seen before

- **Searched:** the forecast, the places that use it, and the changes to its file.
- **Found:** the program already parts two weeks when the end of the week moves far. A small move was not noticed.
- **Not a repeat:** no earlier change looks at the beginning of the present week.
- **Replayed:** the reader ran old readings through both versions. Before, the forecast was lower than what was already used 62 times, 61 of them below zero. With the change this happened no time. In 63 cases the answer became "not enough readings to tell".
- **Honest limit:** the replay looks at past readings only. The words "not enough readings to tell" also appear when there are plenty of readings but they fall; that is not exact, and the words stay as they are.

### Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **The answer says "not enough readings" also when there are enough readings but they fall.** True, and written into the record as an honest limit. The answer is still "no forecast", which is right; only its reason is not exact. A new reason would change what the page and the balancing of accounts read, so it is not added here.
- **The smallest number of readings, three over twelve hours, keeps a new week without a forecast for a while.** That number is older than this change and stays as it is. The change only stops filling the gap with readings of another week.
- **Each machine forecasts from the readings it has.** As before. The overview joins the results of all machines for each login when it is read, and this change does not touch that.
- **Who may see the forecast?** Unchanged: only the owner. It is not among the pages that are open to a team, and this change opens nothing.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The forecast uses only readings of the present window, for all three lengths of line, and a falling line is not used.
2. Old readings were run through both versions. Forecasts below what was already used, 62 before, do not occur any more.
3. The larger effect is in the balancing of accounts: a forecast that was too low, but above zero, made an account preferred. That ends. An account with nothing used right after its reset can be chosen by the rule made for that case.
4. The words "not enough readings to tell" also stand there when enough readings fall. Noted, not changed here.

Tier 1. Runtime file: src/monitoring/quotaPacing.ts, docs/specs/quota-pacing-forecast.md, docs/specs/quota-pacing-forecast.eli16.md. Test file: tests/unit/quota-pacing.test.ts, tests/integration/quota-pacing-routes.test.ts, tests/e2e/quota-pacing-alive.test.ts; run as they are: tests/unit/manual-quota-balance.test.ts, tests/integration/manual-quota-balance.test.ts.

- **Harm removed.** On 27 December 2026 weekly forecasts were far too low, some of them below zero. The week had begun anew early, and the next end of the week had moved by about a day only. The program took that for the same week, drew one line through the readings of both weeks, and the line fell.
- **Smallest change.** Only readings since the beginning of the present week count, and a falling line is not used as a pace. Nothing is stored or read differently.
- **Left out on purpose.** The readings, their history and the smallest number of readings for a forecast stay as they are.
- **Over-block and under-block.** Over-block: for up to about twelve hours after a reset there is no forecast, where before a wrong one could stand. Under-block: a pace of exactly zero still counts as a pace.
- **Failure.** Too few readings: the forecast says that it does not know, with its reason. The part already used is shown in every case.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine forecasts from the readings it has, and the overview joins the results of all machines for each login, both as before. Nothing new is shared.
- **External surfaces.** The answer of GET /quota-pacing keeps its form. Its forecast can be empty more often, with the reason "not-enough-readings", which existed before. Only the owner can read it, as before.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the forecast, the places that use it, and the changes to its file.
- **Found:** the program already parts two weeks when the end of the week moves far. A small move was not noticed.
- **Not a repeat:** no earlier change looks at the beginning of the present week.
- **Replayed:** the reader ran old readings through both versions. Before, the forecast was lower than what was already used 62 times, 61 of them below zero. With the change this happened no time. In 63 cases the answer became "not enough readings to tell".
- **Honest limit:** the replay looks at past readings only. The words "not enough readings to tell" also appear when there are plenty of readings but they fall; that is not exact, and the words stay as they are.

### Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays.

- **The answer says "not enough readings" also when there are enough readings but they fall.** True, and written into the record as an honest limit. The answer is still "no forecast", which is right; only its reason is not exact. A new reason would change what the page and the balancing of accounts read, so it is not added here.
- **The smallest number of readings, three over twelve hours, keeps a new week without a forecast for a while.** That number is older than this change and stays as it is. The change only stops filling the gap with readings of another week.
- **Each machine forecasts from the readings it has.** As before. The overview joins the results of all machines for each login when it is read, and this change does not touch that.
- **Who may see the forecast?** Unchanged: only the owner. It is not among the pages that are open to a team, and this change opens nothing.

### Framework generality

The forecast counts percent of a week. It is the same for accounts used with claude-code, codex-cli, gemini-cli or another framework.

## Member: A test names a program that is always there

### Three questions

1. **Harm removed, and how often:** one test case was red in the code host's full run of main on 27 December 2026, although main was healthy. That red started a complete second check of main, more than half an hour of machine time. It would come back at every full run there.
2. **Smallest change:** the case writes the path of a program that is there on every machine into its example configuration. Four lines added, two removed, in one test file.
3. **Left out on purpose:** skipping the case where Claude Code is not installed: then the code host would never check it. A change of the product: its refusal without a program is right.

### What is known and what is inferred

- Known: the case loads a real configuration, and loading one stops with "Claude CLI not found" when no Claude program is found.
- Known: the code host has no Claude program, our own machines have one. So the case was green with us and red there.
- Known: a path written in the configuration is used as it is when a file is there.

### What changes

- `tests/unit/old-screen-phrases-migration.test.ts`: the case about a configuration without a list names the running Node program as `claudePath`. What it checks is unchanged.

### 1. Over-block

None.

### 2. Under-block

None seen. It was the only failed case of that run, and that is one run. If another test needs an installed program, the full run at the code host shows it by name.

### 3. Level-of-abstraction fit

In the one test case that had the gap.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The program is only named, never started: the case reads settings.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case gives the same result on a machine with and without Claude Code. Skipping it there is out: the code host would never check it. Failure prevented: a red run of a healthy main. Guard: the full run at the code host, which has no Claude program.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all test files that load a real configuration
- **Found:** the usual way is a `claudePath` in the example configuration; this case had none
- **Differs:** nothing new is built.

### Constitution check

The constitution check was run twice on 27 December 2026, at 08:09 and 08:10, and completed both times. The first run named one point, No Deferrals: a sentence of this paper read as if a second test with the same gap were known; it was meant for future tests and is now exact. The second run named one point, Claims Carry Their Evidence and Its Limits: the corrected sentence claimed more than one run can show; it now names that limit. No point concerns the change itself.

### Second-pass review

**Reviewer:** Ladder Operations (non-author) read the code on 27 December 2026. VERDICT: PASS. It checked that a program path written in the configuration is used before any search, and that the running Node program exists on every machine, so the case passes without a Claude program and still checks the same two answers.
