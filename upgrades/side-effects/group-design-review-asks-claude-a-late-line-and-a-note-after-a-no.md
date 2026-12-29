# Side-Effects Review — Group: every design review asks Claude, a late first line, a note after a declined service

**Version / slug:** `group-design-review-asks-claude-a-late-line-and-a-note-after-a-no`

**Change class:** capability — ladder: not applicable: the note after a declined service is a reading only, sends nothing and runs under the switch for repeated offers, and the other two members are corrections of the review of design drafts and of the start of a confined session

1. **Harm, one per member:** (1) Before something bigger is built, an agent has its design draft read by other models. An ordinary agent left out the Claude reviewer even with Claude installed and signed in, so its drafts got one reader fewer, and nobody had chosen that. (2) A confined session, the kind that works on an error report with few rights, was ended before it began when the machine drew its first line later than 0.3 seconds. (3) A person may decline a recommended service because of its price, or because another way was already there. When that later changes, nothing takes note of it, so nobody can decide whether a second offer would ever be right.
2. **Smallest change:** (1) The default no longer depends on the kind of agent. If the owner has chosen nothing, Claude is asked when the agent may use it, the program is there and a login exists. LIVE: with the installation; the login of the subscription is used and never a paid key. (2) The start looks again every 0.3 seconds, for about five seconds, whether the typed line is on the screen. Before, it looked once. LIVE: with the installation; no setting is needed. (3) A small file on this computer notes three kinds of real change after a no: a dated change of the service itself, a setup that has become available, and the loss of the last other computer or of the second provider. LIVE: with the installation, as a record only.
3. **Left out:** (1) The approved design of the reviewers still says that this one is off for ordinary agents, and this change replaces that point. One old comment in a skill file is corrected with the next change of that file. (2) The other waits of this start have their own limits of five and ten seconds and stay. The line is not typed a second time. (3) No message, no reminder and no second offer. Time alone is never a reason. A lost internet address is not read, because a short drop of the network would look the same.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A design review also asks Claude when it is there | group-design-review-asks-claude-a-late-line-and-a-note-after-a-no.md | upgrades/side-effects/design-review-asks-claude-a-late-line-and-a-note-after-a-no.eli16.md |
| A line that shows late does not end the session | group-design-review-asks-claude-a-late-line-and-a-note-after-a-no.md | upgrades/side-effects/design-review-asks-claude-a-late-line-and-a-note-after-a-no.eli16.md |
| After a no to a service, the agent notes when something real has changed | group-design-review-asks-claude-a-late-line-and-a-note-after-a-no.md | upgrades/side-effects/design-review-asks-claude-a-late-line-and-a-note-after-a-no.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** specConverge.reviewers.anthropic.enabled set to false leaves Claude out; else a revert. For the first line a revert does. The record of real changes runs under the switch for repeated offers.

## Side-effects questions

1. **Over-block:** When a different model answers than the one that was asked, the review is recorded as not complete, even if the answer was good. A session whose line never shows is still ended, after about five seconds instead of 0.3. The record refuses nothing; whether a service is offered is decided exactly as before.
2. **Under-block:** When the program does not say which model answered, the record keeps the asked name and marks it as asked, not confirmed. A dialog that opens between the last look and the submitting key could still take that key; the check right after it sees that and ends the session, as before. A change that nobody has entered with its date is not noted, and a no without a reason is always noted as unclear.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A reader has no tools and cannot change anything. The session keeps its few rights, and a screen in another mode still ends it. The record reads the answer of the person and never changes it. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If Claude is missing, not signed in, refused or breaks off, the review goes on with the others, and the record keeps each attempt. While the start waits, it still holds the session for itself, so no other part of the program types into it. The offers after a problem, their limits and their record are untouched; the errors of the new record have a name of their own.
6. **External surfaces:** The record of design reviews holds one more reader on ordinary agents; no route, page, button or message; No route, page, button or message; One small file in the state folder of the agent; no route, page, button or message.
7. **Multi-machine posture:** Each machine uses its own installed programs and logins for the reviewer. Each machine starts its own sessions. Each computer keeps its own record of what it saw.
8. **Rollback cost:** revert the commit, or one member's files. Records of reviews that were written stay readable. The first line stores nothing. The file of real changes that is left does nothing and can stay.

## Framework generality

An agent on any framework asks one reviewer of each family it may use; if Claude is not among them, it is not asked. This start exists for Claude Code only; sessions of other engines do not pass through it. The number of enabled providers is read from the settings, whichever they are.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The reviewer: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 167 of 176 cases of the eight test files pass and exactly nine fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52609953504) and the Mac mini on 29 December 2026: all 18849 cases of the 154 named files pass (18761 unit, 67 integration, 21 end to end), 1 more is switched off in main itself, before this change: a benign tool-invoking payload creates NO sentinel file (empty allowed-tools blocks execution).
- The first line: on 29 December 2026, joined with that day's main branch: without the change exactly the one planned case fails, on its assertion. With it the change's own list is green, 236 files with 3,843 cases on Linux and 4 files with 167 cases on a Mac, none failed; three of the cases are skipped on every machine, because they need a voice tool.
- The note: without the repair but with the new tests, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52606832269) on 29 December 2026: 49 of 53 cases of the two test files pass and exactly four fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52606832269 and 52614442102) on 29 December 2026: all 2170 cases of the 76 named files pass (1811 unit, 322 integration, 37 end to end), none skipped.

## 6b. Operator-surface quality

The reviewer has no screen. The start has no screen of its own. The record of real changes has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One reader more for each recorded review, two calls at most; no scheduled review. At most 17 looks, 0.3 seconds apart, then the start ends for good. The regular look at the services calls the record; each change is noted once and no further look is started.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** An explicit choice of the owner was already respected; only the default differed by the kind of agent. Every other wait of this start already allowed several looks. The record of offers could become an offer; a note must never do that, so it has a file of its own.

## Constitution check

Checked for each change by 29 December 2026 (one check for the reviewer; one check for the first line; one check for the record of real changes), every run completed; every point is answered in the member's record: One completed check for the reviewer against 113 standards with seven points, all answered in its record, One completed check for the first line against the standards with four remarks, all answered in its record, One completed check for the record of real changes against 113 standards with six points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A design review also asks Claude when it is there

- **Harm:** before something bigger is built, an agent has its design draft read by other models. On 28 December 2026 a check of the installed version showed that an ordinary agent left out the Claude reviewer, even with Claude installed and signed in. Only a development agent asked it. So the drafts of most agents got one reader fewer, and nobody had chosen that.
- **Smallest change:** the default no longer depends on whether the agent is a development agent. If the owner has chosen nothing, Claude is asked when the agent may use it, the program is there and a login exists. The review uses the login of the subscription and never a paid key.
- **Left out on purpose:** the approved design in docs/specs/REVIEWER-DOOR-REWIRING-SPEC.md, section 1.5, still says that this reviewer is off for ordinary agents. This change replaces that point. A comment in skills/spec-converge/scripts/cross-model-review.mjs says the same and is no longer true. It is corrected with the next change of that file, because every installed copy of the skill would have to be renewed for one comment.

### Summary of the change

src/core/crossModelReviewer.ts no longer asks for the kind of agent and compares the model that answered with the one that was asked. src/core/designReviewRun.ts also asks whether the agent may use Claude at all, keeps attempts that broke off and writes down a confirmed model. src/core/ClaudeCliIntelligenceProvider.ts and src/core/types.ts get a start that uses the subscription only. src/data/awareness/design-review-models.md tells the agent about it.

### Decision-point inventory

The choice of the readers of a design draft. It is made by fixed rules: allowed, installed, signed in, not switched off. What a reader says stays advice to the session that asked.

### 1. Over-block

An address that stands beside a paid key is left away together with the key. Somebody who sends all calls through such a service gets no Claude review through it. The review then uses the subscription login, or it is recorded as failed.

### 2. Under-block

If the program names no model, or more than one, nothing is confirmed. The record then says that the name is only the asked one.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that already chose the readers. A second list for ordinary agents would drift away from the first.

### Framework generality

The rule is the same for every framework. An agent on claude-code, codex-cli, gemini-cli or another one asks one reviewer of each family it may use. If Claude is not among the frameworks an agent may use, it is not asked.

### 4. Signal and authority

No new authority. A reader has no tools and cannot change anything. The framework list of the agent is asked first, so a preference never opens a framework the agent may not use. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment is made. One Claude call is added for each recorded review, two at most when the first model is refused.

### 5. Interactions

An explicit on or off in the setting works as before, for every agent. Agents that already asked Claude ask it as before, now with the subscription only and without the personal settings of the user.

### 6. External surfaces

The record of design reviews holds one more reader on ordinary agents and says whether the name of the model was confirmed. A short text tells the agent how it works. No route, setting, button or message is new.

### 7. Multi-machine posture

Each machine uses its own installed programs and its own logins. The record of a review is kept where it was kept before. Nothing new is sent between machines.

### 8. Rollback cost

Set specConverge.reviewers.anthropic.enabled to false and Claude is not asked. To undo the change for everybody, revert the commit. Records that were written stay readable.

### Conclusion

Ordinary agents ask Claude for a design review by default, on the subscription they have, and the record says which model was asked and whether it was confirmed. How often that happens in a day is looked at after the installation. One Claude call more for each recorded review, two at most when the first model is refused. There are no scheduled reviews. The number per day on an ordinary agent is not measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer and no loop is added. A refused first model is followed by at most one other, as before.

### Evidence pointers

tests/integration/clean-door-reviewer-driver.test.ts, tests/integration/cross-model-review-flow.test.ts, tests/integration/design-review-routes.test.ts, tests/unit/claude-reviewer-inbound-safety.test.ts, tests/unit/crossModelReviewer-clean-door.test.ts, tests/unit/crossModelReviewer-piece3.test.ts, tests/unit/crossModelReviewer.test.ts, tests/unit/designReviewRun.test.ts. One Claude call more for each recorded review, two at most when the first model is refused. There are no scheduled reviews. The number per day on an ordinary agent is not measured.

### Seen before

- **Searched:** the choice of reviewers, the recorded review, the start of Claude as a reviewer, the list of settings that only development agents have, and open pull requests.
- **Found:** one function decided it, and it asked for the kind of agent. An explicit choice of the owner was already respected.
- **Reused:** the same function, the same setting, the same record of reviews and the same way of starting Claude without tools.
- **Not a repeat:** nine cases fail without the change.
- **Honest limit:** the cases use invented answers. No real review was started for them. How many reviews an ordinary agent makes in a day is not measured. That is looked at after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:07 Pacific, 113 standards, seven possible points, all answered. One was right about this record, and it was corrected. None asks for another change of the code.

- **Are the old comment and the count of reviews only put off (No Deferrals)?** Both are written down as open items with a person and a day. The comment decides nothing. The count can only be taken on an ordinary agent after the installation.
- **Is one reader per family, with one other try, a limit without a reason (Judgment Within Floors)?** Both limits are older than this change and stay as they are. They keep the cost of one review small. A session can ask for another review.
- **Should a paid call be possible with the permission of the owner (Boundaries Come From Governance)?** This change makes a reader the default without asking anybody. Such a default must not cost money. A paid way would need a setting of its own, and none is added.
- **Can the login and the draft go to a foreign address (least revelation)?** Only to an address that the owner has set for Claude on this computer without a paid key beside it, for example the service of a company. Other Claude calls started in the same surroundings go there too. If a key stands beside the address, both are left away.
- **Is the name of the model read from invented answers only (Fixture Realness)?** This change does not read the answer of the program itself. It uses the reading that is already there, and that names a model only when exactly one is given. What is new is the comparison of two names, and that is tested.
- **Was the repair seen with a real login (Bug-Fix Evidence Bar)?** No, and the record says so. The fault was seen in the choice of readers, without a call, and the same choice is tested for both kinds of agent. The first two real reviews are looked at after the installation.
- **Does the record say in one place that no model call is added (Side-Effects Review Gate)?** Yes, and that was wrong. It now says that one call is added for each review, two at most.

### Second-pass review

**Reviewer:** Another building session, on 29 December 2026. It wrote none of the change, the cases or this record.

**Verdict:** PASS on the code, read and compared by program, not tried with a real login

1. The first form was not passed. It took away a paid key but kept the address that stood beside it, so the subscription login could have gone to that address. Now the address goes with the key. An address without a key stays. Both are tested.
2. The text for the agent stood in two large shared files. It now has one small file of its own.
3. An explicit off counts in both kinds of agent, in the recorded review and in the plain check for reviewers. An agent that may not use Claude never asks it.
4. The login comes after the cleaning, and only a subscription login is attached. Without one the review is recorded as failed and nothing is paid.
5. If another model answers, the record names it when it is known and marks the review as not complete.
6. Two later forms took out one unused line and wrote one repeated word once. The reader compared them by program and confirmed the verdict for the last one.

Tier 1. Runtime file: src/core/ClaudeCliIntelligenceProvider.ts, src/core/crossModelReviewer.ts, src/core/designReviewRun.ts, src/core/types.ts, src/data/awareness/design-review-models.md. Test file: tests/integration/clean-door-reviewer-driver.test.ts, tests/integration/cross-model-review-flow.test.ts, tests/integration/design-review-routes.test.ts, tests/unit/claude-reviewer-inbound-safety.test.ts, tests/unit/crossModelReviewer-clean-door.test.ts, tests/unit/crossModelReviewer-piece3.test.ts, tests/unit/crossModelReviewer.test.ts, tests/unit/designReviewRun.test.ts.

- **Harm removed.** Before something bigger is built, an agent has its design draft read by other models. On 28 December 2026 a check of the installed version showed that an ordinary agent left out the Claude reviewer, even with Claude installed and signed in. Only a development agent asked it. So the drafts of most agents got one reader fewer, and nobody had chosen that.
- **Smallest change.** The default no longer depends on whether the agent is a development agent. If the owner has chosen nothing, Claude is asked when the agent may use it, the program is there and a login exists. The review uses the login of the subscription and never a paid key.
- **Left out on purpose.** The approved design in docs/specs/REVIEWER-DOOR-REWIRING-SPEC.md, section 1.5, still says that this reviewer is off for ordinary agents. This change replaces that point. A comment in skills/spec-converge/scripts/cross-model-review.mjs says the same and is no longer true. It is corrected with the next change of that file, because every installed copy of the skill would have to be renewed for one comment.
- **Over-block and under-block.** Over-block: when a different model answers than the one that was asked, the review is recorded as not complete, even if the answer was good. Under-block: when the program does not say which model answered, the record keeps the asked name and marks it as asked, not confirmed.
- **Failure.** If Claude is missing, not signed in, refused or breaks off, the review goes on with the others. The record keeps each attempt with its result. A paid key is never used in its place.
- **Does the server wait?** No. A review runs in the session that asked for it, with the same time limit as before.
- **Layer and authority.** No new authority. A reader has no tools and cannot change anything. The framework list of the agent is asked first, so a preference never opens a framework the agent may not use. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine uses its own installed programs and its own logins. The record of a review is kept where it was kept before. Nothing new is sent between machines.
- **External surfaces.** The record of design reviews holds one more reader on ordinary agents and says whether the name of the model was confirmed. A short text tells the agent how it works. No route, setting, button or message is new.
- **Rollback.** Set specConverge.reviewers.anthropic.enabled to false and Claude is not asked. To undo the change for everybody, revert the commit. Records that were written stay readable.
- LIVE: on with the installation.

### Seen before

- **Searched:** the choice of reviewers, the recorded review, the start of Claude as a reviewer, the list of settings that only development agents have, and open pull requests.
- **Found:** one function decided it, and it asked for the kind of agent. An explicit choice of the owner was already respected.
- **Reused:** the same function, the same setting, the same record of reviews and the same way of starting Claude without tools.
- **Not a repeat:** nine cases fail without the change.
- **Honest limit:** the cases use invented answers. No real review was started for them. How many reviews an ordinary agent makes in a day is not measured. That is looked at after the installation.

### Constitution check

One completed run on 29 December 2026 at 13:07 Pacific, 113 standards, seven possible points, all answered. One was right about this record, and it was corrected. None asks for another change of the code.

- **Are the old comment and the count of reviews only put off (No Deferrals)?** Both are written down as open items with a person and a day. The comment decides nothing. The count can only be taken on an ordinary agent after the installation.
- **Is one reader per family, with one other try, a limit without a reason (Judgment Within Floors)?** Both limits are older than this change and stay as they are. They keep the cost of one review small. A session can ask for another review.
- **Should a paid call be possible with the permission of the owner (Boundaries Come From Governance)?** This change makes a reader the default without asking anybody. Such a default must not cost money. A paid way would need a setting of its own, and none is added.
- **Can the login and the draft go to a foreign address (least revelation)?** Only to an address that the owner has set for Claude on this computer without a paid key beside it, for example the service of a company. Other Claude calls started in the same surroundings go there too. If a key stands beside the address, both are left away.
- **Is the name of the model read from invented answers only (Fixture Realness)?** This change does not read the answer of the program itself. It uses the reading that is already there, and that names a model only when exactly one is given. What is new is the comparison of two names, and that is tested.
- **Was the repair seen with a real login (Bug-Fix Evidence Bar)?** No, and the record says so. The fault was seen in the choice of readers, without a call, and the same choice is tested for both kinds of agent. The first two real reviews are looked at after the installation.
- **Does the record say in one place that no model call is added (Side-Effects Review Gate)?** Yes, and that was wrong. It now says that one call is added for each review, two at most.

### Framework generality

The rule is the same for every framework. An agent on claude-code, codex-cli, gemini-cli or another one asks one reviewer of each family it may use. If Claude is not among the frameworks an agent may use, it is not asked.

## Member: A line that shows late does not end the session

### Three questions

1. **Harm removed, and how often:** a confined session, the kind that works on an error report with few rights, is ended before it begins when the machine draws its first line later than 0.3 seconds. Seen on 29 December 2026 in one of 72 finished checks of the main branch since 22 December: that check was red without a fault in the change.
2. **Smallest change:** the start looks again every 0.3 seconds, for about five seconds, whether the typed line is on the screen. Before, it looked once.
3. **Left out on purpose:** the other waits of this start: they have their own limits of five and ten seconds. No setting. The line is not typed a second time.

### What is known and what is inferred

- Known: a line that never shows ends the session after about five seconds instead of 0.3.
- Known: after the line has been submitted, the check for the right mode still takes up to three looks within about a second, as before.
- Known: the approved design of this start says one look; it is now up to 17 looks in about five seconds. The amendment of the design follows separately.

### What changes

- `src/core/SessionManager.ts`: the one look after typing becomes up to 17 looks.
- `tests/unit/session-manager-confined-reroute.test.ts`: two cases, a line that shows late and one that never shows.

### 1. Over-block

A session whose line never shows is still ended, as before.

### 2. Under-block

A dialog that opens between the last look and the submitting key could still take that key. The check right after it sees that and ends the session, as before.

### 3. Level-of-abstraction fit

In the step that types the line. The rule that decides what the screen shows is the one already in use, unchanged.

### 4. Signal vs authority compliance

No permission is touched. The session keeps its few rights, and a screen in another mode still ends it.

### 4b. Judgment-point check

None.

### 5. Interactions

While the start waits, it still holds the session for itself, so no other part of the program types into it. The time limit of the whole start is as it was.

### 6. External surfaces

None.

### Framework generality

This start exists for Claude Code only: it answers the questions that program asks at its start, and reads its input line. Sessions of other engines do not pass through it and stay as they are.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

No visible change.

### Self-action
The look is repeated at most 17 times, 0.3 seconds apart, and then ends for good. No key is pressed while it waits.

### Simplest robust route
simplestRobustRoute: Required outcome: a line that is drawn late is submitted once. Failure prevented: a session that is ended although nothing is wrong. Ruled out: typing the line again, because it could then stand there twice. Guard: one case lets the line show at the third look and counts what was typed and submitted, another lets it never show.

### 7. Multi-machine posture
machine-local BY DESIGN: Each machine starts its own sessions. Nothing is sent or shared.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the start of confined sessions, its written rules, and the changes to both since it was built
- **Found:** every other wait of this start already allows several looks
- **Differs:** only the look after typing was a single one

### Constitution check

The check was run once, on 29 December 2026 at 11:44, and it completed, with four remarks. None changed the program. The limit of 17 looks: it is a choice, not a safety limit; it gives the line seventeen times the time it had, stays far inside the two minutes the whole start may take, and the other waits of this start have five and ten seconds. The even distance between the looks: a look only reads the screen, there are at most 17 of them, and then the start ends for good. The first 60 characters as proof: that is the comparison from before, unchanged; the screen must also show the input line ready and nothing else open. The design file: its amendment is recorded as an own promise with a date, 5 January 2027, and was left out here because the reader asked for it.

### Second-pass review

**Reviewer:** Claude Builder Three (non-author) read the code before the seal, on 29 December 2026: PASS on e842b01e. Waiting on an empty or half-drawn screen is right, because nothing is pressed on it; a menu, a login screen, another mode and two dialogs all end the start at the first look; the line is sent before the wait, and there is no way back to it. The reader asked to leave the approved design file out of this change. It was taken out; the program and its cases are the same line by line.

## Member: After a no to a service, the agent notes when something real has changed

- **Harm:** A person who declines a recommended service may do so because of its price, or because another way was already there. When that later changes, nothing takes note of it. Nobody can say today how often it happens, and so nobody can decide whether a second offer would ever be right.
- **Smallest change:** A small file on this computer notes three kinds of real change after a no: a dated change of the service itself, a setup that has become available, and the loss of the last other computer or of the second provider. Each entry says which service, which change, when, and whether it fits the reason that was given. Nothing is offered.
- **Left out on purpose:** No message, no reminder, no second offer and no new list for the person. Time alone is never a reason. A lost internet address is not read, because a short drop of the network would look the same. A no by the button under an offer carries no reason, so it is always noted as unclear; the record says something only about people who chose a reason. Whether it may ever lead to an offer is decided later, by people, on what it shows.

### Summary of the change

reviewDeclines in src/recommended/reoffers.ts compares the facts at the time of a no with those of now, and adds an entry for each new change with a reason word and whether the change fits. The routes call it right after a no and at every regular look, and keep the result in offer-watch.json. The list of services can carry dated material changes; none is entered yet.

### Decision-point inventory

When does a change count? Only if it has a date after the no, or if both states were really seen. An unknown reading keeps the last known one and is never a loss. When would an offer fit? A lower price only after a no for the price, less data only after a no for privacy, a lost alternative only when there was one. An unclear reason never fits. Can the record grow without end? No, it holds five hundred entries and counts those that were pushed out. Can an entry become an offer? No, the sender does not read this file.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A change that nobody has entered with its date is not noted. A no without a reason is always noted as unclear.

### 3. Level-of-abstraction fit

Simplest sound route: Beside the existing rules for a repeated offer, with the same answers of the person.

### Framework generality

It holds for every agent program alike. The number of enabled providers is read from the settings, whichever they are.

### 4. Signal and authority

None is added. It reads the answer of the person and never changes it. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The offers after a problem, their limits and their record are untouched. The errors of this record have a name of their own, so that they do not count as errors of the offers.

### 6. External surfaces

One file in the agent's own state folder, with the names of services, kinds of change and times. No route, no page and no message.

### 7. Multi-machine posture

Each computer keeps its own record of what it saw. Nothing is copied to another computer. Whether another computer exists is read from the list of paired ones, not from which of them is awake.

### 8. Rollback cost

Reverting ends the record at once. The file that is left does nothing and can stay.

### Conclusion

The agent learns to tell a real change from mere time, and does nothing with it yet. To be looked at fourteen days after the installation, reading only: since when the record runs, whether it has a gap, how many entries it holds, and of which kind. A record with a gap is no proof of fourteen days.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The regular look calls it. Each change is noted once, nothing is sent and no further look is started.

### Evidence pointers

tests/unit/recommended-services-reoffers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/e2e/recommended-services-alive.test.ts. To be looked at fourteen days after the installation, reading only: since when the record runs, whether it has a gap, how many entries it holds, and of which kind. A record with a gap is no proof of fourteen days.

### Seen before

- **Searched:** the record of offers, the rules for a repeated offer after a problem, the list of services, and their tests.
- **Reused:** the reading of the person's last answer, the switch for repeated offers, and the regular look at the services.
- **Not reused:** the record of offers itself. What stands there can become an offer; a note must never do that, so it has a file of its own.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named six points; all are answered here.

- **Judgment within floors.** Five hundred is a round limit for a small file, not a measured one. An entry is written only when something really changed after a no, so it is far away. If it is ever reached, the record says how many entries were pushed out, and whoever reads it knows that it is not whole.
- **Intelligence infers.** The table of reasons and changes decides nothing that a person meets. It adds one word to a note. It leans to the careful side: whatever is not plainly the same reason is noted as not fitting, and the change itself is noted all the same, so that a reader can judge it anew.
- **Verify the state.** Right: the record says that no other computer is paired any more, or that only one provider is enabled. It does not say that the last alternative works. A look at which computer is awake would be worse, because every night would then look like a loss.
- **Maturation path.** This is the first step only: it records and does nothing. It runs under the switch of the repeated offers, which has its own ladder. A step that would really offer something needs a decision of its own, and then a rung of its own.
- **No manual work.** A price or a new ability of an outside service is not visible to the program. Such a change is entered with its date when the list of services is edited for it. The two losses and a setup that has become available are seen without anybody's help.
- **No deferrals.** The behaviour is proved before the change lands. The reading after fourteen days has a date and an owner in the order for this change, and stands on the builder's list of looks.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read the first version and every difference of the second on 29 December 2026. Easy Setup for New People read the meaning on the same day.

**Verdict:** CODE PASS on 29 December 2026 on head cc65b019b6f5a782dde990766e656afd54f449c3.

1. First version: a short drop of the network was noted as a lost address. That reading is gone, and a case shows that a drop leaves no entry. Checked.
2. First version: a damaged record was never repaired and wrote an error at every look, under the name of the existing offers. It is now set aside once and begun anew with the time of the gap, a record that cannot be read for the moment is left alone, and the errors have a name of their own, once for each cause and server start. Checked.
3. Nothing in the record reaches the sender of offers, and the answer of the person is only read. Checked.
4. No words of a person are kept. Checked.
5. A no by the button carries no reason and is always noted as unclear. Accepted, and said openly in this record.

Tier 1. Runtime file: src/recommended/catalog.ts, src/recommended/reoffers.ts, src/server/recommendedServiceRoutes.ts. Test file: tests/unit/recommended-services-reoffers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/e2e/recommended-services-alive.test.ts.

- **Harm removed.** A person who declines a recommended service may do so because of its price, or because another way was already there. When that later changes, nothing takes note of it. Nobody can say today how often it happens, and so nobody can decide whether a second offer would ever be right.
- **Smallest change.** A small file on this computer notes three kinds of real change after a no: a dated change of the service itself, a setup that has become available, and the loss of the last other computer or of the second provider. Each entry says which service, which change, when, and whether it fits the reason that was given. Nothing is offered.
- **Left out on purpose.** No message, no reminder, no second offer and no new list for the person. Time alone is never a reason. A lost internet address is not read, because a short drop of the network would look the same. A no by the button under an offer carries no reason, so it is always noted as unclear; the record says something only about people who chose a reason. Whether it may ever lead to an offer is decided later, by people, on what it shows.
- **Over-block and under-block.** Only what is noted. Whether a service is offered is decided exactly as before.
- **Failure.** If the record cannot be written, the answer of the person is saved as before and the offers go on as before. One error line is kept for each cause and server start, under a name of its own.
- **Does the server wait?** No. It reads and writes one small file at the regular look and right after a no.
- **Layer and authority.** None is added. It reads the answer of the person and never changes it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer keeps its own record of what it saw. Nothing is copied to another computer. Whether another computer exists is read from the list of paired ones, not from which of them is awake.
- **External surfaces.** One file in the agent's own state folder, with the names of services, kinds of change and times. No route, no page and no message.
- **Rollback.** Reverting ends the record at once. The file that is left does nothing and can stay.
- LIVE: on with the installation, as a record only

### Seen before

- **Searched:** the record of offers, the rules for a repeated offer after a problem, the list of services, and their tests.
- **Reused:** the reading of the person's last answer, the switch for repeated offers, and the regular look at the services.
- **Not reused:** the record of offers itself. What stands there can become an offer; a note must never do that, so it has a file of its own.

### Constitution check

The check was run on this record on 29 December 2026, against 113 standards. The run named six points; all are answered here.

- **Judgment within floors.** Five hundred is a round limit for a small file, not a measured one. An entry is written only when something really changed after a no, so it is far away. If it is ever reached, the record says how many entries were pushed out, and whoever reads it knows that it is not whole.
- **Intelligence infers.** The table of reasons and changes decides nothing that a person meets. It adds one word to a note. It leans to the careful side: whatever is not plainly the same reason is noted as not fitting, and the change itself is noted all the same, so that a reader can judge it anew.
- **Verify the state.** Right: the record says that no other computer is paired any more, or that only one provider is enabled. It does not say that the last alternative works. A look at which computer is awake would be worse, because every night would then look like a loss.
- **Maturation path.** This is the first step only: it records and does nothing. It runs under the switch of the repeated offers, which has its own ladder. A step that would really offer something needs a decision of its own, and then a rung of its own.
- **No manual work.** A price or a new ability of an outside service is not visible to the program. Such a change is entered with its date when the list of services is edited for it. The two losses and a setup that has become available are seen without anybody's help.
- **No deferrals.** The behaviour is proved before the change lands. The reading after fourteen days has a date and an owner in the order for this change, and stands on the builder's list of looks.

### Framework generality

It holds for every agent program alike. The number of enabled providers is read from the settings, whichever they are.
